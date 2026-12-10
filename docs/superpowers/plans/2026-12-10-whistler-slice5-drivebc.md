# Whistler Blackcomb slice 5: DriveBC roads Implementation Plan

> **Status 2026-12-10 (Plan C): IN PROGRESS, batched execution (owner decision).** Batches: C1 = Tasks 1-4, C2 = 5-7, C3 = 8-11, then Task 12 gate + Task 13 docs (controller).
> - C1 implemented (uncommitted on `fix/vail-page-feed`, base `284f273`); live fixtures captured 2026-12-10; review in `is-stevens-open/.superpowers/sdd/2026-12-10-whistler-slice5-drivebc/batch-c1-review.md`; fix round pending (incl. Ruling C7).
> - Facts verified 2026-12-10: camera 691 live (200 JPEG); winter-tire dates Hwy 99 = **Oct 1 - Mar 31** (gov.bc.ca South Coast map, page updated 2026-11-24) -> Task 9 Part B ships; DriveBC has **no stable Hwy 99 URL** -> Task 8 BLOCKED path (keep `https://www.drivebc.ca/`); corridor overlay: `maxDistanceM` stays 1000.
> - Still open: Open511 interval offset (8 h tolerance stays until Task 12 compares one event); camera OGL licence (cameras on + kill switch).
> - Ledger (rulings C1-C7): `is-stevens-open/.superpowers/sdd/2026-12-10-whistler-slice5-drivebc/progress.md`.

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

Also read, in `is-stevens-open/.superpowers/sdd/2026-12-10-whistler-slice5-drivebc/`: `preflight.md` (findings B1-B3, S1-S17, N1-N9) and the controller rulings C1-C4 in `progress.md`. Both are binding and are applied in this plan.

Repo `is-stevens-open`. The base is the branch tip after the plans listed in "Order" below. Paths below are relative to `is-stevens-open/` unless they say `resort-status/`.

**Order.** This plan runs after:
1. P3c (client snapshot revalidation; edits `public/app.js`, `ui-helper.ts`, the bundle script and `run-tests.ts`).
2. P3d (PEAK 2 PEAK, Reddit).
3. Plan D (country menu; edits `header-actions.js`, the `app.js` dev controls, `ui-helper.ts` exports and the resort config top-level `country`/`region`).

Plan A (WA accuracy) runs AFTER this plan and Plan B (owner order 2026-12-09); its road report-age rule rebases onto this plan's `roadSource` branching. The "Typical" label already shipped in 00ccd4f/2884dc6.

Slice 5 owns only `uiOverrides` in the Whistler resort config.

**Line numbers are hints only.** Every `file:line` below is from an older HEAD and will have moved. Anchor on the symbol (function, constant, or the `find(... source === "wsdot")` expression), and re-grep before each edit. Re-read each shared file immediately before editing it.

**Task execution order:** 1, 2, 3, 4, **7**, 5, 6, **8, 9** (never in parallel), 10, 11, 12, 13. Task 7 runs before Task 5 so the UI finders are provider-aware before any live check has `source: "drivebc"`. Task 7 depends only on the `RoadSourceKey` type from Task 4.

## Global Constraints

- **Start point:** P0 is already committed (00ccd4f). Begin only when P3c, P3d and Plan D are committed. Record the base SHA in the ledger. No deploys. Whistler stays in `UNLAUNCHED_RESORT_KEYS`.
- **WA byte-identical:**
  - Task 1 captures a golden of every WA road output. Every later task must keep `tests/wa-road-golden.test.ts` green without regenerating it.
  - Capture the golden last of the pre-work, from the branch tip after P3c, P3d and Plan D. Record that SHA in the ledger. Never regenerate after Task 1.
  - Before capturing, verify the WSDOT road path at that tip (the generic path already passes "Typical" for the inactive commute card).
  - New optional HTML goes on the same template line as its neighbour (`${a}${b}`), so an empty string adds no bytes.
- **External requests:**
  - User agent: `RESORTSTATUS_USER_AGENT` (`"resortstatus/1.0 (+https://resortstatus.com)"`, `src/fetchers/resort/vail/vail-page-client.ts`).
  - GET only, with no Origin or Referer. The Open511 GET goes through `coalescedGet` (`src/fetchers/coalesced-fetch.ts`), which merges in-flight GETs and keeps nothing. The cache, single-flight bookkeeping and back-off are new code in the Open511 client.
  - **One exception:** the camera health probe uses `HEAD` (`coalescedGet` is GET-only). It runs at most once per `DRIVEBC_CAMERAS_HEALTH_INTERVAL_MS` and not at all during a 429 back-off (Task 11).
  - `DRIVEBC_OPEN511_BASE_URL` must be `https://` unless `NODE_ENV !== "production"`. In production a non-https value is ignored with one warning and the default is used.
  - Never work around access controls.
- **Open511 request (the only server-side filters):**
  - `GET {DRIVEBC_OPEN511_BASE_URL}/events?format=json&status=ACTIVE&limit=500&bbox=-123.30,49.28,-122.90,50.20`
  - The default base URL is `https://api.open511.gov.bc.ca`.
  - Do not use `road_name`, `event_type` (returned 500 `error_code 1008`) or `area_id`.
- **Request budget:**
  - One Open511 call serves both status and alerts.
  - The cache is fresh for 2 min and may be served stale for up to 40 min after an upstream failure (`DRIVEBC_EVENTS_STALE_TTL_MS`). This bound applies only when a refetch fails. The per-resort road cache TTL is 5 min / 20 min / 12 h by resort-local time (`getRoadCacheTTL`), so at night the status cache serves its result without refetching, and staleness is decided by the advisor's `getRoadMaxAge(now, scheduling)` (Review Focus 2).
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
  - A Highway 1 event matches only at a vertex with lon ≤ -123.07, so the first vertex of segment A (-123.0721) can match.
- **Directions:**
  - Open511 `roads[0].direction` per road:
    - Highway 1: to resort `W`, from resort `E`
    - Highway 99: to resort `N`, from resort `S`
    - `BOTH`: both directions
    - Any other value: both directions, with one warning log per value
  - Display labels (ruling): "To Whistler" and "To North Vancouver".
- **Status strings, overall:** `"Closed"` (both directions closed), `"Partially Open"` (one closed), `"Restrictions"`, `"Advisory"`, `"Open"`.
  - Per direction: the same strings minus "Partially Open".
  - Fetch failure: `status: "Error"` with `error` set. The same shape as the WSDOT error return in `wsdot.ts`. It must never be `"Unavailable"`.
  - Per-direction `isOpen` is `status !== "Closed"` for that direction. Overall `isOpen` is false only when both are closed.
  - Open-direction details copy is exactly `"No restrictions"` (the literal the shared status helpers and `hasNoRestrictions` recognise).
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
  | `DRIVEBC_CAMERAS_HEALTH_INTERVAL_MS` | `600000` |

  Add all ten to `.env.example` with their defaults and the kill-switch meaning of the two `*_ENABLED` flags.
- **Copy:**
  - No emoji in product copy (`resort-status/docs/website/07-copy-and-tone.md:36`).
  - No agency names in AI prose.
  - Advisor text for DriveBC resorts names no agency and says no "pass".
- **Shared files:** Plan B (slice 4) edits the weather lines of `AI_CONTEXT.md` and `ai-boundary-config.ts`. Touch only the road lines (the road sentence, not the header comment). Plan D owns the top-level `country`/`region` of the Whistler config; this plan owns `uiOverrides`. Plan B owns the site footer attribution; this plan owns road and camera attribution inside the road modal and camera modal, and both read one licence constant (below).
- **Licence constant:** export `DRIVEBC_OGL_LICENCE_URL` (`https://www2.gov.bc.ca/gov/content/data/open-data/open-government-licence-bc`) once from `src/resorts/whistler-blackcomb/config/resort-config.ts` (Task 9). Task 11 and the docs read it. No second copy of the URL or the attribution sentence.
- **Time and timezone:**
  - Every time computation or display uses the resort-local helpers: `formatResortLocalTime`, `resortZoneLabel` (`src/helpers/timezone.ts`), `getResortHour` (`formatting-helpers.ts`), `localWallTimeToDate`, `getDateParts`, `getActiveResortTimeZone`, and `formatRelativeTime` for ages.
  - No hand-rolled UTC offsets, no `toLocale*String` without a zone, no Pacific or `America/Los_Angeles` assumptions in Whistler code. Open511 `created`/`updated` carry `-07:00` and are parsed as instants.
  - Test instants are written as UTC and the resort-local reading is stated in a comment. Test times are resort-local, not "PT".
  - Run every Whistler-specific test file (Tasks 2-11) once under `TZ=UTC` and once under `TZ=America/New_York` (the runner passes `TZ` through), so a test cannot pass only because the host is Pacific.
  - Provider text that carries its own zone ("PCT" in `nextUpdate`) is shown verbatim and is not converted.
- **Tests:**
  - Node plus `vm` stub pattern, as in `tests/p0-road-weather-modals.test.ts`. No jsdom.
  - Positive, negative and edge cases for every behaviour; each test line has concrete inputs and expected values.
  - No network: stub `globalThis.fetch`.
  - Fixtures go in `tests/fixtures/drivebc/`. Geometry and status cases use **synthetic** fixtures with a fixed `now`. Live-captured fixtures are asserted only for schema and counts, and an id is asserted only when it is present in the captured file (events end).
  - Register every new test file in `scripts/run-tests.ts`, and every new browser module in the `scripts/build-ui-helper-browser.js` map (checked by `tests/ui-bundle-integrity.test.ts`). No new browser module is planned: additions go into existing bundled files. Before Task 8, confirm `core/resorts/ui/resort-ui-config` is in the bundle manifest.
  - `npm run build` is green at the end of each task.
