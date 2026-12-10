# Whistler slice 4: Canada weather Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Whistler Blackcomb gets Canadian weather in the existing UI: current weather (ECCC SWOB Nesters + Callaghan), ECCC alerts, a 7-day Base/Mid/Peak forecast from HRDPS → RDPS → GDPS on GeoMet WCS, and `weather-ca` recent snow context (BC ASWS 3A20P, RDPA). The tomorrow advisor gets a real forecast, so its 404 goes away.

**Architecture:**
- A background job polls GeoMet for new model runs. It builds forecast segments only when a run is new: at most 4 requests in flight and a daily request budget. Builds go to an in-memory store, persisted as a snapshot file. Request paths only read the store.
- Pure modules turn the stored grids into the existing `ElevationIntervalSet` → `ElevationDetails` → `ElevationForecast7Day` contracts. The bucket and aggregation code moves out of `services/elevation-forecast/service.ts` into a shared builder, so no logic is duplicated.
- Station, citypage, alerts, ASWS and RDPA are small cached fetchers behind one honest-UA HTTP client with back-off and a per-source kill switch.
- `ResortWeatherContract.providerKey` (`"nws" | "eccc"`) replaces the temporary `resortUsesNwsWeather` predicate.
- The WB providers (`src/resorts/whistler-blackcomb/providers/index.ts`) wire the new fetchers directly. The NWS/Open-Meteo service path is not touched.

**Tech Stack:** Node 24, TypeScript (strict), Express, `geotiff` (already a dependency), vanilla JS front end (`public/app.js`), Sass, custom runner `scripts/run-tests.ts` (plain `ts-node` files with `node:assert/strict`).

**Spec:**
- Rulings, binding ("Global" and "Plan B"): `is-stevens-open/.superpowers/sdd/2026-12-10-localhost-flawless/rulings.md`
- Spike (endpoints, layers, budget, method, type mapping): `resort-status/docs/onboarding/whistler-slice4-eccc-spike.md`
- Onboarding: `resort-status/docs/onboarding/whistler-blackcomb.md` §2b, §4 rows 3–9, §5, §8 (decision 7: ECCC HRDPS via GeoMet, not Open-Meteo)

Paths below are in `is-stevens-open` unless marked. Line numbers are as of `fix/vail-page-feed` before Plans A and C. Re-locate by symbol name.

## Global Constraints

- **Repo and process:**
  - Repo `is-stevens-open`, branch `fix/vail-page-feed`. Plan A (WA accuracy) and Plan C (DriveBC) land first.
  - No deploys and no external account actions.
  - Agents don't commit. The controller commits with `git -C`.
  - TDD. Tests make no network calls: stub `globalThis.fetch` and use the saved fixtures under `tests/fixtures/eccc/`.
  - Every behaviour change gets positive, negative and edge tests.
  - Register every new test file in `scripts/run-tests.ts`. Register every new browser module in `scripts/build-ui-helper-browser.js`; `tests/ui-bundle-integrity.test.ts` checks this.
- **WA unchanged:**
  - The five WA resorts' output stays byte-identical. New optional fields are absent for WA, never set to a WA default.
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
  - Map a point to a cell from the TIFF geotransform. Check the mapping against the expected orography (±5 m). The expected values are HRDPS base 920 / mid 1414, RDPS mid 1431, GDPS mid 1426; Task 1 records the RDPS and GDPS base values.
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
  - GDPS: 00Z/12Z, valid (rdpsEnd, min(ref+168, end of day 7 PT)].
  - With no HRDPS segment, RDPS starts at the start of today PT. With no RDPS segment, GDPS starts at hrdpsEnd.
  - Assembly priority per valid time: HRDPS > RDPS > GDPS.
- **Request budget (ruling: ~1,000–1,250 GeoMet req/day accepted):**
  - Steady state ≈ 4×128 + 2×96 + 2×224 = 1,152, plus ≈36 detection checks.
  - Hard cap `ECCC_GEOMET_DAILY_REQUEST_BUDGET` (default 1250), counted per UTC day and persisted in the snapshot.
  - At most 4 parallel requests (`ECCC_GEOMET_CONCURRENCY`, default 4, clamped to ≤ 4).
  - Builds run only for a new run. Request handlers never call GeoMet.
- **Elevations and points:**
  - Elevations come from runtime config, 675 / 1850 / 2284 m (`altitudes.lowMeters/mediumMeters/highMeters`). Read them with `resolveRuntimeNumber`, not `ResortElevations.altitude*Ft`: those hold meters despite the name.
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
  - Weather codes use the existing vocabulary: precip < 0.2 mm/3h → cloud words (≥ 87.5 % "Cloudy", ≥ 62.5 % "Mostly Cloudy", ≥ 25 % "Partly Cloudy", ≥ 12.5 % "Mostly Sunny"/"Mostly Clear", else "Sunny"/"Clear" by daytime 07–19 local).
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
  - Alerts 10 min; same-day (Vancouver) stale fallback.
  - Citypage 30 min.
  - ASWS 60 min with `If-Modified-Since`. Omit the station when its latest valid reading is > 12 h old.
  - RDPA 6 h.
  - Forecast: `isFresh` = the HRDPS segment run is within 12 h of the latest known HRDPS run. `isStaleFallback` = the newest segment was built > 18 h ago.
- **Kill switch:** env `DISABLED_SOURCE_IDS` (CSV, via a `core/config.ts` getter). IDs as `resort-status/docs/website/02-data-sources.md` proposes: `src.eccc-geomet`, `src.eccc-swob`, `src.eccc-citypage`, `src.eccc-alerts`, `src.bc-asws`, `src.eccc-rdpa`. If Plan A or C already added a kill-switch getter, reuse it.
- **Copy (exact; sentence case, no emoji; ruling Global):**
  - Model label: `Model estimate`
  - Forecast and weather modal source line: `Data source: Environment and Climate Change Canada (<a>Data Server End-use Licence</a>). Mid and peak values are model estimates adjusted for elevation by resortstatus.com.`. The link is `https://eccc-msc.github.io/open-data/licence/readme_en/`.
  - Recent snow modal (only when the station or RDPA is shown): `Snow pillow data: BC River Forecast Centre. Contains information licensed under the <a>Open Government Licence – British Columbia</a>.`. The link is `https://www2.gov.bc.ca/gov/content/data/policy-standards/data-policies/open-data/open-government-licence-bc`.
  - Footer (when `weatherProviderKey === "eccc"`): both sentences, without the model note.
  - Station card: label `72 Hour`; sublabel `Depth change at <a>Callaghan Creek (3A20P)</a>, off-mountain, ending <time>`. The link is `https://www.env.gov.bc.ca/wsd/data_searches/snow/asws/`.
  - RDPA line: `Precipitation, 24 h to <time>: <amount> (water, not snow)`.
  - Alert text is rendered verbatim (licence). No AI prose names an agency.
