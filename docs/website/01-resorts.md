# 01 - Resorts: per-resort configuration

Purpose: one reference card per resort with every identifier the server uses, then the override mechanisms and the onboarding process. The v3 resort-config JSON endpoint should be generated from these same sources.
Paths are relative to `is-stevens-open`. "RC" = `src/resorts/<dir>/config/runtime-config.ts`; "CFG" = `src/resorts/<dir>/config/resort-config.ts`.

## Common facts

| Item | Value | Evidence |
|---|---|---|
| Key list (display order) | `stevens-pass`, `crystal-mountain`, `summit-snoqualmie`, `white-pass`, `mt-baker` | `src/core/resorts/types/index.ts:14-19` |
| Folder names | `stevens`, `crystal`, `summit-snoqualmie`, `white-pass`, `mt-baker`. **The folder name differs from the key for the first two.** | `src/core/server.ts:392-398` |
| Timezone | `America/Los_Angeles` for all five | each CFG `timezone`; `scheduling-config.ts:4` |
| Refresh window | 03:00-23:30, every 20 min, quiet TTL 12 h, peak 5 min | each `scheduling/scheduling-config.ts` |
| Env overrides | Every coordinate, altitude and elevation has an `envKey` (pattern `<RESORT_UPPER_SNAKE>_<FIELD>`, e.g. `STEVENS_PASS_BASE_ELEVATION_FT`) | each RC |
| Unit bug | `altitude*` values are meters but are stored in fields named `altitude*Ft` | `src/core/resorts/types/index.ts:35-37`; CFG `elevations` |
| Advisor tuning | Shared rules in `src/advisor/AdvisorRulesConfig.ts`; the only per-resort tuning is `dataQuirks` (Summit) | `src/core/resorts/types/index.ts:142-146` |

## Stevens Pass (`stevens-pass`, folder `stevens`)

| Field | Value | Evidence |
|---|---|---|
| name / shortName | Stevens Pass / Stevens Pass | `stevens/config/resort-config.ts:35-37` |
| PWA appName / subtitle | "Stevens Pass Status" / "Cascade Mountains of Washington" | `stevens/assets/config.ts:5, 32` |
| Elevations ft (base/mid/peak) | 4056 / 4848 / 5570 | `stevens/config/runtime-config.ts:51-66` |
| Altitude bands m | 1232 / 1506 / 1781 | RC :34-49 |
| NOAA point / OpenSnow point | 47.7441, -121.0909 | RC :8-15 |
| NOAA gridpoints | base 47.735,-121.115 (SEW 164,66); mid 47.7545,-121.0938; upper 47.758,-121.125 | RC :16-31 |
| NWS obs station (preferred) | `STS54` | `stevens/coordinates/coordinates.ts:59-63` |
| Recent-snow stations | SNOTEL `791` primary, WRH `STS48` fallback | `stevens/snowfall/snowfall-intervals-provider.ts:16, 27-41`; RC :84-87 |
| WSDOT pass | `passId: 10`; alert routes `["2"]` (US 2) | `stevens/road/road-config.ts:8, 12` |
| WSDOT road cameras | 8062, 8063, 9437, 9145 (primary); 9380, 9052 (corridor); max 6 | `stevens/road-cameras/road-cameras-config.ts:8-26` |
| Resort webcams | Brownrice x5: snowstake, courtyard, school, jupiter, skyline | `stevens/cameras/camera-map.ts:3-9` |
| Power | Chelan County PUD, 5 mi, threshold 50 | `stevens/providers/index.ts:82-91` |
| Resort status source | Vail `cache.snow.com` TerrainApi, ResortId 17 | `stevens/providers/resort-status.ts:23-25` |
| Forecast | OpenSnow (cache.snow.com) | `stevens/providers/index.ts:38-44, 63-65` |
| Hours | 09:30-22:00 | `stevens/scheduling/scheduling-config.ts:18-21` |
| Night window | 16:00-22:00, likely after 16:30 | same :22-26 |
| Commute origin | Monroe (47.8557,-121.9710) to Stevens Pass (47.7450,-121.0933) | RC :69-80; CFG :57-69 |
| Usual travel | 60 min / 65 mi | CFG :67-68 |
| Subreddit / filter | r/StevensPass, flair | `stevens/reddit/reddit-config.ts:18, 27` |
| dataQuirks | none | CFG |
| Theme | header #1e3a5f to #0f2440; accent #4a90d9; text #0f2440; status-open #4e7db2 | `stevens/style/theme.scss:3-17` |
| Links | lift status `stevenspass.com/.../lift-and-terrain-status.aspx`; parking `reservenski.parkstevenspass.com` | CFG :53-66 |

