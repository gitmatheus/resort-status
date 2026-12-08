# 03 - Data model and HTTP API

Purpose: the contract the website uses today (types, endpoints, dev hooks, injected config) and the gaps the app hits. It ends with a **PROPOSAL** sketch for `/api/v3`.
Types are trimmed to fields; `?` = optional. Paths are relative to `is-stevens-open`. Several requested names do not exist under that name; the real name is given.

## Core types

### Status enums (`src/core/types.ts`)

| Type | Values | Line |
|---|---|---|
| `Status` | `CLOSED`, `OPEN_NO_SNOW`, `OPEN`, `ROAD_PARTIAL_RESORT_OPEN`, `UNKNOWN` | :12 |
| `ResortSeasonStatus` | `OPEN`, `CLOSED`, `SEASON_OVER`, `UNKNOWN` | :20 |
| `ResortOperatingStatus` | `OPERATING`, `NOT_OPERATING`, `UNKNOWN` | :22 |
| `ResortOperatingStatusReason` | `OPERATING`, `NO_LIFTS_OPEN`, `TERRAIN_ZERO`, `MISSING_LIFTS`, `MISSING_TERRAIN`, `DATA_STALE`, `OUTSIDE_HOURS`, `FORCED_CLOSED`, `PENDING_HOURS` | :24 |
| `STATUS_MESSAGES` | `Record<Status, string[]>`. Display strings, including literal emoji circles. | :560 |

### StatusResponse (`src/core/types.ts:429`)

The payload of `GET /api/v2/status`. The v2 route adds `resortKey` and `resolvedBy` on top (`src/routes/statusRoute.ts:130-136`).

```ts
StatusResponse {
  status: Status; message: string /*deprecated*/; messages: string[];
  resortSeasonStatus: ResortSeasonStatus; resortSeasonStatusOverrideActive: boolean; isSeasonalClosure?: boolean;
  resortOperatingStatusToday: ResortOperatingStatus; resortOperatingStatusEvaluated: boolean;
  resortOperatingStatusReason?: ResortOperatingStatusReason;
  lastUpdated: Date; sourceChecks: SourceCheck[];
  weatherStation?: WeatherStationData; elevationForecast7Day?: ElevationForecast7Day;
  resortForecast?: SnowForecast|null; resortSnowReport?: ResortSnowReport|null;
  recentSnowIntervals?: RecentSnowIntervals|null; recentSnowfall72h?: NohrscSnowfall72h|null;
  weatherAlerts?: WeatherAlertsResult|null; webcamHealth?: WebcamHealthCheck|null;
  roadAlertAssessment?: ProcessedRoadAlertAssessment|null; communityReportsReddit?: RedditPostsResult|null;
  powerStatus?: PowerStatusResult|null; customGeneralMessage?: string; manualResortAlert?: string;
  resortProviders?: { resortKey: string; providersName?: string };
}
```

### SourceCheck (`src/core/types.ts:129`)

Built in `src/core/resolver.ts:147-193`: road at :150, resort at :169.

```ts
SourceCheck {
  source; timestamp: Date; success: boolean; error?; status?; details?;
  eastbound?/westbound?: { isOpen: boolean; status?; details? };
  temperature?; elevation?; weather?; conditions?;
  liftsOpen?; liftsScheduled?; liftsOnHold?; liftsClosed?; liftsTotal?; trailsOpen?; trailsTotal?; terrainPercent?;
  liftNamesByStatus?: { Open: LiftInfo[]; Scheduled: LiftInfo[]; "On-Hold": LiftInfo[]; Closed: LiftInfo[] };
  operationsData?: ResortOperationsData;
}
```

### Road and resort

