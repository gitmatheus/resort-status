# Whistler slice 5: DriveBC spike

Date: 2026-12-09/10 (~01:40 UTC). About 36 requests, UA `resortstatus/1.0 (+https://resortstatus.com)`, 1-3 s apart. Labels: **[V]** verified by a real request or file read in this spike, **[I]** inferred. Paths under `is-stevens-open/src/` unless stated. No code was written.

## 1. Verdict

- **Go, with corrections to the onboarding doc.** Open511 (official, OGL-BC) is enough for road status, alerts and cameras. Road weather is optional and skippable.
- **Correction 1 [V]:** `bbox` does work and does match LineStrings (a 1 km box in the middle of a 90-point line returned it). The doc's "bbox misses LineStrings" (§4 row 11) is wrong. Use `bbox`, not `road_name`.
- **Correction 2 [V]:** `road_name=Highway 99` misses Hwy 1 events between North Vancouver and Horseshoe Bay (Open511 names that stretch "Highway 1", e.g. RIDE-109411, -109404). With the owner's North Vancouver origin (§8 decision 2), those events matter. It also returns Delta/Ladner Hwy 99 events and Duffey Lake events that must be dropped.
- **No closure data live right now [V]:** all 10 Hwy 99 events are `ALL_LANES_OPEN`. Closed-state rules below come from the provincial feed (18 `CLOSED` events, none on Hwy 99) plus Open511 docs, not from a live Sea to Sky closure.
- **BC has no pass object, no per-direction restriction text, no "chains required" field [V].** Status must be derived from events (section 5). Chain-up/winter-tire wording did not appear in any of 336 active provincial events [V], so those flags will mostly stay false on Hwy 99. Do not use the Stevens substring matcher: "Chain Up Area" is a location name in BC descriptions [V] (RIDE-110132).
- Cameras: all 9 image URLs are 200 JPEG [V]. Provider can use the official OGL-BC CSV for metadata plus the site JSON for freshness (section 7).

## 2. Per-source findings

### 2.1 Open511 events (official)

Docs: `https://api.open511.gov.bc.ca/help` [V]. Terms: section 8.

| Request | Result |
|---|---|
| `/events?format=json&road_name=Highway%2099&status=ACTIVE&limit=500` | 200, 10 events, no auth, `Access-Control-Allow-Origin: *`, no cache headers, `pagination:{offset:"0"}` only [V] |
| `/events?format=json&status=ACTIVE&limit=500` (also `road_state=CLOSED`) | 200, 336 events province-wide; `road_state` is silently ignored [V]. Whole province fits in one call (limit max 500, docs) |
| `...&bbox=-123.35,49.25,-122.85,50.30` | 200, 9 events, includes Hwy 1 and "Other Roads" [V] |
| `...&bbox=-121.56,50.83,-121.55,50.84` | 200, 1 event (LineString crossing the box, no endpoint inside) [V] |
| `...&area_id=drivebc.ca/1` | 200, 64 events (Lower Mainland District: too broad, includes Fraser Valley) [V]. Whistler is area 1, Duffey/Pemberton east is area 7 |
| `...&event_type=INCIDENT` with bbox | **500** `error_code 1008` once [V]. Documented filter, but do not rely on it. Filter client-side |
| `jurisdiction=drivebc.ca`, `geography=POINT(lat lon)&tolerance=` | documented [V]; my calls hit **429** (burst of 4 requests in about 2 s) so not tested. `jurisdiction` is a no-op (single jurisdiction, docs) |
| `/jurisdiction` | `license_url` OGL-BC 2.0 PDF, `timezone America/Vancouver`, email `DriveBC@gov.bc.ca` [V] |

