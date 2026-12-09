# ResortStatus checkpoint — 2026-12-09 12:50 PST

## Where we are
Website track in `is-stevens-open` (branch `feature/2026-reactivation-pre-app-development`). The AI advisor quick fixes, the deep code and security review fixes, and the "keep hard stops strict" fixes are **live on Heroku** (release v323 = `39fb7c4`; v324 set `AI_SUMMARY_SHADOW_MODE=false`, so visitors now see AI summaries). A 5-task **memory and speed plan** is done: all 5 tasks are committed (`9eb33c8..901af6c`) and the controller build is green 62/62 (observed 2026-12-09 ~12:45). Not deployed yet.

## Done (with evidence)
- AI advisor quick fixes plan (W2) done and merged to `main` by the owner (squash `b5a36f8`). Ledger archived: `docs/superpowers/plans/2026-12-08-w2-ai-quick-fixes.ledger.md`.
- Deep code review (`/code-review xhigh`, 15 findings) and `/security-review` (0 findings) over `678dc0f..b5a36f8`. 14 findings fixed over 3 review rounds in `39fb7c4`; R10 (Gate 3 blocks the tomorrow AI each evening) is deferred with Task 9b. Controller build green 57/57 at `39fb7c4` (observed 2026-12-09 ~00:00).
- Deployed: v320 `a6003ab`, v323 `39fb7c4`. Heroku config: AI model/max-tokens/timeout vars unset (Haiku 5.5 defaults), shadow mode off since 10:08 PST.
- `.claude/settings.local.json` git history checked by the owner: no credentials (only `RESORT_KEY=`).
- Heroku `log-runtime-metrics` enabled (owner). Live memory: start-up peak 360.7 MB, steady ~258–265 MB, rss≈total, one R14 (first restart only). AI live: 4 provider calls, all `ok`, 0 failures (watch file below).
- Profiling report (root causes): `is-stevens-open/.superpowers/sdd/2026-12-09-perf/REPORT.md` (raw data `/private/tmp/claude-501/s/903059285941/scratchpad/perf/`, may be cleared).
- Perf plan `is-stevens-open/.superpowers/sdd/2026-12-09-perf/PLAN.md`, each task implemented, reviewed and committed:
  - `9eb33c8` NOHRSC snowfall: 1×1 windowed reads, one shared download. Verified against the live NOAA file: all 15 values identical.
  - `7e9a1b8` per-resort road camera cache. Fixes cross-resort health/allowlist mixing; missing settings deny.
  - `3fec09c` Reddit stale-while-revalidate: 2×TTL cap, 60 s failure backoff.
  - `76804a3` coalesced identical concurrent GETs (WSDOT pass conditions and alerts ×5→1, NWS WRH ×3→1).
  - `901af6c` versioned static assets (`?v=<sha256-12>`, immutable in production on exact hash) and a cached index.html. Rendering byte-identical on 18 requests incl. malicious ones (security review).

## In progress
- Nothing running in code. Waiting on the owner's deploy of `901af6c`.