| Type | Fields | Location |
|---|---|---|
| `RoadStatus` | `isOpen`; `lastChecked`; `source: "wsdot"`; `error?`; `status?`; `details?`; `eastbound?`/`westbound?` `{isOpen, status?, details?}`; `temperature?`; `elevation? {feet, meters}`; `weather?`; `conditions?` | `src/core/types.ts:35` |
| `ResortStatus` | `isOpen`; `lastChecked`; `source: ResortKey`; `error?`; `status?`; lift counts (open/scheduled/onHold/closed/total); `trailsOpen?`; `trailsTotal?`; `terrainPercent?`; `liftNamesByStatus?`; `operationsData?` | `src/core/types.ts:105` |
| `LiftInfo` | `name`, `type`, `capacity: number\|null`. There is no `LiftStatus` type. | `types.ts:62` |
| `ResortOperationsData` | `source`, `generatedAt`, `lifts: ResortLiftDetails[]`, `trails: ResortTrailDetails[]`, `groomingActive?`, `snowMakingActive?`, `groomedTrailsCount?`, `trailsMakingSnowCount?`, `alerts?: string[]` | `types.ts:93` (lift :68, trail :75) |

### Weather and forecast

| Type | Fields | Location |
|---|---|---|
| `WeatherStationData` (not "WeatherStation") | `current? {stationId, stationName, lat, lon, elevFt? (deprecated), elevation?, tempF, tempC, windSpeed?, windDirection?, humidity?, timestamp, isStale}`; `forecast? {periods[] {name, startTime, endTime, temperature, temperatureUnit, tempF?, tempC?, shortForecast, detailedForecast, windSpeed?, windDirection?, icon?, isDaytime?}}`; `freezingLevel?`; `lastChecked`; `error?` | `types.ts:169` |
| `ElevationForecast7Day` | `fetchedAt`, `lastChecked`, `isFresh`, `isStaleFallback`, `source: "NOAA_NWS_GRIDPOINTS"`, `points {base, mid, upper: {lat, lon}}`, `days[] {datePt, base, mid, upper: ElevationDay}`, `detailsByDateAndElevation?: Record<date, Record<ElevationKey, ElevationDetails>>` | `types.ts:262` |
| `ElevationDay` | `snowIn`, `liquidPrecipIn`, `tempMaxF`, `tempMinF`, `chillMinF` | `types.ts:207` |
| `ElevationDetails` | `summary`/`expanded` `{columns, rows}`; `meta.sourceName: "NOAA" \| "NOAA+Open-Meteo" \| "Open-Meteo"` | `types.ts:244` |
| `SnowForecast` (not "ResortForecast") | `fetchedAt`, `isFresh`, `isStaleFallback`, `source`, `locations[] {key: base\|mid\|peak, label, elevationFeet, elevationMeters, altitudeBand, currentTempF, highTempF, lowTempF, weatherShortDescription, windDirection, windSpeedMph, snowDepth {inches, centimeters}\|null, asOf?}` | `src/fetchers/forecast/opensnow/snow-forecast.ts:92-115` |
| `WeatherAlertsResult` | `source: "NWS"`, `sourceUrl`, `point`, `fetchedAt`, `isFresh`, `isStaleSameDayFallback`, `alerts: WeatherAlert[]` (`id`, `event`, `headline?`, `severity?`, `urgency?`, `certainty?`, `areaDesc?`, `onset?`, `expires?`, `ends?`, `webUrl?`, ...) | `types.ts:288, 306` |

### Snow

| Type | Fields | Location |
|---|---|---|
| `ResortSnowReport` | `fetchedAt`, `isFresh`, `isStaleFallback`, `source`, `depths {base, mid, peak: {inches, centimeters}\|null}`, `depthLabels?`, `recentSnowfall? {newSnowIn, snow24hIn, snow48hIn}`, `topBanner?`, `resortSummary?`, `travelAdvisory?`, `reportDateTime?` | `src/fetchers/snowfall/resort-snow-report-types.ts:1-12` |
| `RecentSnowIntervals` | `last1h`/`last6h`/`last24h` `{inches, centimeters}`, `asOfIso`, `station {id, name?, elevationFeet?, lat?, lon?, provider?}`, `seriesHourly[] {timeIso, snowDepthInches?, snowInterval{1,3,6,24}hInches?}`, `isStaleFallback`, `fetchedAtIso`, `source: "INTERVAL_TIMESERIES"` | `src/core/resorts/snowfall/types.ts:18-32` |
| `NohrscSnowfall72h` | `analysisEndTimeUtc`, `fileUrl`, `cycleHourUtc`, `base/mid/upperSnowfallIn`, `midPoint?`, `fetchedAt`, `isFresh`, `isStaleFallback` | `types.ts:379` |

