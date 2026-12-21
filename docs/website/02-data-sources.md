# 02 - Data sources, scheduler, and kill-switch map

Purpose: list every upstream the server calls, how fragile and how legally exposed each one is, and which UI section disappears if it is switched off.
The decided plan is "same sources as the website + server-side kill switches per source and per section". This doc proposes the switch IDs. Paths are relative to `is-stevens-open`. No credential values appear here; env var names only.

## Legend

| Column | Meaning |
|---|---|
| Fragility H/M/L | **H**: HTML/regex scrape, spoofed headers or token extraction. **M**: undocumented JSON or internal API. **L**: documented API. |
| Legal tier | **Official-public**: government or documented open API, no key. **Official-keyed**: documented API with our own key or OAuth client. **Tolerated-undocumented**: a JSON/feed the site serves publicly, used without auth and without spoofing. **Risky**: header spoofing, token extraction, HTML scraping, credentials of unclear provenance, or terms that likely forbid the use. |
| Kill switch | Proposed ID. `src.*` disables one upstream; `section.*` hides one UI section. **PROPOSAL** (nothing like this exists today). |

Shared TTL behavior:
- `getCacheTTL()` gives 5 min peak (08:00-10:00), 20 min active (03:00-23:30) and 12 h quiet (`src/scheduling/operating-windows.ts:65-89, 277-289`).
- Most fetchers use it through `getForecastCacheTTL()` or `getWSDOTCacheTTL()` (`src/core/cache.ts:55-78`).

## Source inventory

### Resort operations (lifts, terrain, snow depth)

| # | Source | Endpoint (no keys) | Auth | Method | Consumer | TTL / cadence | Fallback when failing | Frag. | Legal tier | Kill switch |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Vail page feed: lifts and terrain (Stevens) | GET `www.stevenspass.com/the-mountain/mountain-conditions/lift-and-terrain-status.aspx`, parse the last inline `FR.TerrainStatusFeed` (ResortId 17). Retired 2026-12-09: POST `cache.snow.com/api/TerrainApi/GetTerrainStatus` (failing: "There was a problem getting the terrain status report.") | none; honest UA `resortstatus/1.0 (+https://resortstatus.com)`, `Accept: text/html`, **no Origin/Referer** | Inline JSON in the resort page (server-rendered); string-aware extractor, no script execution | `src/resorts/stevens/providers/resort-status.ts`, `vail-source.ts`; shared `src/fetchers/resort/vail/{vail-page-client,vail-page-feed,vail-terrain}.ts` | Core cache `getCacheTTL`; timeout `TIMEOUT_STEVENS_PASS_MS` 15 s (covers the body read) | Returns a `status:"Error"` object naming the feed and reason (`missing`/`malformed`/`invalid`, or the HTTP status). **The error is cached over the last good value** (`src/core/status-service.ts:247-249`). | M (page layout) | Tolerated-undocumented (owner holds Vail authorization) | `src.vail-terrain` |
| 2 | Vail page feed: snow report (Stevens) | GET `www.stevenspass.com/the-mountain/mountain-conditions/weather-report.aspx`, parse `FR.snowReportData` (base depth, overnight/24 h/48 h). Retired 2026-12-09: GET `cache.snow.com/api/WeatherApi/GetWeather/stevenspass` ("Request Rejected") | none; honest UA, no Origin/Referer | Inline JSON in the resort page | `src/resorts/stevens/snowfall/snow-report.ts`; shared `src/fetchers/resort/vail/vail-snow-report.ts` | `getForecastCacheTTL` | Stale cache as `isStaleFallback`, **no age limit**, else null. Mid and peak depths are null (the page reports base only) | M | Tolerated-undocumented (owner holds Vail authorization) | `src.vail-snow-report` |
| 3 | mtnpowder feed (Crystal) | GET `mtnpowder.com/feed/v3.json?resortId[]=80` | `CRYSTAL_MOUNTAIN_REPORT_BEARER_TOKEN`, sent as **`bearer_token` query param** | Vendor JSON feed. Token provenance undocumented. | `src/resorts/crystal/providers/source-client.ts:5-6, 133-143` | `getForecastCacheTTL`; 15 s timeout | Stale with no age limit, else null; status becomes Error (:263-279) | M | Risky until the token's origin and permission are confirmed | `src.mtnpowder` |
| 4 | Summit reportpal | GET `www.summitatsnoqualmie.com/api/reportpal?resortName=ss&useReportPal=true` | none; UA `is-stevens-open/1.0` | Undocumented site API route | `src/resorts/summit-snoqualmie/providers/summit-reportpal-client.ts:11-12, 128-156` | Status: core cache. Snow report: `getForecastCacheTTL`. | Status becomes Error. Snow report: stale with no age limit (`snowfall/snow-report.ts:219-233`). | M | Tolerated-undocumented | `src.summit-reportpal` |
| 5 | White Pass HTML | GET `skiwhitepass.com/the-mountain/{hours-and-lifts,grooming-report,snow-report}`; **POST `skiwhitepass.com/!/nocache`** copying the site's own call | none | HTML scrape (regex, no DOM) | `src/resorts/white-pass/providers/source-client.ts:6-11, 151-171`; `source-parser.ts:56-188` | Per-page HTML cache `getForecastCacheTTL`; 10 s timeout | Stale HTML with no age limit (:97-104, 135-142, 222-229) | H | Risky | `src.whitepass-html` |
| 6 | Mt Baker HTML | GET `www.mtbaker.us/snow-report/` | none | HTML scrape (CSS-class regex) | `src/resorts/mt-baker/providers/source-client.ts:6-41`; `source-parser.ts:81-617` | `getForecastCacheTTL`; 10 s | Stale HTML with no age limit (:90-97) | H | Risky | `src.mtbaker-html` |