## Next steps (ordered)
1. ~~Owner deploys `901af6c`, watch memory/AI~~ Done 2026-12-09 (deploy 20:48Z, 90 min watch): start 241 MB (was 360.7 MB peak), but steady climb to 292 MB and still rising (old steady ~258–265 MB); 0 R14, 1 restart, 2 AI calls both `ok`. Prod `?v=` assets serve `max-age=31536000, immutable` (unversioned `max-age=0`); `sw.js` passes CSS/JS network-only via `fetch()`, so the HTTP cache applies. Memory climb → item 7 (`MALLOC_ARENA_MAX=2` test) now worth doing (Heroku config: owner).
2. Optional: a dev-only test that changes an asset and asserts the constants anchor still holds (review minor).
3. Plan the **AI shadow recorder** (owner chose "right after memory fixes"): Heroku Postgres (approved D12, ADR-0004), one lean table, a retention limit, a simple labeling page; `docs/ai/03-eval-plan.md` §8. Owner adds the add-on when the plan is ready; confirm the current price first.
4. Feed capture ends ~2026-12-10T00:12Z. Write `docs/ai/06-feed-capture-findings.md`, then decide Task 9b (evening tomorrow call) together with R10.
5. Website bug-fix batch (W3): client stale-cache bug, Q7 hybrid status model, Q8 daily Claude web check, deferred minors (ledger above).
   - **Stevens revisit:** both Epic sources fail in production as of 2026-12-09 (TerrainApi error; snow report "Request Rejected"); the CLOSED override hides it. Move Stevens to the shared Vail resort-data service: page-embedded `FR.*` feeds, honest UA, no faked Origin, name and wait-time normalization, existing lift icons. See `docs/onboarding/whistler-blackcomb.md` §2a–2b.
6. Whistler Blackcomb onboarding plan: `docs/onboarding/whistler-blackcomb.md` (first non-US resort; shared Vail service, DriveBC, ECCC alerts). Heroku egress test passed 2026-12-09 (both 200); Shared Vail plan written and running on `fix/vail-page-feed` (Tasks 1–2 committed `e144254`, `0e81549`; Task 3 in progress). Whistler doc §3–§8 rewritten with verified Canadian sources and the Stevens data map (2026-12-09).
7. `MALLOC_ARENA_MAX=2` set by me 2026-12-09T23:18:10Z (v326, dyno restart; the feed capture sees a cold cache around then). Baseline: v325 started 241 MB, 292 MB at +90 min, 299 MB at 23:16Z. 2 h watch running → `.capture/malloc-20261209.log`. Still optional: OpenSnow POST dedupe.

## Waiting on the owner
- Deploy after step 2: `cd ~/CODE/GIT/is-stevens-open && npm run deploy`.
- Remove the Stevens `RESORT_OVERRIDES` CLOSED entry when Stevens opens.
- Commit in resort-status: this checkpoint and `history.md`. The owner already committed the W2 ledger and the 05 Q8 row; verify with `git log`.

## Open risks / unknowns
- The steady memory creep (~222→265 MB) is not a JS leak (live heap flat). The cause outside the heap is unverified on Linux.
- Every restart costs 2 AI calls: the failure memo and the last good verdicts are in memory only (the recorder/DB fixes this).
- Only White Pass is operating, so live AI evidence is thin (4 calls).
- Mt Baker recent snowfall: the WRH/Synoptic primary (station MTB42) returns HTTP 401 in prod and locally (seen 2026-12-09 22:20Z); SNOTEL fallback serves. Pre-existing, not the Vail branch. Stevens uses WRH only as its fallback. Investigate later (token comes from weather.gov `apiKey.js`; do not evade).
- The Task 5 SW analysis says the 4 assets are network-only in `public/sw.js`; confirm in the browser after deploy.

## Resume instructions
- Read: this file → `is-stevens-open/.superpowers/sdd/2026-12-09-perf/PLAN.md` and `REPORT.md` → `task-5-report.md` → the spec `docs/superpowers/specs/2026-12-08-resort-status-app-design.md`.
- Verify:
  - `cd ~/CODE/GIT/is-stevens-open && git log --oneline -6 && git status --short && npm run build`
  - Heroku, read-only: `heroku releases -a is-stevens-pass-open -n 3` and `heroku config:get AI_SUMMARY_SHADOW_MODE -a is-stevens-pass-open`
- Background work:
  - Live log watch (`heroku logs --tail`, grep for ai-summary/memory/R14 lines) → `resort-status/.capture/ai-live-20261209.log`. Restart it if the tail dropped.
  - Feed capture `scripts/feed-capture.cjs` (PID 28478) → `.capture/feed-20261208.jsonl`, ends ~2026-12-10T00:12Z.