- **Files touched outside weather/forecast/snowfall** (keep these edits minimal; expect merges with Plans A and C):
  - `src/core/config.ts` (getters), `src/core/types.ts` (widenings)
  - `src/core/resorts/ui/resort-ui-config.ts` (`weatherProviderKey?`)
  - `src/helpers/ui-helper.ts` (footer)
  - `src/scheduling/background-scheduler.ts`
  - `src/services/ai-summary/sanitizer/rules/provider-scrub.ts`
  - `src/resorts/whistler-blackcomb/**`
  - `scripts/run-tests.ts`, `scripts/build-ui-helper-browser.js`
  - `src/styles/components/_resort-forecast.scss`, `_at-glance.scss`, `_weather-alerts.scss`

## Review Focus

1. **Unit slips.** GeoMet wind is m/s, SWOB wind is km/h, precipitation is SWE mm (not depth), and geopotential is gpm. A slip shows chill or snow off by 3.6× or 10×. Expected: the spike's sample reproduces: mid ≈ −4.0 °C, snow ≈ 100 mm/3h, chill ≈ −7.3 °C, freezing level ≈ 1,351 m. Pinned in Task 5 and Task 7.
2. **Accumulation windows shifted by 3 h, or the PT day boundary misplaced.** Precipitation at valid t belongs to (t−3h, t]. Expected: AM+PM+Night sums equal the day total, and a 3 h value never lands in the neighbouring column. Pinned in Task 6 and Task 7.
3. **Silent wrong grid cell** after a bbox or resampling change or a layer rename. Expected: the orography check fails, the model is skipped with an error log, and the remaining models cover. Pinned in Task 8.
4. **Request storm.** The dev server respawns on save (`ts-node-dev --respawn`), a tick overlaps a running build, or 5xx retries pile up. Expected: the snapshot reload builds nothing; single-flight; the budget guard holds; back-off holds. Pinned in Task 3 and Task 8.
5. **Stale data shown as current.** This covers an old segment after a GeoMet outage, a blank latest ASWS cell, a stale SWOB observation, or an expired alert. Expected: stale flags or the value omitted, never a fresh-looking number. Pinned in Tasks 9, 10, 12 and 13.

---

### Task 1: Pre-flight and fixture capture

**Files:**
- Create: `tests/fixtures/eccc/geomet/caps-{hrdps,rdps,gdps}.xml`, `{hrdps,rdps,gdps}-{precip3h,t2m,t800,t750,gz800,wind10m,wind750,cloud,orography}.tif`, `wcs-exception.xml`, `featureinfo-{model}-{cloud,wind750}.json`
- Create: `tests/fixtures/eccc/swob/{nesters,callaghan}.json`, `alerts/whistler-bbox.json`, `citypage/bc-86.json`, `asws/SD-3A20P.csv`, `rdpa/rdpa-24f-village.json`
- Create: `tests/fixtures/eccc/README.md` (one line per file: URL, capture time UTC, licence)

**Interfaces:**
- Produces: the fixtures; a ledger note (in the PR body or `.superpowers/sdd/…/ledger`) recording, per model:
  - the valid time and run used
  - the TIFF width × height
  - `getGDALNoData()`
  - cloud units → `cloudScaleToPercent` (1 or 100)
  - wind750 units
  - base and mid orography at the points (RDPS and GDPS base values are new)
  - whether Plans A/C added a kill-switch getter, a back-off helper or a shared UA constant (grep `DISABLED_SOURCE|backoff|RESORTSTATUS_USER_AGENT` under `src/`)

- [ ] **Step 1:** Confirm the baseline. `git -C is-stevens-open log --oneline -15` shows the Plan A and Plan C commits. `npm run build` is green; record the test-file count.
- [ ] **Step 2:** Capture the fixtures sequentially (`sleep 1` between calls), with `-A 'resortstatus/1.0 (+https://resortstatus.com)'`:
  - 3 capability calls (the t2m layer per model)
  - 27 GetCoverage calls (8 layers + orography per model, at one valid time V of the latest run R taken from the capabilities)
  - 1 invalid `coverageId` for `wcs-exception.xml`
  - 6 GetFeatureInfo calls (cloud and wind750 per model, for units)
  - 2 SWOB, 1 alerts, 1 citypage, 1 RDPA
  - 1 ASWS. Trim the CSV to the header, `DATE(UTC)`, the `3A20P` column and one neighbour column, last 100 rows.

  About 45 requests in total. If `numberMatched` is 0 for alerts, write `alerts/synthetic-whistler-bbox.json` with the spike §2.3 field names and 3 features sharing one id prefix (one "Howe Sound"), and say so in the README.
- [ ] **Step 3:** In a scratch script, decode each TIFF with `GeoTIFF.fromArrayBuffer` and record the ledger values above. If BC RFC publishes 3A20P's elevation on an official page, record it with the URL; else record "unverified" (it stays `null`).
- [ ] **Step 4:** Hand back. The controller commits `test(eccc): GeoMet, SWOB, citypage, alerts, ASWS and RDPA fixtures`.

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
- `weather-context.ts` files are in the browser bundle: keep them free of runtime imports (types only).

- [ ] **Step 1: Write the failing tests:**
  - Each WA key → `"nws"`; `whistler-blackcomb` → `"eccc"`.
  - `getEcccWeatherSettings("stevens-pass")` throws; for WB, `swobTempStationId === "1100875"`, `swobWindStationId === "1101300"`, `citypageId === "bc-86"`, `alertZoneNames` has exactly the two zones, and `expectedOrographyM.HRDPS` is `{base: 920, mid: 1414}`.
  - `refreshPointsCache()` under a recording fetch stub requests no URL for WB and requests NWS for the WA keys. This is the existing behaviour, kept.
  - `grep -r resortUsesNwsWeather src` is empty: assert by reading the files listed above.
