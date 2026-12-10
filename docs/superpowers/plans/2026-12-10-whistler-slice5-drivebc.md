# Whistler Blackcomb slice 5: DriveBC roads Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Whistler Blackcomb gets live DriveBC road data for the North Vancouver → Horseshoe Bay → Hwy 99 → Whistler corridor:
- road status for each direction (to resort and from resort), shown in the road tile and in the modal's commute cards
- road alerts
- advisor road inputs
- a static winter-tire seasonal note
- six DriveBC road cameras

The five WA resorts stay byte-identical.

**Architecture:**
- One Open511 client fetches one bbox query per refresh and serves both road status and road alerts. It is single-flight, caches the result, backs off on 429 and 5xx, and serves stale data for a bounded time.
- A pure geometry filter keeps only corridor events. A pure classifier turns them into per-direction status, which lands in the existing `RoadStatus`. `eastbound` holds the trip to the resort and `westbound` the trip home: this is the existing convention (EASTBOUND = to resort, `core/commute.ts`), and the P0 generic commute cards already read these fields.
- The UI stops detecting the road check by `source === "wsdot"`. A shared `isRoadSourceCheck` helper replaces those checks, and labels come from the resort UI config. The WSDOT paths are left exactly as they are.
- The DriveBC camera provider replaces the 501 stub. It uses a static list of camera ids, an allowlisted image proxy, and freshness from the `Expires` header.

**Tech Stack:** Node 24, TypeScript (strict), Express, vanilla JS front end (`public/app.js`), browser bundle via `scripts/build-ui-helper-browser.js`, custom runner `scripts/run-tests.ts` (one `ts-node` process per test file).

**Spec (read all three; the rulings are binding):**
- `is-stevens-open/.superpowers/sdd/2026-12-10-localhost-flawless/rulings.md`: "Global" and "Plan C"
- `resort-status/docs/onboarding/whistler-slice5-drivebc-spike.md`: endpoints, corridor, status rules, type map with file:line
- `resort-status/docs/onboarding/whistler-blackcomb.md`: §4 rows 10-13, §4a, §5 Roads, §8
- Also read `is-stevens-open/.superpowers/sdd/2026-12-10-localhost-flawless/p0-report.md` (B1 commute cards in `road-details.ts`).

Repo `is-stevens-open`, branch `fix/vail-page-feed`. Paths below are relative to `is-stevens-open/` unless they say `resort-status/`.

## Global Constraints

- **Start point:** the P0 batch (B1-B3) must be committed first, because `road-details.ts`, `resort-ui-config.ts` and `tests/p0-road-weather-modals.test.ts` are uncommitted in the working tree today. Record the base SHA in the ledger. No deploys. Whistler stays in `UNLAUNCHED_RESORT_KEYS`.
- **WA byte-identical:**
  - Task 1 captures a golden of every WA road output. Every later task must keep `tests/wa-road-golden.test.ts` green without regenerating it.
  - If Plan A's I3 change ("Typical" label) lands before Task 1, capture the golden after it. Never regenerate after Task 1.
  - New optional HTML goes on the same template line as its neighbour (`${a}${b}`), so an empty string adds no bytes.
- **External requests:**
  - User agent: `RESORTSTATUS_USER_AGENT` (`"resortstatus/1.0 (+https://resortstatus.com)"`, `src/fetchers/resort/vail/vail-page-client.ts`).
  - GET only, through `coalescedGet` (`src/fetchers/coalesced-fetch.ts`), with no Origin or Referer.
  - Never work around access controls.
- **Open511 request (the only server-side filters):**
  - `GET {DRIVEBC_OPEN511_BASE_URL}/events?format=json&status=ACTIVE&limit=500&bbox=-123.30,49.28,-122.90,50.20`
  - The default base URL is `https://api.open511.gov.bc.ca`.
  - Do not use `road_name`, `event_type` (returned 500 `error_code 1008`) or `area_id`.
- **Request budget:**
  - One Open511 call serves both status and alerts.
  - The cache is fresh for 2 min and may be served stale for up to 40 min (2x the 20 min day TTL).
  - After a 429, back off 5 min. After a 5xx, a timeout or malformed JSON, back off 60 s. No network call happens during a back-off.
- **Corridor:** waypoints are `[lat, lon]`, taken from DriveBC camera positions (spike §3). F is an addition; see the note under the table.

  | Seg | Allowed road names | Waypoints |
  |---|---|---|
  | A | Highway 1 | 49.3319,-123.0721 → 49.3326,-123.1150 → 49.3431,-123.1554 → 49.3608,-123.2719 |
  | B | Highway 1, Highway 99 | 49.3608,-123.2719 → 49.4566,-123.2373 |
  | C | Highway 99 | 49.4566,-123.2373 → 49.5936,-123.2179 → 49.6239,-123.2062 → 49.6909,-123.1464 → 49.7875,-123.1340 |
  | D | Highway 99 | 49.7875,-123.1340 → 49.8926,-123.1609 → 49.9725,-123.1427 → 50.0454,-123.1265 → 50.0868,-123.0371 |
  | E | Highway 99 | 50.0868,-123.0371 → 50.0946,-122.9929 → 50.1160,-122.9592 → 50.1486,-122.9615 → **F** 50.1556,-122.9546 |

  - F is RIDE-109262's first vertex, which is on Hwy 99. It is added because the spike's last waypoint leaves that event only about 0.9 km away.
  - Matching thresholds: 1000 m for corridor roads, 300 m for "Other Roads". Ignore any vertex north of lat 50.16.
  - A Highway 1 event matches only at a vertex with lon ≤ -123.09.
- **Directions:**
  - Open511 `roads[0].direction` per road:
    - Highway 1: to resort `W`, from resort `E`
    - Highway 99: to resort `N`, from resort `S`
    - `BOTH`: both directions
    - Any other value: both directions, with one warning log per value
  - Display labels (ruling): "To Whistler" and "To North Vancouver".
- **Status strings, overall:** `"Closed"` (both directions closed), `"Partially Open"` (one closed), `"Restrictions"`, `"Advisory"`, `"Open"`.
  - Per direction: the same strings minus "Partially Open".
  - Fetch failure: `status: "Error"` with `error` set. The same shape as WSDOT (`wsdot.ts:~543`). It must never be `"Unavailable"`.
  - Kill switch off: the existing not-wired shape (`status: ROAD_FEED_NOT_WIRED_STATUS`) with `source: "drivebc"`.
- **No chain field exists in Open511.** Text rules are in Task 4. The winter-tire note is static UI copy and never sets `chainsRequired` or `tractionAdvised`.
- **Cameras, in this order:** 1070, 765, 1062, 691, 693, 519.
  - Image URL `https://www.drivebc.ca/images/{id}.jpg`, proxied only for these ids.
  - A camera is STALE when its `Expires` header is older than 60 min.
  - Attribution is shown with the cameras.
- **Road weather:** none in v1.
- **Config getters** (`src/core/config.ts`, read at call time, using the existing `getIntEnv`/`getBoolEnv`):

  | Getter | Default |
  |---|---|
  | `DRIVEBC_ENABLED` | `true` |
  | `DRIVEBC_CAMERAS_ENABLED` | `true` |
  | `DRIVEBC_OPEN511_BASE_URL` | `"https://api.open511.gov.bc.ca"` |
  | `TIMEOUT_DRIVEBC_MS` | `10000` |
  | `DRIVEBC_EVENTS_FRESH_TTL_MS` | `120000` |
  | `DRIVEBC_EVENTS_STALE_TTL_MS` | `2400000` |
  | `DRIVEBC_RATE_LIMIT_BACKOFF_MS` | `300000` |
  | `DRIVEBC_ERROR_BACKOFF_MS` | `60000` |
  | `DRIVEBC_CAMERAS_STALE_MS` | `3600000` |
- **Copy:**
  - No emoji in product copy (`resort-status/docs/website/07-copy-and-tone.md:36`).
  - No agency names in AI prose.
  - Advisor text for DriveBC resorts names no agency and says no "pass".
- **Shared files:** Plan B (slice 4) edits the weather lines of `AI_CONTEXT.md` and `ai-boundary-config.ts`. Touch only the road lines.
- **Tests:**
  - Positive, negative and edge cases for every behaviour.
  - No network: stub `globalThis.fetch`.
  - Fixtures go in `tests/fixtures/drivebc/`.
  - Register every new test file in `scripts/run-tests.ts`, and every new browser module in `scripts/build-ui-helper-browser.js` (checked by `tests/ui-bundle-integrity.test.ts`).
  - `npm run build` is green at the end of each task.
- **Process:** implementers do not commit. The controller commits with `git -C`. Never read `.env` or `.claude/settings.local.json`.

