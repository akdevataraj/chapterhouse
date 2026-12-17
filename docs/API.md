# Chapterhouse v2 API

The executable OpenAPI contract is served at /api/openapi.json and the offline Swagger UI at /api-docs/. Base URL: http://127.0.0.1:4001/api.

## Member

POST /auth/register (name, email, password of 10–128 characters); POST /auth/login; POST /auth/logout; GET /auth/me. Registration cannot set a role or entitlement. Login rotates cookies and adopts only the current guest bag/history. Passwords are scrypt-hashed; the random login token is stored hashed server-side. Cookies are signed, HTTP-only, SameSite=Lax and Secure in production.

GET/POST /addresses and PUT/DELETE /addresses/:id are member-owned. Addresses contain name, email, street address, city, five-digit US ZIP, optional country=US, label and isDefault. Maximum 10 per member.

GET /wallet returns the current member’s fictional wallet, gift/points balances and ledger. No real funding or withdrawal endpoint exists.

## Store/catalog

GET /commerce/bootstrap: current member, active stores, catalogs with accessible flag, accessible publishers and simulation disclosure.

GET /books supports q, genre, sort, maxPrice, newOnly, storeId, catalogId and brand. Access is filtered on the server. GET /books/:id respects the same permissions. GET /brands; GET /catalogs; GET /books/:id/related (related, upsell and crossSell arrays); GET /books/:id/delivery?postalCode=10001&method=standard; GET /recommendations (source=order_history or popular).

GET /session; PUT /cart/:id with quantity 0–5 (zero removes); PUT /wishlist/:id with saved boolean. Maximum 20 distinct basket titles. Stored selections do not bypass current catalog permissions.

## Order and payment

POST /checkout/quote and POST /checkout/orders accept:

```json
{
  "address": {
    "name": "Demo Reader",
    "email": "reader@example.com",
    "address": "123 Storybook Lane",
    "city": "Booktown",
    "postalCode": "10001"
  },
  "shippingMethod": "standard",
  "paymentMethod": "demo_card",
  "couponCode": "READ10",
  "points": 100
}
```

Signed-in readers may send addressId instead of address. shippingMethod is standard/express. paymentMethod is demo_card/demo_bank/wallet/gift_balance; balances require membership. The server owns all prices, discounts and stock checks. A points redemption is a one-cent-per-point discount bounded by the member’s balance and merchandise total.

POST /checkout/orders requires Idempotency-Key UUID. It returns an awaiting_payment order and paymentIntentId, reserves stock/points for 20 minutes and does not claim payment success. It permits one pending order per bag. GET /account/orders triggers expired-hold reconciliation and lists up to 50 owned orders.

GET /account/orders/:id returns payment, refund, shipment and return details. PATCH /account/orders/:id modifies only an unpaid order (items/quantities, address, shipping/payment choice, coupon/points); omitted settings are preserved and the order is repriced on the server.

POST /payments/:intentId/confirm with outcome=approved/declined explicitly invokes the local provider simulator. It checks order ownership. POST /payments/webhook accepts id, intentId, amountCents, currency=USD, outcome and requires X-Payment-Signature: the lowercase hexadecimal HMAC-SHA256 of the exact raw JSON bytes. PAYMENT_WEBHOOK_SECRET can be privately configured; otherwise a demo signing key is derived from SESSION_SECRET. Neither key is exposed to clients. Unique event IDs, amount matching and intent-state checks prevent duplicate normal-process effects. No real payment gateway is contacted.

POST /account/orders/:id/buy-again revalidates current price/stock/entitlement. POST /account/orders/:id/cancel enforces the cancellation deadline and unshipped state, restores holds or creates one simulated refund. POST /account/orders/:id/returns takes a 5–500-character reason and requires delivery within the return window.

GET /shipping/quote supports ZIP, method and storeId. GET /shipments/:id verifies order ownership. All carrier events are local simulation records.

## Administrator

All /admin routes enforce the administrator role on the server. Create the first admin with npm run admin:create -- --email admin@chapterhouse.test; no default password is bundled.

- GET /admin/overview
- POST /admin/stores; PUT /admin/stores/:id (name, description, active, policies)
- POST /admin/catalogs; PUT /admin/catalogs/:id (storeId, name, public, active)
- POST /admin/books; PUT /admin/books/:id (metadata, publisher/store/catalog, integer-cent price, stock, pages, publication year, original cover template)
- PUT /admin/coupons/:code (percent, minimum subtotal, maximum discount, active, optional expiresAt)
- PATCH /admin/members/:id (role, explicit catalog entitlements); the last admin cannot be demoted
- POST /admin/shipments/:id/advance (shipped then delivered)
- POST /admin/returns/:id/receive (receive parcel, refund/restock once)

Store policies: shippingCents, freeShippingCents, cancelHours (default/maximum 48) and returnDays (default 14). A populated catalog cannot be moved to a different store. Books must refer to a catalog belonging to their store. Cross-store mixed checkout is rejected.

## Legacy compatibility

POST /orders, GET /orders and GET /orders/:id remain deprecated v1 **quick demo** routes for existing clients/tests. They never represent a paid payment. The v2 UI uses /checkout/orders and the separate payment step. Legacy basket access is now entitlement-checked and member ownership is recorded.

## Errors and protection

JSON body limit 16 KiB; strict schemas reject unexpected price/role fields. Mutating Origin headers are allowlisted. API, login, concierge and legacy-checkout request limits are configured. 400 invalid input, 401 sign-in/signature required, 403 role/origin denied, 404 missing/not-owned/not-entitled, 409 state/stock/balance/idempotency conflict, 413 too large, 429 rate limited. Public responses do not expose stack traces or password/token hashes.
