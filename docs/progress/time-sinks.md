# Time sinks

Owner request 2026-12-18: track the tasks that take the most time, so they can be fixed later. Claude appends a row whenever a step takes longer than about 10 minutes or repeats. Durations are measured (agent run times, command timings), not estimates, unless marked "approx".

## Log

| Date | Task | Time | Why slow | Fix idea |
|---|---|---|---|---|
| 2026-12-17/18 | Implementer fix rounds (subagent per round) | 10 to 37 min each; override fix 7 rounds, headline removal 3, lifts tile 3 | Each round reruns `npm run build:light` + full `npm test` (222 files) + `test:db`; fixture regeneration; agent rereads context | Run only affected test files during a round, full suite once at the end; faster test runner or parallel test files |
| 2026-12-17/18 | xhigh code reviews | 7 to 21 min each, about 10 reviews | Reviewer re-derives the whole branch each time; scripted probes | One xhigh review per branch, scoped reviews at lower effort for fix rounds |
| 2026-12-17/18 | Fix loops that kept finding new edge cases | Override fix: about 8 h wall clock over 2 days | Design added surfaces and special cases (status headline, override as in-season evidence, set-aside day, quote parsing) that each spawned new findings | Question the design after 2 rounds with new findings in the same area; simplify before fixing (owner: no added requirements) |
| 2026-12-17/18 | Local gates before deploy (build, full tests, test:db) | 7 to 8 min each deploy | Full suite serial | Same as above; CI on push instead of local |
| 2026-12-17/18 | Heroku deploy | 10+ min each | Remote build reruns the full test suite | Skip tests in the Heroku build when the same commit passed locally or in CI |
| 2026-12-17/18 | Scope changes mid-work | Several hours total | Display decisions made without asking (lifts tile hidden), headline added without being asked, then reverted | Ask before any visible change; keep changes display-only or logic-only per branch |
| 2026-12-18 | Background completion notices | One deploy notice arrived 7 h late | Harness delivery delay | Check release status directly after a deploy instead of waiting on the notice |
| 2026-12-18 | Billed one-case eval check | Blocked about 3 h | No API key available to Claude locally; owner had to run it | Decide a key location Claude may load for eval runs, or make the schema check a free offline test |
| 2026-12-18 | Override simplification (one implementer run) | 48 min | Codebase-wide sweep, 158 eval cases rewritten, full gates | Same as the fix-round row |
| 2026-12-18 | Deploy push rejected (stale info) | 1 min | Local heroku remote-tracking ref out of date, so --force-with-lease refused | Run `git fetch heroku` before `npm run deploy` |
| 2026-12-18 | Requirement churn on the override (AI input, PRE_SEASON, page colour, animations) | About 3 h, 4 build and review rounds | Rules restated by Claude in its own words and confirmed; later owner corrections | Quote the owner verbatim in confirmations; never add components to a rule |
| 2026-12-18 | Test suite and Heroku build (measured) | npm test 474.5 s serial; Heroku build 855 to 925 s | Serial runner, ts-node type-check per file (163 s), 8 files waiting on real timers (143 s), suite rerun in heroku-postbuild | See test-perf-2026-12-18.md: pool, transpile-only, clear timers, local deploy gate |
| 2026-12-18 | Latent test hang | 3 min once | Route tests bind `::`, client hits `127.0.0.1`; no per-file timeout | `listen(0, "127.0.0.1")` and a runner timeout |
| 2026-12-18 | Deploy after the fast test loop (v353) | 85 s total: gate (build, type-check, 25 s suite, test:db) plus Heroku build and release | Fixed | Before: about 8 min local gates plus 14 to 15 min Heroku build |
| 2026-12-18 | Deploy gate refused the go-live build once | About 3 min | Ran `tsc -p tsconfig.json` (src only) before the deploy; the gate's `npm run type-check` also covers tests | Run `npm run type-check`, not bare tsc, before `npm run deploy` |
| 2026-12-18 | Reading prod decider rows to find the budget drain | About 20 min, 3 export retries | `heroku pg:psql` COPY text format escapes backslashes, so JSON did not parse; ad hoc scripts outside a tsconfig | Export with `COPY ... WITH (FORMAT csv, QUOTE E'\x01', DELIMITER E'\x02')`; run scratch ts with `--project tsconfig.json` |
| 2026-12-20 | Boot memory over quota (R14, up to 818 MB on 512 MB) | About 3 h: investigation 37 min, build and 3 review rounds, 2 deploys (v364, v365) | A new `Intl.DateTimeFormat` per call (43,909 per boot) left native memory the allocator kept; 6 resorts built at once stacked it | Reuse formatters (helpers/timezone.ts); watch the `Memory (MB)` scheduler line; check Heroku memory metrics after each deploy |
| 2026-12-20 | Boot concurrency limit of 2 | One extra deploy | Local boot 22 to 62 s, production 172 s; local timing did not predict prod | Measure boot time in production before limiting concurrency; v365 back to all resorts at once (84 s, peak 158 MB rss) |