## Review Focus

1. **The lifts tile reads the road check.** `at-glance-lifts.ts:25` takes the first check whose source is not `"wsdot"`, and the road check comes first in `sourceChecks` (`resolver.ts:149`). With `source: "drivebc"`, the Whistler lifts tile would show road data. Expected: the resort check. Pinned in Task 7.
2. **Stale road data presented as current.** During a DriveBC outage the client serves a cached snapshot. If `lastChecked` were "now", the advisor's max-age check would never fire. Expected: `lastChecked` is the snapshot's fetch time; after 40 min the status becomes `"Error"`. Pinned in Task 5.
3. **Markup in event text.** `renderAlertItem` puts `alert.headline` into HTML unescaped (`road-alert-helpers.ts:116`), and the direction cards and notices render DriveBC text too. Expected: DriveBC text is plain (tags and `<` `>` removed) before it leaves the fetcher. Escaping the WSDOT path would break the golden. Pinned in Task 4 (sanitizer) and Task 6 (alert headline).
4. **Planned or ended work treated as live.** Intervals have no offset (`"2026-12-07T15:00/2026-12-10T23:00"`).
   - A future start must not close or restrict the road now.
   - An open-ended interval (`"start/"`) is in effect.
   - Expected: endpoints without an offset are parsed as UTC. They match the `-07:00` local times in the descriptions. Pinned in Task 4.
5. **A DriveBC outage looks like a closure or "no feed yet".**
   - The commute refresh skips Google with "Road closed" when `!isOpen` (`commute.ts:428`).
   - The advisor says "not available for this resort yet" when the status is `"Unavailable"`.
   - Expected: a DriveBC error keeps commute estimates running and reads as missing data. Pinned in Task 5 and Task 10.

---

### Task 1: WA road golden (characterization, before any change)

**Files:**
- Create: `tests/wa-road-golden.test.ts`, `tests/fixtures/wa-road-golden.json`
- Modify: `scripts/run-tests.ts`

**Interfaces:**
- Produces: `tests/fixtures/wa-road-golden.json`, a map from case name to output string or JSON. Later tasks only run this test.

- [ ] **Step 1: Write the test.**
  - At the top, set `process.env.TZ = "America/Los_Angeles"` and pin `Date.now` to `Date.parse("2026-12-10T18:00:00Z")`.
  - With `WRITE_GOLDEN=1` the test writes the JSON. Otherwise it deep-compares the outputs with the file. The runner's env allowlist drops `WRITE_GOLDEN`, so `npm test` always compares.
  - Cases, for each of `stevens-pass`, `crystal-mountain`, `summit-snoqualmie`, `white-pass`, `mt-baker`. Use `window.RESORT_UI_CONFIG = getResortConfig(key).ui` and `window.COMMUTE_CONSTANTS`, as in `tests/p0-road-weather-modals.test.ts`.
  - Road checks (`source: "wsdot"`):
    - `open`: status "Open", details "No restrictions"
    - `partial`: status "Partially Open", eastbound Restrictions "Chains required", westbound Open
    - `closed`: both directions closed, details "Closed for avalanche control"
    - `advisory`: status "Advisory", both directions Advisory
    - `error`: `success: false`, status "Error"
    - `plain`: status "Open", no directions
  - For each road check:
    - `renderRoadDetailsForModal(check, unit, commute, alerts)`. Units: `"imperial"` and `"metric"`. Commute: GOOGLE both, NONE both, `null`. Alerts: `null`, and `assessRoadAlerts` over two fixed WSDOT `NormalizedRoadAlert`s (one closure, one restriction; `lastUpdatedTime` 30 min before the pinned now).
    - `getRoadActionState([check, resortCheck])`
    - `getRoadStatusSummary(check)`
    - `formatRoadStatus(check)`
    - `isRoadOpenOrPartiallyOpen(check)`
    - `renderAtGlanceCommuteTile(null, ui, cls, label, [check, resortCheck])` (the road-rows fallback)
    - `renderAtGlanceLiftsTile([check, resortCheck])`
  - Once:
    - `UISVGHelper.getSourceIcon("wsdot")` and `formatSourceName("wsdot")`
    - `buildResortNotices(null, assessment)`
    - `renderRoadCameraTiles` of two fixed WSDOT cameras
    - `normalizeRoadStatus` of each raw variant (Dates as ISO strings)
- [ ] **Step 2:** Run `WRITE_GOLDEN=1 npx ts-node tests/wa-road-golden.test.ts`, then `npx ts-node tests/wa-road-golden.test.ts`. Expected: the file is written, then PASS.
- [ ] **Step 3: Negative check.** Change one character in one golden string, run the test, expect FAIL, then revert.
- [ ] **Step 4:** Register the test, then run `npm run build`. Expected: green.
- [ ] **Step 5:** Hand back. The controller commits `test(road): WA road output golden before DriveBC`.

### Task 2: Open511 fixtures and client

**Files:**
- Create: `tests/fixtures/drivebc/` (fixtures below), `src/fetchers/road/conditions/drivebc/open511-types.ts`, `src/fetchers/road/conditions/drivebc/open511-client.ts`
- Modify: `src/core/config.ts` (the getters in Global Constraints)
- Test: `tests/fetchers/drivebc-open511-client.test.ts` (registered)

**Fixtures (capture once):**
- Capture with `curl -sS -A "resortstatus/1.0 (+https://resortstatus.com)"`. At most 4 requests, at least 15 s apart; the spike hit 429 at 4 requests in 2 s.
- Synthetic files carry a top-level `"_fixture": "synthetic: <reason>"` key. Captured files carry `"_fixture": "captured <ISO time> <url>"`. The client ignores unknown keys.

| File | Content |
|---|---|
| `open511-bbox.json` | Live: the Global Constraints request |
| `open511-hwy99-roadname.json` | Live: `...&road_name=Highway%2099&status=ACTIVE&limit=500`. Includes Duffey (lon > -122.4) and Delta (lat ~49.09) events |
| `open511-province-closed.json` | Live: one event with `roads[0].state == "CLOSED"`, copied verbatim from `...&status=ACTIVE&limit=500`. If none is live, rebuild RIDE-110132 from spike §2.1, marked synthetic |
| `open511-hwy99-closure.json` | Synthetic: the closed event cloned onto Hwy 99 N at Squamish: `geography {type:"Point", coordinates:[-123.1464, 49.6909]}`, `roads:[{name:"Highway 99", direction:"N", state:"CLOSED"}]`, description "Vehicle incident at Highway 99, 1km South of Valley Drive. Closed. Assessment in progress. Next update: December 10th, 2026 at 7:00pm PCT." |
| `open511-lane-closure.json` | One Hwy 99 event, direction S, `state:"ALL_LANES_OPEN"`, point [-123.13509, 49.7331], description with "Right lane closed." (RIDE-110094/110093 shape; live if present) |
| `open511-chain-up-area.json` | Synthetic: Hwy 99 N, `ALL_LANES_OPEN`, MINOR INCIDENT, point [-123.1427, 49.9725], description "Debris on road at Highway 99, 200m North of Daisy Lake Chain Up Area. Use caution." |
| `open511-hwy1-east.json` | One Highway 1 event at lon -123.03 (RIDE-109411 shape) |
| `open511-empty.json` | `{"events":[],"pagination":{"offset":"0"},"meta":{"version":"v1"}}` |
| `open511-429.html` | The 429 HTML page (captured if hit, else a minimal `<html><body>Too Many Requests</body></html>`) |
| `open511-500.json` | `{"error":{"error_code":1008,"message":"Internal error"}}` |

**Interfaces:**
- Produces (`open511-types.ts`):

  ```ts
  export type Open511Direction = "N" | "S" | "E" | "W" | "BOTH" | string;
  export interface Open511Road { name: string; from?: string; direction?: Open511Direction; state?: "ALL_LANES_OPEN" | "CLOSED" | string }
  export interface Open511Geometry { type: "Point" | "LineString" | "MultiPoint" | "MultiLineString" | string; coordinates: unknown }
  export interface Open511Event {
    id: string; status: string; headline?: string; description?: string; event_type?: string;
    event_subtypes?: string[]; severity?: string; created?: string; updated?: string;
    schedule?: { intervals?: string[] }; roads?: Open511Road[]; geography?: Open511Geometry | null;
    areas?: { id: string; name: string }[];
  }
  ```