- **Rate limit [V]:** HTTP 429 HTML page after about 4 requests in a few seconds; recovered within ~45 s. Limit is unpublished (terms allow adjusting it without notice).
- Event schema [V], keys: `id` (`drivebc.ca/RIDE-110007`), `url`, `headline` (**only the event_type again**, e.g. "CONSTRUCTION"), `status`, `created`, `updated`, `description` (the useful text), `+ivr_message` (same text), `+linear_reference_km`, `schedule.intervals[]` (`"start/end"`, end empty = open-ended), `event_type` (CONSTRUCTION, INCIDENT, ROAD_CONDITION, WEATHER_CONDITION, SPECIAL_EVENT), `event_subtypes[]` (seen: HAZARD, ROAD_MAINTENANCE, PLANNED_EVENT, ROAD_CONSTRUCTION, ALMOST_IMPASSABLE, OBSTRUCTION; docs also list ICE_COVERED, SNOW_PACKED, SNOW_COVERED, AVALANCHE_HAZARD, etc.), `severity` (MINOR/MAJOR observed; docs add MODERATE, UNKNOWN), `geography` (Point or LineString, `[lon, lat]`), `roads[]` (`name`, `from`, `direction`, `state`; `to` was never present), `areas[]`, `jurisdiction_url`.
- Observed `roads[].state`: `ALL_LANES_OPEN` 318, `CLOSED` 18. `direction`: BOTH 290, N 16, W 12, S 11, E 7 [V].
- **`state` does not cover lane closures [V]:** RIDE-110094 on Hwy 99 says "Right lane closed" but state is `ALL_LANES_OPEN`. Lane and single-lane-alternating wording is only in `description`.
- Time offsets look unreliable [I]: `updated` carries a fixed `-07:00` in December and descriptions say "PCT". The camera feed's `-07:00` stamp matched the image `Expires` header as a true UTC instant, so treat as instants, but cross-check one closure on drivebc.ca (open question 3).

Trimmed Hwy 99 samples [V]:

```json
{"id":"drivebc.ca/RIDE-109262","event_type":"CONSTRUCTION","severity":"MAJOR","headline":"CONSTRUCTION",
 "description":"Utility work from Highway 99, In Whistler and At Crazy Canuck Drive to In Whistler and At Autumn Drive. Starting 8:00 AM PCT on Monday December 7, 2026 until 4:00 PM PCT on Thursday December 10, 2026. ...",
 "schedule":{"intervals":["2026-12-07T15:00/2026-12-10T23:00"]},
 "roads":[{"name":"Highway 99","from":"Highway 99","direction":"BOTH","state":"ALL_LANES_OPEN"}],
 "geography":{"type":"LineString","coordinates":[[-122.95457,50.15563],"...",[-122.93112,50.15538]]},
 "areas":[{"id":"drivebc.ca/1","name":"Lower Mainland District"}]}
{"id":"drivebc.ca/RIDE-103722","event_type":"CONSTRUCTION","severity":"MINOR","geography":{"type":"Point","coordinates":[-122.98184,50.10347]},
 "description":"Road maintenance at Highway 99, In Whistler and At Nordic Drive. ... Single lane alternating traffic. ...","roads":[{"direction":"BOTH","state":"ALL_LANES_OPEN"}]}
{"id":"drivebc.ca/RIDE-110093","severity":"MINOR","roads":[{"direction":"S","state":"ALL_LANES_OPEN"}],"geography":{"type":"Point","coordinates":[-123.13509,49.7331]},
 "description":"Ditch maintenance at Highway 99, In Squamish and 1km South of Mamquam Ped Overpass. ... Right lane closed. ..."}
{"id":"drivebc.ca/RIDE-110084","event_type":"CONSTRUCTION","severity":"MAJOR","description":"Avalanche control activities from Highway 99, 50km Southwest of Lillooet and 2km Southwest of Blowdown Creek Bridge to 48km East of Pemberton ...","geography":{"type":"LineString","coordinates":[[-122.2747,50.4211],"..."]}}   // Duffey: DROP
```

Closed-state sample from outside the corridor [V] (shape only): RIDE-110132, INCIDENT, Highway 1, `state:"CLOSED"`, direction BOTH, "Vehicle incident at Highway 1, 360m West of Albert Canyon Chain Up Area. Closed. Assessment in progress. No detour available. ... Next update: December 9th, 2026 at 7:00pm PCT."

Events in the 10 that are not in the corridor [V]: RIDE-110084, -106693, -110007, -109866 (Duffey/Lillooet, lon > -122.4), RIDE-108717, -107333 (Delta, lat 49.09).

### 2.2 DriveBC site APIs (undocumented)

