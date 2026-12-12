# ADR-0005: Short-retention history database for operations, road, weather and commute

- Status: accepted (owner decisions Q1-Q22, 2026-12-11)
- Date: 2026-12-11
- Repo: `is-stevens-open` (server + website). Shares the Postgres planned in ADR-0004.
- Inputs: `docs/website/10-day-status-scenarios.md` ("What the history DB must answer", D1-D11),
  architecture map in `is-stevens-open/.superpowers/sdd/2026-12-11-history-db/inputs.md`.

## Context

The server is one Heroku Basic web dyno with the refresh scheduler in-process and no database. Everything it knows
lives in memory and is lost on every restart (at least daily). That blocks correct verdicts:

- "Closed for the day" disappears after a restart (E3/E4).
- "Tomorrow" cannot tell a resort that ran last weekend from one that has not opened (D11; the in-memory version
  was parked because restarts and weekend-only resorts made it wrong).
- A feed error overwrites the last good resort status in cache.
- DriveBC gives no "recently reopened" (Open511 lists active events only).
- The AI last summary and the daily Google quota counter reset on restart (extra paid calls).
- No baseline for typical drive time, learned close times or weather/snow trends.

## Decision

| # | Topic | Decision |
|---|---|---|
| Q1 | Storage | Heroku Postgres Essential-0 (~$5/mo, 1 GB, 20 connections); later shared with ADR-0004 tables |
| Q2 | v1 domains | Lift/terrain ops, road conditions + alerts, weather obs + snow numbers, commute ETA samples, restart state |
| Q3 | Retention | Raw rows 14 days; daily summaries 2 seasons (730 days) |
| Q4 | Write model | Write on change (hash of a slim projection) + one heartbeat per hour per domain |
| Q5 | Read path | Memory first: requests never wait on the DB; warm-load at startup; background writes; history answered from in-memory views |
| Q6 | Layers | `src/history/` ports + adapters (Postgres, in-memory); one recorder taps existing choke points; fetchers/UI never import it |
| Q7 | Schema | Typed key columns + JSONB payload per domain family; typed daily-summary tables |
| Q8 | Libraries | `pg` only (+ `@types/pg` dev); plain numbered SQL migrations, in-repo runner, Heroku release phase |
| Q9 | Failures | Degrade to today's behaviour: bounded write queue (drop oldest, counted), retry with backoff, startup waits ≤ 3 s, warn once per outage |
| Q10 | Local/test | Homebrew `postgresql@17`; unit tests on the in-memory adapter every build; integration suite on real Postgres when `DATABASE_URL_TEST` is set |
| Q11 | v1 consumers | Restart gap, D11 v2, last-good status, AI last summary + Google quota persistence, DriveBC recently reopened. v2 (≥ 2 weeks of data): learned close times, traffic-delay signal, trends |
| Q12 | Time | `observed_at timestamptz` (UTC) + resort `local_date`, `local_minute`, `zone` computed at write |
| Q13 | Guards | Pool max 3; one batched INSERT per tick; nightly purge 03:30 America/Los_Angeles; warn at 600 MB; stop raw writes at 850 MB |
| Q14 | Security | Public data only; TLS; creds only via env, never logged; no write API; read-only debug route in dev only |
| Q15 | Rollout | `HISTORY_ENABLED` (record) and `HISTORY_CONSUMERS_ENABLED` (use), both off by default; shadow ~3 days; rollback = flags |
| Q16 | Branch | `feat/history-db` on top of `fix/vail-page-feed`; released together (flags off) |
| Q17 | Scaling | Postgres advisory lock: only the holder records, finalizes and purges; writes idempotent |
| Q18 | Build crew | Opus implements core; Sonnet tests/wiring; Opus review per slice; controller verifies gates |
| Q19 | Go-live gate | Heartbeats complete; summaries match site (2 resorts/day spot check); warm start < 5 s; growth < 30 MB/week; p95 unchanged; no write errors |
| Q20 | Feed errors | Record an outage row; never overwrite last-good data or summaries with an error |
| Q21 | Summaries | Live upsert on change; finalized 03:00 resort-local next day from raw using the site's trust rules; final rows immutable |
| Q22 | D11 v2 | Tomorrow above STAY only if lifts ran on any of the last 7 local days, or today has open terrain/lifts, or a reopen/opening date ≤ tomorrow, or an OPEN override. DB down → STAY only on an explicit not-open-yet signal |

## Consequences

- Positive: restarts stop erasing operational facts; verdicts can use "ran recently"; one billed add-on total.
- Negative: a second state store to keep consistent; one new runtime dependency (`pg`); a release-phase migration step.
- Cost: Essential-0 ~$5/mo; estimated < 30 MB/week growth, well under 1 GB with purge.
- Owner actions: approve `pg`; install local Postgres; authorize the add-on before deploy; flip flags after the gate.

## Amendment 2026-12-12: commute history is WSDOT-only

Owner decision: Google Maps Platform terms do not allow storing Google route data (traffic durations, distances), so
the history DB never stores it. WSDOT travel times (public Washington DOT data) may be stored.

- Q2 changes to: commute samples from WSDOT only. Migration `003_commute_wsdot_only.sql` drops the Google-only
  `static_duration_s` column, deletes any non-WSDOT row and makes the table refuse one (`provider` NOT NULL + CHECK).
  Both store adapters also drop such a row before writing (`src/history/storage-policy.ts`).
- WSDOT is only the fallback when Google is unavailable, and it never covers DriveBC resorts, so commute history is
  sparse.
- Q11 v2 "traffic-delay signal" can no longer be built on Google duration vs static duration. It needs a
  WSDOT-only design (or is dropped) when v2 is planned.
- The Google daily quota counter (our own request count, not Google content) is still persisted.
