# Book concierge: guided and local-AI modes

## Honest mode distinction

**guided** is the default. It uses deterministic JavaScript rules to plan catalog searches. It is not machine learning or an LLM. It can recognize common genres, authors/titles, budgets such as “under $10,” reading moods, named-book comparisons, and shipping questions. It carries limited genre/budget context across recent user messages; it is not a general conversation engine. The latest recognizable budget wins. It may relax a mood keyword if no result exists while retaining the genre/budget filter.

**ollama** uses a locally configured tool-capable language model to decide which catalog tools to call. It is actual model-based tool orchestration, not a renamed search box. A valid final answer must follow at least one successful tool call. Result cards are assembled from executed tool results.

**fallback** means Ollama was configured but unavailable, timed out, reached its step limit, produced an invalid response, or did not produce a tool-grounded answer. A visible notice explains that deterministic guided suggestions were used instead. The app does not claim a fallback is AI output.

## Tool registry

| Tool                        | Arguments                                      | Reads                                                                                                  | Mutates data? |
| --------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ------------- |
| search_catalog              | optional query, genre, maxPrice USD, limit 1–4 | MongoDB books, sorted by rating                                                                        | No            |
| get_book_details            | id                                             | Current public book record                                                                             | No            |
| compare_books               | ids, 2–4 catalog IDs                           | Public book records for comparison                                                                     | No            |
| get_reading_recommendations | optional limit 1–4                             | Current member’s paid purchase genres mapped to entitled catalog picks; popularity fallback for guests | No            |
| shipping_policy             | empty object                                   | Fixed demo-store policy                                                                                | No            |

JSON schemas are sent to Ollama. Zod independently validates every actual tool execution. Unknown tools/properties and out-of-range limits are rejected. The agent cannot place orders, mutate a cart, read raw guest/customer/order records, execute shell commands, retrieve arbitrary URLs, or install software. Visible “Add” buttons are separate reader-initiated API actions.

## Loop

1. Validate the HTTP request and accept only user/assistant history roles.
2. Build a server-owned system instruction and include at most six recent history entries.
3. Call the fixed, server-configured Ollama /api/chat endpoint with tool definitions and stream=false.
4. Validate and dispatch at most three tool calls for that turn.
5. Append tool observations, retaining actual public books for result cards.
6. Repeat for at most four model turns, subject to a shared 45-second HTTP deadline.
7. Return concise text, catalog cards, and a tool trace, or a clearly labeled guided fallback.

Model request options ask for temperature 0.3 and num_predict 600. Models/backends may interpret options differently. Larger local models and cold starts may exceed the deadline and trigger fallback. A compatible tool-calling model is required; not all Ollama models support tools.

## Local setup

Install Ollama separately. Choose a suitable tool-capable model and review its model card/license. Example:

    ollama pull qwen3:8b

Set in the root .env:

    AI_PROVIDER=ollama
    OLLAMA_BASE_URL=http://127.0.0.1:11434
    OLLAMA_MODEL=qwen3:8b

Start the Ollama server if the desktop app has not done so, then restart the Node app. Model downloads can be several gigabytes and require sufficient RAM/VRAM. The store remains fully usable in guided mode without that download.

Try:

- “Recommend a comforting read under $15.”
- “A philosophy book under $10.”
- “Compare Meditations and The Art of War.”
- “Tell me about The Secret Garden.”
- “How much is shipping?”

A real local model was **not** installed or run during this delivery. Automated tests verify orchestration using mocked protocol responses and verify real database tools separately. Those tests do not establish real-model quality, instruction-following reliability, or hardware compatibility.

## Privacy and trust

Guided mode runs on Node/MongoDB without an external AI provider. Ollama mode sends the conversation and relevant catalog data to OLLAMA_BASE_URL. Only point that setting at an endpoint you trust. The client cannot override it.

React renders responses as plain text; no model-provided HTML or Markdown is executed. Catalog text and model output are untrusted. Tool arguments are validated, and the tool surface is read-only, but prompt injection cannot be assumed solved. Natural-language responses can still make unsupported claims. Displayed catalog cards and server-calculated checkout totals remain authoritative.

For a public service, add evaluated recommendation behavior, explicit consent for remote-model routing, cancellation/queueing, per-user quotas, better observability without raw sensitive chat logs, and a defined data retention/deletion policy.

## v2 history and permission integration

The HTTP request supplies the authenticated actor server-side, never from a caller-provided userId. Every search/detail/compare tool applies current catalog entitlements. The new read-only get_reading_recommendations tool derives genres from that member’s paid non-cancelled/non-returned purchases and returns entitled book suggestions and a generic explanation, not addresses, emails, order IDs or payment records. Guided mode recognizes purchase-history questions. This is distinct from merely carrying recent chat messages. No agent tool can place orders, confirm payments, cancel an order or change a balance.