- `https://www.drivebc.ca/api/webcams/` 200, 1073 cams, JSON list [V]. `https://www.drivebc.ca/api/weather/current/` 200, 136 stations, hourly [V]. Not linked from any official doc; fallback only.
- Road weather stations [V] (all `issuedUtc 2026-12-09T18:00-07:00`): Brandywine 11091 (496 m, air 2, road 3 C, no grip), Tantalus 11092 (320 m, air 4, **no road temp**), Eagle Ridge 11191 (140 m, air 10, road 9 C). `pavement_status`, `pavement_grip`, `road_condition`, `visibility` were **null on all three**. **Recommendation: skip for v1.** Undocumented, hourly, partly null, and not needed for the advisor. Revisit as a "Hwy 99 temperature" row in slice 6 (an air/road temp at Brandywine would be the only useful field).

## 3. Corridor geometry

Goal: Lonsdale (North Van origin) -> Horseshoe Bay (Hwy 1) -> Hwy 99 -> Whistler Village north end. Exclude Duffey Lake and Pemberton.

- **Server prefilter [V]:** `bbox=-123.30,49.28,-122.90,50.20` (xmin,ymin,xmax,ymax). Returns an over-set; one call, no `road_name`. Event count stays well under 500.
- **Client filter [I, to be unit-tested on captured fixtures]:** keep an event if (a) any vertex or segment of its geometry is within **1.0 km** of the corridor polyline below, and (b) `roads[0].name` is `Highway 99`, or `Highway 1` and the matched point lies on segments A or B (Hwy 1 only west of lon -123.09). Drop "Other Roads" unless the description mentions "Highway 99"/"Highway 1" and the point is within 300 m. Do not use the area id.
- Polyline waypoints, `[lat, lon]`, taken from DriveBC camera positions [V] (cam ids in brackets). Interpolate straight lines; refine by sampling a few event LineStrings if 1 km is too loose [I].

| Seg | Road | Waypoints |
|---|---|---|
| A | Hwy 1 | Lonsdale 49.3319,-123.0721 [616] -> Capilano 49.3326,-123.1150 [622] -> Cross Creek 49.3431,-123.1554 [707] -> Horseshoe Bay 49.3608,-123.2719 [1070] |
| B | Hwy 1 to 99 | Horseshoe Bay 49.3608,-123.2719 -> Lions Bay 49.4566,-123.2373 [765] |
| C | Hwy 99 | Lions Bay -> Furry Creek 49.5936,-123.2179 [180] -> Britannia 49.6239,-123.2062 [521] -> Squamish Valley Dr 49.6909,-123.1464 [1062] -> Alice Lake 49.7875,-123.1340 [179] |
| D | Hwy 99 | Alice Lake -> Culliton 49.8926,-123.1609 [689] -> Daisy Lake 49.9725,-123.1427 [691] -> Brew Creek 50.0454,-123.1265 [693] -> Function Junction 50.0868,-123.0371 [178] |
| E | Hwy 99 | Function Junction -> Lake Placid 50.0946,-122.9929 [829] -> Whistler Village Gate 50.1160,-122.9592 [519] -> Alpine Way 50.1486,-122.9615 [894] (end, lat 50.16) |

- Cut north at lat 50.16: RIDE-109262 (50.155, Crazy Canuck to Autumn Dr) is inside; Pemberton is 50.32 and the Duffey events start at lon -122.4. Hwy 99 north of Whistler is a Pemberton/Duffey road, not a resort access road [I].
- Local result on the 9 bbox events [V inputs, my application of the rule]: keep 103722 (Nordic Dr), 109262 (Whistler), 110093 and 110094 (Squamish). Drop 109411 and 109404 (Hwy 1 at lon -123.03/-123.05, east of -123.09: Ironworkers/Mountain Hwy is not on the Lonsdale-to-Lions-Gate route), 110078 (Burnaby), and "Other Roads" 105243, 108146 (West Van side streets) unless they name Hwy 1/99.
- Hwy 99 also runs through Vancouver/Richmond/Delta (Georgia St, Lions Gate Bridge, Taylor Way concurrent with Hwy 1). The Lions Gate Bridge counterflow note appears in camera `credit` [V]; it is not on the Whistler route from North Van and is out of scope.

## 4. Direction mapping

Open511 `roads[].direction`: N, S, E, W, BOTH [V]. Resort config defines which compass direction is "to resort" per segment:

| Segment | to-resort | from-resort |
|---|---|---|
| A (Hwy 1, Lonsdale -> HB) | W | E |
| B-E (Hwy 99) | N | S |

- `BOTH` applies to both. Diagonals (NE, SW) appear only in camera orientation, not events [V].
- Display labels per resort (new `ResortUiConfig` fields, e.g. `roadDirectionLabels: {toResort:"Northbound to Whistler", fromResort:"Southbound to Vancouver"}`); Stevens keeps "Eastbound/Westbound".

