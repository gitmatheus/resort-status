# Shared Vail (Epic) Resort-Data Service Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stevens Pass lifts, trails and the snow report work again in production. They read the data that Vail's own pages embed (`FR.TerrainStatusFeed`, `FR.snowReportData`) through one shared Vail module that Whistler Blackcomb will reuse.

**Architecture:**
- A shared module `src/fetchers/resort/vail/` holds four pieces:
  - a page client: plain GET, honest User-Agent, coalesced
  - a string-aware extractor for inline `FR.<name> = …;` JSON
  - a terrain builder, moved out of today's Stevens provider so the output keeps the same shape
  - a snow-report builder
- Stevens's providers call that module with Stevens-specific config (ResortId 17 and its page URLs). They stop using the dead `cache.snow.com` TerrainApi and WeatherApi calls and the faked `Origin` header.

**Tech Stack:** TypeScript (strict), Node 24 global `fetch`, the existing `coalescedGet`, and the custom test runner (`scripts/run-tests.ts`, `node:assert/strict`). No new dependencies.

**Spec:** `resort-status/docs/onboarding/whistler-blackcomb.md` §2a–2b (findings and the shared-service decision). Repo: `/Users/matheusgoncalves/CODE/GIT/is-stevens-open`, **branch `fix/vail-page-feed`** (created 2026-12-09 from `5310f86`, the merge of `feature/2026-reactivation-pre-app-development`; nothing on it that isn't already on `main`).

**Out of scope (later plans):**
- Whistler onboarding (ResortKey, the XML lift list, the fixed lift list in config, DriveBC and so on).
- Moving the forecast off the OpenSnow POST. It still works in production but sends a faked `Origin` for 4 resorts, so it gets a follow-up plan.
- Kill switches.
- UI display of wait times and hours. The data is added here; showing it is a UI task.

## Global Constraints

- Page requests send exactly `User-Agent: resortstatus/1.0 (+https://resortstatus.com)` and `Accept: text/html`, and **no `Origin` or `Referer` header**.
- Stevens page URLs:
  - Lifts: `https://www.stevenspass.com/the-mountain/mountain-conditions/lift-and-terrain-status.aspx`
  - Snow and weather: `https://www.stevenspass.com/the-mountain/mountain-conditions/weather-report.aspx`
- Stevens `ResortId` is `17`. If the feed's `ResortId` differs, return an error result (current behaviour).
- Timeout: `config.TIMEOUT_STEVENS_PASS_MS` (15 s default), and it also covers reading the body. Use `coalescedGet` (`src/fetchers/coalesced-fetch.ts`) so two callers asking for the same page share one request.
- Parse page data with a string-aware bracket scanner. Never run page scripts (no `vm`, no `eval`, no `new Function`).
- When a page holds several assignments to the same `FR.<name>`, **the last one wins**. Real pages have 2: the first uses numeric statuses and `\/Date(…)\/`, the second uses strings and ISO dates.
- Error messages carry the HTTP status, content type and data name, and at most 200 characters of body.
- Shared types stay backward compatible: only optional fields are added. The UI, advisor and AI consumers must not break.
- Tests make no network calls (stub `globalThis.fetch`). Every new test file is registered in `scripts/run-tests.ts`. `npm run build` must stay green.
- **Localhost before Heroku:** the branch build must pass the Task 5 local run gate before the owner deploys.
- All work happens on `fix/vail-page-feed`. Agents don't commit. The controller commits on that branch only, never on `main`. The owner merges and deploys.

## Review Focus

1. **A 200 response with no data** (a Vail error or queue page instead of the real page): lifts return the error result `status:"Error"`, and the snow report falls back to its last good cache. Owned by Task 3 and Task 4.
2. **Off-season, empty feed** (Stevens today: 0 lifts, 0 trails, only area names): a normal closed result, not an error, and identical to what the old API path returned for the same data. Owned by Task 2.
3. **Both assignments present**, the earlier one with numeric `Status` 0–3: the last assignment is used, and numeric statuses still map correctly. Owned by Task 1 (extractor) and Task 2 (status map).
4. **A lift name with a double space** (`"Whistler Village Gondola  - Lower"`): shown collapsed, and sorted the same as the clean name. Owned by Task 2.
5. **`LastUpdatedText` time zone** (PST vs PDT), or the text missing or in an unexpected format: `reportDateTime` gets the right offset, or is left out without throwing. Owned by Task 4.

---

### Task 1: Vail page client, data extractor and test fixtures

**Files:**
- Create: `src/fetchers/resort/vail/vail-page-client.ts`, `src/fetchers/resort/vail/vail-page-feed.ts`
- Create fixtures under `tests/fixtures/vail/`:
  - `stevens-lift-page-offseason.html`
  - `whistler-lift-page.html`
  - `stevens-snow-page.html`
  - `whistler-snow-page.html`
- Test: `tests/fetchers/vail-page-feed.test.ts`
- Modify: `scripts/run-tests.ts` (register the test)

**Fixture source:** captured pages in `/Users/matheusgoncalves/CODE/GIT/resort-status/.capture/wb-20261209/`:
- `stevens-lifts.html` → `stevens-lift-page-offseason.html`
- `cmp-page.html` → `whistler-lift-page.html` (captured 21:52 UTC; it matches the rendered page)
- `stevens-weather.html` → `stevens-snow-page.html`
- `wb-snow.html` → `whistler-snow-page.html`

Each fixture is a minimal HTML file holding **only** the original `<script>` elements that contain `FR.` assignments, copied verbatim and in order (both `TerrainStatusFeed` assignments included). Strip everything else: tracking scripts, cookies, markup.

**Interfaces:**
- Produces:
  - `export const RESORTSTATUS_USER_AGENT = "resortstatus/1.0 (+https://resortstatus.com)"`
  - `export async function fetchVailPage(url: string, timeoutMs: number): Promise<string>`
    - Uses `coalescedGet` with the two headers from Global Constraints.
    - Throws `Error("Vail page <url> returned <status>")` on a non-2xx response.
    - Throws `Error("Vail page <url> returned unexpected content type: <ct>")` when the content type isn't `text/html`.
  - `export type FrExtractResult = { ok: true; value: unknown } | { ok: false; reason: "missing" | "malformed" }`
  - `export function extractFrAssignment(html: string, name: string): FrExtractResult`
    - Finds every `FR.<name> =` (allowing whitespace), takes the **last** one, and scans from the first `{` or `[` to its matching closing bracket. The scan is string-aware: brackets inside quoted strings don't count, and `\"` escapes are respected. The result goes through `JSON.parse`.

- [ ] **Step 1: Create the four fixtures** as described above. Check that each one contains `FR.` and no `cookie`, `bm_sz` or `forterToken` strings.
- [ ] **Step 2: Write the failing tests** in `tests/fetchers/vail-page-feed.test.ts`:
  - `extractFrAssignment(whistlerLiftPage, "TerrainStatusFeed")`:
    - `ok === true`, `value.ResortId === 19`, `value.Lifts.length === 15`
    - `typeof value.Lifts[0].Status === "string"` (proves the last assignment won)
  - `extractFrAssignment(stevensLiftPageOffseason, "TerrainStatusFeed")` → `ok`, `ResortId === 17`, `Lifts.length === 0`
  - `extractFrAssignment(stevensSnowPage, "snowReportData")` → `ok`, and the value has `BaseDepth.Inches`
  - `extractFrAssignment("<html></html>", "TerrainStatusFeed")` → `{ ok: false, reason: "missing" }`
  - `extractFrAssignment('<script>FR.X = {"a":"}{",;</script>', "X")` → `{ ok: false, reason: "malformed" }`
  - `extractFrAssignment('<script>FR.X = {"s":"a } b"};</script>', "X")` → `value.s === "a } b"`
  - `fetchVailPage` with stubbed fetch:
    - the request carries the exact `User-Agent` and `Accept`, and has no `Origin` or `Referer` headers
    - a 403 rejects with a message containing `403`
    - `content-type: application/json` rejects with a message containing `unexpected content type`
- [ ] **Step 3:** Run `npx ts-node tests/fetchers/vail-page-feed.test.ts`. Expected: FAIL (module not found).
- [ ] **Step 4:** Implement both files to the interfaces above.
- [ ] **Step 5:** Run the test again, then `npm run type-check`. Expected: PASS, and no type errors.
- [ ] **Step 6:** Hand back for review. The controller commits `feat(vail): page client and FR data extractor with fixtures`.

### Task 2: Shared Vail terrain builder (moved from Stevens, same output shape)

**Files:**
- Create: `src/fetchers/resort/vail/vail-terrain.ts`
- Modify: `src/core/types.ts` (add optional lift fields)
- Test: `tests/fetchers/vail-terrain.test.ts` (registered in `scripts/run-tests.ts`)

**Interfaces:**
- Consumes: the Task 1 fixtures and `extractFrAssignment`.
- Produces:
  - `export interface VailTerrainFeed { Date: string; ResortId: number; GroomingAreas: VailGroomingArea[]; Lifts: VailLift[] }`. The lift, trail and area shapes are the ones in `src/resorts/stevens/providers/resort-status.ts` today; move them here.
  - `export function parseVailTerrainFeed(value: unknown): VailTerrainFeed | null`
    - A type guard. It requires `ResortId` to be a number and `Lifts` and `GroomingAreas` to be arrays; the lift and trail fields are optional, as the code reads them today.
  - `export function buildResortStatusFromVailTerrain(feed: VailTerrainFeed, opts: { resortKey: ResortKey; expectedResortId: number; lastChecked: Date; operationsSource: string }): ResortStatus`
    - Moves the logic from `fetchResortStatus` (today lines ~231–383) and `buildStevensOperationsData`. It keeps counts, buckets, sorting, `isOpen`, the status string and the ResortId mismatch error unchanged.
  - `export function normalizeVailLiftName(raw: string): { display: string; key: string }`
    - `display`: trim and collapse every whitespace run to one space.
    - `key`: lower-case `display`, replace `" - "` with `" "`, then collapse spaces again.
  - In `src/core/types.ts`:
    - `export interface LiftWait { minutes: number | null; level: "light" | "busy" | null }`
    - On `ResortLiftDetails`, add optional `wait?: LiftWait`, `openTime?: string | null` and `closeTime?: string | null` (local `"HH:MM"` exactly as the feed gives it).

**Rules added on top of the move:**
- Lift names in `liftNamesByStatus` and `operationsData.lifts` use `normalizeVailLiftName(...).display`.
- `wait.minutes` is `WaitTimeInMinutes` only when the normalized status is `"Open"` and the value is a finite number ≥ 0; otherwise `null`. `wait.level` is always `null`, because the feed has no level.

- [ ] **Step 1: Write the failing tests:**
  - **Equivalence:**
    - Build a TerrainApi-style response from the Whistler fixture feed: `{ ...feed, ResortId: 17, IsSuccessful: true, ErrorDetails: null }`. The ResortId is set to 17 because the old code rejects any other id.
    - Stub `fetch` to return it and call today's `fetchResortStatus()` from the Stevens provider.
    - Then call `buildResortStatusFromVailTerrain({ ...feed, ResortId: 17 }, { resortKey: "stevens-pass", expectedResortId: 17, lastChecked: <same date>, operationsSource: "STEVENS_TERRAIN_API" })`.
    - After deleting the new fields (`wait`, `openTime`, `closeTime`) and normalizing lift names on the old side, `assert.deepEqual` passes.
    - Write this test **before** Task 3 changes the Stevens fetch.
  - **Off-season:** the Stevens fixture feed with `expectedResortId: 17` gives `isOpen === false`, `liftsTotal === 0`, `trailsTotal === 0`, `terrainPercent === 0`, `status === "Closed, Lifts 0/0, Trails 0/0, Terrain 0%"`, and no `error`.
  - **ResortId mismatch:** the Whistler feed with `expectedResortId: 17` gives `status === "Error"` and an `error` that contains `"wrong resort"`.
  - **Numeric status:** a feed with lift statuses `0, 1, 2, 3` gives `liftsClosed 1, liftsOpen 1, liftsOnHold 1, liftsScheduled 1`.
  - **Double space:** `normalizeVailLiftName("Whistler Village Gondola  - Lower")` returns display `"Whistler Village Gondola - Lower"` and key `"whistler village gondola lower"`. In the built result for the Whistler fixture, no lift name contains two spaces in a row.
  - **Wait:** the Whistler fixture lift `"Whistler Village Gondola - Upper"` has `wait.minutes === 4`. A closed lift has `wait.minutes === null`. Every `wait.level` is `null`.
  - **Hours:** `"Blackcomb Gondola - Lower"` has `openTime === "09:00"` and `closeTime === "15:00"`.
  - **Icons:** for each feed `Type` in `["gondola","quad","six","triple"]`, `normalizeLiftType(type).key` (`src/helpers/ui-operations/lift-type-normalizer.ts`) is `"gondola"` for gondola and `"chairlift"` for the others. If one isn't, add the mapping in that normalizer, not a new icon.
- [ ] **Step 2:** Run `npx ts-node tests/fetchers/vail-terrain.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement `vail-terrain.ts` and the type additions. In the Stevens provider, replace the moved code with imports from `vail-terrain.ts` (the fetch is unchanged in this task).
- [ ] **Step 4:** Run the test, then `npm run build`. Expected: PASS, and the full suite is green.
- [ ] **Step 5:** Hand back for review. The controller commits `refactor(vail): shared terrain builder; lift name, wait and hours normalization`.

### Task 3: Stevens lifts read the page feed

**Files:**
- Create: `src/resorts/stevens/providers/vail-source.ts`
- Modify: `src/resorts/stevens/providers/resort-status.ts`
- Test: `tests/stevens-vail-resort-status.test.ts` (registered)

**Interfaces:**
- Consumes: `fetchVailPage`, `extractFrAssignment`, `parseVailTerrainFeed`, `buildResortStatusFromVailTerrain`.
- Produces:
  - `export const STEVENS_VAIL_SOURCE = { resortId: 17, liftPageUrl: "<lift URL from Global Constraints>", snowPageUrl: "<snow URL from Global Constraints>" } as const`
  - `fetchResortStatus()` keeps its name and return type.
    - Flow: `fetchVailPage(liftPageUrl, config.TIMEOUT_STEVENS_PASS_MS)` → `extractFrAssignment(html, "TerrainStatusFeed")` → `parseVailTerrainFeed` → `buildResortStatusFromVailTerrain(..., operationsSource: "VAIL_PAGE_FEED")`.
    - When the data is missing, malformed or fails the guard, return `{ isOpen:false, source:"stevens-pass", status:"Error", error:"Vail page feed missing: TerrainStatusFeed (<reason>)" }`.
    - Delete `TERRAIN_API_URL`, the POST and the `Origin` header.

- [ ] **Step 1: Write the failing tests** (stubbed fetch):
  - It fetches exactly `STEVENS_VAIL_SOURCE.liftPageUrl` with GET and no `Origin` header.
  - The off-season fixture gives `status === "Closed, Lifts 0/0, Trails 0/0, Terrain 0%"` and `operationsData.source === "VAIL_PAGE_FEED"`.
  - `"<html>queue</html>"` with a 200 status gives `status === "Error"` and an error that contains `"TerrainStatusFeed"`.
  - A 503 gives `status === "Error"` and an error that contains `"503"`.
  - `grep -rn "cache.snow.com/api/TerrainApi" src` returns nothing (checked in the test as a source assertion, or as a review step).
- [ ] **Step 2:** Run the test. Expected: FAIL.
- [ ] **Step 3:** Implement it.
- [ ] **Step 4:** Run `npm run build`. Expected: green. Also keep `tests/refresh-endpoint.test.ts` passing; it caches Stevens status.
- [ ] **Step 5: Live check** (the controller runs it, read-only): `npx ts-node -e 'import("./src/resorts/stevens/providers/resort-status").then(m=>m.fetchResortStatus()).then(r=>console.log(r.status, r.error ?? ""))'`. Expected: `Closed, Lifts 0/0, …` with no error while Stevens is closed.
- [ ] **Step 6:** Hand back for review. The controller commits `fix(stevens): read lift and terrain status from the resort page feed`.

### Task 4: Shared Vail snow report; Stevens snow report reads the page

**Files:**
- Create: `src/fetchers/resort/vail/vail-snow-report.ts`
- Modify: `src/resorts/stevens/snowfall/snow-report.ts`
- Test: `tests/fetchers/vail-snow-report.test.ts` (registered)

**Interfaces:**
- Consumes: Task 1 and `STEVENS_VAIL_SOURCE.snowPageUrl` (Task 3).
- Produces:
  - `export interface VailSnowReportData`: the fields seen in the fixtures. These are `OverallSnowConditions`, `OvernightSnowfall`, `TwentyFourHourSnowfall`, `FortyEightHourSnowfall`, `SevenDaySnowfall`, `BaseDepth` and `CurrentSeason`, each depth as `{Inches, Centimeters}` (strings or numbers), plus `LastUpdatedText`.
  - `export function parseVailSnowReportData(value: unknown): VailSnowReportData | null`
  - `export function parseVailUpdatedText(text: string | null | undefined): string | null`
    - Parses `"Updated December 09, 2026 at 3:53 AM PST"` into `"2026-12-09T03:53:00-08:00"` (PDT gives `-07:00`).
    - Returns `null` for anything else.
  - `export function buildResortSnowReportFromVail(data: VailSnowReportData, opts: { fetchedAt: Date; source: string }): ResortSnowReport | null`
    - `depths = { base: BaseDepth, mid: null, peak: null }`, rounded as `parseSnowReading` does today.
    - `recentSnowfall = { newSnowIn: Overnight inches, snow24hIn, snow48hIn }`. A value that isn't a finite number becomes `null`.
    - `reportDateTime = parseVailUpdatedText(...) ?? undefined`.
    - Returns `null` only when the base depth **and** all three recent-snowfall values are null.
  - In the Stevens `snow-report.ts`, the private `fetchSnowReport()` now does: `fetchVailPage(snowPageUrl, config.TIMEOUT_STEVENS_PASS_MS)` → `extractFrAssignment(html,"snowReportData")` → parse → build with `source: "STEVENS_SNOW_REPORT"`.
    - The cache, TTL and stale fallback code stays as it is.
    - Delete `SNOW_REPORT_API_URL` and the WeatherApi types.

**Deliberate behaviour changes:**
- Stevens mid and peak depths become `null`. The page reports only base depth, and the old API is dead.
- Stevens now provides `recentSnowfall`, which `AdvisorContextBuilder.ts:558-559` reads.

- [ ] **Step 1: Write the failing tests:**
  - Stevens snow fixture → `depths.base` equals the fixture's `BaseDepth` (inches 25), `mid === null`, `peak === null`, `recentSnowfall.snow24hIn === 7`.
  - Whistler snow fixture → `depths.base.inches === 44`, `recentSnowfall.newSnowIn === 0`, `snow48hIn === 7`, and `reportDateTime === "2026-12-09T03:53:00-08:00"`.
  - `parseVailUpdatedText("Updated July 04, 2026 at 6:05 PM PDT") === "2026-07-04T18:05:00-07:00"`.
  - `parseVailUpdatedText("Updated recently") === null` and `parseVailUpdatedText(undefined) === null`.
  - `{Inches:"--",Centimeters:"--"}` for every value → `buildResortSnowReportFromVail` returns `null`.
  - Stevens `fetchStevensSnowReport()` with stubbed fetch:
    - On success it returns `isFresh: true`.
    - The TTL expires on a later call: advance the clock 21 minutes by replacing `globalThis.Date` with a subclass whose no-argument constructor and `now()` return the base time + 21 min, and restore it afterwards. If that page lacks `snowReportData`, the call returns the cached report with `isStaleFallback: true`. Call `clearStevensSnowReportCache()` only at the start of the test.
    - It has no `Origin` header.
- [ ] **Step 2:** Run the test. Expected: FAIL.
- [ ] **Step 3:** Implement it.
- [ ] **Step 4:** Run `npm run build`. Expected: green.
- [ ] **Step 5: Live check** (the controller): call `fetchStevensSnowReport()` with ts-node. Expected: `depths.base.inches` is a number and `isFresh: true`.
- [ ] **Step 6:** Hand back for review. The controller commits `fix(stevens): snow report from the resort page feed via shared Vail parser`.

### Task 5: Local run gate (controller; before any deploy)

Nothing goes to Heroku until the exact branch build has run on localhost.

- [ ] **Step 1:** Run `npm run build`, then `npm start`. It serves `dist/core/server.js` on `config.PORT`, and any other `.env` entries are left as they are.
- [ ] **Step 2:** `curl -s 'http://localhost:<PORT>/api/v2/status?resortKey=stevens-pass'`. Expected:
  - The `stevens-pass` source check has `success: true`, or a lift status of `Closed, Lifts 0/0, …` with no error.
  - `resortSnowReport.depths.base` is a number.
  - `resortSnowReport.recentSnowfall` is present.
- [ ] **Step 3:** In Chrome, open `http://localhost:<PORT>/?resortKey=stevens-pass`. Check:
  - The lifts and snow tiles render.
  - There are no console errors.
  - The network panel shows no request to `cache.snow.com/api/TerrainApi` or `WeatherApi`.
  - The other 4 resorts' pages still load.
- [ ] **Step 4:** Check the server log for `[Stevens Snow Report]` and lift-fetch lines: no `Request Rejected` and no `TerrainStatusFeed` errors.
- [ ] **Step 5:** Record the results in the ledger. Only then hand the deploy to the owner.

### Task 6: Docs (controller, resort-status repo; the owner commits)

**Files:**
- Modify: `resort-status/docs/website/02-data-sources.md`
  - Rows 1 and 2: the source is now the Stevens page feed, with the honest UA and no Origin. The risk note no longer mentions faked headers for lifts and snow.
  - Row 17 (OpenSnow) still fakes `Origin`; note that a follow-up plan covers it.
- Modify: `resort-status/docs/onboarding/whistler-blackcomb.md` §6, slice 2: mark it done and give the commit range.

- [ ] **Step 1:** Make the edits. Verify that `grep -n "TerrainApi" resort-status/docs/website/02-data-sources.md` mentions TerrainApi only as the retired source.

---

## Execution record (2026-12-09)

Branch `fix/vail-page-feed`, commits `5310f86..beac8b9` (e144254 Task 1, 0e81549 Task 2, 9c9131b Task 3 committed by the owner as "feat: update tests", beac8b9 Task 4); docs `df01e0b`. Build 66/66. Local gate passed (5 resorts, 0 console errors). Heroku egress check: both Stevens pages 200 with the feeds. Final whole-branch review (Opus): ready to merge, 0 Critical, 0 Important.

### Rulings made during execution
- **R1:** the old Stevens output was snapshotted before the code move, and the equivalence test compares against it (avoids a circular test). Cost if wrong: an intended shape change needs a snapshot update.
- **R2:** the owner's localhost gate became Task 5; docs moved to Task 6.
- **R3:** fixtures keep only the FR scripts the tests need; scripts holding a login anti-forgery token, a Google Maps key and an "InCookie" key are excluded (no third-party secrets in git). Cost if wrong: none.
- **R4:** the extractor requires `{` or `[` right after `=`. Cost if wrong: `FR.X = (\n{` would read as malformed (never seen).
- **Park:** all minors below; the final reviewer rated none must-fix. Cost if wrong: a small follow-up PR.

### Deferred minors (follow-up candidates)
- M1 / N4: extract-failure and non-2xx errors lack the content type.
- M2: `normalizeVailLiftName` folds only the first `" - "` (`vail-terrain.ts:69`).
- M3: no test that a closed lift with a numeric wait gets `minutes: null`; no -1/NaN/0 cases.
- M4: the double-space test can pass vacuously.
- M5: `parseVailTerrainFeed` doesn't check `area.Trails` (callers catch the throw).
- M6, M7: `normalizeVailLiftName` isn't null-safe; `Name` typed `string` although guards assume null.
- M8: the Stevens request test doesn't assert the exact UA/Accept/no Referer.
- M9: a builder throw surfaces a raw TypeError message.
- M10: no timeout/abort test for the Stevens provider.
- M11: `parseVailUpdatedText` accepts impossible dates (Feb 31).
- M12: valid inches with "--" cm nulls the base depth (old behaviour too).
- M13: tests lack 12 PM / single-digit-day cases; `parseFloat` accepts "12abc".
- N1: a timeout error reads "This operation was aborted" with no URL (`vail-page-client.ts:11-28`).
- N2: resort-reported snowfall reaches the AI `<resort_text>` even when stale (`AdvisorContextBuilder.ts:544-562`).
- N3: the assignment search is not string- or comment-aware (`vail-page-feed.ts:37-45`).
- N5: all-null `recentSnowfall` yields an empty `<resort_text>{}` block.
- N6: `no-undef` lint on fetch globals in new files (repo baseline has 290 lint errors).
- N7: commit 9c9131b's message hides the production change: squash-merge with a descriptive message, or name it in the PR.

### After deploy
Check `/api/v2/status?resortKey=stevens-pass`: `sourceChecks` stevens-pass `success: true`, `resortSnowReport.isFresh`; Heroku logs free of `Vail page … returned 403`.
