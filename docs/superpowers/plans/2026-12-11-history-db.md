# History DB Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Persist 14 days of slim operations/road/weather/commute observations plus 2 seasons of daily summaries in Postgres, so verdicts survive restarts and can use "what happened recently".

**Architecture:** A new `src/history/` module with ports (TypeScript interfaces) and two adapters (Postgres, in-memory). A recorder taps existing choke points (status-service fetch results, commute refresh, AI summary cache, scheduler tick), writes on change in batches behind a bounded queue, and keeps in-memory views that services read synchronously. Startup warm-loads views from the DB with a 3 s cap; if the DB is absent or down the app behaves exactly as today. Anything that changes what users see sits behind `HISTORY_CONSUMERS_ENABLED`, so the shadow run with only `HISTORY_ENABLED` is a true shadow.

**Tech Stack:** Node 24.24, TypeScript, Express, `pg` (node-postgres), plain SQL migrations, Heroku Postgres Essential-0.

**Spec:** `docs/adr/0005-history-db.md` (decisions Q1-Q22). Related: `docs/website/10-day-status-scenarios.md` (D1-D11, "What the history DB must answer"), ADR-0004.

**Repo / branch:** `/Users/matheusgoncalves/CODE/GIT/is-stevens-open`, branch `feat/history-db` from `fix/vail-page-feed` (tip `b673ed0`). Parked work: `git stash list` → "D11 parked 2026-12-11" (patch copy in `.superpowers/sdd/2026-12-10-localhost-flawless/d11-parked.patch`).

**Revision 2 (2026-12-11):** applied an Opus review of revision 1 (15 findings). Rejected parts: making the 850 MB stop warn-only and dropping the dev debug route, because Q13 and Q14 fixed both. Tasks 5 and 6 are swapped, so summaries come before warm start. Task 8 is split into 8a, 8b and 8c.

## Global Constraints

- Only new dependencies: `pg` (runtime) and `@types/pg` (dev), both approved 2026-12-11. Install with `--ignore-scripts`.
- Never read `.env` / `.claude/settings.local.json`; never log `DATABASE_URL` or any credential. Errors are reduced to a coarse code (`connect`, `timeout`, `auth`, `query`, `unknown`) before logging or exposing them.
- Flags (env, default off): `HISTORY_ENABLED` (record, warm-load, maintenance), `HISTORY_CONSUMERS_ENABLED` (anything user-visible: tracker/AI/quota seeding, last-good substitution, D11 v2, DriveBC recently reopened). Connection: `DATABASE_URL` (prod), `DATABASE_URL_TEST` (integration tests only).
- Pool `max: 3`, `idleTimeoutMillis: 30000`, `connectionTimeoutMillis: 3000`. TLS: ignore any `sslmode` in the URL; set `ssl: { rejectUnauthorized: false }` for every host except `localhost`/`127.0.0.1`/`::1` (Heroku standard), `ssl: false` for local hosts.
- Retention 14 days for raw observations, `outages` and `road_alert_lifecycle`; 730 days for `ops_daily`. Purge daily 03:30 America/Los_Angeles. Size: warn ≥ 600 MB, stop raw writes ≥ 850 MB (summaries and state continue). Size is read during maintenance only, never per request.
- Heartbeat: one row per (resort, domain) per 60 min when content unchanged. Write queue max 5000 rows, drop oldest, count drops. Flush retry backoff 5 s, 30 s, 2 min, 10 min (cap), reset on success.
- Startup warm-load timeout 3000 ms; requests never await the DB.
- Times: `observed_at timestamptz` UTC + `local_date date`, `local_minute smallint`, `zone text` from the resort's scheduling timezone (`src/helpers/timezone.ts` `getDateParts`, `getMinutesSinceMidnight`).
- Store slim projections only (no per-trail arrays): counts + per-lift name/status.
- No recording when a dev time override (`devTime` / `nowOverride`) is in effect.
- Gates per task: `npm run build` exit 0 (all tests pass), `npm run lint` = 305 problems, `tests/wa-road-golden.test.ts` + fixture unchanged. Integration suite (`npm run test:db`) passes against `postgres://localhost/resortstatus_test`.
- Register every new unit test file in `scripts/run-tests.ts`; integration tests live in `tests/history-db/` and run only via `npm run test:db`.
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; subagents never commit.

## Engineering Bar (owner requirement, applies to every task)

Every implementer and every reviewer must be obsessed with separation of concerns, reusability, performance and UI/UX. Answers that come from history data, whether advisor verdicts or AI text, must be accurate and smart about the many exceptions in ski operations. Each slice review checks the rules below, and any violation blocks the slice.

**Separation of concerns**
- Fetchers, parsers and UI code never import `src/history/`.
- Only these seams call the recorder: status-service, commute, the AI summary cache and the scheduler.
- Consumers read only the synchronous views (`opsView`, `alertView`, `stateView`). They never read `HistoryStore`.
- Projections, `foldRunDay`, `updateAlertLifecycle`, `hasTomorrowOpeningEvidence` and the summaries are pure functions: input in, value out, no I/O, clock passed in.
- I/O lives only in adapters (`pg/`, memory) and in `bootstrap`/`maintenance`.
- SQL appears only in `src/history/pg/`.

**Reusability**
- One rule, one place: the run rule is `foldRunDay`, the day key is `localStamp` and error mapping is `HistoryErrorCode`.
- Reuse existing helpers (`src/helpers/timezone.ts`, resort scheduling config, the trust-window resolvers). Do not copy them.
- Each port has two adapters (Postgres, memory), and every unit test runs on the memory adapter.
- Any new view or projection must work for all 6 resorts from config, with no resort-specific branches outside the existing resort config.