## Crystal Mountain (`crystal-mountain`, folder `crystal`)

| Field | Value | Evidence |
|---|---|---|
| name / shortName | Crystal Mountain / Crystal Mountain | `crystal/config/resort-config.ts:34-36` |
| PWA appName / subtitle | "Crystal Mountain Status" / "Mount Rainier National Park" | `crystal/assets/config.ts:5, 31` |
| Elevations ft | 4400 / 5636 / 6872 | RC :101-116 |
| Altitude bands m | 1341 / 1718 / 2095 | RC :84-99 |
| NOAA point (also used as OpenSnow point) | 46.9354, -121.475 | RC :29-48; CFG :39-41 |
| NOAA gridpoints | base 46.9233,-121.476; mid 46.952643,-121.471084 (SEW 146,32); upper 46.955,-121.490 (SEW 145,32) | RC :49-82 |
| NWS obs station | none preferred; nearest from the NWS station list | `crystal/providers/index.ts:15-19` (no station arg) |
| Recent-snow stations | SNOTEL `817` primary, WRH `GRN62` fallback | `crystal/snowfall/snowfall-intervals-provider.ts:13, 24-38`; RC :20-27 |
| WSDOT pass | `passId: 5` (Crystal to Greenwater SR 410); alert routes `["410","123"]` | `crystal/road/road-config.ts:8, 12` |
| WSDOT road cameras | **No curated IDs.** Selected by SR 410 milepost 50-76 (limit 6) and 35-50 (limit 4), marked "temporary". | `crystal/road-cameras/road-cameras-config.ts:16-41` |
| Resort webcams | Verkada x6 (UUID ids: Midway, Northway, Snow Stake, Gold Hills, GV Ridge, Top of Chair 6) | `crystal/cameras/camera-map.ts:3-13`; `crystal/cameras/webcams.ts:17` |
| Power | Puget Sound Energy, 5 mi, threshold 50 | `crystal/providers/index.ts:51-60` |
| Resort status + forecast + snow report | mtnpowder feed v3, resortId 80, bearer token | `crystal/providers/source-client.ts:5-6, 133-143`; `crystal/providers/index.ts:36` |
| 7-day elevation forecast | Resort-local NOAA wrapper | `crystal/providers/index.ts:49` |
| Hours | 09:30-22:00 (same as Stevens; not tuned) | `crystal/scheduling/scheduling-config.ts:18-21` |
| Night window | 16:00-22:00 (copied from Stevens; verify whether Crystal really runs night ops) | same :22-26 |
| Commute origin | Enumclaw (47.2043,-121.9918) | RC :8-19 |
| Usual travel | 50 min / 33 mi | CFG :65-66 |
| Subreddit / filter | r/CrystalMountain, keywords | `crystal/reddit/reddit-config.ts:30, 39` |
| dataQuirks | none | CFG |
| Theme | header #1a4d4d to #0f3333; accent #2dd4bf; text #0f3333; status-open #2d7a7a | `crystal/style/theme.scss:3-17` |

## Summit at Snoqualmie (`summit-snoqualmie`)