- **No billed calls (Ruling C1).** No Google Routes (commute) call and no Anthropic call at any point. Every start command in this plan sets `AI_SUMMARY_ENABLED=false COMMUTE_ENABLED=false`. Commute is read only through the cached `GET /api/v2/commute`. The no-skip-on-DriveBC-error behaviour is proven by unit tests. BLOCKED path: if the owner wants a live commute check, they authorise a number of Google calls in writing first.
- **Process:** subagents never commit. Each task ends with "report changed files"; the controller commits with `git -C` after review. Never read `.env` or `.claude/settings.local.json`.

## Review Focus

1. **The lifts tile reads the road check.** `at-glance-lifts.ts` takes the first check whose source is not `"wsdot"`, and the road check comes first in `sourceChecks` (`resolver.ts`). With `source: "drivebc"`, the Whistler lifts tile would show road data. Expected: the resort check. Pinned in Task 7.
2. **Stale road data presented as current.** During a DriveBC outage the client serves a cached snapshot. If `lastChecked` were "now", the advisor's max-age check would never fire. Expected: `lastChecked` is the snapshot's fetch time; after 40 min of failed refetches the status becomes `"Error"`. In quiet hours (12 h road cache TTL, resort-local) no refetch happens, so the advisor's `getRoadMaxAge` decides staleness. Pinned in Task 5 (quiet-hours cache test) and Task 10 (quiet-hours stale text).
3. **Markup in event text.** `renderAlertItem` puts `alert.headline` into HTML unescaped, as does the `route` built from `location.roadName` (`road-alert-helpers.ts`), and `fallbackStatusHtml` in `road-details.ts` renders `check.details` unescaped. Expected: every DriveBC string that reaches those sinks (`roads[0].name`, `areas[].name`, `description`, `headline`) is plain (tags and `<` `>` removed) before it leaves the fetcher. Escaping the WSDOT path would break the golden. Pinned in Task 4 (sanitizer) and Task 6 (one `<img onerror>` test per sink).
4. **Planned or ended work treated as live.** Intervals have no offset (`"2026-12-07T15:00/2026-12-10T23:00"`).
   - A future start must not close or restrict the road now.
   - An open-ended interval (`"start/"`) is in effect.
   - The offset is **unverified** (spike open question 3; one sample: RIDE-109262 `15:00` equals "8:00 AM PCT" in its description). If the strings were resort-local wall times, a planned job would be read 7 h off.
   - Expected: one function interprets endpoints, with a comment citing the open question, and a tolerance constant of 8 h applied until Task 12 Step 3 verifies the offset on drivebc.ca (conservative: the restriction is shown). Pinned in Task 4.
5. **A DriveBC outage looks like a closure or "no feed yet".**
   - The commute refresh skips Google with "Road closed" when `!isOpen` (`getSkipReason` in `core/commute.ts`).
   - The advisor says "not available for this resort yet" when the status is `"Unavailable"`.
   - Expected: a DriveBC error keeps commute estimates running and reads as missing data. Pinned in Task 5 (unit tests only, no live commute) and Task 10.
6. **Road status colour (Plan C addenda, rulings C2 and C3).**
   - Status-unknown or not-wired renders muted gray, not purple, with contrast >= 4.5:1 against the card background. WSDOT CSS stays byte-identical, so the rule is scoped to the generic card.
   - Every resort's `ui.roadProviderKey` equals its road-config `providerKey` (WA resorts inherit `"wsdot"` from `defaultResortUiConfig`).
   - A direction with `isOpen:false` renders as closed.
   - An open DriveBC direction classifies as `status-open` by status, not by text keyword.
   - Pinned in Task 8.
7. **Page colour from a road outage.** `resolver.ts` maps `roadStatus.error` to page status UNKNOWN, both-closed to CLOSED, and partial, advisory or a closed direction to `ROAD_PARTIAL_RESORT_OPEN`. These are rulings, not accidents. Pinned in Task 5.
8. **"View on DriveBC" must open Highway 99,** not the DriveBC home page. Pinned in Task 8 (with a BLOCKED path).

---

### Task 1: WA road golden (characterization, before any change)

**Files:**
- Create: `tests/wa-road-golden.test.ts`, `tests/fixtures/wa-road-golden.json`
- Modify: `scripts/run-tests.ts`

**Interfaces:**
- Produces: `tests/fixtures/wa-road-golden.json`, a map from case name to output string or JSON. Later tasks only run this test.

