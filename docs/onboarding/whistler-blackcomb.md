# Onboarding plan: Whistler Blackcomb

Status: draft, 2026-12-09. Planning only, no code yet.
Follows `is-stevens-open/design/modularity/resort-onboarding-playbook.md` (the playbook; `design/` is git-ignored there, so this plan lives here).

## 1. Why this one is different

Whistler Blackcomb (WB) is the **first resort outside the US**. It is also only the second resort on Epic (Vail Resorts), after Stevens Pass.

- **Reusable:** the Epic site is the same platform as Stevens, so lifts, the snow report and the OpenSnow forecast should reuse the Stevens adapters. Only the resort id and slug change.
- **Not reusable:** about half of today's providers only cover the US: WSDOT, NWS alerts, NOAA stations and gridpoints, the WRH/Synoptic timeseries, Chelan PUD and PSE. Canada needs new providers. The playbook already names the paths: DriveBC, `weather-ca`, and a provincial power utility.
- **Two mountains:** WB is two peaks linked by the Peak 2 Peak gondola. The Epic terrain feed returns a `Mountain` field per lift, so we can show Whistler and Blackcomb separately or combined.

## 2. Epic URLs we use today (Stevens): what to look for on WB

These are all the Epic (Vail) endpoints in `is-stevens-open/src`. Open each WB page with DevTools → Network → Fetch/XHR, and filter on the hint shown.

| What | Stevens request (in production) | Filter hint for WB | What to capture on WB |
|---|---|---|---|
| Lifts + trails (status, wait times, grooming) | `POST https://cache.snow.com/api/TerrainApi/GetTerrainStatus` body `{"ResortId":17}`; headers `Origin: https://www.stevenspass.com`, `Content-Type: application/json` | `TerrainApi` or `cache.snow.com` on the **terrain-and-lift-status** page | WB's `ResortId` (in the request body, or search the page source for `TerrainStatusFeed`); full response JSON; check that `Lifts[].Mountain` says Whistler or Blackcomb |
| Snow report (depths by elevation, report time) | `GET https://cache.snow.com/api/WeatherApi/GetWeather/stevenspass` | `WeatherApi` on the **snow-and-weather-report** page | The slug (probably `whistlerblackcomb`; `whistler` returned 400); check that `BaseSnowReadings` has Summit / MidMountain / BaseArea (WB may name its zones differently) |
| Forecast by elevation (OpenSnow data) | `POST https://cache.snow.com/api/weatherapi/GetOpenSnowWeatherForecast` body `{"Latitude":..,"Longitude":..,"Elevation":<ft>,"Units":"imperial","Days":2}` | `GetOpenSnowWeatherForecast` on the **snow-and-weather-report** page | The lat/lon/elevations WB's own page sends (one call per elevation); whether it uses `Units: "metric"` |
| Header weather widget (not used in code, documented only) | `GET https://www.stevenspass.com/api/PageApi/GetWeatherDataForHeader?_=<ts>` | `PageApi` on any page | Gives the base lat/lon/elevation and a quick depth summary; helpful to confirm coordinates |
| Resort webcams | Brownrice: `player.brownrice.com/embed/<id>`, `player.brownrice.com/snapshot/<id>`, stream `streamer8.brownrice.com/<id>/<id>.stream/main_playlist.m3u8`; ids such as `stevenspasssnowstake` | `brownrice`, `m3u8`, `.jpg`, `roundshot`, `youtube`, `cam` on the **mountain-cams** page | Provider and camera ids/URLs. WB may not use Brownrice; if it uses another provider, we need a new camera adapter |
| Parking | `https://reservenski.parkstevenspass.com/` (a link only, not fetched) | Look at the getting-here page links | Whether WB has a parking reservation or status page to link to (Whistler day lots are municipal) |
| Page links (UI only) | `lift-and-terrain-status.aspx`, `mountain-cams.aspx`, `weather-report.aspx`, homepage | none | Already known for WB (the 4 URLs you gave) |

**Capture tips:**
- Right-click the request → **Copy as fetch**. That keeps the body and headers.
- Save one full response per endpoint. It becomes the normalizer test fixture.
- For any `cache.snow.com` call, write down the request headers the browser sent (`Origin`, `Referer`).

**Note:** scripted requests from this machine to whistlerblackcomb.com and to `cache.snow.com` (including the Stevens slug) got a bot-firewall "Request Rejected" page. Production gets through only because it sends its own `User-Agent` and an `Origin` header. That is the next section.

## 2a. Capture findings (2026-12-09, Chrome DevTools, isolated profile)

Raw captures (git-ignored): `resort-status/.capture/wb-20261209/`.

