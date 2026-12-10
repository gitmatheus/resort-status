# Whistler slice 4: Canada weather Implementation Plan

> **Status 2026-12-10 (Plan B): NOT STARTED.** Runs after Plan C. Batched: B1 = Tasks 1-4, B2 = 5-8, B3 = 9-12, B4 = 13-15, then Task 16 gate + Task 17 docs (controller). Cap 1,800 calls/day (owner). Ledger (rulings B1-B5): `is-stevens-open/.superpowers/sdd/2026-12-10-whistler-slice4-canada-weather/progress.md`.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Whistler Blackcomb gets Canadian weather in the existing UI: current weather (ECCC SWOB Nesters + Callaghan), ECCC alerts, a 7-day Base/Mid/Peak forecast from HRDPS → RDPS → GDPS on GeoMet WCS, and `weather-ca` recent snow context (BC ASWS 3A20P, RDPA). The tomorrow advisor gets a real forecast, so its 404 goes away.

**Architecture:**
- A background job polls GeoMet for new model runs. It builds forecast segments only when a run is new: at most 4 requests in flight and a daily request budget. Builds go to an in-memory store, persisted as a snapshot file. Request paths only read the store.
- Pure modules turn the stored grids into the existing `ElevationIntervalSet` → `ElevationDetails` → `ElevationForecast7Day` contracts. The bucket and aggregation code moves out of `services/elevation-forecast/service.ts` into a shared builder that takes the resort IANA zone (NWS callers pass `America/Los_Angeles`, so WA output is byte-identical), so no logic is duplicated.
- Station, citypage, alerts, ASWS and RDPA are small cached fetchers behind one honest-UA HTTP client with back-off and a per-source kill switch.
- `ResortWeatherContract.providerKey` (`"nws" | "eccc"`) replaces the temporary `resortUsesNwsWeather` predicate.
- The WB providers (`src/resorts/whistler-blackcomb/providers/index.ts`) wire the new fetchers directly. The NWS/Open-Meteo service path is not touched.

**Tech Stack:** Node 24, TypeScript (strict), Express, `geotiff` (already a dependency), vanilla JS front end (`public/app.js`), Sass, custom runner `scripts/run-tests.ts` (plain `ts-node` files with `node:assert/strict`).

