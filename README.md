# Chapterhouse · Your next chapter starts here

A complete, runnable **MongoDB + Express + React + Node.js (MERN)** educational bookstore with an editorial design and a tool-using book concierge. No paid API key is required.

> **Demo only:** checkout saves an order in MongoDB. There is no real payment, email, fulfillment, tax calculation, or physical shipment. Use fictional checkout details. Prices, stock, discounts, and ratings are illustrative.

## What is included

- Responsive React storefront with 24 classic titles and 24 original, local SVG covers.
- Genre filters, multiword title/author/tag search, sort controls, and load-more pagination.
- Book detail dialogs, persistent guest shopping bag, quantity controls, and reading-list favorites.
- Server-priced checkout, stock checks, free-shipping threshold, idempotency keys, and guest-scoped order history.
- A book concierge with visible tool-use traces and clickable catalog results.
- **Guided mode (default):** deterministic, rule-based catalog planning. Clearly labeled; it is **not an LLM**.
- **Optional local AI:** a real Ollama tool-calling loop with an allowlisted catalog tool registry, validated arguments, step limits, and transparent fallback.
- MongoDB models, non-destructive catalog seeding, input validation, signed HTTP-only guest cookies, origin checks, rate limits, and security headers.
- Architecture, API, AI-agent, security, resources/license, and verification documentation.
- API/database integration tests, simulated-DOM React component tests, and optional Chrome E2E test code.

## Quick start

### Requirements

1. **Node.js 22.12+** (tested with Node 22.21.1) and npm.
2. **MongoDB Community** running locally on port 27017, or a MongoDB connection URI you control.
3. Google Chrome (or another modern browser).

MongoDB is required: this project uses the actual database, not an in-memory JSON substitute. MongoDB Community is free/source-available under SSPL, not an OSI-approved open-source license. See docs/OPEN-RESOURCES.md.

### Windows: easiest route

Extract the ZIP to a reasonably short local path, for example C:\Projects\chapterhouse. Start your existing MongoDB service. Double-click **START-WINDOWS.cmd**. It installs dependencies if needed, creates a private .env, builds the site, and starts the server. Follow its printed address in Chrome.

Or run these commands in PowerShell from the extracted project folder:

    npm.cmd ci
    npm.cmd run setup
    npm.cmd run build
    npm.cmd start

Then open **http://127.0.0.1:4000** in Google Chrome.

On macOS/Linux, use the same commands without the .cmd suffix:

    npm ci
    npm run setup
    npm run build
    npm start

The first start inserts the catalog only if missing. Existing stock, orders, sessions, and wishlist data are preserved. Keep the server terminal open; Ctrl+C stops it.

### Configure MongoDB

Edit the root .env created by npm run setup:

    MONGODB_URI=mongodb://127.0.0.1:27017/chapterhouse_demo

If you do not have MongoDB installed but already have Docker, use the optional local-only compose.yaml:

    docker compose up -d mongodb

Do not run this alongside an existing MongoDB instance using port 27017. The compose file is a development convenience, not a hardened deployment.

### Development with hot reload

    npm run dev

- React / Vite: http://127.0.0.1:5173
- Express API: http://127.0.0.1:4000/api/health
- Vite proxies /api requests to Express, so guest cookies stay first-party.

Keep using the same hostname and port for your saved guest session. Do not switch between localhost and 127.0.0.1. Restart the server after changing .env.

## Try the project

1. Browse the shelves. Try Fiction, Mystery, or Philosophy.
2. Search “Jane Austen” and sort by price.
3. Open a book, save it to your reading list, and add it to your bag.
4. Refresh the page. Bag and reading-list data persist in MongoDB via your guest cookie.
5. Ask the concierge “A philosophy book under $10” or “Compare Meditations and The Art of War”. Expand its tool trace.
6. Open the bag. Add enough books for the $35 free-shipping threshold.
7. Go to demo checkout, choose “Use sample details,” and explicitly accept the demo checkbox.
8. Place the demo order. Check “Your demo orders” in the footer.

## Enable optional local AI (Ollama)

You do not need this to run the store. For actual LLM-based planning, install Ollama separately and use a tool-capable model that fits your machine. A suggested starter is qwen3:8b; review the model’s license and hardware requirements before downloading it.

    ollama pull qwen3:8b

Ensure the Ollama server is listening locally (the desktop app commonly manages it; otherwise run ollama serve). Set these values in .env and restart Node:

    AI_PROVIDER=ollama
    OLLAMA_BASE_URL=http://127.0.0.1:11434
    OLLAMA_MODEL=qwen3:8b