- [ ] **Step 2:** Run `npx ts-node tests/weather-provider-config.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement. `nwsCoveredResortKeys` filters with `getResortWeatherProviderKey(k) === "nws"`.
- [ ] **Step 4:** Run it, then `tests/whistler-blackcomb.test.ts`, `tests/ui-bundle-integrity.test.ts` and `npm run type-check`. Expected: PASS.
- [ ] **Step 5:** Hand back. The controller commits `refactor(weather): providerKey on the weather contract replaces resortUsesNwsWeather`.

### Task 3: Canada weather HTTP client (UA, back-off, kill switch, request counter)

**Files:**
- Create: `src/fetchers/canada-weather-http.ts`
- Modify: `src/core/config.ts`. Add getters: `TIMEOUT_ECCC_MS` (10000), `ECCC_GEOMET_BASE_URL`, `ECCC_API_BASE_URL`, `ECCC_GEOMET_DAILY_REQUEST_BUDGET` (1250), `ECCC_GEOMET_CONCURRENCY` (4, clamped to 1..4), `ECCC_SNAPSHOT_DIR` (default `path.join(os.tmpdir(), "resortstatus-eccc")`), `DISABLED_SOURCE_IDS` (string[], or reuse Plan A/C's getter).
- Test: `tests/fetchers/canada-weather-http.test.ts` (register)

**Interfaces:**
- Produces:
  - `export type CanadaWeatherSourceId = "src.eccc-geomet" | "src.eccc-swob" | "src.eccc-citypage" | "src.eccc-alerts" | "src.bc-asws" | "src.eccc-rdpa";`
  - `export class SourceUnavailableError extends Error { readonly sourceId: CanadaWeatherSourceId; readonly reason: "disabled" | "backoff" }`
  - `export async function fetchCanadaWeather(url: string, opts: { sourceId: CanadaWeatherSourceId; accept: string; ifModifiedSince?: string; now?: () => Date }): Promise<Response>`: uses `coalescedGet` with UA + `Accept` (+ `If-Modified-Since`) and a `TIMEOUT_ECCC_MS` abort. It returns 2xx and 304 responses; any other status throws.
  - `export function getRequestCountToday(sourceId: CanadaWeatherSourceId, now?: Date): number` and `export function seedRequestCount(sourceId: CanadaWeatherSourceId, utcDate: string, count: number): void`
  - `export function resetCanadaWeatherHttpStateForTest(): void`
- Back-off per source:
  - Triggers: 429, 5xx, network error or timeout. Wait `min(60, 2^(n-1))` minutes after the n-th consecutive failure, or `Retry-After` if that is longer.
  - 403 → 60 min.
  - Success resets the count. 4xx other than 403/429 throws without back-off.
- Every attempt that reaches `fetch` counts.

- [ ] **Step 1: Write the failing tests:**
  - Positive: the UA header equals the constant; `Accept` is passed; 200 is returned; the count increments for `src.eccc-geomet` only.
  - Negative:
    - 429 with `Retry-After: 600` → throws. The next call within 10 min throws `SourceUnavailableError("backoff")` without calling fetch. After 10 min (injected `now`) it fetches.
    - 503 twice → back-off of 1 then 2 min.
    - 403 → 60 min.
    - 404 → throws, no back-off.
    - With `DISABLED_SOURCE_IDS=src.eccc-swob`, a swob call throws `"disabled"` with zero fetches.
  - Edge:
    - 304 is returned (null body), not thrown.
    - The count resets at the UTC date change.
    - `seedRequestCount` for an older date is ignored.
    - A timeout (fetch never resolves; `TIMEOUT_ECCC_MS=20`) counts as a failure.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run it, then `tests/coalesced-fetch.test.ts`. Expected: PASS.
- [ ] **Step 5:** Hand back. The controller commits `feat(eccc): Canada weather HTTP client with back-off and kill switch`.

### Task 4: GeoMet layers, run detection and coverage decoding

**Files:**
- Create: `src/fetchers/forecast/eccc/geomet-layers.ts`, `geomet-capabilities.ts`, `geomet-coverage.ts`
- Test: `tests/fetchers/eccc-geomet.test.ts` (register)

**Interfaces:**
- Consumes: `fetchCanadaWeather` (Task 3), `EcccModelId`, `EcccWeatherSettings["coverageBbox"]` (Task 2).
- Produces:
  - `export type EcccLayerKey = "precip3h" | "t2m" | "t800" | "t750" | "gz800" | "wind10m" | "wind750" | "cloud";`
  - `export const ECCC_LAYER_KEYS: readonly EcccLayerKey[]`
  - `export const ECCC_MODELS: Record<EcccModelId, { layers: Record<EcccLayerKey, string>; orographyLayer: string; detectionLayer: string; runCadenceHours: 6 | 12; consumedRunHoursUtc: readonly number[]; horizonHours: number; cloudScaleToPercent: number }>`. HRDPS consumes `[0,6,12,18]` with horizon 48; RDPS `[0,12]` with 84; GDPS `[0,12]` with 168. The detection cadence is 6 h for HRDPS and RDPS, 12 h for GDPS.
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
    - `toCellValue(NaN, null) === null`; `toCellValue(nodata, nodata) === null` with the ledger's nodata; `toCellValue(0, nodata) === 0`.
    - A point outside the bbox → null.
    - The orography URL has no `TIME=`.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement. Fill `cloudScaleToPercent` from the ledger.
- [ ] **Step 4:** Run it. Expected: PASS.
- [ ] **Step 5:** Hand back. The controller commits `feat(eccc): GeoMet layer config, run detection and WCS grid decoding`.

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
  - `export function shortForecastFor(p: { precip3hMm: number | null; snowFraction: number | null; cloudPercent: number | null; isDaytime: boolean }): string | null`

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
    - `shortForecastFor`: 0.1 mm with 90 % cloud → "Cloudy"; 5 mm with fraction 1 → "Moderate Snow"; 12 mm with fraction 0 → "Heavy Rain"; 2 mm with fraction 0.5 → "Rain And Snow"; 0 mm, 5 %, night → "Clear".
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement the freezing-level scan:
  - Go from the top down and take the first segment where the lower point is > 0 and the upper point is ≤ 0.
  - With no such segment: if the top point is > 0, extrapolate above it at 6.5 °C/km; otherwise extrapolate below the bottom point.
  - Clamp the result to [0, 6000].
- [ ] **Step 4:** Run it plus `tests/services/snowfall/service.test.ts` and the snotel tests. Expected: PASS.
- [ ] **Step 5:** Hand back. The controller commits `feat(eccc): elevation method for model temperature, snow, chill and freezing level`.

### Task 6: Shared interval-to-details builder

**Files:**
- Create: `src/services/elevation-forecast/interval-details.ts`
- Modify: `src/services/elevation-forecast/service.ts`. Move `SUMMARY_BUCKETS`, `EXPANDED_BUCKETS`, `buildBucketRangePt`, `sumWeightedOverlap`, `maxOverlapValue`, `minOverlapValue`, `resolveWeatherCodeFallback` and the row helpers (`sumRowValues`, `maxRowValue`, `minRowValue`) into the new file and import them back. Behaviour is unchanged.
- Modify: `src/services/elevation-forecast/types.ts`. Export `ElevationIntervalSet` (today's private `OmElevationIntervals` shape) and use it in `service.ts`.
- Test: `tests/services/elevation-forecast/interval-details.test.ts` (register)

**Interfaces:**
- Produces:
  - `export type DetailsBucket = { key: ForecastDetailsColumnKey; label: string; startHour: number; endHour: number };`. Labels: "AM", "PM", "Night", "7 AM", "10 AM", "1 PM", "4 PM", "7 PM", "10 PM" (the same labels as `noaa-elevation-forecast.ts:336-349`).
  - `export type ElevationIntervalSet = { snowIntervals: IntervalValue[]; precipIntervals: IntervalValue[]; temperatureIntervals: IntervalValue[]; chillIntervals: IntervalValue[]; weatherCodeFallbacks: WeatherCodeFallback[] };`
  - `export function buildElevationDetailsFromIntervals(p: { elevationKey: ElevationKey; datePt: string; intervals: ElevationIntervalSet; meta: ElevationDetails["meta"] }): ElevationDetails`. Rows are in the order snow, liquid, max, min, chill.
  - `export function summarizeDayFromDetails(details: ElevationDetails): ElevationDay | null`. Sum snow and liquid over the non-null summary values (mm → in); extremes in °C → °F. Return null when the `max` row has no value.

- [ ] **Step 1: Write the failing tests:**
  - Positive:
    - Use 1 mm precipitation intervals [t−3h, t) at every 3 h-aligned UTC t across 2026-12-10 PT (PT edges 01, 04, 07 … 22).
      - AM [07,13) = 2 mm and PM [13,19) = 2 mm.
      - Night is clipped to [19,24): 1 + 2/3 = 1.667 mm.
      - The `t2200` column is [22,24) = 0.667 mm.
    - The day total = 5.667 mm in inches. Buckets cover 07–24 local, which matches the existing `recomputeDailyTotals` semantics.
    - The weather code for "am" comes from the entry nearest 10:00 local.
  - Negative:
    - No intervals → all rows null and `summarizeDayFromDetails` null.
    - A weather-code fallback 3 h away → `weatherCode` null.
  - Edge:
    - Intervals only for PM → AM null, PM value, the day summary over PM only.
    - Max and min across a bucket edge use overlap semantics.
    - `tests/services/elevation-forecast/service.test.ts` is unchanged and green.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement the move and the two functions.
- [ ] **Step 4:** Run the new test and `tests/services/elevation-forecast/service.test.ts`. Expected: PASS.
- [ ] **Step 5:** Hand back. The controller commits `refactor(forecast): shared interval-to-details builder`.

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
  - `export async function buildSegment(plan: SegmentPlan, points: { base: {lat:number;lon:number}; mid: {lat:number;lon:number} }, fetchGrid: GridFetcher, concurrency: number, now: Date): Promise<SegmentBuild>`. It makes `validIsos.length × 8` requests and rejects if any fails.
  - `export type AssembledForecast = { intervalsByElevation: Record<ElevationKey, ElevationIntervalSet>; freezingLevels: Array<{ validIso: string; meters: number | null }>; modelByValidIso: Record<string, EcccModelId>; samplesAt(iso: string): { model: EcccModelId; byElevation: Record<ElevationKey, { tempC: number | null; windKph: number | null; shortForecast: string | null }> } | null };`
  - `export function assembleForecast(p: { segments: Partial<Record<EcccModelId, SegmentBuild>>; orography: Partial<Record<EcccModelId, { base: number; mid: number }>>; elevationsM: { base: number; mid: number; upper: number }; startIso: string; endIso: string; alpineWindChillFactor: number; timezone: string }): AssembledForecast`
- Assembly rules:
  - Per valid time, take the first model in HRDPS > RDPS > GDPS that has that time.
  - Precipitation and snow intervals are [t−3h, t). Temperature and chill intervals are [t−1.5h, t+1.5h).
  - The weather-code time is t−1.5h; daytime is 07–19 local.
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
  - Partial layers: a `fetchGrid` that rejects for t750 at one valid time → `buildSegment` rejects, and no `SegmentBuild` is returned. Instrument in-flight calls: the max is never > 4, and no new call starts after the rejection.
  - Edge:
    - A nodata (null) wind750 → the chill interval for mid/upper is omitted while temperature is present.
    - `cloudPercent` null and precipitation 0 → no weather code.
    - Precipitation null → no snow or precipitation interval (not 0).
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run it. Expected: PASS.
- [ ] **Step 5:** Hand back. The controller commits `feat(eccc): segment planning, build and HRDPS/RDPS/GDPS assembly`.

### Task 8: Forecast store, snapshot, background job and scheduler

**Files:**
- Create: `src/fetchers/forecast/eccc/eccc-forecast-store.ts`, `eccc-forecast-job.ts`
- Modify: `src/scheduling/background-scheduler.ts` (start/stop the job; first tick inside `runInitialRefresh`, non-blocking)
- Test: `tests/fetchers/eccc-forecast-job.test.ts` (register; set `ECCC_SNAPSHOT_DIR` to an `fs.mkdtempSync` dir)

**Interfaces:**
- Consumes: Tasks 3, 4, 7; `getEcccWeatherSettings`, `getResortWeatherProviderKey`; `getResortRuntimeConfigByKey` + `resolveRuntimeNumber` for points and elevations.
- Produces:
  - `export type EcccForecastSnapshot = { version: 1; resortKey: ResortKey; segments: Partial<Record<EcccModelId, SegmentBuild>>; orography: Partial<Record<EcccModelId, { base: number; mid: number }>>; runChecks: Partial<Record<EcccModelId, { checkedAtIso: string; latestRunIso: string | null }>>; nextAttemptAtIso: Partial<Record<EcccModelId, string>>; geometRequests: { utcDate: string; count: number } };`
  - `export function getEcccSnapshot(resortKey: ResortKey): EcccForecastSnapshot | null`
  - `export function commitEcccSegment(resortKey: ResortKey, segment: SegmentBuild, now: Date, timezone: string): void`. When it replaces a segment, samples from the old one with valid < the new ref and ≥ start of today (local) are kept.
  - `export async function loadEcccSnapshot(resortKey: ResortKey): Promise<void>` and `export async function saveEcccSnapshot(resortKey: ResortKey): Promise<void>`. Writes are atomic (`.tmp` + rename). A corrupt or wrong-version file is ignored with a warning. Loading seeds the request counter.
  - `export function clearEcccForecastStoreForTest(): void`
  - `export type EcccJobDeps = { fetchModelRunInfo: typeof fetchModelRunInfo; fetchGrid: GridFetcher; fetchOrography: (model: EcccModelId) => Promise<CoverageGrid>; now: () => Date };`
  - `export type EcccJobTickResult = { checked: EcccModelId[]; built: EcccModelId[]; skipped: Array<{ model: EcccModelId; reason: "not-due" | "no-new-run" | "run-missing" | "budget" | "failed" | "cell-mismatch" | "disabled" | "backoff" | "busy" }> };`
  - `export async function runEcccForecastJobTick(resortKey: ResortKey, deps?: Partial<EcccJobDeps>): Promise<EcccJobTickResult>`
  - `export function getEcccForecastResortKeys(keys: readonly ResortKey[]): ResortKey[]`
  - `export const ECCC_JOB_TICK_MS = 10 * 60 * 1000;`
- Job rules:
  - Single-flight per resort: an overlapping tick returns `busy`.
  - A check is due when there is no prior check, or when ≥ 30 min have passed since the last check and now ≥ latest run + cadence + 3 h, or when ≥ 6 h have passed since the last check.
  - Order: HRDPS, then RDPS, then GDPS (each plan uses the previous model's end).
  - Run choice: the newest retained run whose UTC hour is in `consumedRunHoursUtc` and is newer than the stored segment. No such run → `no-new-run`. Capabilities null → `run-missing`.
  - Orography: once per model per process and whenever it is missing from the snapshot. A point off by more than 5 m from `expectedOrographyM` → `cell-mismatch` plus `console.error`; the model is not built.
  - Budget: if `getRequestCountToday("src.eccc-geomet") + validIsos.length × 8 > ECCC_GEOMET_DAILY_REQUEST_BUDGET` → `budget` and one warning per model per day.
  - Failure: keep the previous segment, set `nextAttemptAt = now + 30 min`, and return `failed`.
  - Cold start with no HRDPS segment: backfill [start of today local, latest ref) from the newest retained run ≤ start of today, as an extra HRDPS plan merged into the same commit.
  - Save the snapshot after each commit and after each check.
- Scheduler: a `setInterval(ECCC_JOB_TICK_MS)` over `getEcccForecastResortKeys(getActiveResortKeys())`, which skips seasonal closures. It runs all day (model runs arrive at any hour). Stop clears it. Log one line per tick with the checked, built and skipped models and the GeoMet request count.

- [ ] **Step 1: Write the failing tests** (all deps injected; fake clock):
  - Positive:
    - A cold tick with HRDPS 18Z, RDPS 12Z and GDPS 12Z builds all three. The grid call counts are HRDPS 16×8 + backfill, RDPS 12×8 and GDPS ≤ 28×8, plus 3 orography calls.
    - The snapshot file exists, and a restarted store (clear + `loadEcccSnapshot`) makes 0 grid calls on the next tick.
    - `getEcccForecastResortKeys(ALL_RESORT_KEYS)` → `["whistler-blackcomb"]`.
  - Model run missing:
    - The capabilities stub returns null → `run-missing`; the segments are unchanged.
    - The latest HRDPS run equals the stored one → `no-new-run` and zero grid calls.
    - The RDPS latest is 06Z with 00Z already built → `no-new-run`.
  - Partial layers: one grid call rejects → `failed`; the previous HRDPS segment is still in the store; a tick 10 min later is `not-due`/backoff; one 31 min later retries.
  - Budget: seed the count at 1,200 → HRDPS (128) is skipped with `budget`, and a warning is logged once.
  - Edge:
    - Two concurrent ticks → the second returns `busy` and grid calls are not doubled.
    - Orography off by 30 m for RDPS → `cell-mismatch`; HRDPS and GDPS still build.
    - `DISABLED_SOURCE_IDS=src.eccc-geomet` → `disabled`, zero calls.
    - A corrupt snapshot file → ignored, cold build.
    - After a new HRDPS commit at 18Z, today's samples before 18Z are kept from the old segment.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement the store, the job and the scheduler wiring.
- [ ] **Step 4:** Run it, plus `tests/whistler-blackcomb.test.ts` (its background-refresh test must still pass). Expected: PASS.
- [ ] **Step 5:** Hand back. The controller commits `feat(eccc): background forecast job with run detection, budget guard and snapshot`.

### Task 9: ECCC 7-day elevation forecast (read path)

**Files:**
- Create: `src/fetchers/forecast/eccc/eccc-forecast-read.ts`, `src/services/elevation-forecast/eccc-forecast.ts`
- Modify: `src/core/types.ts`:
  - `ElevationForecast7Day.source: "NOAA_NWS_GRIDPOINTS" | "ECCC_GEOMET"`
  - `ElevationDetails.meta.sourceName` adds `"ECCC"`
  - `ElevationDetails.meta.models?: EcccModelId[]`
- Test: `tests/services/elevation-forecast/eccc-forecast.test.ts` (register)

**Interfaces:**
- Consumes: Tasks 6, 7, 8.
- Produces:
  - `export function readAssembledEcccForecast(resortKey: ResortKey, now: Date): AssembledForecast | null`. It is memoized on the snapshot identity and today's date.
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
    - No GDPS segment, with the clock at 2026-12-10T01:30Z, HRDPS ref 2026-12-09T18Z and RDPS ref 12Z (last valid 2026-12-13T00Z = Dec 12 16:00 PT) → `days` are Dec 9–12 (length 4). Dec 13–15 have no `days` entry, and their details are absent or all-null.
  - Stale: the newest build 19 h old → `isStaleFallback === true`. The HRDPS ref two runs behind the latest known run → `isFresh === false`.
  - Edge: `getEcccModelValuesAt` 2 h from any valid time → null; the mid temperature at a valid time equals `pressureLevelTempC`.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run it plus `npm run type-check`. Expected: PASS.
- [ ] **Step 5:** Hand back. The controller commits `feat(eccc): 7-day elevation forecast from the model store`.

### Task 10: Weather station (Nesters + Callaghan + citypage periods + freezing level)

**Files:**
- Create: `src/fetchers/forecast/eccc/swob.ts`, `citypage.ts`, `eccc-weather-station.ts`
- Modify: `src/services/weather/service.ts` (`parseWindGustKph` also matches `/(\d+)\s*km\/h\s+gusting\s+to\s+(\d+)/i` and returns the gust in km/h)
- Test: `tests/fetchers/eccc-weather-station.test.ts` (register); add the gust case to `tests/weather.test.ts`

**Interfaces:**
- Consumes: Task 3; `getEcccModelValuesAt` (Task 9).
- Produces:
  - `export type SwobObservation = { mscId: string; stationName: string; lat: number; lon: number; elevationM: number | null; observedAtIso: string; airTempC: number | null; relHumidity: number | null; windSpeedKph: number | null; windDirDeg: number | null };`
  - `export function parseSwobLatest(json: unknown): SwobObservation | null` and `export async function fetchSwobLatest(mscId: string): Promise<SwobObservation | null>`. These read SWOB field names as the fixture shows them; the Nesters snow depth is not read (no consumer).
  - `export type StationForecastPeriod = NonNullable<WeatherStationData["forecast"]>["periods"][number];`
  - `export function parseCitypagePeriods(json: unknown, timezone: string): StationForecastPeriod[]`
  - `export function parseCitypageWarningLinks(json: unknown): Array<{ url: string; alertIdPrefix: string | null }>` (the prefix is the URL `#` anchor)
  - `export function getCitypageHourlyCondition(json: unknown, at: Date): string | null`
  - `export async function fetchCitypage(id: string): Promise<{ json: unknown; fetchedAt: Date } | null>` (30 min cache, shared with Task 11 and Task 12)
  - `export function degreesToCompass16(deg: number): string`
  - `export function createEcccWeatherStationFetcher(resortKey: ResortKey): { fetchWeatherStation(): Promise<WeatherStationData>; clearCache(): void }`