### Alerts, power, cameras, community

| Type | Fields | Location |
|---|---|---|
| `NormalizedRoadAlert` | `id`, `sourceAlertId`, `source: "wsdot-highway-alerts-rest"\|"wsdot-arcgis-road-alerts"`, `headline`, `extendedDescription`, `severity: closure\|restriction\|advisory\|delay\|weather\|incident\|construction\|unknown`, `roadClosed`, `location {roadName, direction, start/endMilepost, start/endDescription}`, `priority`, `region`, `county`, `eventCategory`, `eventStatus`, `startTime`, `endTime`, `lastUpdatedTime`, `sourceUrl` | `src/core/road-alerts/types.ts:7-39` |
| `ProcessedRoadAlertAssessment` | `fetchedAt`, `relevantActiveAlerts[]`, `relevantRecentAlerts[]`, `hasActiveClosure`, `hasActiveMajorDisruption`, `hasRecentClosure`, `hasRecentMajorDisruption`, `downgradeLevel: none\|minor\|moderate\|major`, `userNotice`, `advisorNotice` | `road-alerts/types.ts:79-82` |
| `PowerStatusResult` | `status: NORMAL\|PARTIAL_DISRUPTION\|CONFIRMED_OUTAGE\|UNKNOWN`, `outageCount`, `totalCustomersAffected`, `nearestOutageDistanceMi`, `source`, `fetchedAt`, `outages[] {incidentId, startTime, estimatedRestoreTime, cause, customersAffected, status, distanceFromResortMi}` | `src/fetchers/infrastructure/power/power-status-normalizer.ts:4-16` |
| `WebcamHealthCheck` | `totalCameras`, `onlineCameras`, `offlineCameras`, `cameras[] {cameraId, cameraName, isOnline, lastChecked, responseTime?, viewers?, error?}`, `lastChecked`, `allOfflineSimultaneously`, `likelyPowerOutage`, `likelyServiceIssue` | `src/fetchers/road/cameras/brownrice/webcams.ts:34-44` |
| `WsdotCamera` (alias `RoadCamera`) | `cameraId: number`, `title`, `roadName?`, `direction?`, `milepost?`, `lat?`, `long?`, `isActive`, `ownerUrl?`, `health?: OK\|STALE\|DOWN`, `lastOkAt?`, `lastChangedAt?` | `types.ts:501-525` |
| `WsdotCamerasApiResponse` | `providerKey?`, `providerLabel?`, `imageProxyBasePath?`, `imageProxyResortKey?`, `generatedAt`, `metaLastRefreshedAt`, `groups[] {key, title, cameras[]}`, `summary {widespreadUnreliable, [group]: {ok, stale, down}}` | `types.ts:527-555` |
| `RedditPostsResult` | `posts[] {id, title, bodyText?, author, createdUtc, permalink, flairText?, thumbnailUrl?, numComments?, upvotes?, downvotes?}`, `source {subreddit}`, `generatedAtUtc?`, `error {code, message}\|null` | `types.ts:408-422` |

### Commute

```ts
// CommuteApiResponse, src/core/types.ts:356
CommuteApiResponse { timestamp; refreshIntervalMinutes; cacheGraceMinutes;
  eastbound: CommuteEstimate; westbound: CommuteEstimate;
  providerState: { googleDisabledUntil?; googleRequestsToday; googleRequestsDate; lastQuotaErrorAt? } }
// CommuteEstimate, types.ts:334
CommuteEstimate { direction: "EASTBOUND"|"WESTBOUND"; provider: "GOOGLE"|"WSDOT"|"NONE";
  durationSeconds?; staticDurationSeconds?; distanceMeters?; durationMinutes?; distanceMiles?;
  fetchedAt; expiresAt; isStale?; isExpired?; debug?: { googleFallbackInfo?; wsdotTravelTimeId?; errorsLast24h? } }
```