- Produces (`open511-client.ts`):

  ```ts
  export type Bbox = readonly [number, number, number, number]; // xmin, ymin, xmax, ymax
  export interface Open511Snapshot { fetchedAt: Date; events: Open511Event[]; stale: boolean }
  export type Open511Result = { ok: true; snapshot: Open511Snapshot } | { ok: false; error: string };
  export function buildOpen511EventsUrl(bbox: Bbox): string;
  export async function getOpen511Events(bbox: Bbox, now?: Date): Promise<Open511Result>;
  export function __resetOpen511ClientForTests(): void;
  ```

  - Cache and in-flight promise are keyed by `bbox.join(",")`.
  - JSON is parsed whatever the content type; a body without an `events` array is an error.
  - 500 events means the list may be truncated: log one warning. Error messages never include the body.

- [ ] **Step 1: Write the failing tests:**
  - `buildOpen511EventsUrl([-123.30,49.28,-122.90,50.20])` equals `https://api.open511.gov.bc.ca/events?format=json&status=ACTIVE&limit=500&bbox=-123.3,49.28,-122.9,50.2`. With `DRIVEBC_OPEN511_BASE_URL=http://127.0.0.1:9999` the URL starts with it.
  - The request sends `User-Agent === RESORTSTATUS_USER_AGENT` and no `Origin` or `Referer`.
  - `open511-bbox.json` → `ok`, events length as in the file, `stale === false`, `fetchedAt` equals the injected now.
  - `open511-empty.json` → `ok`, `events.length === 0`. Empty is valid, not an error.
  - Two concurrent calls → one fetch. A second call within 2 min → no fetch.
  - 429 (`open511-429.html`, status 429) with no cache → `{ok:false}` and an error naming 429. A call 1 min later → no fetch, still an error. A call 5 min 1 s later → fetches.
  - 500 (`open511-500.json`) after a good fetch 10 min earlier → `ok`, `stale === true`, `fetchedAt` is the old time. The same at 41 min → `{ok:false}`. Back-off: no fetch within 60 s of the failure.
  - Malformed bodies (`"not json"`, `{"foo":1}`, `{"events":"x"}`) → `{ok:false}`, never an empty `ok`.
  - Timeout (fetch never resolves; `TIMEOUT_DRIVEBC_MS=50`) → `{ok:false}` within 1 s.
- [ ] **Step 2:** Run `npx ts-node tests/fetchers/drivebc-open511-client.test.ts`. Expected: FAIL (module missing).
- [ ] **Step 3:** Capture the fixtures, then implement the types, the client and the config getters.
- [ ] **Step 4:** Run the test and `npm run build`. Expected: green, golden unchanged.
- [ ] **Step 5:** Hand back. The controller commits `feat(drivebc): Open511 client with single-flight, cache and back-off`.

### Task 3: Corridor config and geometry filter

**Files:**
- Create: `src/fetchers/road/conditions/drivebc/drivebc-corridor.ts`
- Modify: `src/core/resorts/road/types.ts` (replace `DriveBcRoadFetchOptions`), `src/resorts/whistler-blackcomb/road/road-config.ts`
- Test: `tests/fetchers/drivebc-corridor.test.ts` (registered)

**Interfaces:**
- Consumes: `Open511Event` (Task 2).
- Produces (`core/resorts/road/types.ts`):

  ```ts
  export type RoadTravelDirection = "toResort" | "fromResort";
  export interface DriveBcCorridorSegment { key: string; roadNames: readonly string[]; waypoints: readonly (readonly [number, number])[] } // [lat, lon]
  export interface DriveBcRoadFetchOptions {
    bbox: readonly [number, number, number, number];
    segments: readonly DriveBcCorridorSegment[];
    maxDistanceM: number;            // 1000
    otherRoadsMaxDistanceM: number;  // 300
    northCutLat: number;             // 50.16
    roadDirections: Readonly<Record<string, { toResort: string; fromResort: string }>>;
    roadMaxLon?: Readonly<Record<string, number>>; // { "Highway 1": -123.09 }
  }
  ```

- Produces (`drivebc-corridor.ts`):

  ```ts
  export interface CorridorEvent { event: Open511Event; roadName: string; directions: ReadonlySet<RoadTravelDirection> }
  export function filterCorridorEvents(events: readonly Open511Event[], options: DriveBcRoadFetchOptions): CorridorEvent[];
  ```

- Rules:
  - Geometry vertices: Point → 1 vertex; LineString or MultiPoint → its vertices; MultiLineString → flattened.
  - An event matches when the shortest distance is within the threshold. Check every event vertex against every corridor segment (point to segment). For lines, also check every corridor waypoint against every event segment.
  - Projection: equirectangular at lat 49.7.
  - Only vertices with lat ≤ `northCutLat` count, and only on segments whose `roadNames` include the event's road. For a road in `roadMaxLon`, only vertices with lon ≤ that value count.
  - The event's road is the first entry of `roads[]` whose name is a key of `roadDirections`.
  - "Other Roads" (no such entry): keep only if the description matches `/\bHighway (1|99)\b/` and the event is within `otherRoadsMaxDistanceM` of any segment. Directions: both.
  - Null or unknown geometry: keep only when the road is "Highway 99" and `areas` contains `drivebc.ca/1`. Log one warning per event id.
  - Directions come from the Global Constraints rules.

- [ ] **Step 1: Write the failing tests:**
  - With `whistlerBlackcombRoadConditionsConfig.settings` and `open511-bbox.json`: the kept ids match the spike §3 result applied to the captured file. Assert explicitly for each id the file contains: keep 103722, 109262, 110093, 110094; drop 109411, 109404, 110078, 105243, 108146.
  - `open511-hwy99-roadname.json`: no kept event has any vertex with lon > -122.9 or lat < 49.28. Duffey (RIDE-110084, -106693, -110007, -109866) and Delta (RIDE-108717, -107333) are dropped when present.
  - `open511-hwy1-east.json` → dropped. The same event moved to lon -123.20 on segment A → kept, with direction W → `{toResort}`.
  - A Hwy 99 point 900 m from segment C → kept; 1100 m → dropped (edge).
  - A LineString whose vertices are all more than 1 km away but which crosses segment D → kept.
  - A point at lat 50.17 beside the Hwy 99 extension → dropped.
  - "Other Roads" in West Vancouver whose description names "Highway 1", 200 m from segment A → kept; the same without the highway name → dropped; "Highway 17" → dropped.
  - Null geometry: Hwy 99 with area `drivebc.ca/1` → kept; Hwy 1 → dropped; Hwy 99 with area 7 → dropped.
  - Directions: Hwy 99 `N` → toResort; `S` → fromResort; `BOTH` → both; `E` on Hwy 99 → both (and logs once).
  - `filterCorridorEvents([], settings)` → `[]`.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement, and fill the Whistler road config with the Global Constraints values (waypoints A-F).
- [ ] **Step 4:** Run the test and `npm run build`. Expected: green.
- [ ] **Step 5:** Hand back. The controller commits `feat(drivebc): Sea to Sky corridor geometry filter`.

### Task 4: Event classification and per-direction status

**Files:**
- Create: `src/fetchers/road/conditions/drivebc/drivebc-road-status.ts`
- Modify: `src/core/types.ts` (`RoadStatus`)
- Test: `tests/fetchers/drivebc-road-status.test.ts` (registered)

**Interfaces:**
- Consumes: `CorridorEvent` (Task 3).
- Produces (`core/types.ts`):
  - `export type RoadSourceKey = "wsdot" | "drivebc";`
  - `RoadStatus.source: RoadSourceKey`
  - New optional fields on `RoadStatus`: `chainsRequired?: boolean; tractionAdvised?: boolean`. Only DriveBC sets them. Add a JSDoc line to `eastbound`/`westbound`: "to resort / from resort (EASTBOUND convention)".
- Produces (`drivebc-road-status.ts`):

  ```ts
  export type DriveBcLevel = "closed" | "restrictions" | "advisory" | "open";
  export interface ClassifiedDriveBcEvent {
    corridor: CorridorEvent; level: DriveBcLevel; headline: string; description: string; nextUpdate: string | null;
    chainsRequired: boolean; tractionAdvised: boolean; startTime: Date | null; endTime: Date | null; updatedAt: Date | null;
  }
  export function sanitizeOpen511Text(text: string | undefined): string;
  export function isScheduleInEffect(event: Open511Event, now: Date): boolean;
  export function classifyDriveBcEvent(event: CorridorEvent): ClassifiedDriveBcEvent;
  export function deriveDriveBcRoadStatus(events: readonly CorridorEvent[], fetchedAt: Date, now: Date): RoadStatus;
  ```