Router: a static `Record<ResortKey, fetcher>` with no fallback chain (`src/fetchers/resort/resort-status.ts:11-23`; `src/fetchers/snowfall/resort-snow-report.ts:11-23`).

### Roads (WSDOT) and commute

| # | Source | Endpoint | Auth | Method | Consumer | TTL / cadence | Fallback | Frag. | Legal tier | Kill switch |
|---|---|---|---|---|---|---|---|---|---|---|
| 7 | WSDOT MountainPassConditions | GET `wsdot.wa.gov/traffic/api/MountainPassConditions/MountainPassConditionsREST.svc/GetMountainPassConditionsAsJson` | `WSDOT_ACCESS_CODE` (query `AccessCode`, read once at module load) | Official API | `src/fetchers/road/conditions/wsdot/wsdot.ts:24, 108-144` | `getWSDOTCacheTTL`; `TIMEOUT_WSDOT_MS` 10 s | Error status cached (:532-542) | L | Official-keyed | `src.wsdot-pass` |
| 8 | WSDOT HighwayAlerts | GET `.../HighwayAlerts/HighwayAlertsREST.svc/SearchAlertsAsJson` by state route + time window | `WSDOT_ACCESS_CODE` | Official API | `src/fetchers/road-alerts/wsdot/wsdot-highway-alerts-fetcher.ts:20, 74-132` | Assessment cached with the WSDOT TTL (`status-service.ts:310-339`) | **Any failure returns `[]`, which reads as "no alerts"** (:109-132) | L | Official-keyed | `src.wsdot-alerts` |
| 9 | WSDOT HighwayCameras metadata | GET `.../HighwayCameras/HighwayCamerasREST.svc/GetCamerasAsJson` | `WSDOT_ACCESS_CODE` | Official API | `src/fetchers/road/cameras/wsdot/wsdot-cameras.ts:24, 345-349, 388-541` | `WSDOT_CAMERAS_METADATA_TTL_MS` 24 h; refreshed daily | Serves old metadata | L | Official-keyed | `src.wsdot-cameras` |
| 10 | WSDOT camera images (health + proxy) | `ImageURL` hosts taken from the metadata (allowlist) | none | Image fetch | `wsdot-cameras.ts:633-666` (probe), `:1007+` (proxy) | Probe each 20-min cycle; image fresh 60 s, stale 5 min; max 2 MB | Stale image up to 5 min; DOWN after 3 failures | L | Official-public | `src.wsdot-camera-images` |
| 11 | WSDOT TravelTimes | GET `.../TravelTimes/TravelTimesREST.svc/GetTravelTimeAsJson?TravelTimeID=` | `WSDOT_ACCESS_CODE`; IDs from **global** `WSDOT_TRAVEL_TIME_ID_EASTBOUND/_WESTBOUND` | Official API | `src/core/commute.ts:27-28, 662-690` | Only when Google fails | Unavailable when no ID. **All resorts share one route ID** (:662-669). | L | Official-keyed | `src.wsdot-traveltimes` |
| 12 | Google Routes | POST `routes.googleapis.com/directions/v2:computeRoutes`; FieldMask `routes.duration,routes.staticDuration,routes.distanceMeters,fallbackInfo` | `GOOGLE_MAPS_API_KEY` (header `X-Goog-Api-Key`) | Official paid API | `src/core/commute.ts:25-26, 552-573` | `COMMUTE_REFRESH_MINUTES` default 30, morning 15. Skipped in quiet hours or when road/resort is closed (:400-439). Only the active direction is refreshed; cutover at `COMMUTE_DIRECTION_CUTOVER_HOUR` 13. | Last good kept for `COMMUTE_CACHE_GRACE_MINUTES` 180. Daily cap `COMMUTE_GOOGLE_MAX_REQUESTS_PER_DAY` 10000, in memory, global, **reset on restart** (:235-254, 460-480). | L | Official-keyed (billable) | `src.google-routes` |