Note: `providerState` and `debug` expose operational internals to the public. Drop both in v3.

### Advisor

```ts
// AdvisorResult, src/advisor/AdvisorTypes.ts:239
AdvisorResult { decision: "GO"|"PROBABLY_YES"|"YOUR_CALL"|"PROBABLY_NOT"|"STAY"|"UNKNOWN";
  confidence: "LOW"|"MEDIUM"|"HIGH"; reasons: string[]; cautions: string[]; chips: string[]; supportText: string;
  signalIcons?: { key: "snow"|"rain"|"road"|"sky"; sentiment: "positive"|"neutral"|"negative" }[];
  signalSummary?: { category: "snow"|"weather"|"road"; level: "poor"|"mixed"|"good"|"excellent"|"unknown"; descriptor }[];
  computed: AdvisorComputed /* ruleTrace, capsApplied, freshnessAgesMinutes, flags, liftLagAfterNine?, snowfallData? */;
  sources: SourceTimestamps; generatedAt: Date;
  aiPending?; aiDecision?; aiConfidence?; aiAgreesWithDecision?; aiSupportText?; aiNarrativeSummary? }
```

The decision enum is at `AdvisorTypes.ts:16-20` and confidence at :27-30. `README.md` still says GO/MAYBE/NO_GO, which is wrong.

### Deprecated and Stevens-specific names

| Name | Note | Location |
|---|---|---|
| `StatusResponse.message` | Deprecated; still set | `types.ts:431`; `resolver.ts:205` |
| `WeatherStationData.current.elevFt` | Deprecated | `types.ts:175` |
| `TIMEOUT_STEVENS_FORECAST_MS` | Used for every resort | `status-service.ts:473, 546, 562` |
| `RoadStatus.source: "wsdot"` | Literal type | `types.ts:38` |

## Endpoints

Rate limiters, all IP-based with `trust proxy` 1 (`src/core/server.ts:222, 264-348`):

| Limiter | Limit | Scope |
|---|---|---|
| **G** (global) | 100/min | Every request except `/health` and static extensions (:265-289) |
| **A** (API) | 50/15 min | `/api/*`, **except** status, commute, advice, road-cameras, image and cache-status paths (:291-321) |
| **R** (root) | 60/min | `GET /` (:323-329) |
| **F** (refresh) | 10/h (:331-337) | Refresh routes |
| **C** (camera images) | 60/min (:339-345) | Image proxy routes |

**Caching headers:** JSON APIs set no `Cache-Control`; Express default weak ETag only. The service worker never caches `/api/*` (`public/sw.js:76-123`).

### Public