**Performance**
- No request path awaits the DB.
- View lookups are O(1) or O(days).
- At most one batched INSERT per table per tick.
- `sizeBytes` is read in maintenance only.
- Ops payload < 4 KB.
- Warm start < 5 s.
- Gate: p95 of `/api/v2/status` and `/api/v2/advice` on localhost, flags on vs off, differs by ≤ 10 % (measured in Task 10 Step 6 with 50 requests per resort).

**UI/UX**
- Any visible change goes through the Impeccable skill (`/impeccable` context + craft floor) and is checked at 320, 390, 768 and 1280 px.
- At-a-glance tiles stay plain: no source suffixes or attribution rows; attribution lives in modals.
- The last-good stale state reuses the existing "Data checked … ago" pattern. It adds no new banner.
- Advisor lines are short, plain and free of internal terms ("history", "coverage", "lifecycle"). They state the fact the user needs, for example "Lifts ran last Saturday" or "Highway 99 reopened 3 h ago".
- Chrome console is clean on every resort.

**Accuracy of history-derived answers (advisor and AI)**
- A history fact reaches the advisor or AI only as a structured, labelled fact with its age and coverage (for example `{ fact: "ranOnDay", localDate, liftsOpenPeak }`, `{ fact: "recentlyReopened", road, clearedAt }`). Raw rows are never passed on.
- The AI must not claim anything the facts do not support. Each new fact gets a content check in the existing AI validation layer that rejects contradictions, modelled on `ROAD_OVERSTATED_FOR_MINOR_ROADWORK`. Examples it must reject: "open tomorrow" without evidence, or "road reopened" while an alert is still active.
- Missing or thin history (less than 7 days of coverage, DB down, outage on that day) means "unknown". It never means "closed" or "did not run".
- The domain skills (`resort-status:resort-operations-specialist`, `road-travel-specialist`, `snow-conditions-specialist`) are consulted when writing fixtures and expected outputs for Tasks 4-8c.
- Every row of the edge-case matrix below has a named test in its owning task. A slice is not done until its rows pass.

**Edge-case matrix (owning task → test name)**

| Case | Expected | Owner → test |
|---|---|---|
| Weekend-only resort on a weekday | Not forced to STAY when it ran last weekend | 8a → `weekend-only resort ran last Saturday → Friday's tomorrow not forced` |
| Pre-season / "not enough coverage" | Tomorrow STAY with plain reason | 8a → `Summit pre-season Friday → tomorrow STAY with both lines` |
| Tubing-only day (Summit) | Closed for skiing; tubing line; not counted as lifts ran | 5 → `tubing-only day is not a run day` |
| Night skiing past 21:00 | Same local day; `lastRunAt` late, not a new day | 5 → `night session stays on the same local day` |
| Lagging feed "Open" after close | Recorded as effective (closed) | 4 → `records effective status after trust window` |
| Wind hold all day (lifts on hold, none open) | Counts as run attempt per existing tracker rule; AI says "on hold", not "closed" | 5 → `wind hold day folds like the tracker`; 8a → `on-hold today is evidence for tomorrow` |
| Mid-day full stop then restart | `stoppedAt` cleared by later run | 5 → `fold tracks first/last run, stop, peak and lift names` |
| Season end / closure with `reopensOn` past | Not evidence | 8a → `reopensOn in the past is not evidence` |
| OPEN override (RESORT_OVERRIDES) | Evidence; override wins | 8a → `open override is evidence` |
| SEASON_OVER override | Not evidence even if history shows runs last week | 8a → `season-over override beats recent runs` |
| Feed outage all day | Day is unknown, not "did not run" | 5 → `outage day is unknown, not a non-run day`; 8a → `outage day does not count against evidence` |
| Restart mid-day | Tracker merged, verdict unchanged | 6 → `live observation then seed → merged` |
| DST change day (LA 2027-03-14) | Correct local dates and minutes | 1 → `localStamp handles Vancouver and LA DST` |
| DriveBC feed down / stale | No alert cleared | 8b → `feed down 3 h → recentlyCleared empty`, `stale snapshot clears nothing` |
| Nightly closure window ends | Not "reopened" | 8b → `nightly window ends → not cleared` |
| AI says "open tomorrow" without evidence | Rejected by content check | 8a → `AI tomorrow-open claim without evidence is rejected` |
| AI says "reopened" with alert active | Rejected by content check | 8b → `AI reopened claim with active alert is rejected` |

## Review Focus

1. **Day boundaries across zones/DST**: an observation at 23:59 vs 00:01 resort-local (Vancouver and LA both PST/PDT per tzdata; LA DST 2027-03-14) lands on the right `local_date`. → Task 1 test `localStamp handles Vancouver and LA DST`.
2. **DB down at startup or mid-run**: site serves normally, queue bounded, one warning, recovery flushes. → Task 3 test `queue drops oldest and recovers`, Task 6 test `warm start times out at 3000 ms`.
3. **Lagging feeds recorded raw**: Crystal "Open" at 23:00 must be recorded as the *effective* status (after trust rules), else summaries say it ran at night. → Task 4 test `records effective status after trust window`.
4. **Two dynos during a restart, or a dropped lock connection**: only one writer at a time, and a writer that lost the lock regains it. → Task 2 test `idempotent insert on unique key`; Task 7 test `lock connection killed → reacquired next tick`.
5. **Feed down mistaken for "cleared" or "closed"**: an outage must not clear road alerts, overwrite last good, or count as a day without lifts. → Task 4 test `throw path serves last good`; Task 8b test `feed down 3 h → recentlyCleared empty`.

