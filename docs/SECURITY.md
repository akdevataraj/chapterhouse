# Security and production boundaries

This is an educational local demo, not a production-commerce security assurance.

## Implemented

- React escapes plain-text catalog/model responses; the UI does not execute model HTML.
- All cart/order money comes from MongoDB, stored/calculated in integer USD cents.
- Zod validates slugs, sizes, quantities, allowed history roles, checkout fields, and tool calls.
- Unexpected fields are rejected on cart, wishlist, checkout, and agent requests.
- Database regex search input is escaped and bounded. User JSON is not passed directly as a MongoDB query.
- Guest sessions use random UUIDs in signed HTTP-only, SameSite=Lax cookies. Production mode adds Secure.
- The setup script creates a fresh random 80-hex-character session secret. Secrets are excluded from the ZIP.
- Production mode rejects the known default/example secret and secrets shorter than 32 characters.
- Orders are always queried by both current guest session and order reference. Guest IDs and idempotency keys are omitted from order responses.
- Mutating browser requests reject non-allowlisted Origin headers. Built/dev deployments use same-origin API access.
- Helmet security headers and a production CSP; external scripts/fonts/images are not needed.
- 16-KiB JSON body cap, per-IP API/agent/checkout request limits, safe public errors.
- Per-guest in-process write lock, per-book conditional atomic stock decrement, reservation compensation, and unique checkout idempotency index.
- AI tools are read-only, allowlisted, and independently validated. The model sees no guest/customer/order data through tools.
- Express binds to loopback by default. The optional MongoDB compose port also binds only to loopback.

## Known limitations / required before going public

1. **Identity:** guests are identified by a bearer cookie, not a verified account. Cookie theft grants that session’s access. Add authentication, authorization, CSRF tokens as appropriate, recovery, secure logout, and deliberate session expiry/rotation.
2. **Crash consistency:** checkout is not a multi-document transaction on standalone MongoDB. Process/database/network failure can strand stock, processing orders, or an uncleared cart. In-process locks do not coordinate multiple Node instances. Use replica-set transactions, durable inventory reservations, crash reconciliation, and end-to-end idempotency.
3. **Payment:** there is no payment integration. Use a reputable hosted checkout and verified, idempotent server webhooks. Never collect card data through this demo form.
4. **PII:** fictional checkout data is stored in MongoDB. There is no automatic retention or user-accessible deletion/export workflow. Add consent, minimization, encryption/backup policies, retention/deletion/export, and jurisdiction-appropriate privacy review before storing real personal information.
5. **Database:** default local MongoDB and compose have no application authentication. They must remain local. Add MongoDB auth/TLS, least-privileged users, network restrictions, validated backups, and monitored migrations.
6. **Deployment:** use HTTPS, a properly configured reverse proxy, exact allowed origins, carefully configured proxy/IP trust, managed secrets, logging/redaction, monitoring, and a distributed rate limiter. Do not set permissive trust proxy simply to silence a warning.
7. **Inventory/reviews:** stock, prices, ratings, discounts, and edition descriptions are fictional demo merchandising. No reader reviews or inventory integrations are collected.
8. **LLM:** model text may hallucinate and prompt-injection resistance is not guaranteed. Tool cards and order totals are authoritative, but recommendation quality was not evaluated against a real model for this delivery. Restrict and audit model endpoints, resource usage, and privacy routing.
9. **Operations:** add request timeouts/cancellation, reconciliation alerts, graceful failure testing, availability/error budgets, security scanning, accessibility audits, browser/device QA, and dependency update policies.
10. **Business:** taxes, localization, currencies other than USD, returns, payment disputes, actual delivery, accessibility/legal requirements, edition rights, and customer support are not implemented.

## Local data and secrets

- Default app database: chapterhouse_demo. The seed script never deletes existing application data.
- API tests create a unique chapterhouse_test_* database and verify that exact name before dropping it. They do not drop chapterhouse_demo.
- Optional browser tests use chapterhouse_e2e, isolated from the application’s normal database.
- Keep .env and database files private. They are not distributed in the ZIP.
- Changing SESSION_SECRET makes existing guest cookies invalid. Rotating it does not delete database records.

## Dependency check

See VERIFICATION.md for the actual audit result and date. A clean package audit is only a point-in-time advisory check; it is not proof that the application or every dependency is secure.