- Period dates:
  - Name "Today"/"Tonight" → the issue date. "<Weekday>"/"<Weekday> night" → the first date ≥ the issue date with that weekday.
  - Day periods run 06–18 local; night periods 18–06.
  - `isDaytime = !/night/i.test(name)`.
  - Unknown names are skipped with a warning.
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
  - Negative:
    - SWOB 500 → `current` undefined, `forecast` present, no `error`.
    - All three fail → `error` set.
    - Callaghan with no `avg_wnd_spd_10m_pst10mts` → `windSpeed` undefined; Nesters gauge wind is never used.
  - Edge:
    - The clock at fixture time + 3 h → `isStale` true and the Callaghan wind dropped.
    - An unknown period name ("Overnight") is skipped.
    - An empty store → `freezingLevel` undefined.
    - A seeded store → `freezingLevel.meters` equals the assembled value.
    - `parseWindGustKph("Wind southeast 30 km/h gusting to 50.") === 50`, while the existing mph cases are unchanged.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run it plus `tests/weather.test.ts`. Expected: PASS.
- [ ] **Step 5:** Hand back. The controller commits `feat(eccc): weather station from SWOB Nesters/Callaghan and citypage periods`.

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
    - The rendered Weather Now HTML contains "Model estimate" exactly twice (mid and peak).
    - The at-glance tile contains it once.
  - Negative:
    - An empty store and failed SWOB → null.
    - An empty store with SWOB ok → base only, with mid and peak rendered "Unavailable" (the existing path).
  - Edge:
    - A WA `SnowForecast` (no `valueKind`) renders with no "Model estimate". Assert the HTML equals the output of the pre-change function: copy the current `renderForecastTile` output for a fixed WA input into the test as the expected string.
    - Mid wind null → no wind line.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run it plus `tests/no-data-states.test.ts` and `tests/ui-bundle-integrity.test.ts`. Expected: PASS.
