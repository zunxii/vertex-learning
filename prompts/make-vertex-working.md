# Make Vertex work from a fresh checkout

## Goal and current state

Bring up the root Next.js app and the standalone `studio/` app against an owned, private Sanity dataset. First prove that a learner can browse a populated catalog and watch a lesson. Then verify grounded video search and finish the learner features defined in `AGENTS.md`.

The repo already has a home page, catalog, course and lesson pages, Clerk sign-in and sign-up, a search page and API, a Sanity schema and seed, offline YouTube ingestion, and PostHog event hooks. The seed contains 10 courses, 120 lessons, 5 instructors, and 6 categories. There are no seeded `video` documents. The downloaded directory has no Git metadata.

## Findings

| Priority | Finding | Evidence and consequence |
| --- | --- | --- |
| P0 | The current shell uses Node `20.19.6` | The locked AI SDK requires Node 22+, Portable Text requires 22.12+, and `posthog-node` needs at least 22.22.0 on the Node 22 line. Use the audited Node `22.23.5` for both apps and CI. |
| P0 | The root app has no local service configuration | The web build compiles, then fails while collecting data for `/courses/[slug]` because `NEXT_PUBLIC_SANITY_DATASET` is undefined. Course and lesson slug pre-generation calls Sanity during production builds. The README stops before Studio setup and seeding. |
| P0 | Studio deployment and dataset imports are tied to upstream defaults | `studio/sanity.cli.ts` pins an app ID. All three import scripts target `production` and use `--replace`, while ingestion reads the dataset selected by Studio config. A staging checkout can therefore read one dataset and write to another. |
| P1 | Live search has two independent prerequisites | The seed supplies lesson text, while timestamp results also need ingested chapters or captions. The search client uses the project-token Context URL documented in this checkout. Sanity’s current setup guide describes an organization endpoint with a separate Context Viewer credential. The legacy endpoint’s availability for the target project needs a live check. [Sanity Context endpoint setup](https://www.sanity.io/docs/context/configure-mcp) |
| P1 | Video timestamps are only partly grounded | `lib/search/ground.ts` verifies the lesson and curriculum, but accepts any nonnegative model-provided second. Video cards show the lesson runtime as the clip length, and a changed sort starts a fresh model request. Search currently returns one JSON response and silently cuts candidate hits at 100 before deduplication. |
| P2 | Learner progress and instructor pages are unfinished | `/my-learning` has a navigation link but no route. Course and lesson progress is hardcoded to zero, the resume link opens the first lesson, and only elapsed-time analytics estimates completion. Instructor GROQ queries exist, but there is no profile route or instructor link on course and lesson pages. |
| P2 | Publishing and analytics need operational configuration | Tagged Sanity content fetches disable time revalidation and there is no invalidation endpoint. PostHog variables are missing from `.env.example` and browser ingestion rewrites are fixed to EU. Vimeo and Bunny have embed code, while only YouTube has an ingestion adapter. |

## Implementation order

### 1. Make a fresh checkout reproducible

- Pin the verified Node version and document both install roots. Make the web `typecheck` script generate Next.js route types before invoking TypeScript. Keep the existing lockfiles unless a reproduced issue requires a dependency change.
- Keep two independent apps. Add complete setup docs and accurate env examples. Put `NEXT_PUBLIC_SANITY_PROJECT_ID`, `NEXT_PUBLIC_SANITY_DATASET`, `SANITY_API_READ_TOKEN`, and matching Clerk keys in root `.env.local`. Retain the existing Clerk URL defaults. Put matching `SANITY_STUDIO_PROJECT_ID` and `SANITY_STUDIO_DATASET` in `studio/.env`. Validate missing and blank required values with actionable errors. Document search and optional analytics configuration separately.
- Make Studio deployment use the selected project's own app ID and allow first-time registration. Have seed, Context, and video imports resolve the same configured project and dataset as ingestion. Use an empty private development dataset for the first import and make seed imports safe to repeat without replacing authored documents. Verify schema deployment and TypeGen with the locked CLI.
- Run the Studio and web dev servers, import the checked-in seed, and verify the full production build with real development credentials. Give cached Sanity reads a bounded refresh time so edits become visible without a redeploy, and verify it with a published course edit.

For an initial run before the package scripts are updated, use `npm ci` at the root and `npm ci --prefix studio`. Create a private development dataset and set both env files to it. From `studio/`, run `npx sanity login` and `npx sanity dataset import scripts/seed/seed.ndjson --dataset <dev-dataset> --missing`, substituting the configured dataset name. Start `npm run dev` in each directory. Test browsing and playback before attempting the Studio deployment or enabling search.

### 2. Prove search end to end

- Deploy the standalone Studio to the same project and dataset with schema deployment required. Try the documented `vertex-search` configuration against an owned development project and verify tool discovery, initial context, and a filtered GROQ read. If the documented URL cannot serve the project, configure the organization Context endpoint with the same scoped filter and query instructions. Give it a separate server-only Context Viewer credential and retain the project Viewer token for direct data reads. Verify the actual tool names and payloads before changing app code. [Studio deploy options](https://www.sanity.io/docs/cli-reference/deploy), [Context MCP reference](https://www.sanity.io/docs/context/mcp-reference)
- Run ingestion on one to three YouTube videos and choose a known clip from the resulting chapter or chunk data. If the existing adapter cannot obtain usable captions for the smoke sample, use an owned captioned video with an authorized timed caption export and author chapter markers as needed. Generate and import video documents, then expand coverage and report skipped and failed lessons. Canonicalize video identity consistently in ingestion, search, and grounding so URL variants can share one video record.
- Verify a video hit against the lesson’s linked video and actual chapter or chunk timestamps before emitting it. Use stored evidence for descriptions and clip boundaries, and show a length only when it can be derived from known boundaries. Keep the chapter-first lookup and transcript fallback. Bound transcript projections and page grounding work without silently discarding valid unique matches. Reuse completed results when the learner changes sort. Stream search state and validated cards over the server route while keeping counts and final ordering consistent. Add bounded input, request timing, and rate controls for the public paid endpoint. Keep empty and retryable error states distinct.

### 3. Finish the learner flows

- Add `/instructors/[slug]` using the existing instructor query, with links from course and lesson pages and a 404 for unknown slugs.
- Add a private progress store with one record per Clerk user and lesson, separate from the content used by search. Derive the user ID from Clerk on the server. Validate lesson IDs and position ranges, make writes retry-safe, and keep completion from being reset by a late position update. Protect `/my-learning` via Clerk and enforce ownership inside the progress route. Reuse progress records for catalog, course, lesson, and My Learning displays. [Clerk route handler authentication](https://clerk.com/docs/reference/nextjs/app-router/route-handlers)
- Use provider playback events for resume position. Give an explicit search `?t=` priority over saved progress, and record completion via an explicit learner action or verified playback completion. Keep general content browsing public and preserve the free-preview label, notification bell, and Notes tab behavior defined in `AGENTS.md`.
- Document the optional PostHog project token and host. Match the browser’s `/ingest` proxy and server capture to the configured region. Verify catalog view, search, lesson view, video play and progress, and a persisted lesson completion event.
- Use YouTube for the first complete release check. Full provider acceptance requires Vimeo and Bunny caption/chapter inputs and a test video for each, followed by ingestion adapters and in-site seek verification.

## Files and boundaries

- Setup and publishing work will likely touch `README.md`, both env examples and package manifests, the Node version pin, `studio/sanity.cli.ts`, the three Studio script folders, and `sanity/lib/fetch.ts`.
- Search and playback work will likely touch `app/api/search/route.ts`, `lib/search/`, `components/search/`, `sanity/lib/queries.ts`, `lib/video.ts`, and provider files under `studio/scripts/ingest/`.
- Learner and analytics work will likely touch `proxy.ts`, new instructor and My Learning routes, a progress route and store, existing catalog/course/lesson components, and PostHog configuration. Regenerate `sanity.types.ts` when schema or queries change.
- Keep Sanity read and write tokens, Clerk’s secret, OpenAI, and any Context organization token server-side. Limit Context to published course, lesson, instructor, category, and video content. Keep direct writes confined to the authenticated progress route or offline Studio imports. Protect per-user progress from shared caching. Use the existing design references and components for changes to learner screens.

## Acceptance checks and manual test steps

1. From the repo root, run `node -v`, `npm ci`, and `npm ci --prefix studio`. Run `npm run typecheck` and `npm run lint`. Until the script includes route generation, run `npx next typegen` first. From `studio/`, run `npx tsc --noEmit`, `npm run typegen`, and `npm run build` with the owned project configuration.
2. Start `npm run dev` at the root and in `studio/` in separate terminals. Open `http://localhost:3333` and verify the imported fixture counts. Visit `http://localhost:3000/` and `/courses`. Open `/courses/nextjs-app-router-in-depth` and `/lessons/nextjs-app-router-in-depth-file-system-routing`. Verify images, curriculum, lesson notes, resources, and in-page playback. Publish a harmless change in the development dataset and verify it appears after the configured refresh interval.
3. Deploy Studio and its schema to the owned development project. Verify the live MCP `tools/list`, `/initial-context`, and one filtered GROQ read. Ingest a sample with `npm run ingest:videos -- --limit=3` from `studio/`, then build and import the resulting video documents into that project and dataset.
4. Visit `/search?q=file+system+routing` for lesson matching. Search again for words from a confirmed chapter and then a transcript-only phrase. Compare each returned second to the stored source, click **Watch from**, and check playback from that time on the lesson page. Change the sort, verify the count stays accurate, and confirm the sort does not repeat the model request. Search for `qzxv98765` and verify the empty state links to the catalog.
5. Check that anonymous browsing works and `/my-learning` redirects to sign-in. Sign in as account A, play and pause partway through a lesson, revisit it, then mark it complete. Check catalog, course, lesson, and My Learning state. Sign in as account B and verify account A’s position and completion are absent. Verify search deep links override resume and check the instructor link on the course and lesson pages.
6. Verify configured analytics events in PostHog and repeat playback and seek checks for Vimeo and Bunny when caption inputs are available. Run `npm run build`, then `npm run start` and repeat the main browse, sign-in, search, and resume paths in the production server.

## Baseline verification for this audit

- Both `npm ci` installs completed. Node 20 reported engine warnings. Web `next typegen`, `npm run typecheck`, `npm run lint`, and Studio TypeScript checking passed under Node `22.23.5`.
- The Studio bundle built and local schema extraction passed under Node `22.23.5` with placeholder project coordinates. The running web dev server returned `500` for `/` and `/courses` without Sanity configuration, and `404` for `/my-learning`.
- The seed builder reproduced the committed 141 documents byte-for-byte in a temporary directory.
- The web production build compiled and passed TypeScript, then failed during page-data collection with a missing `NEXT_PUBLIC_SANITY_DATASET`. Studio deployment, schema deployment, live search, and analytics remain unverified because this checkout has no configured target credentials.

## Code and references reviewed

Reviewed both manifests and lockfiles, the env and framework configuration, routes and shared components, Sanity client and GROQ projections, Studio schemas and tooling, the seed and Context import artifacts, search grounding and transport, playback and analytics hooks, and existing design and feature prompts. Used `sanity-best-practices`, `create-agent-with-sanity-context`, `dial-your-context`, `clerk`, and `clerk-nextjs-patterns` for the audit. Consulted the installed Next.js docs for route type generation, Proxy, and build-time route generation. The first target is a private development dataset and user-owned service instances. No app code or remote project state was changed during the audit.