- [ ] **Step 1: Write the test.**
  - Base: the branch tip after P3c, P3d and Plan D (record the SHA). Verify the WSDOT road path first.
  - At the top, set `process.env.TZ = "America/Los_Angeles"` (the WA resorts' zone) and pin `Date.now` to `Date.parse("2026-12-10T18:00:00Z")`. Time output goes through the resort-local helpers with `window.RESORT_UI_CONFIG = getResortConfig(key).ui`.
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
- [ ] **Step 5:** Report the changed files. Do not commit. (Controller commit: `test(road): WA road output golden before DriveBC`.)

### Task 2: Open511 fixtures and client

**Files:**
- Create: `tests/fixtures/drivebc/` (fixtures below), `src/fetchers/road/conditions/drivebc/open511-types.ts`, `src/fetchers/road/conditions/drivebc/open511-client.ts`
- Modify: `src/core/config.ts` (the getters in Global Constraints)
- Test: `tests/fetchers/drivebc-open511-client.test.ts` (registered)

**Fixtures (capture once):**
- **The controller captures, not a subagent.** One capture of 3 requests, 20 s apart, with `curl -sS -A "resortstatus/1.0 (+https://resortstatus.com)"`: the bbox query, the `road_name=Highway 99` query and the province-wide query (one closed event extracted). The spike hit 429 after 4 requests in about 2 s and recovered in about 45 s. Never provoke a 429: use the synthetic `open511-429.html` stub. Record the capture time in each `_fixture`.
- Live data drifts (events end). Tests on live files assert only the schema and the counts read from the file itself. Any case that needs a specific event uses a synthetic fixture with a fixed `now`.
- Synthetic files carry a top-level `"_fixture": "synthetic: <reason>"` key. Captured files carry `"_fixture": "captured <ISO time> <url>"`. The client ignores unknown keys.

| File | Content |
|---|---|
| `open511-bbox.json` | Live: the Global Constraints request (schema and counts only) |
| `open511-hwy99-roadname.json` | Live: `...&road_name=Highway%2099&status=ACTIVE&limit=500`. Includes Duffey (lon > -122.4) and Delta (lat ~49.09) events |
| `open511-province-closed.json` | Live: one event with `roads[0].state == "CLOSED"`, copied verbatim from `...&status=ACTIVE&limit=500`. If none is live, rebuild RIDE-110132 from spike §2.1, marked synthetic |
| `open511-hwy99-closure.json` | Synthetic: the closed event cloned onto Hwy 99 N at Squamish: `geography {type:"Point", coordinates:[-123.1464, 49.6909]}`, `roads:[{name:"Highway 99", direction:"N", state:"CLOSED"}]`, description "Vehicle incident at Highway 99, 1km South of Valley Drive. Closed. Assessment in progress. Next update: December 10th, 2026 at 7:00pm PCT." |
| `open511-lane-closure.json` | One Hwy 99 event, direction S, `state:"ALL_LANES_OPEN"`, point [-123.13509, 49.7331], description with "Right lane closed." (RIDE-110094/110093 shape; live if present) |
| `open511-chain-up-area.json` | Synthetic: Hwy 99 N, `ALL_LANES_OPEN`, MINOR INCIDENT, point [-123.1427, 49.9725], description "Debris on road at Highway 99, 200m North of Daisy Lake Chain Up Area. Use caution." |
| `open511-hwy1-east.json` | Synthetic: one Highway 1 event at lon -123.03 (RIDE-109411 shape) |
| `open511-schedule-pct.json` | Synthetic: a CONSTRUCTION event with `schedule.intervals ["2026-12-10T15:00/2026-12-10T16:00"]`, `updated "2026-12-10T08:30:00-07:00"` and description "... Planned work from 8:00 AM PCT to 9:00 AM PCT." (RIDE-109262 shape). Task 4 uses it to document the interval interpretation |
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
  - The GET goes through `coalescedGet`. The cache, the single-flight promise and the back-off state live in this module.
  - Base URL guard: a non-`https://` `DRIVEBC_OPEN511_BASE_URL` is ignored (one warning, default used) when `NODE_ENV === "production"`.

- [ ] **Step 1: Write the failing tests:**
  - `buildOpen511EventsUrl([-123.30,49.28,-122.90,50.20])` equals `https://api.open511.gov.bc.ca/events?format=json&status=ACTIVE&limit=500&bbox=-123.3,49.28,-122.9,50.2`. With `DRIVEBC_OPEN511_BASE_URL=http://127.0.0.1:9999` the URL starts with it.
  - The request sends `User-Agent === RESORTSTATUS_USER_AGENT` and no `Origin` or `Referer`.
  - `open511-bbox.json` → `ok`, `events.length === JSON.parse(file).events.length`, `stale === false`, `fetchedAt` equals the injected now.
  - `open511-empty.json` → `ok`, `events.length === 0`. Empty is valid, not an error.
  - Base URL guard: with `NODE_ENV=production` and `DRIVEBC_OPEN511_BASE_URL=http://127.0.0.1:9999` the URL starts with `https://api.open511.gov.bc.ca/`; with `NODE_ENV=test` it starts with `http://127.0.0.1:9999/`.
  - Two concurrent calls → one fetch. A second call within 2 min → no fetch.
  - 429 (`open511-429.html`, status 429) with no cache → `{ok:false}` and an error naming 429. A call 1 min later → no fetch, still an error. A call 5 min 1 s later → fetches.
  - 500 (`open511-500.json`) after a good fetch 10 min earlier → `ok`, `stale === true`, `fetchedAt` is the old time. The same at 41 min → `{ok:false}`. Back-off: no fetch within 60 s of the failure.
  - Malformed bodies (`"not json"`, `{"foo":1}`, `{"events":"x"}`) → `{ok:false}`, never an empty `ok`.
  - Timeout (fetch never resolves; `TIMEOUT_DRIVEBC_MS=50`) → `{ok:false}` within 1 s.
- [ ] **Step 2:** Run `npx ts-node tests/fetchers/drivebc-open511-client.test.ts`. Expected: FAIL (module missing).
- [ ] **Step 3:** The controller supplies the captured fixtures (or the implementer writes the synthetic ones). Implement the types, the client, the config getters and the `.env.example` entries.
- [ ] **Step 4:** Run the test (also under `TZ=UTC` and `TZ=America/New_York`) and `npm run build`. Expected: green, golden unchanged.
- [ ] **Step 5:** Report the changed files. Do not commit. (Controller commit: `feat(drivebc): Open511 client with single-flight, cache and back-off`.)

### Task 3: Corridor config and geometry filter

**Files:**
- Create: `src/fetchers/road/conditions/drivebc/drivebc-corridor.ts`
- Modify: `src/core/resorts/road/types.ts` (replace `DriveBcRoadFetchOptions`), `src/resorts/whistler-blackcomb/road/road-config.ts` (fill the settings and update the stub comment)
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
    roadMaxLon?: Readonly<Record<string, number>>; // { "Highway 1": -123.07 }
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

- [ ] **Step 1: Write the failing tests** (synthetic fixtures and a fixed `now` for every geometry case):
  - With `whistlerBlackcombRoadConditionsConfig.settings` and `open511-bbox.json` (live): for each id in [103722, 109262, 110093, 110094] that is present in the file, it is kept; for each id in [109411, 109404, 110078, 105243, 108146] that is present, it is dropped. An absent id is skipped, not failed. At least the kept/dropped counts equal what the same filter returns on a synthetic copy of those events.
  - `open511-hwy99-roadname.json`: no kept event has any vertex with lon > -122.9 or lat < 49.28. Duffey (RIDE-110084, -106693, -110007, -109866) and Delta (RIDE-108717, -107333) are dropped when present.
  - `open511-hwy1-east.json` (lon -123.03) → dropped. The same event moved to lon -123.20 on segment A → kept, with direction W → `{toResort}`. At lon -123.08 near the first vertex of segment A → kept (the `roadMaxLon` limit -123.07 leaves no dead zone).
  - On the real corridor geometry, overlay the captured Highway 1 and 99 event geometries on the waypoint polyline (a one-off check recorded in the ledger). Widen `maxDistanceM` to 1500 only on evidence of a missed real event; otherwise keep 1000.
  - A Hwy 99 point 900 m from segment C → kept; 1100 m → dropped (edge).
  - A LineString whose vertices are all more than 1 km away but which crosses segment D → kept.
  - A point at lat 50.17 beside the Hwy 99 extension → dropped.
  - "Other Roads" in West Vancouver whose description names "Highway 1", 200 m from segment A → kept; the same without the highway name → dropped; "Highway 17" → dropped.
  - Null geometry: Hwy 99 with area `drivebc.ca/1` → kept; Hwy 1 → dropped; Hwy 99 with area 7 → dropped.
  - Directions: Hwy 99 `N` → toResort; `S` → fromResort; `BOTH` → both; `E` on Hwy 99 → both (and logs once).
  - `filterCorridorEvents([], settings)` → `[]`.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement, and fill the Whistler road config with the Global Constraints values (waypoints A-F, `roadMaxLon {"Highway 1": -123.07}`).
- [ ] **Step 4:** Run the test (also under `TZ=UTC` and `TZ=America/New_York`) and `npm run build`. Expected: green.
- [ ] **Step 5:** Report the changed files. Do not commit. (Controller commit: `feat(drivebc): Sea to Sky corridor geometry filter`.)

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
  - Intervals: `"start/end"`. An empty end means open-ended. No schedule means in effect. An unparseable interval counts as in effect, with one log.
  - **Offset interpretation lives in one function** `parseOpen511IntervalEndpoint(text): Date`, with a comment citing spike open question 3 (unverified; one sample, `open511-schedule-pct.json`). An endpoint with an explicit offset is parsed as written. An endpoint without one is read as UTC (`Date.parse(text + "Z")`), and `isScheduleInEffect` applies `OPEN511_INTERVAL_TOLERANCE_MS = 8 h` to both ends until the offset is verified. BLOCKED path (cannot be confirmed on drivebc.ca): the tolerance stays, which shows the restriction when in doubt. Task 12 Step 3 compares one event's times on drivebc.ca; if the offset is confirmed, the controller sets the constant to 0 and updates the two tolerance tests.
  - `updatedAt` and `lastChecked` are `-07:00` strings or fetch instants parsed by `Date`; no zone arithmetic. `nextUpdate` is provider text with its own "PCT" and is shown verbatim.
  - `deriveDriveBcRoadStatus`:
    - Only in-effect events count.
    - Per direction: the strongest level wins; the default is open.
    - Direction status: `"Closed"`, `"Restrictions"`, `"Advisory"` or `"Open"`.
    - Direction `isOpen` is `status !== "Closed"`.
    - Direction details: `"No restrictions"` when open (the literal the shared helpers recognise; "No active restrictions" would classify as restrictions). Otherwise the strongest event's headline, plus its `nextUpdate` when closed, plus ` (+N more)` when N more events in that direction share the level.
    - Overall: see Global Constraints. `isOpen` is false only when both directions are closed.
    - `details` is the details of the worst direction.
    - `eastbound` is the to-resort direction and `westbound` the from-resort direction.
    - `lastChecked` is `fetchedAt`. `source` is `"drivebc"`.
    - Every string that leaves this module (headline, description, road name, area name, `details`) has been through `sanitizeOpen511Text`.
    - `chainsRequired` and `tractionAdvised` are the OR over in-effect events.

- [ ] **Step 1: Write the failing tests** (corridor events built with `filterCorridorEvents` from the fixtures, fixed `now`):
  - `open511-hwy99-closure.json` (N, CLOSED):
    - `eastbound.status === "Closed"`
    - `westbound.status === "Open"`
    - `westbound.details === "No restrictions"`
    - overall `"Partially Open"`, `isOpen === true`
    - `eastbound.details` includes "Vehicle incident" and "Next update:"
    - `eastbound.isOpen === false` and `westbound.isOpen === true`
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
  - Schedule (tolerance 8 h, constant `OPEN511_INTERVAL_TOLERANCE_MS`; all instants UTC, resort-local reading in comments):
    - `"2026-12-11T15:00/"` with now `2026-12-10T18:00Z` (21 h before start) → not in effect, status Open
    - `"2026-12-07T15:00/2026-12-10T23:00"` → in effect at `2026-12-10T22:59Z` and at `2026-12-11T06:59Z`; not in effect at `2026-12-11T07:01Z`
    - `open511-schedule-pct.json` (`"2026-12-10T15:00/2026-12-10T16:00"`, description "8:00 AM PCT to 9:00 AM PCT"): the endpoint without an offset parses to `2026-12-10T15:00:00Z` (the same instant as 08:00 at -07:00); in effect at `2026-12-10T15:30Z`
    - an endpoint with an offset, `"2026-12-10T08:00:00-07:00/"` → parsed to `2026-12-10T15:00:00Z`
    - no schedule → in effect
    - `"garbage"` → in effect
  - `open511-empty.json` → `status "Open"`, `details "No restrictions"`, both directions Open with `isOpen === true`, overall `isOpen === true`, `lastChecked` equals `fetchedAt` (not `now`).
  - `sanitizeOpen511Text('<b>Closed</b>. <script>x</script>')` contains no `<` or `>`.
  - An event whose `roads[0].name` is `"<img src=x onerror=1>Highway 99"`, whose `areas[0].name` is `"<b>x</b>"` and whose description contains `<img src=x onerror=1>` → no string in the derived `RoadStatus` (details, direction details) and no `ClassifiedDriveBcEvent` text field contains `<`.
  - Two restriction events toward the resort → details end with " (+1 more)".
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the test (also under `TZ=UTC` and `TZ=America/New_York`), `npm run type-check` and `npm run build`. Expected: green, golden unchanged.
- [ ] **Step 5:** Report the changed files. Do not commit. (Controller commit: `feat(drivebc): per-direction road status from Open511 events`.)

### Task 5: Wire the DriveBC road conditions fetcher

**Files:**
- Create: `src/fetchers/road/conditions/drivebc/drivebc-road-conditions.ts`
- Modify:
  - `src/fetchers/road/conditions/road-conditions.ts` (replace the stub and its comment)
  - `src/services/road/service.ts` (the `chainsRequired` / `tractionAdvised` / `roadClosed` derivation in `normalizeRoadStatus`)
  - `src/core/status-service.ts` (the road `errorSource` literal `"wsdot"`)
  - `src/core/commute.ts` (`getSkipReason`; export it if it is not exported)
- Test: `tests/fetchers/drivebc-road-conditions.test.ts` (registered). Update `tests/services/road/service.test.ts` (`testDriveBcFetcherUsesSharedMarker`) and `tests/whistler-blackcomb.test.ts` (allowlist and the road-source finder).
- Runs after Task 7. The stub comment in `road-config.ts` was already updated in Task 3.

**Interfaces:**
- Consumes: `getOpen511Events`, `filterCorridorEvents`, `deriveDriveBcRoadStatus`.
- Produces:
  - `export async function getDriveBcCorridorEvents(settings: DriveBcRoadFetchOptions, now?: Date): Promise<{ ok: true; fetchedAt: Date; stale: boolean; events: CorridorEvent[] } | { ok: false; error: string }>`. Task 6 reuses it, so the fetch is shared.
  - `export async function fetchRoadConditionsFromDriveBc(roadConfig: ResortRoadConfigContract): Promise<RoadStatus>`. Wrong provider key → not-wired shape plus an error log. `DRIVEBC_ENABLED=false` → not-wired shape `{isOpen:false, source:"drivebc", status: ROAD_FEED_NOT_WIRED_STATUS, error:"DriveBC disabled"}`. Client error → `{isOpen:false, source:"drivebc", status:"Error", error, lastChecked: now}`.
  - `export function isRoadClosedForCommute(road: RoadStatus | null): boolean` in `core/commute.ts`. It holds the existing condition plus `&& !(road.source === "drivebc" && road.error)`, and `getSkipReason` uses it.
  - `service.ts`: `chainsRequired = raw?.chainsRequired ?? lowerNotes.includes("chains required")`, and the same pattern for traction. The WSDOT path is unchanged.
  - `service.ts`, DriveBC closure rule (preflight S14, applied): for `source === "drivebc"`, `roadClosed` is true when the to-resort direction (`eastbound`) is closed (this includes both closed); `roadPartial` is true when exactly one direction is closed. A from-resort-only closure is `roadClosed === false`, `roadPartial === true`. The normalized status also carries `roadClosedToResort` and `roadClosedFromResort` booleans (null for WSDOT) for the advisor wording in Task 10.
  - `status-service.ts`: road `errorSource` = `getResortRoadConfigByKey(resort.key).providerKey`.

- [ ] **Step 1: Write the failing tests.** Stub fetch to serve the fixtures for the Open511 URL:
  - `fetchRoadConditionsByResortKey("whistler-blackcomb")`:
    - with `open511-hwy99-closure.json` → `source "drivebc"`, `status "Partially Open"`, `eastbound.status "Closed"`
    - with `open511-empty.json` → `"Open"`, `eastbound.details === "No restrictions"`
  - Default (`DRIVEBC_ENABLED` unset) → one fetch to `api.open511.gov.bc.ca`. With `DRIVEBC_ENABLED=false` → `isRoadFeedNotWired(road) === true` and no fetch.
  - 500 with no cache → `status "Error"`, `error` set, `isRoadFeedNotWired === false`.
  - 500 with a cache 10 min old → the cached status, with `lastChecked` 10 min old.
  - `normalizeRoadStatus`:
    - 500 status → `roadClosed === false` and `freshness.available === false`
    - served from a cache 35 min old (max age 30 min, within the 40 min stale window) → `freshness.stale === true`
    - to-resort closed only (`open511-hwy99-closure.json`) → `roadClosed === true`, `roadPartial === true`, `roadClosedToResort === true`, `roadClosedFromResort === false`
    - from-resort closed only (the same event with direction S) → `roadClosed === false`, `roadPartial === true`, `roadClosedFromResort === true`
    - both closed → `roadClosed === true`, `roadClosedToResort === true`, `roadClosedFromResort === true`
    - `chainsRequired` comes from `raw.chainsRequired`: a DriveBC status with details "Albert Canyon Chain Up Area" and `chainsRequired: false` → `false`
    - a WSDOT raw with "chains required" in details and no flag → `true`
  - `isRoadClosedForCommute` (pure; no network, no Google):
    - DriveBC error → false
    - DriveBC both closed → true
    - DriveBC not wired → false
    - WSDOT `{isOpen:false, error:"x"}` → true (unchanged)
    - `null` → false
  - `getSkipReason` with a seeded road cache and `COMMUTE_ENABLED` on in the test process only (the Google client is stubbed to throw if called): a DriveBC error road status → `null` (no "Road closed" skip); DriveBC both closed → the "Road closed" skip reason; WSDOT closed → the same skip reason as before the change.
  - Resolver page colour (`resolveStatus` with the DriveBC road status as the road check; assert the page status name): `status "Error"` → UNKNOWN; both closed → CLOSED; to-resort closed only → `ROAD_PARTIAL_RESORT_OPEN`; from-resort closed only → `ROAD_PARTIAL_RESORT_OPEN`; `"Advisory"` → `ROAD_PARTIAL_RESORT_OPEN`; `"Restrictions"` → OPEN. These are the intended page colours.
  - Two concurrent `getStatus(true, undefined, getResortConfig("whistler-blackcomb"))` calls (recording fetch, as in `tests/whistler-blackcomb.test.ts`) make exactly one Open511 call. The status and the alerts of Task 6 share it.
  - Quiet hours: at `2026-12-11T06:30:00Z` (22:30 resort-local, road cache TTL = `getRoadCacheTTL("whistler-blackcomb")` at that instant, read in the test, expected 12 h) a second status read 1 h later makes no Open511 fetch.
- [ ] **Step 2: Update existing tests.**
  - `service.test.ts`: the DriveBC marker test runs with `process.env.DRIVEBC_ENABLED = "false"`.
  - `whistler-blackcomb.test.ts`: add `"api.open511.gov.bc.ca"` and `"www.drivebc.ca"` to `WHISTLER_ALLOWED_HOSTS`. In the road modal test, find the check with `source === "drivebc"` (anchor on the `find(... source === "wsdot")` expression, not on a line number).
  - Run both. Expected: FAIL before Step 3.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the new and updated tests (also under `TZ=UTC` and `TZ=America/New_York`), the golden and `npm run build`. Expected: green.
- [ ] **Step 5:** Report the changed files. Do not commit. (Controller commit: `feat(drivebc): live Sea to Sky road status for Whistler`.)

### Task 6: DriveBC road alerts

**Files:**
- Create: `src/fetchers/road-alerts/drivebc/drivebc-road-alerts.ts`, `src/resorts/whistler-blackcomb/road/alert-config.ts`
- Modify:
  - `src/core/road-alerts/types.ts` (`NormalizedRoadAlertSource` and `NormalizedRoadAlertLocation`)
  - `src/core/road-alerts/road-alert-service.ts`
  - `src/core/road-alerts/road-alert-config-registry.ts`
  - `src/helpers/ui-notices/notice-builder.ts` (the `sourceLabel` line)
  - `src/helpers/ui-formatting/formatting-helpers.ts` (`formatSourceName`)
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
  - Future-start event (start 21 h after the fixed `now`) → not in `relevantActiveAlerts`. Alert times shown in the UI go through `formatResortLocalTime` with `getActiveResortTimeZone()`.
  - Duffey/Delta events from `open511-hwy99-roadname.json` → absent.
  - Markup, one test per sink (events with `<img src=x onerror=1>` in the field):
    - description → alert `headline`, `extendedDescription` and the `renderRoadAlertSection` output contain no `<img`
    - `roads[0].name` → `location.roadName`, the `route` shown by `road-alert-helpers.ts` and the rendered output contain no `<img`
    - `areas[0].name` → `region` and the rendered output contain no `<img`
    - a DriveBC `RoadStatus.details` with the markup → `renderRoadDetailsForModal(...)` (the `fallbackStatusHtml` path) output contains no `<img`
  - 500 → `fetchAndAssessRoadAlerts(whistlerRoadAlertConfig)` returns `null`.
  - `buildResortNotices(null, assessment)` gives a DriveBC alert with `sourceLabel === "DriveBC"`. `formatSourceName("drivebc") === "DriveBC"`.
  - `getRoadAlertConfig("whistler-blackcomb")?.primarySource === "open511-drivebc"`.
  - The Stevens config path still calls the WSDOT fetcher (spy), and the golden stays green.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run it (also under `TZ=UTC` and `TZ=America/New_York`), the golden, `tests/road-alerts/*.test.ts` and `npm run build`. Expected: green.
- [ ] **Step 5:** Report the changed files. Do not commit. (Controller commit: `feat(drivebc): road alerts for the Sea to Sky corridor`.)

### Task 7: Find the road check by provider, not by `"wsdot"`

**Files:**
- Modify:
  - `src/helpers/ui-road/road-helpers.ts`, `src/helpers/ui-road/index.ts`, `src/helpers/ui-helper.ts` (export to `window.UIHelper`)
  - `src/helpers/ui-road/road-action-helpers.ts` (the `source === "wsdot"` find)
  - `src/helpers/ui-tiles/at-glance-lifts.ts` (the "first check whose source is not wsdot" find)
  - `src/helpers/ui-icons/ui-svg-helper.ts` (`getSourceIcon`)
  - `public/app.js` (the three `find(... source === "wsdot")` sites; re-grep after P3c and Plan D)
- Confirm with `git grep '"wsdot"'` that no further site exists beyond these and the ones this plan names. Do not rely on line numbers.
- **Do not change** the plain-string status path in `summary-helpers.ts` (the non-WSDOT branch of the road summary). DriveBC must keep taking it.
- Depends only on `RoadSourceKey` (Task 4); runs before Task 5.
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
  - `public/app.js` contains no `source === "wsdot"` (string check) and has exactly 3 calls to `window.UIHelper.findRoadSourceCheck(data.sourceChecks)`. The bundle exposes it (`tests/ui-bundle-integrity.test.ts` style vm load).
  - The existing Whistler tile test that finds the road check (`source === "wsdot"` in `tests/whistler-blackcomb.test.ts`) is updated here to `findRoadSourceCheck`, so it stays green before and after Task 5.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run it, the golden, `tests/ui-bundle-integrity.test.ts` and `npm run build`. Expected: green.
- [ ] **Step 5:** Report the changed files. Do not commit. (Controller commit: `refactor(road): road check found by provider, not by WSDOT`.)

### Task 8: Direction labels, modal cards and tile rows

**Files:**
- Modify:
  - `src/core/resorts/ui/resort-ui-config.ts`
  - `src/resorts/whistler-blackcomb/config/resort-config.ts` (`uiOverrides` only: labels and `roadConditionsUrl`)
  - `src/helpers/ui-tiles/road-details.ts` (generic path only: the branch after the WSDOT branch, with `resolveDirectionRoadText` and `resolveGenericStatusClass`)
  - `src/helpers/ui-road/road-helpers.ts` (`getRoadStatusSummary`)
  - `src/helpers/ui-tiles/commute.ts` (`renderRoadConditionsFallback`, the `ebRow`/`wbRow` labels)
  - `src/styles/` `_sources.scss` (new rule scoped to the generic cards, below)
  - `tests/whistler-blackcomb.test.ts` and `tests/p0-road-weather-modals.test.ts`: update only the assertions on `roadConditionsUrl` (see "View on DriveBC"). Nothing else in the P0 test file changes.
- Test: `tests/road-direction-labels.test.ts`, `tests/road-provider-guard.test.ts`, `tests/road-status-colors.test.ts` (all registered)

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
  - **Status class (Ruling C3).** For a check whose source is DriveBC, `resolveGenericStatusClass` classifies a direction by its provider status word and `isOpen`, **before** any text keyword: `"Open"` and `isOpen` true → `status-open`; `"Restrictions"` → `status-restrictions`; `"Advisory"` → the same class the WSDOT card gets for an Advisory direction; `"Closed"` or `isOpen === false` → `status-closed`; missing or unknown status with `isOpen` true → `status-unknown`. The shared `getDirectionStatusClass` and the WSDOT branch are not changed.
  - **Closed direction with odd data (Ruling C2c).** A generic direction `{isOpen:false}` with no status, or with an unrecognised status word, renders `status-closed` and the text "Closed".
  - **Muted gray (Ruling C2a).** Add to `_sources.scss` a rule scoped to `.source-direction-card.status-unknown` (and the tile `.status-unknown` in the commute fallback rows), painting a muted gray token `--color-unknown-muted` instead of the purple `--color-unknown`. Do not touch `.status-error`, so WSDOT output stays byte-identical. The token's text colour against the card background has contrast >= 4.5:1.
  - **Guard (Ruling C2b).** `getResortConfig(k).ui.roadProviderKey` equals `getResortRoadConfigByKey(k).providerKey` for every key in `ALL_RESORT_KEYS` (WA resorts inherit `"wsdot"` from `defaultResortUiConfig`).
  - **"View on DriveBC" (owner decision).** The link points at Highway 99, not `https://www.drivebc.ca/`.
    - Step 0 (controller, once, a normal page load, not an API loop): open `https://www.drivebc.ca/`, search "Highway 99", copy the stable URL the site produces for that search, and record it in the ledger as `DRIVEBC_HWY99_URL`. No URL is invented.
    - Then `uiOverrides.roadConditionsUrl` for Whistler becomes that URL. The road alert badge links read the same value.
    - Update the three assertions that pin the home page: `tests/whistler-blackcomb.test.ts` (two places) and `tests/p0-road-weather-modals.test.ts` (the "View on" link assertion).
    - BLOCKED path: if the site offers no stable Highway 99 link, keep `https://www.drivebc.ca/`, leave those assertions unchanged, and state this in the report to the owner.

- [ ] **Step 1: Write the failing tests** (Whistler window, DriveBC checks from Task 4 outputs):
  - Partial closure plus GOOGLE commute → 2 cards. Text includes "To Whistler", "Closed - Vehicle incident", "To North Vancouver", "Open - No restrictions", "North Vancouver → Whistler". No "Eastbound" or "Westbound".
  - Card classes for that case: the to-resort card has `status-closed` and not `status-open`; the from-resort card has `status-open` and not `status-restrictions`.
  - Class per status (one direction each, other direction Open): `{status:"Restrictions", isOpen:true}` → `status-restrictions`; `{status:"Advisory", isOpen:true}` → equals the WSDOT Advisory class; `{status:"Open", isOpen:true, details:"No restrictions"}` → `status-open`; `{status:"Closed", isOpen:false}` → `status-closed`.
  - Per-direction `isOpen:false` (C2c): a direction `{isOpen:false}` with no status → card has `status-closed` and text "Closed"; `{isOpen:false, status:"Odd"}` → `status-closed`.
  - Unknown (C2a): a DriveBC check with `status:"Error"` and no direction data renders no card class `status-unknown` in purple: in `road-status-colors.test.ts`, read the compiled CSS (or `_sources.scss`), extract the colour of `.source-direction-card.status-unknown`, compute the WCAG contrast ratio against the card background colour, and assert `ratio >= 4.5` and that the colour is not `#9333ea`. Assert the `.status-error` WSDOT rule text is unchanged from the golden CSS snapshot.
  - Guard (C2b, `road-provider-guard.test.ts`): for every key of `ALL_RESORT_KEYS`, `ui.roadProviderKey === road-config providerKey`. `whistler-blackcomb` → `"drivebc"`; `stevens-pass` → `"wsdot"`. A synthetic resort whose UI default says `"wsdot"` while its road config says `"drivebc"` → the guard function reports a mismatch.
  - The same with commute `null` → still 2 cards, no "Distance", and the "View on DriveBC" link whose `href` equals `getResortConfig("whistler-blackcomb").uiOverrides.roadConditionsUrl` (the verified Highway 99 URL, or the home page on the BLOCKED path).
  - The not-wired stub (no per-direction data) plus commute `null` → no cards (the P0 rule holds).
  - `getRoadStatusSummary(partialToResortClosed, whistlerLabels).text === "To Whistler Closed"`; from-resort restrictions → `"To North Vancouver Restrictions"`.
  - The commute fallback tile for Whistler (commute null, DriveBC check) shows "To Whistler" and "To North Vancouver" rows. The Stevens equivalent is covered by the golden.
  - `getRoadDirectionLabels({})` → `{toResort:"Eastbound", fromResort:"Westbound", toResortShort:"EB", fromResortShort:"WB"}`.
  - All 14 tests in `tests/p0-road-weather-modals.test.ts` (10 B1 plus 4 B2) stay green. The tests that assert the commute label in the card (around the first B1 cases and one later case) must pass unchanged, so the commute header line is rendered for those cases. The only edited assertion is the `roadConditionsUrl` one, and only when the Highway 99 URL is verified.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Do Step 0 of "View on DriveBC", then implement.
- [ ] **Step 4:** Run it (also under `TZ=UTC` and `TZ=America/New_York`), the P0 test, the golden and `npm run build`. Expected: green.
- [ ] **Step 5:** Report the changed files. Do not commit. (Controller commit: `feat(road): Whistler direction labels, status classes and Highway 99 link`.) Runs before Task 9, never in parallel.

### Task 9: DriveBC attribution (always) and winter-tire seasonal note (optional)

Split into two independent parts so an unverifiable regulation cannot stall the slice:
- **Part A, attribution:** always ships.
- **Part B, seasonal note:** ships only when the dates are verified on gov.bc.ca. Otherwise `roadSeasonalNote` stays undefined for Whistler, the renderer shows nothing, and Tasks 1-8 and 10-12 proceed. Never ship unverified dates.

Runs after Task 8, never in parallel with it (same template lines).

**Files:**
- Modify: `src/core/resorts/ui/resort-ui-config.ts`, `src/resorts/whistler-blackcomb/config/resort-config.ts` (`uiOverrides`, plus the exported `DRIVEBC_OGL_LICENCE_URL`), `src/helpers/ui-road/road-helpers.ts`, `src/helpers/ui-tiles/road-details.ts`, `src/styles/` (one small rule for the two blocks, reusing `modal-conditions-text` tokens)
- Test: `tests/road-seasonal-note.test.ts` (registered)

**Regulation check (Part B, required before Step 3):**
- The controller opens the official pages (one normal page load each) and records in the ledger the exact sentence, the page URL actually loaded and the date checked:
  - `https://www2.gov.bc.ca/gov/content/transportation/driving-and-cycling/traveller-information/seasonal/winter-driving`
  - `https://www2.gov.bc.ca/gov/content/transportation/driving-and-cycling/traveller-information/seasonal/winter-driving/winter-tire-and-chain-up-routes`
  - `https://www2.gov.bc.ca/assets/gov/driving-and-transportation/driving/winter/pdfs/southcoastmap.pdf` (its title carries "Mar17-2021": check whether a newer map exists)
- Pre-check (planner, 2026-12-10; unverified):
  - `https://www2.gov.bc.ca/gov/content/transportation/driving-and-cycling/traveller-information/seasonal/winter-driving` says "Drivers must obey winter tire and chain signs throughout the province from October 1 to April 30" and "For select highways not located through mountain passes and/or high snowfall areas, tire and chain requirements end March 31."
  - The South Coast map linked from `.../winter-driving/winter-tire-and-chain-up-routes`, `https://www2.gov.bc.ca/assets/gov/driving-and-transportation/driving/winter/pdfs/southcoastmap.pdf` (titled "Tires&Chains_SouthCoast_Map-Mar17-2021"), draws Hwy 99 Horseshoe Bay–Whistler–Pemberton in the **October 1 – March 31** colour. Hwy 1 North Vancouver–Horseshoe Bay is not designated.
  - This contradicts the spike's "Oct 1 to Apr 30" [I].
- Use the dates the official source shows today. If they differ from the pre-check, update the copy and the dates below and note it in the ledger. **BLOCKED path:** if they cannot be confirmed on gov.bc.ca, leave `roadSeasonalNote` undefined for Whistler, record "winter-tire dates not verified" in the ledger, and do Part A only.

**Interfaces:**
- Produces:

  ```ts
  export interface RoadSeasonalNote { text: string; linkLabel: string; linkUrl: string; activeFrom: { month: number; day: number }; activeTo: { month: number; day: number } }
  // ResortUiConfig: roadSeasonalNote?: RoadSeasonalNote; roadDataAttribution?: { text: string; links: readonly { label: string; url: string }[] }
  export function isRoadSeasonalNoteActive(note: RoadSeasonalNote, now: Date): boolean; // inclusive; handles a season that wraps the new year
  ```

  - `isRoadSeasonalNoteActive` takes month and day from `getDateParts(now, getActiveResortTimeZone())` (`src/helpers/timezone.ts`). The note has no `timeZone` field: the resort zone is already in `RESORT_UI_CONFIG`. `now` is injected for tests.

  ```ts
  export const DRIVEBC_OGL_LICENCE_URL: string; // resort-config.ts, read by Task 11
  ```

- Whistler values (copy is fixed; dates per the check above):
  - `roadSeasonalNote` (Part B only):
    - `text`: "Winter tires are required on Highway 99 from Horseshoe Bay to Whistler from October 1 to March 31."
    - `linkLabel`: "BC winter tire and chain rules"
    - `linkUrl`: the verified routes page URL
    - `activeFrom {10,1}`, `activeTo {3,31}`
  - `roadDataAttribution`:
    - `text`: "Road events: DriveBC / BC Ministry of Transportation and Transit. Contains information licensed under the Open Government Licence – British Columbia."
    - `links`: `[{label:"DriveBC", url:"https://www.drivebc.ca/"}, {label:"Open Government Licence – BC", url: DRIVEBC_OGL_LICENCE_URL}]`. The controller checks that both return 200 (one request each) and records the result. The wording stays as written if the check cannot run.
- Rendering:
  - In `renderRoadDetailsForModal`, the note (Part B) follows the conditions text on the same template line (`${conditionsTextHtml}${seasonalNoteHtml}`). It shows only when configured and active.
  - The attribution follows the "View on" link on the same line (`${wsdotLinkHtml}${attributionHtml}`).
  - All text goes through `escapeHtml`. Links use `target="_blank" rel="noopener noreferrer"`.

- [ ] **Step 1: Write the failing tests** (set the resort zone as in the P0 test: `window.RESORT_UI_CONFIG = getResortConfig("whistler-blackcomb").ui`; the window is Vancouver, never the host zone):
  - `isRoadSeasonalNoteActive` with a synthetic note `{activeFrom:{month:10,day:1}, activeTo:{month:3,day:31}}` (so the test does not depend on the Whistler config):
    - `2026-10-01T07:00:00Z` (Oct 1, 00:00 resort-local) → true
    - `2026-10-01T06:59:59Z` (Sep 30, 23:59:59 resort-local) → false
    - `2027-04-01T06:59:59Z` (Mar 31, 23:59:59 resort-local) → true
    - `2027-04-01T07:00:00Z` (Apr 1, 00:00 resort-local) → false
    - `2026-12-10T18:00:00Z` → true
    - `2027-01-15T18:00:00Z` → true (wrap)
    - `2026-07-01T18:00:00Z` → false
  - Part A: Whistler modal on `2026-12-10T18:00:00Z` and on `2026-07-01T18:00:00Z` → both contain the attribution text "Contains information licensed under the Open Government Licence – British Columbia." and both link URLs (`https://www.drivebc.ca/`, `DRIVEBC_OGL_LICENCE_URL`); the links carry `target="_blank" rel="noopener noreferrer"`.
  - Part B (only when `roadSeasonalNote` is configured): Whistler modal on 2026-12-10 → contains the note text and its link URL. The same in July → no note. With `roadSeasonalNote` undefined → the modal on 2026-12-10 contains no "Winter tires are required" and no empty note markup (the BLOCKED path is covered).
  - The note never sets `chainsRequired` or `tractionAdvised`: `normalizeRoadStatus` of a Task 4 Open status → both false.
  - Stevens modal → golden unchanged. No "Winter tires are required" and no "Open Government Licence".
  - A note text containing `<b>` renders escaped (`&lt;b&gt;`); an attribution text containing `<b>` renders escaped.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Part B only: the controller does the regulation check. Then implement Part A, and Part B when verified.
- [ ] **Step 4:** Run it (also under `TZ=UTC` and `TZ=America/New_York`), the golden and `npm run build`. Expected: green.
- [ ] **Step 5:** Report the changed files and, for Part B, the regulation sentences and URLs. Do not commit. (Controller commit: `feat(whistler): DriveBC attribution and winter tire season note`.)

### Task 10: Advisor and AI inputs for DriveBC

**Files:**
- Modify:
  - `src/services/road/types.ts`, `src/services/road/service.ts`
  - `src/advisor/AdvisorTypes.ts` (the context fields beside `roadStatus`), `src/advisor/AdvisorContextBuilder.ts` (the returned context, beside `roadStatus`)
  - `src/advisor/AdvisorText.ts`, `src/advisor/AdvisorHardStops.ts` (the road hard-stop block and the two `roadNotes`-as-reason sites), `src/advisor/RoadRiskEvaluator.ts` (the name patterns)
  - Plan A runs later and will add its report-age rule (a report older than 24 h is not used as current) on top of this task's `roadSource` branching. This task adds `roadSource` branching only; keep the road reasons easy to extend.
  - `src/services/ai-summary/sanitizer/rules/provider-scrub.ts:6`, `src/services/ai-summary/sanitizer/rules/numeric-scrub.ts:7`
  - `src/resorts/whistler-blackcomb/config/AI_CONTEXT.md` (the road "Access" line only), `src/resorts/whistler-blackcomb/config/ai-boundary-config.ts` (the road conclusion sentence only; leave the header comment that mentions "No road or weather feed" to Plan B)
- Test: `tests/advisor/drivebc-advisor.test.ts` (registered; copy the `makeContext` pattern from `tests/no-data-states.test.ts`)
- Note: the advisor's fallback road fetch (`ResortConditionsAdvisor.ts`) uses `TIMEOUT_WSDOT_MS` for any provider. This is left as is and documented here; it is not changed.

**Interfaces:**
- Produces:
  - `NormalizedRoadStatus.roadSource: RoadSourceKey | null` (`raw?.source ?? null`), the Task 5 `roadClosedToResort` / `roadClosedFromResort` booleans, and `AdvisorContext.roadSource?: RoadSourceKey | null`.
  - `ADVISOR_TEXT` additions:
    - `reasons.ROAD_CLOSED_BOTH_DIRECTIONS: "Road closed in both directions"`
    - `reasons.ROAD_CLOSED_TO_RESORT: "Road closed toward the resort"`
    - `cautions.ROAD_CLOSED_FROM_RESORT: "Road closed on the way home"`
    - `cautions.CHAINS_REQUIRED_ON_ROAD: "Chains required on the highway"`
    - `cautions.ROAD_STATUS_MISSING: "Road status is missing"`
    - `formatRoadStatusStale(ageMin, maxMin)` → `"Road status is stale (${ageMin} min old, max ${maxMin} min)"`
  - Closure rule (preflight S14, applied): for DriveBC, to-resort closed is a hard stop (`roadClosed` true): reason `ROAD_CLOSED_BOTH_DIRECTIONS` when `roadClosedFromResort` is also true, else `ROAD_CLOSED_TO_RESORT`. From-resort closed only is a caution (`ROAD_CLOSED_FROM_RESORT`), never a hard stop.
  - Stale text uses the max age the context already carries from `getRoadMaxAge(now, scheduling)`, so quiet hours are handled there.
  - When `roadSource === "drivebc"`, the advisor uses these strings in place of `PASS_CLOSED`, `CHAINS_REQUIRED_ON_PASS` and the two "WSDOT road status…" texts. Any other value, including `undefined`, keeps today's text exactly. The not-wired branch keeps "Road conditions are not available for this resort yet".
  - `requiredInputs.wsdot` keeps its name (a legacy key, onboarding §5).
  - `PROVIDER_NAME_PATTERN` adds `\bdrivebc\b|\bopen511\b`. `ROAD_NAME_PATTERN` adds `BC` to the prefix group.
  - `AI_CONTEXT.md` Access: replace "No road feed is available yet. Do not state road conditions." with "Road status for Hwy 99 and Hwy 1 (North Vancouver to Horseshoe Bay) comes from the live road feed. State road conditions only from live data."
  - Boundary: replace the "Do not state road conditions…" conclusion with "Do not state road conditions that are not in the live road data." Keep the Hwy 99 route quirk.

- [ ] **Step 1: Write the failing tests.** Assert on the fixed strings above, not on regexes over raw event text: `roadNotes` (raw DriveBC text such as "Mamquam Ped Overpass") can be a reason. Where a pattern is needed, use `/\bpass\b/i` (so "Overpass" does not match).
  - DriveBC context, both directions closed, today → reasons include "Road closed in both directions" and none matches `/\bpass\b|WSDOT|DriveBC/i`. For `"tomorrow"` the reasons include the same text and none equals "Pass is closed".
  - DriveBC to-resort closed only (`roadClosed: true`, `roadClosedToResort: true`, `roadClosedFromResort: false`) → hard stop; reasons include "Road closed toward the resort", not "Road closed in both directions".
  - DriveBC from-resort closed only (`roadClosed: false`, `roadClosedFromResort: true`) → no hard stop; cautions include "Road closed on the way home".
  - DriveBC advisory or restrictions with `hasActiveClosureAlert: true` and `roadClosed: false` → no hard stop. Reasons include the existing `ROAD_CLOSURE_ALERT_ACTIVE` text, and the caution is the alert `userNotice`.
  - Raw `roadNotes` "Mamquam Ped Overpass" on a DriveBC context → the reason list contains it as given, and a test using `/\bpass\b/i` over the fixed strings (not the raw reason) does not match.
  - DriveBC `chainsRequired: true` → caution "Chains required on the highway". With `chainsRequired: false` and `roadNotes` "Albert Canyon Chain Up Area" → no chains caution.
  - DriveBC data unavailable (fetch error, `roadFeedNotWired: false`) → "Road status is missing", not "not available for this resort yet". Stale → "Road status is stale (41 min old, max 30 min)". Quiet hours: a context built at `2026-12-11T06:30:00Z` (22:30 resort-local) with a 3 h old DriveBC report → the stale reason equals `formatRoadStatusStale(180, getRoadMaxAge(now, scheduling))` using the value `getRoadMaxAge` returns for that input.
  - WSDOT or `undefined` `roadSource` → "Pass is closed", "Chains required on the pass" and "WSDOT road status is missing" exactly. The existing F5, advice-route and reason-formatter tests stay green unchanged.
  - `formatReasonRow("Road closed in both directions")` → label "Road closed". `formatReasonRow("Chains required on the highway")` → label "Chains".
  - Provider scrub flags "DriveBC says" and "Open511". The numeric scrub does not flag "BC 99", "Hwy 99" or "Highway 1".
  - The Whistler boundary context no longer contains "There is no road feed".
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run it (also under `TZ=UTC` and `TZ=America/New_York`), `tests/advisor/*.test.ts`, `tests/no-data-states.test.ts`, the golden and `npm run build`. Expected: green.
- [ ] **Step 5:** Report the changed files. Do not commit. (Controller commit: `feat(advisor): DriveBC road inputs with provider-neutral wording`.)

### Task 11: DriveBC road cameras

**Files:**
- Create: `src/fetchers/road/cameras/drivebc/drivebc-road-cameras.ts`
- Modify:
  - `src/core/resorts/road-cameras/types.ts` (`DriveBcRoadCameraSettings`)
  - `src/resorts/whistler-blackcomb/road-cameras/road-cameras-config.ts`
  - `src/fetchers/road/cameras/road-cameras.ts` (replace the 501 stub; the wsdot-mismatch branch returns a 500 `{"error":"Road camera provider mismatch"}`)
  - `src/fetchers/road/cameras/wsdot/wsdot-cameras.ts` (export `readResponseBytes` and `ALLOWED_IMAGE_CONTENT_TYPES` only; no behaviour change)
  - `src/core/types.ts` (camera response fields)
  - `src/helpers/ui-tiles/cameras.ts`
  - `public/app.js` (`openCamerasModal`)
  - `src/resorts/whistler-blackcomb/config/resort-config.ts` (`hasRoadCameras: true`)
  - `tests/whistler-blackcomb.test.ts` (the `hasRoadCameras` assertion, now `true`)
- Start only after P3c, P3d and Plan D are committed (`public/app.js` `openCamerasModal` and `ui-helper.ts` are shared); anchor on `openCamerasModal`, not on line numbers.
- Test: `tests/drivebc-road-cameras.test.ts` (registered)
- **Camera 691 is unverified.** The spike fetched 522, 519, 528, 832, 693, 692, 1062, 765 and 1070, never 691. Before implementing, the controller makes one GET of `https://www.drivebc.ca/images/691.jpg` (honest user agent) and checks the camera list at `https://catalogue.data.gov.bc.ca/dataset/6b39a910-6c77-476f-ac96-7b4f18849b1c`. BLOCKED path: if 691 is not a 200 JPEG, stop and ask the owner to choose between substituting 692 (south-facing, verified) with a direction label or shipping five cameras. The tests below assume six cameras with 691.
- The positions, directions and titles in the table are display copy from the site JSON; keep them as configured.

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
    - Fetch `https://www.drivebc.ca/images/{id}.jpg` with the user agent, `WSDOT_CAMERAS_IMAGE_TIMEOUT_MS` and `WSDOT_CAMERAS_IMAGE_MAX_BYTES`. Content type must be in the allowed set. The proxy limiter is the shared `wsdotCameraImageLimiter`.
    - Cache: fresh 60 s (`WSDOT_CAMERAS_IMAGE_TTL_MS`). On upstream failure, serve the cached image for up to 5 min (`WSDOT_CAMERAS_IMAGE_STALE_TTL_MS`), then 502.
    - Single-flight per id. Response headers: `Cache-Control: public, max-age=60`.
    - Record `Expires` as the image update time.
  - Health:
    - `HEAD` each configured image, sequentially, during the scheduler's existing per-resort camera health call. This is the one exception to "GET only" (Global Constraints).
    - Probe at most once per `DRIVEBC_CAMERAS_HEALTH_INTERVAL_MS` (default 10 min); a scheduler tick inside the interval returns without a request. During a 429 back-off (the Open511 client's, or a 429 on an image) no probe runs.
    - 200 + `Expires` within `DRIVEBC_CAMERAS_STALE_MS` (or in the future) → OK. Older → STALE. Missing or invalid `Expires` → OK with no `imageUpdatedAt`. Non-2xx or timeout → DOWN. A 405 on HEAD → fall back to a GET of the image.
  - API response:
    - `providerKey "drivebc"`, `providerLabel "DriveBC"`, `imageProxyBasePath "/api/road-cameras"` (the route rewrites it), `groups` with `health`/`imageUpdatedAt`
    - `summary.primary` counts; `widespreadUnreliable` = all primary not OK
    - `attribution`: text "Cameras: DriveBC / BC Ministry of Transportation and Transit. Contains information licensed under the Open Government Licence – British Columbia.", `linkUrl` `https://www.drivebc.ca/` (the `/cameras` path is unverified: DriveBC is a single-page app, so the home page, which the spike verified, is used), and `licenceUrl` read from `DRIVEBC_OGL_LICENCE_URL` (Task 9). No second copy of the URL.
  - Image terms: whether the camera JPEGs are covered by OGL-BC is unconfirmed (dataset licence field at the catalogue URL above; API terms `https://www2.gov.bc.ca/gov/content?id=D1EE0A405E584363B205CD4353E02C88`). `DRIVEBC_CAMERAS_ENABLED` stays `true` with its kill switch; the owner may flip the default to `false` until the terms are confirmed.
  - `DRIVEBC_CAMERAS_ENABLED=false` → `getApiResponse` returns null, so the route answers 503 and the modal shows "Camera data unavailable."
  - `renderRoadCameraTiles`: when `camera.health === "STALE"` and `imageUpdatedAt` is set, `camera-meta` contains `Image from ${formatRelativeTime(imageUpdatedAt)} ago` (relative age through `formatRelativeTime`, no zone-less locale formatting). Otherwise it is unchanged. Only DriveBC sets `imageUpdatedAt`, so WSDOT tiles stay byte-identical.
  - `app.js`: `return \`<div class="cameras-grid">${tilesHtml}</div>${window.UIHelper.renderRoadCameraAttribution(data)}\`;`

- [ ] **Step 1: Write the failing tests** (stubbed fetch):
  - API response: 6 cameras in the order `[1070, 765, 1062, 691, 693, 519]`, `providerLabel "DriveBC"`, attribution text present, `attribution.linkUrl === "https://www.drivebc.ca/"`, `attribution.licenceUrl === DRIVEBC_OGL_LICENCE_URL`.
  - Image URLs: every camera `imageUrl` in the v2 response is built from `imageProxyBasePath` with `resortKey=whistler-blackcomb` and the camera id (e.g. contains `/519/image` and `resortKey=whistler-blackcomb`), and none contains `/api/wsdot/cameras`.
  - Image proxy, id 519: 200 `image/jpeg` → the bytes are returned and the URL is exactly `https://www.drivebc.ca/images/519.jpg`. A second call within 60 s → no fetch. Upstream 500 after 2 min → cached bytes. After 6 min → 502.
  - Ids `522` (real but not configured), `../519` and `abc` → 404 or 400, no fetch.
  - `text/html` content type → 502, not cached. A body over the max bytes → 502.
  - Health:
    - `Expires` 10 min ago → OK, `imageUpdatedAt` set
    - 61 min ago → STALE, and the tile shows "Image from"
    - missing `Expires` → OK
    - 404 → DOWN
    - HEAD 405 → falls back to GET
    - Interval: two probes 5 min apart → 6 HEAD requests total (the second tick makes none); a third at 10 min 1 s → 6 more. During a 429 back-off → 0 requests.
  - `DRIVEBC_CAMERAS_ENABLED=false` → `getRoadCamerasApiResponseByResortKey("whistler-blackcomb") === null`.
  - `renderRoadCameraAttribution(null) === ""`. The WSDOT camera tiles and the response shape (no `attribution` key) stay unchanged in the golden. `getResortConfig("whistler-blackcomb").uiOverrides.hasRoadCameras === true`.
  - Every request sends `RESORTSTATUS_USER_AGENT`.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run it (also under `TZ=UTC` and `TZ=America/New_York`), `tests/wsdot-cameras*.test.ts`, `tests/ui-wsdot-cameras.test.ts`, the golden, `tests/ui-bundle-integrity.test.ts` and `npm run build`. Expected: green.
- [ ] **Step 5:** Report the changed files. Do not commit. (Controller commit: `feat(drivebc): Sea to Sky road cameras with attribution`.)

### Task 12: Localhost Gate (controller)

- [ ] **Step 1: Build and start.** Run `npm run build`. Stop any old :3001 server, then start:

  ```bash
  ALLOWED_RESORT_KEYS=stevens-pass,crystal-mountain,summit-snoqualmie,white-pass,mt-baker,whistler-blackcomb AI_SUMMARY_ENABLED=false COMMUTE_ENABLED=false PORT=3001 node dist/core/server.js 2>&1 | tee /tmp/righton-slice5.log
  ```

  `COMMUTE_ENABLED=false` is in every start command of this task (Ruling C1): no Google Routes call, including the scheduler's startup `refreshCommuteCache`. Confirm in the log that no Google request line appears. Read commute only through the cached `GET /api/v2/commute`.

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
  - Open `https://www.drivebc.ca/` (Hwy 99 and Hwy 1 West Vancouver/North Vancouver), once, as a normal page load. Record in the ledger: every event DriveBC shows between Lonsdale and Whistler Village, its direction and its state.
  - Each one must appear in the alerts, with the same direction effect on the cards. No Duffey, Pemberton or Delta event may appear.
  - Compare one event's start and end time on drivebc.ca with the modal and the API (spike open question 3, the "PCT"/`-07:00` offsets). This is a **hard gate**: record any 1 h skew as blocking. If the interval offset is confirmed, the controller sets `OPEN511_INTERVAL_TOLERANCE_MS` to 0 and updates the two tolerance tests. If it cannot be confirmed, the 8 h tolerance stays.
  - Overlay the corridor on the captured event geometries (Task 3 note) and record any missed real event.
  - Open the verified `DRIVEBC_HWY99_URL` from the modal's "View on DriveBC" link and confirm it shows Highway 99 (or, on the BLOCKED path, that the home page is used and the owner is told).
  - Provider text with its own zone (`nextUpdate`, "PCT") is shown as given; confirm it reads sensibly next to resort-local times.
- [ ] **Step 4: Closure end to end** (no live Hwy 99 closure exists).
  - Copy `tests/fixtures/drivebc/open511-hwy99-closure.json` to `/tmp/drivebc-fixture/events`.
  - Run `python3 -m http.server 8511 --directory /tmp/drivebc-fixture`.
  - Restart the app with `DRIVEBC_OPEN511_BASE_URL=http://127.0.0.1:8511` added.
  - Expected:
    - tile "To Whistler Closed" (danger action)
    - modal cards "To Whistler: Closed - Vehicle incident…" and "To North Vancouver: Open"
    - 1 alert
    - the advisor shows a hard stop with "Road closed toward the resort" (to-resort closed counts as closed)
    - no "Road closed" commute skip appears for a DriveBC error (proved by the Task 5 unit tests; here only the cached `/api/v2/commute` is read, and the log shows no Google call)
  - Then serve `open511-empty.json` → "Open", no alerts.
  - Then stop the fixture server and wait past the back-off → the log shows the back-off and no request burst. After 40 min of failed refetches (or with `DRIVEBC_EVENTS_STALE_TTL_MS=60000` for this run) the road shows "Error" and the advisor shows "Road status is missing".
  - Every restart in this step keeps `AI_SUMMARY_ENABLED=false COMMUTE_ENABLED=false`. Restart without the Open511 override at the end.
- [ ] **Step 5: Chrome** (isolated context), `/?resortKey=whistler-blackcomb`, desktop and 390 px wide, metric (`en-CA`) and imperial (`en-US`).
  - Road tile; open the Road Conditions modal; the seasonal note (December, only if Part B shipped) and attribution; both direction cards (open card is not orange; unknown/error card is muted gray, not purple); alerts expand; the "View on DriveBC" link target.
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
- [ ] **Step 8:** Record the results in the ledger (including `DRIVEBC_HWY99_URL`, the regulation check result or "not verified", camera 691 result, the interval-offset verdict). No deploy. The controller commits any ledger or doc change.

### Task 13: Docs (controller, resort-status)

- Modify `resort-status/docs/onboarding/whistler-blackcomb.md`:
  - §6 slice 5: done, with its commit range and gate results.
  - §4 rows 10-13: point to the spike corrections (bbox works; road_name misses Hwy 1; road weather skipped).
- Modify `resort-status/docs/onboarding/whistler-slice5-drivebc-spike.md` §5 rule 6: correct the winter-tire dates to the verified ones, citing the Task 9 URL.
- Modify `resort-status/docs/website/02-data-sources.md`: add rows for Open511 events (Official-public, L, kill switch `DRIVEBC_ENABLED`) and DriveBC camera images (Official-public with the OGL-BC dataset; image terms [I], M, kill switch `DRIVEBC_CAMERAS_ENABLED`), with the attribution text.
- Controller commits in resort-status (main allowed) after review. Subagents do not commit.
- The attribution text in `02-data-sources.md` is copied from `DRIVEBC_OGL_LICENCE_URL` and the Task 9/11 strings; do not retype the URL. Plan B owns the site footer line.
- If the winter-tire dates were not verified, say so in the spike §5 rule 6 instead of correcting it.

## Out of scope

- DriveBC road weather (slice 6).
- Open511 ARCHIVED events for a "recently reopened" signal: BC has no recent-closure signal in v1.
- Renaming `requiredInputs.wsdot`.
- "Pass" wording in the AI prompt.
- Mapping BC "Vehicle incident" to the collision closure cause: it stays "unknown", because the shared regex is WA-visible.
- Making Whistler public.
- Advisor fallback road fetch timeout (`TIMEOUT_WSDOT_MS` used for DriveBC): documented in Task 10, unchanged.
- `dev-scenarios.ts` mock road status keeps `source:"wsdot"`; it works after Task 7.
- Plan D's jsdom draft: this plan uses the vm-stub pattern only.

## Self-review (planner)

Re-run after applying preflight findings B1-B3, S1-S17, N1-N9 and rulings C1-C4.

- **Spec coverage:**
  - Rulings Plan C: corridor (Task 3), labels (Task 8), status rules and the chain-up trap (Task 4), static note with gov.bc.ca citation, optional when unverified (Task 9 Part B), cameras in order with proxy, attribution and `Expires` freshness (Task 11), road weather skipped (Out of scope), advisor and generalized checks (Tasks 7 and 10).
  - Plan C addenda: muted-gray unknown with a computed 4.5:1 contrast test, provider-key guard test, per-direction `isOpen:false` honoured (Task 8; C2). Open direction classifies `status-open` by status, class asserted for open, restrictions, advisory, closed, unknown (Task 8; C3).
  - Rulings Global: localhost gate (Task 12), tests and registration (every task), reuse (`coalescedGet`, user agent, `assessRoadAlerts`, `dedupeAlerts`, image byte reader), WA byte-identical (Task 1 golden, captured last), honest user agent, single-flight, cache, back-off (Task 2), no emoji, no billed calls (C1: `COMMUTE_ENABLED=false`, unit tests for the no-skip), subagents never commit (every task ends "report changed files"), no jsdom, resort-local time helpers (Global Constraints).
  - Owner decision "View on DriveBC" to Highway 99: Task 8, verification step and BLOCKED path.
  - Spike §6 type map: every row lands in a task or is explicitly kept; stale line numbers replaced by symbol anchors.
  - Onboarding §5 Roads: substring checks become provider-specific (Task 5); BC added to `ROAD_NAME_PATTERN` (Task 10).
  - Preflight: B1 Task 12 and Task 5; B2 Task 8; B3 Task 4 copy "No restrictions" plus Task 8 status-first class; S1 anchors; S2 Task 7 before Task 5; S3 Task 11 and Global; S4 Task 8; S5 Task 4; S6 Task 9; S7 Global and each task step 4; S8 Task 5 resolver tests; S9 Task 4; S10 Order and Task 1; S11 Task 10; S12 Tasks 4 and 6; S13 Global and Tasks 2-3; S14 Tasks 5 and 10; S15 Task 11; S16 Global, Review Focus 2, Tasks 5 and 10; S17 Task 9 split; N1 Task 3; N2 Global and Task 2; N3 Task 11; N5 Task 2; N6 Global; N7-N9 Out of scope.
- **Requested fixtures:**
  - live closure: `open511-province-closed.json`
  - ALL_LANES_OPEN lane closure: `open511-lane-closure.json`
  - Chain Up Area: `open511-chain-up-area.json`, plus the closed fixture text
  - Duffey/Delta: `open511-hwy99-roadname.json`
  - Hwy 1 east of -123.07: `open511-hwy1-east.json` (synthetic)
  - interval with PCT text: `open511-schedule-pct.json` (synthetic)
  - empty: `open511-empty.json`
  - 429/500: `open511-429.html` (synthetic stub), `open511-500.json`
  - Camera proxy, attribution and stale `Expires`: Task 11.
- **Type names, checked across tasks:**
  - `RoadSourceKey`, `RoadTravelDirection`, `DriveBcRoadFetchOptions`, `CorridorEvent`
  - `ClassifiedDriveBcEvent`, `getDriveBcCorridorEvents`, `toDriveBcRoadAlert`, `parseOpen511IntervalEndpoint`, `OPEN511_INTERVAL_TOLERANCE_MS`
  - `roadClosedToResort` / `roadClosedFromResort` (Task 5 produces, Task 10 consumes)
  - `findRoadSourceCheck`, `getRoadDirectionLabels`, `RoadSeasonalNote` (no `timeZone` field), `renderRoadCameraAttribution`, `DRIVEBC_OGL_LICENCE_URL`, `DRIVEBC_HWY99_URL` (ledger value, becomes `uiOverrides.roadConditionsUrl`)
- **Placeholder scan:** no TBD. Open items are explicit BLOCKED paths: Hwy 99 URL, winter-tire dates, interval offset, camera 691, image terms.
- **Deviations from the spike, with reasons:**
  - waypoint F (RIDE-109262 margin)
  - `roadMaxLon` -123.07, not -123.09 (no dead zone at segment A)
  - fetch failure status "Error", not "Unavailable" (Review Focus 5)
  - static camera metadata, no CSV and no undocumented JSON, because the six ids are fixed by ruling
  - recent alerts empty for BC
  - winter-tire dates Oct 1 to Mar 31 pending Task 9 Part B verification (the spike says Apr 30)
  - to-resort closed counts as `roadClosed` for the advisor (preflight S14)