| Field | Value | Evidence |
|---|---|---|
| name / shortName | Summit at Snoqualmie / Summit Snoqualmie | `summit-snoqualmie/config/resort-config.ts:35-37` |
| PWA appName / subtitle | "Summit at Snoqualmie Status" / "Snoqualmie Pass, Washington" | `summit-snoqualmie/assets/config.ts:7, 34` |
| Elevations ft | 3022 / 4200 / 5400 (peak = Alpental summit) | RC :50-61 |
| Altitude bands m | 921 / 1280 / 1646 | RC :33-44 |
| NOAA / OpenSnow point | 47.4247, -121.4163 | RC :9-14 |
| NOAA gridpoints | base 47.4267,-121.4155; mid 47.4350,-121.4300; upper 47.4432,-121.4286 | RC :18-27 |
| NWS obs station | `TALPE` | `summit-snoqualmie/coordinates/coordinates.ts:53-57` |
| Recent-snow stations | SNOTEL `899` primary, WRH `SNO30` fallback | `summit-snoqualmie/snowfall/snowfall-intervals-provider.ts:13, 24-38`; RC :82-83 |
| WSDOT pass | `passId: 11`; alert routes `["90"]` (I-90) | `summit-snoqualmie/road/road-config.ts:8, 12` |
| WSDOT road cameras | **No curated IDs.** I-90 milepost groups: pass core 52-56, west 46-52, east 56-62; max 6 | `summit-snoqualmie/road-cameras/road-cameras-config.ts:9-35` |
| Resort webcams | YouTube live embeds x7 (video IDs; "may change") | `summit-snoqualmie/cameras/camera-map.ts:3-15` |
| Webcam health | not probed (`async () => null`) | `summit-snoqualmie/providers/index.ts:69-73` |
| Power | PSE, 5 mi, threshold 50 | `summit-snoqualmie/providers/index.ts:82-91` |
| Resort status | Summit `/api/reportpal` | `summit-snoqualmie/providers/summit-reportpal-client.ts:12` |
| Hours | 09:00-22:30 | `summit-snoqualmie/scheduling/scheduling-config.ts:18-21` |
| Night window | 16:00-22:30, likely after 16:30 | same :22-26 |
| Commute origin | Issaquah (47.5301,-122.0326) | RC :65-75 |
| Usual travel | 32 min / 37 mi | CFG :67-68 |
| Subreddit / filter | r/SummitAtSnoqualmie, flair | `summit-snoqualmie/reddit/reddit-config.ts:16, 25` |
| dataQuirks | `suspectLiftStatusThreshold: 5`. When reported open lifts are at or below 5, the advisor warns that lift data may be wrong. | CFG :75-80; `src/core/resorts/types/index.ts:142-146` |
| Theme | header #0a1c20 to #01394a; accent #3598a1; text #112c31; status-open #1d6e7a | `summit-snoqualmie/style/theme.scss:5-19` |

## White Pass (`white-pass`)

| Field | Value | Evidence |
|---|---|---|
| name / shortName | White Pass / White Pass | `white-pass/config/resort-config.ts:35-37` |
| PWA appName / subtitle | "White Pass Status" / "Cascade Range of Washington" | `white-pass/assets/config.ts:6, 33` |
| Elevations ft | 4500 / 5525 / 6550 | RC :56-67 |
| Altitude bands m | 1372 / 1684 / 1996 | RC :39-50 |
| NOAA / OpenSnow point | 46.6378, -121.3915 | RC :12-17 |
| NOAA gridpoints | base 46.6373,-121.3930 (SEW 145,17); mid 46.648,-121.415; upper 46.670,-121.415 | RC :20-33 |
| NWS obs station | `TWHIT` | `white-pass/coordinates/coordinates.ts:44-47` |
| Recent-snow stations | SNOTEL `863` primary, WRH `TWHIT` fallback | `white-pass/snowfall/snowfall-intervals-provider.ts:15, 26-40`; RC :91-92 |
| WSDOT pass | `passId: 12`; alert routes `["12"]` (US 12) | `white-pass/road/road-config.ts:11, 15` |
| WSDOT road cameras | 9464 (summit), 10081 (Packwood); max 4 | `white-pass/road-cameras/road-cameras-config.ts:10-18` |
| Resort webcams | Brownrice x6 (whitepasshighcamp, pigtailpeak, couloir, whitepasslive, whitepasssnowstake, whitepassnordic) | `white-pass/cameras/camera-map.ts:5-12` |
| Power | **none.** Utility API not confirmed; fails open. | `white-pass/providers/index.ts:54-56` |
| Resort status | HTML scrape of skiwhitepass.com (hours-and-lifts, grooming-report, snow-report, plus the Statamic nocache POST) | `white-pass/providers/source-client.ts:6-8, 151-171` |
| Hours | 08:45-16:00 | `white-pass/scheduling/scheduling-config.ts:21-24` |
| Night window | none (zero-width at 16:00) | same :25-31 |
| Peak window | 07:30-10:00. **Unused by the server scheduler** (see 02). | same :14-19 |
| Commute origin | Packwood (46.6072,-121.6773). A product choice, not a resort declaration. | RC :71-83 |
| Usual travel | 25 min / 20 mi | CFG :66-67 |
| Subreddit / filter | r/WhitePassSkiResort, flair | `white-pass/reddit/reddit-config.ts:25, 34` |
| Theme | header #042a2f to #021a1d; accent #09708b; text #042a2f; status-open #0a4550 | `white-pass/style/theme.scss:4-19` |