**Lifts and trails**
- No XHR returns lift data. The page HTML embeds it as `FR.TerrainStatusFeed`, which is server-rendered. The `mountain.liftStatus` and `mountain.trailStatus` bundles only read that object.
- `ResortId` is **19**. The feed held 15 lifts (8 with `Mountain: "Whistler Lifts"`, 7 with `"Blackcomb Lifts"`) and 296 trails in 17 grooming areas.
- Each lift has `Status` "Open", `WaitTimeInMinutes`, `OpenTime` and `CloseTime`. The shape matches what the Stevens parser expects.
- `FR.SplitLiftsByMountain` is `false`.
- **The TerrainApi itself fails.** `POST cache.snow.com/api/TerrainApi/GetTerrainStatus` returns `IsSuccessful:false`, "There was a problem getting the terrain status report.", in every form tried:
  - Whistler's own page call: form body `SiteId=11`, real browser Origin.
  - JSON body `{"ResortId":19}` from the server.
  - Form bodies `ResortId=19` and `SiteId=19`.
  - JSON body `{"ResortId":17}` for Stevens.

**Snow report**
- Also server-rendered, as `FR.snowReportData`: overnight, 24 h, 48 h and 7-day snowfall, base depth, season total, and "Updated … PST" text, each value in inches and cm.
- `FR.snowReportSettings.SnowAndWebcamResortId` is `80`.
- `GET cache.snow.com/api/WeatherApi/GetWeather/whistlerblackcomb` fails in the browser (`net::ERR_FAILED`). From the server it returns a bot-firewall "Request Rejected" page; `/80` does the same.

**Forecast**
- `FR.forecasts` holds 2 locations: an alpine 8-day forecast with `FreezingLevelMetric`/`Standard` and day/night snowfall, and a village 5-day forecast.
- The page says "Provided by Environment Canada".
- `FR.weatherReportSettings.OpenSnowLocationId` is `0`, so **Whistler doesn't use OpenSnow**.
- A call to `cache.snow.com/api/WeatherApi/GetEnvironmentCanadaWeather` returns 404.

**Header widget:** `GET www.whistlerblackcomb.com/api/PageApi/GetWeatherDataForHeader` works only same-origin with a session and an anti-forgery token. Village forecast, elevation 650 m. Not usable from a server.

**Currency:** `cache.snow.com/Api/CurrencyApi/GetCurrencyConversion/2/0` is a price conversion. Not relevant to us.

**Cameras:** all **Brownrice**, so the existing adapter fits.

| Id | Label |
|---|---|
| `whistlerroundhouse` | Roundhouse Lodge, Whistler Mountain |
| `whistlerpeak` | Whistler Peak |
| `whistlerblackcomb` | Rendezvous Lodge, Blackcomb Mountain |
| `whistlersnowstack` | Whistler Snow Stake |
| `whistler7thheaven` | 7th Heaven, Blackcomb Mountain |
| `whistlervillagefitz` | Whistler Village Cam |
| `whistlervillage` | Blackcomb Base, Upper Village |
| `whistlercreekside` | Creekside Camera |

**Production impact (Stevens)**
- `resortstatus.com/api/v2/status?resortKey=stevens-pass` reports source `stevens-pass` failing with the same TerrainApi error.
- Heroku logs show `[Stevens Snow Report] Fetch failed … Request Rejected`.
- So **both Epic feeds are down for our server today**, Stevens included. The Stevens "CLOSED" override currently hides this.
- This is probably the "Stevens scraper error" in the website bug-fix batch (W3).

**Update: an honest User-Agent works.** The owner has Vail's authorization (2025) to use these resources.
- The earlier block happened because the test sent a *fake Chrome* User-Agent. The bot firewall flags a browser UA that has no real browser behind it.
- With `User-Agent: resortstatus/1.0 (+https://resortstatus.com)`, a plain GET returns 200 with the full embedded data:
  - **Whistler lift page:** `FR.TerrainStatusFeed` with ResortId 19, 15 lifts and 296 trails.
  - **Stevens lift page:** ResortId 17, 0 lifts. That's expected while Stevens is closed for the season.
  - **Whistler and Stevens snow pages:** `FR.snowReportData` with depths, 12/24/48 h and 7-day snowfall, season total and update time.
- **Legacy Whistler XML:** `GET https://secure.whistlerblackcomb.com/ls/lifts.aspx` (the endpoint Liftie uses) is live. It lists **29 lifts** with `mountain`, `status`, `waitstatus` and `speed`, and updates in real time. The page feed lists only 15 lifts, so the XML is the more complete lift list.
- **Rendered page vs sources, same minute (21:52 UTC):**
  - **Lifts:** all 15 lifts on the rendered page match the server-fetched `FR.TerrainStatusFeed` 1:1 on status and hours. One name differs only by whitespace (`"Whistler Village Gondola  - Lower"` has a double space), so the parser must normalize whitespace.
  - **XML:** matches the status of all 15 (14 OPEN, Excalibur Gondola Upper CLOSED). It also lists 13 more lifts (7th Heaven, Peak Express, Glacier, Symphony, T-bars and others) as CLOSED. The page leaves those out entirely.
  - **XML quirks:** PEAK 2 PEAK appears once per mountain (29 rows, 28 lifts), names are UPPER CASE, and `waitstatus` gives "Open Light" / "Open Busy". The feed gives `WaitTimeInMinutes` instead.
  - **Grouping differs:** the page shows Creekside Gondola under the Blackcomb heading, but the XML says `mountain="Whistler"`. Use the XML for mountain.
  - **Recommendation:** use the feed for today's lifts (hours, wait minutes, trails) and the XML for full inventory, mountain and the "Light/Busy" label. Join on a normalized name.