### Weather, forecast, alerts

| # | Source | Endpoint | Auth | Method | Consumer | TTL / cadence | Fallback | Frag. | Legal tier | Kill switch |
|---|---|---|---|---|---|---|---|---|---|---|
| 13 | NWS points / stations / latest observation / forecast | `api.weather.gov/points/{lat},{lon}`, `/stations`, `/stations/{id}/observations/latest` | none; UA = legacy site name + owner contact email | Official API | `src/fetchers/forecast/noaa/noaa.ts:40-42, 421, 445-600, 653` | Points 7 d, stations 12 h, observation 15 min, forecast 60 min (`config.ts:583-619`). ETag/304; 3 retries. | Expired cache of any age. **The failure throttle is module-global across resorts** (`noaa.ts:129, 240-258`). | L | Official-public | `src.nws-forecast` |
| 14 | NWS gridpoints (7-day elevation) | points, then `forecastGridData` | none | Official API | `src/fetchers/forecast/noaa/noaa-elevation-forecast.ts:47, 906-940` | max(forecast TTL, 6 h); at most 5 refreshes per PT day | Stale when the budget is spent or a fetch fails | L | Official-public | `src.nws-gridpoints` |
| 15 | Open-Meteo | `api.open-meteo.com/v1/forecast` (hourly temp, snowfall, precip, apparent temp, weathercode) | none | Open API | `src/fetchers/forecast/meteo/open-meteo-elevation.ts:17-113`; `src/services/elevation-forecast/service.ts:36, 67-100` | 30 min | null. Gap-fill only, except Mt Baker where it is primary. | L | Official-public. **Verify licence:** the free tier is non-commercial; a store app with donation links may need the paid plan. | `src.open-meteo` |
| 16 | NWS alerts | `api.weather.gov/alerts/active?point={lat},{lon}` | none | Official API | `src/fetchers/forecast/nws/nws-alerts.ts:22-26, 194-296` | `NWS_ALERTS_CACHE_TTL_MS` 20 min; throttle `MIN_API_CALL_INTERVAL_MS` 5 min | Same-day stale only. The fetch itself has no timeout (relies on a 3 s race). | L | Official-public | `src.nws-alerts` |
| 17 | OpenSnow via Vail | POST `cache.snow.com/api/weatherapi/GetOpenSnowWeatherForecast` x3 (base/mid/peak) | none; **spoofs `Origin: https://www.stevenspass.com` for every resort** | Undocumented JSON, OpenSnow-branded data | `src/fetchers/forecast/opensnow/snow-forecast.ts:14-15, 163-191`; used by Stevens, Summit, White Pass, Mt Baker | Daily cache keyed by PT date, refreshed after `getForecastCacheTTL` | Same-day stale only, else null (:614-633) | H | Risky (still the last faked `Origin` on a Vail call after 2026-12-09; a follow-up plan moves the forecast off it) | `src.opensnow` |
| 18 | Crystal forecast | same mtnpowder fetch as #3 | as #3 | as #3 | `src/resorts/crystal/forecast/forecast.ts:78-81` | as #3 | as #3 | M | as #3 | `src.mtnpowder` |

### Snowfall analytics

