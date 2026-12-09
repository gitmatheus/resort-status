# Whistler Blackcomb skeleton (slice 3) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Whistler Blackcomb runs locally as a sixth resort. Lifts and terrain, the snow report, resort webcams, the commute and Reddit work, and the US-only sources return "unavailable" safely. It stays hidden in production.

**Architecture:**
- Stevens' page-feed fetchers become two shared Vail factories. Stevens and Whistler both use them.
- Whistler gets its own resort folder, following the Mt Baker pattern, with an entry in every registry.
- Sources that don't exist yet for Canada (road, NWS, SNOTEL, NOHRSC, OpenSnow, power) get explicit null or "unavailable" providers. They never call a US API with Whistler's identity.
- Separately, the site-wide unit default comes from the browser locale.

**Tech Stack:** Node 24, TypeScript (strict), Express, vanilla JS front end (`public/app.js`), Sass, the custom test runner `scripts/run-tests.ts`.

**Spec:** `resort-status/docs/onboarding/whistler-blackcomb.md`: §2a–2b (Vail feed), §4 rows 1–2, 14, 15, 19, §4a (commute), §5, §6 slice 3, §8 (owner decisions 2026-12-09).

Repo `is-stevens-open`, branch `fix/vail-page-feed` (owner: keep working on it), starting at `beac8b9`.

## Global Constraints

- Resort key `whistler-blackcomb`, folder `src/resorts/whistler-blackcomb/`. Display name "Whistler Blackcomb". Header subtitle "Coast Mountains of British Columbia". Timezone `America/Vancouver`.
- **Hidden in production:**
  - Prod `ALLOWED_RESORT_KEYS` is pinned to `stevens-pass,crystal-mountain,summit-snoqualmie,white-pass,mt-baker` (verified 2026-12-09). No task changes it.
  - Before any deploy, the controller re-checks it with `heroku config:get ALLOWED_RESORT_KEYS`.
  - Locally, Whistler is reached by starting the server with `ALLOWED_RESORT_KEYS=stevens-pass,crystal-mountain,summit-snoqualmie,white-pass,mt-baker,whistler-blackcomb` (dotenv does not override the shell).
- **Vail page feed:** ResortId **19**.
  - Lifts: `https://www.whistlerblackcomb.com/the-mountain/mountain-conditions/terrain-and-lift-status.aspx`
  - Snow: `https://www.whistlerblackcomb.com/the-mountain/mountain-conditions/snow-and-weather-report.aspx`
  - Same honest UA, no Origin/Referer, `fetchVailPage`. Timeout: new `config.TIMEOUT_VAIL_PAGE_MS` (env `TIMEOUT_VAIL_PAGE_MS`, default 15000). Stevens keeps `TIMEOUT_STEVENS_PASS_MS`.
- **Lifts:** combined totals, grouped by mountain. The feed's `Mountain` values ("Whistler Lifts", "Blackcomb Lifts") already land in `areaName`, and the lifts modal groups by `areaName` by default. Feed type `six` must show as a six-pack chairlift.
- **Commute (owner):** origin North Vancouver, Lonsdale Quay `{lat: 49.3099, lon: -123.0824}`; destination Whistler Village day lots `{lat: 50.1150, lon: -122.9490}`. No address strings (none verified).
  - Labels: outbound "North Vancouver → Whistler", inbound "Whistler → North Vancouver", summary "Traffic-aware estimates for North Vancouver ↔ Whistler", origin label "North Vancouver".
  - `usualTravelMinutes` and `usualDistanceMiles` start at `{toResort: 120, fromResort: 120}` and `{toResort: 75, fromResort: 75}` (official "approximately 120 kilometres (75 miles)" from Vancouver). Task 5 replaces them with measured values.