- **Parsing approach:** take the inline `FR.<name> = {...};` JSON from the page; no script execution needed. This is the same approach as the open-source Liftie `vail.js` parser.
- This also fixes **Stevens in production**, where the TerrainApi and the snow-report API both fail today.
- **Heroku check passed (2026-12-09, one-off dyno):** the lift page returned 200 (556,149 bytes, the full page) and `ls/lifts.aspx` returned 200 (5,589 bytes). Heroku's IP addresses get through with the honest UA.

## 2b. Decision: one shared Vail (Epic) resort-data service (owner, 2026-12-09)

Build **one shared Vail resort-data layer** for every Epic resort. Whistler Blackcomb is the first consumer, and **Stevens Pass must be revisited to use it**. Stevens's current sources both fail today: the `TerrainApi` returns an error and the WeatherApi snow report is "Request Rejected". The production CLOSED override hides that.

Where it lives:
- **Code:** `src/fetchers/resort/vail/`, for example `vail-page-client.ts`, `vail-page-parser.ts` and `vail-normalizer.ts`.
- **Resort config:** each Epic resort's config gives only its page URLs, ResortId, time zone and any extra feed (such as Whistler's `ls/lifts.aspx` XML).

### What it does

- **Fetching**
  - A plain GET of the resort's own pages with an honest `User-Agent: resortstatus/1.0 (+https://resortstatus.com)`.
  - No faked `Origin`.
  - The existing timeouts and coalescing, and a per-resort kill switch.
- **Parsing**
  - Pull the inline `FR.<name> = {...};` JSON from the page (the last assignment wins). No script execution.
  - Validate the result with zod.
  - Objects used: `TerrainStatusFeed`, `snowReportData`, `snowReportSettings`, `forecasts`, `locations`, `weatherReportSettings`.
- **Lift normalization**
  - **Names:** collapse whitespace (the feed has `"Whistler Village Gondola  - Lower"`), compare case-insensitively, and treat ` - ` like a space. For the XML, title-case the UPPER CASE names, with exceptions such as `PEAK 2 PEAK` and `T-Bar`. Join feed, XML and display on this normalized key.
  - **Status:** map `Status` strings and numbers (0 Closed, 1 Open, 2 On-Hold, 3 Scheduled) and the XML `OPEN`/`CLOSED` to the existing status set used by `UISVGHelper.getLiftStatusIcon`.
  - **Wait time:** the feed gives `WaitTimeInMinutes` (number or null), and the XML gives `waitstatus` ("Open Light", "Open Busy", "Closed"). Normalize to `{ minutes: number | null, level: "light" | "busy" | null }`. Never invent minutes from a level.
  - **Mountain or area:** take it from the XML `mountain` where present, else the feed's `Mountain`. The page's grouping is wrong for Creekside.
  - **Lift type:** the feed's `Type` ("gondola", "quad", "six", "triple") goes through the existing `normalizeLiftType` / `getLiftIconFilename` (`src/helpers/ui-operations/lift-type-normalizer.ts`). **Reuse the existing icon library**; add mappings only, no new icon set.
  - **Hours:** `OpenTime`/`CloseTime` ("09:00") are in the resort's local time zone.