- [ ] **Step 5:** Hand back. The controller commits `feat(eccc): base/mid/peak current weather with model labels`.

### Task 12: ECCC alerts (verbatim text)

**Files:**
- Create: `src/fetchers/forecast/alerts-shared.ts`. Move `sortAlerts` and the same-local-day check out of `src/fetchers/forecast/nws/nws-alerts.ts` unchanged; NWS imports them.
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
- Result: `source: "ECCC"`, `sourceUrl` = the bbox URL, `point` = the village, `isFresh` = age < 10 min. Same-day (`America/Vancouver`) stale fallback as NWS.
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
    - `tests/fetchers/nws-alerts.test.ts` and `tests/services/alerts/service.test.ts` are unchanged and green.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run it plus the NWS alert tests. Expected: PASS.
- [ ] **Step 5:** Hand back. The controller commits `feat(eccc): weather alerts by bbox with verbatim text`.

### Task 13: `weather-ca` recent snow (ASWS 3A20P station value, RDPA context)

**Files:**
- Create: `src/fetchers/snowfall/bc-asws/asws-snow-depth.ts`, `src/fetchers/snowfall/eccc-rdpa/rdpa-24h.ts`, `src/fetchers/snowfall/weather-ca/weather-ca-snowfall.ts`
- Modify:
  - `src/core/types.ts` (`NohrscSnowfall72h` optional `station?` and `precipContext24h?`)
  - `src/core/resorts/snowfall/types.ts` (`RegionalSnowfallAnalysisSettings` adds `stationName?: string; stationElevationM?: number | null; precipPoint?: SnowfallSamplePoint`)
  - `src/fetchers/snowfall/recent-snowfall.ts` (the `weather-ca` entry)
  - `src/resorts/whistler-blackcomb/snowfall/snowfall-provider.ts` (`stationId: "3A20P"`, `stationName: "Callaghan Creek"`, `precipPoint: {lat: 50.115, lon: -122.949}`, `stationElevationM` from the ledger or null)
  - `src/helpers/ui-tiles/recent-snow-modal.ts`