## 5. Status derivation rules

Per direction `d` in {toResort, fromResort}, over events kept by section 3 whose direction is `d` or BOTH and whose `schedule` is in effect now (an interval with no end counts as in effect; start in the future does not):

1. **Closed:** any in-effect event with `roads[].state == "CLOSED"` on a corridor road, or description containing a standalone sentence `Closed.` / `Road closure.` Do not match the substring "lane closed", "shoulder closed", "rest area closed", "right turn lane closed" (all appear on live events [V]). Result `{isOpen:false, status:"Closed", details:<first sentence + "Next update: ...">}`.
2. **Restrictions:** not closed, and any event matches single-lane alternating traffic, "Watch for traffic control", "lane closed" (excluding shoulder, rest area, turn lane), "Expect delays", or has `event_subtypes` ICE_COVERED / SNOW_PACKED / SNOW_COVERED / ALMOST_IMPASSABLE, or severity MAJOR. Result `status:"Restrictions"` (Stevens' existing label), `isOpen:true`.
3. **Advisory:** only INCIDENT/WEATHER_CONDITION/ROAD_CONDITION MINOR events (slippery sections, fog) -> `status:"Advisory"`.
4. **Open:** none of the above. Construction MINOR with `ALL_LANES_OPEN` and no lane wording stays Open [V example: RIDE-103722 is "Single lane alternating traffic" so it would be Restrictions, correctly].
5. Overall `isOpen` = false only if both directions are closed; one direction closed gives `status:"Partially Open"` (existing `summary-helpers.ts:202` path).
6. **Chains/winter tires:** set `chainsRequired` only when the text contains `chains are required`, `chain-up required`, `chains required` or `commercial vehicles must chain`; set `tractionAdvised` for `winter tires required` / `winter tire`. Exclude the location phrase `Chain Up Area` [V trap]. **Corrected 2026-12-10 [V]:** the winter-tire dates for Hwy 99 Horseshoe Bay-Whistler-Pemberton are October 1 to March 31 (the Oct 1 to Apr 30 stated here earlier, the general BC season, is wrong for this route), verified on gov.bc.ca (https://www2.gov.bc.ca/gov/content/transportation/driving-and-cycling/traveller-information/seasonal/winter-driving/winter-tire-and-chain-up-routes; the Task 9 URL). The shipped static note uses these dates; do not show a permanent "winter tires required" banner without owner sign-off.
7. **Cause and until-when:** `description` first sentence = cause; `schedule` end or text "Next update: ..." feeds `buildRoadClosureContext`.

Examples [V inputs, rules applied by me]: RIDE-110093 (S, "Right lane closed") -> fromResort Restrictions, toResort Open. RIDE-109262 (BOTH, Whistler, MAJOR) -> both Restrictions. RIDE-110084 Duffey avalanche control -> dropped, no effect. A future `CLOSED` on RIDE-xxxx Hwy 99 N -> toResort Closed, fromResort Open, overall Partially Open.

## 6. Type mapping (minimal change)

| Existing | Change |
|---|---|
| `core/resorts/road/types.ts:14-15` `DriveBcRoadFetchOptions = Record<string,never>` | Add `bbox`, `corridor` (segments with road name, direction map), `maxDistanceM`. Settings stay in `resorts/whistler-blackcomb/road/road-config.ts` |
| `core/types.ts:35-60` `RoadStatus` (`source:"wsdot"`, `eastbound`, `westbound`) | Keep. Fill `eastbound` = toResort, `westbound` = fromResort for DriveBC (zero churn) and widen `source` to `"wsdot" \| "drivebc"`; **or** add `toResort`/`fromResort` and keep E/W as deprecated aliases. Recommendation: add `toResort`/`fromResort` as the canonical fields and have the WSDOT fetcher populate both (E=toResort for Stevens, per the existing Eastbound=to-resort convention, `core/commute.ts`). Smaller option if slice 5 must stay tiny: aliasing only |
| `core/types.ts:140-156` `SourceCheck` | Same two fields |
| `fetchers/road/conditions/road-conditions.ts:21-31` drivebc stub (comment lines 24-27 already plan `isRoadSourceCheck`) | Replace stub with `fetchRoadConditionsFromDriveBc`. Return `ROAD_FEED_NOT_WIRED_STATUS` only on config error |
| `source === "wsdot"` sites: `helpers/ui-summaries/summary-helpers.ts:193`, `ui-road/road-action-helpers.ts:21`, `ui-tiles/at-glance-lifts.ts:25`, `ui-icons/ui-svg-helper.ts:849` | Replace with `isRoadSourceCheck(check)` (`wsdot` or `drivebc`) [V list] |
| `helpers/ui-summaries/summary-helpers.ts:207-240` hardcoded "Eastbound"/"Westbound" labels | Use labels from resort UI config (`core/resorts/ui/resort-ui-config.ts`); `ui-tiles/road-details.ts:115-125, 247-253` map `EASTBOUND/WESTBOUND` to labels the same way (another agent is editing this file; coordinate) |
| `core/road-alerts/types.ts:7-9` source union | Add `"open511-drivebc"` |
| `core/road-alerts/types.ts:27-34` `NormalizedRoadAlertLocation` | Add optional `geometry?: {type; coordinates}`; keep `roadName`, `direction`; mileposts null |
| `core/road-alerts/types.ts:119-128` `RoadAlertRouteFilter` (route + mileposts) | Add optional `corridor?: {bbox; polyline; maxDistanceM; roadNames}`; matcher branch in `processors/road-alert-corridor-matcher.ts:20-66` (current code accepts alerts with null mileposts, which would let all of Delta in: add the geometry mode) |
| `core/road-alerts/road-alert-service.ts:6,52-57` calls `fetchWsdotHighwayAlerts` per filter | Branch on `primarySource`. DriveBC needs one fetch (bbox), shared with the road-status fetch (same payload) |
| `core/road-alerts/road-alert-config-registry.ts:12-18` | Add `["whistler-blackcomb", whistlerRoadAlertConfig]` |
| `core/road-alerts/normalizers/road-alert-semantic-normalizer.ts:22-38` closure keyword list ("closed") | **Pitfall:** BC description "Right lane closed" would classify as closure. Build `headline` from the first sentence of `description` and feed an explicit `roadClosed` from section 5 rule 1; do not run the substring list on DriveBC |
| `services/road/service.ts:44-47` `chainsRequired`/`tractionAdvised` substrings | Make the phrase list provider-specific (section 5 rule 6); BC phrases checked against "Chain Up Area" |
| `services/road/service.ts:39-42` `hasAdvisory` uses `eastbound/westbound.status` | Read `toResort`/`fromResort` |
| Advisor `requiredInputs.wsdot` (`advisor/AdvisorTypes.ts:513`, `AdvisorContextBuilder.ts:213-222,364`, `AdvisorHardStops.ts:33-42`, `ai-summary-prompt.ts:197,373`) | No change needed; the key name is a legacy label (onboarding §5 says rename later). Only user-visible strings "WSDOT road status is missing/stale" (`AdvisorHardStops.ts:36-42`) need provider-neutral text |
| Advisor flows [V by code read] | Closure -> `roadClosed` -> `roadClosure` context (`service.ts:81`) and `commute.ts:428` skips Google when closed; chains -> `RoadRiskEvaluator.ts:12-19`; alerts -> `roadAlertUserNotice` (`service.ts:80`) |
| `ui-tiles/road-details.ts:225-226` Stevens Maps fallbacks | Resort-config origin/dest (onboarding §4a) |
| Config | `DRIVEBC_DAY_CACHE_TTL_MS`, `DRIVEBC_NIGHT_...`, `DRIVEBC_CAMERAS_METADATA_TTL_MS` mirroring `WSDOT_DAY_CACHE_TTL_MS` (`core/config.ts:643-651`) |
| Kill switch | env flag `DRIVEBC_ENABLED`; off returns the existing "Unavailable" shape |

Failure and no-data states:

| Case | Behaviour |
|---|---|
| HTTP 429/5xx/timeout | Serve the last good result up to stale TTL (2x day TTL); after that return `error` set (`service.ts:29` makes it unavailable, not closed). Honour 429 with a 5 min back-off |
| 200 with 0 corridor events | **Open, "No active restrictions"** is valid (DriveBC lists only incidents). Mark `lastChecked` = fetch time |
| Malformed JSON / missing `events` | Error, not open |
| Unknown `state` value (anything except ALL_LANES_OPEN/CLOSED) | Treat as restrictions with raw text, log once |
| Geometry null | Keep only if description names Hwy 99/1 and `areas` is Lower Mainland (area 1) [I] |

Budget: one Open511 call per refresh serves road status and alerts. At the Stevens day TTL (20 min) that is about 72 calls/day, night 12 h TTL about 2. Well under the observed burst limit (~4/few s). Single-flight lock around the fetch so status and alerts never fire two calls.

## 7. Cameras

- **List (OGL-BC) [V]:** `https://catalogue.data.gov.bc.ca/dataset/6b39a910-6c77-476f-ac96-7b4f18849b1c/resource/a9d52d85-8402-4ce7-b2ac-a2779837c48a/download/webcams.csv` (200, text/csv, BOM, 1045 rows, `last-modified 2026-12-01`). Columns: `id, cam_group, camName, links_camDetailsPage, links_imageURL, highway_number, caption, credit, region_name, orientation, latitude, longitude, elevation`. **No update time and no `is_on`.**
- **Freshness (undocumented) [V]:** site JSON `.../api/webcams/` adds `is_on`, `marked_stale`, `marked_delayed`, `last_update_modified`, `highway_cam_order`. Use only for health; the provider must work from the CSV if it fails. Image `Expires` header equals the last update time [V: 522 expires 01:27:06Z = JSON 18:27:05-07:00], so a HEAD gives freshness without the JSON.
- **Image URL [V]:** `https://www.drivebc.ca/images/{id}.jpg` returned 200, `image/jpeg`, 30-69 KB, `cache-control: no-cache`, for all of 522, 519, 528, 832, 693, 692, 1062, 765, 1070. Images refresh about every 10-15 min [V from `last_update_modified` spread]. The JSON also uses `/images/{id}.jpg?t={epoch}`.
- **Orientation matters [V]:** each site has up to four cams, one per direction. 522 and 692 look **south** (away from the resort for a north-bound trip); 519 and 691 look north.
- **Recommended set, route order (to-resort view looking north unless noted), 6:**

| # | id | Name | Lat, lon | Why |
|---|---|---|---|---|
| 1 | 1070 | Horseshoe Bay - W (Hwy 1) | 49.3608,-123.2719 | Start of Sea to Sky (ferry traffic) |
| 2 | 765 | Lions Bay - N | 49.4566,-123.2373 | Coastal section, rain/slides |
| 3 | 1062 | Valley Drive - N (Squamish) | 49.6909,-123.1464 | Mid-corridor |
| 4 | 691 | Daisy Lake - N (your list had 692, S) | 49.9725,-123.1427 | Snow line start; 692 shows the road behind you when northbound |
| 5 | 693 | Brew Creek - N | 50.0454,-123.1265 | Elevation 497 m, last climb |
| 6 | 519 | Whistler Village Gate - N | 50.1160,-122.9592 | Arrival (522/528 optional) |

  Optionally add 832 Lake Placid - S as a "leaving Whistler" view. Add an `orientation` badge in the UI.
- **Provider design:** `fetchers/road/cameras/road-cameras.ts:64-69` drivebc entry; `core/resorts/road-cameras/types.ts:20-25` `DriveBcRoadCameraSettings` becomes `{groups:[{key,title,cameraIds}]}`. `refreshMetadata` loads the CSV (TTL 24 h, same as `WSDOT_CAMERAS_METADATA_TTL_MS`), `getImage` proxies `https://www.drivebc.ca/images/{id}.jpg` with the WSDOT image TTL (60 s fresh, 5 min stale, `core/config.ts:764-774`), only for ids in config (no open proxy). `getApiResponse` returns `RoadCamerasApiResponse` (`core/types.ts:552-566`) with `providerLabel:"DriveBC"`. `refreshHealth`: HEAD each configured image; `Expires` older than 60 min = stale. Replace the 501 constant (`road-cameras.ts:38-43`, used also by the wsdot `getImage` mismatch branch at :60). Flip `uiOverrides.hasRoadCameras` for Whistler. Request budget: 6 images x about 1 per minute per active viewer is bounded by the 60 s cache: at most 6 req/min.
- **Ordering:** `highway_cam_order` exists in the JSON but is per-highway; use config order.

## 8. Licence

- **Open511 / events [V]:** `/jurisdiction.license_url` = OGL-BC 2.0; `/help` says use is "governed by the Open Government Licence - British Columbia". API Terms of Use v1.1 (`https://www2.gov.bc.ca/gov/content?id=D1EE0A405E584363B205CD4353E02C88`) [V]: attribution "as set out in the OGL-BC"; do not misrepresent identity or mask it (honest UA is required, fine); no key needed; provider may "impose and or adjust limits ... without notice"; "as is", no warranty. Commercial use is allowed under OGL-BC [I: standard OGL-BC 2.0 text, the PDF itself was not read].
- **Camera dataset [V]:** CKAN lists "DriveBC HighwayCams" with licence "Open Government Licence - British Columbia 2". The dataset note states the image URL moved, so links have changed once before. The **image files** are served from `www.drivebc.ca` with no separate image terms found [V: no terms header]; whether the images fall under OGL-BC is [I, probably yes as the dataset publishes their URLs]. Proxying with a short cache and linking back is the cautious reading.
- Some cameras carry a `credit` HTML note (Lions Gate counterflow) [V]; show no raw HTML (escape/strip).
- **Attribution text (proposed, [I] wording):** "Road events and cameras: DriveBC / BC Ministry of Transportation and Transit. Contains information licensed under the Open Government Licence - British Columbia." Link `https://www.drivebc.ca/` and `https://www2.gov.bc.ca/gov/content/data/open-data/open-government-licence-bc`. Put it in the road modal footer and `docs/website/02-data-sources.md`.
- Road weather JSON and the `/api/webcams/` JSON are undocumented; no terms found [V]. Not required.

## 9. Risks

1. **Closure semantics are not exercised live [V]**: no Hwy 99 closed event existed. Mitigate with recorded fixtures from the provincial `CLOSED` events and a synthetic Hwy 99 one; do a shadow week (§6 slice 7).
2. **False closure from text matching** ("Right lane closed", "Chain Up Area") [V traps]. Needs explicit tests for these two.
3. **Rate limiting 429 [V]** with no published limit and "adjust without notice" in the terms. Single-flight + stale cache + back-off.
4. **bbox returns more than the corridor [V]** (Hwy 1 east of Lonsdale, side streets). Geometry filter is new code; unit tests on the 9-event fixture.
5. **Direction ambiguity [I]:** `direction` is the traffic direction affected, and Hwy 1 uses E/W while Hwy 99 uses N/S (checked: Squamish events use N/S [V]). Hwy 1 mapping needs the segment table.
6. **Timestamp offsets and "PCT" labels [I]**: fixed `-07:00` in winter. Wrong by 1 h would skew staleness (advisor max age). Use `updated` as an instant only after the cross-check.
7. **Winter tire/chain data is thin [V]**: no structured field. The advisor will not flag chains on BC unless the text says so; the Sea to Sky seasonal rule is [I].
8. **Intermittent 500 on `event_type` filter [V]**: avoid server-side filters other than `bbox`, `status`.
9. **Undocumented JSON (cameras health, weather)** may change without notice. Keep the provider working on the CSV alone.
10. Camera image terms unclear (section 8): proxy with cache and credit, link to DriveBC, kill switch.
11. Stevens-shaped UI: 4 `source === "wsdot"` sites and "Eastbound/Westbound" labels (sections 6) must change in the same slice or the DriveBC check disappears from the road modal.

## 10. Open questions for the owner

1. Direction wording for the cards: "Northbound to Whistler / Southbound to Vancouver" (proposed), or "To Whistler / From Whistler"? Hwy 1 stretch needs a label too (the card covers the whole trip).
2. Is the whole North Vancouver -> Horseshoe Bay Hwy 1 stretch in scope for status, or should the road card cover only Hwy 99 (HB to Whistler)? The proposal includes it because the owner chose North Van as origin.
3. May we ask DriveBC (`DriveBC@gov.bc.ca`) two things: the request-rate limit, and whether chain-up/winter-tire requirements are in the Open511 feed? Cheap and settles risks 3 and 7.
4. Show a winter-tire season banner (Oct 1 to Apr 30, Sea to Sky) as static text with a DriveBC link, or only text from live events?
5. Are the camera choices OK (section 7), especially 691 (north) instead of your 692 (south), and 1070 as a Hwy 1 cam in a "Hwy 99" set?
6. Road weather (Brandywine/Eagle Ridge air + pavement temp): skip for v1 (recommended) or add to slice 6?