| # | Source | Endpoint | Auth | Method | Consumer | TTL / cadence | Fallback | Frag. | Legal tier | Kill switch |
|---|---|---|---|---|---|---|---|---|---|---|
| 19 | NOHRSC SFAv2 72 h | GET dir listing `www.nohrsc.noaa.gov/snowfall/data/YYYYMM/`, regex `sfav2_CONUS_72h_\d{10}\.tif`, then a GeoTIFF download | none | Official public file; regex over the directory listing | `src/fetchers/snowfall/nohrsc/nohrsc.ts:44-48, 158-397` | `NOHRSC_CACHE_TTL_MS` 6 h; forced daily 03:00 PT | Stale, no limit | M | Official-public | `src.nohrsc` |
| 20 | NWS WRH timeseries + Synoptic | GET `www.weather.gov/wrh/timeseries?...` (HTML table). If no rows: fetch `www.weather.gov/source/wrh/apiKey.js`, regex out `mesoToken`, then GET `api.synopticdata.com/v2/stations/timeseries?...&token=` | **Token extracted from weather.gov JS**; spoofs `Origin: https://www.weather.gov` + Referer | HTML scrape + token extraction | `src/fetchers/snowfall/nws-wrh/nws-wrh-timeseries.ts:10-17, 385, 456-558, 950-955` | 20 min; hard stale 2 h | Stale up to 2 h, then the next source. **The token-bearing URL is logged on HTTP error** (:518, 1064). | H | Risky | `src.wrh-synoptic` |
| 21 | USDA NRCS SNOTEL | GET `wcc.sc.egov.usda.gov/reportGenerator/view_csv/customSingleStationReport/hourly/{id}:WA:SNTL/...` | none | Official public CSV | `src/fetchers/snowfall/snotel/snotel-timeseries.ts:18-22, 81-86, 334-343` | 20 min; hard stale 2 h | Fall through to the next source | L | Official-public | `src.snotel` |

Recent-snow chain (primary, then fallback; `src/fetchers/snowfall/recent-snowfall.ts:61-75`):

| Resort | Primary | Fallback |
|---|---|---|
| Stevens | SNOTEL 791 | WRH STS48 |
| Crystal | SNOTEL 817 | WRH GRN62 |
| Summit | SNOTEL 899 | WRH SNO30 |
| White Pass | SNOTEL 863 | WRH TWHIT |
| Mt Baker | WRH MTB42 | SNOTEL 909 |

### Cameras, power, community, AI

| # | Source | Endpoint | Auth | Method | Consumer | TTL / cadence | Fallback | Frag. | Legal tier | Kill switch |
|---|---|---|---|---|---|---|---|---|---|---|
| 22 | Brownrice webcams (Stevens, White Pass; wired for Baker but its map is empty) | HLS `streamer8.brownrice.com/<id>/<id>.stream/main_playlist.m3u8` over https, **then plain http**; viewer count `player.brownrice.com/cam-control/camera-viewers.php` | none | Undocumented stream probe | `src/fetchers/road/cameras/brownrice/webcams.ts:16-17, 28-31, 78-160` | `WEBCAM_CACHE_TTL_MS` 5 min; 5 s timeout | Offline flags; "likely power outage" heuristic when all are offline | M | Tolerated-undocumented | `src.brownrice` |
| 23 | Verkada (Crystal) | GET `vauth.command.verkada.com/__v/crystal-mountain-resort/embed/html/<camId>/` (redirect manual) | none | Embed reachability check | `src/resorts/crystal/cameras/webcams.ts:16-52` | 5 min | Offline | M | Tolerated-undocumented | `src.verkada` |
| 24 | YouTube (Summit) | Client-side iframe embed only; no server fetch | none | Official embed | `src/resorts/summit-snoqualmie/cameras/camera-map.ts:7-15`; CSP `frameSrc` (`src/core/server.ts:254`) | n/a | n/a | M (IDs change) | Official-public (embed ToS) | `src.youtube-embeds` |
| 25 | Chelan County PUD (Stevens) | GET `services1.arcgis.com/.../Outages_view/FeatureServer/0/query` (server-side 5 mi buffer) | none | Public ArcGIS layer | `src/fetchers/infrastructure/power/chelan-pud/chelan-pud-fetcher.ts:10-41` | Fixed 5 min (`src/core/cache.ts:294-327`) | UNKNOWN (cached) | M | Official-public (no ToS reviewed) | `src.chelan-pud` |
| 26 | PSE (Crystal, Summit) | GET `www.pse.com/api/sitecore/OutageMap/GetOutagesForAnonymousUser` (all outages, haversine filter) | none | Undocumented site endpoint | `src/fetchers/infrastructure/power/pse/pse-fetcher.ts:8-43` | 5 min | UNKNOWN | M | Tolerated-undocumented | `src.pse` |
| 27 | Reddit | POST `www.reddit.com/api/v1/access_token` (refresh grant), GET `oauth.reddit.com/r/{sub}/new` | `REDDIT_CLIENT_ID`, `REDDIT_CLIENT_SECRET`, `REDDIT_REFRESH_TOKEN`, `REDDIT_USER_AGENT` | Official OAuth API | `src/fetchers/community/reddit/reddit-token.ts:20-79`; `reddit.ts:263-351` | 20 min per resort; token cached until expiry minus 60 s; blocked-user sync 24 h | Cached within TTL, else `fetch_failed`. Gated by `REDDIT_TILE_ENABLED` (**default false**). | L | Official-keyed. **Verify Reddit Data API terms** for display in a commercial/store app. | `src.reddit` |
| 28 | Anthropic (advisor narrative) | SDK `messages.create`, model `AI_SUMMARY_MODEL` (default `claude-haiku-4-5-20251001`) | `ANTHROPIC_API_KEY` | Official paid API | `src/services/ai-summary/ai-summary-provider.ts:5-108`; `config.ts:1178-1206` | Only near 06:00, 08:00, 10:00 and 16:30 local (±10 min); dedupe by content hash; last-known-good for the same day (`ai-summary-service.ts:32-180`) | null; rules-only result | L | Official-keyed (billable) | `src.anthropic` |