- **Reddit (owner):** subreddit `Whistler`, `providerKey: "reddit-oauth"`, `filterStrategy: { mode: "keywords", keywordsCsv: "snow,powder,pow,conditions,lift,lifts,gondola,peak 2 peak,blackcomb,whistler mountain,ski,skiing,snowboard,hwy 99,sea to sky,road,chains,winter tires,parking,day lot,avalanche,groomer,storm,rain,freezing level" }`. Other values as Mt Baker's config.
- **Resort webcams (Brownrice):** `whistlerroundhouse` Roundhouse, `whistlerpeak` Whistler Peak, `whistlerblackcomb` Blackcomb, `whistlersnowstack` Snow Stake, `whistler7thheaven` 7th Heaven, `whistlervillagefitz` Fitzsimmons, `whistlervillage` Whistler Village, `whistlercreekside` Creekside. `camerasUrl` `https://www.whistlerblackcomb.com/the-mountain/mountain-conditions/mountain-cams.aspx`.
- **UI links:**
  - `liftTerrainStatusUrl`: the lift page above
  - `forecastLinkUrl`: the snow page above
  - `resortHomepageUrl`: `https://www.whistlerblackcomb.com/`
  - `parkingUrl`: `https://www.whistlerblackcomb.com/explore-the-resort/about-the-resort/getting-here.aspx`
  - `roadConditionsUrl`: `https://www.drivebc.ca/`
  - Weather link (in place of NWS MapClick): `https://weather.gc.ca/en/location/index.html?coords=50.115,-122.949`
  - All checked 200 on 2026-12-09.
- **Elevations (official, mountain-info page):**
  - base 2,214 ft / 675 m; mid 6,070 ft / 1,850 m (Roundhouse, the RWDI forecast elevation); peak 7,497 ft / 2,284 m (highest lift-served point)
  - Altitude bands in m: 675 / 1850 / 2284
  - Point for coordinates: village 50.1150, -122.9490; mid/peak forecast point 50.06, -122.95. Slice 4 refines the gridpoints.
- **Scheduling:**
  - `America/Vancouver`; cache refresh window and peak as Stevens
  - Operating hours 08:30–16:00 (official earliest and latest lift times)
  - No night skiing: a zero-width `nightSkiWindow` at 16:00, as Mt Baker does
- **Sources not available yet:**
  - road conditions → an "unavailable" `RoadStatus` (the existing error shape: `isOpen:false, source:"wsdot", error`)
  - road alerts → no registry entry
  - road cameras → `wsdot` with `groups: []` and `uiOverrides.hasRoadCameras: false` (Mt Baker pattern)
  - weather station → `{lastChecked, error}`
  - NWS alerts, 7-day elevation forecast, OpenSnow forecast → `null`
  - 72h snowfall → `providerKey: "weather-ca"`
  - snowfall intervals → no entry
  - power → omitted
  - **No request may go to `wsdot.wa.gov`, `api.weather.gov`, `nohrsc`, `wcc.sc.egov.usda.gov`, `synopticdata` or `cache.snow.com` on behalf of `whistler-blackcomb`.**
- **Units (owner):**
  - First-time default from the browser locale. The first entry in `navigator.languages` that has a region subtag decides: `US`, `LR`, `MM` → imperial; any other region → metric; no entry with a region → imperial.
  - `?units=` and the saved choice still win.
  - One rule, used by `public/app.js`, `public/header-actions.js` and `src/helpers/unit-preference.ts`.
- **Facts in AI files:** only from official pages. Use the "Official facts" block in Task 4, verbatim.
- **Process:**
  - TDD; no network in tests (stub `fetch`, use `tests/fixtures/vail/whistler-*.html`); register new tests in `scripts/run-tests.ts`; `npm run build` green.
  - Agents don't commit; the controller commits with `git -C`.
  - The local gate (Task 5) runs before anything else.

## Review Focus

1. **A US API is called for Whistler.** For example, the scheduler or status refresh routes Whistler through `fetchRoadConditionsByResortKey`, or a NOAA fetcher with Stevens' coordinates. Whistler would then show Stevens' road or weather. Expected: no such request. Task 3 pins this with a fetch-recording test over a full status refresh.
2. **Whistler visible in production.** Expected: hidden until the owner adds the key to prod `ALLOWED_RESORT_KEYS` (Global Constraints; controller check before deploy).
3. **Stevens behaviour drifts during the Vail refactor** (error text, source labels, cache or stale fallback). Expected: identical. Task 1 keeps every existing Stevens test unchanged and green.
4. **A returning user's unit choice is overridden, or US visitors start in metric.** Expected: saved and `?units=` win; `en-US` → imperial. Task 2 tests.
5. **US wording on the Whistler page** ("WSDOT", "Stevens", "Monroe", "Washington", "Cascade"). Expected: none in the rendered Whistler page. Task 5 checks the page text. Advisor caution text naming WSDOT is a known gap until slice 5; record it, don't fix it here.