---

### Task 1: History core: types, ports, clock, in-memory adapter, flags

**Files:**
- Create: `src/history/types.ts`, `src/history/ports.ts`, `src/history/local-stamp.ts`, `src/history/memory-adapter.ts`, `src/history/config.ts`
- Test: `tests/history/core.test.ts`

**Interfaces:**
- Produces:
  - `type HistoryDomain = "ops" | "road" | "weather" | "commute"` (road alerts use the lifecycle table, not a raw domain)
  - `type ObservationKind = "data" | "heartbeat"`
  - `type HistoryErrorCode = "connect" | "timeout" | "auth" | "query" | "unknown"`
  - `interface LocalStamp { observedAt: Date; localDate: string; localMinute: number; zone: string }`
  - `localStamp(at: Date, zone: string): LocalStamp`
  - `interface ObservationRow<P> { resortKey: string; domain: HistoryDomain; kind: ObservationKind; stamp: LocalStamp; contentHash: string; keys: Record<string, number | string | boolean | null>; payload: P }`
  - `interface OpsPayload { lifts: Array<{ name: string; status: string }>; liftsOpen: number | null; liftsOnHold: number | null; liftsScheduled: number | null; liftsTotal: number | null; terrainPct: number | null; trailsOpen: number | null; trailsTotal: number | null }`
  - `interface OpsDailySummary { resortKey: string; localDate: string; firstRunAt: Date | null; lastRunAt: Date | null; stoppedAt: Date | null; peakLiftsOpen: number; maxTerrainPct: number | null; liftNamesRan: string[]; coverage: "full" | "partial" | "none"; final: boolean }`
  - `interface Outage { resortKey: string; domain: HistoryDomain | "road_alert"; startedAt: Date; endedAt: Date | null; errorKind: string }`
  - `interface RoadAlertLifecycle { resortKey: string; alertId: string; severity: string; roadClosed: boolean; firstSeenAt: Date; lastSeenAt: Date; missedFetches: number; clearedAt: Date | null; headline: string }`
  - `interface HistoryStore { insertObservations(rows: ObservationRow<unknown>[]): Promise<void>; upsertOutage(o: Outage): Promise<void>; upsertOpsDaily(s: OpsDailySummary): Promise<void>; listUnfinalizedBefore(localDate: string): Promise<Array<{ resortKey: string; localDate: string }>>; loadOpsDay(resortKey: string, localDate: string): Promise<ObservationRow<OpsPayload>[]>; upsertAlertLifecycle(a: RoadAlertLifecycle[]): Promise<void>; putState(key: string, value: unknown): Promise<void>; loadWarm(sinceLocalDate: string): Promise<WarmSnapshot>; purge(now: Date): Promise<{ raw: number; summaries: number }>; sizeBytes(): Promise<number>; close(): Promise<void> }`
  - `interface WarmSnapshot { opsDaily: OpsDailySummary[]; alertLifecycles: RoadAlertLifecycle[]; openOutages: Outage[]; state: Record<string, unknown>; lastHashes: Record<string, { hash: string; observedAt: Date }>; coverageStart: Record<string, string> }` (lastHashes key = `${resortKey}|${domain}`; coverageStart = resortKey → earliest `local_date` with an ops observation)
  - `interface LeaderLock { isLeader(): boolean; tryAcquire(): Promise<boolean>; release(): Promise<void> }`
  - `createMemoryHistoryStore(): HistoryStore`; `createMemoryLeaderLock(): LeaderLock` (always leader)
  - `historyConfig(): { enabled: boolean; consumersEnabled: boolean; databaseUrl: string | null }` reading env once per call.

- [ ] **Step 1: Write failing tests** in `tests/history/core.test.ts`: `localStamp handles Vancouver and LA DST` (2026-12-11T07:59Z Vancouver → localDate 2026-12-10, minute 1439; 08:01Z → 2026-12-11 minute 1; 2027-03-14T09:59Z LA → 2027-03-14 01:59; 2027-03-14T10:00Z LA → 03:00), `memory store round-trips observations, outages and daily summaries`, `memory store purge removes raw/outages/lifecycles > 14 days and summaries > 730 days`, `historyConfig defaults off`.
- [ ] **Step 2: Run** `NODE_ENV=test npx ts-node tests/history/core.test.ts` → FAIL (modules missing).
- [ ] **Step 3: Implement** the files above. `localStamp` uses `getDateParts`/`getMinutesSinceMidnight` from `src/helpers/timezone.ts`.
- [ ] **Step 4: Run** test → PASS; register in `scripts/run-tests.ts`; `npm run build` → exit 0.
- [ ] **Step 5: Commit** `feat(history): core types, ports, local stamps and in-memory store`.

### Task 2: Postgres adapter, migrations, release phase

**Files:**
- Create: `src/history/pg/pool.ts`, `src/history/pg/pg-store.ts`, `src/history/pg/migrate.ts`, `migrations/001_history.sql`
- Modify: `package.json` (deps `pg`, dev `@types/pg`; scripts `"migrate": "node dist/history/pg/migrate.js"`, `"test:db": "ts-node scripts/run-db-tests.ts"`), `Procfile` (add `release: npm run migrate`). Read SQL from `path.join(__dirname, "../../../migrations")` (resolves from both `src/` and `dist/`).
- Create: `scripts/run-db-tests.ts`, `tests/history-db/pg-store.test.ts`, unit test `tests/history/pg-config.test.ts`