AI flags: `AI_SUMMARY_ENABLED` (default false) and `AI_SUMMARY_SHADOW_MODE` (default **true**: the API is called and logged but not shown) (`src/core/config.ts:1183-1189`).

### Roads and cameras (DriveBC, Whistler Blackcomb)

| # | Source | Endpoint | Auth | Method | Consumer | TTL / cadence | Fallback | Frag. | Legal tier | Kill switch |
|---|---|---|---|---|---|---|---|---|---|---|
| 29 | DriveBC Open511 events (road status and alerts) | GET `api.open511.gov.bc.ca/events?format=json&status=ACTIVE&bbox=...` (corridor North Vancouver to Whistler; Hwy 99 and the Hwy 1 stretch to Horseshoe Bay, filtered by geometry and wording client-side) | none; honest UA `resortstatus/1.0 (+https://resortstatus.com)` | Official open data, documented JSON | `src/fetchers/road/conditions/drivebc/` (Whistler only; `roadProviderKey` `drivebc`) | Client cache 2 min fresh (`DRIVEBC_EVENTS_FRESH_TTL_MS`), last good served stale up to 40 min on failure (`DRIVEBC_EVENTS_STALE_TTL_MS`); single-flight; back-off `DRIVEBC_ERROR_BACKOFF_MS` (5xx/timeout) and `DRIVEBC_RATE_LIMIT_BACKOFF_MS` (429); then the shared road cache TTL | Failure gives road status "Error" ("DriveBC Open511 request failed") and the advisor says "Road status is missing"; a dead feed shows after the next road refresh (road cache 5 min peak, 20 min active, 12 h quiet) | L | Official-public (OGL-BC) | `DRIVEBC_ENABLED` (code default on; exists today, unlike most IDs here) |
| 30 | DriveBC camera images (6 cameras, static metadata, image proxy) | GET `www.drivebc.ca/images/{id}.jpg` through the server image proxy (numeric id whitelist, redirects not followed, `Expires` freshness) | none; honest UA | Image fetch | `src/fetchers/road/cameras/drivebc/drivebc-road-cameras.ts` | Image cache 60 s fresh, 5 min stale-serve, single-flight; image older than 60 min shown STALE (`DRIVEBC_CAMERAS_STALE_MS`); HEAD health probe every 10 min (`DRIVEBC_CAMERAS_HEALTH_INTERVAL_MS`), skipped during the Open511 429 back-off | Stale or offline per camera; section hidden when disabled | M | Official-public with the OGL-BC dataset. **Image terms [I]:** whether OGL-BC covers the JPEGs themselves is unconfirmed; cameras ship enabled | `DRIVEBC_CAMERAS_ENABLED` (code default on; exists today) |