The server sends chat messages and relevant catalog data to that configured endpoint. No external paid AI provider is required. If the model is unavailable or cannot complete a tool-grounded answer, the UI explicitly says it is using guided fallback. Real-model performance depends on the model and your hardware. The supplied automated tests mock Ollama protocol responses; a real model was not downloaded or verified for this delivery.

Read docs/AI-AGENT.md for tool contracts, guardrails, privacy, and limitations.

## Commands

| Command          | Purpose                                                           |
| ---------------- | ----------------------------------------------------------------- |
| npm run setup    | Create a private .env if missing; never overwrite an existing one |
| npm run dev      | Run React + Express with hot reload                               |
| npm run build    | Build the React production bundle                                 |
| npm start        | Serve Express + the built React website on port 4000              |
| npm run seed     | Insert missing catalog records; preserve existing data            |
| npm test         | Run actual-MongoDB API tests and simulated-DOM React tests        |
| npm run test:e2e | Build and run optional Playwright tests using installed Chrome    |
| npm run test:all | Run unit/integration/component tests plus optional Chrome tests   |

API tests use a uniquely named chapterhouse_test_* database and delete only that guarded test database afterward. TEST_MONGODB_URI can point to a separate MongoDB test host; the test suite always replaces the database name. Optional browser tests use a separate chapterhouse_e2e database on the local MongoDB server and a server on port 4100. Do not point test configuration at production.

## Architecture and source map

    chapterhouse/
    ├── client/                 React storefront, dialogs, concierge, CSS
    │   ├── public/covers/      24 original SVG cover assets
    │   └── src/                App, UI components, API client, component tests
    ├── server/
    │   ├── src/agent/          Read-only tools + guided/Ollama orchestration
    │   ├── src/models.js       Book, GuestSession, Order schemas
    │   ├── src/services.js     Search, money, inventory, checkout
    │   ├── src/app.js          Validated REST API + static hosting
    │   └── test/               MongoDB/API/agent integration tests
    ├── scripts/setup.js        Safe local configuration bootstrap
    ├── tests/                  Optional Chrome E2E tests
    ├── docs/                   Architecture, API, AI, security, resources, QA
    ├── .env.example            Documented settings; no real secrets
    ├── compose.yaml            Optional local MongoDB
    ├── START-WINDOWS.cmd       Windows quick start
    └── package-lock.json       Reproducible dependency versions

- **docs/ARCHITECTURE.md** — system diagram, data model, flows, and design choices.
- **docs/architecture.svg** — standalone visual architecture diagram.
- **docs/API.md** — all routes, validation, cookie and checkout contracts.
- **docs/AI-AGENT.md** — real vs guided modes, tools, guardrails, and setup.
- **docs/SECURITY.md** — demo boundaries and production-readiness checklist.
- **docs/OPEN-RESOURCES.md** — resources, third-party licenses, and provenance.
- **docs/VERIFICATION.md** — what was actually tested and what was not.

## Troubleshooting

**MongoDB connection refused / selection timed out:** start MongoDB, verify its port, or edit MONGODB_URI. The app fails clearly rather than silently switching databases.

**Port 4000 is occupied:** stop the previous Chapterhouse terminal, or choose a different PORT. For Vite development, update the proxy target in client/vite.config.js to match. If opening the built site on a different origin, also update CLIENT_ORIGIN.

**“This request origin is not allowed”:** use the documented 127.0.0.1 URLs or set CLIENT_ORIGIN to your exact frontend origin and restart. Changing the hostname also changes browser cookie scope.

**PowerShell script execution policy blocks npm:** use npm.cmd as shown above. No policy change is needed.

**Blank page / API-only 404:** run npm run build before npm start. For development, visit Vite on port 5173, not an unbuilt backend.

**AI is labeled guided:** this is intentional without Ollama. Set AI_PROVIDER=ollama and ensure the configured model is available to enable actual local AI.

**An order is missing after clearing cookies:** guest orders are scoped to the original signed cookie. This demo has no account recovery. Do not use it as a real order system.

**Windows path-length problems:** extract to a short path such as C:\Projects\chapterhouse before npm ci.

## Distribution and license

This ZIP contains all application source, assets, docs, tests, and the dependency lockfile. node_modules, .env, local database files, logs, and build/test caches are intentionally excluded. Run npm ci to restore dependencies. The app needs Internet access for initial dependency/model downloads, then the default store uses only local assets and services.

Original application source, cover artwork, and catalog copy are MIT-licensed. Third-party libraries and MongoDB/model resources keep their own licenses. No full book text or third-party cover image is redistributed. See LICENSE and docs/OPEN-RESOURCES.md.