- Rules (spike §5):
  - `sanitizeOpen511Text`: strip tags, delete `<` and `>`, collapse whitespace, trim.
  - `headline` is the first sentence of the sanitized description (split after `. `). If there is none, use the event type in title case.
  - `nextUpdate` is the sentence that starts with "Next update:", or null.
  - **closed:** `state == "CLOSED"`, or a whole sentence equal (case-insensitive) to "Closed." or "Road closure.".
  - **restrictions:** any of:
    - "single lane alternating"
    - "watch for traffic control"
    - "expect delays"
    - a lane-closed phrase ("lane closed", "lanes closed", "lane closure"), but not "shoulder closed", "rest area closed" or "turn lane closed"
    - a subtype in ICE_COVERED, SNOW_PACKED, SNOW_COVERED, ALMOST_IMPASSABLE
    - severity MAJOR
    - any state other than ALL_LANES_OPEN or CLOSED (log once)
  - **advisory:** INCIDENT, WEATHER_CONDITION or ROAD_CONDITION, and none of the above.
  - **open:** everything else.
  - `chainsRequired`: matches `/chains are required|chain-up required|chains required|commercial vehicles must chain/i`.
  - `tractionAdvised`: matches `/winter tires? required|winter tire/i`.
  - Remove `/chain[- ]up area/gi` from the text before both chain tests.
  - Intervals: `"start/end"`. Endpoints without an offset are UTC. An empty end means open-ended. No schedule means in effect. An unparseable interval counts as in effect, with one log.
  - `deriveDriveBcRoadStatus`:
    - Only in-effect events count.
    - Per direction: the strongest level wins; the default is open.
    - Direction status: `"Closed"`, `"Restrictions"`, `"Advisory"` or `"Open"`.
    - Direction details: `"No active restrictions"` when open. Otherwise the strongest event's headline, plus its `nextUpdate` when closed, plus ` (+N more)` when N more events in that direction share the level.
    - Overall: see Global Constraints. `isOpen` is false only when both directions are closed.
    - `details` is the details of the worst direction.
    - `eastbound` is the to-resort direction and `westbound` the from-resort direction.
    - `lastChecked` is `fetchedAt`. `source` is `"drivebc"`.
    - `chainsRequired` and `tractionAdvised` are the OR over in-effect events.

- [ ] **Step 1: Write the failing tests** (corridor events built with `filterCorridorEvents` from the fixtures, fixed `now`):
  - `open511-hwy99-closure.json` (N, CLOSED):
    - `eastbound.status === "Closed"`
    - `westbound.status === "Open"`
    - overall `"Partially Open"`, `isOpen === true`
    - `eastbound.details` includes "Vehicle incident" and "Next update:"
  - The same event with direction BOTH → overall `"Closed"`, `isOpen === false`.
  - `open511-province-closed.json` classified directly (bypassing the corridor) → `level === "closed"`. Its text contains "Chain Up Area" → `chainsRequired === false`.
  - `open511-lane-closure.json` (S, ALL_LANES_OPEN, "Right lane closed.") → `westbound.status === "Restrictions"`, `eastbound.status === "Open"`, overall `"Restrictions"`, `isOpen === true`. Negative: no direction is "Closed".
  - Text traps, one event each, all ALL_LANES_OPEN MINOR CONSTRUCTION:
    - "Rest area closed." → open
    - "Shoulder closed." → open
    - "Right turn lane closed." → open
    - "Single lane alternating traffic." → restrictions
    - "The road was closed earlier." → not closed
  - `open511-chain-up-area.json` → `level === "advisory"`, `chainsRequired === false`, `tractionAdvised === false`. Chain-wording cases:
    - "Chains required." → `chainsRequired` true
    - "Commercial vehicles must chain up." → true
    - "Winter tires required." → `tractionAdvised` true
  - Severity MAJOR CONSTRUCTION, BOTH (RIDE-109262 shape) → both directions `"Restrictions"`.
  - Unknown state `"SOME_LANES"` → restrictions.
  - Subtype `SNOW_PACKED` → restrictions.
  - Schedule:
    - `"2026-12-11T15:00/"` with now `2026-12-10T18:00Z` → not in effect, status Open
    - `"2026-12-07T15:00/2026-12-10T23:00"` → in effect at `2026-12-10T22:59Z`, not at `23:01Z`
    - no schedule → in effect
    - `"garbage"` → in effect
  - `open511-empty.json` → `status "Open"`, `details "No active restrictions"`, both directions Open, `isOpen === true`, `lastChecked` equals `fetchedAt` (not `now`).
  - `sanitizeOpen511Text('<b>Closed</b>. <script>x</script>')` contains no `<` or `>`.
  - Two restriction events toward the resort → details end with " (+1 more)".
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the test, `npm run type-check` and `npm run build`. Expected: green, golden unchanged.
- [ ] **Step 5:** Hand back. The controller commits `feat(drivebc): per-direction road status from Open511 events`.

### Task 5: Wire the DriveBC road conditions fetcher

**Files:**
- Create: `src/fetchers/road/conditions/drivebc/drivebc-road-conditions.ts`
- Modify:
  - `src/fetchers/road/conditions/road-conditions.ts` (replace the stub and its comment)
  - `src/services/road/service.ts:44-47`
  - `src/core/status-service.ts:~293` (the road `errorSource`)
  - `src/core/commute.ts:~428`
  - `src/resorts/whistler-blackcomb/road/road-config.ts` comment
- Test: `tests/fetchers/drivebc-road-conditions.test.ts` (registered). Update `tests/services/road/service.test.ts` (`testDriveBcFetcherUsesSharedMarker`) and `tests/whistler-blackcomb.test.ts` (allowlist).

**Interfaces:**
- Consumes: `getOpen511Events`, `filterCorridorEvents`, `deriveDriveBcRoadStatus`.
- Produces:
  - `export async function getDriveBcCorridorEvents(settings: DriveBcRoadFetchOptions, now?: Date): Promise<{ ok: true; fetchedAt: Date; stale: boolean; events: CorridorEvent[] } | { ok: false; error: string }>`. Task 6 reuses it, so the fetch is shared.
  - `export async function fetchRoadConditionsFromDriveBc(roadConfig: ResortRoadConfigContract): Promise<RoadStatus>`. Wrong provider key → not-wired shape plus an error log. `DRIVEBC_ENABLED=false` → not-wired shape `{isOpen:false, source:"drivebc", status: ROAD_FEED_NOT_WIRED_STATUS, error:"DriveBC disabled"}`. Client error → `{isOpen:false, source:"drivebc", status:"Error", error, lastChecked: now}`.
  - `export function isRoadClosedForCommute(road: RoadStatus | null): boolean` in `core/commute.ts`. It holds the existing condition plus `&& !(road.source === "drivebc" && road.error)`, and `getSkipReason` uses it.
  - `service.ts`: `chainsRequired = raw?.chainsRequired ?? lowerNotes.includes("chains required")`, and the same pattern for traction. The WSDOT path is unchanged.
  - `status-service.ts`: road `errorSource` = `getResortRoadConfigByKey(resort.key).providerKey`.

- [ ] **Step 1: Write the failing tests.** Stub fetch to serve the fixtures for the Open511 URL:
  - `fetchRoadConditionsByResortKey("whistler-blackcomb")`:
    - with `open511-hwy99-closure.json` → `source "drivebc"`, `status "Partially Open"`, `eastbound.status "Closed"`
    - with `open511-empty.json` → `"Open"`
  - Default (`DRIVEBC_ENABLED` unset) → one fetch to `api.open511.gov.bc.ca`. With `DRIVEBC_ENABLED=false` → `isRoadFeedNotWired(road) === true` and no fetch.
  - 500 with no cache → `status "Error"`, `error` set, `isRoadFeedNotWired === false`.
  - 500 with a cache 10 min old → the cached status, with `lastChecked` 10 min old.
  - `normalizeRoadStatus`:
    - 500 status → `roadClosed === false` and `freshness.available === false`
    - served from a cache 35 min old (max age 30 min, within the 40 min stale window) → `freshness.stale === true`
    - partial closure → `roadClosed === false`, `roadPartial === true`
    - `chainsRequired` comes from `raw.chainsRequired`: a DriveBC status with details "Albert Canyon Chain Up Area" and `chainsRequired: false` → `false`
    - a WSDOT raw with "chains required" in details and no flag → `true`
  - `isRoadClosedForCommute`:
    - DriveBC error → false
    - DriveBC both closed → true
    - DriveBC not wired → false
    - WSDOT `{isOpen:false, error:"x"}` → true (unchanged)
    - `null` → false
  - `getStatus(true, undefined, getResortConfig("whistler-blackcomb"))` (recording fetch, as in `tests/whistler-blackcomb.test.ts`) gives one Open511 call. The status and the alerts of Task 6 share it.