### Canada weather (ECCC, BC ASWS; Whistler Blackcomb)

All six share one honest-UA client (`src/fetchers/canada-weather-http.ts`): kill switch via `DISABLED_SOURCE_IDS` (comma-separated, unknown ids warn), a source back-off after 3 consecutive network failures or on 429/5xx/403 (capped at 60 min; 403 holds 60 min), request counters per source, and a hard host cap `ECCC_GEOMET_DAILY_REQUEST_BUDGET` 1800/day per process on `geo.weather.gc.ca` (GeoMet plus RDPA). Timeouts: `TIMEOUT_ECCC_GEOMET_MS` 60 s for GeoMet, `TIMEOUT_ECCC_MS` 30 s for the others. GeoMet concurrency `ECCC_GEOMET_CONCURRENCY` 2 (clamp 1-4).

| # | Source | Endpoint | Auth | Method | Consumer | TTL / cadence | Fallback | Frag. | Legal tier | Kill switch |
|---|---|---|---|---|---|---|---|---|---|---|
| 31 | ECCC GeoMet WCS (HRDPS, RDPS, GDPS grids for the 7-day Base/Mid/Peak forecast) | GET `geo.weather.gc.ca/geomet` (`ECCC_GEOMET_BASE_URL`): WMS GetCapabilities for the latest run, WCS GetCoverage per point/layer | none; honest UA | Official open data (GeoTIFF samples) | `src/fetchers/forecast/eccc/{geomet-capabilities,geomet-coverage,geomet-layers,eccc-forecast-build,eccc-forecast-job,eccc-forecast-store}.ts` | Background job tick 10 min; builds only on a new model run, re-check at least 30 min apart and at most 6 h stale. Run cadence/horizon: HRDPS 6 h/48 h, RDPS 6 h/84 h, GDPS 12 h/168 h, publication delay assumed 3 h. Retry back-off 30/60/120/240 min, plus up to 6 progress retries. Per-request retry 5 s then 15 s. Timeout 60 s | In-memory store plus snapshot file (`ECCC_SNAPSHOT_DIR`), reloaded on restart without a rebuild. Budget or back-off: serve the stored forecast. RDPS currently blocked (ruling B6); GDPS fills | M (large rasters, slow under load) | Official-public | `src.eccc-geomet` |
| 32 | ECCC SWOB (Nesters, Callaghan observations) | GET `api.weather.gc.ca/collections/swob-realtime/items?f=json&limit=1&sortby=-date_tm-value&...` | none; honest UA | Official OGC API, JSON | `src/fetchers/forecast/eccc/{swob,eccc-weather-station}.ts` | 10 min cache; observation stale after `OBSERVATION_STALE_THRESHOLD_MS` 2 h; Callaghan wind used only if at most 2 h old. Timeout 30 s | Returns null (no stale reuse); base location "Unavailable" when Nesters is down or stale (ruling B8) | L | Official-public | `src.eccc-swob` |
| 33 | ECCC citypage weather (text forecast, hourly conditions) | GET `api.weather.gc.ca/collections/citypageweather-realtime/items/{id}?f=json` | none; honest UA | Official OGC API, JSON | `src/fetchers/forecast/eccc/citypage.ts` | 30 min cache; hourly condition matched within 90 min and at most 2 h old. Timeout 30 s | Failures return null and are not cached | L | Official-public | `src.eccc-citypage` |
| 34 | ECCC weather alerts | GET `api.weather.gc.ca/collections/weather-alerts/items?f=json&bbox=...` | none; honest UA | Official OGC API, JSON | `src/fetchers/forecast/eccc/eccc-alerts.ts` | 10 min cache. Timeout 30 s | Stale same-day entry, else none | L | Official-public | `src.eccc-alerts` |
| 35 | BC ASWS snow depth (Callaghan 3A20P pillow) | GET `www.env.gov.bc.ca/wsd/data_searches/snow/asws/data/SD.csv` | none; honest UA | Official open data CSV (about 927 KB, changes hourly) | `src/fetchers/snowfall/bc-asws/asws-snow-depth.ts`; `src/fetchers/snowfall/weather-ca/weather-ca-snowfall.ts` | 60 min cache; latest reading must be at most 12 h old; baseline tolerance 2 h. Timeout 30 s | `If-Modified-Since` revalidation (304 keeps the series); on failure the cached series is used while its latest reading is at most 12 h old, else the station value is hidden | M (CSV layout) | Official-public (OGL-BC) | `src.bc-asws` |
| 36 | ECCC RDPA 24 h precipitation (context only, never snow) | GET `geo.weather.gc.ca/geomet?service=WMS&version=1.3.0&request=GetFeatureInfo...` (layer `RDPA.24F_PR`) | none; honest UA | Official open data, WMS point query | `src/fetchers/snowfall/eccc-rdpa/rdpa-24h.ts` | 6 h cache. Counts against the GeoMet host cap. Timeout 30 s (non-GeoMet source id) | Returns null (RDPA context hidden) | L | Official-public | `src.eccc-rdpa` |

