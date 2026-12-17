# Chapterhouse v2 verification record

Date: December 16, 2026 (Asia/Calcutta).

## Executed successfully

- Node.js 22.21.1 / npm on Windows, with the already-running local MongoDB service.
- npm test: **77 passed, zero failed** — 26 original API/agent tests + 31 new domain/lifecycle integration tests + 7 original React tests + 11 new commerce/root-integration React tests + 2 SVG asset checks.
- npm run build: React/Vite production bundle generated successfully.
- Runtime dependency audit (npm audit --omit=dev): zero known runtime advisories at the time of this check; not a security guarantee.
- All API suites connect to uniquely named local test databases and verify exact names before cleanup. Normal chapterhouse_demo orders, stock and accounts are not deleted by those tests.

## Added domain/lifecycle coverage

Registration and password secrecy; role escalation rejection; login/logout/revoked sessions; guest bag/history adoption and old-cookie isolation; cross-browser account persistence; catalog entitlements in details/cart/tools; publisher filtering; related/upsell/cross-sell; regional weekday ETA; address CRUD and ownership; server pricing/coupon/points math; pending holds; approved/declined payments; wallet and gift debits; insufficient balance; raw-byte HMAC signature, amount checks and webhook replay; idempotent refunds; 48-hour boundary and post-dispatch cancellation denial; delivered-order returns, return-window denial and exactly-once receipt/refund; fresh-price buy-again; unpaid order modification; hold expiry; concurrent checkout keys; store/catalog/book/coupon CRUD; admin entitlements and final-admin protection; cross-customer order/payment/shipment isolation; actual Swagger routes/spec; cross-origin rejection.

## Added React coverage (simulated DOM)

Member/store/catalog/brand navigation; explicit logout; registration without a role field; wallet/points display; address editing; related products and ZIP estimates; saved-address/payment/coupon/point selection; consent before pending checkout; explicit demo payment approval; history buy-again/cancel; unpaid modification; delivered return request; store-policy editor; administrator shipment/return actions; history-recommendation shelf; and root storefront integration with the new checkout (rather than the old quick-demo form).

## Browser preview

A live in-app-browser preview verified the built homepage, public catalog, member/catalog/brand navigation and recommendation shelf. It exposed a small overflow in the original header at a narrow embedded viewport; a scoped responsive fix was added and rechecked. This is a limited storefront preview, not a full Chrome/mobile checkout/administrator E2E audit.

## Not established by these tests

- jsdom component tests are not a physical Chrome/mobile/accessibility audit.
- No real card/bank transfer, wallet funding, live/sandbox external payment provider, refund settlement or carrier booking was performed. These adapters are local simulators.
- A real Ollama model was not downloaded or evaluated; protocol orchestration is tested using mocks and the actual read-only catalog/history tools are tested separately.
- No multi-node, process-crash, database-failure recovery, load, penetration, regulatory or production-deployment validation is claimed.

## Optional browser tests

Playwright source is provided for desktop/mobile Chrome, but its execution is separate from the counts above. Its web server uses port 4100 and a separate chapterhouse_e2e database. Installed Chrome and MongoDB are required. Do not point tests at production.

## Reproduce

    npm ci
    npm run setup
    npm test
    npm run build
    npm start

Open http://127.0.0.1:4001 and http://127.0.0.1:4001/api-docs/. Create an administrator explicitly with npm run admin:create -- --email admin@chapterhouse.test; keep the generated password private.
