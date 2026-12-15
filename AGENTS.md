# ResortStatus app: mandatory agent instructions

Read before planning: [README.md](README.md), the design spec in `docs/superpowers/specs/`, `docs/app/feature-map.md`, `docs/adr/`, and the website knowledge base in `docs/website/` relevant to the task. For anything touching the advisor, also read `docs/ai/`. Current decisions in the ADRs and the spec's decision table (D1…) override older website docs. Ask the owner only for essential unresolved inputs, and never re-ask a decided question.

## Two repos

- **This repo (`resort-status`)**: the app. Expo (React Native) + Expo Router for iOS, Android **and web**. One UI codebase; the web build will replace resortstatus.com's frontend (D5). Docs, ADRs and design live here.
- **`/Users/matheusgoncalves/CODE/GIT/is-stevens-open`**: the existing Express/TypeScript server on Heroku, which stays the backend (D3). App-facing work there goes under `/api/v3`, with zod schemas exported as OpenAPI. The app generates its types from that, never by hand.

## Engineering gates

- Strict TypeScript. Runtime validation with zod at every trust boundary (API responses, push payloads, storage reads). Infer types from schemas.
- **Never use single-character names**, in either repo: not for variables, parameters, arrow parameters, loop counters, catch bindings, destructuring or type parameters, in source, tests, scripts or plan snippets, however short the scope. Bad: `const a = await assessWithFetcher(failingFetcher)`. Good: `const failedFetchAssessment = ...`. Reviews reject any diff that adds one. See [docs/lessons-learned.md](docs/lessons-learned.md).
- Separation of concerns: pure domain helpers (forecast heat colors, verdict display rules, unit conversion) with no I/O; data access behind a small API client; UI components free of fetching logic. Prefer maintained libraries over hand-rolled code; check maintenance before adding one and record notable dependencies in an ADR.
- Each changed behavior needs positive, negative and edge-case tests. Never weaken a test to make it pass.
- **Locked design asset (D9):** the forecast temperature heat scale and its blended column transitions must render identically on iOS, Android and web. Values come only from `docs/website/assets/forecast-heat-reference.json`, which was extracted from the website source. Any change needs the owner's explicit approval.
- **UI work uses the Impeccable skill** (verify its version and commands first; report if unavailable, and never claim an invocation that didn't happen). Capture critique/audit results. No generic AI-template looks: no glassmorphism, no stock purple gradients, no emoji headings, no card-in-card.
- **AI outputs are untrusted proposals.** Verdicts come from the bounded-AI pipeline (D8) on the server. The app shows verdict, reasons and prose from one source and never mixes engine and AI fields. No AI calls from the app or per user; AI cost stays under the monthly cap (D7).
- **Data sources:** every section backed by a non-official source must respect the server's kill switches (D4). If a switch is off, the section hides cleanly and nothing breaks.
- Accessibility: WCAG 2.2 AA, large text (font scale 2.0), screen readers, reduced motion. Color is never the only cue.
- **Android verification:** follow the `android-emulator-verify` skill. Nothing runs on the owner's phone until the exact same build has passed on the emulator, and every phone pass needs the owner's go-ahead.

## Security and privacy

- No secrets in Git, logs, fixtures, docs or prompts. Secrets live in server config vars only. Never read `.env` files.
- No user accounts in v1. Favorites stay on the device. Push tokens and alert preferences are stored server-side with the minimum data needed, and are deletable on unsubscribe.
- No deployment, store submission, paid add-ons (e.g. Heroku Postgres), DNS changes, account creation or credential handling without the owner's explicit authorization for that step.

## Working with the owner

- Ask clarifying questions **one at a time**.
- Put any manual task for the owner as numbered, copy-pasteable steps **at the very bottom** of the reply, under "Your action items".
- Report for each change: decision IDs affected, repos and boundaries touched, tests run with results, design checks, assumptions, and remaining blockers. Never claim implementation or testing without evidence.
- Save progress with `/checkpoint` (the project skill).
