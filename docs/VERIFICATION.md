# Verification record

Project: Chapterhouse MERN bookstore

Date: November 26, 2026 (Asia/Calcutta)

## Confirmed execution

- Node.js 22.21.1 and npm 10.9.4 on Windows.
- Connected to the already-running local MongoDB service.
- Non-destructive seed inserted/confirmed 24 catalog books.
- Vite production build completed successfully (React + local SVG assets).
- Express started and served the built website and API on http://127.0.0.1:4000.
- **26/26 API/database/agent tests passed**, using an actual, isolated MongoDB database.
- **7/7 React component tests and 2/2 SVG asset tests passed** in jsdom (a simulated DOM, not Chrome): 35 tests total including the API suite.
- npm audit --omit=dev reported **zero known runtime dependency vulnerabilities** at the time of the check. This does not audit application logic or prove future safety.

## API/database tests

Health/database state; non-destructive seed; genre/budget/sort filters; multiword/literal-regex search; missing titles/invalid filters; signed HTTP-only cookies; bag persistence; server-owned cents totals; rejection of forged prices and invalid quantities; removal; wishlist persistence/idempotence; guest isolation; exact shipping threshold; confirmed orders/stock decrement/empty bag; concurrent idempotent checkout; invalid/empty checkout; guest-scoped orders; reservation compensation; origin rejection; malformed/oversized JSON; budget-constrained guided search; compare/policy tools; follow-up budgets; tool allowlist/schema validation; forbidden history roles/input caps; mocked Ollama tool-call protocol; explicit offline fallback.

## React component tests

Storefront/initial eight titles; genre/multiword search; saved reading list; book details/bag/quantity interaction; demo consent/sample checkout/success receipt; mode disclosure/tool traces/catalog cards; API-failure recovery UI.

These tests exercise React event handlers, rendered DOM, and mocked API interactions. Backend persistence/authorization is covered separately by the real-MongoDB tests.

## SVG asset checks

Verified one original local cover for each of the 24 catalog titles; parsed all 24 covers, the favicon, and the architecture diagram as XML; checked that they do not reference remote images. The validation caught and corrected a duplicate SVG opacity attribute before packaging.

## Browser limitation: not verified

A request was made to open and verify the site in the user’s installed Chrome. The available browser tool did not expose a Chrome browser connector. Selecting the native Chrome window was then stopped by the computer-use safety layer because it could not verify whether the current browser URL was allowed.

That restriction was **not bypassed**. No successful visible Chrome navigation, live-browser interaction, screenshot inspection, mobile-browser rendering, physical-device test, or browser accessibility audit is claimed. The server is available for the user to open manually in Chrome at the local address above.

Optional Playwright tests for desktop/mobile Chrome are included for the recipient, but **were not executed during this delivery**. They test catalog search/sort/load-more, wishlist persistence, bag persistence/totals, demo checkout, concierge tool cards, and an overflow assertion. Use npm run test:e2e after ensuring Chrome and MongoDB are available. These optional tests use port 4100 and chapterhouse_e2e, not the default app database.

## Local-AI limitation: not verified against a real model

A real Ollama model was not installed, downloaded, or executed. The tool registry uses the real catalog, and orchestration/fallback behavior is covered by protocol mocks. Real-model compatibility, recommendation quality, latency, hardware use, and prompt-injection resistance remain unverified.

## Other limitations

No real payment, email, delivery, taxes, production load/concurrency/crash testing, replica-set transaction validation, penetration test, account system, or deployment is claimed. Read SECURITY.md before adapting the demo for real users.

## Reproduce

    npm ci
    npm run setup
    npm test
    npm run build
    npm start

In Chrome, open http://127.0.0.1:4000 manually. Optional browser tests:

    npm run test:e2e

## ZIP contents

Includes source, original assets, documentation, license, tests, scripts, compose file, and package-lock.json. Excludes .env, node_modules, database data, logs, client/dist, and test/browser caches. The recipient restores dependencies and builds from the included sources.
