# ResortStatus checkpoint: 2026-12-14 12:30 PST

## Where we are
P12 History DB is live in prod (v336 deploy `73263e2`, v337 `HISTORY_ENABLED=true`), recording since 12:22 PST with
consumers off. Shadow period runs until the go-live report on 2026-12-17. Meanwhile P13 (unified rules `DayStatus`)
resumes: Task R is implemented in `is-stevens-open-batch2` but not reviewed or committed. Board: `docs/progress/board.md`.

## Done (with evidence)
- P12 release `73263e2` (36 commits on `5c41218`): history DB, lift share and snow amounts in words, finalize uses the
  live lift window. Gates on `73263e2`: `npm run build` 191/191, `npm run test:db` 4/4, lint 302 (baseline), road
  golden unchanged; reviews clean (snow rv4, rv5 and fix).
- Deploy: `heroku releases -n 3 -a is-stevens-pass-open` shows v336 "Deploy 73263e23" (12:18), v337 "Set
  HISTORY_ENABLED" (12:22). Release output: "[history] migrations up to date" on v337.
- `origin/main` = `73263e2` (owner fast-forward 2026-12-14); `is-stevens-open-next` pulled.
- `/health` 12:23: `enabled:true, leader:true, warmLoaded:true, lastErrorCode:null`.
- Prod logs (1,500 lines after deploy): 0 errors. Prod smoke 12:26 (`smoke.py https://resortstatus.com`): 6
  resorts, 0 snow numbers, 0 lift counts, 0 em dashes; 2 flags are the known "after 10 AM" time false positive.

## In progress
- P13 Task R (is-stevens-open `feat/unified-day-status`, worktree `is-stevens-open-batch2`, off `5c41218`):
  implemented 00:31, uncommitted. Plan: `docs/superpowers/plans/2026-12-14-unified-day-status.md`.

## Next steps (ordered)
1. P13: rebase `feat/unified-day-status` onto `origin/main` (`73263e2`), keeping Task R's working changes; rebuild,
   run gates.
2. Review Task R (subagent-driven flow, task reviewer), fix loop, commit; update the plan Progress table and board.
3. Ask the owner DS2b (one AskUserQuestion), then Tasks 0-10.
4. Daily: `curl -s https://resortstatus.com/health` (expect `lastErrorCode:null`).
5. 2026-12-17: owner runs the go-live report; on PASS, `HISTORY_CONSUMERS_ENABLED=true`.

## Waiting on the owner
- Go-live report on 2026-12-17, from `is-stevens-open-histrel` (built at `73263e2`):
  `DATABASE_URL=$(heroku config:get DATABASE_URL -a is-stevens-pass-open) npm run history:report -- --days 4 --health-url https://resortstatus.com/health`
  (gates 12-14 to 12-16; exit 0 = PASS). Optional early check 2026-12-15 with `--days 2`.
- Then `heroku config:set HISTORY_CONSUMERS_ENABLED=true -a is-stevens-pass-open`.
- AI decider decisions §6 #2-12 (roadmap 1b), asked one at a time near the end of P13.

## Open risks / unknowns
- Shadow transfer dropped: prod already holds every day the final-build shadow recorded (both started 2026-12-14),
  and the transfer copies only days prod lacks.
- AI summaries changed input (snow bands, `wordingStyle`): one cache regeneration per resort and scenario after
  deploy, no extra calls per summary. Not exercised with a real model locally (billed calls off).
- P12 minors on the board §4 (history road rows lack `chainsLevel`, no test for `a152fbc`, "limited, all lifts
  running", half counts as "most").
- P13 rebase onto `73263e2` may conflict in the advisor and status files the release changed.

## Resume instructions
- Read: `docs/progress/board.md`, the P13 plan above, is-stevens-open `docs/history-db.md` ("Rollout and rollback").
- Verify: `git -C /Users/matheusgoncalves/CODE/GIT/is-stevens-open fetch -q && git -C /Users/matheusgoncalves/CODE/GIT/is-stevens-open rev-parse origin/main`
  (`73263e2...`); `heroku releases -n 3 -a is-stevens-pass-open`; `curl -s https://resortstatus.com/health`.
- Background work: shadow :3002 (`is-stevens-open-shadow` at `73263e2`, history on, `resortstatus_dev`), kept until
  the 2026-12-17 report; :3001 (`is-stevens-open-batch2` at `5c41218`, history off). Both started by Claude.
