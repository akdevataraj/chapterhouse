# REST API reference

Base path: /api. JSON requests/responses. Browser requests use a signed guest cookie. Keep the same origin between requests. The Vite proxy and built site already do this.

## Public catalog

| Method | Route      | Contract                                                                              |
| ------ | ---------- | ------------------------------------------------------------------------------------- |
| GET    | /health    | status, actual database connection state, configured AI provider, demo flag, currency |
| GET    | /books     | books array and total                                                                 |
| GET    | /books/:id | book object; stable slug, 404 if absent                                               |

GET /books query parameters:

- q: string, at most 200 characters. Split into at most eight words; each must match title, author, tags, or description. Regex metacharacters are escaped.
- genre: string, at most 50 characters; case-insensitive exact genre.
- sort: featured (default), price-asc, price-desc, rating, title.
- maxPrice: finite number from 0–1000, expressed in USD. Converted to cents on the server.
- newOnly: true or false.

Example:

    GET /api/books?genre=Philosophy&maxPrice=10&sort=price-asc

Book fields: _id, title, author, genre, priceCents, originalPriceCents, rating, reviews, stock, pages, year, description, tags, format, featured, newArrival, coverColor, coverInk, coverStyle. Negative years denote BCE. Covers are local assets at /covers/:id.svg, not external image URLs.

## Guest session, bag, and reading list

| Method | Route         | Contract                                                                 |
| ------ | ------------- | ------------------------------------------------------------------------ |
| GET    | /session      | Create/resume guest; return hydrated bag, reading list, and money totals |
| PUT    | /cart/:id     | Body: { "quantity": 0..5 }; zero removes the line                        |
| PUT    | /wishlist/:id | Body: { "saved": true/false }; explicit/idempotent intent                |

Session response example:

```json
{
  "cart": [
    { "book": { "_id": "meditations", "title": "Meditations", "priceCents": 999 }, "quantity": 1 }
  ],
  "wishlist": [],
  "subtotalCents": 999,
  "shippingCents": 399,
  "totalCents": 1398,
  "freeShippingAtCents": 3500
}
```

The book shown above is abbreviated. Every returned book includes the public catalog fields. Caller-supplied price fields are rejected, not trusted. Maximum five copies per title and 20 distinct cart titles. Inventory availability is checked when changing the bag and again during checkout. A bag does not reserve inventory.

Cookie: chapterhouse_session, signed, HTTP-only, SameSite=Lax, path=/api, 30-day browser lifetime. Secure is enabled with NODE_ENV=production. A production reverse proxy must provide HTTPS. MongoDB session records have no automatic expiry in this demo.

## Demo orders

| Method | Route       | Contract                                                      |
| ------ | ----------- | ------------------------------------------------------------- |
| POST   | /orders     | Explicit checkout; requires Idempotency-Key UUID header       |
| GET    | /orders     | Last 20 confirmed orders for current guest only               |
| GET    | /orders/:id | One confirmed order belonging to current guest; otherwise 404 |

Request example (fictional details only):

```http
POST /api/orders
Content-Type: application/json
Idempotency-Key: 15e1a660-aecb-4b4a-b95c-687d661b4b6e
```

```json
{
  "name": "Demo Reader",
  "email": "reader@example.com",
  "address": "123 Storybook Lane",
  "city": "Booktown",
  "postalCode": "10001"
}
```

Validation: name 2–100 chars, valid email up to 254, address 5–200, city 2–80, postal code 3–16. Unexpected body fields are rejected. These are demonstration constraints, not international shipping-address validation.

Response: HTTP 201 with { order }. The response includes the reference, snapshot line items, totals, customer details, status, and timestamps, but not sessionId or idempotencyKey. A confirmed retry with the same guest/key returns the same order and does not decrement stock again. A failed/processing key returns 409; refresh the bag before a new checkout attempt. Keep the same key when retrying an uncertain transport failure.

No payment, card number, email delivery, shipping provider, tax, or real fulfillment endpoint exists.

## Concierge

    POST /api/agent/chat

```json
{
  "message": "Recommend philosophy under $10",
  "history": [{ "role": "user", "content": "I enjoy short reflective books" }]
}
```

- message: trimmed, 1–1000 characters.
- history: optional, at most six entries; only user/assistant roles; each content at most 5000 characters.
- No system/tool roles, target URLs, code, or additional request properties are accepted.

Response fields:

```json
{
  "text": "A few thoughtful places to start…",
  "books": [],
  "trace": [
    {
      "tool": "search_catalog",
      "args": { "genre": "Philosophy", "maxPrice": 10, "limit": 4 },
      "count": 2
    }
  ],
  "mode": "guided"
}
```

books contains actual public Book documents when found. mode is guided, ollama, or fallback. Ollama responses may include model; fallback responses include a user-visible notice. Chat history is supplied by the client and not stored in MongoDB.

## Security and errors

- Mutating requests with an Origin header must match the configured frontend or built-site origin. SameSite cookies add browser protection. Non-browser clients must manage their cookie jar.
- API limit: 180 requests/IP/minute; concierge limit: 12/IP/minute; checkout limit: 8/IP/minute. These in-memory IP limits suit local development, not a multi-node public deployment.
- Maximum JSON request body: 16 KiB.
- Error response shape: { "error": "A safe user-facing message" }.
- 400 validation/malformed JSON; 403 origin denied; 404 absent route/resource; 409 inventory/checkout conflict; 413 body too large; 429 rate limited; 500 unexpected failure.
- Production stack traces are not returned. Logs currently contain only error messages, not checkout request bodies or full agent conversations.
