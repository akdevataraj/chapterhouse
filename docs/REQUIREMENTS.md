# Customer journeys and domain implementation status — v2

Date: December 16, 2026. This is the implementation follow-up to the supplied Use Case and Online Store Architecture screenshots.

## Honest scope

Every listed journey below now has working local application code, UI/API entry points, persisted state, and automated coverage. **Payments, wallet/gift money, refunds and carrier operations are local simulators, not connections to a financial institution or shipping company.** “Implemented — demo” is not a claim of real payment collection, real shipping, production readiness, or live-provider certification. Real payment/carrier adapters still require credentials and integration work. Member authentication, ownership checks, catalog permissions, saved addresses and the inventory/order database are actual application functionality.

## Customer journey matrix

| Slide requirement                  | Status             | Where to demonstrate                                                                                                                                                      |
| ---------------------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Login and authentication           | Implemented        | Account → register/sign in; scrypt password hashing; signed HTTP-only token cookie; server-stored hashed sessions                                                         |
| Order history                      | Implemented        | Orders & tracking; signed-in history persists across browsers                                                                                                             |
| Buy again                          | Implemented        | Past-order Buy again; current stock, prices and entitlements are revalidated                                                                                              |
| Recommendations from order history | Implemented        | Reading-history shelf and concierge purchase-history tool; paid order genres, not chat history; popularity fallback when no purchase data                                 |
| Catalog/category selection         | Implemented        | Storefront category chips plus store/catalog selectors                                                                                                                    |
| Brand browsing                     | Implemented        | Publisher is the book brand; Brand / publisher selector and administrator metadata                                                                                        |
| Product selection                  | Implemented        | Book detail dialog                                                                                                                                                        |
| Tentative delivery date            | Implemented — demo | Product ZIP lookup; standard/express, US region and weekdays; no holiday/carrier feed                                                                                     |
| Related products                   | Implemented        | Related books, higher-priced same-genre alternatives when available, and cross-sell picks                                                                                 |
| Basket                             | Implemented        | Persistent member/guest bag; quantity and stock validation                                                                                                                |
| Select delivery address            | Implemented        | Account address CRUD/defaults; saved-address selection or manual guest address at checkout                                                                                |
| Payment options                    | Implemented — demo | Demo card, demo bank, wallet or gift balance; no card numbers accepted                                                                                                    |
| Gift points                        | Implemented — demo | 1 point = 1 cent; reserve at checkout; release on decline/expiry; restore on cancellation/return                                                                          |
| Payment confirmation               | Implemented — demo | Separate unpaid order and payment intent; explicit approval/decline; HMAC-verified, amount-checked idempotent webhook path                                                |
| Purchase confirmation              | Implemented — demo | Receipt/reference only after approved demo payment; pending/failed states are not presented as paid                                                                       |
| Cancel within 48 hours             | Implemented — demo | Server checks cancellation deadline and unshipped state; default 48 hours from order creation; refund, points and stock reversal exactly once in normal process operation |

The reference image skips step 4; no extra requirement was invented for that missing number.

## Architecture domain matrix

| Domain   | Status             | Implemented functionality                                                                                                                             |
| -------- | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Member   | Implemented        | Guests/registered customers; login/logout; customer/admin roles; explicit catalog entitlements; guest-to-member bag/history adoption; saved addresses |
| Store    | Implemented        | Administrator creates/edits stores, active state and policies; creates/edits store catalogs                                                           |
| Catalog  | Implemented        | Membership-aware server filters and details; publisher brands; products; related, upsell and cross-sell; paid-history recommendations                 |
| Order    | Implemented        | Create, modify unpaid orders, checkout, confirmation, history, buy-again, cancellation and return request; coupons and points                         |
| Payment  | Implemented — demo | Separate payment intent; four methods; fictional balance ledger; signed confirmation events, decline handling, idempotency and refunds                |
| Shipping | Implemented — demo | Region/service rate and delivery calculation; outbound and return shipments/tracking; admin dispatch, delivery and returned-parcel receipt            |

## Deliberate decisions

- Brand means publisher/imprint in this bookstore. The UI labels it “Brand / publisher.”
- The default catalog is public. Frankenstein demonstrates the private Reading Room catalog. Registered members initially receive its entitlement; an administrator can revoke/grant it. Server routes and read-only tools enforce the current permissions.
- New accounts receive fictional $50 wallet, $25 gift balance and 200 points. There is no real top-up, withdrawal or cash value. Points are starter/demo credits; automated earning is not modeled.
- Only one store may be checked out at a time. Store, catalog and policy creation are administrator-only.
- Merchandise prices are integer USD cents. Coupon discount precedes point redemption. Standard free-shipping eligibility uses merchandise after coupon but before points. Taxes are not modeled.
- Unpaid orders hold stock/points for 20 minutes. Expired holds are reconciled when checkout, payment or order-history services are used. There is no independent background expiry worker.
- Order modification is supported before payment only. Paid orders must be cancelled and reordered if eligible.
- Cancellation is allowed through the configured deadline, up to 48 hours by default, and before dispatch. Shipped orders use the return journey after delivery instead.
- Returns are whole-order returns within 14 days of delivery by default. An administrator receives the fictional return shipment before refund/restock. Partial returns/refunds are not modeled.
- Payment confirmation and refund operations are idempotent in normal single-process execution. They are not a crash-atomic multi-document financial transaction; see SECURITY.md before using real providers.
- All original v1 /orders APIs remain deprecated compatibility demo endpoints; the new UI uses /checkout/orders and the payment lifecycle. Legacy records remain visibly marked legacy_demo and are not treated as paid purchases.

## Verification

See VERIFICATION.md for the actual final command results. The new commerce integration suite covers all six domains, positive/negative ownership cases, coupon/points arithmetic, payment approval/decline, webhook signing/replay, refunds, returns, 48-hour cancellation and delivery-state restrictions. React tests cover the account, saved address, delivery/related products, payment selection/approval, orders, administration and the root storefront integration.

No live-provider transaction or real carrier shipment has been performed. Browser/device and real Ollama results are recorded separately from simulated-DOM and API tests; do not infer them from passing unit tests.
