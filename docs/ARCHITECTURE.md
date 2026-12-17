# Chapterhouse v2 architecture

## Scope

One local MERN application, expanded in place to cover Member, Store, Catalog, Order, Payment and Shipping. The supplied architecture is interpreted as logical business domains, not a requirement for independently deployed microservices.

**Simulation boundary:** the payment provider, wallet/gift money, refunds and carrier are explicitly local demo implementations. No external financial/carrier adapter is configured. Authentication, permissions, data ownership and MongoDB persistence are actual application functionality, not painted UI.

```mermaid
flowchart LR
 Reader[Guest / registered customer / admin] --> React[React storefront + commerce screens]
 React --> API[Express API + validation/origin/rate limits]
 API --> Member[Member: scrypt login + hashed server sessions + roles]
 API --> Store[Store/catalog policy administration]
 API --> Catalog[Entitled catalog + publisher brands + related/history picks]
 API --> Orders[Order: quote / hold / modify / confirm / cancel / return]
 Orders --> Payment[Local payment adapter + intents / ledger / signed events / refunds]
 Orders --> Shipping[Local carrier: rates / dates / outbound + return shipments]
 Member --> DB[(MongoDB via Mongoose)]
 Store --> DB
 Catalog --> DB
 Orders --> DB
 Payment --> DB
 Shipping --> DB
 API --> Agent[Read-only tool registry + guided / optional Ollama planner]
 Agent --> Catalog
```

## Runtime

- Built website, API and Swagger: http://127.0.0.1:4001.
- Development: Vite :5173 proxies /api to :4001.
- Swagger UI: /api-docs/; machine-readable OpenAPI: /api/openapi.json.
- MongoDB: chapterhouse_demo by default, loopback :27017.
- Optional Ollama: loopback :11434; never required for default guided mode.

## Source boundaries

- client/src/App.jsx: original storefront, current session and commerce entry points.
- client/src/Commerce.jsx + commerce.css: account/login, addresses, wallet ledger, catalog filters, related/ETA, checkout, order/return management, and administrator UI.
- server/src/commerce/auth.js: native scrypt password hashing, constant-time verification, cookie-token hashing, login migration/rotation, logout and role guards.
- commerce/catalog.js: non-destructive commerce seed, explicit entitlement filters, brand metadata, history recommendations, related/upsell/cross-sell and weekday delivery estimates.
- commerce/orders.js: server quotes, stock/points holds, pending-order edits, idempotency, sandbox payment events, refunds, buy-again, cancellation, returns and fulfillment.
- commerce/router.js: validated APIs and administrator permission boundary.
- commerce/models.js: new domain entities; original Book/GuestSession/Order are extended in the existing models.js.
- commerce/openapi.js: OpenAPI contract and self-hosted Swagger assets; no CDN/remote validator.

## Data model

Book → storeId/catalogId/publisher; Store → configurable policies; StoreCatalog → store and public/member entitlement rule.

User → role, explicit entitled catalog IDs, a private cart-session ID and fictional wallet/gift/points balances. AuthSession → SHA-256 token hash, userId and expiry (TTL index). Browser receives only a signed HTTP-only random token, never the stored hash/password.

Address → userId. Order → private sessionId and optional userId, snapshotted item prices/address, discount/points/shipping totals, payment intent/status, stock/points hold flags and lifecycle timestamps. PaymentIntent → one order. Ledger → balance adjustments. Refund → one per order. Shipment → outbound or return. ReturnRequest → one per order. WebhookEvent → unique event ID for replay protection.

Account order queries use userId. Guest queries require the current secret guest session and no user owner. On login, only the current guest bag/history is adopted and its old anonymous access is removed. On logout, the login is deleted and a new guest cookie is issued; another signed-in device is unaffected.

## Purchase flow

1. Select one store’s entitled books and a saved/manual US address.
2. Server quote: current prices → coupon → gift points → destination/service shipping → total in integer USD cents.
3. Create unpaid order with an Idempotency-Key UUID. Reserve stock and points for 20 minutes; do not claim payment success yet.
4. Explicit demo approval/decline emulates the local payment provider. Signed webhook API independently verifies raw-body HMAC, amount, currency and event replay.
5. Approval debits wallet/gift if selected, marks payment paid, confirms the order and creates an outbound shipment. Only an unchanged source bag is cleared.
6. Decline/insufficient balance/expiry releases holds. No real bank or card is involved.
7. Before dispatch and the configured deadline (default 48 hours from creation), cancellation refunds the original demo method and restores points/stock once.
8. Admin dispatch → delivery. Customer requests a whole-order return within 14 days of delivery by default. A return shipment is created. Admin receipt completes refund/restock.

## State boundaries

Order: awaiting_payment → confirmed → shipped → delivered → return_requested → returned. Unpaid/confirmed unshipped orders can become cancelled under the deadline. Declines become payment_failed; expired unpaid holds become expired. Legacy demo orders remain legacy_demo, not paid.

PaymentIntent: created → succeeded / failed / cancelled; succeeded → refunded.

Shipment: ready → shipped → delivered; eligible cancellation → cancelled. Return shipment: ready → received when the administrator receives it.

## Reliability limitations

Single-process commerce writes are serialized; stock/balance decrements are conditional; idempotency, ledgers and compensating actions cover normal retries and business failures. **There is no crash-atomic multi-document transaction.** A process/database failure between writes can require reconciliation. Do not connect real money or horizontally scale this implementation without replica-set transactions, durable recovery/outbox/queues, provider reconciliation and distributed coordination. Expired holds reconcile on service use, not a background scheduler. See SECURITY.md.

## Agent boundary

Catalog tools and the authorized history-recommendation tool are read-only. They apply current entitlements and never expose order/customer records to the model. Guided mode is deterministic; Ollama is optional and has bounded calls with visible fallback. Runtime AI cannot place/cancel orders or move money; users/admins explicitly invoke the separate commerce APIs.