Attribution shown with this data (copied from the code, `src/resorts/whistler-blackcomb/config/resort-config.ts` `roadDataAttribution` and `drivebc-road-cameras.ts` `ATTRIBUTION_TEXT`; licence link `DRIVEBC_OGL_LICENCE_URL` = `https://www2.gov.bc.ca/gov/content/data/open-data/open-government-licence-bc`):
- Road modal: "Road events: DriveBC / BC Ministry of Transportation and Transit. Contains information licensed under the Open Government Licence – British Columbia." with links to DriveBC (`https://www.drivebc.ca/`) and "Open Government Licence – BC".
- Road camera grid: "Cameras: DriveBC / BC Ministry of Transportation and Transit. Contains information licensed under the Open Government Licence – British Columbia." with the same two links.
- The site footer line is owned by Plan B, not this doc.

## Scheduler details

| Job | When | Code |
|---|---|---|
| Unified refresh | Slots on a fixed grid from 03:00 local: every 20 min, every 5 min inside the peak, none after 23:30 except one refresh at 00:05 local (status and recent snow only, no decider, AI, commute or camera step). Delay computed by `getNextRefreshInfo`. | `src/scheduling/background-scheduler.ts:174-188`; `operating-windows.ts:346-408` |
| Clock source | **Only `getResortConfig(allowed[0]).scheduling`.** Per-resort peaks (White Pass 07:30, Baker 07:00) are ignored on the server; only the browser reads them via `window.RESORT_SCHEDULING_CONFIG`. | `background-scheduler.ts:85, 175-178`; `src/core/resorts/scheduling/resort-scheduling-config.ts:48-64` |
| Per-cycle order (each resort in parallel) | 1. `getStatus(force=true)` (road, resort, alerts, power, weather, forecast, snow report, NWS alerts, cached webcam health, Reddit). 2. Recent snow intervals. 3. Advisor (+ AI). 4. Commute. 5. WSDOT camera health. | `background-scheduler.ts:106-165` |
| NWS points | every `NWS_POINTS_REFRESH_INTERVAL_MS` (6 d) | :198-210 |
| NWS stations | every 11 h | :216-228 |
| WSDOT camera metadata | every `WSDOT_CAMERAS_METADATA_REFRESH_MS` (24 h) | :234-251 |
| NOHRSC + advisor | daily 03:00 in the first resort's timezone | :290-329 |
| Initial population | after `INITIAL_REFRESH_DELAY_MS` (5 s): NWS points/stations, then all caches, then camera metadata | :343-412 |
| Seasonal skip | `SEASON_OVER` resorts are skipped; jobs stop if every resort is closed | :75-82, 107-111 |

Status-call timeouts and races inside `getStatus` (`src/core/status-service.ts`):

| Field | Timeout |
|---|---|
| road, resort | Awaited, blocking |
| road alerts | Raced at `TIMEOUT_WSDOT_MS` 10 s (:310-339) |
| power | Awaited, try/catch, no race (:344-353) |
| weather station, elevation forecast | `TIMEOUT_NOAA_MS` 5 s (:391-443) |
| resort forecast | `TIMEOUT_STEVENS_FORECAST_MS` 3 s (:451-478) |
| snow report | Not raced (:459-494) |
| NWS alerts | 3 s (:505-525) |
| recent snow | 3 s (:546-573) |
| Reddit | Borrows the 3 s NWS-alert timeout (:118-152) |

Operating windows (used for status evaluation, not polling): see 01 per resort. Before `operatingHours.start` the status is PENDING, inside the window EVALUATING, after it CLOSED (`operating-windows.ts:197-213`).

## UI section to source dependency (kill-switch impact)