- Test: `tests/fetchers/weather-ca-snowfall.test.ts` (register)

**Interfaces:**
- Consumes: Task 3.
- Produces:
  - `export type DepthReading = { timeIso: string; depthCm: number | null };`
  - `export function parseAswsSnowDepthCsv(csv: string, stationId: string): DepthReading[]`. The column is the header cell starting with `stationId`. Blank, non-numeric and negative cells (e.g. `-1`) → null; `0` is a valid reading.
  - `export function latestValidReading(series: DepthReading[]): DepthReading | null`
  - `export function netDepthChangeCm(series: DepthReading[], hours: number, noiseFloorCm?: number): number | null`. It is the latest valid reading minus the valid reading nearest (≤ ±2 h) to latest − hours. Below the noise floor (default 2) → 0; negative → 0; no baseline → null.
  - `export async function fetchAswsStation(settings: RegionalSnowfallAnalysisSettings): Promise<{ id: string; name: string; elevationM: number | null; asOfIso: string; depthChange24hIn: number | null; depthChange72hIn: number | null; sourceUrl: string } | null>`. It uses a 60 min cache and `If-Modified-Since` from `Last-Modified`; a 304 reuses the cache. A latest reading older than 12 h → null.
  - `export function parseRdpaFeatureInfo(json: unknown): { waterMm: number; validIso: string } | null` and `export async function fetchRdpa24h(point: SnowfallSamplePoint): Promise<{ waterMm: number; validIso: string } | null>` (6 h cache)
  - `export async function fetchWeatherCaSnowfall72h(settings: RegionalSnowfallAnalysisSettings): Promise<NohrscSnowfall72h | null>`. `base`/`mid`/`upperSnowfallIn` are always null. `station` and `precipContext24h` are set when available; `analysisEndTimeUtc` = the station `asOfIso` (else the RDPA valid time); `fileUrl` = the SD.csv URL. Both sources unavailable → null.
- Modal: in the "no intervals" branch, render in this order:
  1. the resort-report cards (as today)
  2. the station card (exact copy)
  3. the RDPA line (exact copy; `UnitConverter.formatLiquidPrecip`)
  4. the OGL-BC attribution line (Task 14 helper)

  The tile is unchanged: elevations are null, so it shows the resort report.

- [ ] **Step 1: Write the failing tests** (`SD-3A20P.csv` fixture; edge rows made by editing the string in the test):
  - Positive:
    - The latest valid reading is 27 cm at 2026-12-09T22:00Z, while the 23:00 and 00:00 cells are blank.
    - 24 h +10 cm → `depthChange24hIn` 3.94 ± 0.01; 72 h +8 cm.
    - RDPA fixture → 13.94 mm with its valid time.
    - `fetchWeatherCaSnowfall72h` → `midSnowfallIn === null` and `station.id === "3A20P"`.
    - The modal HTML contains "Callaghan Creek (3A20P)", "off-mountain", "water, not snow" and "Resort report", with the resort report before the station card.
  - ASWS blank latest cell: the last 5 cells blank → latest = the 6th from the end. All cells blank → station null.
  - -1 / 0 sentinel: the latest cell `-1` → skipped (the previous value is used). The latest cell `0` after 27 → used, giving change 0 (clamped), not null. A baseline `-1` → the nearest valid baseline within ±2 h.
  - Negative:
    - No `3A20P` column → null.
    - ASWS 500 and RDPA 500 → `fetchWeatherCaSnowfall72h` null; the tile still shows the resort report.
    - Back-off from Task 3 respected.
  - Edge:
    - +1 cm → 0 (noise floor).
    - The latest valid reading 13 h old → station null.
    - A 304 reuses the cached series with no re-parse.
    - `normalizeSnowfall` with this result → `recentSnowfallUnknown === true` (unchanged advisor behaviour).
    - A WA modal with a NOHRSC result renders no "Callaghan" and no OGL-BC line.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run it plus `tests/fetchers/recent-snowfall-router.test.ts` and `tests/services/snowfall/service.test.ts`. Expected: PASS.
