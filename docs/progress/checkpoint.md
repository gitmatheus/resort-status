# ResortStatus checkpoint — 2026-12-11 10:40 PST

## Where we are
Website localhost-flawless pass (handoff `docs/handoff/2026-12-10-localhost-flawless.md`) is implemented, reviewed
and retested on localhost. Branch `fix/vail-page-feed` in `is-stevens-open` (47 commits ahead of main, not pushed).
All owner decisions D1-D7 are built. Remaining: owner review on localhost, then the owner chooses how to integrate
(no merge/push/deploy by Claude). After release: ops-history DB plan (start with the `grilling` skill).

## Done (with evidence)
- Recent Snow tile, road-warning merge, compact station forecast — `3d97164`, `6773832`, `db59e70`.
- "Closed for the day" / "Opens today" / status line / held lifts (D1, D2) — `1a37343`, `ec4ea9a`, `fe3cb65`.
- D3 feed-only Crystal night lifts, D4 backstop tests, D5 advisor pre-open reason, D6 Summit tubing-only day — `957a7cd`.
- Whole-branch review (3 reviewers: status core, fetchers/resorts, UI) + one fix wave — `f4bfbff`: sanitizer XSS,
  expired closures, White Pass opening day, Crystal wind_closure, cache rebuild loop, ECCC wind km/h exact,
  Recent Snow tile 36 h age rule (owner decision), robustness + dead code.
- Gates at `f4bfbff` (observed 2026-12-11 ~10:30): `npm run build` exit 0, "All 159 tests passed"; `npm run lint`
  305 problems (baseline); WA golden test/fixture unchanged.
- Live localhost :3001 10:36 PST: Stevens PRE_SEASON, Crystal OPERATING, Summit CLOSED "Tubing only today, no ski
  lifts", White Pass PRE_SEASON, Mt Baker MISSING_LIFTS, Whistler OPEN; Whistler console clean.
- Scenario catalog with D1-D7: `docs/website/10-day-status-scenarios.md` (committed `9515fe5`).

## In progress
- None. Ledger: `is-stevens-open/.superpowers/sdd/2026-12-10-localhost-flawless/progress.md` (gitignored).

## Next steps (ordered)
1. Owner reviews localhost :3001 (6 resorts; modals; status line).
2. resort-status docs refresh (data-sources, onboarding) for Whistler + the new status rules.
3. Owner picks integration (PR / merge / keep branch); Claude does not merge, push or deploy.
4. Post-release: ops-history DB plan (5-7 days), start with `grilling` (memory: project-ops-history-db).

## Waiting on the owner
- Localhost review and integration choice (steps 1 and 3 above).

## Open risks / unknowns
- E3/E4: lift-run tracker is in memory; lost on restart (D7 accepted until the history DB).
- D3 trade-off: with empty Crystal feed hours, real night skiing reads closed in the evening.
- Crystal weekday hours not in config (official page behind a bot check); fallback window 09:30-22:00.
- Pre-existing unregistered `tests/resort-operational-status.test.ts` fails on HEAD (1:59 AM PT case); not in the runner.
- Visitors' browsers with tz data older than BC's 2026 change may show Whistler "Data checked" 1 h early.
- F12: no SNOTEL depth floor (accepted gap).

## Resume instructions
- Read: this file, `docs/website/10-day-status-scenarios.md`, the ledger `progress.md` above.
- Verify (in is-stevens-open, Node 24.24 via nvm): `git log --oneline -3` (tip `f4bfbff`); `npm run build`
  (159 tests pass); `npm run lint` (305).
- Server: `AI_SUMMARY_ENABLED=false COMMUTE_ENABLED=false PORT=3001 ALLOWED_RESORT_KEYS=stevens-pass,crystal-mountain,summit-snoqualmie,white-pass,mt-baker,whistler-blackcomb node dist/core/server.js`
  then `curl localhost:3001/api/v2/status?resortKey=<key>`.
- Background work: none.
