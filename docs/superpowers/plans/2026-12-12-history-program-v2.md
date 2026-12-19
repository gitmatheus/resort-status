# History Program v2+ Plan (long-term data, retention, archive)

> **For agentic workers:** plan only. Implementation starts after History DB v1 is deployed (decision G21). Turn each wave into its own task plan (superpowers:writing-plans) before coding. Follow the v1 Engineering Bar in `2026-12-11-history-db.md` for every task.

**Status (2026-12-12):** research done (code inventory, v1 execution ledger, web research on terms and costs). Owner grilling done: 22 decisions (G1 to G22). Approved by the owner.

**Builds on:** History DB v1. Plan `2026-12-11-history-db.md`, ADR `docs/adr/0005-history-db.md`, runbook `is-stevens-open/docs/history-db.md`. v2 extends v1 (ports and adapters, recorder seams, flags, leader lock). It never replaces it.

**Owner input:** retention proposal "ResortStatus historical data and retention plan" (owner's doc, 2026-12-12). Its tables and rules are summarised in "Retention tiers" and "Collection rules" below.

## Goal

Keep normalized operating, access and snow history for the long term. Keep forecasts as issued and the exact inputs behind every published advisor verdict. Give raw feeds and high-frequency samples short retention. Use the stored data for app features (fallbacks, past days, learned hours, trends). Keep the option to sell apps or data later, without building for sale now.

## Context

v1 (branch `feat/history-db` in `is-stevens-open`, not yet deployed at time of writing) stores 14 days of slim raw rows (ops, road, weather, commute) plus 730 days of `ops_daily`, in Heroku Postgres Essential-0 (1 GB, $5/month). With both flags off, the app behaves as before.

## Research findings

### F1. What the feeds deliver vs what v1 keeps

v1 keeps per resort: lift name and status, lift/trail counts, terrain %, road level and details (500 chars), about 10 weather scalars, commute duration. It stores only `observed_at` (the recorder's clock). Source times are dropped on purpose (`projections.ts:4-7`).

Available upstream but discarded today:

1. Per-trail status, grooming, difficulty, terrain park and night flags (Vail, Crystal, Summit).
2. Lift hours (Vail, Crystal; Summit's arrive but the parser drops them), Vail lift wait minutes, lift type and capacity.
3. Summit `parkingLots[].percentFull`, park counts, night hours, `liftsUpdated`/`trailsUpdated` (dropped in `summit-reportpal-parser.ts`).
4. Snow depths at base/mid/peak, 7-day and season totals, resort report time.
5. SNOTEL hourly SWE, precipitation and temperature; NOHRSC 72 h grid; BC ASWS and ECCC RDPA.
6. WSDOT pass temperature, road and weather condition, `DateUpdated`, full per-direction restriction text.
7. WSDOT HighwayAlerts lifecycle (AlertID, StartTime, EndTime, LastUpdatedTime). Only DriveBC alerts are tracked in v1.
8. NWS alerts (id, sent, effective, onset, expires, ends).
9. Power outages (Chelan PUD, PSE: incident id, start, estimated restore, cause, customers).
10. Forecasts with an issue time: NWS gridpoint `updateTime`, ECCC model run reference time, OpenSnow `Updated`. Open-Meteo has no run field.

Not available from any current source:

1. Avalanche bulletins.
2. Wind gusts (`windGustKph` declared, never filled).
3. Observed precipitation type.
4. Traction rules by vehicle class (WSDOT is free text; DriveBC is guessed from text).
5. Mt Baker pass conditions (no WSDOT pass configured).
6. Parking at Stevens, Crystal, White Pass and Whistler.
7. Structured season start and end dates.

Advisor and AI:

1. Verdicts: `GO | PROBABLY_YES | YOUR_CALL | PROBABLY_NOT | STAY | UNKNOWN` (`AdvisorTypes.ts:19`).
2. `AdvisorResult` already carries `ruleTrace`, `capsApplied`, `freshnessAgesMinutes`, `sources`, `generatedAt`, plus `RuleId` and flag enums.
3. Nothing is persisted. There is no rules or config version.
4. AI summaries: only the last output per `resort:scenario` is kept in `app_state`. No model id, prompt version, input facts or usage are stored.

API: public `/api/v2/*` endpoints without keys, IP rate limits. No history endpoint in production. The mobile app plans `/api/v3` with zod schemas exported to OpenAPI (ADR-0002).

### F2. Licensing (what may be stored, redistributed, sold)

Web research, not legal advice. Verify before any sale.

| Source | Store long term | Redistribute raw | Sell derived data |
|---|---|---|---|
| NWS / NOAA, NOHRSC | yes (public domain) | yes | yes |
| SNOTEL (NRCS) | yes (US government) | yes | yes |
| ECCC / MSC | yes | yes, with attribution; alert text verbatim | yes |
| DriveBC Open511 (Open Government Licence BC) | yes | yes, with attribution | yes |
| WSDOT | likely | unverified | unverified; ask WSDOT in writing |
| Synoptic (free tier) | only while licensed | no | no (internal-use clause) |
| Open-Meteo (free tier) | non-commercial only | CC BY 4.0 on a paid plan | needs paid plan (2023 prices: $29 to $99/month) |
| Google Routes ETA | no (no caching clause) | no | no |
| Reddit | no | no | no (contract needed) |
| Summit at Snoqualmie (Boyne) | terms ban scraping and data mining | no | no |
| Vail (Stevens, Whistler), Crystal (mtnpowder), White Pass, Mt Baker | terms unknown; facts are not copyrightable (Feist), risk is contract | risky | risky |
| NWAC, Avalanche Canada | unknown / written consent required | no | no |

Market: no commercial "historical lift and terrain operations by day" product was found. The OnTheSnow partner API keeps 7 days. OpenSnow consumer plans cost $50 to $100 per year.

### F3. Storage and cost

1. Heroku Postgres: Essential-0 1 GB $5; Essential-1 10 GB $9; Essential-2 32 GB $20; Standard-0 64 GB about $50. TimescaleDB and pg_cron are not available. Native declarative partitioning works.
2. Cloudflare R2: $0.015/GB-month, first 10 GB free, no egress fees.
3. Sizing: not measured yet (the shadow had under one full day). v1 estimate: under 30 MB/week. Long-term estimate: 1 to 7 GB/year in Postgres if kept there.

### F4. Binding owner rules

1. Only the $5 database is authorized. Any other paid add-on or new dependency needs owner approval (recorded in an ADR, installed with `--ignore-scripts`). Prefer `node:` built-ins.
2. Lint baseline 302. `tests/wa-road-golden.test.ts` and its fixture stay unchanged. TDD, never weaken a test. Every unit test registered in `scripts/run-tests.ts`. `test:db` only against a local `*_test` database.
3. Flags default off. With flags off, behaviour is byte-identical to before (v1 ruling R24). Shadow, then gate, then consumers. Rollback by flags.
4. SQL only in `src/history/pg/`. No request path awaits the database. Unknown never means closed.
5. Never read `.env` or `.claude/settings.local.json`. Never print secrets or `DATABASE_URL`. Errors reduced to coarse codes.
6. Heroku commands always include `-a is-stevens-pass-open`. Deploys, secret values and billed add-ons are owner-only. Claude may set non-secret flags.
7. Every visible change goes through the Impeccable skill, checked at 320, 390, 768 and 1280 px. Tiles stay plain; attribution lives in modals. Advisor lines avoid internal terms ("history", "coverage", "lifecycle").
8. Exact branch build runs on localhost (curl, Chrome, logs) before the owner deploys.
9. Owner questions: one at a time, with options, recommendation first. Owner steps go at the bottom under "Your action items".

## Decisions (owner, 2026-12-12)

| # | Topic | Decision |
|---|---|---|
| G1 | Commercial goal | Selling is an option to keep open, not a current goal. Build for app features. Every stored row carries its source and license class, so data can later be sold, hidden or purged per source. No paid feeds or paid API work now. |
| G2 | Storage | Postgres Essential-0 for hot data (recent raw rows, summaries) plus a Cloudflare R2 cold archive. The owner already has a free R2 account. |
| G3 | Retention | The owner's doc tiers (see "Retention tiers"), capped per source by license: Synoptic only while licensed, Google ETAs never, Reddit not stored. Hot Postgres keeps about 30 days of raw rows; R2 keeps the rest. |
| G4 | Drive times | Google durations are never stored (live display only). The typical-drive baseline comes from WSDOT TravelTimes only (`CurrentTime` plus the `AverageTime` field, read new) for the 5 WA resorts. Whistler has no baseline until a legal source exists. |
| G5 | Google purge timing | Before the v1 release. **In progress (2026-12-12, separate v1 agent, owner-requested):** commute history limited to WSDOT, Google-only fields dropped, migration `003` purges Google rows, audit of anything else that stores Google data. v2 assumes this has landed; verify at v2 start. |
| G6 | Resort feeds with restrictive or unknown terms | Keep storing Summit, Vail, Crystal, White Pass and Mt Baker data as our own observations, tagged `license_class = restricted`: never exposed raw outside our own site and app, never sold. Before any sale, written permission from each resort, Summit (Boyne) first. |
| G7 | Wave 1 scope | (a) per-lift and per-trail detail; (b) advisor decisions with exact inputs and rules/AI versions; (c) forecasts as issued (NWS gridpoint, ECCC model, OpenSnow) including freezing and snow level; (d) road and alert lifecycles (WSDOT HighwayAlerts, pass details, NWS alerts, power outages); (e) snow and weather observations with source time, elevation band, hourly series, snowfall windows as reported, SWE, NOHRSC 72 h. |
| G9 | Lift and trail data shape | Change-event log: one row per entity state change (previous state, new state, last seen before, first seen after, so polls bracket the change), plus an hourly coverage heartbeat per resort. Intervals are rebuilt from events. |
| G10 | Lift and trail identity | Versioned inventory catalog: stable internal IDs for lifts, gondolas, trails, parks (later stations, cameras, lots), mapped from source ID or normalized name. Versioned metadata (name, local grade, mountain or region, valid from/to). Unknown names auto-registered and flagged for review, never silently merged. |
| G11 | Lift-to-trail mapping | Separate later project. v2 only adds an empty, versioned mapping table. Curation starts after wave 1 is stable, one resort at a time, Stevens first. |
| G12 | Advisor decision log | Log on change: a row when the verdict, reason codes or input-facts hash changes, per resort and target day. Stores full inputs, rule trace, freshness, rules version, AI model and prompt version, AI text. Plus a daily "last served" row. |
| G13 | Live status map | In the same later project as G11: lifts and trails drawn on a map coloured by live status. Wave 1 only reserves a nullable geometry reference in the catalog. See "Ideas backlog". |
| G14 | Raw feed archive | Only changed payloads (extracted JSON or the relevant HTML fragment, hash-gated), gzipped, written straight to R2 (never Postgres), deleted by a 60-day R2 lifecycle rule. Parse and fetch errors get log rows in Postgres for 90 days. |
| G15 | Archive format and client | Gzipped NDJSON (`node:zlib`) and an in-repo S3 SigV4 signer (`node:crypto` plus `fetch`). No new dependency. DuckDB reads `.ndjson.gz` for analysis. Parquet can come later. |
| G16 | First user-facing feature | Recent Snowfall fallback (see wave 3). |
| G17 | Backfill | One-off import of the last 5 seasons from government sources only: SNOTEL hourly and daily snow, SWE and temperature near the WA resorts; NOHRSC archives; ECCC station history for Whistler. Bulk downloads, respecting the 3-manual-requests-per-site rule. Raw to R2, daily summaries to Postgres. Resort lift data cannot be backfilled. |
| G18 | How apps read history | Versioned read-only `/api/v3/history/*` endpoints, added only when a feature needs one, served from precomputed summaries (never raw rows). Every response passes a license filter. The contract leaves room for per-install keys and tiers later; no keys or billing now. |
| G19 | Dynos | Stay on one Basic web dyno. Multi-dyno fixes go to the backlog with a hard rule: they land before any second dyno or worker. Archive and backfill jobs run in-process on the leader, off-peak. |
| G20 | Rollout flags | Keep `HISTORY_ENABLED` and `HISTORY_CONSUMERS_ENABLED` as master flags. Add a list flag `HISTORY_DATASETS` (for example `entities,forecasts,advisor,road,weather,archive`) so each dataset turns on or off alone. One consumer flag per user-visible feature. All default off. |
| G21 | Start | Right after v1 is deployed with `HISTORY_ENABLED=true`, in parallel with v1's 3-day shadow. Do not wait for v1 consumers. |
| G22 | Hot database nearly full | Automatically shrink the hot raw window (archive to R2 sooner: 30, then 14, then 7 days) and warn. Upgrade to Essential-1 ($9) only with owner approval. Summaries, decisions and the catalog are never dropped. |

(G8, the snow observations question, was folded into G7 item (e).)

## Defaults assumed without a question (owner may veto)

| # | Topic | Default |
|---|---|---|
| A1 | Cameras (owner decision 2026-12-12) | Road-camera timelapse: capture the 26 still-image road cameras (20 WSDOT, about 24 KB/frame; 6 DriveBC, about 58 KB/frame) every 10 min, store only changed frames (hash-gated), keep a rolling 24 h in R2 (about 118 MB), deleted by our own job (R2 lifecycle works in days, not hours). Never in Postgres. Playback as a frame slideshow (no ffmpeg, no new dependency). UX rule (owner): the camera view keeps showing the latest image by default; the timelapse plays only when the user explicitly asks for it (never autoplay). The implementing agent must invoke the Impeccable skill (`/impeccable`) to design how the timelapse option is offered (control, placement, states, loading, reduced motion) before building it. Playback quality rule (owner): transitions between snapshots must be smooth, sleek, modern and pleasant to watch; no morph or warp effect, no hard cuts or flicker. The exact transition (for example a short crossfade with steady pacing) is chosen through `/impeccable`; frames are preloaded so playback never stalls mid-sequence, and reduced-motion users get a plain swap or manual stepping. Cost about $0 (inside R2 free tier: storage, about 195k writes/month vs 1M free, reads within 10M free). DriveBC frames need the existing OGL-BC attribution; WSDOT frames tagged `internal_only` until WSDOT terms are confirmed. Resort mountain cameras (19 Brownrice snapshots) deferred until rights are checked; Verkada and YouTube are live video only and excluded. All cameras keep catalog availability metadata. Behind its own dataset flag (`cameras` in `HISTORY_DATASETS`) and a consumer flag for the UI. |
| A2 | Avalanche bulletins | Not fetched now. Backlog: ask NWAC and Avalanche Canada for written reuse terms before any capture. |
| A3 | Community (Reddit) | Nothing stored. A fact cited in a published decision keeps only a link and date inside the decision row. |
| A4 | Published operating plans | No structured source exists. Proxy: pre-opening "scheduled" lift states, lift hours, `reopensOn` and announced opening dates, captured as change events. Resort narrative text (`topBanner`, `resortSummary`, `travelAdvisory`) stored as versioned, hash-gated text events, so "plan vs actual" is possible later. |
| A5 | Parking and demand | Summit `percentFull`, parks and night hours (stop dropping them in the parser), Mt Baker parking text and Vail lift wait minutes are recorded. No other source exists. |
| A6 | Advisor and AI versioning | `rulesVersion` is a stable hash of the `AdvisorRulesConfig` values plus the `advisor-policy.ts` constants, computed once at boot. `promptVersion` is a hash of the prompt template plus the model id. Both are added to `AdvisorResult` and to AI cache entries. |
| A7 | AI trend inputs | History reaches the AI only as structured, labelled facts with age and coverage (v1 Engineering Bar). No extra AI calls. AI spend caps unchanged (≤ $15 typical, ≤ $25 hard cap per month). |
| A8 | Partitioning | Native Postgres monthly range partitions for high-volume v2 tables. Archive step: export a partition to R2, verify the object checksum against the manifest, then drop the partition. Run by the leader in the 03:30 maintenance window. |
| A9 | Provenance on every row | `source` (provider key), `license_class` (`open`, `attribution`, `internal_only`, `restricted`), `observed_at` (effective or source time), `published_at` (source publish time, nullable), `ingested_at` (recorder clock), `valid_at` for forecasts. License classes come from one per-source config map, not per-row logic. |
| A10 | Feature order after G16 | Past X days in Forecast; freezing-level history chart; learned operating hours (needs 2+ weeks); WSDOT typical-drive baseline (D10 traffic signal); road closure duration and reopening-estimate reliability; AI trend facts; live status map (G13 project). |

## Retention tiers (owner doc, with G3 license caps)

| Tier | Datasets | Where |
|---|---|---|
| Forever | Catalog and its versions; per-entity daily summaries; actual operations; published operating-plan proxies (A4); road incidents and lifecycles; daily snow, weather and surface summaries including freezing-level min/max and hours above base, mid and summit; snow reports as published; daily access and demand summaries; advisor decisions with exact inputs and outcomes | Postgres for summaries and decisions; R2 for aged event rows |
| 5 years | Hourly observations and freezing-level history, with station metadata and measurement windows | 30 days hot in Postgres, then R2 |
| 3 to 5 years | Forecasts as issued; weather alerts (avalanche bulletins only after A2) | 30 days hot, then R2. Forecast inputs behind a published decision are kept forever inside the decision row |
| 1 to 2 years | Detailed traffic samples (WSDOT only), parking, queues | 30 days hot, then R2; daily summaries forever |
| 60 days | Changed raw payloads (G14) | R2 only, lifecycle rule |
| 24 hours | Road-camera frames for timelapse (A1) | R2 only, deleted by our own job |
| 90 days | Parse and fetch errors | Postgres |
| Never | Google ETAs, Reddit content, resort mountain-camera images (until rights are checked), live video | Not stored |
| While licensed | Synoptic-derived rows | Tagged `internal_only`; purge path required if the licence ends |

## Architecture (extends v1)

Same layering as v1: `src/history/` ports with two adapters (Postgres, memory); SQL only in `src/history/pg/`; the recorder is called only from approved seams; consumers read synchronous in-memory views; requests never await the database or R2. Fetchers, parsers and UI code never import `src/history/`.

New modules under `src/history/`:

| Module | Responsibility |
|---|---|
| `catalog/` | Entity registry: stable IDs, versioned metadata, source-key mapping, review flags. Pure matcher plus port. |
| `entities/` | Pure diff of consecutive per-lift and per-trail states into change events with poll brackets. Daily fold per entity. |
| `observations/` | Weather and snow observations keyed by station or report time; snowfall windows as reported; daily weather fold. |
| `forecasts/` | Forecast capture keyed by source issue time, location and elevation band (dedupe on those keys). |
| `alerts/` | Generalises v1 `alert-lifecycle.ts` to WSDOT HighwayAlerts, NWS alerts and power outages: first seen, each revision, estimated-end changes, cleared. |
| `decisions/` | Advisor and AI decision log (on change, G12). |
| `archive/` | R2 writer (SigV4 signer, NDJSON.gz), partition exporter, raw-payload sink, backfill importers, manifest. |
| `licensing.ts` | Source to `license_class` map and the response filter used by every history read endpoint. |

New recorder seams (additions only): the advisor result emission point (the caller of `ResortConditionsAdvisor.evaluateAdvisor`), and the fetcher-result boundary in `status-service` for raw-payload hashing and archiving.

## Data model (migrations 004 and up, additive only)

| Table | Grain | Hot Postgres / R2 |
|---|---|---|
| `catalog_entity`, `catalog_entity_version`, `catalog_source_key`, `catalog_lift_trail` (empty, G11), nullable `geometry_ref` (G13) | per lift, trail, park, station, camera, lot | forever in Postgres; snapshot to R2 |
| `entity_events` (monthly partitions) | one row per state change, bracketed | 30 days, then R2 forever |
| `entity_daily` | per entity per local day: opened, first and last open, open minutes, groomed, coverage | forever in Postgres |
| `resort_text_events` | banner, summary and advisory text versions (hash-gated) | 30 days, then R2 forever |
| `weather_obs` (monthly partitions) | per station and elevation per observation time | 30 days, then R2 for 5 years |
| `snow_reports` | per resort report as published: 12/24/48 h, 7 days, season, depths, report time | forever in Postgres (small) |
| `weather_daily` | per resort and elevation per day: temperature extrema and times, precipitation by phase, new snow, depth, SWE, freezing-level min/max and hours above base, mid and summit, coverage | forever in Postgres |
| `forecast_issues` (monthly partitions) | per source, location, elevation and issue time: hourly values used by the product; freezing level and snow level as separate fields | 30 days, then R2 for 3 to 5 years |
| `alert_lifecycle` (generalised) and `alert_revisions` | per alert id and revision | 90 days, then R2 (road forever, weather 3 to 5 years) |
| `advisor_decisions` | per change (G12) plus daily last-served | forever in Postgres (a few MB per month) |
| `commute_samples` (v1, WSDOT only after migration 003) and `commute_daily` | WSDOT current and average time | 30 days, then R2 for 1 to 2 years; daily forever |
| `feed_errors` | parse and fetch errors | 90 days in Postgres |
| `archive_manifest` | every R2 object: key, table, time range, row count, sha256, license class | forever |

Every table carries the A9 provenance columns.

## Waves

**P0 (v1, in progress in a separate session).** Google commute purge, migration `003`. v2 only verifies it: migration present, no Google rows, transfer skips Google.

**Wave 0: foundation (starts right after the v1 deploy, G21).**

1. Provenance columns and the per-source license map (A9). `HISTORY_DATASETS` flag (G20).
2. R2 archive writer, manifest, partition export and drop, 60-day raw-payload sink (G14, G15). Owner creates the bucket and a bucket-scoped token.
3. Adaptive hot-window size policy (G22) as the first response; v1's 850 MB raw-write stop stays as the last resort.
4. Measure real bytes per day from the v1 shadow and live data, then confirm the hot windows.
5. v1 debt that v2 depends on (see appendix): weather rows use station time (M4), commute series key includes direction (ledger 85), boot warning when `HISTORY_MIGRATE=skip` is left set, DST-day finalize test before 2027-03-14, transfer must not read every live raw row (ledger 263), hostless `postgres:///db` URL must not count as local (ledger 262).

**Wave 1: capture.** Each dataset gets its own shadow and gate, in this order:

1. Catalog, entity events and `entity_daily` (G9, G10), including the A5 parser changes for Summit.
2. Snow reports, weather observations and `weather_daily` (G7 e).
3. Forecasts as issued (G7 c).
4. Alert lifecycles: WSDOT HighwayAlerts, NWS alerts, power outages (G7 d).
5. Advisor decision log with `rulesVersion` and `promptVersion` (G12, A6).
6. Road-camera frames for the 24 h timelapse (A1). The slideshow UI ships in wave 3 after the Recent Snowfall fallback: latest image stays the default, timelapse is a user-triggered action designed through `/impeccable`, with smooth, sleek transitions between snapshots (no morph effect).

**Wave 2: backfill (G17).** Idempotent importer CLI for SNOTEL, NOHRSC and ECCC history, 5 seasons, to R2 plus `weather_daily`. Owner runs it once against live.

**Wave 3: features.** Each behind its own consumer flag; UI through Impeccable. For each feature, document the dataset, what triggers it, the allowed data age and coverage, the UI label, and what shows when no usable history exists (the owner doc's "application-wide review").

1. Recent Snowfall fallback (G16): when an official feed is unavailable, show the stored report for the requested window and location with source, window end and age, labelled "last reported". Totals computed from stored observations are labelled estimates, built only from compatible, non-overlapping measurements with enough coverage. Otherwise show a visible gap.
2. Then the A10 order.

**Wave 4: app and API (G18).** `/api/v3/history/*` read endpoints with the license filter, zod to OpenAPI, when the app needs them.

**Later projects.**

1. Lift-to-trail mapping (G11) together with the live status map (G13).
2. Multi-dyno hardening (G19), before any second dyno or worker.
3. Written permission requests (resorts, WSDOT, NWAC) before any sale (G6, A2).

## Collection rules (owner doc, binding for every wave)

1. Record when a fact applied and when the app learned it: effective or observation time, source publication time when available, ingest time. UTC storage, resort-local day keys (`local-stamp.ts`). Forecasts also carry a valid time. A disappearing closure alert, a reopening estimate and a confirmed reopening are different evidence.
2. Capture changes within the day at the existing cadence (5 to 20 min). Deduplicate unchanged values while tracking successful checks and coverage gaps. Keep the poll bracket when polling only brackets a change.
3. Model missing and provisional states explicitly: scheduled, not yet open, on hold, confirmed closed, unknown, stale. A pre-opening lift count of zero says little about the day. Compute freezing-level ranges and hours above thresholds only where coverage supports them. Show gaps in charts.
4. Normalise units for calculations; keep original values, labels, local trail grades and official restriction wording.
5. Keep recommendations deterministic. History enters the advisor or AI only as structured facts with age and coverage. Each new fact gets a content check in the AI validation layer.
6. Prioritise records that are hard to backfill (the wave 1 order).

## Reuse (do not duplicate)

`src/history/{ports,recorder,local-stamp,stable-hash,observe-safe,with-cap,maintenance,alert-lifecycle,summaries}.ts`, `src/history/pg/leader-lock.ts`, `src/domain/lift-run-fold.ts` (the run rule), `src/helpers/timezone.ts`, the trust-window resolvers, `src/helpers/ui-formatting/html-sanitizer.ts` for stored text, `RuleId` and `ruleTrace` in `AdvisorTypes.ts`, the `history:report` gate pattern, and the `history:transfer` safety rules (v1 rulings R41 to R48: never print URLs, read-only source transaction, refuse same DB or differing schemas, insert-only copies).

## Risks and caveats

1. Resort terms: Boyne bans scraping; the others are unknown. Mitigation: `restricted` class, own use only (G6). Selling needs written permission.
2. WSDOT commercial reuse is unverified. Ask WSDOT in writing before any sale.
3. Open-Meteo's free tier is non-commercial. If the product is monetised, move to a paid plan or drop it. Synoptic rows must be purgeable if the licence ends.
4. Sizing is unmeasured. Wave 0 measures real bytes per day before fixing hot windows.
5. Single Basic dyno: in-process archive and backfill jobs must be time-capped (`with-cap.ts`), off-peak, and checked for memory headroom.
6. Catalog drift: renames need a review step; unmatched names are flagged, never merged silently.
7. If OpenStreetMap geometry is used (G13), ODbL share-alike applies to derived databases. Matters only if data is sold; verify before use.

## Verification

1. Per task: `npm run build` (all unit tests, memory adapter), `npm run test:db` against `resortstatus_test` only, lint ≤ 302, `tests/wa-road-golden.test.ts` unchanged.
2. Flags-off byte identity (R24) and p95 of `/api/v2/status` and `/api/v2/advice` with flags on vs off within 10 % on localhost (50 requests per resort), for every new dataset.
3. Shadow per dataset on the exact build: extend `history:report` with per-dataset coverage ≥ 95 %, zero write errors, bytes per day against budget.
4. Archive round trip against a test bucket: export to R2, read back, row count and sha256 match the manifest. A partition is dropped only after verification.
5. Entity events: rebuilding a day's lift intervals from events matches `ops_daily`. Fixtures for DST days, night skiing past 21:00, and Whistler's two-mountain split.
6. Decision log: replaying a stored decision from its inputs and `rulesVersion` gives the same verdict.
7. Features: Chrome check at 320, 390, 768 and 1280 px through Impeccable, clean console, plain labels, visible gaps. Localhost before any owner deploy.

## Ideas backlog

**Live status map (owner, 2026-12-12; scheduled as G13).** Once the catalog exists, draw lifts, gondolas and trails on a map coloured by live status (green, red, on hold), like resort boards. Later, a "replay a day" slider from entity change events. Needs geometry per catalog ID. Caveats: resort trail-map artwork is copyrighted, so no overlay without permission; OpenStreetMap aerialway and piste geometry (as OpenSkiMap uses) is ODbL (attribution required, share-alike on derived databases); linking geometry to catalog IDs is manual curation, so it pairs with the lift-to-trail mapping. Strong candidate for a paid-app feature.

## Appendix: v1 items carried into v2

Copied from the v1 execution ledger (`is-stevens-open/.superpowers/sdd/2026-12-11-history-db/progress.md`, git-ignored and deleted after the branch finishes). Numbers are ledger lines or review IDs.

**Rulings that bind v2.**

1. R3, R14: one day-key rule (`helpers/timezone.ts`) and one run rule (`src/domain/lift-run-fold.ts`). History never imports services.
2. R6, R18: day coverage is none, partial or full. A gap over 90 min inside the operating window makes the day partial. Server downtime is unknown, never "did not run".
3. R10: purge never deletes open outages.
4. R11: `test:db` refuses any database unless it is local and its name ends in `_test`.
5. R16: finalize uses the resort's operating window; history stays config-free.
6. R17, R19: one batched write per table per scheduler tick.
7. R21, R22: raw writes stop at 850 MB, resume below 800 MB; finalize keeps live summaries while stopped; size guard runs on each leadership gain.
8. R24: with flags off, behaviour is byte-identical (AI input, facts hash, material key). Template for every v2 flag.
9. R29: history is usable only if 5 of the last 7 days are known.
10. R33, R34: recorder only from approved seams; facts must be structured (for example `{ road, clearedAt, age }`).
11. R35: write errors are visible only through `/health`, not stored.
12. R36 to R39, R45: `no_data` outages (resort closed or pre-season) are excused in the gate; `feed_error` and `fetch_failed` always count.
13. R41 to R48: transfer safety rules (see "Reuse").
14. R52 (owner): with consumers on, the advisor uses last-good lift counts for up to 60 min.

**Deferred items.**

1. Data model:
   1. 84: WSDOT never reaches chains or traction level; per-direction details dropped.
   2. 85: commute series key omits direction.
   3. M4: weather rows use the recorder's clock, not the station's reading time.
   4. 114, 125: first run, last run and stop times are accurate to about 60 min.
   5. 146: raw-stop day marks live in memory only.
   6. Task 6 report #5: views ignore finalization done after startup; `stateView` is the warm snapshot only.
   7. 176: Summit scheduled count computed by subtraction.
   8. 201: terrain % from the feed can disagree with the run ratio.
   9. 126: a non-integer peak is silently zeroed.
   10. 247: transfer still upserts `ops_daily` (suggested: insert-new only).
   11. 273: after a late warm load, an older outage kind can stay open for up to one refresh.
   12. Scenario doc gap: stated closures with source text, active overrides and notices shown are not stored (A4 covers text).
2. Multi-dyno (safe today only because there is one dyno; G19):
   1. 79, 269: outages opened while a follower are not persisted on leadership gain.
   2. 92: duplicate outage when a non-leader seeds.
   3. Task 3 report #58: rows queued after losing leadership can duplicate another leader's rows.
   4. 148: a second window group's tick can queue raw rows before the size guard settles.
   5. 149: leader liveness relies on TCP keepalive; two leaders can coexist for about 2 h.
   6. 156: `statement_timeout` as a startup parameter breaks PgBouncer-style poolers.
3. Tooling:
   1. 63: a unit test does a real DNS lookup.
   2. 116: no DST-day finalize test (add before 2027-03-14).
   3. 117: tests hard-code tz 2026e.
   4. 139: test harness treats an early `exit(0)` as a pass.
   5. 150: size not cached for health on leadership gain.
   6. 210: `/health` has no `configured` field.
   7. 211, 213: debug route uses UTC dates and is gated on `NODE_ENV`.
   8. 232: gate stuck at INCOMPLETE when DriveBC is disabled.
   9. 241, 251, 254, 255: report edge cases.
   10. 262: hostless `postgres:///db` URL treated as local.
   11. 263: transfer target read pulls all live raw rows; scratch DBs survive a failed run.
   12. `HISTORY_MIGRATE=skip` has no boot warning.
   13. 215: static-asset 404 flake. 270: date-bombed White Pass test. 136: noisy test output.
4. Consumers (v1, before `HISTORY_CONSUMERS_ENABLED`):
   1. 101, R49: flags-off byte identity and p95 checks.
   2. 99: a cached last-good can outlive the 60-min cap by one TTL.
   3. 169, M3: `tomorrowOperations` lacks age and coverage.
   4. 191: DriveBC "Recent:" tile copy and the "Closed" badge.
   5. 203: GO verdict leads with a Caution row; needs the Impeccable check.
5. v2 items that v1 explicitly deferred (ADR-0005 Q11, scenario doc, AI docs): learned close times per weekday (Crystal, Stevens, Summit); learn night lifts from history (C3b); trusted feeds leaving holds overnight (B7); second closed day in a row (B6); early-close note parsing (D4); live traffic as a road signal once a baseline exists (D10, now WSDOT only per G4); closure-duration history (`ai/05-tomorrow-after-closure.md` gap 9); AI shadow recorder tables (`ai/03-eval-plan.md` section 8: fact sheets, runs, labels, verdicts; overlaps with G12); push alerts sharing the same Postgres (ADR-0004).

## Owner action items (when execution starts)

1. Create an R2 bucket and an API token scoped to that bucket only. Set the secrets on Heroku yourself; names are given at wave 0.
2. Approve the wave 0 start after the v1 deploy.
3. Before any sale: send written permission requests to Boyne (Summit), Vail (Stevens, Whistler), Alterra (Crystal), White Pass, Mt Baker, WSDOT and NWAC.