## Mt. Baker (`mt-baker`)

| Field | Value | Evidence |
|---|---|---|
| name / shortName | Mt. Baker / Mt. Baker | `mt-baker/config/resort-config.ts:35-37` |
| Elevation labels | White Salmon / Heather Meadows / Pan Dome | CFG :52-56 |
| PWA appName / subtitle | "Mt. Baker Status" / "North Cascades of Washington" | `mt-baker/assets/config.ts:6, 33` |
| Elevations ft | 3500 / 4300 / 5089 (Mountain Stats page; the live report differs) | RC :5-8, 57-68 |
| Altitude bands m | 1067 / 1311 / 1551 | RC :40-51 |
| NOAA / OpenSnow point | 48.8617, -121.6789 | RC :13-18 |
| NOAA gridpoints | base 48.8619,-121.6539; mid 48.8617,-121.6789; upper 48.8500,-121.6600 (moved to SEW 157,122) | RC :22-34 |
| NWS obs station | `MTB42` (Heather Meadows) | `mt-baker/coordinates/coordinates.ts:43-46`; RC :86-91 |
| Recent-snow stations | **WRH `MTB42` primary**, SNOTEL `909` fallback (reversed vs the others) | `mt-baker/snowfall/snowfall-intervals-provider.ts:22, 27-42` |
| 7-day elevation forecast | Open-Meteo primary (`preferOpenMeteo: true`) because the NWS grid elevations are wrong here | `mt-baker/providers/index.ts:79-83` |
| WSDOT pass | **none** (`passId: undefined`); alert routes `["542"]` | `mt-baker/road/road-config.ts:5, 11, 15` |
| WSDOT road cameras | none (SR 542 had 0 cameras); `hasRoadCameras: false` | `mt-baker/road-cameras/road-cameras-config.ts:3-12`; CFG :73 |
| Resort webcams | none (empty map; Brownrice health wiring is still present) | `mt-baker/cameras/camera-map.ts:3-5`; `mt-baker/providers/index.ts:70-73` |
| Power | none | `mt-baker/providers/index.ts:54-55` |
| Resort status | HTML scrape of `mtbaker.us/snow-report/` | `mt-baker/providers/source-client.ts:6` |
| Hours | 09:00-15:30 | `mt-baker/scheduling/scheduling-config.ts:21-24` |
| Night window | none (zero-width at 15:30) | same :25-31 |
| Peak window | 07:00-10:00 ("parking pressure"). Unused by the server scheduler. | same :14-19 |
| Commute origin | Deming (48.7963,-122.2340) | RC :72-83 |
| Usual travel | 60 min / 35 mi | CFG :70-71 |
| Subreddit / filter | r/MtBakerSkiArea, keywords | `mt-baker/reddit/reddit-config.ts:36, 45` |
| Ops notice | Static HTML notice: Baker publishes no trail or grooming status | CFG :74-75 |
| Theme | header #182032 to #1a1a1a; accent #99cccc; text #182032; status-open #1e2a40 | `mt-baker/style/theme.scss:4-18` |

## Whistler Blackcomb (`whistler-blackcomb`) — hidden in prod

Branch `fix/vail-page-feed`, slice 3 (skeleton). Not launched: listed in `UNLAUNCHED_RESORT_KEYS`, so it is served only when `ALLOWED_RESORT_KEYS` names it explicitly. Full onboarding record: `docs/onboarding/whistler-blackcomb.md`.