| Method + path | Params | Auth | Limiters | Response | Cache headers | Code |
|---|---|---|---|---|---|---|
| GET `/health` | none | none | none | `{status:"ok", timestamp}` | none | `server.ts:607-609` |
| GET `/api/v2/resorts` | none | none | G, **A** | `{resorts:[{key, name, shortName, providersName, timezone}]}` | none | `server.ts:611-625` |
| GET `/api/v2/status` | resort selector; dev: `scenario`, `devTime` | none | G | `StatusResponse + {resortKey, resolvedBy}`. A 500 still returns a valid UNKNOWN body. | none | `src/routes/statusRoute.ts:193-206, 138-173` |
| GET `/api/v2/advice` | `day=today\|tomorrow` (required); dev: `scenario`, `devTime`, `ignoreStale` | none | G | `AdvisorResult + {resortKey, resolvedBy}`. 404 if not computed yet, UNKNOWN, or `SEASON_OVER`; 400 for a bad `day`. | none | `src/routes/adviceRoute.ts:26-117, 142-157` |
| GET `/api/v2/commute` | selector; dev: `scenario` | none | G | `CommuteApiResponse + {resortKey, resolvedBy}`. 404 if `SEASON_OVER`. | none | `src/routes/commuteRoute.ts:30-98, 118-131` |
| GET `/api/v2/road-cameras` | selector; dev: `scenario` | none | G | `WsdotCamerasApiResponse` with `imageProxyBasePath:"/api/v2/road-cameras"`. 503 if metadata is unavailable. | none | `src/routes/roadCamerasRoute.ts:29-85, 143-152` |
| GET `/api/v2/road-cameras/:cameraId/image` | numeric `cameraId` + selector | none | G, C | Image bytes (proxy) | `public, max-age=60, stale-while-revalidate=120` + upstream ETag | `roadCamerasRoute.ts:87-111, 173-183`; `src/fetchers/road/cameras/wsdot/wsdot-road-cameras.ts:33-47` |
| GET `/` | selector; `hostMode` (dev) | none | G, R | HTML with injected config | none | `server.ts:458-601` |
| GET `/manifest.webmanifest` | none | none | G | PWA manifest | `public, max-age=3600, must-revalidate` | `server.ts:356-372` |
| GET `/assets/domain/*`, `/assets/*` | `resortKey` (optional) | none | G (static skip) | Icons and images | `public, max-age=31536000, immutable` | `server.ts:375-426` |
| GET `/auth/reddit`, `/auth/reddit/callback` | `code`, `state`, `error` | **none** (see 09) | G | Text. The callback writes `REDDIT_REFRESH_TOKEN` to Heroku config vars. | none | `src/routes/redditAuthRoute.ts:148-252` |

### Legacy (bound to the first allowed resort unless noted)

| Method + path | Behavior | Code |
|---|---|---|
| GET `/api/status` | Status for the active (first) resort | `statusRoute.ts:186-190` |
| GET `/api/advice` | **Resolves the resort per request** (not bound); returns 400 `{error: <resolution error>}` | `adviceRoute.ts:127-139` |
| GET `/api/commute` | Active resort | `commuteRoute.ts:113-115` |
| GET `/api/road-cameras`, `/api/wsdot/cameras` | Active resort. **Not** in the A-limiter skip list, so 50/15 min. | `roadCamerasRoute.ts:129-140` |
| GET `/api/road-cameras/:id/image`, `/api/wsdot/cameras/:id/image` | Active resort; C limiter | `roadCamerasRoute.ts:155-170` |

### Protected (header `x-external-requests-secret`)

Middleware behavior: 503 if the secret is unset, 401 if missing, 403 on mismatch. Comparison is constant-time via SHA-256 + `timingSafeEqual` (`src/middleware/external-requests-secret.ts:27-68`).

| Method + path | Behavior | Limiters | Code |
|---|---|---|---|
| POST `/api/refresh` | Refresh **all** allowed resorts | G, F | `src/routes/refreshRoute.ts:154-288` |
| POST `/api/v2/refresh` | Refresh one resort; per-resort lock (409 if one is running) | G, F | `refreshRoute.ts:290-392` |
| POST `/api/refresh/nws` | NWS points + stations only | G, F | `refreshRoute.ts:394-420` |
| GET `/api/cache/status` | Cache info, active resort | G | `src/routes/cacheStatusRoute.ts:42-150` |
| GET `/api/v2/cache/status` | Cache info per resort | G | `cacheStatusRoute.ts:154-230` |

### Internal

| Method + path | Auth | Behavior | Code |
|---|---|---|---|
| POST `/internal/refresh/commute` | Header `x-internal-refresh-secret` = `COMMUTE_INTERNAL_REFRESH_SECRET` (503 if unset, 403 on mismatch); F limiter | Commute refresh for the **active resort only** | `commuteRoute.ts:134-172` |

### Errors

| Case | Response | Code |
|---|---|---|
| Resort resolution failure on v2 | `{error, message, allowedResortKeys, hints}`, 400 or 422 | `server.ts:199-215` |
| Unhandled error | 500 `{error:"Internal server error", message?}`; `message` only outside production | `server.ts:658-666` |

## Dev scenarios mechanism