- [ ] **Step 2: Update existing tests.**
  - `service.test.ts`: the DriveBC marker test runs with `process.env.DRIVEBC_ENABLED = "false"`.
  - `whistler-blackcomb.test.ts`: add `"api.open511.gov.bc.ca"` and `"www.drivebc.ca"` to `WHISTLER_ALLOWED_HOSTS`. In the road modal test, find the check with `source === "drivebc"`.
  - Run both. Expected: FAIL before Step 3.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the new and updated tests, the golden and `npm run build`. Expected: green.
- [ ] **Step 5:** Hand back. The controller commits `feat(drivebc): live Sea to Sky road status for Whistler`.

### Task 6: DriveBC road alerts

**Files:**
- Create: `src/fetchers/road-alerts/drivebc/drivebc-road-alerts.ts`, `src/resorts/whistler-blackcomb/road/alert-config.ts`
- Modify:
  - `src/core/road-alerts/types.ts:7-9` and `:27-34`
  - `src/core/road-alerts/road-alert-service.ts`
  - `src/core/road-alerts/road-alert-config-registry.ts`
  - `src/helpers/ui-notices/notice-builder.ts:94`
  - `src/helpers/ui-formatting/formatting-helpers.ts:84`
- Test: `tests/road-alerts/drivebc-road-alerts.test.ts` (registered)

**Interfaces:**
- Consumes: `getDriveBcCorridorEvents` (Task 5), `classifyDriveBcEvent`, `isScheduleInEffect` (Task 4), `dedupeAlerts`, `assessRoadAlerts`.
- Produces:
  - `NormalizedRoadAlertSource` gains `"open511-drivebc"`.
  - `NormalizedRoadAlertLocation` gains `geometry?: { type: string; coordinates: unknown } | null`.
  - `export function toDriveBcRoadAlert(c: ClassifiedDriveBcEvent): NormalizedRoadAlert`:
    - `id` = `open511-drivebc:${event.id}`; `source` = `"open511-drivebc"`
    - `headline` = `c.headline`; `extendedDescription` = `c.description`
    - severity by level: closed → `"closure"` (`roadClosed: true`); restrictions → `"restriction"`; advisory → `"advisory"`; open → `"construction"` for CONSTRUCTION, `"incident"` for INCIDENT, `"weather"` for WEATHER_CONDITION and ROAD_CONDITION, else `"unknown"`
    - location: `{roadName, direction: roads[0].direction ?? null, milepost fields null, descriptions null, geometry}`
    - `eventCategory` = `event_type`; `eventStatus` = `roads[0].state`; `region` = `areas[0].name`
    - times: start, end and `updated`
    - `sourceUrl: null`, so the UI links `roadConditionsUrl`
  - `export async function fetchDriveBcRoadAlerts(resortKey: ResortKey, now: Date): Promise<NormalizedRoadAlert[]>`. Throws on client error, so the service returns null.
  - `fetchAndAssessRoadAlerts`: when `primarySource === "open511-drivebc"` (checked before the empty-`routeFilters` guard), fetch, dedupe, then `assessRoadAlerts(active, [], [])`. Active means in effect now. The semantic normalizer and the milepost matcher do not run for DriveBC. Open511 ACTIVE has no reopened events, so recent is empty in v1.
  - `whistlerRoadAlertConfig`: `{resortKey:"whistler-blackcomb", primarySource:"open511-drivebc", routeFilters:[], keywordIncludes:[], keywordExcludes:[], ignoreSeasonalClosuresBeyondPrimaryAccess:false}`. Register it.
  - `notice-builder`: `sourceLabel` is `"DriveBC"` when `alert.source === "open511-drivebc"`, else `"WSDOT"`. `formatSourceName` adds `drivebc: "DriveBC"`.

- [ ] **Step 1: Write the failing tests:**
  - Closure fixture → `hasActiveClosure === true`, `userNotice` starts with "Possible road closure: Vehicle incident at Highway 99", `downgradeLevel === "major"`.
  - Lane closure → `severity "restriction"`, `hasActiveClosure === false`, `hasActiveMajorDisruption === true`.
  - Chain-up-area fixture → `severity "advisory"`, `roadClosed === false`.
  - Empty fixture → no alerts, `userNotice === null`.
  - Future-start event → not in `relevantActiveAlerts`.
  - Duffey/Delta events from `open511-hwy99-roadname.json` → absent.
  - A description containing `<img src=x onerror=1>` → the headline and `renderRoadAlertSection` output contain no `<img`.
  - 500 → `fetchAndAssessRoadAlerts(whistlerRoadAlertConfig)` returns `null`.
  - `buildResortNotices(null, assessment)` gives a DriveBC alert with `sourceLabel === "DriveBC"`. `formatSourceName("drivebc") === "DriveBC"`.
  - `getRoadAlertConfig("whistler-blackcomb")?.primarySource === "open511-drivebc"`.
  - The Stevens config path still calls the WSDOT fetcher (spy), and the golden stays green.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run it, the golden, `tests/road-alerts/*.test.ts` and `npm run build`. Expected: green.
- [ ] **Step 5:** Hand back. The controller commits `feat(drivebc): road alerts for the Sea to Sky corridor`.

### Task 7: Find the road check by provider, not by `"wsdot"`

**Files:**
- Modify:
  - `src/helpers/ui-road/road-helpers.ts`, `src/helpers/ui-road/index.ts`, `src/helpers/ui-helper.ts` (export to `window.UIHelper`)
  - `src/helpers/ui-road/road-action-helpers.ts:21`
  - `src/helpers/ui-tiles/at-glance-lifts.ts:25`
  - `src/helpers/ui-icons/ui-svg-helper.ts:849`
  - `public/app.js:280, :560, :717`
- **Do not change** `summary-helpers.ts:193`. DriveBC must keep taking the plain-string path there.
- Test: `tests/road-source-check.test.ts` (registered)

**Interfaces:**
- Produces (in `road-helpers.ts`, which is already in the browser bundle):

  ```ts
  export function isRoadSourceKey(source: string | null | undefined): source is RoadSourceKey;
  export function isRoadSourceCheck(check: Pick<SourceCheck, "source"> | null | undefined): boolean;
  export function findRoadSourceCheck(checks: SourceCheck[] | null | undefined): SourceCheck | undefined;
  ```

  - `app.js` uses `window.UIHelper.findRoadSourceCheck(data.sourceChecks)` at all three sites.

- [ ] **Step 1: Write the failing tests:**
  - `isRoadSourceKey`: `"wsdot"` and `"drivebc"` → true; `"whistler-blackcomb"`, `""`, `undefined` → false.
  - `findRoadSourceCheck([drivebcCheck, resortCheck]) === drivebcCheck`; `[]` → `undefined`.
  - `renderAtGlanceLiftsTile([drivebcCheck, whistlerResortCheck])` renders the resort's lift counts. Negative: it does not render the road status text.
  - `getRoadActionState([drivebcPartialClosed, resortCheck]).actionClass === " at-glance-action-danger"`; `[drivebcOpen, resortCheck]` → `""`.
  - `UISVGHelper.getSourceIcon("drivebc") === UISVGHelper.getSourceIcon("wsdot")`.
  - `public/app.js` contains no `source === "wsdot"` (string check) and has 3 calls to `findRoadSourceCheck`. The bundle exposes it (`tests/ui-bundle-integrity.test.ts` style vm load).
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run it, the golden, `tests/ui-bundle-integrity.test.ts` and `npm run build`. Expected: green.
- [ ] **Step 5:** Hand back. The controller commits `refactor(road): road check found by provider, not by WSDOT`.

### Task 8: Direction labels, modal cards and tile rows

**Files:**
- Modify:
  - `src/core/resorts/ui/resort-ui-config.ts`
  - `src/resorts/whistler-blackcomb/config/resort-config.ts`
  - `src/helpers/ui-tiles/road-details.ts` (generic path only, `:299-339`)
  - `src/helpers/ui-road/road-helpers.ts` (`getRoadStatusSummary`)
  - `src/helpers/ui-tiles/commute.ts:~215-227`
  - `tests/p0-road-weather-modals.test.ts` only if an assertion conflicts (it should not)
- Test: `tests/road-direction-labels.test.ts` (registered)

