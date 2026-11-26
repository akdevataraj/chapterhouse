# Architecture

## 1. Scope and system boundaries

Chapterhouse is a local-first, single-process MERN demo. A React client communicates with an Express REST API. MongoDB is the source of truth for books, guest carts, reading lists, and demo orders. An optional local Ollama model can choose and invoke **read-only catalog tools** through a bounded server-side orchestration loop. The default guided planner uses exactly the same tools without pretending to be an LLM.

The store needs no paid services. It intentionally omits real payments, authentication/accounts, admin writes, email, tax, shipping providers, and real fulfillment.

## 2. System diagram

See architecture.svg for the standalone graphic.

```mermaid
flowchart LR
  Reader[Reader in Chrome] --> React[React + Vite storefront]
  React -->|same-origin JSON + signed guest cookie| API[Express API /api]
  API --> Validation[Zod validation + origin checks + rate limits]
  Validation --> Services[Catalog / cart / wishlist / checkout services]
  Services --> ODM[Mongoose]
  ODM --> DB[(MongoDB)]
  Validation --> Concierge[Book concierge orchestrator]
  Concierge -->|default| Guided[Transparent rule-based planner]
  Concierge -. optional .-> Ollama[Local Ollama tool-capable LLM]
  Guided --> Tools[Allowlisted read-only tools]
  Ollama -->|validated tool request| Tools
  Tools --> Services
  Tools -->|observations| Concierge
  Concierge -->|answer + catalog cards + trace| React
```

### Runtime layouts

**Development:** Vite on 127.0.0.1:5173 proxies /api to Express on 127.0.0.1:4000. The browser sees a single frontend origin. Express uses Mongoose to connect to MongoDB on 127.0.0.1:27017 by default.

**Built site:** npm run build writes client/dist. Express serves that folder and /api from 127.0.0.1:4000. External fonts, image CDNs, advertising, and analytics are not required.

**Production:** not provided as a ready-to-deploy shop. The security guide identifies the additional controls required.

## 3. Source responsibilities

| File / folder                 | Owns                                                                                        |
| ----------------------------- | ------------------------------------------------------------------------------------------- |
| client/src/App.jsx            | Catalog browsing, filters/sort, session state, bag/wishlist commands, navigation            |
| client/src/Overlays.jsx       | Native accessible dialogs, details, bag, checkout, success, order history, information      |
| client/src/Concierge.jsx      | Chat prompts, conversation, mode disclosure, catalog cards, tool traces                     |
| client/src/api.js             | JSON fetch wrapper and money/cover display helpers                                          |
| client/src/styles.css         | Responsive visual system, reduced-motion handling, focus/disabled/loading/empty states      |
| server/src/app.js             | HTTP middleware, validation, route contracts, origin checks, error boundary, static hosting |
| server/src/services.js        | Catalog filtering, authoritative cents totals, guest hydration, cart lock, checkout         |
| server/src/models.js          | Book, GuestSession, and Order MongoDB schemas/indexes                                       |
| server/src/db.js              | Connection and non-destructive seed operation                                               |
| server/src/agent/tools.js     | Tool JSON schemas, runtime Zod validation, strict tool allowlist                            |
| server/src/agent/concierge.js | Guided planner and bounded optional Ollama loop/fallback                                    |
| server/src/catalog.js         | Original demo copy and deterministic seed catalog                                           |
| scripts/setup.js              | Creates .env with a random session secret without replacing existing settings               |

The 24-book React catalog is loaded once and filtered/sorted locally for immediate interaction. The API supports server-side filters independently; the concierge uses those server-side filters. A larger catalog should move the storefront to paginated API queries and database text/search indexes.

## 4. Data model

```mermaid
erDiagram
  BOOK {
    string _id PK
    string title
    string author
    string genre
    int priceCents
    int stock
    string-array tags
  }
  GUEST_SESSION {
    uuid _id PK
    array cart
    array wishlist
    date createdAt
    date updatedAt
  }
  ORDER {
    string _id PK
    uuid sessionId FK
    uuid idempotencyKey
    array items
    object customer
    int subtotalCents
    int shippingCents
    int totalCents
    string status
    date createdAt
  }
  GUEST_SESSION ||--o{ ORDER : owns
  GUEST_SESSION }o--o{ BOOK : "cart / wishlist IDs"
  ORDER }o--o{ BOOK : "snapshotted line items"
```

