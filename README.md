# Chapterhouse v2 — complete local MERN commerce demo

MongoDB + Express + React + Node.js bookstore implementing the customer journeys and six business domains in the supplied online-store diagrams.

> **Simulation boundary:** payments, wallet/gift balances, refunds and shipping/carrier events are fictional local services. No money, real card details, email or parcels are collected/sent. Use fictional personal details. This is not a production shop or a live payment/carrier integration.

## Start on Windows (port 4001)

Requirements: Node.js 22.12+, npm and a running local MongoDB. Extract the ZIP to a short path such as C:\Projects\chapterhouse.

    npm.cmd ci
    npm.cmd run setup
    npm.cmd run build
    npm.cmd start

Open http://127.0.0.1:4001. Keep the terminal open. Ctrl+C stops it. START-WINDOWS.cmd also performs setup/build/start. On macOS/Linux omit the .cmd suffix.

The existing .env is preserved. If upgrading an older copy, set PORT=4001 in the root .env. The default database is chapterhouse_demo on localhost:27017. No existing books, stock, orders or members are deleted by seeding; the new publisher/store/catalog metadata is backfilled once.

### Swagger

- UI: http://127.0.0.1:4001/api-docs/
- OpenAPI JSON: http://127.0.0.1:4001/api/openapi.json

Swagger assets are installed locally, not loaded from a CDN. Sign in through its Auth endpoint to use the browser’s HTTP-only login cookie. Administrator operations require an administrator role; the Swagger “Authorize” control does not grant a role.

### Create an administrator

    npm.cmd run admin:create -- --email admin@chapterhouse.test

The command creates an administrator and prints a fresh random password once. Store it privately and sign in with the Account button. It refuses to overwrite an existing account or reset a password. There are **no hard-coded admin passwords** in the repository/ZIP. ADMIN_EMAIL and ADMIN_PASSWORD environment variables may be supplied privately if desired. Normal registration always creates a customer, never an administrator.

## Demonstrate every journey

1. Register a customer using Account. The guest bag and orders are adopted; sign-out rotates the guest session and invalidates that login.
2. Browse categories, stores, catalogs and Brand / publisher. Members unlock the Reading Room (Frankenstein); administrators can manage entitlements.
3. Open a book to inspect related books, higher-priced alternatives and cross-sell suggestions. Enter a five-digit US ZIP code for a tentative weekday delivery date.
4. Save addresses in Account. Inspect the fictional wallet, gift balance, points and balance ledger.
5. Add books, check out, choose a saved/manual address, standard/express delivery and payment option. Try coupon READ10 on a subtotal of at least $10. Redeem available points.
6. Accept the simulation notice, review the payment, then approve or decline it explicitly. A new order is unpaid until approval; declined payments release stock/points. No real payment is attempted.
7. Open Orders & tracking. Buy again; modify an unpaid order; cancel an eligible unshipped order within 48 hours. Wallet/gift credit, points and stock are restored on the corresponding demo refund.
8. Sign in as administrator → Store administration. Create/edit stores, policies, catalogs, books, coupons and member permissions. Under Fulfillment dispatch a paid order, then mark it delivered.
9. As the customer, request a return for the delivered order. As administrator, receive the return to complete refund/restock and update the return shipment.
10. After a paid purchase, view the personalized reading-history shelf or ask the concierge for suggestions from purchase history. Another customer cannot access this customer’s orders or history.

## Implemented domains

- **Member:** guest/registered sessions, scrypt password hashing, server-side token expiry/logout, customer/admin roles, catalog entitlements, saved addresses.
- **Store:** administrator store/catalog creation and editing, active flags and shipping/cancellation/return policies.
- **Catalog:** search/category/publisher filters, entitled access, details, related/upsell/cross-sell and paid-history recommendations.
- **Order:** unpaid create/modify, idempotent checkout, history, buy-again, 48-hour cancellation, delivered-order returns.
- **Payment — local simulator:** demo card/bank/wallet/gift options, points/coupons, payment intents, raw-body HMAC events, replay protection, declines, refunds and balance ledgers.
- **Shipping — local simulator:** US ZIP/service rates, weekday estimates, outbound/return shipment records, administrator fulfillment and return receipt.

See docs/REQUIREMENTS.md for the full comparison, exact policies and limitations. “Implemented — demo” is not a claim of live-provider integration.

## Development and tests

    npm run dev

Vite uses http://127.0.0.1:5173 and proxies /api to port 4001. Use 127.0.0.1 consistently rather than switching to localhost; browser cookies are hostname-scoped. Set CLIENT_ORIGIN if changing the frontend origin.

    npm test
    npm run build
    npm run format:check

API suites use uniquely named local test databases and guard their exact names before cleanup. They do not delete chapterhouse_demo. The optional Playwright code uses port 4100 and chapterhouse_e2e. Real Chrome execution, real model quality and real-provider integration are not established by simulated-DOM/API tests. See docs/VERIFICATION.md for what was actually run.

## Optional local AI

Guided mode is deterministic and clearly labeled, not an LLM. Install Ollama separately, choose a compatible tool-capable model and review its license/hardware needs. Example:

    ollama pull qwen3:8b

Set AI_PROVIDER=ollama, OLLAMA_BASE_URL=http://127.0.0.1:11434, and OLLAMA_MODEL=qwen3:8b in .env and restart Node. Tools are read-only and membership-aware. The history tool returns recommendations derived from the signed-in member’s paid purchase genres, not order/customer records. Unavailable/invalid local-model responses fall back transparently to guided mode. No paid AI API is required.

## Layout

- client/src/App.jsx — original storefront with commerce integration.
- client/src/Commerce.jsx and commerce.css — customer/member/admin journeys.
- server/src/commerce — member, catalog, store, order, payment and shipping modules and OpenAPI.
- server/src/models.js — original book/session/order models, extended in place.
- server/test/commerce.test.js — domain and lifecycle integration tests.
- client/src/Commerce.test.jsx — customer/admin and root integration tests.
- docs/ARCHITECTURE.md, REQUIREMENTS.md, API.md, SECURITY.md, VERIFICATION.md — design, scope and evidence.

## Important boundaries

Run one Node process. In-process serialization, conditional stock checks, compensating actions, ledgers and idempotency protect normal demo flows; they are **not** a substitute for replica-set transactions, durable recovery/queues and payment-provider reconciliation after process/database failure. Expired holds reconcile on service use, not via a background worker.

The demo has no password recovery/email verification/MFA, real payment/carrier adapter, tax calculation, partial returns/refunds, international shipping, loyalty earning schedule or production privacy retention/deletion workflow. Authentication is implemented but not a claim of a completed security audit. Never use real customer or payment information.

The ZIP excludes .env, node_modules, database files, build output and test caches. Restore with npm ci. Application code and original covers/copy are MIT; upstream packages keep their licenses. MongoDB Community is SSPL/source-available, not OSI-approved open source. See docs/OPEN-RESOURCES.md.