---

### Task 1: Shared Vail resort fetchers (Stevens unchanged)

**Files:**
- Create: `src/fetchers/resort/vail/vail-resort-fetchers.ts`
- Modify: `src/resorts/stevens/providers/resort-status.ts`, `src/resorts/stevens/snowfall/snow-report.ts`, `src/resorts/stevens/providers/vail-source.ts`, `src/core/config.ts` (add `TIMEOUT_VAIL_PAGE_MS`), `src/helpers/ui-operations/lift-type-normalizer.ts`
- Test: `tests/fetchers/vail-resort-fetchers.test.ts` (registered)

**Interfaces:**
- Consumes: `fetchVailPage`, `extractFrAssignment`, `parseVailTerrainFeed`, `buildResortStatusFromVailTerrain`, `parseVailSnowReportData`, `buildResortSnowReportFromVail` (all in `src/fetchers/resort/vail/`).
- Produces:
  - `export interface VailResortSource { resortId: number; liftPageUrl: string; snowPageUrl: string }`. `STEVENS_VAIL_SOURCE` is typed with it.
  - `export function createVailResortStatusFetcher(source: VailResortSource, opts: { resortKey: ResortKey; sourceName: string; timeoutMs: () => number }): () => Promise<ResortStatus>`. The flow, error texts (`Vail page feed missing: TerrainStatusFeed (<reason>)`) and `operationsSource: "VAIL_PAGE_FEED"` are moved from Stevens unchanged. `sourceName` fills `source` (Stevens: `"stevens-pass"`).
  - `export function createVailSnowReportFetcher(source: VailResortSource, opts: { sourceLabel: string; logLabel: string; timeoutMs: () => number }): { fetch(): Promise<ResortSnowReport | null>; clearCache(): void }`. Cache, TTL and stale fallback are moved from Stevens unchanged. `sourceLabel` is the report `source` (Stevens: `"STEVENS_SNOW_REPORT"`); `logLabel` prefixes logs (Stevens: `"[Stevens Snow Report]"`).
  - Stevens keeps its exported names (`fetchResortStatus`, `fetchStevensSnowReport`, `clearStevensSnowReportCache`) as thin wrappers.

- [ ] **Step 1: Write the failing tests** in `tests/fetchers/vail-resort-fetchers.test.ts`:
  - Status factory with a test source `{resortId: 19, liftPageUrl: "https://example.test/lifts", snowPageUrl: "https://example.test/snow"}` and the Whistler lift fixture:
    - requests exactly `liftPageUrl`
    - `operationsData.lifts.length === 15`
    - the set of `areaName` values equals `{"Whistler Lifts", "Blackcomb Lifts"}`
    - `source === sourceName`
  - The same factory with `resortId: 17` gives `status === "Error"` and an error matching the existing wrong-resort text.
  - Snow factory with the Whistler snow fixture: `depths.base.inches === 44`, `recentSnowfall.newSnowIn === 0`, `snow48hIn === 7`, `source === sourceLabel`.
  - Two factory instances don't share a cache: fetch A, then B with a different fixture, gives B's values.
  - `normalizeLiftType("six")` gives the same label and icon as `"six-pack"`.
- [ ] **Step 2:** Run `npx ts-node tests/fetchers/vail-resort-fetchers.test.ts`. Expected: FAIL (module missing).
- [ ] **Step 3:** Implement the factories by moving the Stevens code. Point Stevens at them. Add `"six"` as an exact-match alias in the lift-type normalizer.
- [ ] **Step 4:** Run the new test, `tests/stevens-vail-resort-status.test.ts` and `tests/fetchers/vail-snow-report.test.ts` **without editing the Stevens tests**, then `npm run build`. Expected: all green.
- [ ] **Step 5:** Hand back. The controller commits `refactor(vail): shared resort status and snow report fetchers`.

### Task 2: Unit default from the browser locale