**Interfaces:**
- Produces:
  - `ResortUiConfig.roadDirectionLabels?: { toResort: string; fromResort: string }`. Whistler sets `{ toResort: "To Whistler", fromResort: "To North Vancouver" }`.
  - `export function getRoadDirectionLabels(ui: Pick<ResortUiConfig, "roadDirectionLabels">): { toResort: string; fromResort: string; toResortShort: string; fromResortShort: string }`. The default is `Eastbound` / `Westbound` / `EB` / `WB`. A configured label is also its short form.
  - `getRoadStatusSummary(check, labels = getRoadDirectionLabels(getDefaultResortUiConfig()))` uses the short labels in place of the literal `EB`/`WB`.
  - The commute fallback rows use the long labels in place of the literal "Eastbound"/"Westbound".
  - `road-details.ts` generic path:
    - A direction gets a card when it has a live estimate **or** the check has per-direction data (`check.eastbound` / `check.westbound`).
    - The header label is `roadDirectionLabels.toResort` / `.fromResort` when configured, else the P0 label (`commuteLabelOutbound` / `Inbound`).
    - When configured and the direction has a live estimate, the commute block has a `source-direction-card-commute-header` line holding the commute label, as in the WSDOT layout.
    - A card without a live estimate has no commute block.

- [ ] **Step 1: Write the failing tests** (Whistler window, DriveBC checks from Task 4 outputs):
  - Partial closure plus GOOGLE commute → 2 cards. Text includes "To Whistler", "Closed - Vehicle incident", "To North Vancouver", "Open - No active restrictions", "North Vancouver → Whistler". No "Eastbound" or "Westbound".
  - The same with commute `null` → still 2 cards, no "Distance", and the "View on DriveBC" link.
  - The not-wired stub (no per-direction data) plus commute `null` → no cards (the P0 rule holds).
  - `getRoadStatusSummary(partialToResortClosed, whistlerLabels).text === "To Whistler Closed"`; from-resort restrictions → `"To North Vancouver Restrictions"`.
  - The commute fallback tile for Whistler (commute null, DriveBC check) shows "To Whistler" and "To North Vancouver" rows. The Stevens equivalent is covered by the golden.
  - `getRoadDirectionLabels({})` → the defaults.
  - All 10 tests in `tests/p0-road-weather-modals.test.ts` stay green.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run it, the P0 test, the golden and `npm run build`. Expected: green.
- [ ] **Step 5:** Hand back. The controller commits `feat(road): Whistler direction labels in road cards and tile`.

### Task 9: Winter-tire seasonal note and DriveBC attribution in the road modal

**Files:**
- Modify: `src/core/resorts/ui/resort-ui-config.ts`, `src/resorts/whistler-blackcomb/config/resort-config.ts`, `src/helpers/ui-road/road-helpers.ts`, `src/helpers/ui-tiles/road-details.ts`, `src/styles/` (one small rule for the two blocks, reusing `modal-conditions-text` tokens)
- Test: `tests/road-seasonal-note.test.ts` (registered)

**Regulation check (required before Step 3):**
- Open the official pages and record in the ledger the exact sentence, the page URL and the date checked. Use the URL actually loaded.
- Pre-check (planner, 2026-12-10):
  - `https://www2.gov.bc.ca/gov/content/transportation/driving-and-cycling/traveller-information/seasonal/winter-driving` says "Drivers must obey winter tire and chain signs throughout the province from October 1 to April 30" and "For select highways not located through mountain passes and/or high snowfall areas, tire and chain requirements end March 31."
  - The South Coast map linked from `.../winter-driving/winter-tire-and-chain-up-routes`, `https://www2.gov.bc.ca/assets/gov/driving-and-transportation/driving/winter/pdfs/southcoastmap.pdf` (titled "Tires&Chains_SouthCoast_Map-Mar17-2021"), draws Hwy 99 Horseshoe Bay–Whistler–Pemberton in the **October 1 – March 31** colour. Hwy 1 North Vancouver–Horseshoe Bay is not designated.
  - This contradicts the spike's "Oct 1 to Apr 30" [I].
- Use the dates the official source shows today. If they differ from the pre-check, update the copy and the dates below and note it in the ledger. If they cannot be confirmed on gov.bc.ca, stop and report.

**Interfaces:**
- Produces:

  ```ts
  export interface RoadSeasonalNote { text: string; linkLabel: string; linkUrl: string; activeFrom: { month: number; day: number }; activeTo: { month: number; day: number }; timeZone: string }
  // ResortUiConfig: roadSeasonalNote?: RoadSeasonalNote; roadDataAttribution?: { text: string; links: readonly { label: string; url: string }[] }
  export function isRoadSeasonalNoteActive(note: RoadSeasonalNote, now: Date): boolean; // inclusive; handles a season that wraps the new year
  ```

- Whistler values (copy is fixed; dates per the check above):
  - `roadSeasonalNote`:
    - `text`: "Winter tires are required on Highway 99 from Horseshoe Bay to Whistler from October 1 to March 31."
    - `linkLabel`: "BC winter tire and chain rules"
    - `linkUrl`: the verified routes page URL
    - `activeFrom {10,1}`, `activeTo {3,31}`, `timeZone "America/Vancouver"`
  - `roadDataAttribution`:
    - `text`: "Road events: DriveBC / BC Ministry of Transportation and Transit. Contains information licensed under the Open Government Licence – British Columbia."
    - `links`: `[{label:"DriveBC", url:"https://www.drivebc.ca/"}, {label:"Open Government Licence – BC", url:"https://www2.gov.bc.ca/gov/content/data/open-data/open-government-licence-bc"}]`. Check that both return 200 and record the result.
- Rendering:
  - In `renderRoadDetailsForModal`, the note follows the conditions text on the same template line (`${conditionsTextHtml}${seasonalNoteHtml}`). It shows only when configured and active.
  - The attribution follows the "View on" link on the same line (`${wsdotLinkHtml}${attributionHtml}`).
  - All text goes through `escapeHtml`. Links use `target="_blank" rel="noopener noreferrer"`.

- [ ] **Step 1: Write the failing tests:**
  - `isRoadSeasonalNoteActive` (Whistler note):
    - `2026-10-01T07:00:00Z` (Oct 1, 00:00 Vancouver) → true
    - `2026-09-30T23:00:00Z` (Sep 30 Vancouver) → false
    - `2027-03-31T18:00:00Z` → true
    - `2027-04-01T18:00:00Z` → false
    - `2026-12-10T18:00:00Z` → true
    - `2027-01-15` → true (wrap)
    - `2026-07-01` → false
  - Whistler modal on 2026-12-10 → contains the note text, the link URL and the attribution text. The same in July → no note, but the attribution is still there.
  - The note never sets `chainsRequired` or `tractionAdvised`: `normalizeRoadStatus` of a Task 4 Open status → both false.
  - Stevens modal → golden unchanged. No "Winter tires are required" and no "Open Government Licence".
  - A note text containing `<b>` renders escaped.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Do the regulation check, then implement.
- [ ] **Step 4:** Run it, the golden and `npm run build`. Expected: green.
- [ ] **Step 5:** Hand back with the regulation sentences and URLs. The controller commits `feat(whistler): winter tire season note and DriveBC attribution`.

### Task 10: Advisor and AI inputs for DriveBC

**Files:**
- Modify:
  - `src/services/road/types.ts`, `src/services/road/service.ts`
  - `src/advisor/AdvisorTypes.ts:~341`, `src/advisor/AdvisorContextBuilder.ts:~461`
  - `src/advisor/AdvisorText.ts`, `src/advisor/AdvisorHardStops.ts:33-45, 251, 300`, `src/advisor/RoadRiskEvaluator.ts:12-15`
  - `src/services/ai-summary/sanitizer/rules/provider-scrub.ts:6`, `src/services/ai-summary/sanitizer/rules/numeric-scrub.ts:7`
  - `src/resorts/whistler-blackcomb/config/AI_CONTEXT.md` (road lines only), `src/resorts/whistler-blackcomb/config/ai-boundary-config.ts` (road lines only)
- Test: `tests/advisor/drivebc-advisor.test.ts` (registered; copy the `makeContext` pattern from `tests/no-data-states.test.ts`)

**Interfaces:**
- Produces:
  - `NormalizedRoadStatus.roadSource: RoadSourceKey | null` (`raw?.source ?? null`) and `AdvisorContext.roadSource?: RoadSourceKey | null`.
  - `ADVISOR_TEXT` additions:
    - `reasons.ROAD_CLOSED_BOTH_DIRECTIONS: "Road closed in both directions"`
    - `cautions.CHAINS_REQUIRED_ON_ROAD: "Chains required on the highway"`
    - `cautions.ROAD_STATUS_MISSING: "Road status is missing"`
    - `formatRoadStatusStale(ageMin, maxMin)` → `"Road status is stale (${ageMin} min old, max ${maxMin} min)"`
  - When `roadSource === "drivebc"`, the advisor uses these strings in place of `PASS_CLOSED`, `CHAINS_REQUIRED_ON_PASS` and the two "WSDOT road status…" texts. Any other value, including `undefined`, keeps today's text exactly. The not-wired branch keeps "Road conditions are not available for this resort yet".
  - `requiredInputs.wsdot` keeps its name (a legacy key, onboarding §5).
  - `PROVIDER_NAME_PATTERN` adds `\bdrivebc\b|\bopen511\b`. `ROAD_NAME_PATTERN` adds `BC` to the prefix group.
  - `AI_CONTEXT.md` Access: replace "No road feed is available yet. Do not state road conditions." with "Road status for Hwy 99 and Hwy 1 (North Vancouver to Horseshoe Bay) comes from the live road feed. State road conditions only from live data."
  - Boundary: replace the "Do not state road conditions…" conclusion with "Do not state road conditions that are not in the live road data." Keep the Hwy 99 route quirk.