- [ ] **Step 5:** Hand back. The controller commits `feat(snowfall): weather-ca station depth change and RDPA context for Whistler`.

### Task 14: Attribution (modals and footer) and AI provider scrub

**Files:**
- Create: `src/helpers/ui-weather/weather-attribution.ts` (a new browser module: register it in `scripts/build-ui-helper-browser.js` before its consumers)
- Modify:
  - `src/core/resorts/ui/resort-ui-config.ts` (`weatherProviderKey?: WeatherProviderKey`; set only when not `"nws"`)
  - `src/resorts/whistler-blackcomb/config/resort-config.ts` (pass `weatherProviderKey: whistlerBlackcombWeatherContext.providerKey` into the UI base)
  - `src/helpers/ui-tiles/elevation-forecast.ts` (`renderElevationForecastForModal`, `renderStationForecastForModal`)
  - `src/helpers/ui-tiles/forecast-detail.ts` (`renderForecastTile`)
  - `src/helpers/ui-tiles/recent-snow-modal.ts`
  - `src/helpers/ui-helper.ts` (`applyResortFooterText`)
  - `src/services/ai-summary/sanitizer/rules/provider-scrub.ts`
- Test: `tests/ui-weather-attribution.test.ts` (register)

**Interfaces:**
- Produces:
  - `export function renderWeatherSourceLineHtml(providerKey: WeatherProviderKey | undefined): string`. It returns `""` for NWS/undefined, else `<div class="weather-source-line">` with the exact forecast copy.
  - `export function renderSnowPillowSourceLineHtml(): string`
  - `export function buildFooterAttributionNodes(providerKey: WeatherProviderKey | undefined, doc: Document): Node[]`. It builds DOM nodes with `textContent` and links; empty for NWS.
- Callers read `getDefaultResortUiConfig().weatherProviderKey`.
- `PROVIDER_NAME_PATTERN` adds `\beccc\b|\benvironment (?:and climate change )?canada\b|\bgeomet\b|\bhrdps\b|\brdps\b|\bgdps\b|\bswob\b|\basws\b|\brdpa\b`. Merge with Plan C's additions if any.

- [ ] **Step 1: Write the failing tests:**
  - Positive:
    - `renderWeatherSourceLineHtml("eccc")` contains the exact copy and the licence URL.
    - With `window.RESORT_UI_CONFIG` stubbed to the WB UI config, the 7-day modal, the station forecast modal and the Weather Now modal each contain it once.
    - The recent snow modal with a station contains the OGL-BC line.
    - Footer nodes with a minimal fake `Document` produce both sentences and two links.
    - `PROVIDER_NAME_PATTERN` matches "Environment Canada", "ECCC" and "HRDPS".
  - Negative: with the Stevens UI config, all three modals contain no "Environment and Climate Change Canada"; footer nodes are `[]`; `buildResortUiConfig` for every WA key has no `weatherProviderKey` property (`!("weatherProviderKey" in ui)`).
  - Edge:
    - The recent snow modal for WB with neither station nor RDPA → no OGL-BC line.
    - The pattern does not match "rapids" or "Canada" alone.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run it plus `tests/ui-bundle-integrity.test.ts` and the AI sanitizer tests (`grep -l PROVIDER_NAME_PATTERN tests`). Expected: PASS.
- [ ] **Step 5:** Hand back. The controller commits `feat(eccc): ECCC and OGL-BC attribution in modals and footer; scrub provider names`.

### Task 15: Whistler wiring, integration test and tomorrow advisor

**Files:**
- Modify:
  - `src/resorts/whistler-blackcomb/providers/index.ts`:
    - `weatherStation.fetchWeatherStation` → the Task 10 fetcher
    - `fetchElevationForecast7Day` → `async () => getEcccElevationForecast7Day("whistler-blackcomb")`
    - `forecast` → Task 11
    - `alerts` → Task 12
    - Drop the now-unused `unavailable-providers` imports. Keep the module; others may use it.
  - `src/resorts/whistler-blackcomb/cache/cache-clearing.ts`. Add the station, alerts, citypage, ASWS and RDPA `clearCache` functions. Do **not** clear the forecast store: `/api/refresh` must not trigger a 400-request rebuild.
  - `tests/whistler-blackcomb.test.ts`:
    - Add hosts `api.weather.gc.ca`, `geo.weather.gc.ca`, `www.env.gov.bc.ca`.
    - Serve the `tests/fixtures/eccc/` files by URL prefix.
    - Replace the assertions that the station is an error and that forecast/alerts/elevation are `null`.
    - Set `ECCC_SNAPSHOT_DIR` to a temp dir.

**Interfaces:**
- Consumes: Tasks 9–13; `refreshAdvisorCache`, `getCachedAdvisor` (`src/advisor/ResortConditionsAdvisor.ts:163, 947`).

- [ ] **Step 1: Write the failing tests** in `tests/whistler-blackcomb.test.ts`:
  - Positive:
    - The station has no `error` and `current.stationId === "1100875"`.
    - Alerts `source === "ECCC"`.
    - The forecast is non-null with base `valueKind` "observed".
    - With the store seeded (Task 9 helper), the elevation forecast has `source === "ECCC_GEOMET"`; with an empty store it is null.
    - `getStatus` for WB includes `weatherStation.forecast.periods.length === 12`.
    - Tomorrow advisor: with DriveBC endpoints answering 404 (road unavailable), `refreshAdvisorCache(KEY)` then `getCachedAdvisor("tomorrow", KEY)` has `decision !== "UNKNOWN"`.
  - Negative:
    - Every recorded URL is in the allowlist; no `api.weather.gov`, `wsdot.wa.gov`, `nohrsc` or `cache.snow.com`.
    - With all `gc.ca` and `env.gov.bc.ca` URLs answering 503, `getStatus` still returns 200-shaped data: station `error`, alerts null, and the forecast modal falls back to the "unavailable" render.
  - Edge:
    - A full status refresh plus advisor plus scheduler tick for **stevens-pass** records no `gc.ca` or `env.gov.bc.ca` URL.
    - The background-refresh test makes no GeoMet `GetCoverage` call (the request path reads the store only).
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement the wiring.
- [ ] **Step 4:** Run `npm run build` (type-check, CSS, bundle, all tests). Expected: green; the test-file count = baseline + 13.
- [ ] **Step 5:** Hand back. The controller commits `feat(whistler): wire ECCC station, alerts, forecast and 7-day elevation forecast`.