| Field | Value | Evidence |
|---|---|---|
| name / shortName | Whistler Blackcomb / Whistler Blackcomb | `whistler-blackcomb/config/resort-config.ts:19-20` |
| PWA appName / subtitle | "Whistler Blackcomb Status" / "Coast Mountains of British Columbia" | `whistler-blackcomb/assets/config.ts:11, 25` |
| Timezone | `America/Vancouver` (the only non-LA resort) | `resort-config.ts:21` |
| Elevations ft (base/mid/peak) | 2214 / 6070 / 7497 (village / Roundhouse / highest lift) | `config/runtime-config.ts:5-7, 53-70` |
| Forecast points | village 50.115, -122.949; mid/peak 50.06, -122.95 (refined in slice 4) | RC :14-32 |
| Resort status + snow source | Vail page feed (`FR.TerrainStatusFeed`, `FR.snowReportData`), resortId 19, whistlerblackcomb.com lift and snow pages | `providers/vail-source.ts:4-10` |
| Forecast / weather / alerts | none yet: `unavailable` providers, no request (ECCC in slice 4) | `providers/index.ts:12-30` |
| Road | `drivebc` stub, status "Unavailable" + "View on DriveBC" (Open511 in slice 5) | `road/road-config.ts:4-7` |
| Resort webcams | Brownrice x8: Roundhouse, Whistler Peak, Blackcomb, Snow Stake, 7th Heaven, Fitzsimmons, Village, Creekside | `cameras/camera-map.ts:3-12` |
| Power | none | `providers/index.ts:17` |
| Hours | 08:30-16:00, no night skiing (`noNightSkiWindow`) | `scheduling/scheduling-config.ts:7-17` |
| Commute | North Vancouver → village, usual 98 min / 75 mi (measured) | RC :73-74; `resort-config.ts:45-46` |
| Subreddit | r/Whistler (OAuth) | `reddit/reddit-config.ts:11-14` |
| Weather link label | "Environment Canada forecast" (WA default "NOAA forecast") | `resort-config.ts:30`; `src/core/resorts/ui/resort-ui-config.ts:125` |
| Units | site default from browser locale (en-CA → °C/cm) | `src/helpers/unit-preference.ts` |

## Cross-resort quick matrix

| Resort | Status source | Pass ID | Webcams | Power | Night | Peak start |
|---|---|---|---|---|---|---|
| Stevens | Vail JSON | 10 | Brownrice 5 | Chelan PUD | yes | 08:00 |
| Crystal | mtnpowder (token) | 5 | Verkada 6 | PSE | config yes | 08:00 |
| Summit | reportpal JSON | 11 | YouTube 7 | PSE | yes | 08:00 |
| White Pass | HTML scrape | 12 | Brownrice 6 | none | no | 07:30 (unused) |
| Mt Baker | HTML scrape | none | none | none | no | 07:00 (unused) |
| Whistler (hidden) | Vail page feed | DriveBC (stub) | Brownrice 8 | none | no | default |

## Overrides

| Mechanism | Format | Effect | Evidence |
|---|---|---|---|
| `RESORT_OVERRIDES` | JSON object `{"<resortKey>":{"status":"OPEN"\|"CLOSED"\|"SEASON_OVER"}}`. Keys and values are case-normalized; invalid JSON is ignored with a warning. | Parsed per call through the `config` getter, so a config-var change applies after the dyno restart that Heroku performs. | `src/core/config.ts:239-279, 508-509` |
| `OPEN` / `CLOSED` | in `RESORT_OVERRIDES` | Forces `resortSeasonStatus` and sets `resortSeasonStatusOverrideActive=true`. Upstream fetches still run. | `src/services/resort-operations/resort-operational-status.ts:39-47` |
| `SEASON_OVER` | in `RESORT_OVERRIDES` | Full data shutdown (rows below) | `resort-operational-status.ts:49-53` |
| `RESORT_ALERT_<KEY_UPPER_SNAKE>` | e.g. `RESORT_ALERT_MT_BAKER`. Free text; **HTML allowed**. | Becomes `manualResortAlert` and shows as a bell notice. | `src/core/config.ts:335-339`; `.env.example:16-22`; `src/helpers/ui-notices/notice-builder.ts:28-34` |
| `CUSTOM_GENERAL_MESSAGE` | global text | Becomes `customGeneralMessage` and replaces the hero message | `src/core/config.ts:326-327`; `src/helpers/ui-helper.ts:382-390` |
| `ALLOWED_RESORT_KEYS` | CSV | Hides or disables resorts (400 `resort_not_allowed`) | `resort-context-resolver.ts:54-66` |