- [ ] **Step 1: Write the failing tests:**
  - DriveBC context, both directions closed, today → reasons include "Road closed in both directions" and nothing matches `/pass|WSDOT|DriveBC/i`. For `"tomorrow"` the reasons include the same text and no "Pass is closed".
  - DriveBC partial closure (`roadClosed: false`, `hasActiveClosureAlert: true`) → no hard stop. Reasons include the existing `ROAD_CLOSURE_ALERT_ACTIVE` text, and the caution is the alert `userNotice`.
  - DriveBC `chainsRequired: true` → caution "Chains required on the highway". With `chainsRequired: false` and `roadNotes` "Albert Canyon Chain Up Area" → no chains caution.
  - DriveBC data unavailable (fetch error, `roadFeedNotWired: false`) → "Road status is missing", not "not available for this resort yet". Stale → "Road status is stale (41 min old, max 30 min)".
  - WSDOT or `undefined` `roadSource` → "Pass is closed", "Chains required on the pass" and "WSDOT road status is missing" exactly. The existing F5, advice-route and reason-formatter tests stay green unchanged.
  - `formatReasonRow("Road closed in both directions")` → label "Road closed". `formatReasonRow("Chains required on the highway")` → label "Chains".
  - Provider scrub flags "DriveBC says" and "Open511". The numeric scrub does not flag "BC 99", "Hwy 99" or "Highway 1".
  - The Whistler boundary context no longer contains "There is no road feed".
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run it, `tests/advisor/*.test.ts`, `tests/no-data-states.test.ts`, the golden and `npm run build`. Expected: green.
- [ ] **Step 5:** Hand back. The controller commits `feat(advisor): DriveBC road inputs with provider-neutral wording`.

### Task 11: DriveBC road cameras

**Files:**
- Create: `src/fetchers/road/cameras/drivebc/drivebc-road-cameras.ts`
- Modify:
  - `src/core/resorts/road-cameras/types.ts:20-25`
  - `src/resorts/whistler-blackcomb/road-cameras/road-cameras-config.ts`
  - `src/fetchers/road/cameras/road-cameras.ts` (replace the 501 stub; the wsdot-mismatch branch returns a 500 `{"error":"Road camera provider mismatch"}`)
  - `src/fetchers/road/cameras/wsdot/wsdot-cameras.ts` (export `readResponseBytes` and `ALLOWED_IMAGE_CONTENT_TYPES` only; no behaviour change)
  - `src/core/types.ts` (camera response fields)
  - `src/helpers/ui-tiles/cameras.ts`
  - `public/app.js` (`openCamerasModal`)
  - `src/resorts/whistler-blackcomb/config/resort-config.ts` (`hasRoadCameras: true`)
  - `tests/whistler-blackcomb.test.ts:127` (now `true`)
- Test: `tests/drivebc-road-cameras.test.ts` (registered)

**Interfaces:**
- Produces:

  ```ts
  export interface DriveBcCameraConfig { id: number; title: string; roadName: string; direction: string; lat: number; lon: number }
  export interface DriveBcRoadCameraSettings { groups: readonly { key: string; title: string; cameras: readonly DriveBcCameraConfig[] }[] }
  // core/types.ts: WsdotCamera gains imageUpdatedAt?: string; WsdotCamerasApiResponse gains attribution?: { text: string; linkUrl: string; licenceUrl: string }
  export async function refreshDriveBcRoadCameraHealth(settings: DriveBcRoadCameraSettings, now?: Date): Promise<void>;
  export function getDriveBcRoadCamerasApiResponse(settings: DriveBcRoadCameraSettings): RoadCamerasApiResponse;
  export async function getDriveBcRoadCameraImage(settings: DriveBcRoadCameraSettings, cameraId: string): Promise<RoadCameraImageResponse>;
  export function renderRoadCameraAttribution(data: Pick<RoadCamerasApiResponse, "attribution"> | null | undefined): string; // in cameras.ts; "" when absent
  export function __resetDriveBcCameraStateForTests(): void;
  ```

- Whistler group: `{ key: "primary", title: "Sea to Sky", cameras: [...] }`, in the spike §7 order. Each camera has `roadName` "Highway 99", except 1070 which is "Highway 1".

  | id | title | direction | lat | lon |
  |---|---|---|---|---|
  | 1070 | Horseshoe Bay | W | 49.3608 | -123.2719 |
  | 765 | Lions Bay | N | 49.4566 | -123.2373 |
  | 1062 | Valley Drive, Squamish | N | 49.6909 | -123.1464 |
  | 691 | Daisy Lake | N | 49.9725 | -123.1427 |
  | 693 | Brew Creek | N | 50.0454 | -123.1265 |
  | 519 | Whistler Village Gate | N | 50.1160 | -122.9592 |

- Behaviour:
  - Image:
    - Only configured ids; anything else → 404 with no fetch. Non-numeric → 400.
    - Fetch `https://www.drivebc.ca/images/{id}.jpg` with the user agent, `WSDOT_CAMERAS_IMAGE_TIMEOUT_MS` and `WSDOT_CAMERAS_IMAGE_MAX_BYTES`. Content type must be in the allowed set.
    - Cache: fresh 60 s (`WSDOT_CAMERAS_IMAGE_TTL_MS`). On upstream failure, serve the cached image for up to 5 min (`WSDOT_CAMERAS_IMAGE_STALE_TTL_MS`), then 502.
    - Single-flight per id. Response headers: `Cache-Control: public, max-age=60`.
    - Record `Expires` as the image update time.
  - Health:
    - `HEAD` each configured image, sequentially, during the scheduler's existing per-resort camera health call.
    - 200 + `Expires` within `DRIVEBC_CAMERAS_STALE_MS` (or in the future) → OK. Older → STALE. Missing or invalid `Expires` → OK with no `imageUpdatedAt`. Non-2xx or timeout → DOWN. A 405 on HEAD → fall back to a GET of the image.
  - API response:
    - `providerKey "drivebc"`, `providerLabel "DriveBC"`, `imageProxyBasePath "/api/road-cameras"` (the route rewrites it), `groups` with `health`/`imageUpdatedAt`
    - `summary.primary` counts; `widespreadUnreliable` = all primary not OK
    - `attribution`: text "Cameras: DriveBC / BC Ministry of Transportation and Transit. Contains information licensed under the Open Government Licence – British Columbia.", `linkUrl` `https://www.drivebc.ca/cameras`, and the licence URL from Task 9
  - `DRIVEBC_CAMERAS_ENABLED=false` → `getApiResponse` returns null, so the route answers 503 and the modal shows "Camera data unavailable."
  - `renderRoadCameraTiles`: when `camera.health === "STALE"` and `imageUpdatedAt` is set, `camera-meta` contains `Image from ${formatRelativeTime(imageUpdatedAt)} ago`. Otherwise it is unchanged. Only DriveBC sets `imageUpdatedAt`, so WSDOT tiles stay byte-identical.
  - `app.js`: `return \`<div class="cameras-grid">${tilesHtml}</div>${window.UIHelper.renderRoadCameraAttribution(data)}\`;`

- [ ] **Step 1: Write the failing tests** (stubbed fetch):
  - API response: 6 cameras in the order `[1070, 765, 1062, 691, 693, 519]`, `providerLabel "DriveBC"`, attribution text present.
  - Image proxy, id 519: 200 `image/jpeg` → the bytes are returned and the URL is exactly `https://www.drivebc.ca/images/519.jpg`. A second call within 60 s → no fetch. Upstream 500 after 2 min → cached bytes. After 6 min → 502.
  - Ids `522` (real but not configured), `../519` and `abc` → 404 or 400, no fetch.
  - `text/html` content type → 502, not cached. A body over the max bytes → 502.
  - Health:
    - `Expires` 10 min ago → OK, `imageUpdatedAt` set
    - 61 min ago → STALE, and the tile shows "Image from"
    - missing `Expires` → OK
    - 404 → DOWN
    - HEAD 405 → falls back to GET
  - `DRIVEBC_CAMERAS_ENABLED=false` → `getRoadCamerasApiResponseByResortKey("whistler-blackcomb") === null`.
  - `renderRoadCameraAttribution(null) === ""`. The WSDOT camera tiles and the response shape (no `attribution` key) stay unchanged in the golden. `getResortConfig("whistler-blackcomb").uiOverrides.hasRoadCameras === true`.
  - Every request sends `RESORTSTATUS_USER_AGENT`.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run it, `tests/wsdot-cameras*.test.ts`, `tests/ui-wsdot-cameras.test.ts`, the golden, `tests/ui-bundle-integrity.test.ts` and `npm run build`. Expected: green.
