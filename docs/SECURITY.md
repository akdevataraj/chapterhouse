# Security and production boundaries — v2

This is a local educational commerce simulator. Authentication/permissions/data ownership are implemented, but that is not a production-security certification. Do not use real card/customer information or attach live providers without additional engineering.

## Implemented

- Native scrypt password hashing with unique salts; constant-time hash comparison; no plaintext passwords in MongoDB or API responses.
- Random login tokens are SHA-256 hashed server-side. Signed HTTP-only SameSite=Lax cookies expire after seven days; Secure is enabled in production. Logout deletes that session and rotates the guest cookie. TTL cleanup complements explicit expiry checks.
- Registration cannot choose role/entitlements. Admin endpoints enforce the role server-side; the final administrator cannot be demoted. Public/details/cart/tools apply current catalog entitlements.
- Login adopts only the current secret guest session’s bag/history, reassigns ownership and removes old anonymous access. A member uses a separate private cart-session ID, not the public guest cookie ID. Logout cannot expose the previous member’s order history.
- Addresses, wallets, orders, payments, shipments and returns have ownership checks. Model tools receive no raw customer/order records.
- Server-owned integer-cent prices, coupon and points calculation, stock/point holds, conditional balance/stock decrements, single-process serialization, normal-process compensation and idempotency.
- Payment intent state is separate from order state. Raw-byte HMAC, amount/currency validation and unique events protect the local webhook emulator. Repeat approvals/refunds/return receipt do not create extra normal-process financial effects.
- Server enforces cancellation deadline and dispatch status, return delivery/window rules and legal shipment state transitions.
- Zod strict request bodies, query/slug/quantity/size bounds, escaped search regex, 16-KiB JSON cap, origin allowlist, API/login/agent limits and safe errors.
- React plain-text rendering, local original image assets, offline Swagger files with external initializer script, Helmet/CSP, and no advertising/analytics/CDN requirements.
- The setup script generates a private session secret. No fixed admin password exists; explicit CLI bootstrap prints a generated password once and refuses to overwrite an account.

## Mandatory before any real commerce deployment

1. **Crash consistency:** writes span documents without a MongoDB multi-document transaction. A process/database/network failure between a balance/stock change and its ledger/order write can require reconciliation. In-process locks do not coordinate replicas. Add replica-set transactions, durable reservation/refund state machines, an outbox/queue, background expiry and reconciliation before real payments or multiple instances.
2. **Providers:** there is no live/sandbox external gateway or carrier adapter. Demo card/bank confirmation is intentionally reader-triggered; it is not proof of bank authorization. Wallet/gift credits and refunds are fictional. Replace the adapter boundary with a verified provider integration, secrets management, signed provider-specific webhooks, disputes/refund reconciliation and operational monitoring. Never collect raw card data here.
3. **Account security:** add email verification, password recovery, stronger policy as needed, MFA/admin protection, session/device management, credential-stuffing monitoring, CSRF tokens where appropriate and a reviewed account lifecycle. Current rate limits are in-memory/IP-based, not distributed.
4. **PII/privacy:** fictional addresses/emails are stored. There is no production retention/deletion/export/consent process. Add minimization, access/audit controls, encryption/backup policies, legal/privacy review and secure operational logs. Keep .env private.
5. **Infrastructure:** local MongoDB/compose default to loopback development without an app-authenticated database user. Use auth/TLS, least privilege, private networking, hardened HTTPS/reverse proxy, correctly reviewed proxy trust, backups and restore tests.
6. **Business policies:** US ZIP-only estimates ignore holidays and real inventory/carrier cutoff constraints. Taxes, international shipping, partial returns/refunds, loyalty earning/expiry, real wallet funding/withdrawals, store settlement and legal/customer-support processes are not implemented.
7. **Model trust:** optional Ollama text can hallucinate; prompt injection is not solved. Tools are validated/read-only/entitlement-aware, but real-model quality/latency and public-service data routing need evaluation. Only point the model URL at a trusted endpoint.
8. **Assurance:** complete live-browser/mobile/accessibility/load/penetration/crash testing and provider end-to-end validation. A clean dependency audit or passing automated suite is not proof of application security.

## Tests and data preservation

Production/demo data is not deleted by seeding. API suites use guarded unique chapterhouse_test_* and chapterhouse_commerce_test_* databases; optional browser tests use chapterhouse_e2e. Administrator bootstrap refuses to modify existing accounts. The ZIP excludes .env, .git, node_modules, database/build/test artifacts and logs.

The normal v2 storefront uses the separate checkout/payment lifecycle. Deprecated v1 /orders quick-demo APIs remain available for compatibility, are entitlement-checked, and never count as paid history. Remove them before a real deployment rather than presenting them as a payment flow.