| Hook | Rule | Code |
|---|---|---|
| Enabled when | `NODE_ENV !== "production"` | `src/core/server.ts:153-155` |
| `?scenario=<id>` | 27 IDs in `DEV_SCENARIOS` (road/resort combinations, webcams, cameras down, NWS alerts, Reddit, snow intensities, ...). Mock data is passed through the real `buildStatusResponse`. | `src/core/dev-scenarios.ts:52-80`; `statusRoute.ts:51-122`; fixtures `src/fixtures/dev-scenarios/*.json` |
| `?devTime=HH:MM` | Overrides "now" (local) for status and advice | `src/helpers/time.ts:11-30`; `server.ts:190-197` |
| `?ignoreStale=true\|1` | Advice only; ignores freshness caps | `adviceRoute.ts:49-56` |
| `?hostMode=multi-resort` | Dev only: forces the resort picker UI | `server.ts:557-560` |
| `<meta name="test-mode-enabled">` | Tells the client that test mode is on | `server.ts:542-543` |

## Config injected into the HTML (`GET /`)

Injected before `/app.js` (`src/core/server.ts:545-595`):

| Global | Content | Source |
|---|---|---|
| `window.RESORT_CONSTANTS` | `{ALTITUDE_LOW, ALTITUDE_MEDIUM, ALTITUDE_HIGH}` (meters) | `src/core/resorts/config/resort-constants.ts:27-39` |
| `window.COMMUTE_CONSTANTS` | `{COMMUTE_ORIGIN_ADDRESS, COMMUTE_DEST_ADDRESS}` | `server.ts:547-552` |
| `window.DONATION_CONSTANTS` | `{paypalUrl, venmoUrl}` or `null` (https + host allowlist: paypal.me, venmo.com) | `src/core/config.ts:163-233` |
| `window.RESORT_UI_CONFIG` | `ResortUiConfig`: names, outbound URLs, commute labels, camera labels and mode (`link`\|`modal-embed`), Reddit copy, usual travel | `src/core/resorts/ui/resort-ui-config.ts:4-40` |
| `window.RESORT_SCHEDULING_CONFIG` | `ResortSchedulingConfig` (windows) | `src/core/resorts/types/index.ts:40-64` |
| `window.RESORT_STYLE_CONFIG` | Reddit flair styles | `src/core/resorts/style/resort-style-config.ts` |
| `window.HOST_POLICY` | `{mode, activeResortKey, resorts:[{key, name, region}], canonicalDomain}` | `src/core/host-policy.ts:86-95` |
| `window.RESORT_CAMERAS` | Resort webcam map `[{id, label, provider?}]` | `src/core/resorts/cameras/resort-camera-map.ts:19-23` |

The page also patches `<title>`, OG/Twitter meta, favicon and `body[data-resort-key]` (`server.ts:484-539`).

## Gaps for the app

| Gap | Evidence | Consequence |
|---|---|---|
| No all-resort overview | Every v2 data route takes exactly one resort | Home comparison would need 5 x (status + advice + commute) calls: 15 requests against a 100/min/IP global limit |
| No resort config JSON | Config reaches the client only through `window.*` HTML injection | The app cannot get theme, capabilities or links |
| No kill switches | Only `RESORT_OVERRIDES` / `REDDIT_TILE_ENABLED` / `AI_SUMMARY_ENABLED` / `COMMUTE_ENABLED` env vars, each needing a restart | A takedown requires a config-var change plus restart, and cannot be per source per resort |
| No device registry or DB | No persistence dependency in `package.json` | Push alerts need a token store (decided: Heroku Postgres) |
| Memory-only cache | `src/core/cache.ts:31-46` | Restart or deploy blanks the data; scaling to 2 dynos doubles upstream load and splits freshness |
| PT hardcoded | All schedules `America/Los_Angeles`; the NOHRSC job uses the first resort's timezone (`background-scheduler.ts:260-262`) | Fine for WA only; blocks other regions |
| Legacy routes tied to one resort | `server.ts:77`; `statusRoute.ts:186`; `commuteRoute.ts:113, 157` | Must not be used by the app |
| No versioned contract or OpenAPI | Hand-written TS types; `Date` values serialize to ISO strings implicitly | The app cannot generate a client; breaking changes go unnoticed |
| Internals leak | `providerState`, `debug`, `resortProviders`, `sourceChecks.details` | Scraper-friendly; hard to evolve |
| 404 as "not ready" | Advice returns 404 before the first computation | The app must distinguish "not yet" from "gone" |
| Display strings in the payload | `STATUS_MESSAGES` (emoji), `userNotice`, HTML in `manualResortAlert` | The app needs codes plus localizable copy |