**Files:**
- Modify: `src/helpers/unit-preference.ts`, `public/app.js` (`getUnitPreference`, ~66-84; `DEFAULT_UNIT_SYSTEM` :11), `public/header-actions.js` (:117-119)
- Test: `tests/unit-preference-locale.test.ts` (registered)

**Interfaces:**
- Produces: `export function getDefaultUnitSystemForLocales(locales: readonly string[] | undefined): UnitSystem` in `src/helpers/unit-preference.ts`. Read the region with `new Intl.Locale(tag).region` inside try/catch; skip invalid tags.
- `public/app.js` and `public/header-actions.js` must apply the same rule to `navigator.languages`, falling back to `[navigator.language]`. If `src/helpers/unit-preference.ts` reaches the browser (today it is not in `scripts/build-ui-helper-browser.js`), call it. Otherwise mirror the rule in one place in `app.js`, and have `header-actions.js` read the resolved preference instead of its hard-coded `"imperial"`.

- [ ] **Step 1: Write the failing tests:**
  - `["en-US"]` → imperial; `["en-CA"]` → metric; `["fr-CA"]` → metric; `["en-GB"]` → metric
  - `["en", "en-CA"]` → metric (first entry with a region decides)
  - `["en"]` → imperial; `[]` → imperial; `undefined` → imperial
  - `["my-MM"]` → imperial; `["es-419"]` → metric; `["zh-Hant-TW"]` → metric; `["not a tag"]` → imperial
  - The browser path: load `public/app.js`'s `getUnitPreference` in a `vm` context (as `tests/ui-bundle-integrity.test.ts` loads the bundle) with stubbed `window.location.search`, `localStorage` and `navigator`:
    - `?units=imperial` + `en-CA` → imperial
    - stored `"metric"` + `en-US` → metric
    - nothing stored + `en-CA` → metric
    - nothing stored + `en-US` → imperial
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run it, then `npm run build`. Expected: green.
- [ ] **Step 5:** Hand back. The controller commits `feat(units): first-time unit default from the browser locale`.

### Task 3: Whistler Blackcomb resort skeleton

**Files:**
- Create under `src/resorts/whistler-blackcomb/`, mirroring `src/resorts/mt-baker/`. Each file follows the shape of its Mt Baker counterpart, with the Global Constraints values:
  - `config/resort-config.ts`, `config/runtime-config.ts`
  - `coordinates/coordinates.ts`
  - `providers/index.ts`, `providers/vail-source.ts`
  - `cameras/camera-map.ts`
  - `road/road-config.ts`, `road-cameras/road-cameras-config.ts`
  - `reddit/reddit-config.ts`
  - `scheduling/scheduling-config.ts`
  - `snowfall/snowfall-provider.ts` (`weather-ca`)
  - `weather/weather-context.ts`, `forecast/forecast-ui.ts`
  - `style/theme.scss`, `style/reddit-flair-styles.ts` (empty map)
  - `assets/config.ts` (`overlayAssetPath: "/assets/header/header-overlay.jpg"`; the file is already in place, untracked)
- Modify (registries):
  - `src/core/resorts/types/index.ts` (`ResortKey`, `ALL_RESORT_KEYS`)
  - `src/core/resorts/config/getResortConfig.ts`, `src/core/resorts/config/index.ts`
  - The `Record<ResortKey,…>` registries: forecast-ui, weather, camera-map, road, road-cameras, reddit, style, snowfall
  - `src/core/resorts/scheduling/resort-scheduling-config.ts`. Required: without it the default schedule silently wins.
  - `src/fetchers/resort/resort-status.ts`, `src/fetchers/snowfall/resort-snow-report.ts`
  - `src/core/server.ts` (`RESORT_WEB_APP_DIRS`), `src/styles/main.scss` (`@use` the theme)
  - `scripts/build-ui-helper-browser.js` (weather-context, forecast-ui, scheduling-config entries and loaders)
- Test: `tests/whistler-blackcomb.test.ts` (registered)