What `SEASON_OVER` does:

| Area | Effect | Evidence |
|---|---|---|
| `getStatus` | Short-circuits before any fetch or cache: `status=CLOSED`, `resortSeasonStatus=SEASON_OVER`, `isSeasonalClosure=true`, reason `FORCED_CLOSED`, `sourceChecks=[]` | `src/core/status-service.ts:79-83, 597+` |
| `/api/v2/advice` | 404 "Resort is in seasonal closure mode" | `src/routes/adviceRoute.ts:33-36` |
| `/api/v2/commute` | 404 (same message) | `src/routes/commuteRoute.ts:45-48` |
| Scheduler | Skipped; NOHRSC, NWS and camera metadata jobs stop when every resort is closed | `src/scheduling/background-scheduler.ts:74-82, 107-111, 200, 218, 236` |
| UI | Seasonal-closure tile with `/assets/body/seasonal-closure.jpg` | `src/helpers/ui-tiles/seasonal-closure-tile.ts:3-13` |

## Resort folder layout (`src/resorts/<dir>/`)

| Path | Role | Present in |
|---|---|---|
| `config/resort-config.ts` | `ResortConfig`: identity, coordinates, elevations, `uiOverrides`, scheduling, providers, `dataQuirks` | all |
| `config/runtime-config.ts` | Env-overridable numeric/string config, commute endpoints, WRH station | all |
| `config/SUMMARY.md`, `config/AI_CONTEXT.md` | Resort background for the AI layer | all |
| `config/ai-boundary-config.ts` | AI guardrail boundaries | all except mt-baker |
| `coordinates/coordinates.ts` | Exported coordinate constants and preferred NWS station | all |
| `providers/index.ts` | Wires the `ResortProviders` contract (`src/core/resorts/types/index.ts:106-116`) | all |
| `providers/resort-status.ts`, `source-client.ts`, `source-parser.ts` | Resort-specific upstream adapter | per resort (Summit uses `summit-reportpal-*`) |
| `scheduling/scheduling-config.ts` | Hours, night window, peak window | all |
| `road/road-config.ts`, `road/alert-config.ts` | WSDOT pass ID and alert corridor | all |
| `road-cameras/road-cameras-config.ts` | WSDOT camera IDs or milepost groups | all |
| `cameras/camera-map.ts` (+ `webcams.ts` for Crystal) | Resort webcams | all |
| `snowfall/snow-report.ts`, `snowfall-provider.ts`, `snowfall-intervals-provider.ts` | Depth report, NOHRSC config, SNOTEL/WRH chain | all |
| `forecast/forecast-ui.ts` (+ `forecast.ts`, `noaa-elevation-forecast.ts` in Crystal) | Forecast link config | all |
| `weather/weather-context.ts` | Elevation labels for weather | all |
| `reddit/reddit-config.ts`, `style/reddit-flair-styles.ts` | Community tile | all |
| `style/theme.scss` | CSS custom properties | all |
| `assets/` | `config.ts` (PWA + uiTheme), android/ios icons, `resort.ico`, `header/` overlay, `body/seasonal-closure.jpg` | all |
| `cache/cache-clearing.ts` | Resort-owned cache clear hooks | stevens, crystal |

## Onboarding process (existing)

- **Sources:**
  - `design/modularity/resort-onboarding-playbook.md` (534 lines; checklist at :119-180)
  - worked examples `design/onboarding/summit-snoqualmie*.md`, `design/onboarding/mt-baker/*` (tech spec + implementation plan), `design/resorts/white-pass/onboarding`