### Task 16: Localhost gate (controller)

- [ ] **Step 1:** `npm run build`. Stop the old :3001 server, then start it with a stable snapshot dir:

  ```bash
  ALLOWED_RESORT_KEYS=stevens-pass,crystal-mountain,summit-snoqualmie,white-pass,mt-baker,whistler-blackcomb AI_SUMMARY_ENABLED=false ECCC_SNAPSHOT_DIR=/tmp/resortstatus-eccc-gate PORT=3001 node dist/core/server.js 2>&1 | tee /tmp/gate-s4.log
  ```

- [ ] **Step 2: Job.** Wait for the first tick. In the log, check:
  - all three models were checked and built; the cold-build GeoMet request count is ≤ 520 and the wall time is recorded
  - no 429/5xx, no `cell-mismatch`
  - restart the server: the next tick builds nothing (snapshot loaded)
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
    - Weather Now modal: base observed; mid and peak labelled; freezing level; source line.
    - Forecast tile → 7-day modal: switch Base / Mid / Peak; open every day; expand to 3 h columns; no "NaN"/"null"; values change with units.
    - Station forecast fallback (temporarily `DISABLED_SOURCE_IDS=src.eccc-geomet` with an empty snapshot dir, restart): renders the citypage periods.
    - Alerts tile (when a live alert exists): verbatim text, official link.
    - Recent Snow tile: the resort report. Its modal: resort report, Callaghan card, RDPA line, OGL-BC line.
    - Advisor tomorrow tile visible; no console 404.
    - Footer attribution.
  - No emoji in the new copy; no console errors.
  - Screenshots for the owner.
- [ ] **Step 5: Cross-check against official pages** (record values and times in the ledger):
  - The Nesters temperature against weather.gc.ca Whistler current conditions (same observation time, ±0.5 °C).
  - Tomorrow's citypage period text: identical to `weather.gc.ca/en/location/index.html?coords=50.115,-122.949`.
  - The alert text: identical to the weather.gc.ca warnings page.
  - The resort report 24 h/48 h: identical to the WB snow-and-weather page.
  - Our mid temperature and freezing level against the RWDI alpine forecast on the WB page. Record the difference; flag > 5 °C or > 500 m for the owner.
- [ ] **Step 6: WA unchanged.** The five WA resorts render as before. The server log shows no `gc.ca`/`env.gov.bc.ca` requests for them. No deploy.

### Task 17: Docs (controller, resort-status)

- Modify `docs/onboarding/whistler-blackcomb.md` §6: slice 4 done, with its commit range, the gate results and the parked items.
- Modify `docs/onboarding/whistler-slice4-eccc-spike.md` §7: mark the answered questions with the rulings.
- Modify `docs/website/02-data-sources.md`: rows for GeoMet, SWOB, citypage, ECCC alerts, BC ASWS and RDPA, with the legal tier (Official-public), the TTL/cadence and the kill-switch IDs above.
- Commit in resort-status (main allowed).

## Open points for the owner (defaults chosen; none blocks execution)

1. **Alpine wind chill:** `ALPINE_WIND_CHILL_FACTOR` is 1.0 (undamped 750 hPa wind). The spike asked about a damping factor such as 0.7, and the rulings don't say.
2. **Restart cost:** every cold start costs about 500 GeoMet requests (a Heroku dyno restart or deploy wipes the tmpdir snapshot). On such days the 1,250 cap makes later RDPS/GDPS rebuilds skip and keep their previous runs. Options: persistent storage, or email MSC (optional per ruling).
3. **Advisor recent-snow signal:** with no station intervals, the advisor's existing elevation-forecast fallback (`services/snowfall/service.ts`) will now derive WB's recent-snow signal from the past slices of the ECCC model. This matches WA resorts without a station; the owner may prefer to disable it for `eccc`.
4. **Nesters snow depth** (`snw_dpth`, the -1/0 values) has no consumer: the depth comes from the Vail report. The sentinel rule is therefore applied and tested on the ASWS depth series, which does have a consumer.
5. **Freezing level for the advisor:** it is computed for all 7 days but given to the advisor as the current-hour value (NWS parity). Tomorrow's daytime freezing level would need a change to the shared weather service.

## Self-review

- **Spec coverage:**
  - Rulings Plan B:
    - budget and job: Tasks 3 and 8
    - elevations and method: Tasks 2, 5 and 7
    - freezing level for all days: Tasks 5, 7 and 9
    - rain row parity: Tasks 6 and 9
    - 3 h steps: Global Constraints
    - current tile and model label: Task 11
    - recent snow: Task 13
    - alerts: Task 12
    - attribution: Task 14
    - advisor 404: Tasks 10, 15 and 16
  - Rulings Global:
    - UA, back-off and single-flight: Tasks 3 and 8
    - tests and registration: every task
    - WA unchanged: Tasks 11, 12, 14 and 15
    - copy: Global Constraints
  - Spike §5 failure modes: Tasks 7, 8, 9 and 15.
  - Onboarding §5 (provider scrub, data-source docs): Tasks 14 and 17.
  - The required edge tests, by owning task:

    | Edge test | Task |
    |---|---|
    | Model run missing | 7, 8 |
    | Partial layers | 7, 8 |
    | -1/0 snow-depth sentinel | 13 |
    | Empty alert list | 12 |
    | Blank latest ASWS cell | 13 |
    | HRDPS → RDPS → GDPS seams | 7, 9 |

- **Spike items deliberately not taken:**
  - `midSnowfallIn` from the pillow: overruled by the ruling.
  - A service "mode" in `services/elevation-forecast/service.ts`: WB wires the ECCC reader directly, so the NWS path stays untouched.
  - Fixed cell indexes in config: replaced by a geotransform lookup plus the orography check (same safety, works for the RDPS/GDPS grid sizes).
  - The provider-neutral "NOAA elevation forecast data unavailable" text: `app.js` never reaches it without days, so it is left alone to keep WA byte-identical.
- **Type consistency:**
  - `EcccModelId` and `EcccWeatherSettings` (Task 2) are used in Tasks 4, 7, 8 and 9.
  - `ElevationIntervalSet` (Task 6) is used in Tasks 7 and 9.
  - `CoverageGrid` and `GridFetcher` (Tasks 4 and 7) are used in Task 8.
  - `getEcccModelValuesAt` (Task 9) is used in Tasks 10 and 11.
  - `fetchCitypage` (Task 10) is used in Tasks 11 and 12.
  - `SourceUnavailableError` and `fetchCanadaWeather` (Task 3) are used everywhere.
- **Proportion:** the code bodies are limited to the exact strings and algorithms that the spec or the tests do not fix. Everything else is signatures and assertions.