**Interfaces:**
- Consumes: Task 1 factories. `WHISTLER_VAIL_SOURCE: VailResortSource` uses ResortId 19 and the Global Constraints URLs. The status fetcher uses `sourceName: "whistler-blackcomb"`, `timeoutMs: () => config.TIMEOUT_VAIL_PAGE_MS`. The snow fetcher uses `sourceLabel: "WHISTLER_SNOW_REPORT"`, `logLabel: "[Whistler Snow Report]"`.
- Theme tokens (owner reviews them in the Task 5 screenshot): header `#14263a` → `#0b1520`; accent `#4aa3d8`, accent-dark `#2b6f99`; text primary `#14263a`, secondary `#5a6a7e`; status gradients `#1c3048` → `#0b1520`; overlay opacity 0.4, as Mt Baker.

- [ ] **Step 1: Write the failing tests** in `tests/whistler-blackcomb.test.ts`:
  - `getResortConfig("whistler-blackcomb")`:
    - `timezone === "America/Vancouver"`
    - `scheduling.timezone === "America/Vancouver"`
    - `uiOverrides.hasRoadCameras === false`
    - `commuteOriginLabel === "North Vancouver"`
    - no `providers.powerStatus`
  - The runtime config registry gives commute origin `{lat: 49.3099, lon: -123.0824}` and destination `{lat: 50.115, lon: -122.949}`.
  - `fetchResortStatusByKey("whistler-blackcomb")`, with fetch serving the Whistler lift fixture for the exact lift URL:
    - `operationsData.lifts.length === 15`
    - `source === "whistler-blackcomb"`
    - no `error`
  - `fetchSnowReportByResortKey("whistler-blackcomb")`, with the Whistler snow fixture: `depths.base.inches === 44`, `reportDateTime === "2026-12-09T03:53:00-08:00"`.
  - **No US calls:** stub `globalThis.fetch` to record every URL and serve the Whistler fixtures for the two Vail URLs (anything else → 404). Then run every provider in `getResortConfig("whistler-blackcomb").providers`, plus the 72h snowfall and intervals lookups:
    - Assert no recorded URL matches `/wsdot\.wa\.gov|api\.weather\.gov|nohrsc|wcc\.sc\.egov\.usda\.gov|synopticdata|cache\.snow\.com/`.
    - The road provider returns `isOpen === false` with a non-empty `error`.
    - The weather station returns an object with `error`.
    - Forecast, alerts and the 7-day elevation forecast return `null`.
  - Also run one full status refresh (the status-service entry the `/api/v2/status` route uses) for `whistler-blackcomb` under the same recording stub. Assert the same: no US URL.
  - The scheduling config's night-ski window is zero-width (start === end).
- [ ] **Step 2:** Run it. Expected: FAIL (key unknown).
- [ ] **Step 3:** Implement the folder and the registries. Before choosing the road stub, grep for every caller of `fetchRoadConditionsByResortKey` and the WSDOT fetchers (scheduler, warmers, routes). If any of them iterates over allowed resort keys, make Whistler skip it there too.
- [ ] **Step 4:** Run the new test, `tests/ui-bundle-integrity.test.ts`, `npm run type-check`, then `npm run build`. Expected: green.
- [ ] **Step 5:** Hand back. The controller commits `feat(whistler): resort skeleton with Vail lifts and snow report` (including the header image).

### Task 4: Whistler AI context files

**Files:**
- Create: `src/resorts/whistler-blackcomb/config/SUMMARY.md`, `config/AI_CONTEXT.md`, `config/ai-boundary-config.ts`
- Modify: the boundary registry list (`src/services/ai-summary/boundary/boundary-rules-engine.ts:24-31`)
- Test: extend `tests/whistler-blackcomb.test.ts`

**Official facts** (whistlerblackcomb.com, fetched 2026-12-09; use only these, plus the elevations in Global Constraints):
- mountain-info page:
  - highest lift-accessed elevation 7,497 ft (2,284 m); base elevation 2,214 ft (675 m)
  - skiable terrain 8,171 acres; 34 lifts; 200+ trails; 16 alpine bowls; 3 glaciers; 3 terrain parks
  - average snowfall 422 in (1,072 cm); longest run 11 km (Peak to Creek)
  - PEAK 2 PEAK Gondola links the two mountains; Blackcomb summit 8,019 ft / 2,444 m