**Interfaces:**
- Consumes: Task 1 `HistoryStore`, row types.
- Produces: `buildPgConfig(databaseUrl: string): PoolConfig` (strips `sslmode`, applies the TLS rule); `createPgHistoryStore(databaseUrl: string): HistoryStore`; `runMigrations(databaseUrl: string): Promise<string[]>` (returns applied file names; table `schema_migrations(name text primary key, applied_at timestamptz)`); `migrateMain(env): Promise<number>` (exit code: 0 and log `no DATABASE_URL, skipping migrations` when unset; non-zero only on a real failure).

Schema (`001_history.sql`). Every raw table has `resort_key text, kind text, observed_at timestamptz, local_date date, local_minute smallint, zone text, content_hash text, payload jsonb`, unique `(resort_key, observed_at, content_hash)`, index `(resort_key, local_date)`:
- `ops_observations` + `lifts_open int, lifts_on_hold int, lifts_scheduled int, lifts_total int, terrain_pct real, trails_open int, trails_total int`
- `road_observations` + `direction text, level text, road_closed boolean`
- `weather_observations` + `temp_c real, precip_type text, snow_24h_in real, snow_48h_in real`
- `commute_samples` + `direction text, duration_s int, static_duration_s int, provider text`
- `outages(resort_key, domain, started_at timestamptz, ended_at timestamptz null, error_kind text)` PK `(resort_key, domain, started_at)`
- `ops_daily(resort_key, local_date, first_run_at, last_run_at, stopped_at, peak_lifts_open int, max_terrain_pct real, lift_names_ran text[], coverage text, final boolean, updated_at)` PK `(resort_key, local_date)`
- `road_alert_lifecycle(resort_key, alert_id, severity, road_closed boolean, first_seen_at, last_seen_at, missed_fetches int, cleared_at timestamptz null, headline)` PK `(resort_key, alert_id)`
- `app_state(key text primary key, value jsonb, updated_at timestamptz)`

- [ ] **Step 1: Install** `npm install pg @types/pg --ignore-scripts`; verify `package-lock.json` adds only `pg*` packages and their declared deps.
- [ ] **Step 2: Write failing tests.** Unit (`tests/history/pg-config.test.ts`): `migrate without DATABASE_URL exits 0 and logs skip`, `sslmode in URL is ignored and remote host gets ssl`, `localhost gets ssl false`, `error message never contains the URL`. Integration (`tests/history-db/pg-store.test.ts`): `migrations apply once and are idempotent`, `idempotent insert on unique key` (same row twice → count 1), `upsertOpsDaily keeps final rows immutable`, `loadWarm returns 14 days of daily rows, open outages, lastHashes and coverageStart`, `purge deletes by age per table`.
- [ ] **Step 3: Implement** `scripts/run-db-tests.ts`: reuses `buildTestEnv` from `scripts/run-tests.ts`, reads only `DATABASE_URL_TEST`, refuses (exit 1) any URL whose host is not local **and** whose database name does not end in `_test`, prints "skipped: DATABASE_URL_TEST unset" and exits 0 when unset.
- [ ] **Step 4: Run** `DATABASE_URL_TEST=postgres://localhost/resortstatus_test npm run test:db` and the unit test → FAIL.
- [ ] **Step 5: Implement** pool, store (one multi-row `INSERT ... ON CONFLICT DO NOTHING` per table per batch; `upsertOpsDaily` uses `ON CONFLICT ... DO UPDATE ... WHERE NOT ops_daily.final`), migrate runner (transaction per file).
- [ ] **Step 6: Run** both → PASS; `npm run build` → exit 0.
- [ ] **Step 7: Commit** `feat(history): postgres store, SQL migrations and release-phase migrate`.

### Task 3: Recorder: projections, change detection, heartbeat, outages, bounded queue

**Files:**
- Create: `src/history/projections.ts`, `src/history/recorder.ts`
- Test: `tests/history/recorder.test.ts`

**Interfaces:**
- Consumes: Tasks 1-2.
- Produces:
  - `projectOps(effective: EffectiveResortView, now: Date): { keys; payload: OpsPayload } | null`, where `EffectiveResortView` is the object already passed to `recordEffectiveLiftObservation` (after trust window and D2 per-lift demotion). Returns null on `error`.
  - `projectRoad(road: RoadStatus)`, `projectWeather(w: WeatherStationData, report: ResortSnowReport | null)`, `projectCommute(e: CommuteEstimate, direction: string)`
  - `class HistoryRecorder { constructor(store: HistoryStore, lock: LeaderLock, opts?: { maxQueue?: number; heartbeatMs?: number; now?: () => Date; debounceMs?: number }); seedFromWarm(s: WarmSnapshot): void; observe(resortKey: string, zone: string, domain: HistoryDomain, projection: { keys; payload } | null, errorKind?: string): void; flush(): Promise<void>; stats(): { queued: number; dropped: number; lastErrorCode: HistoryErrorCode | null; leader: boolean } }`
  - `getHistoryRecorder(): HistoryRecorder | null` (null when `HISTORY_ENABLED` off) and `setHistoryRecorderForTests(r: HistoryRecorder | null)`.