- **Lift inventory (closed lifts):** the page feed lists only the lifts on **today's schedule**.
  - **Whistler:** 13 closed lifts are missing from the feed. The XML fills them in.
  - **Stevens:** the feed has **0 lifts and 0 trails** today, only the grooming area names ("Big Chief Mountain", "Brooks", "Cowboy Mountain", "Mill Valley", …). Stevens has no XML equivalent (`secure.stevenspass.com` doesn't resolve), and no saved Stevens lift list exists in the repo.
  - The live Stevens site shows the same empty list (owner check, 2026-12-09), so the feed is correct. Stevens name and type normalization waits for the **first operating-day capture**.
  - So for resorts without a full-inventory feed: keep a **static lift inventory in resort config** (name, type, area, capacity), captured once from a full feed on an operating day and reviewed by the owner. Merge it with the live feed: live lifts override, and inventory lifts not in the feed show as "Closed, not scheduled today". Flag inventory drift when the feed shows a lift that isn't in the inventory.
- **Trails:** `GroomingAreas[].Trails` maps to `ResortTrailDetails`: difficulty, `IsOpen`, `IsGroomed` and area name.
- **Snow report:** `snowReportData` maps to `ResortSnowReport`: overnight/12 h, 24 h, 48 h and 7-day snowfall, base depth, season total, conditions text, and an update time parsed from `LastUpdatedText`.
- **Weather:** see below.
- **Output:** the existing shared contracts (`ResortOperationsData`, `ResortSnowReport`, forecast types), so the UI, advisor and AI don't change.
- **Tests:** fixtures from `.capture/wb-20261209/` (lift page, snow page, XML) and the Stevens pages. Cover:
  - empty-feed / off-season (Stevens has 0 lifts)
  - a missing `FR.*` object → error result, keep last good
  - malformed JSON
  - the whitespace-name join
  - the XML lifts that aren't in the feed

### Weather shown on Vail pages (embedded in `snow-and-weather-report.aspx` / `weather-report.aspx`)

| Resort | `FR.forecasts[i]` | Source label | Content |
|---|---|---|---|
| Whistler | [0] alpine, `locations[0]` "Roundhouse/Rendezvous at" 1850 m / 6069 ft | **RWDI** (sponsor logo, `rwdi.com` weather forecasting) | Current temp, update and next-update times, 8 days with high/low, description, wind, **freezing level**, day and night snowfall |
| Whistler | [1] village, 650 m / 2132 ft | "Provided by Environment Canada" | Current, 5 days, **24 hourly** entries |
| Stevens | [0..2] base 4056 / mid 4848 / peak 5570 ft | **OpenSnow** (`OpenSnowLocationId` 57) | Current, 5 days with day/night snowfall ranges ("0-1"), 24 hourly entries (temp, wind, gust, direction, precipitation type, probability of precipitation) |

- **Stevens:** this is the same OpenSnow data we fetch today via the `cache.snow.com` POST with a faked `Origin`. Reading it from the page removes the spoofing (part of the Stevens revisit).
- **Whistler:**
  - Alpine source: the **RWDI** mountain forecast, the one Whistler shows riders, with freezing level and alpine snowfall. This is better than generic gridded models for the advisor.
  - Village source: Environment Canada.
  - Both come from the page, so no separate ECCC adapter is needed for the forecast. ECCC is still needed for **alerts**.
- **Not covered:** the page forecast has no AM/PM/Night split for Whistler (day/night snowfall only) and no multi-elevation hourly. The 3-elevation forecast grid still needs Open-Meteo (or OpenSnow) for Whistler.

## 3. Legal and risk flag

**Resolved 2026-12-09 (owner):** use the shared Vail service with an honest UA and no faked `Origin` (§2b). The owner holds Vail authorization. Kill switches per source are still advised (app slice S1).

Other licence risks found in the Canada research:
- **Open-Meteo free API is non-commercial** (data CC-BY 4.0; commercial use needs a paid plan). This already applies to Stevens (gap-fill) and Mt Baker (`preferOpenMeteo`), not only WB. Owner decision §8.
- **DriveBC** webcams list and road-weather JSON are undocumented site APIs; Open511 events and the HighwayCams CSV are the official, OGL-BC ones. Proxy cam images with a short cache and credit "DriveBC / BC MoTI".
- **BC Hydro** outage JSON and **Avalanche Canada** API: terms not confirmed.

## 4. Data sources per domain (verified 2026-12-09)

"Verified" = a real request from the local machine around 22:00 UTC, no keys or sign-ups. Research notes (gitignored): `.capture/wb-20261209/canada-sources.md` (Canadian sources) and `stevens-data-map.md` (how every Stevens domain works, with file:line). Paths in "Stevens today" are under `is-stevens-open/src/`.

| # | Domain | Stevens today | WB source | Endpoint | Licence / auth | Status | New work |
|---|---|---|---|---|---|---|---|
| 1 | Lifts, trails, status | Vail TerrainApi POST, failing (§2a) | Vail page `FR.TerrainStatusFeed` + `ls/lifts.aspx` XML | `terrain-and-lift-status.aspx` | Vail authorization; honest UA | 200 | Shared Vail service (slice 2, in progress) |
| 2 | Snow report (depth, 24/48 h, overnight) | Vail WeatherApi, "Request Rejected" | Page `FR.snowReportData` | `snow-and-weather-report.aspx` | same | 200 | Shared Vail service |
| 3 | Current observation | NWS station STS54 (`fetchers/forecast/noaa/noaa.ts:449-660`) | ECCC SWOB realtime, **Whistler-Nesters** (MSC 1100875, village, 659 m, 1-min). Wind from **Callaghan Valley** 1101300 (884 m) | `api.weather.gc.ca/collections/swob-realtime/items?f=json&limit=1&sortby=-date_tm-value&msc_id-value=1100875` | ECCC End-use Licence 2.1.1; none | 200 (2.5 °C) | New station adapter. Nesters has **no wind sensor** and `snw_dpth` = -1 sentinel. ECCC has **no live alpine station** (Roundhouse 1108906 is manual, daily, 1–3 days late) |
| 4 | Today at a glance (base/mid/peak) | OpenSnow POST with faked Origin (`fetchers/forecast/opensnow/snow-forecast.ts`) | Vail page `forecasts[0]` RWDI alpine 1850 m + `forecasts[1]` ECCC village (§2b); Open-Meteo for 3 elevations | see rows 5–6 | — | 200 | Per §2b weather table |
| 5 | Village forecast text | — | ECCC city page **bc-86** (Whistler): periods, 24 hourly, embedded warnings | `api.weather.gc.ca/collections/citypageweather-realtime/items/bc-86?f=json` | ECCC; none | 200, ~4×/day | Adapter (optional if the Vail page ECCC block suffices) |
| 6 | 7-day elevation grid | NWS gridpoints + Open-Meteo gap-fill. **Returns null if NWS fails** (`services/elevation-forecast/service.ts:91`); OM call sends no `elevation` | **Open-Meteo `gem_seamless`** (HRDPS 2.5 km here) with `elevation=` at village 675 / mid 1850 / peak 2200 m | `api.open-meteo.com/v1/forecast?latitude=50.06&longitude=-122.95&elevation=1850&hourly=temperature_2m,snowfall,precipitation,wind_speed_10m&models=gem_seamless&timezone=America/Vancouver` | CC-BY 4.0; **free tier non-commercial** | 200, 48 h, 0 nulls | Open-Meteo-only mode + `elevation` param. `freezing_level_height` is null on GEM: take freezing level from the Vail RWDI forecast |
| 7 | Weather alerts | NWS `alerts/active?point=` (`fetchers/forecast/nws/nws-alerts.ts:209`) | ECCC GeoMet alerts by bbox; keep `feature_name_en` "Whistler" and "Sea to Sky - Squamish to Whistler"; "Howe Sound" for the drive | `api.weather.gc.ca/collections/weather-alerts/items?f=json&bbox=-123.3,49.6,-122.6,50.4` | ECCC; none | 200 (3 yellow rainfall warnings live) | Adapter → `WeatherAlert` |
| 8 | Recent snowfall, 72 h | NOHRSC CONUS GeoTIFF | **NOHRSC unusable** (masked north of the border). Primary: resort report (row 2). Context: BC RFC ASWS snow pillows **Callaghan Creek 3A20P** (~1,500 m) and Squamish River Upper 3A25P (depth delta); ECCC RDPA 24 h precipitation (GeoMet WMS `RDPA.24F_PR`, water not snow) | `www.env.gov.bc.ca/wsd/data_searches/snow/asws/data/{SD,SW,PC,TA}.csv` | OGL-BC; ECCC; none | 200 (Callaghan 28 cm; RDPA 13.9 mm) | Implement the `weather-ca` slot (type + map entry + fetcher; `core/resorts/snowfall/types.ts:67-80`). CSV latest hour is often blank: take the last non-empty cell |
| 9 | Observed snowfall intervals | SNOTEL 791 → WRH/Synoptic STS48 | ASWS hourly depth (pillows, off-mountain). Synoptic needs a token (401), nothing beyond ECCC | as row 8 | — | — | Optional; existing fallback derives intervals from the forecast |
| 10 | Road status | WSDOT pass 10, E/W directions | **DriveBC Open511**, Hwy 99. Closure = `roads[].state == "CLOSED"` | `api.open511.gov.bc.ca/events?format=json&road_name=Highway%2099&status=ACTIVE&limit=500` | OGL-BC + BC API Terms; none | 200 (8 events) | New provider key (`core/resorts/road/types.ts:16` allows only `wsdot`). No pass object; Hwy 99 runs N/S **Slice 5 correction (done):** use `bbox`, not `road_name` (`road_name=Highway 99` misses the Hwy 1 stretch to Horseshoe Bay and returns Delta/Ladner events); see [spike](whistler-slice5-drivebc-spike.md) §1. |
| 11 | Road alerts | WSDOT `SearchAlertsAsJson`, US 2 MP 50–70 | Same Open511 events. Filter `road_name`, then geometry client-side (bbox misses LineStrings). Scope Horseshoe Bay → Whistler; drop Duffey Lake / north of Pemberton | as row 10 | as row 10 | 200 | Fetcher + normalizer; source union `core/road-alerts/types.ts:7-9`; corridor matcher needs a geometry/road-name mode (no mileposts) **Slice 5 correction (done):** `bbox` does match LineStrings, so the "bbox misses LineStrings" claim is wrong; corridor filter by geometry, `road_name` misses Hwy 1; see [spike](whistler-slice5-drivebc-spike.md) §1. |
| 12 | Road weather | WSDOT pass temperature | DriveBC stations Brandywine 11091, Tantalus 11092, Eagle Ridge 11191 (air, pavement temp, grip) | `www.drivebc.ca/api/weather/current/` | undocumented | 200 | Optional **Slice 5: skipped** (road weather is out of scope, slice 6); see [spike](whistler-slice5-drivebc-spike.md) §1. |
| 13 | Road cameras | WSDOT ids 8062, 8063, 9437, 9145 (+9380, 9052) | DriveBC: 522/519/528 Whistler Village Gate, 832 Lake Placid, 693 Brew Creek, 692 Daisy Lake, 1062 Squamish, 765 Lions Bay, 1070 Horseshoe Bay (full list in notes) | `www.drivebc.ca/images/{id}.jpg`; list: OGL-BC HighwayCams CSV | OGL-BC | 200 jpeg | Implement `drivebc` provider (returns 501 today, `fetchers/road/cameras/road-cameras.ts:38-69`) **Slice 5 (done):** six cameras ship via the `drivebc` provider with a proxy, attribution and kill switch `DRIVEBC_CAMERAS_ENABLED`; see [spike](whistler-slice5-drivebc-spike.md) §7. |
| 14 | Resort webcams | Brownrice, 5 ids | Brownrice, 8 ids (§2a) | — | — | ids seen | Config. Brownrice `SERVER_NAME` is one global constant: check WB's streamer |
| 15 | Commute | Google Routes Monroe ↔ Stevens; WSDOT TravelTimes fallback | Google Routes only (§4a) | `routes.googleapis.com` | our key | not called | Config; leave WSDOT travel-time ids unset |
| 16 | Border waits (new) | — | CBSA CSV (Canada-bound) + CBP API (US-bound) | `cbsa-asfc.gc.ca/bwt-taf/bwt-eng.csv` (`;;` delimiter); `bwt.cbp.gov/api/waittimes` | OGL-Canada; US gov; none | 200 both | Only if a Seattle origin is chosen. WSDOT border API needs a key (401) |
| 17 | Power | Chelan PUD ArcGIS, 5 mi, 50 customers | BC Hydro outage JSON; filter bbox 50.05–50.20 N, -123.05 to -122.85 | `www.bchydro.com/power-outages/app/outages-map-data.json` | no licence found | 200 (no Whistler outage at test) | Optional; omit for v1 (fails open) |
| 18 | Avalanche (new, context) | — | Avalanche Canada point forecast (danger by alp/tln/btl) | `api.avalanche.ca/forecasts/en/products/point?lat=50.11&long=-122.95` | terms unchecked | 200 | Optional. Backcountry only, never resort terrain |
| 19 | Community | r/StevensPass via Reddit OAuth, flair strategy | r/Whistler (or r/whistlerblackcomb, §8) | OAuth client already in app | Reddit terms | unauthenticated 403 (expected; app uses OAuth) | Config; `keywords` strategy if flairs don't help |
| 20 | Transit, parking (new, optional) | — | BC Transit Whistler GTFS + RT (operatorId 44). RMOW has no live parking feed | `bct.tmix.se/Tmix.Cap.TdExport.WebApi/gtfs/?operatorIds=44` | BC Transit open data terms | 200 | Optional; parking = static link |

## 4a. Commute endpoints (Google Routes)

- Destination: Whistler Village day lots 50.1150, -122.9490 (Creekside 50.0983, -122.9455).
- Origin candidates (owner picks, §8): Vancouver downtown 49.2888, -123.1111; North Vancouver (Lonsdale Quay) 49.3099, -123.0824; Horseshoe Bay 49.3740, -123.2713; Squamish 49.7016, -123.1558; YVR 49.1967, -123.1815; Seattle 47.6062, -122.3321 (crosses at Peace Arch 49.0022, -122.7570).
- Config also needs address strings: the request prefers `address` over lat/lon (`core/commute.ts:539-548`). Usual minutes and distance: measure, don't guess. Request sends no `departureTime` or `trafficModel` (live traffic via `TRAFFIC_AWARE`). Direction flips at 13:00 local; internal names EASTBOUND/WESTBOUND just mean "to resort"/"from resort".
- UI hardcodes Stevens Maps-link fallback addresses (`helpers/ui-tiles/road-details.ts:225-226`) and "Monroe" (`helpers/ui-tiles/commute.ts:258`).

## 5. Code changes beyond config

- **Registries:** `ResortKey`/`ALL_RESORT_KEYS` (`core/resorts/types/*.ts`), `RESORT_WEB_APP_DIRS` (`core/server.ts:408-414`), resort-status, snow-report and camera maps, road-alert registry, env `ALLOWED_RESORT_KEYS`.
- **Time zone:** config says `America/Vancouver` (same offset and DST as Los Angeles). About 15 call sites hardcode `America/Los_Angeles` or a literal "PT" outside config (list in `stevens-data-map.md` §15). Numbers stay right; labels should become resort-aware.
- **Forecast:** Open-Meteo-only mode (row 6). Today the service returns null when NWS fails.
- **Roads:** road status assumes E/W directions and the substrings "chains required" and "traction tires" (`services/road/service.ts:44-46`). Map BC wording (DriveBC event types, `roads[].state`). The pass-status concept becomes "Hwy 99 events and closures".
- **AI:** `SUMMARY.md`, `AI_CONTEXT.md`, `ai-boundary-config.ts` from official WB and BC pages only. Rewrite the "single road US-2" quirk for Hwy 99. Add `BC` to `ROAD_NAME_PATTERN` (`services/ai-summary/sanitizer/rules/numeric-scrub.ts:6-8`); add drivebc, eccc, bc hydro, avalanche canada to the provider-name scrub. The advisor input is literally named `wsdot` (`ai-summary-prompt.ts`): reuse, rename later.
- **Stevens-named plumbing:** `stevensPassCamerasOnline` (`helpers/ui-helper.ts:710`), `TIMEOUT_STEVENS_*`, the NWS `noaaMapClickUrl` default (needs an ECCC link for WB).
- **Scheduling:** retune windows; night skiing off (`isNightSkiLikely` false).
- **Units:** data stays imperial internally; check whether WB should default to metric.
- **Data-source docs:** add rows to `docs/website/02-data-sources.md` with legal tier and kill-switch id.

## 6. Proposed slices (each with plan, tests, review)

1. **Captures + spec:** done (§2a, §4).
2. **Shared Vail resort-data service (§2b), Stevens first:** done on `fix/vail-page-feed`, commits `5310f86..beac8b9` (local gate passed 2026-12-09; awaiting merge and deploy) (plan `docs/superpowers/plans/2026-12-09-vail-resort-data-service.md`). Fixes Stevens production and drops the faked `Origin` on lifts and snow report. The OpenSnow forecast still fakes `Origin` (follow-up plan).
3. **WB skeleton:** registries, folder layout, runtime and resort config, SUMMARY/AI_CONTEXT, PWA assets. Lifts and snow report live behind the resort flag.
   - **Done** on `fix/vail-page-feed`, commits `e0a107f..22deb1e` (plan `docs/superpowers/plans/2026-12-09-whistler-skeleton.md`). Local gate passed 2026-12-09 on the exact branch build: 15 lifts grouped Blackcomb 7 / Whistler 8, snow report (base 44 in), 8 Brownrice cams live, Reddit, road modal "Unavailable" + DriveBC link, en-CA → °C / en-US → °F, no US hosts called, the 5 WA resorts unchanged.
   - Hidden in prod: `UNLAUNCHED_RESORT_KEYS` keeps Whistler out even when `ALLOWED_RESORT_KEYS` is empty or invalid; it needs an explicit entry. Before any deploy run `heroku config:get ALLOWED_RESORT_KEYS` and confirm Whistler is absent.
   - The final review fix wave added honest no-data states (Recent Snow uses the resort report or shows "No data"; tomorrow hides when unknown; signal bars show "No data"; forecast links say "Environment Canada" not NOAA; road caution is provider-neutral).
   - Parked: the tomorrow advisor returns 404 for WB until slice 4 adds a forecast (one console error, tile hidden); Brownrice server-side cam health unchecked for WB; country flag and grouped resort menu (spec `docs/superpowers/specs/2026-12-09-country-flags-and-resort-menu.md`).
4. **Canada weather:** ECCC station (Nesters SWOB + Callaghan wind), citypage, ECCC alerts, a 7-day Base/Mid/Peak forecast from HRDPS, RDPS and GDPS on GeoMet WCS, and `weather-ca` recent snow (BC ASWS 3A20P + RDPA). Replaces the earlier "Open-Meteo-only" idea (decision 7).
   - **Done** on `fix/vail-page-feed`, commits `f8b00ca..06b492c` (Plan B, plan `docs/superpowers/plans/2026-12-10-whistler-slice4-canada-weather.md`): `f8b00ca` foundations (T1-4), `a44c3d6` forecast build, store and job (T5-8), `b3911cf` forecast, station, tile and alerts (T9-12), `868d49f` recent snow, attribution and wiring (T13-15), `3cf8124` footer licence lines removed, `dc7ac67` GeoMet resilience, `04f0f5b` full-day ECCC precip totals and Weather tile caption dropped, `06b492c` "mix of sun and cloud" is not mixed precipitation.
   - Local gate 2026-12-10 on the exact branch build: GeoMet was degraded (timeouts, dropped connections), so the first cold build failed; resilience fixes `dc7ac67` (per-request retry, 60 s GeoMet timeout, source back-off only after 3 consecutive network failures, progress-aware retries). Then HRDPS and GDPS built and the 7 days render (desktop imperial and 390 px metric, no NaN or unit leaks). RDPS WCS stays blocked (ruling B6: server "out of memory" / no image), so GDPS fills days 3-7. Cold build used 598 GeoMet requests including failed attempts, under the 1,800 cap. A restart reloads the snapshot without a rebuild. WA resorts unchanged (golden test).
   - Cross-checks: Nesters 3.7 C (23:15Z) vs weather.gc.ca Whistler 3.4 C (23:00Z, 15 min apart); citypage text identical; alerts 0 = 0. RWDI freezing level 400 m vs ours 978 m: explained by the Nesters observation of +4 C at 662 m (the freezing level must be above 662 m). RWDI daytime and low temperatures were 2-4 C colder than ours at mid. Resort report 24 h / 48 h not compared to the WB page (owner check). Not run live: `DISABLED_SOURCE_IDS` restarts (covered by tests).
   - Owner decisions: the 1,800 requests/day GeoMet cap (ruling B2); footer licence lines removed, attribution lives in the modal source lines; no "Model estimate" caption on the Weather tile (modal labels stay).
   - Parked: client Pacific "today" comparison; Heroku restart counter (the cap counter is per process, a second restart on one local day can add about 500 requests); 927 KB hourly ASWS `SD.csv`; grid `aria-label` says "NOAA elevation forecast grid" on WB (needs a provider-aware label); ECCC Night column `isDaytime` true gives "Sunny" at night; "PT" label on WB times; advisor copy "at pass elevation" on WB; fallback station-forecast modal design (owner note N-4, needs an impeccable review); F11 citypage modal "model estimates" copy (6-resort validation pass); RDPS retry (one more capture attempt, B6); Plan A: the WA gap-fill patch path (`service.ts`) uses the Night 19-24 bucket while the NOAA grid uses 19-07, check for a night-patch mismatch (and the WA mm-as-inches fallback signal, which Plan A must reconcile with the ECCC mm to in branch).
5. **DriveBC:** Open511 road status and alerts (provider keys, geometry corridor, advisor wiring), then road cameras.
   - **Done** on `fix/vail-page-feed`, commits `516ffca` (Tasks 1-4), `5892177` (Tasks 5-7), `d51055f` (Tasks 8-11), `6d6dc61` (Task 12 interval tolerance fix); base `284f273` (plan `docs/superpowers/plans/2026-12-10-whistler-slice5-drivebc.md`). Local gate passed 2026-12-10 on the exact branch build: road status and alerts from Open511 (corridor by bbox plus geometry), advisor road reasons, six DriveBC cameras in order with proxy and attribution, closure end to end on a mock feed, dead-feed state "Error", WA resorts byte-identical (golden test), no Google request.
   - Gate partial items: the drivebc.ca minor-event cross-check (the site's "Minor delays" filter did not load; only the Crazy Canuck event RIDE-109262 was compared and matched); metric units not exercised (only en-US checked); WA Chrome screenshot diff not done (golden byte-identical instead).
   - Facts settled: Open511 times without an offset read as UTC are exact (BC has been on permanent UTC-7 since 2026-11-01), interval tolerance 2 h. Winter tires on Hwy 99 Horseshoe Bay-Whistler-Pemberton: October 1 to March 31, verified 2026-12-10 on gov.bc.ca. "View on DriveBC" links to `https://www.drivebc.ca/` (no stable Highway 99 URL exists). Camera image terms (whether OGL-BC covers the JPEGs) remain unconfirmed [I]; cameras ship enabled with kill switch `DRIVEBC_CAMERAS_ENABLED` (roads: `DRIVEBC_ENABLED`).
   - Known: with the road closed and the resort operating, the API status is `ROAD_PARTIAL_RESORT_OPEN` and the advisor says "Road closed toward the resort"; the page banner and body class still follow the resort status (pre-existing, same for WA; product question for the owner).
6. **Optional:** border waits, BC Hydro, Avalanche Canada, road weather, BC Transit.
7. **Validation:** playbook checks (`type-check`, `build:light`, `npm test`), local run with the resort switch, every tile checked, then 1 week in shadow mode before WB AI verdicts are shown.
8. **Resort page and SEO (launch):** Whistler Blackcomb gets its own page at `/whistler-blackcomb` from config, like every launched resort. Follow the checklist in `is-stevens-open/design/modularity/resort-onboarding-playbook.md`, Section 13 (summary in `docs/website/01-resorts.md`, "Onboarding process"). For WB: confirm `name`, `ui.resortHomepageUrl`, the `commute.destination` lat and lon and `appName` ("Whistler Blackcomb Status") are final; remove `whistler-blackcomb` from `UNLAUNCHED_RESORT_KEYS`; keep it in the production `ALLOWED_RESORT_KEYS`; then run the post-deploy checks and the Search Console, Bing and Rich Results steps for `https://resortstatus.com/whistler-blackcomb`.

## 7. Known facts to verify on official pages (for SUMMARY.md)

To confirm before writing SUMMARY.md: base elevation (village about 675 m / 2,214 ft), Whistler peak about 2,182 m, Blackcomb peak about 2,284 m, about 8,171 acres, 200+ runs, average snowfall about 11 m / 448 in. Access by Hwy 99 from Vancouver, about 125 km. Do not use these numbers until each one is checked against the source.

## 8. Owner decisions

Answered 2026-12-09 (owner, one at a time):

1. **Epic feed approach:** shared Vail service, honest UA (§2b). Done for Stevens on `fix/vail-page-feed`.
2. **Commute origin:** **North Vancouver** (Lonsdale Quay 49.3099, -123.0824) → Whistler Village day lots. No border data needed.
3. **Whistler/Blackcomb:** **combined totals, lifts grouped or tagged by mountain** (feed field `Mountain`; Peak 2 Peak on both).
4. **Subreddit:** **r/Whistler**, through the existing OAuth client; keyword filtering, since the sub covers the whole town.
5. **Units:** site-wide, not per resort. First-time default from the **browser locale** (region US/LR/MM → imperial, else metric, none → imperial); `?units=` and the saved choice still win. Apps later use the device measurement setting.
6. **Launch scope:** **everything perfect and running locally before public**: slices 3, 4 and 5 complete, the validation slice passed; Whistler stays out of the public picker until then.
7. **7-day forecast source:** **ECCC HRDPS via GeoMet** (open licence, no key), not Open-Meteo.
8. Still open: domain (`resortstatus.com` only or also a single-resort domain); optional slice 6 items (border waits, BC Hydro, Avalanche Canada, road weather, BC Transit).