- **Book IDs** are stable slugs. Catalog price and inventory are authoritative.
- **Guest IDs** are random UUIDs stored in a signed HTTP-only cookie; the raw database/session identifier is not returned in order responses.
- A cart line contains only bookId and integer quantity (0–5 at the API boundary; zero means removal).
- A reading list stores unique book IDs.
- Order line items snapshot title, price, and quantity so later catalog edits do not rewrite receipts.
- A unique compound index on (sessionId, idempotencyKey) prevents duplicate checkout-key insertion.
- Books have an index on (genre, priceCents). This small demo uses escaped case-insensitive regular expressions for text filters.
- No TTL is enabled. The privacy implications and production retention requirements are documented explicitly.

## 5. Guest cart flow

1. React calls GET /api/session.
2. Express validates the signed guest cookie. If missing/invalid, it creates a random UUID and sets a signed HTTP-only, SameSite=Lax cookie.
3. The guest session is created if missing. MongoDB stores book IDs and quantities, not caller-supplied prices.
4. A PUT /api/cart/:id validates the slug, quantity, book existence, stock, and per-cart/per-title bounds.
5. Writes for the same guest are serialized in this process. Mongoose optimistic concurrency is an additional conflict detector.
6. The response rehydrates current Book documents and returns server-calculated integer-cent totals.
7. React uses that response as the new bag/reading-list state.

## 6. Checkout flow and guarantees

```mermaid
sequenceDiagram
  actor Reader
  participant React
  participant API as Express
  participant DB as MongoDB
  Reader->>React: Accept demo-only checkbox, submit sample details
  React->>API: POST /orders + UUID Idempotency-Key
  API->>API: Validate input, acquire per-guest process lock
  API->>DB: Look for same guest + idempotency key
  alt Already confirmed
    DB-->>API: Existing order
    API-->>React: Same receipt, no additional stock decrement
  else New checkout
    API->>DB: Read cart + current catalog prices
    API->>DB: Insert processing order
    loop Each line
      API->>DB: Atomic stock >= quantity decrement
    end
    alt Reservation failure
      API->>DB: Compensate successful reservations, mark failed
      API-->>React: 409; preserve bag
    else All reserved
      API->>DB: Save confirmed order, then clear bag
      API-->>React: 201 + safe receipt
    end
  end
```

**Money:** all prices are integer USD cents. A subtotal below $35 costs $3.99 shipping; $35 or more is free. An empty bag has zero shipping. Taxes and discounts/coupons are not implemented.

**Normal-process safeguards:** same-session writes are serialized; inventory decrements are atomic per book; reservation failures roll back earlier decrements; matching confirmed idempotency keys return the existing order; orders are guest-scoped.

**Important limitation:** this is **not** a crash-atomic multi-document transaction. A crash/network/database failure after reserving stock or saving a receipt can leave processing orders, reservations, or an uncleared bag. The in-process lock does not coordinate replicas. Do not horizontally scale this checkout or accept real payments as-is. Production needs replica-set MongoDB transactions, durable reservation/reconciliation, distributed coordination as appropriate, and payment webhook idempotency. See SECURITY.md.

## 7. Agent boundary

The model/planner can request only search_catalog, get_book_details, compare_books, and shipping_policy. Tools cannot mutate carts or orders, run shell commands, browse the web, or read customer/order data. Every tool has server-side argument validation. Returned catalog cards come from executed tools, not model-provided IDs or prices.

Ollama runs at a server-configured URL; users cannot supply a target URL. The loop allows at most four model turns and three tool calls per turn, with a shared 45-second HTTP deadline and a 600-token response request. If a tool-grounded answer cannot be produced, the result switches to visibly labeled guided fallback. Natural-language model output is still untrusted and can be inaccurate; catalog cards and checkout totals remain authoritative.

## 8. Design choices

1. **Guest checkout instead of passwords:** delivers the requested shopping flow without building a misleading partial identity/payment system. Losing the guest cookie means losing access to that guest’s orders.
2. **Local original artwork:** no hotlinks, third-party cover copyright dependence, tracking, or broken image CDN dependencies.
3. **Shared read-only tools:** the default planner and optional AI use the same real MongoDB-backed catalog tools.
4. **No silent fake database:** startup requires MongoDB and clearly reports connection failures.
5. **No silent fake AI:** guided, local AI, and fallback states are disclosed in the interface.
6. **Non-destructive seed:** inserts missing records only; does not reset customer or stock data.
7. **Integer cents and server totals:** the browser cannot override prices by editing request JSON.

## 9. Scaling path

- Add authenticated reader/admin roles and resource ownership policies.
- Replace full catalog loading with cursor pagination and indexed search (or a suitable search service).
- Use transactional order/reservation handling with crash recovery on a replica set.
- Integrate hosted payment checkout; keep card data away from this API.
- Add a distributed rate-limit/session strategy, observability, retention/deletion workflows, backups, and secrets management.
- Add evaluated semantic/vector retrieval only if it improves the catalog use case; it is not needed for 24 titles.