| Section (proposed `section.*`) | StatusResponse field or endpoint | Sources | Website renderer |
|---|---|---|---|
| `section.status-hero` (never killable; degrades to UNKNOWN) | `status`, `messages`, `resortSeasonStatus`, `resortOperatingStatus*` | #1/#3/#4/#5/#6 + #7 | `public/app.js`; `src/helpers/ui-status/` |
| `section.lifts` | `sourceChecks[].liftNamesByStatus`, `operationsData` | #1, #3, #4, #5, #6 | `src/helpers/ui-tiles/lifts.ts`, `operations.ts`, `at-glance-lifts.ts` |
| `section.road` | `sourceChecks[road]` (eastbound/westbound) | #7 (WA), #29 (Whistler). Baker has no pass, so alerts only. | `ui-tiles/road-details.ts` |
| `section.road-alerts` | `roadAlertAssessment` | #8, #29 | `src/helpers/ui-road/road-alert-helpers.ts` |
| `section.road-cameras` | `GET /api/v2/road-cameras` + image proxy | #9, #10, #30 | `ui-tiles/cameras.ts` |
| `section.webcams` | `webcamHealth`, `window.RESORT_CAMERAS` | #22, #23, #24 | `ui-tiles/cameras.ts` |
| `section.weather-now` | `weatherStation` | #13 | `ui-tiles/at-glance-weather.ts`, `forecast-detail.ts` |
| `section.forecast-7day` | `elevationForecast7Day` | #14, #15 | `ui-tiles/elevation-forecast.ts` |
| `section.resort-forecast` | `resortForecast`, `resortSnowReport` (depths) | #17 or #18, #2/#3/#4/#5/#6 | `ui-tiles/recent-snow-modal.ts` |
| `section.recent-snow` | `recentSnowIntervals`, `recentSnowfall72h` | #19, #20, #21 | `ui-tiles/at-glance-recent-snow.ts`, `recent-snow-modal.ts` |
| `section.weather-alerts` | `weatherAlerts` | #16 | `ui-tiles/alerts.ts` |
| `section.power` | `powerStatus` | #25, #26 | notices / advisor |
| `section.reddit` | `communityReportsReddit` | #27 | `ui-tiles/reddit.ts` |
| `section.commute` | `GET /api/v2/commute` | #12, #11 | `ui-tiles/commute.ts` |
| `section.advisor` | `GET /api/v2/advice` | All of the above, as inputs | `ui-tiles/at-glance-sisosig.ts`, `src/helpers/ui-advisor/` |
| `section.ai-narrative` | `AdvisorResult.ai*` | #28 | `src/helpers/ui-advisor/` |

Kill-switch semantics to implement (**PROPOSAL**):
- `src.X` off: the fetcher is not called, and dependent fields return `null` with an explicit `disabledReason: "source_disabled"`, never a stale or fabricated value.
- `section.Y` off: the field is omitted and `config.sections.Y = false` is returned so the app hides the card.
- Advisor inputs from a disabled source must be treated as "missing" (cap confidence), not as "normal".
- Takedown order of preference if a resort complains: their `src.*` (e.g. `src.vail-terrain`), then `section.lifts` for that resort only. So switches must be scoped per resort and per source: `{ resortKey?, id }`.

## Carry into the app

- **Highest legal and fragility exposure:** `src.opensnow` (Origin spoofing; `src.vail-terrain` no longer spoofs since 2026-12-09), `src.wrh-synoptic` (token extraction), `src.whitepass-html`, `src.mtbaker-html`, `src.mtnpowder` (token provenance). Ship these behind default-on, remotely switchable flags from day one.
- **Fix before relying on server data for push alerts:**
  - Error results overwrite good cache (`status-service.ts:247-249`).
  - WSDOT alert failure looks like "no alerts".
  - Many snow-report caches have no hard-stale limit.
  - Push alerts need a source freshness gate, not just a value.
- **Persist the commute daily-cap counter and provider state.** In-memory reset on restart risks overspend.
- **Per-resort scheduling:** to honor Baker 07:00 and White Pass 07:30 morning freshness, run the morning-of comparison refresh per resort.
- **Expose `sourceChecks` and fetch timestamps per section in v3** so the app can show staleness honestly.
- **Recheck licences** before store launch: Open-Meteo (free tier non-commercial), Reddit Data API, YouTube embed policy.