- Hash: SHA-256 of stable-stringified `keys + payload` (sorted keys). Heartbeat row (kind `heartbeat`) when unchanged ≥ 60 min since last write for that `(resort, domain)`.
- Outages: `projection === null` with `errorKind` opens one outage per `(resort, domain)`; the next good observation closes it. Open outages from `seedFromWarm` are reused, not duplicated.
- `flush()` is single-flight: concurrent callers share the in-flight promise; a call during backoff returns immediately. Writes happen only when `lock.isLeader()`; non-leaders keep views and hashes in memory.

- [ ] **Step 1: Failing tests**: `writes on change only`, `heartbeat after 60 min unchanged`, `error opens one outage and closes on recovery`, `open outage from warm snapshot is closed, not duplicated`, `queue drops oldest and recovers` (maxQueue 3, store rejects twice then accepts → dropped 1, flushed rest, one `console.warn` per outage), `concurrent flush calls write once`, `backoff schedule 5 s, 30 s, 2 min, 10 min`, `non-leader writes nothing but keeps hashes`, `projectOps omits trails array` (Whistler fixture `tests/fixtures/vail/whistler-lift-page.html` via existing parser → lift names/statuses, no trail list; JSON < 4 KB).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS, register, build. **Step 5: Commit** `feat(history): recorder with change detection, heartbeats, outages and single-flight flush`.

### Task 4: Wire recording into existing choke points; last-good on error

**Files:**
- Modify: `src/core/status-service.ts` (resort, road and weather results; error-return path ~:272 and throw path ~:295), `src/core/commute.ts` (`refreshCommuteCache`), `src/scheduling/background-scheduler.ts` (`refreshCachesForResort` end → `getHistoryRecorder()?.flush()`)
- Create: `src/history/last-good.ts`
- Test: `tests/history/wiring.test.ts`

**Interfaces:**
- Consumes: Task 3 `getHistoryRecorder`, projections.
- Produces: `rememberLastGood(resortKey: string, status: ResortStatus, at: Date): void`; `lastGoodFor(resortKey: string, now: Date, maxAgeMs = 3_600_000): (ResortStatus & { staleSince: Date }) | null`.

Rules:
- Record the **effective** view at the `recordEffectiveLiftObservation` call site (status-service.ts ~:278).
- Q20 last-good: a separate no-TTL map in `last-good.ts`, written only from non-error statuses. On the error-return **and** the throw path, record an outage; when `HISTORY_CONSUMERS_ENABLED` is on and `lastGoodFor` returns a status ≤ 60 min old, pass it to `buildStatusResponse` with its own `lastChecked` and a `staleSince` marker. Older than 60 min, or flag off → today's behaviour. Never feed a last-good status to the lift-run tracker.
- Commute: record a sample only when `refreshed` is true, `estimate.fetchedAt` changed since the last sample and the provider is not unknown. Never record `debug` requests.
- No recording under dev time.

- [ ] **Step 1: Failing tests**: `records effective status after trust window` (Crystal lagging fixture at 23:00 → recorded `liftsOpen` 0), `error-return path serves last good when consumers on`, `throw path serves last good`, `TTL-expired cache entry still yields last good`, `last good older than 60 min is not served`, `consumers off → error served as today but outage recorded`, `last good never reaches the tracker`, `Google failure → no commute sample, zero extra Google calls`, `no recording under devTime`, `HISTORY_ENABLED off → no recorder calls`.
- [ ] **Steps 2-4: Run fail → implement → pass, build.** **Step 5: Commit** `feat(history): record effective observations and serve last good on feed errors`.

### Task 5: Daily summaries: shared fold, live upsert, finalize with catch-up

**Files:**
- Modify: `src/services/resort-operations/lift-run-tracker.ts` (extract pure `foldRunDay`; `InMemoryLiftRunStore.record` calls it, behaviour unchanged)
- Create: `src/history/summaries.ts`
- Modify: `src/history/recorder.ts` (ops observation → live `upsertOpsDaily`), `src/scheduling/background-scheduler.ts` (03:00 local per timezone group, plus once at startup: `finalizePendingDays`)
- Test: `tests/history/summaries.test.ts`