**Spec:**
- Rulings, binding ("Global" and "Plan B"): `is-stevens-open/.superpowers/sdd/2026-12-10-localhost-flawless/rulings.md`
- Spike (endpoints, layers, budget, method, type mapping): `resort-status/docs/onboarding/whistler-slice4-eccc-spike.md`
- Onboarding: `resort-status/docs/onboarding/whistler-blackcomb.md` §2b, §4 rows 3–9, §5, §8 (decision 7: ECCC HRDPS via GeoMet, not Open-Meteo)
- Pre-flight scan (findings B1–B3, S1–S15, N1–N14, all applied below): `is-stevens-open/.superpowers/sdd/2026-12-10-whistler-slice4-canada-weather/preflight.md`
- Slice rulings B1–B4 (binding; B2 is the owner's): `is-stevens-open/.superpowers/sdd/2026-12-10-whistler-slice4-canada-weather/progress.md`

**Execution order:** this plan runs after P3c (client snapshot revalidation), P3d, Plan D (country menu) and Plan C (DriveBC roads). Plan A (WA accuracy) runs AFTER this plan.

Paths below are in `is-stevens-open` unless marked. Line numbers are hints only (HEAD `2ed895e`, before P3c, P3d, Plan D and Plan C land). Anchor every edit on symbols and re-read shared files before editing.

## Global Constraints

- **Repo and process:**
  - Repo `is-stevens-open`. Order: after P3c, P3d, Plan D and Plan C; Plan A runs after this plan.
  - No deploys and no external account actions.
  - Subagents never commit; the controller commits after review. Every task ends with "Report the changed files. Do not commit."
  - TDD. Tests make no network calls: stub `globalThis.fetch` and use the saved fixtures under `tests/fixtures/eccc/`.
  - Tests are plain `ts-node` files using node + vm-stub for browser modules. No jsdom (Plan D's jsdom dependency is not used here; flag it to the owner when Plan D executes).
  - Every behaviour change gets positive, negative and edge tests. Every test line is a concrete assertion with inputs and expected values.
  - Register every new test file in `scripts/run-tests.ts`. Add every new browser module to the map in `scripts/build-ui-helper-browser.js`; `tests/ui-bundle-integrity.test.ts` checks this.
  - **No billed calls in any gate or test run:** launch every server with `AI_SUMMARY_ENABLED=false COMMUTE_ENABLED=false`.
  - Node >= 24.20 (tzdata with BC at UTC-7 in December; pinned in 5d6d8b3). Tests for Tasks 6, 7, 9, 10 and 12 rely on it.
- **Time zones (resort-local helpers from d0ed08d):**
  - Use `formatResortLocalTime`, `resortZoneLabel` (`src/helpers/timezone.ts`), `getResortHour` and `isDaytimeAtResort` (`src/helpers/ui-formatting/formatting-helpers.ts`), and `localWallTimeToDate` with `LocalWallTime = {year, month, day, hour, minute}` (`timezone.ts`).
  - The zone is the resort's runtime-config IANA zone (`America/Vancouver` for Whistler: UTC-7 in December 2026; `America/Los_Angeles` is UTC-8). Never hard-code a Pacific zone, an offset or a "PT" string in new code. Day starts and day ends come from `localWallTimeToDate`, never from `+24 h`.
  - Scheduler groups and cache lifetimes are already per resort; the ECCC job uses absolute instants and needs no group.
  - Request-day counters and the cap use the resort-local date.
- **Locked heat colours (owner decision D9):** do not edit `tempColorCelsius` (`src/helpers/unit-converter.ts`), the 50% neighbour blend or the text-contrast rule. Task 14 adds a pin test, written before any edit to `ui-tiles/elevation-forecast.ts`.
- **Advisor snowfall (2ed895e):** `normalizeSnowfall` uses fresh station data first, else the resort report (`RESORT_REPORT`), else the model fallback (`ELEVATION_FORECAST`). Wind and rain signal icons are neutral when there is no data. This plan must not regress either; Task 15 pins both.
- **Unavailable states (P0, 00ccd4f):** the "Model estimate" caption, the ECCC source line and the OGL-BC line render only on the data branch. When ECCC is down, the existing "Unavailable" states and shared unavailable-modal renderer are unchanged.
- **WA unchanged:**
  - The five WA resorts' output stays byte-identical, including forecast output and heat colours. New optional fields are absent for WA, never set to a WA default.
  - Existing tests are not edited, except where a task says so.
  - No `*.gc.ca` or `env.gov.bc.ca` request may be made for a WA resort.
- **Requests:**
  - UA `resortstatus/1.0 (+https://resortstatus.com)` (reuse `RESORTSTATUS_USER_AGENT` from `src/fetchers/resort/vail/vail-page-client.ts`, or the shared constant if Plan C moved it).
  - In-flight coalescing via `coalescedGet` (`src/fetchers/coalesced-fetch.ts`). Cache every source.
  - Back off on 429/5xx/network errors. Never work around access controls: a 403 is a long back-off, never a retry with other headers.
- **Endpoints [V in spike]:**
  - GeoMet: `https://geo.weather.gc.ca/geomet`
  - SWOB: `https://api.weather.gc.ca/collections/swob-realtime/items?f=json&limit=1&sortby=-date_tm-value&msc_id-value={id}`. Nesters `1100875` (temperature, humidity); Callaghan Valley `1101300` (wind: `avg_wnd_spd_10m_pst10mts` in km/h, `avg_wnd_dir_10m_pst10mts` in degrees). Never use the Nesters gauge wind.
  - Alerts: `https://api.weather.gc.ca/collections/weather-alerts/items?f=json&bbox=-123.3,49.6,-122.6,50.4`. Keep zones `"Whistler"` and `"Sea to Sky - Squamish to Whistler"`. Fallback link `https://weather.gc.ca/warnings/report_e.html?bc39`.
  - Citypage: `https://api.weather.gc.ca/collections/citypageweather-realtime/items/bc-86?f=json`
  - ASWS: `https://www.env.gov.bc.ca/wsd/data_searches/snow/asws/data/SD.csv`, column for station `3A20P` (Callaghan Creek).
  - RDPA: WMS GetFeatureInfo, layer `RDPA.24F_PR`, at the village point.
- **GeoMet method:**
  - WCS 2.0.1 GetCoverage, `format=image/tiff`, fixed bbox `subset=x(-123.00,-122.88)&subset=y(50.03,50.14)`, `subsettingCRS=EPSG:4326`, `TIME=<valid>`, `DIM_REFERENCE_TIME=<run>`.
  - Map a point to a cell from the TIFF geotransform. Check the mapping against the expected orography (±5 m). The expected values are HRDPS base 920 / mid 1414, RDPS mid 1431, GDPS mid 1426; Task 1 records the RDPS and GDPS base values. RDPS and GDPS base and mid may fall in one native cell (0.12 x 0.11 deg bbox); the lookup must still work (Task 4 test).
  - Run detection: WMS `request=GetCapabilities&layer=<one layer>`.
- **Layers (8 per valid time; names in one config module):**

  | Key | HRDPS | RDPS | GDPS |
  |---|---|---|---|
  | precip3h (mm, accumulation ending at valid time) | `HRDPS.CONTINENTAL.DIAG_PR_PT3H` | `RDPS_10km_Precip-Accum3h` | `GDPS_15km_Precip-Accum3h` |
  | t2m (°C) | `HRDPS.CONTINENTAL_TT` | `RDPS_10km_AirTemp_2m` | `GDPS_15km_AirTemp_2m` |
  | t800 / t750 (°C) | `HRDPS.CONTINENTAL.PRES_TT.800` / `.750` | `RDPS_10km_AirTemp_800mb` / `_750mb` | `GDPS_15km_AirTemp_800mb` / `_750mb` |
  | gz800 (gpm) | `HRDPS.CONTINENTAL.PRES_GZ.800` | `RDPS_10km_GeopotentialHeight_800mb` | `GDPS_15km_GeopotentialHeight_800mb` |
  | wind10m (m/s) | `HRDPS.CONTINENTAL_WSPD` | `RDPS_10km_WindSpeed_10m` | `GDPS_15km_WindSpeed_10m` |
  | wind750 (m/s) | `HRDPS.CONTINENTAL.PRES_WSPD.750` | `RDPS_10km_WindSpeed_750mb` | `GDPS_15km_WindSpeed_750mb` |
  | cloud (scale recorded in Task 1) | `HRDPS.CONTINENTAL_NT` | `RDPS_10km_TotalCloudCover` | `GDPS_15km_TotalCloudCover` |
  | orography (static, once per model) | `HRDPS-WEonG_2.5km_Orography` | `RDPS-WEonG_10km_Orography` | `GDPS-WEonG_15km_Orography` |

  Detection layer per model: the t2m layer.
- **Segments and seams (3-hour steps everywhere):**
  - Ruling: 6-hour steps for days 5–7 only if the UI handles mixed steps cleanly. The expanded grid has 3-hour columns, and a 6-hour step would need an unverified `Accum6h` layer, so this plan uses **3 h** throughout.
  - HRDPS: every run (00/06/12/18Z), valid ref+3 … ref+48.
  - RDPS: only the 00Z/12Z runs, valid (hrdpsEnd, ref+84].
  - GDPS: 00Z/12Z, valid (rdpsEnd, min(ref+168, end of local day 7)]. Local day boundaries are in the resort zone.
  - With no HRDPS segment, RDPS starts at the start of today (resort zone). With no RDPS segment, GDPS starts at hrdpsEnd.
  - Assembly priority per valid time: HRDPS > RDPS > GDPS.
- **Request budget (OWNER ruling B2: hard cap 1,800 requests/day):**
  - Steady state (recomputed in pre-flight): HRDPS 4 runs x 16 x 8 = 512, RDPS 2 x 10 x 8 = 160-192, GDPS 2 x 25-28 x 8 = 400-448, detection about 25-36, orography 3 per process start. Total about 1,100-1,190.
  - Cold start with no snapshot: about 446-524. Steady plus one cold start is about 1,550-1,700, inside the cap with at least 100 requests of margin. Cold start is accepted.
  - Hard cap `ECCC_GEOMET_DAILY_REQUEST_BUDGET` (default **1800**), enforced in code by a **host-level counter on `geo.weather.gc.ca`** (GeoMet plus RDPA, so RDPA is inside the budget). It is a per-process counter keyed by the resort-local date. At the cap the client refuses (`SourceUnavailableError("budget")`) and callers keep serving cached data.
  - The cap is per process and per local day. The snapshot seeds the counter when it has today's local date, but on Heroku the disk is wiped at restart and the counter then restarts at 0, so a second restart in the same day can add another cold start (about 500). Task 16 logs the count; this is Open point 2, not hidden.
  - Per-model share of the cap (HRDPS 40%, RDPS 20%, GDPS 40%; orography and detection count toward the model), so one failing model cannot starve the others.
  - A failed segment build keeps its finished valid times and retries only the missing ones; the retry delay grows 30, 60, 120, 240 min (capped) per consecutive failure per model.
  - At most 4 parallel requests (`ECCC_GEOMET_CONCURRENCY`, default 4, clamped to 1..4).
  - Builds run only for a new run. Request handlers never call GeoMet.
  - Optional courtesy: the owner may email MSC; no reply is required to proceed.
- **Elevations and points:**
  - Elevations come from runtime config, 675 / 1850 / 2284 m (the spike sample used about 2,200 m for the peak; tests use 2,284 m) (`altitudes.lowMeters/mediumMeters/highMeters`). Read them with `resolveRuntimeNumber`, not `ResortElevations.altitude*Ft`: those hold meters despite the name.
  - Points: base 50.115,-122.949; mid/upper 50.06,-122.95 (runtime `gridpoints`).
- **Elevation method (ruling + spike §4):**
  - Base temperature: village-cell 2 m T + 6.5 °C/km × (cell orography − 675).
  - Mid/upper temperature: linear in height between 800 hPa (z = gz800) and 750 hPa. z750 = z800 + (287.05 × T̄ / 9.80665) × ln(800/750), with T̄ the mean of T800 and T750 in K. Extrapolate linearly beyond the pair.
  - Freezing level: the highest 0 °C crossing (warm below, ≤ 0 above) of the profile village-cell 2 m → mid-cell 2 m → 800 → 750, using every valid time across all 7 days. Below the bottom point or above the top point, extrapolate at 6.5 °C/km and clamp to [0, 6000] m.
  - Snow fraction: 1 at ≤ 0 °C, 0 at ≥ 2 °C, linear between.
  - Snow-to-liquid ratio (SLR): 15 at ≤ 28 °F, 12 between, 8 at ≥ 33 °F (the snotel defaults). Snow mm = precip mm × fraction × SLR.
  - Precipitation: base from the village cell; mid and upper both from the mid cell.
  - Wind chill: 13.12 + 0.6215T − 11.37V^0.16 + 0.3965TV^0.16, with V in km/h, only when T ≤ 10 °C and V ≥ 4.8; otherwise chill = T.
  - Chill wind: base uses wind10m; mid/upper use wind750 × `ALPINE_WIND_CHILL_FACTOR` (1.0, see unresolved).
- **Rows:**
  - `liquid` = total precipitation (NWS/WA parity, per ruling).
  - `snow` = snow mm. `max`/`min` = interval extremes. `chill` = computed.
  - Weather codes use the existing vocabulary: precip < 0.2 mm/3h → cloud words (≥ 87.5 % "Cloudy", ≥ 62.5 % "Mostly Cloudy", ≥ 25 % "Partly Cloudy", ≥ 12.5 % "Mostly Sunny"/"Mostly Clear", else "Sunny"/"Clear" by `isDaytimeAtResort(date, timezone)`, 06–20 local).
  - With precipitation: fraction ≥ 0.9 → "Light/Moderate/Heavy Snow"; fraction ≤ 0.1 → "Light/Moderate/Heavy Rain"; else "Rain And Snow". Intensity: < 3 mm light, < 10 mm moderate, ≥ 10 mm heavy.
- **Current tile (ruling):**
  - Base temperature from the Nesters observation; base wind from the Callaghan observation.
  - Mid/peak temperature and wind are model values at the nearest valid time within ±90 min, labelled "Model estimate".
- **Recent snow (ruling):**
  - The resort report stays primary.
  - The Callaghan 3A20P pillow is shown only as a labelled station value (never as `midSnowfallIn`).
  - RDPA is shown only as water context ("water, not snow").
- **Cache, TTL and stale thresholds:**
  - SWOB 10 min; stale after `config.OBSERVATION_STALE_THRESHOLD_MS` (2 h).
  - Alerts 10 min; same-local-day stale fallback in the resort zone.
  - Citypage 30 min.
  - ASWS 60 min with `If-Modified-Since`. Omit the station when its latest valid reading is > 12 h old.
  - RDPA 6 h.
  - Forecast: `isFresh` = the HRDPS segment run is within 12 h of the latest known HRDPS run. `isStaleFallback` = the newest segment was built > 18 h ago.
- **Kill switch:** env `DISABLED_SOURCE_IDS` (CSV, via a `core/config.ts` getter). IDs as `resort-status/docs/website/02-data-sources.md` proposes: `src.eccc-geomet`, `src.eccc-swob`, `src.eccc-citypage`, `src.eccc-alerts`, `src.bc-asws`, `src.eccc-rdpa`. If Plan C already added a CSV getter, reuse it; Plan C's per-feature boolean getters (`DRIVEBC_*`) stay as they are. Document both conventions in `.env.example` (Task 3).
- **Copy (exact; sentence case, no emoji; ruling Global):**
  - Model label: `Model estimate`
  - Forecast and weather modal source line: `Data source: Environment and Climate Change Canada (<a>Data Server End-use Licence</a>). Mid and peak values are model estimates adjusted for elevation by resortstatus.com.`. The link is `https://eccc-msc.github.io/open-data/licence/readme_en/`.
  - Recent snow modal (only when the station or RDPA is shown): `Snow pillow data: BC River Forecast Centre. Contains information licensed under the <a>Open Government Licence – British Columbia</a>.`. The link is `https://www2.gov.bc.ca/gov/content/data/policy-standards/data-policies/open-data/open-government-licence-bc`.
  - Footer (when `weatherProviderKey === "eccc"`): both sentences, without the model note.
  - Station card: label `72 Hour`; sublabel `Depth change at <a>Callaghan Creek (3A20P)</a>, off-mountain, ending <time>`. The link is `https://www.env.gov.bc.ca/wsd/data_searches/snow/asws/`.
  - RDPA line: `Precipitation, 24 h to <time>: <amount> (water, not snow)`. If the RDPA valid-time semantics stay unverified (Open facts), use `Precipitation, valid <time>: <amount> (water, not snow)`.
  - Every `<time>` is formatted with `formatResortLocalTime(value, timezone)` (zone label from `resortZoneLabel`).
  - Alert text is rendered verbatim (licence). No AI prose names an agency.
- **Files touched outside weather/forecast/snowfall** (keep these edits minimal; re-read before editing: P3c, P3d, Plan D and Plan C touch the same files):
  - `src/core/config.ts` (getters), `src/core/types.ts` (widenings), `.env.example`
  - `src/services/weather/service.ts` (`normalizeWeather` zone), `src/fetchers/forecast/nws/nws-alerts.ts` (imports the shared same-day check)
  - `src/resorts/whistler-blackcomb/AI_CONTEXT.md`, `ai-boundary-config.ts` (weather lines, Task 15)
  - `tests/scheduler-wiring.test.ts` (Task 8 names the edit)
  - `src/core/resorts/ui/resort-ui-config.ts` (`weatherProviderKey?`)
  - `src/helpers/ui-helper.ts` (footer)
  - `src/scheduling/background-scheduler.ts`
  - `src/services/ai-summary/sanitizer/rules/provider-scrub.ts`
  - `src/resorts/whistler-blackcomb/**`
  - `scripts/run-tests.ts`, `scripts/build-ui-helper-browser.js`
  - `src/styles/components/_resort-forecast.scss`, `_at-glance.scss`, `_weather-alerts.scss`

## Review Focus

1. **Unit slips.** GeoMet wind is m/s, SWOB wind is km/h, precipitation is SWE mm (not depth), and geopotential is gpm. A slip shows chill or snow off by 3.6× or 10×. Expected: the spike's sample reproduces: mid ≈ −4.0 °C, snow ≈ 100 mm/3h, chill ≈ −7.3 °C, freezing level ≈ 1,351 m. Pinned in Task 5 and Task 7.
2. **Accumulation windows shifted by 3 h, or the local day boundary misplaced.** Precipitation at valid t belongs to (t−3h, t]. Whistler is UTC-7 in December and Los Angeles UTC-8: a 1 h shift moves values between AM/PM/Night and 3 h columns. Expected: AM+PM+Night sums equal the day total, a 3 h value never lands in the neighbouring column, and WA output is byte-identical. Pinned in Tasks 6, 7 and 9 (including a column straddling local midnight).
3. **Silent wrong grid cell** after a bbox or resampling change or a layer rename. Expected: the orography check fails, the model is skipped with an error log, and the remaining models cover. Pinned in Task 8.
4. **Request storm.** The dev server respawns on save (`ts-node-dev --respawn`), a tick overlaps a running build, or 5xx retries pile up. Expected: the snapshot reload builds nothing; single-flight; the budget guard holds; back-off holds. Pinned in Task 3 and Task 8.
5. **Stale data shown as current.** This covers an old segment after a GeoMet outage, a blank latest ASWS cell, a stale SWOB observation, or an expired alert. Expected: stale flags or the value omitted, never a fresh-looking number. Pinned in Tasks 9, 10, 12 and 13.
6. **Cap not enforced across failures and restarts.** A failed build re-fetching everything, one failing model starving the others, or the counter lost at a restart. Expected: the 1,800/day host cap holds in one process; per-model shares; finished valid times kept; growing retry delay. Pinned in Tasks 3 and 8.
7. **Regressions elsewhere.** Heat colours (D9), WA byte-identical output, the 2ed895e advisor snowfall precedence and neutral icons, and the P0 unavailable states. Pinned in Tasks 11, 14 and 15.
8. **Day keys in the wrong zone.** The `normalizeWeather` tomorrow lookup for Whistler at 00:30 local (23:30 Pacific). Pinned in Task 10.

---

### Task 1: Pre-flight and fixture capture

**Files:**
- Create: `tests/fixtures/eccc/geomet/caps-{hrdps,rdps,gdps}.xml`, `{hrdps,rdps,gdps}-{precip3h,t2m,t800,t750,gz800,wind10m,wind750,cloud,orography}.tif`, `wcs-exception.xml`, `featureinfo-{model}-{cloud,wind750}.json`
- Create (far-horizon coverage): `rdps-{precip3h,t2m}-ref72.tif` (valid ref+72 h) and `gdps-{precip3h,t2m}-ref120.tif` (valid ref+120 h)
- Create: `tests/fixtures/eccc/swob/{nesters,callaghan}.json`, `alerts/whistler-bbox.json`, `citypage/bc-86.json`, `citypage/bc-86-daytime.json` (a daytime capture, so "This afternoon"/"This evening" are covered), `asws/SD-3A20P.csv`, `rdpa/rdpa-24f-village.json`
- Create: `tests/fixtures/eccc/README.md` (one line per file: URL, capture time UTC, licence)

**Interfaces:**
- Produces: the fixtures; a ledger note (in the PR body or `.superpowers/sdd/…/ledger`) recording, per model:
  - the valid time and run used
  - the TIFF width × height
  - `getGDALNoData()`
  - cloud units → `cloudScaleToPercent` (1 or 100)
  - wind750 units
  - base and mid orography at the points (RDPS and GDPS base values are new)
  - whether Plan C added a kill-switch getter, a back-off helper or a shared UA constant (grep `DISABLED_SOURCE|backoff|RESORTSTATUS_USER_AGENT` under `src/`)
  - whether RDPS/GDPS base and mid share a native cell, and whether `Precip-Accum3h` exists at ref+72 h (RDPS) and ref+120 h (GDPS) with the "accumulation ending at valid time" meaning
  - the observed publication delay (capabilities `reference_time` against the capture time), if history is visible
  - the result of every row in "Open facts and BLOCKED paths" (end of this plan): the value found, or BLOCKED with the fallback taken

- [ ] **Step 1:** Confirm the baseline. `git -C is-stevens-open log --oneline -20` shows the P3c, P3d, Plan D and Plan C commits (and not Plan A). `npm run build` is green; record the test-file count.
- [ ] **Step 2:** Capture the fixtures sequentially (`sleep 1` between calls), with `-A 'resortstatus/1.0 (+https://resortstatus.com)'`:
  - 3 capability calls (the t2m layer per model)
  - 27 GetCoverage calls (8 layers + orography per model, at one valid time V of the latest run R taken from the capabilities)
  - 1 invalid `coverageId` for `wcs-exception.xml`
  - 4 far-horizon GetCoverage calls (RDPS ref+72 h, GDPS ref+120 h; precip3h and t2m each)
  - 6 GetFeatureInfo calls (cloud and wind750 per model, for units)
  - 2 SWOB, 1 alerts, 2 citypage (night and daytime captures), 1 RDPA
  - 1 ASWS. Trim the CSV to the header, `DATE(UTC)`, the `3A20P` column and one neighbour column, last 100 rows.

  About 50 requests in total. If `numberMatched` is 0 for alerts, write `alerts/synthetic-whistler-bbox.json` with the spike §2.3 field names and 3 features sharing one id prefix (one "Howe Sound"), and say so in the README.
- [ ] **Step 3:** In a scratch script, decode each TIFF with `GeoTIFF.fromArrayBuffer` and record the ledger values above. If BC RFC publishes 3A20P's elevation on an official page, record it with the URL; else record "unverified" (it stays `null`).
- [ ] **Step 4:** Check each row of "Open facts and BLOCKED paths" against its URL and record the result in the ledger. A fact that cannot be verified takes its BLOCKED path.
- [ ] **Step 5:** Report the changed files. Do not commit.

### Task 2: Weather provider field replaces `resortUsesNwsWeather`

**Files:**
- Modify: `src/core/resorts/weather/types.ts`, `src/core/resorts/weather/resort-weather-config.ts`
- Modify: the six `src/resorts/*/weather/weather-context.ts` files
- Modify: `src/core/resorts/snowfall/resort-snowfall-config.ts` (delete `resortUsesNwsWeather`), `src/fetchers/forecast/noaa/noaa.ts` (`nwsCoveredResortKeys`)
- Test: `tests/weather-provider-config.test.ts` (register)

**Interfaces:**
- Produces:
  - `export type WeatherProviderKey = "nws" | "eccc";`
  - `export type EcccModelId = "HRDPS" | "RDPS" | "GDPS";`
  - `export interface EcccWeatherSettings { swobTempStationId: string; swobWindStationId: string; citypageId: string; alertsBbox: readonly [number, number, number, number]; alertZoneNames: readonly string[]; alertsFallbackUrl: string; coverageBbox: { lonMin: number; lonMax: number; latMin: number; latMax: number }; expectedOrographyM: Record<EcccModelId, { base: number; mid: number }>; alpineWindChillFactor: number }`
  - `ResortWeatherContract` gains `providerKey: WeatherProviderKey; eccc?: EcccWeatherSettings`.
  - `export function getResortWeatherProviderKey(resortKey: ResortKey): WeatherProviderKey` and `export function getEcccWeatherSettings(resortKey: ResortKey): EcccWeatherSettings` (throws for a non-ECCC resort) in `resort-weather-config.ts`.
- The WB values are the Global Constraints values; `expectedOrographyM` comes from the Task 1 ledger; `alpineWindChillFactor: 1.0`.
- `weather-context.ts` files are in the browser bundle: add no new runtime imports (the existing imports of runtime constants from `core/resorts/weather/default` stay).
- Plan D adds country fields to the same six `resort-config.ts` and nearby UI config: re-read them first and keep this task's edits to the weather fields only.

- [ ] **Step 1: Write the failing tests:**
  - Each WA key → `"nws"`; `whistler-blackcomb` → `"eccc"`.
  - `getEcccWeatherSettings("stevens-pass")` throws; for WB, `swobTempStationId === "1100875"`, `swobWindStationId === "1101300"`, `citypageId === "bc-86"`, `alertZoneNames` has exactly the two zones, and `expectedOrographyM.HRDPS` is `{base: 920, mid: 1414}`.
  - `refreshPointsCache()` under a recording fetch stub requests no URL for WB and requests NWS for the WA keys. This is the existing behaviour, kept.
  - `grep -r resortUsesNwsWeather src` is empty: assert by reading the files listed above.
- [ ] **Step 2:** Run `npx ts-node tests/weather-provider-config.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement. `nwsCoveredResortKeys` filters with `getResortWeatherProviderKey(k) === "nws"`.
- [ ] **Step 4:** Run it, then `tests/whistler-blackcomb.test.ts`, `tests/ui-bundle-integrity.test.ts` and `npm run type-check`. Expected: PASS.
- [ ] **Step 5:** Report the changed files. Do not commit.

### Task 3: Canada weather HTTP client (UA, back-off, kill switch, request counters, daily cap)

**Files:**
- Create: `src/fetchers/canada-weather-http.ts`
- Modify: `src/core/config.ts`. Add getters: `TIMEOUT_ECCC_MS` (10000), `ECCC_GEOMET_BASE_URL`, `ECCC_API_BASE_URL`, `ECCC_GEOMET_DAILY_REQUEST_BUDGET` (**1800**), `ECCC_GEOMET_CONCURRENCY` (4, clamped to 1..4), `ECCC_SNAPSHOT_DIR` (default `path.join(os.tmpdir(), "resortstatus-eccc")`; set one per worktree for dev), `DISABLED_SOURCE_IDS` (string[], CSV; reuse Plan C's CSV getter if it added one, and leave Plan C's boolean `DRIVEBC_*` getters alone). Re-read Plan C's `config.ts` getters first and locate by getter name.
- Modify: `.env.example`. Document `ECCC_GEOMET_DAILY_REQUEST_BUDGET`, `ECCC_GEOMET_CONCURRENCY`, `ECCC_SNAPSHOT_DIR`, `TIMEOUT_ECCC_MS` and `DISABLED_SOURCE_IDS` (with both kill-switch conventions).
- Test: `tests/fetchers/canada-weather-http.test.ts` (register)

**Interfaces:**
- Produces:
  - `export type CanadaWeatherSourceId = "src.eccc-geomet" | "src.eccc-swob" | "src.eccc-citypage" | "src.eccc-alerts" | "src.bc-asws" | "src.eccc-rdpa";`
  - `export type CanadaWeatherCounterKey = CanadaWeatherSourceId | "host:geo.weather.gc.ca";` The host key counts every request to `geo.weather.gc.ca`, i.e. `src.eccc-geomet` and `src.eccc-rdpa` together.
  - `export class SourceUnavailableError extends Error { readonly sourceId: CanadaWeatherSourceId; readonly reason: "disabled" | "backoff" | "budget" }`
  - `export async function fetchCanadaWeather(url: string, opts: { sourceId: CanadaWeatherSourceId; accept: string; dayZone: string; ifModifiedSince?: string; now?: () => Date }): Promise<Response>`: uses `coalescedGet` with UA + `Accept` (+ `If-Modified-Since`) and a `TIMEOUT_ECCC_MS` abort. It returns 2xx and 304 responses; any other status throws. `dayZone` is the resort IANA zone that defines the counter day.
  - `export function getRequestCountToday(key: CanadaWeatherCounterKey, dayZone: string, now?: Date): number` and `export function seedRequestCount(key: CanadaWeatherCounterKey, localDate: string, count: number): void` (`localDate` is `YYYY-MM-DD` in the zone passed to the counter).
  - `export function resetCanadaWeatherHttpStateForTest(): void`
- Counting: a request counts when it reaches the network. The counter increments inside the `coalescedGet` factory, so identical concurrent calls that coalesce count once.
- Budget: before fetching a `geo.weather.gc.ca` URL, if the host count for today's local date is already >= `ECCC_GEOMET_DAILY_REQUEST_BUDGET`, throw `SourceUnavailableError("budget")` with no fetch. Callers keep serving cache.
- Back-off per source:
  - Triggers: 429, 5xx, network error or timeout. Wait `min(60, 2^(n-1))` minutes after the n-th consecutive failure, or `Retry-After` if that is longer. `Retry-After` is parsed both as seconds and as an HTTP-date.
  - 403 → 60 min.
  - Success resets the count. 4xx other than 403/429 throws without back-off.
- Timeout and error messages are provider-neutral (no agency name).
- Every caller (Tasks 4, 8, 10, 12 and 13) passes the resort `dayZone` read from runtime config; no caller hard-codes a zone.

- [ ] **Step 1: Write the failing tests:**
  - Positive:
    - The UA header equals the constant; `Accept` is passed; 200 is returned.
    - After one `src.eccc-geomet` call: `getRequestCountToday("src.eccc-geomet", "America/Vancouver", now)` is 1, `"host:geo.weather.gc.ca"` is 1, `"src.eccc-swob"` is 0.
    - One `src.eccc-rdpa` call adds 1 to the host count and 0 to `src.eccc-geomet`.
    - Two concurrent identical calls make 1 fetch and the count is 1.
  - Negative:
    - 429 with `Retry-After: 600` → throws. The next call within 10 min throws `SourceUnavailableError("backoff")` without calling fetch. After 10 min (injected `now`) it fetches.
    - 429 with `Retry-After: <HTTP-date 15 min ahead>` → the next call at +14 min throws `"backoff"`; at +16 min it fetches.
    - 503 twice → back-off of 1 then 2 min.
    - 403 → 60 min.
    - 404 → throws, no back-off.
    - With `DISABLED_SOURCE_IDS=src.eccc-swob`, a swob call throws `"disabled"` with zero fetches.
    - With `ECCC_GEOMET_DAILY_REQUEST_BUDGET=3`: 2 geomet calls and 1 rdpa call succeed; the 4th call (either source on that host) throws `SourceUnavailableError("budget")` with zero extra fetches. A `src.eccc-swob` call (other host) still succeeds.
  - Edge:
    - 304 is returned (null body), not thrown.
    - The counter day is the resort-local date: with `dayZone: "America/Vancouver"`, a call at 2026-12-11T06:59Z (Dec 10 23:59 local, but Dec 11 in UTC) counts into Dec 10; a call at 2026-12-11T07:01Z (00:01 Dec 11 local) starts a new day and the count is 1.
    - `seedRequestCount("host:geo.weather.gc.ca", "2026-12-09", 500)` is ignored when today's local date is 2026-12-10; seeding today's date with 500 makes the count 500.
    - A timeout (fetch never resolves; `TIMEOUT_ECCC_MS=20`) counts as a failure and starts back-off.
    - The default `ECCC_GEOMET_DAILY_REQUEST_BUDGET` is 1800 and `ECCC_GEOMET_CONCURRENCY=9` clamps to 4.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run it, then `tests/coalesced-fetch.test.ts`. Expected: PASS.
- [ ] **Step 5:** Report the changed files. Do not commit.

### Task 4: GeoMet layers, run detection and coverage decoding

**Files:**
- Create: `src/fetchers/forecast/eccc/geomet-layers.ts`, `geomet-capabilities.ts`, `geomet-coverage.ts`
- Test: `tests/fetchers/eccc-geomet.test.ts` (register)

**Interfaces:**
- Consumes: `fetchCanadaWeather` (Task 3), `EcccModelId`, `EcccWeatherSettings["coverageBbox"]` (Task 2).
- Produces:
  - `export type EcccLayerKey = "precip3h" | "t2m" | "t800" | "t750" | "gz800" | "wind10m" | "wind750" | "cloud";`
  - `export const ECCC_LAYER_KEYS: readonly EcccLayerKey[]`
  - `export const ECCC_MODELS: Record<EcccModelId, { layers: Record<EcccLayerKey, string>; orographyLayer: string; detectionLayer: string; detectionCadenceHours: 6 | 12; consumedRunHoursUtc: readonly number[]; publicationDelayHours: number; horizonHours: number; cloudScaleToPercent: number }>`. HRDPS consumes `[0,6,12,18]` with horizon 48; RDPS `[0,12]` with 84; GDPS `[0,12]` with 168. `detectionCadenceHours` is 6 for HRDPS and RDPS and 12 for GDPS (RDPS runs every 6 h but only 00/12 are consumed). `publicationDelayHours` is 3 (assumed; replace by the Task 1 ledger value when measured).
  - `export type ModelRunInfo = { latestRunIso: string; retainedRunIsos: string[]; validEndIso: string };`
  - `export function buildLayerCapabilitiesUrl(layer: string): string`
  - `export function parseLayerCapabilities(xml: string): ModelRunInfo | null`. It reads `<Dimension name="reference_time" … default="…">start/end/PTnH</Dimension>` (expand the list) and the end of the `time` dimension.
  - `export async function fetchModelRunInfo(model: EcccModelId): Promise<ModelRunInfo | null>`
  - `export type CoverageGrid = { width: number; height: number; valueAt(lat: number, lon: number): number | null };`
  - `export function buildCoverageUrl(p: { layer: string; bbox: EcccWeatherSettings["coverageBbox"]; validIso: string | null; referenceIso: string | null }): string`. It uses `toFixed(2)` bbox numbers; `TIME` and `DIM_REFERENCE_TIME` are omitted when null (orography).
  - `export function toCellValue(raw: number | undefined, nodata: number | null): number | null`. NaN, undefined and nodata → null.
  - `export async function decodeCoverageGrid(buf: ArrayBuffer): Promise<CoverageGrid>`. The cell comes from `getOrigin()`/`getResolution()`; a point outside the grid → null.
  - `export class GeometCoverageError extends Error { readonly exceptionCode: string | null }`
  - `export async function fetchCoverageGrid(p: Parameters<typeof buildCoverageUrl>[0]): Promise<CoverageGrid>`. A non-`image/tiff` response → `GeometCoverageError` with the `exceptionCode` attribute; the message never includes the body.

- [ ] **Step 1: Write the failing tests** (fixtures from Task 1):
  - Positive:
    - `parseLayerCapabilities(caps-hrdps.xml)` gives the latest run recorded in the ledger; `retainedRunIsos` is 6-hourly and ascending.
    - `buildCoverageUrl` for HRDPS t2m equals the exact Global Constraints string with the ledger V/R.
    - Decoding `hrdps-orography.tif`: `valueAt(50.115,-122.949)` ≈ 920 and `valueAt(50.06,-122.95)` ≈ 1414 (±1). RDPS mid ≈ 1431 and GDPS mid ≈ 1426.
    - `hrdps-t800.tif` at the mid point equals the ledger value.
  - Negative:
    - Capabilities with no `reference_time` dimension → null.
    - `wcs-exception.xml` served as `text/xml` with status 200 → `GeometCoverageError`, and the message does not contain the XML text.
    - A capabilities HTTP 500 → `fetchModelRunInfo` rejects. The back-off from Task 3 applies.
  - Edge:
    - Same native cell: when the ledger says RDPS (or GDPS) base and mid share a cell, `valueAt` at the base point and at the mid point returns equal non-null numbers; the test fails if the lookup throws or returns null for either.
    - Far horizon: `rdps-t2m-ref72.tif` and `gdps-t2m-ref120.tif` decode at the mid point to the ledger values. If the ledger marks them BLOCKED, the test is skipped with that reason and days 5-7 are expected empty.
    - `toCellValue(NaN, null) === null`; `toCellValue(nodata, nodata) === null` with the ledger's nodata; `toCellValue(0, nodata) === 0`.
    - A point outside the bbox → null.
    - The orography URL has no `TIME=`.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement. Fill `cloudScaleToPercent` from the ledger.
- [ ] **Step 4:** Run it. Expected: PASS.
- [ ] **Step 5:** Report the changed files. Do not commit.

### Task 5: Elevation method (pure math)

**Files:**
- Create: `src/fetchers/forecast/eccc/eccc-elevation-method.ts`
- Create: `src/core/resorts/snowfall/snow-ratio-defaults.ts`. Move `DEFAULT_COLD_THRESHOLD_F`, `DEFAULT_COLD_RATIO`, `DEFAULT_TYPICAL_RATIO`, `DEFAULT_WARM_THRESHOLD_F` out of `src/fetchers/snowfall/snotel/snotel-timeseries.ts:25-28` and export them, plus `DEFAULT_WARM_RATIO = 8`. snotel imports them; its behaviour is unchanged.
- Test: `tests/fetchers/eccc-elevation-method.test.ts` (register)

**Interfaces:**
- Produces:
  - `export type ProfilePoint = { heightM: number; tempC: number };`
  - `export function z750FromThickness(z800M: number, t800C: number, t750C: number): number`
  - `export function pressureLevelTempC(p: { z800M: number; t800C: number; z750M: number; t750C: number }, heightM: number): number`
  - `export function baseTempC(villageT2mC: number, villageOrographyM: number, baseM: number): number`
  - `export function buildProfile(p: { village: { orographyM: number; t2mC: number | null }; mid: { orographyM: number; t2mC: number | null }; z800M: number | null; t800C: number | null; t750C: number | null }): ProfilePoint[]`. It drops null points and pressure points below the mid-cell orography, and sorts ascending.
  - `export function freezingLevelM(profile: ProfilePoint[]): number | null`. Fewer than 2 points → null.
  - `export function snowFraction(tempC: number): number`
  - `export function snowToLiquidRatio(tempC: number): number`
  - `export function windChillC(tempC: number, windKph: number): number`
  - `export function shortForecastFor(p: { precip3hMm: number | null; snowFraction: number | null; cloudPercent: number | null; isDaytime: boolean }): string | null`. `isDaytime` comes from the caller (`isDaytimeAtResort`); this module has no time-of-day logic.

- [ ] **Step 1: Write the failing tests** (spike sample, HRDPS 18Z valid 2026-12-10T21Z):
  - Positive:
    - `z750FromThickness(1814.6, -3.73, -7.35)` within 2320 ± 5.
    - `pressureLevelTempC` at 1850 → −3.98 ± 0.05; at 2284 → −7.09 ± 0.1.
    - `baseTempC(2.73, 920, 675)` → 4.32 ± 0.01.
    - `freezingLevelM` of [(920, 2.73), (1414, −0.40), (1814.6, −3.73), (2320, −7.35)] → 1350.9 ± 1.
    - `windChillC(-4, 7.7)` → −7.33 ± 0.05.
    - Snow for mid: 6.69 × `snowFraction(-3.98)` × `snowToLiquidRatio(-3.98)` = 100.35 ± 0.1 mm.
  - Negative:
    - `windChillC(12, 30) === 12` (warm); `windChillC(-5, 3) === -5` (calm).
    - `shortForecastFor({precip3hMm: null, cloudPercent: null, …}) === null`.
    - `buildProfile` with only one non-null point → `freezingLevelM` null.
  - Edge:
    - Inversion [(920, −2), (1414, 1), (1815, −1), (2320, −5)] → 1614.5 ± 1 (the highest crossing).
    - All below zero [(920, −3), …] → 458 ± 1.
    - All above zero with top (2320, 1) → 2473.8 ± 1.
    - An extreme warm profile clamps at 6000.
    - `snowFraction(1) === 0.5`, `snowFraction(0) === 1`, `snowFraction(2) === 0`.
    - `snowToLiquidRatio(-1) === 12`, `(-2.3) === 15`, `(0.6) === 8`.
    - Equal heights (village and mid in one native cell): `buildProfile` with village `{orographyM: 1414, t2mC: -0.4}`, mid `{orographyM: 1414, t2mC: -0.4}`, z800 1814.6, t800 -3.73, t750 -7.35 returns 3 points with heights [1414, 1814.6, 2320] (the duplicate village point is dropped), and `freezingLevelM` is 1352.5 ± 1 (extrapolated below the bottom at 6.5 C/km), finite and never NaN.
    - `shortForecastFor`: 0.1 mm with 90 % cloud → "Cloudy"; 5 mm with fraction 1 → "Moderate Snow"; 12 mm with fraction 0 → "Heavy Rain"; 2 mm with fraction 0.5 → "Rain And Snow"; 0 mm, 5 %, night → "Clear".
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement the freezing-level scan:
  - Go from the top down and take the first segment where the lower point is > 0 and the upper point is ≤ 0.
  - With no such segment: if the top point is > 0, extrapolate above it at 6.5 °C/km; otherwise extrapolate below the bottom point.
  - Clamp the result to [0, 6000].
- [ ] **Step 4:** Run it plus `tests/services/snowfall/service.test.ts` and the snotel tests. Expected: PASS.
- [ ] **Step 5:** Report the changed files. Do not commit.

### Task 6: Shared interval-to-details builder (resort zone)

**Files:**
- Create: `src/services/elevation-forecast/interval-details.ts`
- Modify: `src/services/elevation-forecast/service.ts`. Move `SUMMARY_BUCKETS`, `EXPANDED_BUCKETS`, the bucket-range function (today `buildBucketRangePt`), `sumWeightedOverlap`, `maxOverlapValue`, `minOverlapValue`, `resolveWeatherCodeFallback` and the row helpers (`sumRowValues`, `maxRowValue`, `minRowValue`) into the new file and import them back. Every moved function that touches a date takes the resort zone. The NWS callers in `service.ts` pass `"America/Los_Angeles"`, so WA output is byte-identical.
- Modify: `src/services/elevation-forecast/types.ts`. Export `ElevationIntervalSet` (today's private `OmElevationIntervals` shape) and use it in `service.ts`.
- Test: `tests/services/elevation-forecast/interval-details.test.ts` (register)

**Interfaces:**
- Produces:
  - `export type DetailsBucket = { key: ForecastDetailsColumnKey; label: string; startHour: number; endHour: number };`. Labels: "AM", "PM", "Night", "7 AM", "10 AM", "1 PM", "4 PM", "7 PM", "10 PM" (the same labels as `noaa-elevation-forecast.ts:336-349`).
  - `export type ElevationIntervalSet = { snowIntervals: IntervalValue[]; precipIntervals: IntervalValue[]; temperatureIntervals: IntervalValue[]; chillIntervals: IntervalValue[]; weatherCodeFallbacks: WeatherCodeFallback[] };`
  - `export function buildBucketRange(dateLocal: string, bucket: DetailsBucket, timezone: string): { start: Date; end: Date }`. `start` = `localWallTimeToDate({year, month, day, hour: bucket.startHour, minute: 0}, timezone)`. `end` for `endHour` 24 = local midnight of the next calendar date, also via `localWallTimeToDate` (never `start + 24 h`; DST-safe).
  - `export function buildElevationDetailsFromIntervals(p: { elevationKey: ElevationKey; dateLocal: string; timezone: string; intervals: ElevationIntervalSet; meta: ElevationDetails["meta"] }): ElevationDetails`. Rows are in the order snow, liquid, max, min, chill. `resolveWeatherCodeFallback` also takes `timezone` (nearest entry to 10:00 local for "am").
  - `export function summarizeDayFromDetails(details: ElevationDetails): ElevationDay | null`. Sum snow and liquid over the non-null summary values (mm → in); extremes in °C → °F. Return null when the `max` row has no value.
- Existing public fields named `datePt` and `dateKeyPt` keep their names and hold the resort-local date (documented in Task 9).

- [ ] **Step 1: Write the failing tests.** First capture the pre-move output of the existing builder for a fixed WA input (`America/Los_Angeles`, a 2026-12-10 interval set) and paste it into the test as the expected literal.
  - Fixture: precipitation intervals [t−3h, t) in mm, for `dateLocal` 2026-12-10, `timezone` `America/Vancouver` (UTC-7; local 07:00 = 14:00Z):

    | Interval (UTC) | Local | mm |
    |---|---|---|
    | 12-10 06Z–09Z | 12-09 23:00–02:00 | 9 |
    | 09Z–12Z | 02–05 | 1 |
    | 12Z–15Z | 05–08 | 2 |
    | 15Z–18Z | 08–11 | 4 |
    | 18Z–21Z | 11–14 | 8 |
    | 21Z–12-11 00Z | 14–17 | 16 |
    | 12-11 00Z–03Z | 17–20 | 32 |
    | 03Z–06Z | 20–23 | 64 |
    | 06Z–09Z | 23–02 (straddles local midnight) | 128 |
  - Positive (Vancouver):
    - AM [07,13) = 0.6667 + 4 + 5.3333 = 10.0 mm (±0.001).
    - PM [13,19) = 2.6667 + 16 + 21.3333 = 40.0 mm.
    - Night [19,24) = 10.6667 + 64 + 42.6667 = 117.3333 mm.
    - Expanded columns: 7 AM 3.3333, 10 AM 6.6667, 1 PM 13.3333, 4 PM 26.6667, 7 PM 53.3333, 10 PM 64.0 (the 10 PM column [22,24) takes 21.3333 from the 20–23 interval and 42.6667 from the straddling 23–02 interval). AM, PM and Night each equal the sum of their columns.
    - Day total 167.3333 mm = 6.5879 in (±0.001) from `summarizeDayFromDetails`. The 9 mm interval that ends at 02:00 local on Dec 10 contributes to no bucket (buckets cover 07–24 local, matching the existing `recomputeDailyTotals`).
    - The weather code for "am" comes from the entry nearest 10:00 local (17:00Z): fallbacks `{16:00Z → "A", 19:00Z → "B"}` give "A".
  - Zone sensitivity (proves the zone is used, not a constant): the same intervals with `timezone: "America/Los_Angeles"` (UTC-8; AM = 15Z–21Z) give AM = 12.0 mm and PM = 48.0 mm, and the nearest-to-10:00 code (18:00Z) is "B".
  - Negative:
    - No intervals → all rows null and `summarizeDayFromDetails` null.
    - A weather-code fallback only at 20:00Z (3 h from 17:00Z) → `weatherCode` null.
  - Edge:
    - Intervals only for PM → AM null, PM value, the day summary over PM only.
    - Max and min across a bucket edge use overlap semantics.
    - DST-safe edges: `buildBucketRange("2026-11-01", Night bucket, "America/Los_Angeles")` (the day clocks go back) returns start `2026-11-02T03:00:00.000Z` (19:00 PST) and end `2026-11-02T08:00:00.000Z` (next local midnight, from `localWallTimeToDate`, not start + 5 h arithmetic on a pre-change offset); `buildBucketRange("2026-12-10", Night bucket, "America/Vancouver")` returns `2026-12-11T02:00:00.000Z` to `2026-12-11T07:00:00.000Z`.
    - `tests/services/elevation-forecast/service.test.ts` is unchanged and green (WA byte-identical).
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement the move and the two functions.
- [ ] **Step 4:** Run the new test and `tests/services/elevation-forecast/service.test.ts`. Expected: PASS.
- [ ] **Step 5:** Report the changed files. Do not commit.

### Task 7: Segment planning, segment build and assembly

**Files:**
- Create: `src/fetchers/forecast/eccc/concurrency.ts`, `src/fetchers/forecast/eccc/eccc-forecast-build.ts`
- Test: `tests/fetchers/eccc-forecast-build.test.ts` (register)

**Interfaces:**
- Consumes: Tasks 4–6.
- Produces:
  - `export async function mapWithConcurrency<T, R>(items: readonly T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]>`. On the first rejection it starts no new item, awaits the in-flight ones, then rejects.
  - `export type PointSample = { precip3hMm: number | null; t2mC: number | null; t800C: number | null; t750C: number | null; gz800M: number | null; wind10mMs: number | null; wind750Ms: number | null; cloudPercent: number | null };`
  - `export type ValidTimeSample = { validIso: string; referenceIso: string; base: PointSample; mid: PointSample };`
  - `export type SegmentBuild = { model: EcccModelId; referenceIso: string; builtAtIso: string; samples: ValidTimeSample[] };`
  - `export type SegmentPlan = { model: EcccModelId; referenceIso: string; validIsos: string[] };`
  - `export function planSegment(p: { model: EcccModelId; referenceIso: string; validEndIso: string; afterIso: string; untilIso: string }): SegmentPlan | null`. Valid times are 3 h aligned in (afterIso, untilIso] ∩ (ref, ref + horizon] ∩ ≤ validEndIso; empty → null.
  - `export type GridFetcher = (layer: string, validIso: string, referenceIso: string) => Promise<CoverageGrid>;`
  - `export class SegmentBuildError extends Error { readonly completed: ValidTimeSample[]; readonly failedValidIsos: string[] }`
  - `export async function buildSegment(plan: SegmentPlan, points: { base: {lat:number;lon:number}; mid: {lat:number;lon:number} }, fetchGrid: GridFetcher, concurrency: number, now: Date, prior?: ValidTimeSample[]): Promise<SegmentBuild>`. Valid times already in `prior` are skipped, so it makes `(validIsos not in prior).length × 8` requests. It rejects with `SegmentBuildError` if any request fails. `completed` holds `prior` plus every valid time whose 8 layers all succeeded, so a retry fetches only the missing times (S1). A valid time is atomic: all 8 layers or it is not completed.
  - `export function startOfLocalDayIso(now: Date, timezone: string): string` and `export function endOfLocalDay7Iso(now: Date, timezone: string): string`: local midnight of today and of the day after local day 7, both from `localWallTimeToDate`.
  - `export type AssembledForecast = { intervalsByElevation: Record<ElevationKey, ElevationIntervalSet>; freezingLevels: Array<{ validIso: string; meters: number | null }>; modelByValidIso: Record<string, EcccModelId>; samplesAt(iso: string): { model: EcccModelId; byElevation: Record<ElevationKey, { tempC: number | null; windKph: number | null; shortForecast: string | null }> } | null };`
  - `export function assembleForecast(p: { segments: Partial<Record<EcccModelId, SegmentBuild>>; orography: Partial<Record<EcccModelId, { base: number; mid: number }>>; elevationsM: { base: number; mid: number; upper: number }; startIso: string; endIso: string; alpineWindChillFactor: number; timezone: string }): AssembledForecast`
- Assembly rules:
  - Per valid time, take the first model in HRDPS > RDPS > GDPS that has that time.
  - Precipitation and snow intervals are [t−3h, t). Temperature and chill intervals are [t−1.5h, t+1.5h).
  - The weather-code time is t−1.5h; daytime is `isDaytimeAtResort(weatherCodeTime, timezone)` (06–20 local).
  - A null input field → that interval is omitted (never 0).
  - Wind: m/s × 3.6 → km/h.
  - Cloud: × `cloudScaleToPercent`.

- [ ] **Step 1: Write the failing tests** (inject `CoverageGrid` stubs: `valueAt` returns per-layer constants or the decoded Task 1 fixtures):
  - Positive:
    - `planSegment` HRDPS ref 2026-12-09T18Z, after = ref, until = ref+48h → 16 times, the first 21Z, the last 2026-12-11T18Z.
    - RDPS ref 12Z with after = HRDPS end (2026-12-11T18Z) → first 21Z and last ref+84h.
    - `buildSegment` makes exactly 16 × 8 grid calls.
    - The assembled mid snow at 21Z = 100.35 ± 0.1 mm with the spike values; the mid temperature interval −3.98.
  - Seams:
    - With HRDPS to T and RDPS from T−6h to T+36h, every valid time ≤ T comes from HRDPS and every one > T from RDPS; `modelByValidIso` shows the switch exactly after T.
    - The GDPS → day 5–7 handoff likewise.
    - With no HRDPS segment, RDPS samples cover from `startIso`.
  - Model run missing: `planSegment` with ref+horizon < afterIso → null. `assembleForecast` with only GDPS → intervals only after the GDPS start; no throw.
  - Partial layers: a `fetchGrid` that rejects for t750 at the 9th of 16 valid times → `buildSegment` rejects with `SegmentBuildError` and returns no `SegmentBuild`. Instrument in-flight calls: the max is never > 4, and no new call starts after the rejection. `completed` has no entry for the failed time and no entry with fewer than 8 layers.
  - Retry keeps work: calling `buildSegment` again with `prior = error.completed` (fetch now succeeds) makes exactly `(16 − completed.length) × 8` calls, none for a valid time in `completed`, and returns all 16 samples.
  - Edge:
    - A nodata (null) wind750 → the chill interval for mid/upper is omitted while temperature is present.
    - `cloudPercent` null and precipitation 0 → no weather code.
    - Precipitation null → no snow or precipitation interval (not 0).
    - Daytime from the zone helper: a sample with cloud 5 % and no precipitation valid at 2026-12-10T15:00Z (weather-code time 13:30Z = 06:30 local, UTC-7) → "Sunny"; valid at 2026-12-10T13:00Z (11:30Z = 04:30 local) → "Clear". (With a UTC-8 assumption the first would read "Clear".)
    - Day edges in the resort zone: for `now` 2026-12-10T01:30Z (Dec 9 18:30 local) in `America/Vancouver`, `startOfLocalDayIso` is `2026-12-09T07:00:00.000Z` and `endOfLocalDay7Iso` is `2026-12-16T07:00:00.000Z`; for `America/Los_Angeles` they are `2026-12-09T08:00:00.000Z` and `2026-12-16T08:00:00.000Z`.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run it. Expected: PASS.
- [ ] **Step 5:** Report the changed files. Do not commit.

### Task 8: Forecast store, snapshot, background job and scheduler

**Files:**
- Create: `src/fetchers/forecast/eccc/eccc-forecast-store.ts`, `eccc-forecast-job.ts`
- Modify: `src/scheduling/background-scheduler.ts` (start/stop the job through the scheduler's `deps`; first tick inside `runInitialRefresh`, non-blocking)
- Modify: `tests/scheduler-wiring.test.ts` (the one existing test edit this plan makes, named in Step 4)
- Test: `tests/fetchers/eccc-forecast-job.test.ts` (register; set `ECCC_SNAPSHOT_DIR` to an `fs.mkdtempSync` dir)

**Interfaces:**
- Consumes: Tasks 3, 4, 7; `getEcccWeatherSettings`, `getResortWeatherProviderKey`; `getResortRuntimeConfigByKey` + `resolveRuntimeNumber` for points, elevations and the resort IANA zone.
- Produces:
  - `export type EcccForecastSnapshot = { version: 1; resortKey: ResortKey; timezone: string; segments: Partial<Record<EcccModelId, SegmentBuild>>; orography: Partial<Record<EcccModelId, { base: number; mid: number }>>; runChecks: Partial<Record<EcccModelId, { checkedAtIso: string; latestRunIso: string | null }>>; nextAttemptAtIso: Partial<Record<EcccModelId, string>>; consecutiveFailures: Partial<Record<EcccModelId, number>>; partial: Partial<Record<EcccModelId, { referenceIso: string; samples: ValidTimeSample[] }>>; geometRequests: { localDate: string; hostCount: number; byModel: Record<EcccModelId, number> } };`
  - `export function getEcccSnapshot(resortKey: ResortKey): EcccForecastSnapshot | null`
  - `export function commitEcccSegment(resortKey: ResortKey, segment: SegmentBuild, now: Date, timezone: string): void`. When it replaces a segment, samples from the old one with valid < the new ref and ≥ start of today (local, via `startOfLocalDayIso`) are kept. It clears `partial` and `consecutiveFailures` for that model.
  - `export async function loadEcccSnapshot(resortKey: ResortKey): Promise<void>` and `export async function saveEcccSnapshot(resortKey: ResortKey): Promise<void>`. Writes are atomic (`.tmp` + rename). A corrupt or wrong-version file is ignored with a warning. Loading seeds the host counter and the per-model counts only when `geometRequests.localDate` equals today's local date.
  - `export function clearEcccForecastStoreForTest(): void`
  - `export const ECCC_MODEL_BUDGET_SHARE: Record<EcccModelId, number> = { HRDPS: 0.40, RDPS: 0.20, GDPS: 0.40 };`
  - `export const ECCC_RETRY_DELAYS_MIN = [30, 60, 120, 240] as const;` (the n-th consecutive failure uses index min(n−1, 3))
  - `export type EcccJobDeps = { fetchModelRunInfo: typeof fetchModelRunInfo; fetchGrid: GridFetcher; fetchOrography: (model: EcccModelId) => Promise<CoverageGrid>; now: () => Date };`
  - `export type EcccJobTickResult = { checked: EcccModelId[]; built: EcccModelId[]; skipped: Array<{ model: EcccModelId; reason: "not-due" | "no-new-run" | "run-missing" | "budget" | "failed" | "cell-mismatch" | "disabled" | "backoff" | "busy" }> };`
  - `export async function runEcccForecastJobTick(resortKey: ResortKey, deps?: Partial<EcccJobDeps>): Promise<EcccJobTickResult>`
  - `export function getEcccForecastResortKeys(keys: readonly ResortKey[]): ResortKey[]`
  - `export const ECCC_JOB_TICK_MS = 10 * 60 * 1000;`
- Job rules:
  - Single-flight per resort: an overlapping tick returns `busy`.
  - A check is due when there is no prior check, or when ≥ 30 min have passed since the last check and now ≥ latest known run + `detectionCadenceHours` + `publicationDelayHours`, or when ≥ 6 h have passed since the last check.
  - Order: HRDPS, then RDPS, then GDPS (each plan uses the previous model's end).
  - Run choice: the newest retained run whose UTC hour is in `consumedRunHoursUtc` and is newer than the stored segment. No such run → `no-new-run`. Capabilities null → `run-missing`.
  - Orography: once per model per process and whenever it is missing from the snapshot. A point off by more than 5 m from `expectedOrographyM` → `cell-mismatch` plus `console.error`; the model is not built.
  - Budget (B2, cap 1,800): a build of `needed` requests (`validIsos not yet completed × 8`, plus detection and orography requests) is refused with `budget` when `hostCount + needed > ECCC_GEOMET_DAILY_REQUEST_BUDGET`, or when `byModel[model] + needed > floor(cap × ECCC_MODEL_BUDGET_SHARE[model])`. One warning per model per local day. Reads of the store continue. Counts are for the resort-local date and reset at local midnight.
  - Failure: keep the previous segment, keep the finished valid times in `partial[model]` (`SegmentBuildError.completed`), increment `consecutiveFailures[model]`, set `nextAttemptAtIso = now + ECCC_RETRY_DELAYS_MIN[min(n−1,3)]` min, and return `failed`. The next attempt for the same reference passes `partial.samples` as `prior`. A new reference run discards `partial`.
  - Cold start with no HRDPS segment: backfill [start of today local, latest ref) from the newest retained run ≤ start of today, as an extra HRDPS plan merged into the same commit.
  - Save the snapshot after each commit and after each check.
  - The job runs only for resorts where `getEcccForecastResortKeys` allows it (WB is in `UNLAUNCHED_RESORT_KEYS`, so production traffic is zero until launch).
- Scheduler: register one interval through the existing `deps.setInterval(fn, ECCC_JOB_TICK_MS, "interval:eccc-forecast")` and track it in `activeIntervals`, over `getEcccForecastResortKeys(getActiveResortKeys())` (which skips seasonal closures). It runs all day (model runs arrive at any hour) and does not use the per-resort (zone, window) unified-refresh groups, which are unchanged. Stop clears it via `activeIntervals`. Log one line per tick with the checked, built and skipped models and the host request count. No bare `setInterval`.

- [ ] **Step 1: Write the failing tests** (all deps injected; fake clock; the resort zone is `America/Vancouver`). Plan sizes come from `planSegment`, not hard-coded: with HRDPS ref 2026-12-09T18Z the plan has 16 valid times; RDPS ref 2026-12-09T12Z after the HRDPS end has 10 (2026-12-11T21Z to 2026-12-13T00Z); GDPS has the count `planSegment` returns for `now` 2026-12-10T01:30Z (24-26 depending on `endOfLocalDay7Iso`).
  - Positive:
    - A cold tick with HRDPS 18Z, RDPS 12Z and GDPS 12Z builds all three. The grid call counts equal the sum of `plan.validIsos.length × 8` over the plans the job made (HRDPS 16×8 plus the backfill, RDPS 10×8, GDPS ≤ 26×8), plus 3 orography calls. The total host count is ≤ 600 and the arithmetic `1190 + coldCount ≤ 1800` holds (steady plus one cold start fits the cap).
    - The snapshot file exists, and a restarted store (clear + `loadEcccSnapshot`) makes 0 grid calls on the next tick.
    - `getEcccForecastResortKeys(ALL_RESORT_KEYS)` → `["whistler-blackcomb"]`.
  - Model run missing:
    - The capabilities stub returns null → `run-missing`; the segments are unchanged.
    - The latest HRDPS run equals the stored one → `no-new-run` and zero grid calls.
    - The RDPS latest is 06Z with 00Z already built → `no-new-run`.
  - Partial layers (S1): one HRDPS grid call rejects at the 9th valid time → `failed`; the previous HRDPS segment is still in the store; `partial.HRDPS.samples` has no incomplete time; a tick 10 min later is `not-due`/`backoff`; a tick 31 min later retries and makes exactly `(16 − completed) × 8` calls, then commits.
  - Retry delay growth: failures 1, 2, 3, 4, 5 set `nextAttemptAtIso` to now + 30, 60, 120, 240 and 240 min; a success resets `consecutiveFailures` to 0.
  - Budget (B2):
    - The default cap read from config is 1800.
    - Seed `hostCount` at 1,700: the HRDPS build (128 requests) is skipped with `budget` (1,828 > 1,800), a warning is logged once, and the store still serves the previous segment.
    - Per-model share: seed `byModel.HRDPS = 650`: HRDPS (650 + 128 > floor(1800 × 0.40) = 720) is skipped with `budget`, while RDPS and GDPS still build in the same tick.
    - Counts reset at resort-local midnight: a tick at 2026-12-11T06:59Z (23:59 local) still sees the seeded counts; a tick at 2026-12-11T07:01Z (00:01 local) sees 0.
    - A snapshot saved with `localDate` 2026-12-09 does not seed today's (2026-12-10) counters.
  - Edge:
    - Two concurrent ticks → the second returns `busy` and grid calls are not doubled.
    - Orography off by 30 m for RDPS → `cell-mismatch`; HRDPS and GDPS still build.
    - `DISABLED_SOURCE_IDS=src.eccc-geomet` → `disabled`, zero calls.
    - A corrupt snapshot file → ignored, cold build.
    - After a new HRDPS commit at 18Z (valid times in `America/Vancouver`), today's samples before the new ref and on or after 2026-12-10T07:00Z (local midnight) are kept from the old segment; samples before that instant are dropped.
  - Scheduler: with `deps.setInterval` recorded, starting the scheduler for WB-allowed keys registers exactly one `"interval:eccc-forecast"` interval with period `ECCC_JOB_TICK_MS`; stopping clears it; with WB not allowed none is registered.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement the store, the job and the scheduler wiring.
- [ ] **Step 4:** Update `tests/scheduler-wiring.test.ts`: re-read its assertions (they count `intervals` and live timers per case). Every case whose allowed keys include `whistler-blackcomb` (the 6-resort case) gains exactly one interval (for example `intervals: 3` becomes `4`, and the live-timer total grows by 1). Every case without WB is unchanged; assert that. Then run it, `tests/fetchers/eccc-forecast-job.test.ts`, and `tests/whistler-blackcomb.test.ts` (its background-refresh test must still pass). Expected: PASS.
- [ ] **Step 5:** Report the changed files. Do not commit.

### Task 9: ECCC 7-day elevation forecast (read path)

**Files:**
- Create: `src/fetchers/forecast/eccc/eccc-forecast-read.ts`, `src/services/elevation-forecast/eccc-forecast.ts`
- Modify: `src/core/types.ts`:
  - `ElevationForecast7Day.source: "NOAA_NWS_GRIDPOINTS" | "ECCC_GEOMET"`
  - `ElevationDetails.meta.sourceName` adds `"ECCC"`
  - `ElevationDetails.meta.models?: EcccModelId[]`
  - Document in a type comment that the fields named `datePt` and `dateKeyPt` hold the resort-local date (names unchanged; the UI reads them as the day key).
- Test: `tests/services/elevation-forecast/eccc-forecast.test.ts` (register)

**Interfaces:**
- Consumes: Tasks 6, 7, 8.
- Produces:
  - `export function readAssembledEcccForecast(resortKey: ResortKey, now: Date): AssembledForecast | null`. It is memoized on the snapshot identity and today's resort-local date (zone from runtime config).
  - `export type EcccModelNow = { validIso: string; model: EcccModelId; byElevation: Record<ElevationKey, { tempC: number | null; windKph: number | null; shortForecast: string | null }>; freezingLevelM: number | null };`
  - `export function getEcccModelValuesAt(resortKey: ResortKey, at: Date): EcccModelNow | null` (nearest valid time within ±90 min)
  - `export function getEcccElevationForecast7Day(resortKey: ResortKey, now?: Date): ElevationForecast7Day | null`
- Output:
  - 7 local dates from today; `detailsByDateAndElevation` for every date with data.
  - `days[]` holds today if any summary bucket has a mid `max`; other dates only if AM and PM have `max` at all three elevations. Uncovered dates are omitted, not zero-filled.
  - `meta.sourceName: "ECCC"`, `meta.updatedAtIso` = the HRDPS ref (else the newest ref), `meta.models` = the models used that day.
  - `fetchedAt` = the newest `builtAtIso`; `lastChecked` = the newest check.
  - `isFresh` and `isStaleFallback` per the Global Constraints.
  - `points` from the runtime gridpoints.

- [ ] **Step 1: Write the failing tests** (seed the store with Task 7 stub segments through `commitEcccSegment`):
  - Positive:
    - The full store → 7 `days`; each detail has rows `["snow","liquid","max","min","chill"]` with metric values; `days[1].mid.snowIn` equals its summary sum in inches.
    - The `liquid` row equals total precipitation, not rain only.
    - `source === "ECCC_GEOMET"`.
  - Seams: day 2 has `meta.models` `["HRDPS","RDPS"]`; day 5 has `["GDPS"]`.
  - Negative:
    - An empty store → null.
    - No GDPS segment, with the clock at 2026-12-10T01:30Z, HRDPS ref 2026-12-09T18Z and RDPS ref 12Z (last valid 2026-12-13T00Z = Dec 12 17:00 local, UTC-7; the clock is Dec 9 18:30 local) → `days` are Dec 9–12 (length 4). Dec 13–15 have no `days` entry, and their details are absent or all-null.
  - Stale: the newest build 19 h old → `isStaleFallback === true`. The HRDPS ref two runs behind the latest known run → `isFresh === false`.
  - Edge: `getEcccModelValuesAt` 2 h from any valid time → null; the mid temperature at a valid time equals `pressureLevelTempC`.
  - Local midnight (zone `America/Vancouver`, UTC-7): `readAssembledEcccForecast` at 2026-12-11T06:59Z (Dec 10 23:59 local) and `getEcccElevationForecast7Day` give `days[0].date === "2026-12-10"`; at 2026-12-11T07:01Z (00:01 local) they give `"2026-12-11"` (memoization must not reuse the earlier result). The 3 h interval that straddles local midnight (23:00-02:00 local) contributes with weight 1/3 to Dec 10's 10 PM column and nothing to Dec 11 (buckets start at 07:00 local); no value leaks into the wrong date.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run it plus `npm run type-check`. Expected: PASS.
- [ ] **Step 5:** Report the changed files. Do not commit.

### Task 10: Weather station (Nesters + Callaghan + citypage periods + freezing level)

**Files:**
- Create: `src/fetchers/forecast/eccc/swob.ts`, `citypage.ts`, `eccc-weather-station.ts`
- Modify: `src/services/weather/service.ts`:
  - `parseWindGustKph` also matches `/(\d+)\s*km\/h\s+gusting\s+to\s+(\d+)/i` and returns the gust in km/h.
  - `normalizeWeather` takes the resort zone in its opts (`timezone`, default `America/Los_Angeles` so WA output is byte-identical). Its Pacific date formatters (today `formatPTDateStr`/`formatPTDateIso`; locate by symbol) and every `detailsByDateAndElevation[...]` lookup and tomorrow period match use that zone. `AdvisorContextBuilder` passes `resortConfig.timezone`.
- Test: `tests/fetchers/eccc-weather-station.test.ts` (register); add the gust case to `tests/weather.test.ts`

**Interfaces:**
- Consumes: Task 3; `getEcccModelValuesAt` (Task 9).
- Produces:
  - `export type SwobObservation = { mscId: string; stationName: string; lat: number; lon: number; elevationM: number | null; observedAtIso: string; airTempC: number | null; relHumidity: number | null; windSpeedKph: number | null; windDirDeg: number | null };`
  - `export function parseSwobLatest(json: unknown): SwobObservation | null` and `export async function fetchSwobLatest(mscId: string): Promise<SwobObservation | null>`. These read SWOB field names as the fixture shows them; the Nesters snow depth is not read (no consumer).
  - `export type StationForecastPeriod = NonNullable<WeatherStationData["forecast"]>["periods"][number];`
  - `export function parseCitypagePeriods(json: unknown, timezone: string): StationForecastPeriod[]`
  - `export function parseCitypageWarningLinks(json: unknown): Array<{ url: string; alertIdPrefix: string | null }>` (the prefix is the URL `#` anchor)
  - `export function getCitypageHourlyCondition(json: unknown, at: Date, fetchedAt: Date): string | null`. It returns null when `at − fetchedAt` is more than 2 h, or when no hourly entry is within 90 min of `at`.
  - `export async function fetchCitypage(id: string): Promise<{ json: unknown; fetchedAt: Date } | null>` (30 min cache, shared with Task 11 and Task 12)
  - `export function degreesToCompass16(deg: number): string`
  - `export function createEcccWeatherStationFetcher(resortKey: ResortKey): { fetchWeatherStation(): Promise<WeatherStationData>; clearCache(): void }`
- Period dates (the issue date and all dates are in the resort zone):
  - Names "Today", "This morning" and "This afternoon" → day period of the issue date. "Tonight" and "This evening" → night period of the issue date. "<Weekday>" / "<Weekday> night" → the first date ≥ the issue date with that weekday.
  - Day periods run 06:00-18:00 local and night periods 18:00-06:00 next day, with instants built by `localWallTimeToDate({year, month, day, hour: 6 | 18, minute: 0}, timezone)`.
  - `isDaytime = !/night|tonight|evening/i.test(name)`.
  - Unknown names are mapped from the period's own `startTime`/`endTime` when present; otherwise skipped with a warning.
  - Parked (accepted for v1): the client helpers `helpers/ui-weather/snowfall-helper.ts` and `weather-effects-helper.ts` compare period dates with a Pacific "today", which is wrong only 00:00-01:00 local for Whistler.
- Period fields:
  - `temperature`/`tempC` °C with `temperatureUnit` "C", and `tempF`.
  - `shortForecast` = the abbreviated summary; `detailedForecast` = `textSummary`, verbatim.
  - `windSpeed` = `"<round(max kph / 1.609344)> mph"` from the structured winds; `windDirection` is its compass text.
- Current observation:
  - Nesters values: `stationId` "1100875", `elevation {feet, meters}` from 661.8 m, `humidity`, `timestamp`.
  - `isStale` = age > `OBSERVATION_STALE_THRESHOLD_MS`.
  - Callaghan wind becomes `windSpeed` `"<mph> mph"` and `windDirection` compass, only when Callaghan is ≤ 2 h old and both values are non-null.
- `freezingLevel` = `getEcccModelValuesAt(now)?.freezingLevelM` as `Elevation`.
- `lastChecked` = the citypage `fetchedAt` (else now).
- Everything failed → `{ lastChecked, error: "Environment Canada weather data unavailable" }`. Nesters only failed → no `current`, with forecast.

- [ ] **Step 1: Write the failing tests** (fixtures; the clock is the fixture observation time + 10 min):
  - Positive:
    - `tempC` 2.5, `tempF` 36.5 (±0.1), `stationId` "1100875", `humidity` 98, `isStale` false.
    - Callaghan 0.6 km/h → `windSpeed === "0 mph"`; 346° → `"NNW"`.
    - 12 periods. The first day period of tomorrow (local) has `isDaytime` true and `startTime` on that date at 06:00 local.
    - `normalizeWeather(..., {scenario: "tomorrow"})` gives a `tomorrowDaytimeForecast` with `temperature` equal to the period's °C.
  - Day keys (zone `America/Vancouver`): with ECCC `detailsByDateAndElevation` keyed 2026-12-12 and `now` 2026-12-11T07:30Z (00:30 Dec 11 local; 23:30 Dec 10 Pacific), `normalizeWeather(..., {scenario: "tomorrow", timezone: "America/Vancouver"})` selects the 2026-12-12 details and the citypage period dated 2026-12-12. The same call for a WA input with `timezone` omitted at the same instant selects 2026-12-11 (unchanged behaviour; existing WA tests unchanged).
  - Citypage names: the daytime fixture's "This afternoon" gets the issue date with `isDaytime` true and `startTime` 06:00 local; "This evening" gets the issue date, `isDaytime` false and `startTime` 18:00 local; the night fixture still gives 12 periods.
  - Negative:
    - SWOB 500 → `current` undefined, `forecast` present, no `error`.
    - All three fail → `error` set.
    - Callaghan with no `avg_wnd_spd_10m_pst10mts` → `windSpeed` undefined; Nesters gauge wind is never used.
  - Edge:
    - The clock at fixture time + 3 h → `isStale` true and the Callaghan wind dropped.
    - An unknown period name ("Overnight") with no `startTime` is skipped; with a `startTime` it is mapped from it.
    - `getCitypageHourlyCondition(json, at, fetchedAt)` with `fetchedAt` 3 h before `at` → null; 1 h before → the condition string.
    - An empty store → `freezingLevel` undefined.
    - A seeded store → `freezingLevel.meters` equals the assembled value.
    - `parseWindGustKph("Wind southeast 30 km/h gusting to 50.") === 50`, while the existing mph cases are unchanged.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run it plus `tests/weather.test.ts`. Expected: PASS.
- [ ] **Step 5:** Report the changed files. Do not commit.

### Task 11: Resort forecast tile (base observed, mid/peak model, labelled)

**Files:**
- Create: `src/fetchers/forecast/eccc/eccc-resort-forecast.ts`
- Modify: `src/fetchers/forecast/opensnow/snow-forecast.ts` (`SnowForecastLocation.valueKind?: "observed" | "model"`, type only)
- Modify: `src/helpers/ui-tiles/forecast-detail.ts` (`renderForecastTile`), `src/helpers/ui-tiles/at-glance-weather.ts`
- Modify: `src/styles/components/_resort-forecast.scss`, `_at-glance.scss` (one muted caption rule each)
- Test: `tests/fetchers/eccc-resort-forecast.test.ts` (register)

**Interfaces:**
- Consumes: Tasks 9, 10.
- Produces: `export function createEcccResortForecastFetcher(resortKey: ResortKey): { fetchForecast(): Promise<SnowForecast | null> }`.
- Locations:
  - base: `currentTempF` from Nesters; wind from Callaghan; condition from `getCitypageHourlyCondition(now)`; `valueKind: "observed"`.
  - mid and peak: `currentTempF`, `windSpeedMph` (750 hPa) and `weatherShortDescription` from `getEcccModelValuesAt(now)`; `windDirection` null; `valueKind: "model"`.
  - All three: `highTempF`/`lowTempF` from `getEcccElevationForecast7Day(...).days[0]` (base/mid/upper).
  - `snowDepth` null (the existing Vail merge fills it).
  - Elevations from runtime config.
  - `source: "Environment Canada (ECCC)"`.
- Returns null when the base, mid and peak values are all null.
- UI:
  - When `loc.valueKind === "model"`, `renderForecastTile` adds `<div class="resort-forecast-value-kind">Model estimate</div>` after the temperature.
  - The at-glance weather tile adds `<span class="at-glance-weather-value-kind">Model estimate</span>` under the temperature when the mid location is `model`.

- [ ] **Step 1: Write the failing tests:**
  - Positive:
    - The seeded store and fixtures → base `currentTempF` ≈ 36.5 with `valueKind` "observed".
    - Mid `currentTempF` = model °C → °F; `valueKind` "model".
    - The rendered Elevation Weather modal HTML (the data render of `renderForecastTile`; "Weather Now" is only the unavailable-state modal) contains "Model estimate" exactly twice (mid and peak).
    - The at-glance tile contains it once.
  - Negative:
    - An empty store and failed SWOB → null, and the rendered tile and modal use the existing "Unavailable" states with no "Model estimate" and no ECCC source line (data branch only).
    - ECCC fully down (every `gc.ca` URL 503) → the same unavailable render; the shared unavailable-modal renderer is unchanged.
    - An empty store with SWOB ok → base only, with mid and peak rendered "Unavailable" (the existing path).
  - Edge:
    - A WA `SnowForecast` (no `valueKind`) renders with no "Model estimate". Assert the HTML equals the output of the pre-change function: copy the current `renderForecastTile` output for a fixed WA input into the test as the expected string.
    - Mid wind null → no wind line.
    - SWOB down but the store warm: mid and peak render model values with "Model estimate" and the base renders "Unavailable". Re-read the P0 `hasCurrentWeather` rule at execution; the tile shows when any elevation has data.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run it plus `tests/no-data-states.test.ts` and `tests/ui-bundle-integrity.test.ts`. Expected: PASS.
- [ ] **Step 5:** Report the changed files. Do not commit.

### Task 12: ECCC alerts (verbatim text)

**Files:**
- Create: `src/fetchers/forecast/alerts-shared.ts`. Move `sortAlerts` (made generic over the shared alert shape, `sortAlerts<T extends ...>`) and the same-day check (`isSameLocalDay(a: Date, b: Date, timezone: string): boolean`) out of `src/fetchers/forecast/nws/nws-alerts.ts`; the NWS path passes `"America/Los_Angeles"` so its behaviour is unchanged. The moved check no longer hard-codes a zone.
- Modify: `src/fetchers/forecast/nws/nws-alerts.ts` (imports the shared helpers)
- Create: `src/fetchers/forecast/eccc/eccc-alerts.ts`
- Modify: `src/core/types.ts` (`WeatherAlertsResult.source: "NWS" | "ECCC"`)
- Modify: `src/helpers/ui-tiles/alerts.ts`, `src/styles/components/_weather-alerts.scss`
- Test: `tests/fetchers/eccc-alerts.test.ts` (register)

**Interfaces:**
- Consumes: Task 3; `fetchCitypage` and `parseCitypageWarningLinks` (Task 10).
- Produces:
  - `export function normalizeEcccAlerts(json: unknown, opts: { zoneNames: readonly string[]; warningLinks: Array<{ url: string; alertIdPrefix: string | null }>; fallbackUrl: string; now: Date }): WeatherAlert[]`
  - `export function createEcccAlertsFetcher(resortKey: ResortKey): { fetchAlerts(): Promise<WeatherAlertsResult | null>; clearCache(): void }`
- Normalization:
  - Keep features whose zone is in `zoneNames`. Drop `status_en` "ended"/"cancelled" (case-insensitive) and features whose `expiration_datetime` < now.
  - Group by the id prefix (the text before `_`) and merge zones into `areaDesc` (joined `"; "`, sorted).
  - `event` = `alert_name_en` in title case.
  - `headline` = `"<Colour> <Type> - <Short name>"` in title case.
  - `description` = `alert_text_en` byte-for-byte; no `instruction`.
  - `severity`: yellow → Moderate, orange → Severe, red → Extreme. With no colour: warning → Moderate, other types → Minor.
  - `certainty` = `confidence_en`.
  - `sent`/`effective`/`expires`/`ends` = publication/validity/expiration/event_end.
  - `webUrl` = the citypage link whose anchor equals the prefix, else `fallbackUrl`.
- Result: `source: "ECCC"`, `sourceUrl` = the bbox URL, `point` = the village, `isFresh` = age < 10 min. Stale fallback is allowed only when the cache was fetched on the same local day in the resort zone (`isSameLocalDay(fetchedAt, now, resortTimezone)`), as NWS does for its own zone.
- UI: when `alertsResult.source === "ECCC"`, `renderWeatherAlertsTile` does not run `deduplicateAlerts` or the section parser. Each alert gets its own card with `<div class="weather-alert-verbatim">${escapeHtml(description)}</div>` and `white-space: pre-line`. The NWS path is unchanged.

- [ ] **Step 1: Write the failing tests:**
  - Positive:
    - The fixture with 3 features (one "Howe Sound") → 1 alert.
    - `areaDesc === "Sea to Sky - Squamish to Whistler; Whistler"`.
    - `description` deep-equals the fixture `alert_text_en`.
    - `severity` "Moderate"; `webUrl` is the citypage URL with the matching anchor; `source` "ECCC".
    - The rendered tile contains every line of the description (escaped) and `weather-alert-verbatim`.
  - Empty alert list: `{"type":"FeatureCollection","features":[],"numberMatched":0}` → a non-null result with `alerts: []`, `isFresh` true, and the tile renders `""`.
  - Negative:
    - A feature with `status_en: "ended"` or an expiry 1 min ago → dropped.
    - HTTP 500 with a same-day cache → `isStaleSameDayFallback` true. With no cache → null.
    - No citypage link → `fallbackUrl`.
  - Edge:
    - A description containing `"...WARNING..."` and `"* WHAT..."` renders unchanged for ECCC.
    - Two different prefixes in the same zone → 2 cards, not merged.
    - No colour, type "statement" → Minor.
    - `isSameLocalDay(2026-12-11T06:30Z, 2026-12-11T07:30Z, "America/Vancouver")` is false (Dec 10 23:30 vs Dec 11 00:30 local) and with `"America/Los_Angeles"` is true (Dec 10 22:30 vs 23:30). An ECCC fetch failing at 07:30Z with a cache from 06:30Z returns null (no stale fallback); the NWS path with the same instants still uses its fallback.
    - `sortAlerts` orders ECCC alerts by severity as it does NWS alerts.
    - `tests/fetchers/nws-alerts.test.ts` and `tests/services/alerts/service.test.ts` are unchanged and green.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run it plus the NWS alert tests. Expected: PASS.
- [ ] **Step 5:** Report the changed files. Do not commit.

### Task 13: `weather-ca` recent snow (ASWS 3A20P station value, RDPA context)

**Files:**
- Create: `src/fetchers/snowfall/bc-asws/asws-snow-depth.ts`, `src/fetchers/snowfall/eccc-rdpa/rdpa-24h.ts`, `src/fetchers/snowfall/weather-ca/weather-ca-snowfall.ts`
- Create: `src/helpers/ui-weather/weather-attribution.ts` (a new browser module; add it to the map in `scripts/build-ui-helper-browser.js` before its consumers). In this task it holds only `renderSnowPillowSourceLineHtml`; Task 14 adds the other functions. This removes the order inversion between the modal (this task) and its attribution helper.
- Modify:
  - `src/core/types.ts` (`NohrscSnowfall72h` optional `station?` and `precipContext24h?`)
  - `src/core/resorts/snowfall/types.ts` (`RegionalSnowfallAnalysisSettings` adds `stationName?: string; stationElevationM?: number | null; precipPoint?: SnowfallSamplePoint`)
  - `src/fetchers/snowfall/recent-snowfall.ts` (the `weather-ca` entry in `ANALYSIS_PROVIDERS`; it is today `async () => null` and takes no config, so it needs a `config.providerKey` guard like the NOHRSC entry and must be a no-op for any resort whose provider is not `weather-ca`)
  - `src/resorts/whistler-blackcomb/snowfall/snowfall-provider.ts` (`stationId: "3A20P"`, `stationName: "Callaghan Creek"`, `precipPoint: {lat: 50.115, lon: -122.949}`, `stationElevationM` from the ledger or null)
  - `src/helpers/ui-tiles/recent-snow-modal.ts` (re-read first: 2ed895e added 12 h, 7-day and season rows and the report time; locate by symbol)
- Test: `tests/fetchers/weather-ca-snowfall.test.ts` (register)

**Interfaces:**
- Consumes: Task 3 (every request passes the resort `dayZone`).
- Produces:
  - `export type DepthReading = { timeIso: string; depthCm: number | null };`
  - `export function parseAswsSnowDepthCsv(csv: string, stationId: string): DepthReading[]`. The column is the header cell starting with `stationId`. Blank, non-numeric and negative cells (e.g. `-1`) → null; `0` is a valid reading.
  - `export function latestValidReading(series: DepthReading[]): DepthReading | null`
  - `export function netDepthChangeCm(series: DepthReading[], hours: number, noiseFloorCm?: number): number | null`. It is the latest valid reading minus the valid reading nearest (≤ ±2 h) to latest − hours. Below the noise floor (default 2) → 0; negative → 0; no baseline → null.
  - `export async function fetchAswsStation(settings: RegionalSnowfallAnalysisSettings): Promise<{ id: string; name: string; elevationM: number | null; asOfIso: string; depthChange24hCm: number | null; depthChange72hCm: number | null; sourceUrl: string } | null>`. Values stay in the source centimetres (2ed895e: no cm to inch to cm round trip). It uses a 60 min cache and `If-Modified-Since` from `Last-Modified`; a 304 reuses the cache. A latest reading older than 12 h → null.
  - `export function parseRdpaFeatureInfo(json: unknown): { waterMm: number; validIso: string } | null` and `export async function fetchRdpa24h(point: SnowfallSamplePoint): Promise<{ waterMm: number; validIso: string } | null>` (6 h cache; counted under the `geo.weather.gc.ca` host counter)
  - `export async function fetchWeatherCaSnowfall72h(settings: RegionalSnowfallAnalysisSettings): Promise<NohrscSnowfall72h | null>`. `base`/`mid`/`upperSnowfallIn` are always null. `station` and `precipContext24h` are set when available; `analysisEndTimeUtc` = the station `asOfIso` (else the RDPA valid time); `fileUrl` = the SD.csv URL. Both sources unavailable → null.
  - `export function renderSnowPillowSourceLineHtml(): string` (in `weather-attribution.ts`; the exact OGL-BC copy from Global Constraints).
- Modal: in the "no intervals" branch, render in this order:
  1. all resort-report rows and cards (as today, including the 12 h, 7-day, season rows and report time that 2ed895e added)
  2. the station card (exact copy), formatted from cm by the same helper the report rows use (locate by symbol); the time via `formatResortLocalTime`
  3. the RDPA line (exact copy; `UnitConverter.formatLiquidPrecip`)
  4. the OGL-BC attribution line (`renderSnowPillowSourceLineHtml()`)

  The station card, the RDPA line and the attribution render only when their data is present. The tile is unchanged: elevations are null, so it shows the resort report.

- [ ] **Step 1: Write the failing tests** (`SD-3A20P.csv` fixture; edge rows made by editing the string in the test):
  - Positive:
    - The latest valid reading is 27 cm at 2026-12-09T22:00Z, while the 23:00 and 00:00 cells are blank.
    - 24 h +10 cm → `depthChange24hCm === 10`; 72 h +8 cm → `depthChange72hCm === 8`.
    - RDPA fixture → 13.94 mm with its valid time.
    - `fetchWeatherCaSnowfall72h` → `midSnowfallIn === null` and `station.id === "3A20P"`.
    - The modal HTML in metric mode contains "Callaghan Creek (3A20P)", "off-mountain", "10 cm" and "water, not snow"; in imperial mode the station value text contains "3.9". It contains "Resort report", and every resort-report row precedes the station card.
  - ASWS blank latest cell: the last 5 cells blank → latest = the 6th from the end. All cells blank → station null.
  - -1 / 0 sentinel: the latest cell `-1` → skipped (the previous value is used). The latest cell `0` after 27 → used, giving change 0 (clamped), not null. A baseline `-1` → the nearest valid baseline within ±2 h.
  - Negative:
    - No `3A20P` column → null.
    - ASWS 500 and RDPA 500 → `fetchWeatherCaSnowfall72h` null; the tile still shows the resort report; the modal has no station card, no RDPA line and no OGL-BC line.
    - Back-off from Task 3 respected; the host cap (`"budget"`) makes RDPA return null without a fetch.
  - Edge:
    - +1 cm → 0 (noise floor).
    - The latest valid reading 13 h old → station null.
    - A 304 reuses the cached series with no re-parse.
    - `normalizeSnowfall` with this result (all elevations null) is treated as no station data: with a resort report present the advisor signal source is `RESORT_REPORT` (the 2ed895e order; re-read `normalizeSnowfall` at execution).
    - A WA modal with a NOHRSC result renders no "Callaghan" and no OGL-BC line; the `weather-ca` entry returns null for a non-`weather-ca` resort config without any fetch.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run it plus `tests/fetchers/recent-snowfall-router.test.ts`, `tests/services/snowfall/service.test.ts` and `tests/ui-bundle-integrity.test.ts`. Expected: PASS.
- [ ] **Step 5:** Report the changed files. Do not commit.

### Task 14: Attribution (modals and footer), AI provider scrub, heat-colour pin

**Files:**
- Modify: `src/helpers/ui-weather/weather-attribution.ts` (created in Task 13; already in the bundle map)
- Modify:
  - `src/core/resorts/ui/resort-ui-config.ts` (`weatherProviderKey?: WeatherProviderKey`; set only when not `"nws"`; Plan D also edits UI config: re-read, keep the field optional)
  - `src/resorts/whistler-blackcomb/config/resort-config.ts` (pass `weatherProviderKey: whistlerBlackcombWeatherContext.providerKey` into the UI base; one line, rebased over Plan D's country fields)
  - `src/helpers/ui-tiles/elevation-forecast.ts` (`renderElevationForecastForModal`, `renderStationForecastForModal`). This file holds the locked heat-colour consumer: add the source line only, and touch nothing in the colour, blend or contrast code.
  - `src/helpers/ui-tiles/forecast-detail.ts` (`renderForecastTile`)
  - `src/helpers/ui-tiles/recent-snow-modal.ts` (already renders the OGL-BC line from Task 13; no change expected)
  - `src/helpers/ui-helper.ts` (`applyResortFooterText`)
  - `src/services/ai-summary/sanitizer/rules/provider-scrub.ts`
- Test: `tests/ui-weather-attribution.test.ts` (register), `tests/ui-heat-colour-pin.test.ts` (register)

**Interfaces:**
- Produces (in `weather-attribution.ts`, next to Task 13's `renderSnowPillowSourceLineHtml`):
  - `export function renderWeatherSourceLineHtml(providerKey: WeatherProviderKey | undefined): string`. It returns `""` for NWS/undefined, else `<div class="weather-source-line">` with the exact forecast copy.
  - `export function buildFooterAttributionNodes(providerKey: WeatherProviderKey | undefined, doc: Document): Node[]`. It builds DOM nodes with `textContent` and links; empty for NWS.
- Callers read `getDefaultResortUiConfig().weatherProviderKey`. The source line renders only on the data branch of each modal; the unavailable renders (P0) are unchanged.
- `PROVIDER_NAME_PATTERN` adds `\beccc\b|\benvironment (?:and climate change )?canada\b|\bgeomet\b|\bhrdps\b|\brdps\b|\bgdps\b|\bswob\b|\basws\b|\brdpa\b`. Plan C has landed: re-read the pattern and add the ECCC tokens to the same alternation (one regex). The pattern carries the `g` flag, so tests use `String.prototype.match` or reset `lastIndex = 0` before each `.test()`.

- [ ] **Step 1: Write the pin test first, before any edit to a source file** (`tests/ui-heat-colour-pin.test.ts`). Record from the unchanged tree and paste as literals:
  - `tempColorCelsius(t)` for t in -30, -10, 0, 2, 10, 20, 30, 40 (the eight exact returned strings).
  - The exact HTML string `renderElevationForecastForModal` returns for one fixed WA input whose adjacent days differ strongly in temperature (so the 50% neighbour blend and the text-contrast colours appear in the output).
  - Assertions: each equals its literal. The test must pass before and after this task. It is not edited later.
- [ ] **Step 2: Write the failing attribution tests:**
  - Positive:
    - `renderWeatherSourceLineHtml("eccc")` contains the exact copy and the licence URL.
    - With `window.RESORT_UI_CONFIG` stubbed to the WB UI config (node + vm-stub, no jsdom), the 7-day modal, the station forecast modal and the Elevation Weather modal (the data render of `renderForecastTile`) each contain the source line exactly once.
    - Footer nodes with a minimal fake `Document` produce both sentences and two links.
    - `PROVIDER_NAME_PATTERN` matches "Environment Canada", "ECCC" and "HRDPS" (via `match`, or `lastIndex` reset).
  - Negative:
    - With the Stevens UI config, all three modals contain no "Environment and Climate Change Canada"; footer nodes are `[]`; `buildResortUiConfig` for every WA key has no `weatherProviderKey` property (`!("weatherProviderKey" in ui)`).
    - With the WB config but ECCC fully down, the unavailable renders contain no source line and no "Model estimate" (P0 states unchanged).
  - Edge:
    - The recent snow modal for WB with neither station nor RDPA → no OGL-BC line.
    - The pattern does not match "rapids" or "Canada" alone.
    - The Plan C tokens still match (for example the DriveBC token Plan C added).
- [ ] **Step 3:** Run both. Expected: the pin test PASSES; the attribution test FAILS.
- [ ] **Step 4:** Implement.
- [ ] **Step 5:** Run both plus `tests/ui-bundle-integrity.test.ts` and the AI sanitizer tests (`grep -l PROVIDER_NAME_PATTERN tests`). Expected: PASS, the pin literals unchanged.
- [ ] **Step 6:** Report the changed files. Do not commit.

### Task 15: Whistler wiring, AI boundary, integration test and tomorrow advisor

**Files:**
- Modify:
  - `src/resorts/whistler-blackcomb/providers/index.ts` (re-read after Plan C; both plans edit it):
    - `weatherStation.fetchWeatherStation` → the Task 10 fetcher
    - `fetchElevationForecast7Day` → `async () => getEcccElevationForecast7Day("whistler-blackcomb")`
    - `forecast` → Task 11
    - `alerts` → Task 12
    - Drop the now-unused `unavailable-providers` imports. Keep the module; others may use it.
  - `src/resorts/whistler-blackcomb/cache/cache-clearing.ts` (re-read after Plan C). Add the station, alerts, citypage, ASWS and RDPA `clearCache` functions. Do **not** clear the forecast store: `/api/refresh` must not trigger a 400-request rebuild.
  - `src/resorts/whistler-blackcomb/AI_CONTEXT.md` and `ai-boundary-config.ts` (locate by the "No weather feed ... do not state weather" lines): rewrite the weather lines so weather may be stated when `providerKey === "eccc"` data is present, and the road lines stay as Plan C left them. Plan C expects this edit from this plan. The text names no agency (the scrub pattern in Task 14 removes provider names).
  - `tests/whistler-blackcomb.test.ts` (re-read after Plan C):
    - Add hosts `api.weather.gc.ca`, `geo.weather.gc.ca`, `www.env.gov.bc.ca` to the allowlist (Plan C added its own hosts to the same constant).
    - Serve the `tests/fixtures/eccc/` files by URL prefix.
    - Replace the assertions that the station is an error and that forecast/alerts/elevation are `null`. First `grep` the tests (`p0-road-weather-modals`, `p3b-whistler-accuracy`, `no-data-states`) for WB "Unavailable" assertions that this wiring changes; update only those, and say which in the report.
    - Set `ECCC_SNAPSHOT_DIR` to a temp dir.

**Interfaces:**
- Consumes: Tasks 9–13; `refreshAdvisorCache`, `getCachedAdvisor` (`src/advisor/ResortConditionsAdvisor.ts`; locate by symbol).

- [ ] **Step 1: Write the failing tests** in `tests/whistler-blackcomb.test.ts`:
  - Positive:
    - The station has no `error` and `current.stationId === "1100875"`.
    - Alerts `source === "ECCC"`.
    - The forecast is non-null with base `valueKind` "observed".
    - With the store seeded (Task 9 helper), the elevation forecast has `source === "ECCC_GEOMET"`; with an empty store it is null.
    - `getStatus` for WB includes `weatherStation.forecast.periods.length === 12`.
    - Tomorrow advisor: with DriveBC endpoints answering 404 (road unavailable), `refreshAdvisorCache(KEY)` then `getCachedAdvisor("tomorrow", KEY)` has `decision !== "UNKNOWN"`. After Plan C a road 404 may map to UNKNOWN; if so, assert on the weather inputs instead (the advisor input has a non-null tomorrow forecast and a freezing level) and say so.
    - AI boundary: for WB with `providerKey === "eccc"`, the boundary config no longer forbids stating weather, and its text contains no agency name.
  - Advisor snowfall (2ed895e, not regressed):
    - With resort-report values and a seeded store, `recentSnowfallSignal.source === "RESORT_REPORT"` (report first; the model is not used).
    - With no report values and a seeded store, `recentSnowfallSignal.source === "ELEVATION_FORECAST"` and the value equals the model snow converted from mm to inches (for the spike data, 100.35 mm reads as 3.95 in, not 100). Check how `elevation-forecast-intervals.ts` sums the `snow` rows first: if the rows are mm and are labelled inches, fix the unit at the ECCC boundary; if the fix would change any WA output or an existing WA test, stop, leave WA untouched and report it to the controller (Plan A owns WA accuracy).
    - Fresh station data wins: the WA fixture test for a station value present stays green and unedited.
  - Neutral icons (2ed895e): with ECCC down (all 503) the wind and rain signal icons for WB equal the neutral no-data state the existing WA no-data test asserts (copy that assertion); with ECCC data present they are coloured.
  - Negative:
    - Every recorded URL is in the allowlist; no `api.weather.gov`, `wsdot.wa.gov`, `nohrsc` or `cache.snow.com`.
    - With all `gc.ca` and `env.gov.bc.ca` URLs answering 503, `getStatus` still returns 200-shaped data: station `error`, alerts null, and the forecast modal falls back to the "unavailable" render (no source line, no "Model estimate").
  - Edge:
    - A full status refresh plus advisor plus scheduler tick for **stevens-pass** records no `gc.ca` or `env.gov.bc.ca` URL.
    - The background-refresh test makes no GeoMet `GetCoverage` call (the request path reads the store only).
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement the wiring and the AI boundary edit.
- [ ] **Step 4:** Run `npm run build` (type-check, CSS, bundle, all tests) with `AI_SUMMARY_ENABLED=false COMMUTE_ENABLED=false`. Expected: green; the test-file count = baseline + 14 (Tasks 2–14 add 13 files, plus `tests/ui-heat-colour-pin.test.ts`).
- [ ] **Step 5:** Report the changed files. Do not commit.

### Task 16: Localhost gate (controller)

- [ ] **Step 1:** `npm run build`. Stop the old :3001 server, then start it with a stable snapshot dir (one per worktree) and no billed calls:

  ```bash
  AI_SUMMARY_ENABLED=false COMMUTE_ENABLED=false ALLOWED_RESORT_KEYS=stevens-pass,crystal-mountain,summit-snoqualmie,white-pass,mt-baker,whistler-blackcomb ECCC_SNAPSHOT_DIR=/tmp/resortstatus-eccc-gate PORT=3001 node dist/core/server.js 2>&1 | tee /tmp/gate-s4.log
  ```

- [ ] **Step 2: Job.** Wait for the first tick. In the log, check:
  - all three models were checked and built; the cold-build GeoMet host request count is ≤ 600 (expected 446-524) and the wall time is recorded
  - no 429/5xx, no `cell-mismatch`
  - restart the server: the next tick builds nothing (snapshot loaded)
  - over the day, record the run-detection request count and the observed publication delay of each model (S11), and the host count against the 1,800 cap; record how many restarts happened
  - measure whether the 5 s status race (`status-service` weather timeout) trips on the first request after a cold start (N6); if it does the weather tile shows "Unavailable", which is accepted, and the result is recorded
- [ ] **Step 3: curl** `/api/v2/status?resortKey=whistler-blackcomb`:
  - `elevationForecast7Day.source == "ECCC_GEOMET"` with 7 `days` (or a recorded reason)
  - `weatherStation.current.stationId == "1100875"` and 12 forecast periods
  - `weatherAlerts.source == "ECCC"`
  - `resortForecast.locations` mid `valueKind == "model"`
  - `recentSnowfall72h.station.id == "3A20P"` and `midSnowfallIn == null`

  Then `/api/v2/advice?day=tomorrow&resortKey=whistler-blackcomb` → **200** (was 404). Also curl `/api/v2/status` for stevens-pass and confirm no ECCC fields.
- [ ] **Step 4: Chrome check** (isolated profile), `/?resortKey=whistler-blackcomb`, desktop and 390 px, each in °C/metric **and** °F/imperial:
  - Every weather, forecast and snow tile, and every modal:
    - Weather tile: "Model estimate" caption.
    - Elevation Weather modal: base observed; mid and peak labelled; freezing level; source line.
    - Forecast tile → 7-day modal: switch Base / Mid / Peak; open every day; expand to 3 h columns; the column times and zone label are Whistler local time; no "NaN"/"null"; values change with units; heat colours unchanged (compare with a WA resort).
    - Station forecast fallback (temporarily `DISABLED_SOURCE_IDS=src.eccc-geomet` with an empty snapshot dir, restart): renders the citypage periods.
    - ECCC fully down (`DISABLED_SOURCE_IDS` listing all six ids, restart): the tiles and modals show the existing "Unavailable" states, with no "Model estimate", no source line and no OGL-BC line.
    - Alerts tile (when a live alert exists): verbatim text, official link.
    - Recent Snow tile: the resort report. Its modal: resort report rows, then the Callaghan card, the RDPA line and the OGL-BC line.
    - Advisor tomorrow tile visible; wind and rain icons neutral only when data is absent; no console 404.
    - Footer attribution.
  - No emoji in the new copy; no console errors.
  - Screenshots for the owner.
- [ ] **Step 5: Cross-check against official pages** (record values and times in the ledger):
  - The Nesters temperature against weather.gc.ca Whistler current conditions (same observation time, ±0.5 °C).
  - Tomorrow's citypage period text: identical to `weather.gc.ca/en/location/index.html?coords=50.115,-122.949`.
  - The alert text: identical to the weather.gc.ca warnings page.
  - The resort report 24 h/48 h: identical to the WB snow-and-weather page.
  - Our mid temperature and freezing level against the RWDI alpine forecast. The RWDI page URL is supplied by the owner; without it, record "not verified". Record the difference; flag > 5 °C or > 500 m for the owner.
- [ ] **Step 6: WA unchanged.** The five WA resorts render as before. The server log shows no `gc.ca`/`env.gov.bc.ca` requests for them. No deploy.

### Task 17: Docs (controller, resort-status)

- Modify `docs/onboarding/whistler-blackcomb.md` §6: slice 4 done, with its commit range, the gate results and the parked items (client Pacific "today" comparison; Heroku restart counter; 927 KB hourly ASWS file).
- Modify `docs/onboarding/whistler-slice4-eccc-spike.md` §7: mark the answered questions with the rulings (B1–B4; the owner's 1,800/day cap).
- Modify `docs/website/02-data-sources.md`: rows for GeoMet, SWOB, citypage, ECCC alerts, BC ASWS and RDPA, with the legal tier (Official-public), the TTL/cadence and the kill-switch IDs above.
- Report the changed files. Do not commit.

## Open facts and BLOCKED paths

Task 1 Step 4 checks each row and records the result in the ledger. If a fact cannot be verified, the BLOCKED path applies and the plan still ships.

| Open fact | Verify at | BLOCKED path |
|---|---|---|
| ECCC/MSC GeoMet request-rate guidance (none found by the spike; the 1,800 cap is owner-set and self-imposed) | `https://eccc-msc.github.io/open-data/` usage pages and its contact path | Ship with the 1,800 cap, concurrency 4 (set `ECCC_GEOMET_CONCURRENCY=2` if any 429 appears), the kill switch tested; the owner may email MSC after the shadow week as a courtesy |
| GDPS and RDPS `Precip-Accum3h` exist and mean "accumulation ending at valid time" at +72 to +168 h | `https://geo.weather.gc.ca/geomet?service=WMS&version=1.3.0&request=GetCapabilities&layer=GDPS_15km_Precip-Accum3h` and the RDPS layer: time dimension and step | Task 1 far-horizon captures; if absent, days 5-7 render empty (existing failure mode) and the plan ships days 1-4 |
| `wind750` units (m/s assumed) | Layer GetCapabilities / `GetFeatureInfo` title (`title_en`) | If not m/s, omit alpine chill (chill = temperature) |
| Cloud scale (0-1 or 0-100) | `GetFeatureInfo` title and range | If unresolved, derive weather words from precipitation only (cloud rows blank) |
| RDPS/GDPS base-cell orography; whether base and mid share a native cell | Task 1 orography coverage | If one cell: base = that cell's 2 m with the lapse adjustment; skip the village point in the profile (Task 5 equal-heights test) |
| Model publication delay (run + 3 h assumed) | Capabilities `reference_time` history over two days | Keep the 30 min re-check and the 6 h catch-all; accept up to about 36 detection requests/day; measure at Task 16 |
| Citypage period names ("This afternoon", "This evening", "Tonight", weekdays) | `https://eccc-msc.github.io/open-data/` citypage format page and the daytime fixture | Map unknown names from `startTime`/`endTime`; otherwise skip with a warning (tested) |
| Alert `status_en` values beyond "continued" | The spike's alert samples; ECCC alerts format page | Filter by `expiration_datetime` and `event_end_datetime`; drop any status containing "end" or "cancel" |
| Severity mapping yellow/orange/red to Moderate/Severe/Extreme | Spike §2.3 (marked inferred) | Label as mapped; no safety claim |
| RDPA `RDPA.24F_PR` valid-time semantics (window end or start) | Layer GetCapabilities abstract/title | Use the `valid <time>` RDPA copy with no window wording |
| ASWS 3A20P page and elevation | `https://www.env.gov.bc.ca/wsd/data_searches/snow/asws/` and the station list | Elevation stays `null` (handled) |
| RWDI alpine forecast page for the Task 16 cross-check | Owner supplies the URL | Record "not verified" |
| Heroku restart frequency and web dyno count | Heroku dashboard (owner) | Assume daily restart and one dyno; see Open point 2 |

## Open points for the owner (defaults chosen; none blocks execution)

1. **Answered:** alpine wind is undamped (`alpineWindChillFactor` 1.0) and labelled "Model estimate" (Plan B ruling 1). Listed for the record only.
2. **Restart cost and the cap (B2, owner: 1,800/day).** Steady plus one cold start is about 1,550-1,700 and fits. The counter is per process: on Heroku a restart wipes the snapshot disk, so the counter and the stored forecast restart, and a second restart on the same local day adds another cold start (about 500). Options if restarts are frequent: persistent storage, or a lean build (skip RDPS 06/18Z checks; GDPS days 5-7 without `wind750`/`gz800`, about 990/day). Multiple web dynos multiply the budget. The owner may also email MSC (optional).
3. **Answered (2ed895e):** the advisor's recent-snow signal is the resort report first, with the model hindcast only when the report is missing (`ELEVATION_FORECAST`, labelled model). Task 15 pins this. No station intervals exist for WB, so fresh station data never applies.
4. **Nesters snow depth** (`snw_dpth`, the -1/0 values) has no consumer: the depth comes from the Vail report. The sentinel rule is applied and tested on the ASWS depth series, which does have a consumer.
5. **Freezing level for the advisor:** it is computed for all 7 days but given to the advisor as the current-hour value (NWS parity). Tomorrow's daytime freezing level would need a change to the shared weather service. Informational.
6. **Egress:** the ASWS `SD.csv` is about 927 KB and changes hourly (about 20 MB/day). Acceptable for v1; a column endpoint or `Range` request is a later optimisation.

## Self-review

- **Spec coverage:**
  - Rulings Plan B:
    - budget and job: Tasks 3 and 8 (cap 1,800, host counter, per-model share, retry growth, partial results)
    - elevations and method: Tasks 2, 5 and 7
    - freezing level for all days: Tasks 5, 7 and 9
    - rain row parity: Tasks 6 and 9
    - 3 h steps: Global Constraints
    - current tile and model label: Task 11
    - recent snow: Task 13
    - alerts: Task 12
    - attribution: Task 14
    - advisor 404: Tasks 10, 15 and 16
  - Slice rulings: B1 zone-aware builder, buckets, columns: Tasks 6, 7, 9 (WA byte-identical in Task 6). B2 owner cap 1,800 in code: Tasks 3, 8, 16 and Global Constraints; the earlier cap figure is gone from the plan. B3 `normalizeWeather` zone keys: Task 10. B4 should-fix and notes applied; D9 colours: Global Constraints and the Task 14 pin test; open facts: the section above.
  - Pre-flight: S1 Tasks 7-8; S2 Task 8; S3 Task 12; S4 Task 13; S5 Task 13; S6 Task 15; S7 Tasks 5, 7, 10 and Global Constraints; S8 Tasks 1, 4, 5; S9 Tasks 1, 10; S10 Task 15; S11 Task 16; S12 Task 3; S13 Task 14; S14 Tasks 11, 14, 15 and 16; S15 order and re-read notes; N1-N14 as noted per task.
  - Rulings Global:
    - UA, back-off and single-flight: Tasks 3 and 8
    - tests and registration: every task
    - WA unchanged: Tasks 6, 11, 12, 14 and 15
    - copy: Global Constraints
    - no commits, no billed calls: Global Constraints and every task's last step
  - Spike §5 failure modes: Tasks 7, 8, 9 and 15.
  - Onboarding §5 (provider scrub, data-source docs): Tasks 14 and 17.
  - The required edge tests, by owning task:

    | Edge test | Task |
    |---|---|
    | Model run missing | 7, 8 |
    | Partial layers (and retry that keeps finished times) | 7, 8 |
    | -1/0 snow-depth sentinel | 13 |
    | Empty alert list | 12 |
    | Blank latest ASWS cell | 13 |
    | HRDPS → RDPS → GDPS seams | 7, 9 |
    | Column straddling local midnight, UTC-7 | 6, 9 |
    | Cap reached, per-model share, local-day reset | 3, 8 |

- **Spike items deliberately not taken:**
  - `midSnowfallIn` from the pillow: overruled by the ruling.
  - A service "mode" in `services/elevation-forecast/service.ts`: WB wires the ECCC reader directly, so the NWS path stays untouched (only the shared bucket builder takes a zone).
  - Fixed cell indexes in config: replaced by a geotransform lookup plus the orography check (same safety, works for the RDPS/GDPS grid sizes).
  - The provider-neutral "NOAA elevation forecast data unavailable" text: `app.js` never reaches it without days, so it is left alone to keep WA byte-identical.
- **Type consistency:**
  - `EcccModelId` and `EcccWeatherSettings` (Task 2) are used in Tasks 4, 7, 8 and 9.
  - `ElevationIntervalSet` (Task 6) is used in Tasks 7 and 9; `dateLocal` and `timezone` are passed from Tasks 7 and 9 and by the NWS callers.
  - `CoverageGrid` and `GridFetcher` (Tasks 4 and 7) are used in Task 8; `SegmentBuildError.completed` (Task 7) feeds `partial` and `prior` (Task 8).
  - `getEcccModelValuesAt` (Task 9) is used in Tasks 10 and 11.
  - `fetchCitypage` (Task 10) is used in Tasks 11 and 12; `getCitypageHourlyCondition(json, at, fetchedAt)` is called with that cache entry's `fetchedAt`.
  - `SourceUnavailableError` (with reason `"budget"`) and `fetchCanadaWeather` (with `dayZone`) (Task 3) are used everywhere; every caller passes the resort zone.
  - `weather-attribution.ts` is created in Task 13 and extended in Task 14.
- **Proportion:** the code bodies are limited to the exact strings and algorithms that the spec or the tests do not fix. Everything else is signatures and assertions.
