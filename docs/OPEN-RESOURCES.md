# Open resources, licenses, and provenance

No paid API, proprietary image library, or purchased template is required to run Chapterhouse. Initial npm/model downloads need network access; the default site then uses local assets and services.

## Application code and art

- Original application source: MIT (see root LICENSE).
- The 24 SVG covers: original code-generated artwork created for this project, MIT. No cover images were scraped or copied from retailers/publishers.
- Catalog descriptions: original short editorial copy created for this project, MIT. Not extracts from copyrighted blurbs.
- UI uses system Arial/Helvetica/Georgia fonts; no downloaded font files are redistributed.
- Hero imagery reuses the original local SVG cover files.
- Sample checkout uses fictional data and the reserved example.com domain.

## Libraries and local infrastructure

Actual resolved versions are in package-lock.json. These packages keep their own upstream copyright/license notices in installed npm packages; our MIT license does not relicense third-party software.

| Resource                 | Purpose                              | License / note                                                                            |
| ------------------------ | ------------------------------------ | ----------------------------------------------------------------------------------------- |
| React / React DOM        | UI                                   | MIT                                                                                       |
| Vite + React plugin      | Dev server and build                 | MIT                                                                                       |
| Express                  | HTTP server                          | MIT                                                                                       |
| Mongoose                 | MongoDB ODM                          | MIT                                                                                       |
| MongoDB Community Server | Database                             | SSPL 1.0; free/source-available, **not OSI-approved open source**; distributed separately |
| Lucide React             | Icons                                | ISC; distributed with upstream package notices                                            |
| Zod                      | Validation                           | MIT                                                                                       |
| Helmet                   | HTTP headers                         | MIT                                                                                       |
| cors / cookie-parser     | HTTP middleware                      | MIT                                                                                       |
| dotenv                   | Local configuration                  | BSD-2-Clause                                                                              |
| express-rate-limit       | Local abuse limiting                 | MIT                                                                                       |
| concurrently             | Development process runner           | MIT                                                                                       |
| Supertest                | API integration testing              | MIT                                                                                       |
| Vitest                   | Component-test runner                | MIT                                                                                       |
| Testing Library          | React/user-event/assertion utilities | MIT                                                                                       |
| jsdom                    | Simulated test DOM                   | MIT                                                                                       |
| Playwright               | Optional browser tests               | Apache-2.0                                                                                |
| Prettier                 | Source formatter                     | MIT                                                                                       |
| Ollama (optional)        | Local model runtime                  | MIT runtime; model licenses vary                                                          |

MongoDB is part of the requested MERN stack. Its source-available license is distinct from the open-source application libraries. Review SSPL before providing MongoDB as a service or redistributing the database software. No MongoDB binary is included in this ZIP.

The optional qwen3:8b suggestion is not included in the ZIP. Review the exact model card/license in your registry and hardware requirements before downloading. The project does not require that particular model if another compatible tool-capable local model is configured.

## Catalog/public-domain scope

The catalog references classic works first published from antiquity through 1929, all in the U.S. public domain as of the project date, November 26, 2026. This is a **metadata/artwork demo, not a book-text distribution**. It does not include complete texts, translations, annotations, modern editions, scans, or e-book files. New translations/editions may have separate rights. Public-domain status outside the U.S. can differ.

Project Gutenberg is an optional free-reading reference, not a runtime API or content source for the local catalog. If you add actual texts/downloads later, verify each edition’s rights and the rules for your jurisdiction before redistributing it.

## Primary resource links

```text
React:                  https://react.dev/
Vite:                   https://vite.dev/
Express:                https://expressjs.com/
Node.js:                https://nodejs.org/
MongoDB Community:      https://www.mongodb.com/try/download/community
MongoDB licensing:      https://www.mongodb.com/licensing/server-side-public-license
Mongoose:               https://mongoosejs.com/
Lucide license:         https://lucide.dev/license
Zod:                    https://zod.dev/
Ollama tool calling:    https://docs.ollama.com/capabilities/tool-calling
Ollama library:         https://ollama.com/library
Project Gutenberg:      https://www.gutenberg.org/
Gutenberg permissions:  https://www.gutenberg.org/policy/permission.html
Playwright:             https://playwright.dev/
Vitest:                 https://vitest.dev/
Testing Library:        https://testing-library.com/
```

These links identify upstream resources; they are not a claim that an external service is bundled, configured, licensed for every deployment, or was live-tested during this delivery. Review upstream notices for your intended use. The runtime dependency audit and local execution results are recorded separately.

## v2 addition

Swagger UI Dist provides the self-hosted interactive API explorer (Apache-2.0 upstream license). Runtime assets remain in the installed npm package with its notices; no CDN is required. Native node:crypto supplies password hashing and HMAC support. New demo credit and carrier services are original application code, not financial or shipping-provider SDKs.