## `/api/v3` sketch (PROPOSAL: not implemented; for the backend design doc)

- **Principles:**
  - zod schemas are the source of truth, emitting OpenAPI
  - every section carries `{ state: "ok"|"stale"|"unavailable"|"disabled", fetchedAt, source }`
  - all times are ISO strings with an explicit `timezone`
  - no HTML in payloads
  - codes plus short text
- **Auth:**
  - Public reads stay anonymous.
  - Device routes use an app-generated install ID plus an optional App Check / App Attest token (decide later).
  - Ops routes keep `x-external-requests-secret`.

| Method + path | Purpose | Notes |
|---|---|---|
| GET `/api/v3/overview?resorts=a,b` (default: all allowed) | Morning-of comparison: per resort `{key, statusCode, seasonStatus, operatingToday, liftsOpen/total, terrainPct, road {pass, chains, closure}, newSnow24h, forecastSnowToday/Tomorrow, tempNow, advisor {today, tomorrow: decision, confidence}, commuteMinutes, alertsCount, freshness}` | One call for the home screen; `Cache-Control: public, max-age=60, stale-while-revalidate=300`; ETag |
| GET `/api/v3/resorts` | List with capability flags | Replaces `/api/v2/resorts` |
| GET `/api/v3/resorts/:key` | Full detail. Same blocks as `StatusResponse`, normalized and with kill-switch states. | |
| GET `/api/v3/resorts/:key/forecast` | 7-day elevation forecast + resort forecast + NOHRSC | Split out because it is heavy |
| GET `/api/v3/resorts/:key/cameras` (+ `/cameras/:id/image`) | Road cameras + resort webcams in one list, provider-tagged | Keep the SSRF guard |
| GET `/api/v3/resorts/:key/advice?day=` | `AdvisorResult` (trimmed `computed`) | Return 200 with `state:"pending"` instead of 404 |
| GET `/api/v3/config` | `{ minAppVersion, killSwitches: [{id, resortKey?, enabled, reason?}], sections, resorts: ResortPublicConfig[], legal {termsUrl, attributions[]} }` | The app polls this on launch and on resume; short TTL |
| POST `/api/v3/devices` | Register `{installId, expoPushToken, platform, appVersion, timezone}` | Postgres; idempotent upsert |
| DELETE `/api/v3/devices/:installId` | Unregister | Also prune on Expo `DeviceNotRegistered` receipts |
| GET/PUT `/api/v3/devices/:installId/alerts` | Alert prefs `{resorts[], rules: [{type: "powder"\|"road-closure"\|"resort-open"\|"advisor-go", threshold?}], quietHours}` | Favorites stay on-device; only alert subscriptions go to the server |
| GET `/api/v3/openapi.json` | Generated spec | |

## Carry into the app

- **Generate the app's API client from the v3 OpenAPI.** Never import server TS types directly.
- **Preserve semantics:**
  - the `Status` / `ResortSeasonStatus` / `ResortOperatingStatus` enums
  - the advisor decision and confidence enums
  - `isStaleFallback` / `isFresh` flags, surfaced as section `state`
- **Keep the dev-scenario idea for v3:** fixture-backed responses gated off in production. Expose them to the app's dev builds and E2E tests, but never in store builds.
- **Never ship legacy `/api/*` usage in the app.** Plan their removal when the website is replaced by the app's web build.
- **Drop the `window.*` injection.** Everything moves to `/api/v3/config` and `/api/v3/resorts/:key`.