- [ ] **Step 5:** Hand back. The controller commits `feat(drivebc): Sea to Sky road cameras with attribution`.

### Task 12: Localhost Gate (controller)

- [ ] **Step 1: Build and start.** Run `npm run build`. Stop any old :3001 server, then start:

  ```bash
  ALLOWED_RESORT_KEYS=stevens-pass,crystal-mountain,summit-snoqualmie,white-pass,mt-baker,whistler-blackcomb AI_SUMMARY_ENABLED=false PORT=3001 node dist/core/server.js 2>&1 | tee /tmp/righton-slice5.log
  ```

- [ ] **Step 2: curl.**
  - `/api/v2/status?resortKey=whistler-blackcomb`:
    - the road check has `source "drivebc"` and `success true`
    - `eastbound` and `westbound` are present
    - `lastChecked` is within the last few minutes
    - `roadAlertAssessment` is present
  - `/api/v2/advice?resortKey=whistler-blackcomb`: the road reasons and cautions are provider-neutral (no "pass", "WSDOT" or "DriveBC").
  - `/api/v2/road-cameras?resortKey=whistler-blackcomb`: 6 cameras in order, with attribution.
  - Each image: `/api/v2/road-cameras/<id>/image?resortKey=whistler-blackcomb` returns 200 `image/jpeg`. `/api/v2/road-cameras/522/image?resortKey=whistler-blackcomb` returns 404.
- [ ] **Step 3: Cross-check with drivebc.ca.**
  - Open `https://www.drivebc.ca/` (Hwy 99 and Hwy 1 West Vancouver/North Vancouver). Record in the ledger: every event DriveBC shows between Lonsdale and Whistler Village, its direction and its state.
  - Each one must appear in the alerts, with the same direction effect on the cards. No Duffey, Pemberton or Delta event may appear.
  - Compare one event's start and end time on drivebc.ca with the modal and the API (spike open question 3, the "PCT"/`-07:00` offsets). Record any 1 h skew as a finding.
- [ ] **Step 4: Closure end to end** (no live Hwy 99 closure exists).
  - Copy `tests/fixtures/drivebc/open511-hwy99-closure.json` to `/tmp/drivebc-fixture/events`.
  - Run `python3 -m http.server 8511 --directory /tmp/drivebc-fixture`.
  - Restart the app with `DRIVEBC_OPEN511_BASE_URL=http://127.0.0.1:8511` added.
  - Expected:
    - tile "To Whistler Closed" (danger action)
    - modal cards "To Whistler: Closed - Vehicle incident…" and "To North Vancouver: Open"
    - 1 alert
    - the advisor shows the closure-alert reason and no hard stop (partial)
    - the commute still refreshes, with no "Road closed" skip in the log
  - Then serve `open511-empty.json` → "Open", no alerts.
  - Then stop the fixture server and wait past the back-off → the log shows the back-off and no request burst. After 40 min (or with `DRIVEBC_EVENTS_STALE_TTL_MS=60000` for this run) the road shows "Error" and the advisor shows "Road status is missing".
  - Restart without the override.
- [ ] **Step 5: Chrome** (isolated context), `/?resortKey=whistler-blackcomb`, desktop and 390 px wide, metric (`en-CA`) and imperial (`en-US`).
  - Road tile; open the Road Conditions modal; the seasonal note (December) and attribution; both direction cards; alerts expand; the "View on DriveBC" link.
  - The Road Cameras button and modal: 6 images load, then attribution. Check the image freshness on the server log.
  - The advisor tile and modal road reasons.
  - Every other tile still opens.
  - No console errors; no "null", "NaN", "undefined", "Eastbound", "Westbound", "WSDOT" or "pass" (as a road) in the page text. Take screenshots.
- [ ] **Step 6: WA regression.**
  - For each WA resort, save `/api/v2/status` `sourceChecks` (road entry) and the rendered road modal HTML (via `window.UIHelper.renderRoadDetailsForModal` in the console) at the base SHA and at this build, using the same dev time override and the same cached upstream data, then diff. Expected: identical, or a difference explained only by live data changing between the two runs. If unsure, re-run both back to back.
  - The golden test passes in `npm run build`.
  - Chrome: Stevens and Crystal road modal and road cameras unchanged; screenshots.
- [ ] **Step 7: Log check.**
  - Open511 requests: at most one per refresh, all with the honest user agent, no burst.
  - No `wsdot.wa.gov` request for Whistler. No `drivebc.ca` or `open511` request for WA resorts.
- [ ] **Step 8:** Record the results in the ledger. No deploy.

### Task 13: Docs (controller, resort-status)

- Modify `resort-status/docs/onboarding/whistler-blackcomb.md`:
  - §6 slice 5: done, with its commit range and gate results.
  - §4 rows 10-13: point to the spike corrections (bbox works; road_name misses Hwy 1; road weather skipped).
- Modify `resort-status/docs/onboarding/whistler-slice5-drivebc-spike.md` §5 rule 6: correct the winter-tire dates to the verified ones, citing the Task 9 URL.
- Modify `resort-status/docs/website/02-data-sources.md`: add rows for Open511 events (Official-public, L, kill switch `DRIVEBC_ENABLED`) and DriveBC camera images (Official-public with the OGL-BC dataset; image terms [I], M, kill switch `DRIVEBC_CAMERAS_ENABLED`), with the attribution text.
- Commit in resort-status (main allowed).

## Out of scope

- DriveBC road weather (slice 6).
- Open511 ARCHIVED events for a "recently reopened" signal: BC has no recent-closure signal in v1.
- Renaming `requiredInputs.wsdot`.
- "Pass" wording in the AI prompt.
- Mapping BC "Vehicle incident" to the collision closure cause: it stays "unknown", because the shared regex is WA-visible.
- Making Whistler public.

## Self-review (planner)

- **Spec coverage:**
  - Rulings Plan C: corridor (Task 3), labels (Task 8), status rules and the chain-up trap (Task 4), static note with gov.bc.ca citation (Task 9), cameras in order with proxy, attribution and Expires freshness (Task 11), road weather skipped (Out of scope), advisor and generalized checks (Tasks 7 and 10).
  - Rulings Global: localhost gate (Task 12), tests and registration (every task), reuse (coalescedGet, user agent, assessRoadAlerts, dedupeAlerts, image byte reader), WA byte-identical (Task 1 golden), honest UA, single-flight, cache, back-off (Task 2), no emoji (Global Constraints).
  - Spike §6 type map: every row lands in a task or is explicitly kept: `summary-helpers.ts:193` stays, the advisor key stays.
  - Onboarding §5 Roads: substring checks become provider-specific (Task 5); BC added to `ROAD_NAME_PATTERN` (Task 10).
- **Requested fixtures:**
  - live closure: `open511-province-closed.json`
  - ALL_LANES_OPEN lane closure: `open511-lane-closure.json`
  - Chain Up Area: `open511-chain-up-area.json`, plus the closed fixture text
  - Duffey/Delta: `open511-hwy99-roadname.json`
  - Hwy 1 east of -123.09: `open511-hwy1-east.json`
  - empty: `open511-empty.json`
  - 429/500: `open511-429.html`, `open511-500.json`
  - Camera proxy, attribution and stale Expires: Task 11.
- **Type names, checked across tasks:**
  - `RoadSourceKey`, `RoadTravelDirection`, `DriveBcRoadFetchOptions`, `CorridorEvent`
  - `ClassifiedDriveBcEvent`, `getDriveBcCorridorEvents`, `toDriveBcRoadAlert`
  - `findRoadSourceCheck`, `getRoadDirectionLabels`, `RoadSeasonalNote`, `renderRoadCameraAttribution`
- **Deviations from the spike, with reasons:**
  - waypoint F (RIDE-109262 margin)
  - fetch failure status "Error", not "Unavailable" (Review Focus 5)
  - static camera metadata, no CSV and no undocumented JSON, because the six ids are fixed by ruling
  - recent alerts empty for BC
  - winter-tire dates Oct 1–Mar 31, pending Task 9 verification
