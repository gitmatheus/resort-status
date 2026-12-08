# ADR-0002: Keep the existing server as the backend and extend it with /api/v3

- Status: accepted (owner decision D3)
- Date: 2026-12-08
- Decisions: D2 (home = cross-resort comparison), D3

## Context

- `is-stevens-open` already fetches, normalizes, schedules and advises for five resorts (Express 4 on Heroku, in-memory cache). Details: `docs/website/00-overview.md`, `02-data-sources.md`, `03-data-model-and-api.md`.
- The app can't call sources directly. Keys (WSDOT, Google Routes, Anthropic, Crystal's bearer token, Reddit) must stay server-side.
- The current API answers **one resort per request** (`/api/v2/status?resortKey=`). The home screen (D2) needs all resorts at once.
- Resort configuration is only injected into the HTML (`window.RESORT_*`); there's no JSON endpoint for it.
- No versioned contract exists. Types live in `src/core/types.ts` with no runtime schema.

## Decision

- Extend the existing server; don't port it. New app-facing endpoints go under `/api/v3` (sketch in `docs/website/03-data-model-and-api.md`): an all-resort overview, resort detail, forecast, resort config, kill-switch state, and device/alert registration.
- Define `/api/v3` request/response shapes **once with zod** in the server, export them as **OpenAPI**, and generate the app's types from that file.
- `/api/v2` stays until the website frontend is replaced (S7).

## Consequences

- **Positive:** the fastest path to UI work; no duplicated fetchers; the website and app share one source of truth.
- **Negative:**
  - The in-memory cache resets on dyno restart, and a single dyno has no horizontal-scale story.
  - Pacific Time is hardcoded in several places.
  - Push (ADR-0004) brings in the server's first database.
- **Follow-ups:** S1 builds `/api/v3` with contract tests. The app's API client validates responses with the same zod schemas.
- **Revisit if:** app traffic pushes dyno costs or latency past acceptable levels, or the codebase blocks the AI redesign. At that point, consider moving into a monorepo with the app.