- getting-here page: about 120 km (75 miles) from Vancouver; Village Day Lots 1–5, no overnight parking Nov 1 – Mar 31
- hours-of-operation page: lifts open 8:30–9:00 am and close 3:30–4:00 pm, varying by lift
- Access: Hwy 99 (Sea-to-Sky Highway) from Vancouver.

**Interfaces:**
- SUMMARY.md and AI_CONTEXT.md follow the playbook §12 structure (`design/modularity/resort-onboarding-playbook.md:448-530`), with Stevens' files as the reference.
- `ai-boundary-config.ts`:
  - `knownQuirks`: two mountains joined by PEAK 2 PEAK; access by Hwy 99 (Sea-to-Sky) from Vancouver; no night skiing; Village Day Lots, no overnight parking in winter
  - `additionalForbiddenConclusions`: do not suggest a route other than Hwy 99 from Vancouver; do not state road conditions (no road feed yet)

- [ ] **Step 1: Write the failing test:**
  - The boundary engine returns Whistler's quirks for `whistler-blackcomb`.
  - `AI_CONTEXT.md` exists, is under the playbook's size limit and contains "2,284 m", "675 m" and "Hwy 99".
  - Neither file contains "Stevens", "US 2", "Cascade", "WSDOT" or "Washington".
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Write the files.
- [ ] **Step 4:** Run the test and `npm run build`. Expected: green.
- [ ] **Step 5:** Hand back. The controller commits `feat(whistler): AI context and boundary rules`.

### Task 5: Local run gate (controller)

- [ ] **Step 1:** Run `npm run build`. Stop the old :3001 server, then start:

  ```bash
  ALLOWED_RESORT_KEYS=stevens-pass,crystal-mountain,summit-snoqualmie,white-pass,mt-baker,whistler-blackcomb AI_SUMMARY_ENABLED=false PORT=3001 node dist/core/server.js
  ```

- [ ] **Step 2: curl** `/api/v2/status?resortKey=whistler-blackcomb`. Expected:
  - The source check `whistler-blackcomb` succeeds.
  - `resortSnowReport.depths.base` is a number.
  - Road, weather and alerts are unavailable or `null`; no 5xx.
  - Also curl `/api/v2/commute?resortKey=whistler-blackcomb` and `/api/v2/resorts` (6 resorts).
- [ ] **Step 3: Measure the commute baseline.** Take Google's duration and distance from the commute response (or the server log), off-peak. Dispatch a one-line fix replacing the Task 3 placeholders in `uiOverrides.usualTravelMinutes` and `usualDistanceMiles`, then commit `chore(whistler): measured commute baseline`.
- [ ] **Step 4: Chrome check** (isolated context) of `/?resortKey=whistler-blackcomb`:
  - Header image and theme render; the lifts modal groups Whistler and Blackcomb; webcams open; Reddit loads.
  - No console errors; no "null"/"NaN" text.
  - Page text has no "WSDOT", "Stevens", "Monroe", "Washington" or "Cascade".
  - Screenshot for the owner.
  - The other 5 resorts still render.
  - Units, in a fresh profile: `en-CA` → °C; `en-US` → °F.
- [ ] **Step 5: Log check.** No requests to US hosts for `whistler-blackcomb`. Brownrice health for the Whistler cams: record whether the global `SERVER_NAME` works for them. If not, park it as a slice-3 follow-up.
- [ ] **Step 6:** Record results in the ledger. No deploy. Before any later deploy, run `heroku config:get ALLOWED_RESORT_KEYS` to confirm Whistler is absent.

### Task 6: Docs (controller, resort-status)

- Modify `docs/onboarding/whistler-blackcomb.md` §6: slice 3 done with its commit range; record the Task 5 results and any parked items.
- Modify `docs/website/01-resorts.md`: add the Whistler row (hidden in prod).
- Commit in resort-status (main allowed).

## Out of scope (later slices)

- Canada weather: ECCC HRDPS forecast, ECCC station and alerts, `weather-ca` snowfall (slice 4).
- DriveBC road status, alerts and cameras (slice 5).
- The full lift inventory from `ls/lifts.aspx` (the feed lists only lifts scheduled today, as the resort's own page does).
- The wait and hours UI.
- Rewording the advisor's WSDOT text.
- Making Whistler public (owner, after slices 4–5 and their local gates).