**Interfaces:**
- Produces:
  - `foldRunDay(prev: LiftRunDay | null, obs: { at: Date; liftsOpen: number; liftsOnHold: number; liftNames: string[] }, window: OperatingWindow): LiftRunDay` (the single run rule: `liftsOpen + liftsOnHold > 0` inside the window; a later run clears `stoppedAt`)
  - `toOpsDailySummary(resortKey: string, localDate: string, day: LiftRunDay, peak: { liftsOpen: number; terrainPct: number | null }): OpsDailySummary`
  - `finalizeOpsDay(store: HistoryStore, resortKey: string, localDate: string): Promise<OpsDailySummary | null>` (recomputes from `loadOpsDay` raw rows via `foldRunDay`, sets `final: true`; no-op if no raw rows)
  - `finalizePendingDays(store: HistoryStore, today: (resortKey: string) => string): Promise<number>` (finalizes every non-final row from `listUnfinalizedBefore` with `local_date` < that resort's today; idempotent)

- [ ] **Step 1: Failing tests**: `foldRunDay parity with InMemoryLiftRunStore on a fixture day` (same observations → identical day), `fold tracks first/last run, stop, peak and lift names`, `finalize recomputes from raw and marks final`, `observations after finalize do not change a final row`, `restart at 04:00 finalizes yesterday`, `Whistler 00:30 local belongs to the new day`, `tubing-only day is not a run day`, `night session stays on the same local day`, `wind hold day folds like the tracker`, `outage day is unknown, not a non-run day` (`coverage` comes from in-window observations vs outages; `ranOnAnyOfLastDays` ignores `none` days and treats them as unknown).
- [ ] **Steps 2-4** (existing lift-run tracker tests must stay green). **Step 5: Commit** `feat(history): shared run fold, daily summaries and finalize catch-up`.

### Task 6: Warm start and persistent views (tracker, alerts, state)

**Files:**
- Create: `src/history/views.ts`, `src/history/bootstrap.ts`
- Modify: `src/services/resort-operations/lift-run-tracker.ts` (add `seedDay(resortKey, day: LiftRunDay)`, merging), `src/core/server.ts` (call `bootstrapHistory()` before `startBackgroundScheduler()`, awaited with 3000 ms cap), `src/services/ai-summary/ai-summary-cache.ts` (persist last-known-good via `putState("ai:<resort>:<scenario>")`), `src/core/commute.ts` (persist `googleRequestsToday`, its America/Los_Angeles date and `googleDisabledUntil` via `putState("commute:google-quota")`)
- Test: `tests/history/warm-start.test.ts`

**Interfaces:**
- Consumes: Task 5 `toOpsDailySummary`/`foldRunDay`, Task 3 `seedFromWarm`.
- Produces:
  - `bootstrapHistory(opts?: { timeoutMs?: number }): Promise<{ loaded: boolean; ms: number; reason?: string }>`
  - `opsView: { ranOnAnyOfLastDays(resortKey: string, localDate: string, days: number): boolean; daily(resortKey: string, localDate: string): OpsDailySummary | null; coverageStart(resortKey: string): string | null }` (today's entry folds live observations through `foldRunDay`)
  - `alertView: { recentlyCleared(resortKey: string, now: Date, withinHours: number): RoadAlertLifecycle[] }`
  - `stateView: { get<T>(key: string): T | null }`
- Warm load always runs when `HISTORY_ENABLED` (to measure Q19's < 5 s): reads 14 days of `ops_daily`, alert lifecycles from the last 48 h, open outages, all `app_state`, `lastHashes`, `coverageStart`, and seeds the recorder and views.
- Seeding behaviour that users can see (tracker today/yesterday, AI last-known-good, Google quota) happens only when `HISTORY_CONSUMERS_ENABLED` is on.
- `seedDay` merges with what is already live: earliest `firstRunAt`, latest `lastRunAt`, `stoppedAt` kept only if no run is later. A warm load that resolves after the timeout is discarded and logged once; live state wins. `lastHashes` merge keeps the newer `observedAt`.

- [ ] **Step 1: Failing tests**: `warm start seeds tracker so closed-for-the-day survives restart` (consumers on; today's summary stoppedAt 16:05 → `isOutsideHours` true at 17:00 in a fresh process), `consumers off → tracker empty after warm start`, `live observation then seed → merged`, `late warm result is discarded`, `warm start times out at 3000 ms` (store never resolves → `{ loaded: false, reason: "timeout" }`, server proceeds), `AI last-known-good restored without a paid call`, `Google quota and disabled-until restored for the same LA date and reset for a new date`.
- [ ] **Steps 2-4.** **Step 5: Commit** `feat(history): warm start, merged tracker seed and restart state`.

### Task 7: Purge, size guard, leader lock

**Files:**
- Create: `src/history/pg/leader-lock.ts`, `src/history/maintenance.ts`
- Modify: `src/scheduling/background-scheduler.ts` (03:30 America/Los_Angeles daily: `runHistoryMaintenance`; every tick while not leader: `lock.tryAcquire()`), `src/core/server.ts` (SIGTERM → `lock.release()` and final `flush()`), `src/history/recorder.ts` (raw-write stop flag)
- Test: `tests/history/maintenance.test.ts`, integration `tests/history-db/leader-lock.test.ts`

**Interfaces:**
- Produces: `createPgLeaderLock(databaseUrl: string): LeaderLock`: a dedicated `pg.Client` outside the pool with `keepAlive: true`, holding `pg_try_advisory_lock(hashtext('resortstatus-history'))`. On client `error` or `end`, leader becomes false and the client is discarded; the next `tryAcquire` opens a new one. `runHistoryMaintenance(store: HistoryStore, now: Date): Promise<{ purged: { raw: number; summaries: number }; sizeBytes: number; rawWritesStopped: boolean }>` (also calls `finalizePendingDays`; caches `sizeBytes` for health).

- [ ] **Step 1: Failing tests**: `purge runs once per day at 03:30 LA` (scheduler deps clock), `size ≥ 600 MB warns once`, `size ≥ 850 MB stops raw writes but not summaries/state`, `non-leader retries every tick`. Integration: `second client gets false`, `lock connection killed → leader false → reacquired next tick` (terminate the backend with `pg_terminate_backend` from a second connection), `release frees the lock for another client`.
- [ ] **Steps 2-4.** **Step 5: Commit** `feat(history): nightly purge, size guard and dedicated leader lock`.

### Task 8a: D11 v2 tomorrow evidence (behind `HISTORY_CONSUMERS_ENABLED`)

**Files:**
- Modify: `src/services/resort-operations/service.ts`, `src/advisor/ResortConditionsAdvisor.ts`
- Reference only: parked stash part 1 (`git stash show -p stash^{/D11 parked}`), which this replaces.
- Test: `tests/history/d11-v2.test.ts`

**Interfaces:** Consumes Task 6 `opsView`. Produces `hasTomorrowOpeningEvidence(input: { resortKey: string; todayLocalDate: string; liftsOpen: number; liftsOnHold: number; liftsScheduled: number; terrainPercent: number | null; closure: ResortOperationsClosure | null; overrideOpen: boolean; historyAvailable: boolean; notOpenYetSignal: boolean }): boolean`.

Q22 rule: `historyAvailable` = consumers on **and** warm load succeeded **and** `opsView.coverageStart(resort) ≤ today − 7`. When available: true if `ranOnAnyOfLastDays(resort, today, 7)` or open lifts/terrain now or a closure `reopensOn` in [today, tomorrow] or `overrideOpen`. When not available: true unless `notOpenYetSignal` (PRE_SEASON closure or Summit "not enough coverage … spinning lifts" text). No evidence → STAY, support "No ski lifts announced for tomorrow", reason "Lifts: no ski lifts announced for tomorrow" (+ "Tubing open tomorrow, no ski lifts" on a Summit tubing day).

- [ ] **Step 1: Failing tests**: `Summit pre-season Friday → tomorrow STAY with both lines`, `weekend-only resort ran last Saturday → Friday's tomorrow not forced`, `4 days of coverage → fallback branch`, `restart at 22:00 with history loaded → not forced`, `history unavailable → STAY only with not-open-yet signal`, `Mt Baker closed today reopens tomorrow → not forced`, `reopensOn in the past is not evidence`, `open override is evidence`, `season-over override beats recent runs`, `on-hold today is evidence for tomorrow`, `outage day does not count against evidence`, `AI tomorrow-open claim without evidence is rejected`, `consumers off → today's behaviour`.
- [ ] **Steps 2-4.** **Step 5: Commit** `feat(advisor): D11 v2 tomorrow evidence from ops history`.

### Task 8b: DriveBC alert lifecycle and "recently reopened"

**Files:**
- Create: `src/history/alert-lifecycle.ts`
- Modify: `src/core/status-service.ts` (update lifecycle after a road-alert assessment), `src/core/road-alerts/road-alert-service.ts` (read `alertView`), AI summary input (`recentlyReopened` for DriveBC)
- Test: `tests/history/alert-lifecycle.test.ts`

**Interfaces:** Produces `updateAlertLifecycle(prev: RoadAlertLifecycle[], fetch: { ok: boolean; stale: boolean; at: Date; events: Array<{ alertId: string; severity: string; roadClosed: boolean; headline: string }> }): RoadAlertLifecycle[]`.

Rules (Q6: lifecycle lives in the history layer, fetchers unchanged): update only from a non-null, non-stale assessment (`ok && !stale`); a null result, timeout or stale snapshot changes nothing. Judge presence on the unfiltered corridor events, before `isScheduleInEffect`. An alert absent from 2 consecutive successful fetches gets `clearedAt` = time of the second miss; reappearing resets `missedFetches` and `clearedAt`. Recording runs with `HISTORY_ENABLED`; showing "recently reopened" needs consumers on.

- [ ] **Step 1: Failing tests**: `feed down 3 h → recentlyCleared empty`, `stale snapshot clears nothing`, `nightly window ends → not cleared`, `absent twice → cleared, once → not`, `alert reappears → clearedAt reset`, `DriveBC alert cleared 3 h ago → recentlyReopened true`, `AI reopened claim with active alert is rejected`, `consumers off → no recentlyReopened`.
- [ ] **Steps 2-4.** **Step 5: Commit** `feat(history): DriveBC alert lifecycle and recently reopened`.

### Task 8c: Parked advisor lines (not history; diff against 617a9ba first)

**Files:** `src/advisor/advisor-message-helpers.ts`, advisor ops line site from the stash; test `tests/d11-parked-lines.test.ts`.

- [ ] **Step 1:** Diff stash parts 2-3 (operations numbers line "Operations: partial — 15/15 lifts, 84/295 runs (28%)"; "Roadwork" lines render as Caution) against `617a9ba`. Drop anything D8 already covers and note what was dropped.
- [ ] **Step 2: Failing tests** for what remains: `Whistler GO shows the operations line with counts`, `Roadwork caution renders as Caution once`, `no ops line when counts are unknown`.
- [ ] **Steps 3-4.** **Step 5: Commit** `feat(advisor): operations numbers line and roadwork caution`.

### Task 9: Health, dev debug route, docs and owner runbook

**Files:**
- Modify: public `/health` → add only `history: { enabled, consumersEnabled, leader, warmLoaded, lastErrorCode }`. Protected cache-status route → full block `{ queued, dropped, lastErrorCode, sizeBytes (from last maintenance), lastMaintenanceAt, openOutages }`. No URL, host or user anywhere.
- Create: `src/routes/historyDebugRoute.ts` (GET `/api/dev/history?resortKey=` → last 2 days of ops daily + outages; registered only when `NODE_ENV !== "production"`, per Q14)
- Create: `docs/history-db.md` in is-stevens-open (local setup, flags, migrate, purge, rollback)
- Resort-status: update `docs/website/10-day-status-scenarios.md` (D11 v2 decided via ADR-0005), checkpoint.
- Test: `tests/history/health.test.ts` (`public health exposes no error text or size`, `health does not query the DB`, `debug route absent in production`)

- [ ] **Steps 1-4** (fail → implement → pass → build). **Step 5: Commit** `feat(history): health fields, dev debug route and runbook`.

### Task 10: Shadow validation tooling and go-live gate

**Files:**
- Create: `scripts/history-shadow-report.ts` (`npm run history:report` → per resort per day: heartbeat coverage % measured only inside that resort's refresh window (skipping the scheduler's 23:30-03:00 quiet hours and seasonal-closure skips), first/last run, peak lifts, outages, DB size, write errors; reads via `DATABASE_URL`, read-only)
- Test: `tests/history-db/shadow-report.test.ts` (seeded rows → expected report lines, quiet hours excluded)

- [ ] **Steps 1-4.** **Step 5: Commit** `feat(history): shadow report for the go-live gate`.
- [ ] **Step 6: Localhost shadow run** (controller): local Postgres, `HISTORY_ENABLED=true`, consumers off, `:3001` for ≥ 2 h across a restart. Pass when `npm run history:report` shows complete in-window heartbeats, warm start < 5 s in logs, no write errors, site output is byte-identical to a flags-off run for the same resorts, and p95 latency of status/advice (50 requests per resort) is within 10 % of flags off. Then turn consumers on locally and recheck Whistler, Summit and Crystal verdicts in Chrome.
- [ ] **Step 7: Whole-branch Opus review against the Engineering Bar and edge-case matrix → one fix wave → gates → localhost retest.**

### Task 11: Carry local shadow data into the live DB (owner requirement 2026-12-11)

Shadow data collected on localhost counts as real history. If it passes the quality gate, it is copied into the live Heroku DB at release, so D11 v2 and the summaries start with days of history instead of zero.

**Files:**
- Create: `scripts/history-transfer.ts` (`npm run history:transfer -- --from <url> --to <url> [--apply] [--since YYYY-MM-DD]`)
- Create: `src/history/transfer.ts` (pure planning: what to copy, given source and target snapshots)
- Test: `tests/history/transfer.test.ts` (unit, memory stores), `tests/history-db/transfer.test.ts` (integration between two schemas or two local DBs)

**Interfaces:** `planTransfer(source: TransferSnapshot, target: TransferSnapshot, opts: { since?: string }): TransferPlan`. `TransferPlan` = per resort: raw/outage/lifecycle rows to copy, `ops_daily` rows to copy, days skipped with a reason. `TransferSnapshot` is read through a new `HistoryStore.exportRange(fromLocalDate, toLocalDate)` and written through the existing insert/upsert methods. No SQL outside `src/history/pg/`.

Rules:
- Both DBs must report the same `schema_migrations` list. Otherwise refuse with a clear message.
- For each resort, copy only local days **before** the target's `coverageStart`. Days that overlap are never merged; live data wins.
- Raw observations, outages and alert lifecycles: only rows inside the target's 14-day retention at transfer time. `ops_daily`: every `final` row (730-day retention). A non-final source row is finalized from source raw rows before copying.
- Never copy `app_state`. Local quota, AI cache and flags are not live truth.
- Days whose source `coverage` is `none` are skipped and reported. `partial` days are copied and keep the `partial` label.
- `--since` drops days recorded before a bug fix, so data from a known-bad build never reaches live.
- Default is a dry run that prints the plan: counts per resort and per table, skipped days with reasons. `--apply` writes in one transaction per resort using the idempotent inserts, so a re-run is a no-op.
- The script prints no connection strings. The `--to` value is read from an env var name (`--to-env DATABASE_URL`) so the owner never pastes the live URL on the command line.

- [ ] **Step 1: Failing tests**:
  - `refuses when schema versions differ`
  - `copies only days before target coverageStart`
  - `overlapping day is skipped, live wins`
  - `raw rows older than 14 days are not copied, final ops_daily are`
  - `non-final source day is finalized before copy`
  - `coverage none days skipped with reason`
  - `app_state never copied`
  - `--since drops earlier days`
  - `dry run writes nothing`
  - `apply twice is a no-op`
  - `output contains no URL`
- [ ] **Steps 2-4.** **Step 5: Commit** `feat(history): shadow data transfer to the live DB`.
- [ ] **Step 6: Local rehearsal**: transfer `resortstatus_dev` → a scratch `resortstatus_transfer_test` DB, then check that `npm run history:report` on the target matches the source for the copied days.

**Quality gate before transfer (owner reviews):**
- `history:report` shows in-window heartbeat coverage ≥ 95 % on copied days.
- No write errors.
- Chrome spot-check of 2 resorts per day agrees with the summaries.
- No recorder bug fixed after the `--since` date.

The local server must run continuously for the days that matter: a sleeping laptop shows up as `partial` or `none` coverage.

## Owner actions (in order)

1. ~~Approve `pg` and `@types/pg`~~ (done 2026-12-11).
2. ~~Install local Postgres and create `resortstatus_dev` / `resortstatus_test`~~ (done 2026-12-11).
3. ~~Authorize Heroku Postgres Essential-0~~ (done 2026-12-11: `postgresql-curly-59075`, max $5/month, `DATABASE_URL` set; current code ignores it).
4. After the localhost gate (Task 10): deploy with `HISTORY_ENABLED=true` (the release phase runs migrations), run the ~3-day shadow, review `npm run history:report`, then set `HISTORY_CONSUMERS_ENABLED=true` (Q19 checklist). Step 5 runs before consumers go on.
5. At release, after the first deploy has run migrations and before consumers go on: review the local shadow report. If it passes the quality gate, run from the Mac: `DATABASE_URL=$(heroku config:get DATABASE_URL -a is-stevens-pass-open) npm run history:transfer -- --from postgres://localhost/resortstatus_dev --to-env DATABASE_URL` (dry run), read the plan, then repeat with `--apply`. Owner-only: it writes to the live DB.