- **Checklist summary** (`playbook :119-180`):
  1. Add the key to the `ResortKey` union. The playbook says `types.ts`; the real file is `types/index.ts`, plus `ALL_RESORT_KEYS`.
  2. Create the folder skeleton.
  3. Add `runtime-config.ts` and register it in `src/core/resorts/config/index.ts`.
  4. Write `SUMMARY.md`/`AI_CONTEXT.md` from official sources only.
  5. Add `resort-config.ts` and register it in `getResortConfig.ts`.
  6. Add provider wiring.
  7. Register about ten per-domain registries (cameras, road, road alerts, road cameras, weather, forecast UI, snowfall x2, reddit, style, scheduling).
  8. Add PWA assets and add the folder to `RESORT_WEB_APP_DIRS` in `src/core/server.ts:392-398`.
  9. Add a source adapter if needed.
  10. Run `type-check`, `build:light` and `test`.
  11. Publish the resort page and its SEO (checklist below).
- **Resort page and SEO (step 11):** each launched resort has its own page at `/<resortKey>`, built from config. Full checklist: `is-stevens-open/design/modularity/resort-onboarding-playbook.md`, Section 13 (added on branch `feat/resort-pages`, 2026-12-21).
  1. Fill the config fields that feed the page: `name` (`config/resort-config.ts`), `ui.resortHomepageUrl` (same file), the `commute.destination` lat and lon (`config/runtime-config.ts`), and `appName` as `"<Resort> Status"` (`assets/config.ts`). They feed the title, description, JSON-LD (name, location, official site link) and the home screen name.
  2. These come automatically once the key is allowed: the `/<resortKey>` page, title, description, canonical URL, JSON-LD, the first paint `h1` `<Resort> Status`, the "Other resorts" links on every other resort page, the sitemap entry and `lastmod`. `public/robots.txt` needs no change.
  3. Launch it: remove the key from `UNLAUNCHED_RESORT_KEYS` (`src/core/resorts/types/index.ts`) and add it to the production `ALLOWED_RESORT_KEYS` config var. Production pins that list, so a missing key gets no page and no sitemap entry.
  4. Add the key to the test lists that name launched keys: `LAUNCHED_KEYS` in `tests/resort-page-route.test.ts` and `PRODUCTION_KEYS` in `tests/resort-page-route-all-resorts.test.ts`.
  5. After the deploy: `curl` the new page and check the title, the `h1` and the JSON-LD; check the new link on the other resort pages and in `/sitemap.xml`; then in Google Search Console resubmit the sitemap and use "Request indexing" on the new URL; resubmit the sitemap in Bing Webmaster Tools; run the new URL in the Rich Results Test.
  6. Keep the rules: verdicts and summaries stay inside `data-nosnippet`; the `h1`, description and links stay outside it; no live status in JSON-LD, title or description; `robots.txt` allows AI search bots and blocks AI training crawlers.
- **Road alerts and power:** playbook :238-345. The tech spec must name the alert source, corridor, utility API, radius and customer threshold. With no power API, omit the provider; it fails open.
- **Cost of a new resort today:** about 20 files plus about 12 registry edits plus a server.ts edit. This is the main friction for a data-driven app.

## Carry into the app

- **The v3 `GET /api/v3/resorts/:key/config` should serialize:**
  - identity (key, name, shortName, appName, subtitle, elevation labels)
  - elevations in ft and m (fix the meters-in-`*Ft` naming)
  - hours, night and peak windows
  - commute origin label and usual travel
  - theme colors from `theme.scss` and `assets/config.ts` `uiTheme`
  - capability flags (`hasRoadCameras`, webcam provider and count, `hasPower`, `hasNight`, `hasPassReport`)
  - outbound links (status page, parking, WSDOT page)
- **Make keys and capabilities data, not code**, so the app never hardcodes "Baker has no cameras". Empty sections must be driven by capability flags plus kill switches.
- **Keep `RESORT_OVERRIDES`, `SEASON_OVER` and `RESORT_ALERT_*` semantics.** Move them from env vars (which restart the dyno) to the planned config/kill-switch store so they apply without a restart.
- **Sanitize `RESORT_ALERT_*` HTML** before sending it to the app, or define it as markdown/plain text in v3.
- **Fix or confirm before launch:**
  - Crystal night window (copied from Stevens)
  - Crystal and Summit road cameras ("temporary" milepost selection)
  - Summit YouTube IDs ("may change")
  - the unused per-resort peak windows
- **Resort photos, overlays and favicons:** provenance is not documented (see 09). Confirm usage rights before they ship in store builds.
