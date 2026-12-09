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

> Update 2026-12-09: the owner holds Vail authorization. The page feed and the XML work with an honest UA and no faked `Origin`, so the faked-header risk below goes away once the Stevens Origin header is dropped too. Kill switches are still advised.

`docs/website/09-risks-and-security.md` and `02-data-sources.md` rate `src.vail-terrain` and `src.opensnow` as **Risky**. The reason: both send a faked `Origin: https://www.stevenspass.com` header. WB would add a second faked origin (`https://www.whistlerblackcomb.com`) and a second Vail resort exposed to a takedown.

Options for the owner:
1. Reuse the pattern behind kill switches (`src.vail-terrain`, `src.vail-snow-report`, `src.opensnow`), scoped per resort.
2. Ask Vail for permission or a licensed feed first.
3. Launch WB without the Epic feeds: DriveBC, Environment Canada and Open-Meteo only, with lifts as a link.

The kill switches are not built yet. They are app slice S1 (`/api/v3`).

## 4. Data sources per domain

| Domain | Today (WA) | WB plan | New work |
|---|---|---|---|
| Lifts / trails / operating status | Vail TerrainApi (Stevens), **failing since at least 2026-12-09** (§2a) | Lifts: `secure.whistlerblackcomb.com/ls/lifts.aspx` XML (29 lifts). Trails, grooming, hours and waits: page `FR.TerrainStatusFeed`. Honest UA | New shared "Epic page feed" parser (Stevens uses it too); Whistler XML parser | Make `ResortId` and `Origin` config values rather than Stevens constants (`src/resorts/stevens/providers/resort-status.ts:23-25,184-185`); per-mountain grouping (optional) |
| Snow report (depths) | Vail WeatherApi `/stevenspass`, **"Request Rejected" in production** (§2a) | Page `FR.snowReportData` (snow-and-weather-report.aspx), honest UA | Same shared parser; Stevens switches too |
| Forecast by elevation (AM/PM/Night grid) | OpenSnow via `cache.snow.com` | Whistler's site doesn't use OpenSnow (`OpenSnowLocationId` 0). The OpenSnow POST takes any lat/lon, but extending it means more Origin spoofing; Open-Meteo (multi-elevation) is the clean path | WB coordinates and elevations; `Origin` (see §3) |
| 7-day elevation forecast | NOAA gridpoints (US only) + Open-Meteo gap-fill | **Open-Meteo only** (`src/fetchers/forecast/meteo/open-meteo-elevation.ts`) | Make Open-Meteo a primary source, not only gap-fill |
| Current weather station | NOAA station (US only) | Environment and Climate Change Canada (ECCC) observations (MSC GeoMet / `api.weather.gc.ca`), or a station on the mountain | New `WeatherStationProvider` adapter. Verify which stations exist at Roundhouse / Pig Alley |
| Weather alerts | NWS alerts (US only) | ECCC alerts (CAP / GeoMet) | New alerts fetcher and normalizer to `WeatherAlert` |
| Recent snowfall (72 h analysis) | NOHRSC GeoTIFF | **Verify** whether NOHRSC covers 50.1°N; otherwise implement `weather-ca` (placeholder returns null today, `src/fetchers/snowfall/recent-snowfall.ts:26`) | Coverage check first |
| Observed snowfall intervals | NWS WRH / Synoptic | Synoptic may carry BC stations (verify); else none | Optional for v1 |
| Road conditions | WSDOT mountain pass | **DriveBC** for Hwy 99 (Sea-to-Sky); Open511 events API `api.open511.gov.bc.ca/events` (official, open data) | New road-conditions provider. Hwy 99 is a highway, not a pass, so "pass open/closed" becomes "Hwy 99 events and closures" |
| Road alerts / closures | WSDOT `SearchAlertsAsJson` | DriveBC Open511 events, filtered to Hwy 99 (Horseshoe Bay → Whistler) | New fetcher under `src/fetchers/road-alerts/drivebc/` + normalizer to `NormalizedRoadAlert`; `alert-config.ts` by route and area/keywords instead of mileposts |
| Road cameras | WSDOT cameras | DriveBC highway cams (`drivebc` provider key is scaffolded and returns 501, `src/fetchers/road/cameras/road-cameras.ts:38-69`) | Implement the `drivebc` road-camera provider |
| Resort webcams | Brownrice / Verkada | **Brownrice**, 8 ids (§2a) | Config only: `cameras/camera-map.ts` |
| Power | Chelan PUD / PSE | BC Hydro outage data (verify a public JSON feed) | New power provider, or omit (the system fails open) |
| Community | Reddit | r/Whistler (verify flair usage) | Config only |
| Commute | Google + WSDOT travel times | Google only (WSDOT travel times don't apply) | Origin city choice; **border crossing** for WA riders |

**Verify items** are marked "verify": confirm each before relying on it.

## 5. Code changes beyond config

- **Time zone:** `America/Vancouver`. It has the same offset and DST rules as `America/Los_Angeles`, which is hardcoded in about 38 places. So it works, but the resort config should still say `America/Vancouver`.
- **Units:** WB reports in metric. The app normalizes to `ResortSnowDepth` (inches and cm), so the display needs no change. Elevations in config stay in feet.
- **US-only assumptions:** the advisor, resolver and UI copy assume "pass" (WSDOT) wording and US agencies. Audit the road tile and the advisor `roadClosed` logic so they read DriveBC events. The pass-status concept doesn't exist on Hwy 99.
- **AI:** the advisor needs `SUMMARY.md`, `AI_CONTEXT.md` and `ai-boundary-config.ts`, written from official WB and BC government pages only. Road wording such as "Hwy 99" and "Sea-to-Sky" must pass the number check (`NUMBER_IN_PROSE` exempts US-2 and I-90 style names; add `Hwy 99`).
- **Data-source docs:** add the new rows to `docs/website/02-data-sources.md` with legal tier and kill-switch id.

## 6. Proposed slices (each with plan, tests, review)

1. **Captures + spec** (owner + me): DevTools captures from §2, the source verification list in §4, and the owner decisions in §8.
2. **Shared Vail resort-data service (§2b), Stevens first:** build the page client, parser and normalizers, then switch Stevens lifts, snow report and forecast to it. That fixes production and removes the faked `Origin`. Compare outputs to today's contracts on fixtures.
3. **WB skeleton:** `ResortKey`, folder layout, runtime config, resort config, SUMMARY/AI_CONTEXT, PWA assets. Lifts, snow report and OpenSnow forecast go live behind the resort flag.
4. **Canada weather:** Open-Meteo as the primary 7-day source, ECCC station and alerts adapters.
5. **DriveBC:** road events and alerts (fetcher, normalizer, corridor config, advisor wiring), then road cameras.
6. **Optional:** BC Hydro power, `weather-ca` snowfall, a resort webcam adapter.
7. **Validation:** the playbook checks (`type-check`, `build:light`, `npm test`), a local run with the resort switch, every tile checked, and 1 week in shadow mode before WB AI verdicts are shown.

## 7. Known facts to verify on official pages (for SUMMARY.md)

To confirm before writing SUMMARY.md: base elevation (village about 675 m / 2,214 ft), Whistler peak about 2,182 m, Blackcomb peak about 2,284 m, about 8,171 acres, 200+ runs, average snowfall about 11 m / 448 in. Access by Hwy 99 from Vancouver, about 125 km. Do not use these numbers until each one is checked against the source.

## 8. Owner decisions (to be asked one at a time)

1. The Epic feed approach (§3).
2. The commute origin: Vancouver, Seattle, or both. From Seattle the trip includes a border crossing.
3. Whether to show Whistler and Blackcomb separately or combined on lifts and terrain.
4. Domain: `resortstatus.com` only, or also a single-resort domain.
5. v1 scope: which Canada sources are required for launch, and which can come later (§6, slice 6).
