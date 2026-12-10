# WA accuracy fixes (Plan A) Implementation Plan

> **Status 2026-12-10 (Plan A): NOT STARTED.** Runs after Plan B. First re-run the preflight against the post-B tip (Rulings A11, A12: Task 11 drops Settings `aria-expanded`; Task 6 report-age rule rebases onto Plan C's `roadSource`). Batched: A1 = Tasks 1-3, A2 = 4-6, A3 = 7-10, A4 = 11-12, then Task 13 gate. Ledger: `is-stevens-open/.superpowers/sdd/2026-12-10-wa-accuracy-fixes/progress.md`.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix every finding in the WA validation report (5 Critical, 10 Important, 14 Minor) and the binding Plan A addenda, for Stevens, Crystal, Summit, White Pass and Mt Baker. Replace the scraped Synoptic token with an env token.

**Architecture:**
- **Closure field.** One new provider-agnostic field, `ResortStatus.operationsClosure`, records "not open yet" or "closed today", with an optional announced date.
  - At the two response entry points, one helper (`resolveEffectiveResortStatus`) turns an active closure into `isOpen=false`.
  - The field drives the API `status` and `message`, a new operating-status reason, the advisor gates and tomorrow ceiling, the page body class and the Lifts tile.
  - Stevens, Mt Baker, Crystal and White Pass each set it from their own source (Tasks 1–3).
- **Per-day hours.** Per-day hours and a "lift feed not trusted outside hours" switch go into `ResortSchedulingConfig`.
  - That object already reaches the browser as `window.RESORT_SCHEDULING_CONFIG` (`src/core/server.ts:616,635`), so the advisor display phase reads the same per-day hours.
  - Resorts that don't set these fields behave exactly as before.
- **Everything else** is local: one area per task, reusing the existing helpers.

**Tech Stack:** Node 24, TypeScript (strict), Express, vanilla JS front end (`public/app.js`, `public/header-actions.js`), Sass. Tests use a custom runner (`scripts/run-tests.ts`, one `ts-node` process per file, `node:assert`) and the browser bundle `scripts/build-ui-helper-browser.js`.

**Spec:**
- Findings: `/Users/matheusgoncalves/CODE/GIT/is-stevens-open/.superpowers/sdd/2026-12-10-localhost-flawless/validation-wa-report.md`
- Rulings (binding: "Global", "Plan A" and every "Plan A addendum" line): `.../2026-12-10-localhost-flawless/rulings.md`
- Pre-flight scan this revision answers: `/Users/matheusgoncalves/CODE/GIT/is-stevens-open/.superpowers/sdd/2026-12-10-wa-accuracy-fixes/preflight.md`
- Base state: HEAD `2884dc6` on `fix/vail-page-feed`. It contains P0 (`00ccd4f`) and the commute "Xh Ym" duration fix (`2884dc6`, `tests/commute-duration-format.test.ts`), so that addendum is done and has no task here. Line numbers were checked at that HEAD.
- The P2 time-zone work runs first. Its report, including the server launch command, will be at `.../2026-12-10-localhost-flawless/p2-tz-report.md`.

**Repo:** `/Users/matheusgoncalves/CODE/GIT/is-stevens-open`, branch `fix/vail-page-feed`.

## Global Constraints

- **No deploys or external account actions.** Commit only when the owner has authorised it (each task's commit step is for that case), and never on `main`. Never read `.env` or `.claude/settings.local.json`.
- **Localhost gate (Task 13):**
  - Exact build on :3001.
  - Check with curl, Chrome and the server log: every tile, click and modal, in both units, at desktop width and 390px mobile.
  - Launch with the command documented in `p2-tz-report.md`.
- **Tests:**
  - Every behaviour change has a positive, a negative and an edge test.
  - Every line in a test block below is a required assertion with the inputs and expected values shown. Fixture builders (`makeIntervals`, mock `fetch`) are written from the values given. Nothing ships as a comment.
  - Each task that adds a test file has its own step that registers it in the `testFiles` array of `scripts/run-tests.ts` (append; P2 also appends).
  - Register new browser modules in `scripts/build-ui-helper-browser.js` in dependency order. `tests/ui-bundle-integrity.test.ts` must pass.
  - Single file: `NODE_ENV=test npx ts-node tests/<file>.test.ts`. Everything: `npm run build` (build:light, then all tests).
- **Reuse.** Reuse the existing helpers and registries; no duplicated logic. WA output stays byte-identical unless a finding says it must change. Resorts that don't set a new config field keep their exact current output.
- **External requests:**
  - Use the honest UA `resortstatus/1.0 (+https://resortstatus.com)`, via `RESORTSTATUS_USER_AGENT` from `src/fetchers/resort/vail/vail-page-client.ts:3`.
  - Use single-flight (`coalescedGet`) and a cache. Back off on 429/5xx. Never work around access controls.
  - Manual requests are capped at 3 per site per implementer session, Chrome visits included. The local server's own scheduled polling is not counted.
- **No billed calls.**
  - No step may trigger an on-demand Google (commute) request or an AI summary.
  - `GET /api/v2/commute` is a cache read (`src/routes/commuteRoute.ts:83`, `getCommuteApiResponse`). It may be read.
  - The commute refresh route (`commuteRoute.ts:154`, `refreshCommuteCache`) must never be called.
  - `AI_SUMMARY_ENABLED=false` on every local launch.
- **Copy.** No emoji in product copy (`docs/website/07-copy-and-tone.md:36`) and no agency names in advisor or AI prose. These strings are fixed and defined once:

  | Use | Text |
  |---|---|
  | Closure headline / advisor chip | `Not open yet`, `Closed today` |
  | Closure subline | `Opening <Ddd, Mon D>`, `Reopens <Ddd, Mon D>` |
  | Advisor reasons | `Resort has not opened for the season`, `Resort is closed today` |
  | Advisor tomorrow support text | `Not open yet`, `Closed, reopening not announced`, `Closed until <Ddd, Mon D>` |
  | Advisor safety caution (pre-season) | `Resort has not opened for the season. Check the resort for an opening date.` |
  | Commute fallback source | `Typical` |
  | Road age | `Updated <time>`, `Report from <Mon D>` |
  | Advisor road caution | `Road report is out of date. Check current road conditions.` |
  | Crystal subtitle | `Next to Mount Rainier National Park` |
  | Weather tile action label | `View elevation weather` |

- **Dates.** `<Ddd, Mon D>` comes from one bundled helper, `formatIsoDateShort` (Task 1). The lifts tile and the advisor both import it.
- **Synoptic.** The token comes only from `config.SYNOPTIC_API_TOKEN` (env `SYNOPTIC_API_TOKEN`). These values count as unset: empty, whitespace, `your_synoptic_public_token`, or anything starting with `your_`. No scraping, and no Referer/Origin spoofing.
- **Official facts are never invented.** Where a task needs one, it names the URL to check. If the fact cannot be verified, that item is BLOCKED, its conditional assertions are skipped as described, and every other assertion still runs.

## Review Focus

1. **Resort-local day boundary.** Closure dates, "today/tomorrow", per-day hours and manual-alert expiry use the resort's timezone, not UTC.
   - Tests: Task 1 (closure at `2026-12-10T07:30:00Z`, which is 23:30 PT Wed Dec 9), Task 2 (`resolveDayScheduling` at the same instant is still Wednesday), Task 10 (expiry at 23:30 PT on the expiry day).
2. **A cached status read across an hours boundary.** The trust window is applied at response time with `now`. Test in Task 2: the same `ResortStatus` object gives different results at Wed 12:00 PT and Wed 16:10 PT.
3. **Year rollover in announced dates.** "Opening Saturday, Jan 2", parsed on 2026-12-31, means 2027-01-02. "Friday, Jan 2" contradicts the calendar, so it gives null. Tests in Task 1.
4. **A source page shape changes or a fetch fails.** Tests in Tasks 3, 1 and 9.
   - White Pass fragment missing or 5xx: operations unknown, never "8 open", and no retry for 5 minutes.
   - Vail feed that has lifts: no pre-season flag.
   - Synoptic 401: one request, then back-off, with no retry storm across 5 resorts.
5. **Zero vs missing, and placeholders.** Tests in Tasks 5, 6 and 9.
   - A resort-reported `0` shows "0 in"; a missing value shows nothing.
   - A station reading of 0 next to a resort 24h of 10 is not "No new snow".
   - A road report without a timestamp is not stale.
   - A placeholder Synoptic token is not a token.

---

### Task 1: Operations closure model, precedence and "Not open yet" / "Closed today" state (C4)

**Files:**
- Modify `src/core/types.ts`:
  - `ResortOperatingStatusReason` (24–33): add `"PRE_SEASON" | "CLOSED_TODAY"`.
  - `ResortStatus` (114) and `SourceCheck` (140): add `operationsClosure?: ResortOperationsClosure | null`.
- Create `src/services/resort-operations/operations-closure.ts`.
- Create `src/helpers/iso-date-format.ts`. Register it in the bundle before `helpers/ui-tiles/at-glance-lifts`.
- Modify `src/services/resort-operations/resort-operational-status.ts`:
  - Add `resolveEffectiveResortStatus`.
  - Put the closure check at the top of `resolveResortOperatingStatusTodayInternal` (128).
- Modify `src/services/resort-operations/service.ts` (39–48) and its `types.ts`.
- Modify `src/core/resolver.ts` `buildStatusResponse` (106–218): use the effective status for `resolveStatus`, `resolveResortSeasonStatus` and `resolveResortOperatingStatusToday`. The resort `SourceCheck` (168–198) carries the active closure.
- Modify the advisor files:
  - `src/advisor/AdvisorTypes.ts` and `AdvisorContextBuilder.ts` (around 471).
  - `AdvisorText.ts`.
  - `AdvisorHardStops.ts`: `injectResortOperationalReasons` at 353, `applyResortNotOperatingGate` at 381.
  - `ResortConditionsAdvisor.ts`: tomorrow block 426–437, cap 806–808.
  - `AdvisorDecisionEngine.ts`: `classifyOpsProfile` at 469.
- Modify `src/helpers/ui-status/status-helpers.ts` `resolveStatusBodyClass` (74–115).
- Modify `src/helpers/ui-tiles/at-glance-lifts.ts` (`renderAtGlanceLiftsTile` at 49) and the partial that styles `.at-glance-lifts`.
- Modify `src/fetchers/resort/vail/vail-terrain.ts` (status builder 270–322): the Stevens/Whistler signal.
- Modify `src/resorts/mt-baker/providers/resort-status.ts` (138–147): the Baker signal.
- Modify `.env.example` (`RESORT_OVERRIDES` comment, lines 28–33): document the precedence.
- Test: `tests/advisor/operations-closure.test.ts`. Update `tests/stevens-vail-resort-status.test.ts` for the off-season expectation.

**Interfaces:**
- Consumes:
  - `getDateString`, `getDateParts` from `src/helpers/timezone.ts`.
  - `TOMORROW_CLOSED_TODAY_POLICY` and `capTomorrow` (existing).
  - `parseMtBakerSnowReportHtml` (existing).
- Produces:

```ts
// src/core/types.ts
export type ResortOperationsClosureKind = "PRE_SEASON" | "CLOSED_TODAY";
export interface ResortOperationsClosure {
  kind: ResortOperationsClosureKind;
  reopensOn: string | null;   // resort-local YYYY-MM-DD announced by the resort; null = not announced
  asOf: string | null;        // resort-local YYYY-MM-DD the statement applies to; null = undated
  sourceText: string | null;  // plain text that triggered it, max 200 chars; null when inferred
}
// operations-closure.ts
export function parseAnnouncedDate(text: string, referenceIso: string): string | null;
export function addDaysToIsoDate(isoDate: string, days: number): string;
export function resolveActiveClosure(c: ResortOperationsClosure | null | undefined, now: Date, timezone: string): ResortOperationsClosure | null;
export function tomorrowCeilingForClosure(c: ResortOperationsClosure | null, now: Date, timezone: string): "STAY" | "PROBABLY_NOT" | null;
export function inferEmptyFeedPreSeason(feedIsEmpty: boolean, now: Date, timezone: string): ResortOperationsClosure | null;
export function deriveMtBakerClosure(
  parsed: { isAreaClosed: boolean; isTemporarilyClosed: boolean; slopeConditions: string | null; reopenMessage: string | null; reportDate: string | null },
  now: Date, timezone: string): ResortOperationsClosure | null;
// resort-operational-status.ts
export function resolveEffectiveResortStatus(status: ResortStatus | null, now: Date, scheduling?: ResortSchedulingConfig): ResortStatus | null;
// src/helpers/iso-date-format.ts (bundled)
export function formatIsoDateShort(isoDate: string): string; // "2026-12-12" -> "Sat, Dec 12"
// NormalizedResortOperations gains `operationsClosure: ResortOperationsClosure | null`.
// AdvisorContext gains optional `resortOperationsClosure?: ResortOperationsClosure | null` (read as `?? null`; existing literals need no change).
```

Rules:
- **`parseAnnouncedDate`**
  - It accepts `<Weekday>[,] <Month> <D>`, `<Month> <D>` and `<M>/<D>`. Months may be full or three-letter. Weekdays may be full or three-letter.
  - The year is the reference year, or the next year when the date would fall more than 180 days before the reference.
  - A weekday alone gives the next date with that weekday, 0–6 days from the reference.
  - A weekday that does not match the date gives null. No date gives null.
- **`resolveActiveClosure`** returns null when `asOf` is set and is not today (resort timezone), or when `reopensOn` is on or before today.
- **`tomorrowCeilingForClosure`:**
  - `PRE_SEASON` with `reopensOn` null or after tomorrow → `STAY`.
  - `CLOSED_TODAY` with `reopensOn` null → `PROBABLY_NOT`.
  - `CLOSED_TODAY` with `reopensOn` after tomorrow → `STAY`.
  - `reopensOn` equal to tomorrow → null.
- **`inferEmptyFeedPreSeason`** returns `{ kind: "PRE_SEASON", reopensOn: null, asOf: null, sourceText: null }` only when the feed is empty and the resort-local month is 9–12. Otherwise it returns null. The month guard stops a spring empty feed from reading as "Not open yet"; the owner may tune it.
- **`deriveMtBakerClosure`**
  - Gives `CLOSED_TODAY` when `isTemporarilyClosed || isAreaClosed || /closed/i.test(slopeConditions)`.
  - `asOf` is `parseAnnouncedDate(reportDate, todayIso)` and must equal today, or the result is null.
  - `reopensOn` is `parseAnnouncedDate(reopenMessage ?? "", todayIso)`.
- **`resolveEffectiveResortStatus`** returns the input itself when there is no active closure. Otherwise it returns a copy with `isOpen: false` and `operationsClosure` set to the active closure.
  - Task 2 adds the lift-feed trust window to this same helper.
  - It is called once at the top of `buildStatusResponse` and once in `normalizeResortOperations`.
- **Precedence (C4 addendum)**, documented in `.env.example`:
  - A `RESORT_OVERRIDES` `OPEN` entry sets only the season status. It never masks a live closure: `operationsClosure` or `FORCED_CLOSED` still give `NOT_OPERATING` and the `CLOSED` body class.
  - `SEASON_OVER` beats a live closure.
  - In `resolveStatusBodyClass`, after the existing unknown/unevaluated block:
    1. `SEASON_OVER` returns `"SEASON_OVER"`.
    2. Reasons `PRE_SEASON`/`CLOSED_TODAY` return `"CLOSED"`.
    3. The existing `OPEN` branch follows.

Fixtures used below:
- `TZ = "America/Los_Angeles"`.
- `NOON = new Date("2026-12-09T20:00:00Z")` (Wed 12:00 PT).
- `PRE = { kind: "PRE_SEASON", reopensOn: null, asOf: null, sourceText: null }`.
- `CLOSED = { kind: "CLOSED_TODAY", reopensOn: "2026-12-10", asOf: null, sourceText: null }`.
- `RAW_OPEN`: a `ResortStatus` with `isOpen: true`, `liftsOpen: 5`, `liftsClosed: 5`, `liftsTotal: 10`, `lastChecked: 2026-12-09T19:55:00Z`, `source: "stevens-pass"`.
- `OPEN_ROAD`: a `RoadStatus` with `isOpen: true`, `status: "Open"`, `lastChecked: NOON`.

Set `process.env.RESORT_OVERRIDES = '{"mt-baker":{"status":"OPEN"},"crystal-mountain":{"status":"SEASON_OVER"}}'` before any import.

- [ ] **Step 1: Write the failing tests** in `tests/advisor/operations-closure.test.ts`. Use the `test(name, fn)` harness from `tests/p0-white-pass-grooming.test.ts`.

```ts
// parseAnnouncedDate
assert.equal(parseAnnouncedDate("We will resume limited operations Thursday Dec 10", "2026-12-09"), "2026-12-10");
assert.equal(parseAnnouncedDate("Opening Saturday, Jan 2", "2026-12-31"), "2027-01-02");   // edge: rollover
assert.equal(parseAnnouncedDate("Opening Friday, Jan 2", "2026-12-31"), null);             // negative: Jan 2 2027 is a Saturday
assert.equal(parseAnnouncedDate("resume Monday Dec 10", "2026-12-09"), null);              // negative: Dec 10 2026 is a Thursday
assert.equal(parseAnnouncedDate("resume Thursday", "2026-12-09"), "2026-12-10");
assert.equal(parseAnnouncedDate("Wednesday, December 9", "2026-12-09"), "2026-12-09");      // full month name, same day
assert.equal(parseAnnouncedDate("Check back soon", "2026-12-09"), null);
// formatIsoDateShort
assert.equal(formatIsoDateShort("2026-12-12"), "Sat, Dec 12");
assert.equal(formatIsoDateShort("2027-01-02"), "Sat, Jan 2");
// resolveActiveClosure
assert.deepEqual(resolveActiveClosure(CLOSED, new Date("2026-12-10T07:30:00Z"), TZ), CLOSED);    // edge: 23:30 PT Dec 9
assert.equal(resolveActiveClosure(CLOSED, new Date("2026-12-10T16:00:00Z"), TZ), null);          // reopen day
assert.equal(resolveActiveClosure({ ...CLOSED, reopensOn: null, asOf: "2026-12-08" }, NOON, TZ), null);
// tomorrowCeilingForClosure
assert.equal(tomorrowCeilingForClosure(PRE, NOON, TZ), "STAY");
assert.equal(tomorrowCeilingForClosure(CLOSED, NOON, TZ), null);                                 // reopens tomorrow
assert.equal(tomorrowCeilingForClosure({ ...CLOSED, reopensOn: null }, NOON, TZ), "PROBABLY_NOT");
assert.equal(tomorrowCeilingForClosure({ ...CLOSED, reopensOn: "2026-12-12" }, NOON, TZ), "STAY");
// operating status: PRE_SEASON wins at 08:00, 12:00 and 23:00 PT
for (const iso of ["2026-12-09T16:00:00Z", "2026-12-09T20:00:00Z", "2026-12-10T07:00:00Z"]) {
  const r = resolveResortOperatingStatusToday({ ...RAW_OPEN, operationsClosure: PRE }, new Date(iso), stevensResortSchedulingConfig);
  assert.deepEqual([r.status, r.reason, r.evaluated], ["NOT_OPERATING", "PRE_SEASON", true]);
}
assert.equal(resolveResortOperatingStatusToday(RAW_OPEN, NOON, stevensResortSchedulingConfig).reason, "OPERATING"); // negative
// effective status
assert.equal(resolveEffectiveResortStatus(RAW_OPEN, NOON), RAW_OPEN);                            // same object when no closure
assert.equal(resolveEffectiveResortStatus({ ...RAW_OPEN, operationsClosure: PRE }, NOON)!.isOpen, false);
// C4 precedence (addendum)
const bakerClosed = { ...RAW_OPEN, source: "mt-baker", isOpen: false, liftsOpen: 0, liftsClosed: 10, operationsClosure: { ...CLOSED, reopensOn: null, asOf: "2026-12-09" } };
const rBaker = buildStatusResponse(OPEN_ROAD, bakerClosed, NOON, mtBakerResortSchedulingConfig, "mt-baker");
assert.deepEqual([rBaker.resortSeasonStatus, rBaker.resortSeasonStatusOverrideActive, rBaker.resortOperatingStatusReason], ["OPEN", true, "CLOSED_TODAY"]);
assert.equal(resolveStatusBodyClass(rBaker.status, "OPEN", true, "NOT_OPERATING", true, "CLOSED_TODAY"), "CLOSED"); // OPEN override + live closure -> closed today
const rCrystal = buildStatusResponse(OPEN_ROAD, { ...RAW_OPEN, source: "crystal-mountain", operationsClosure: PRE }, NOON, crystalResortSchedulingConfig, "crystal-mountain");
assert.equal(rCrystal.isSeasonalClosure, true);
assert.equal(resolveStatusBodyClass(rCrystal.status, "SEASON_OVER", true, "NOT_OPERATING", true, "PRE_SEASON"), "SEASON_OVER"); // SEASON_OVER wins
const rStevens = buildStatusResponse(OPEN_ROAD, { ...RAW_OPEN, operationsClosure: PRE }, NOON, stevensResortSchedulingConfig, "stevens-pass");
assert.deepEqual([rStevens.resortSeasonStatus, rStevens.resortSeasonStatusOverrideActive, rStevens.resortOperatingStatusReason], ["CLOSED", false, "PRE_SEASON"]); // no override: live
assert.equal(resolveStatusBodyClass("OPEN", "OPEN", true, "NOT_OPERATING", true, "NO_LIFTS_OPEN"), "ROAD_PARTIAL_RESORT_OPEN"); // unchanged
// advisor
const base = evaluateAdvisor("tomorrow", makeContext({ scenario: "tomorrow" }));
assert.notEqual(base.decision, "STAY");                                                           // precondition: the fixture is not already STAY
assert.equal(evaluateAdvisor("today", makeContext({ resortOperationsClosure: PRE, resortOperatingStatusToday: "NOT_OPERATING", resortOperatingStatusEvaluated: true, resortOperatingStatusReason: "PRE_SEASON" })).decision, "STAY");
const t1 = evaluateAdvisor("tomorrow", makeContext({ scenario: "tomorrow", resortOperationsClosure: PRE, resortClosureExplicit: true }));
assert.deepEqual([t1.decision, t1.supportText], ["STAY", "Not open yet"]);
const t2 = evaluateAdvisor("tomorrow", makeContext({ scenario: "tomorrow", resortOperationsClosure: { ...CLOSED, reopensOn: "2026-12-12" }, resortClosureExplicit: true, now: NOON }));
assert.deepEqual([t2.decision, t2.supportText], ["STAY", "Closed until Sat, Dec 12"]);
const t3 = evaluateAdvisor("tomorrow", makeContext({ scenario: "tomorrow", resortOperationsClosure: CLOSED, resortClosureExplicit: true, now: NOON }));
assert.equal(t3.decision, base.decision);                                                         // reopens tomorrow: no cap
// Lifts tile
const html = renderAtGlanceLiftsTile([{ source: "stevens-pass", liftsTotal: 0, operationsClosure: PRE } as never])!;
assert.ok(html.includes("Not open yet") && !html.includes("lift-status-item"));
assert.ok(renderAtGlanceLiftsTile([{ source: "mt-baker", liftsTotal: 0, operationsClosure: { ...CLOSED, reopensOn: "2026-12-12" } } as never])!.includes("Reopens Sat, Dec 12"));
assert.equal(renderAtGlanceLiftsTile([{ source: "stevens-pass", liftsTotal: 0 } as never]), null);   // negative: unchanged
// provider signals
assert.deepEqual(inferEmptyFeedPreSeason(true, NOON, TZ), PRE);
assert.equal(inferEmptyFeedPreSeason(true, new Date("2026-04-20T19:00:00Z"), TZ), null);        // edge: spring
assert.equal(inferEmptyFeedPreSeason(false, NOON, TZ), null);
assert.equal((await stevensStatusFrom("whistler-lift-page.html")).operationsClosure ?? null, null); // in-season Vail feed: no flag
const bakerParsed = { isAreaClosed: true, isTemporarilyClosed: false, slopeConditions: "CLOSED", reopenMessage: "Check Snow Report for Re-Opening Date", reportDate: "Wednesday, December 9" };
assert.deepEqual(deriveMtBakerClosure(bakerParsed, NOON, TZ), { kind: "CLOSED_TODAY", reopensOn: null, asOf: "2026-12-09", sourceText: "Check Snow Report for Re-Opening Date" });
assert.equal(deriveMtBakerClosure(bakerParsed, new Date("2026-12-10T20:00:00Z"), TZ), null);    // edge: yesterday's report
assert.equal(deriveMtBakerClosure({ ...bakerParsed, isAreaClosed: false, slopeConditions: "OPEN" }, NOON, TZ), null);
assert.equal(deriveMtBakerClosure({ ...bakerParsed, reportDate: null }, NOON, TZ), null);
assert.equal(parseMtBakerSnowReportHtml(read("mt-baker-snow-report-live.html"))!.isAreaClosed, true);  // fixture still parses as closed
```

`stevensStatusFrom(name)` stubs `fetch` with `tests/fixtures/vail/<name>` exactly as `tests/stevens-vail-resort-status.test.ts:50` does, then calls `fetchResortStatus()`.

- [ ] **Step 2: Register the test** by appending `"tests/advisor/operations-closure.test.ts"` to `testFiles` in `scripts/run-tests.ts`.
- [ ] **Step 3: Run it and check that it fails.** Run `NODE_ENV=test npx ts-node tests/advisor/operations-closure.test.ts`. Expected: FAIL, `operations-closure` module not found.
- [ ] **Step 4: Implement the model, the effective status, the resolver and the advisor.**
  - The tomorrow block uses `tomorrowCeilingForClosure`. When it returns a ceiling:
    - Call `capTomorrow(ceiling)`.
    - Add the safety caution: `RESORT_CLOSED_TODAY_CHECK_TOMORROW` for `CLOSED_TODAY`, or the new `RESORT_NOT_OPEN_YET_CHECK_OPENING` (copy table) for `PRE_SEASON`.
    - After the cap at line 806, set `supportText` from the copy table, using `formatIsoDateShort`.
  - The old `resortClosureExplicit` path runs only when `resortOperationsClosure` is null.
  - `injectResortOperationalReasons` adds `RESORT_NOT_OPEN_YET` / `RESORT_CLOSED_TODAY`.
  - `applyResortNotOperatingGate` returns `STAY`/`HIGH` with the chip and reason from the copy table.
  - `classifyOpsProfile` returns `"closed"` when a closure is set.
- [ ] **Step 5: Implement the UI state.**
  - Change `resolveStatusBodyClass` to the order given in the Rules.
  - `renderAtGlanceLiftsTile` checks the resort check's `operationsClosure` first. It renders an `.at-glance-lifts-closure` headline and subline with `formatIsoDateShort`, and no pills. The Trails & Grooming button stays.
- [ ] **Step 6: Implement the provider signals and docs.**
  - The Vail builder calls `inferEmptyFeedPreSeason(feed.Lifts.length === 0 && every GroomingArea has no lifts and no trails, new Date(), scheduling.timezone)`.
  - Mt Baker sets `operationsClosure = deriveMtBakerClosure(parsed, new Date(), tz)` and `explicitClosure: operationsClosure !== null`.
  - Add the precedence note to `.env.example`: "OPEN sets the season only; a live closure from the resort still shows closed. SEASON_OVER and CLOSED win over live data."
- [ ] **Step 7: Run the tests.** The Step 3 file passes. `npm run build` passes, including `tests/advisor/scenario-scope.test.ts`, `closure-context.test.ts`, `mt-baker.test.ts` and `stevens-vail-resort-status.test.ts`.
  - The in-season snapshot `stevens-status-old-path.snapshot.json` is unchanged.
  - The off-season expectation in `stevens-vail-resort-status.test.ts` gains `operationsClosure` only when the test clock is in Sep–Dec. Pin it with the stubbed clock that file already uses; if it has none, assert through `inferEmptyFeedPreSeason`.
- [ ] **Step 8: Commit.** `feat(ops): not-open-yet and closed-today state, override precedence, tomorrow ceiling (C4)`.

---

### Task 2: Crystal real operating window, banner closure and per-day advisor phase (C1)

**Files:**
- Modify `src/core/resorts/types/index.ts` (`ResortSchedulingConfig`, 57–82).
- Create `src/core/resorts/scheduling/daily.ts`. Register it in the bundle after `core/resorts/scheduling/default` and before `helpers/ui-advisor/advisor-phase-helpers`.
- Modify these consumers of `operatingHours`/`nightSkiWindow` so they read the day's values:
  - `src/scheduling/operating-windows.ts`: `getResortOperatingMode` 197–213, `isInNightSkiWindow` 230–240, `isNightSkiLikely` 252–262.
  - `src/advisor/AdvisorContextBuilder.ts` 413–421.
  - `src/advisor/closure-context.ts` 162: use tomorrow's date.
  - `src/services/ai-summary/boundary/boundary-rules-engine.ts` 64–65.
  - `src/services/ai-summary/ai-summary-prompt.ts` 328.
  - `src/helpers/ui-advisor/advisor-phase-helpers.ts` 82–93 (`getAdvisorDisplayPhase`).
  - `src/core/server.ts` 124–129: the startup log adds `dailyHoursConfigured: Boolean(scheduling.dailyHours)`.
- No payload change. `src/core/server.ts:616,635` already serializes the request resort's whole `scheduling` object into `window.RESORT_SCHEDULING_CONFIG`. `getDefaultResortSchedulingConfig()` (`resort-scheduling-config.ts:45–61`) spreads it over the default, so `dailyHours` and `liftFeedTrustedOutsideHours` reach the browser as they are.
  - The two browser callers, `src/helpers/ui-tiles/at-glance-sisosig.ts:37` and `src/helpers/ui-advisor/advisor-tile-renderer.ts:242`, stay unchanged.
- Modify `src/services/resort-operations/resort-operational-status.ts`:
  - Add `applyLiftFeedTrustWindow` and call it inside `resolveEffectiveResortStatus` (Task 1), before the closure.
  - Guard the outside-window "lifts open" branch (143–169) with `scheduling?.liftFeedTrustedOutsideHours !== false`.
- Modify `src/resorts/crystal/scheduling/scheduling-config.ts` (18–26).
- Create `src/resorts/crystal/providers/banner-closure.ts`. Modify `src/resorts/crystal/providers/resort-status.ts` (62–113).
- Test: `tests/crystal-operating-window.test.ts`.

**Interfaces:**
- Consumes: Task 1 `ResortOperationsClosure`, `parseAnnouncedDate`, `resolveActiveClosure`, `resolveEffectiveResortStatus`.
- Produces:

```ts
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = Sunday, resort-local
export type DailyHours = { operatingHours: ResortSchedulingConfig["operatingHours"]; nightSkiWindow: ResortSchedulingConfig["nightSkiWindow"] };
// ResortSchedulingConfig gains:
dailyHours?: Partial<Record<Weekday, DailyHours>>;   // JSON keys "0".."6" survive the inline-script round trip
liftFeedTrustedOutsideHours?: boolean;              // default true
// src/core/resorts/scheduling/daily.ts (bundled)
export function resolveDayScheduling(schedule: ResortSchedulingConfig, at: Date): ResortSchedulingConfig;
// src/services/resort-operations/resort-operational-status.ts
export function applyLiftFeedTrustWindow(status: ResortStatus, now: Date, scheduling: ResortSchedulingConfig): ResortStatus;
// src/resorts/crystal/providers/banner-closure.ts
export function parseCrystalBannerClosure(bannerHtml: string | null | undefined, now: Date, timezone: string): ResortOperationsClosure | null;
// src/helpers/ui-advisor/advisor-phase-helpers.ts (signature widened; existing callers unchanged)
export function getAdvisorDisplayPhase(nowMinutes?: number, now?: Date, schedule?: ResortSchedulingConfig): AdvisorDisplayPhase;
```

Rules:
- **`resolveDayScheduling`**
  - The weekday is `new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay()`, where `p = getDateParts(at, schedule.timezone)`.
  - With no `dailyHours[weekday]`, it returns the same object it was given.
  - Otherwise it returns a copy with that day's `operatingHours` and `nightSkiWindow`.
- **`getAdvisorDisplayPhase`**
  - `now` defaults to `new Date()` and `schedule` defaults to `getDefaultResortSchedulingConfig()`.
  - `day = resolveDayScheduling(schedule, now)`, and `minutes = nowMinutes ?? getMinutesSinceMidnight(now, day.timezone)`.
  - The rest of the logic is unchanged.
  - For WA and Whistler the default matches today's `getPTMinutesSinceMidnight()`: the same offset, and no `dailyHours` means the same object.
- **`applyLiftFeedTrustWindow`**
  - It is a no-op (returns the same object) unless `liftFeedTrustedOutsideHours === false` and `getResortOperatingMode(now, resolveDayScheduling(scheduling, now)) !== "EVALUATING"`.
  - When it applies, it returns a copy:
    - `liftsScheduled += liftsOpen`, then `liftsOpen = 0`.
    - `liftNamesByStatus.Open` moves into `Scheduled`.
    - Every `operationsData.lifts[i].status` that equals "open" (case-insensitive) becomes `"Scheduled"`.
    - `isOpen = false`.
  - It never mutates its input.
- **`parseCrystalBannerClosure`:** strip the HTML to text. An optional leading `<Mon> <D>` sets `bannerDate`; otherwise `bannerDate` is today.
  - "Resume" rule: a sentence that matches `/\bresume\s+(?:limited\s+|normal\s+|full\s+|daily\s+)?operations\b/i` and has no `/night/i`. If `parseAnnouncedDate(sentence, bannerDate)` is after today, the result is `CLOSED_TODAY` with that `reopensOn` and `asOf: null`.
  - "Closed" rule: `/\bclosed\s+(?:today|all day)\b/i` gives `CLOSED_TODAY` with `asOf: bannerDate`. `reopensOn` comes from a resume clause if there is one.
  - Anything else gives null. `sourceText` is the stripped text, cut to 200 chars.

Fixtures used below:
- `TZ = "America/Los_Angeles"`.
- `TEST_CFG = { ...defaultResortSchedulingConfig, dailyHours: { 3: { operatingHours: { startMinutes: 570, endMinutes: 960 }, nightSkiWindow: noNightSkiWindow(960) } }, liftFeedTrustedOutsideHours: false }`. Wednesday closes at 16:00; other days use the default 09:30–22:00. This config is test-local and does not depend on Crystal's real hours.
- Times: `WED_1200 = 2026-12-09T20:00:00Z`, `WED_1610 = 2026-12-10T00:10:00Z`, `WED_1630 = 2026-12-10T00:30:00Z`, `WED_2330 = 2026-12-10T07:30:00Z`, `THU_1630 = 2026-12-11T00:30:00Z`, `WED_2230_STEVENS = 2026-12-10T06:30:00Z`.
- `RAW_OPEN`: a Crystal `ResortStatus` with `isOpen: true`, `liftsOpen: 2`, `liftsScheduled: 0`, `liftsClosed: 9`, `liftsTotal: 11`, `lastChecked: 2026-12-09T23:55:00Z`.
  - `liftNamesByStatus.Open = ["Chinook", "Discovery"]`.
  - `operationsData.lifts`: Chinook `"open"`, Discovery `"Open"`, and 9 lifts `"Closed"`.
- `OPEN_ROAD` as in Task 1.

At the top of the file, before any import: `delete process.env.RESORT_OVERRIDES`.

- [ ] **Step 1: Verify Crystal's official hours.** This is a fact; do not invent it.
  - The site serves an Incapsula bot check to scripts: a 212-byte challenge on 2026-12-09. Do not bypass it.
  - In Chrome, open `https://www.crystalmountainresort.com/`, follow "Hours of Operation" and record that URL. Record the lift close and the night-skiing hours for each weekday of the current period. If the hours are listed by date range, encode only the range that contains today and note its end date in a comment. Count these visits against the 3-visit Crystal budget.
  - Outcome **VERIFIED**: the `dailyHours` values plus a citation comment (URL and the date checked).
  - Outcome **BLOCKED**: keep the existing 09:30–22:00 config, set only `liftFeedTrustedOutsideHours: false`, and record BLOCKED in the task report.
- [ ] **Step 2: Write the failing tests.**

```ts
// resolveDayScheduling (test-local config)
assert.equal(resolveDayScheduling(TEST_CFG, WED_1630).operatingHours.endMinutes, 960);
assert.equal(resolveDayScheduling(TEST_CFG, WED_2330).operatingHours.endMinutes, 960);           // edge: UTC Thursday, still Wednesday in PT
assert.equal(resolveDayScheduling(TEST_CFG, THU_1630).operatingHours.endMinutes, 1320);
assert.equal(resolveDayScheduling(stevensResortSchedulingConfig, WED_1630), stevensResortSchedulingConfig); // negative: same object
// advisor display phase, via the browser config path
(globalThis as any).window = { RESORT_SCHEDULING_CONFIG: JSON.parse(JSON.stringify(TEST_CFG)) };     // the same JSON round trip as server.ts:635
assert.equal(getAdvisorDisplayPhase(undefined, WED_1630), "after-close");
assert.equal(getAdvisorDisplayPhase(undefined, THU_1630), "normal");
assert.equal(getAdvisorDisplayPhase(23 * 60, THU_1630), "after-close");                           // explicit minutes still honoured
assert.equal(getAdvisorDisplayPhase(5 * 60, THU_1630), "post-midnight-pre-refresh");
delete (globalThis as any).window;
assert.equal(getAdvisorDisplayPhase(undefined, WED_1630), "normal");                              // negative: no window config, default 22:00 close
// trust window: one cached object read at two times (Review Focus 2)
assert.equal(applyLiftFeedTrustWindow(RAW_OPEN, WED_1200, TEST_CFG), RAW_OPEN);                   // inside hours: same object
const after = applyLiftFeedTrustWindow(RAW_OPEN, WED_1610, TEST_CFG);
assert.deepEqual([after.liftsOpen, after.liftsScheduled, after.isOpen], [0, 2, false]);
assert.deepEqual(after.operationsData!.lifts.slice(0, 2).map(l => l.status), ["Scheduled", "Scheduled"]);
assert.equal(RAW_OPEN.liftsOpen, 2);                                                              // input not mutated
const r = resolveResortOperatingStatusToday(RAW_OPEN, WED_1610, TEST_CFG);
assert.deepEqual([r.status, r.reason], ["NOT_OPERATING", "FORCED_CLOSED"]);
const trusted = { ...RAW_OPEN, lastChecked: new Date("2026-12-10T06:25:00Z") };
assert.equal(resolveResortOperatingStatusToday(trusted, WED_2230_STEVENS, defaultResortSchedulingConfig).reason, "OPERATING"); // negative: a trusted feed keeps today's after-close behaviour
// banner
const b = "Dec 9 4:45 PM: We will resume limited operations Thursday Dec 10 with Chinook and Discovery Scheduled";
assert.deepEqual(parseCrystalBannerClosure(b, WED_1200, TZ), { kind: "CLOSED_TODAY", reopensOn: "2026-12-10", asOf: null, sourceText: b });
assert.equal(parseCrystalBannerClosure(b, new Date("2026-12-10T17:00:00Z"), TZ), null);           // reopen day
assert.equal(parseCrystalBannerClosure("We will resume night operations Friday Dec 11", WED_1200, TZ), null); // negative
assert.deepEqual(parseCrystalBannerClosure("<p>Closed today due to wind.</p>", WED_1200, TZ), { kind: "CLOSED_TODAY", reopensOn: null, asOf: "2026-12-09", sourceText: "Closed today due to wind." });
assert.equal(parseCrystalBannerClosure(null, WED_1200, TZ), null);
// an active closure reaches status and message (inside hours, lifts still shown open)
const resp = buildStatusResponse(OPEN_ROAD, { ...RAW_OPEN, lastChecked: new Date("2026-12-09T19:55:00Z"), operationsClosure: parseCrystalBannerClosure(b, WED_1200, TZ) }, WED_1200, TEST_CFG, "crystal-mountain");
assert.notEqual(resp.status, Status.OPEN);
assert.ok(!STATUS_MESSAGES[Status.OPEN].includes(resp.message));
assert.equal(resp.resortOperatingStatusReason, "CLOSED_TODAY");
// Crystal real config: exactly one branch, per Step 1
// VERIFIED: for each verified weekday w with close C (minutes), at noon PT on a December 2026 date with weekday w:
//   assert.equal(resolveDayScheduling(crystalResortSchedulingConfig, d).operatingHours.endMinutes, C)
//   with window config = crystalResortSchedulingConfig: assert.equal(getAdvisorDisplayPhase(undefined, <d at C+10 PT>), "after-close")
// BLOCKED:
//   assert.equal(crystalResortSchedulingConfig.dailyHours, undefined);
//   assert.deepEqual([crystalResortSchedulingConfig.operatingHours.startMinutes, crystalResortSchedulingConfig.operatingHours.endMinutes], [570, 1320]);
// both branches:
assert.equal(crystalResortSchedulingConfig.liftFeedTrustedOutsideHours, false);
```

The VERIFIED/BLOCKED block is a branch the implementer writes as real assertions, using the values from Step 1. It is not left as a comment.

- [ ] **Step 3: Register the test** by appending `"tests/crystal-operating-window.test.ts"` to `testFiles`.
- [ ] **Step 4: Run it and check that it fails.** Run `NODE_ENV=test npx ts-node tests/crystal-operating-window.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 5: Implement the types, `daily.ts`, the consumers and `getAdvisorDisplayPhase`.** `getTomorrowOpening` resolves the scheduling for tomorrow's local date.
- [ ] **Step 6: Implement `applyLiftFeedTrustWindow`** inside `resolveEffectiveResortStatus`, and add the resolver guard.
- [ ] **Step 7: Implement the Crystal pieces.**
  - Update the config per the Step 1 outcome.
  - Run `parseCrystalBannerClosure` on `SnowReport.Alert || LiftNotification`, wired into `fetchCrystalResortStatus`: set `operationsClosure` and `explicitClosure: closure !== null`.
- [ ] **Step 8: Run the tests.** The file passes. `npm run build` passes, including the advisor, ai-summary, `root-html-injection`, bundle-integrity and `p0-*` tests.
- [ ] **Step 9: Commit.** `fix(crystal): per-day hours, distrust feed outside hours, banner closure (C1)`.

---

### Task 3: White Pass season signal and real conditions notes (C2, I7)

**Files:**
- **Fixtures.** Copy two files, saved on 2026-12-09 with the honest UA, from `/Users/matheusgoncalves/CODE/GIT/resort-status/docs/superpowers/plans/fixtures/2026-12-10-wa-accuracy/` to `tests/fixtures/white-pass/`:
  - `white-pass-snow-report-page-2026-12-09.html`: the page. It holds `data-fragment-type="snow_report" data-url="https://skiwhitepass.com/fragments/blocks/074101ba-…/shared_component/0"` and no Statamic nocache sections.
  - `white-pass-snow-report-fragment-2026-12-09.html`, which contains:
    - Notes: "Wednesday, December 9th at 8:00 AM … We'll give an on Opening Day later in the week!"
    - Stats: "Updated Tuesday 12/8, 8:00 am"; 12h 3″; 24h 5″; base "Variable".
    - Snow notes: "…awaiting colder temps in order to make snow…".
- **Hours fixture.** Capture the hours-and-lifts page once (White Pass request 1 of 3 for this session; the URL is in `source-client.ts` `fetchHoursAndLiftsHtml`, line 72) to `tests/fixtures/white-pass/hours-and-lifts-<date>.html`.
- Modify `src/resorts/white-pass/providers/source-client.ts`:
  - Replace the nocache flow (62–196) with the page → fragment flow.
  - Set the UA to `RESORTSTATUS_USER_AGENT` (line 12).
  - Use `coalescedGet`.
- Create `src/resorts/white-pass/providers/conditions-parser.ts`.
- Modify `src/resorts/white-pass/providers/resort-status.ts` (48–139).
- Modify `src/resorts/white-pass/snowfall/snow-report.ts` (93–162). Remove the prose fallback at 110–116; lines 123–144 stop reading `nocacheRegions`.
- Test: `tests/white-pass-season-signal.test.ts`. `tests/p0-white-pass-grooming.test.ts` must keep passing.

**Interfaces:**
- Consumes: Task 1 `ResortOperationsClosure`, `parseAnnouncedDate`; `sanitizeHtml`.
- Produces:

```ts
export const WHITE_PASS_FRAGMENT_TTL_MS = 5 * 60 * 1000;
export const WHITE_PASS_FRAGMENT_BACKOFF_MS = 5 * 60 * 1000;
export function extractSnowReportFragmentUrl(pageHtml: string): string | null;   // https://skiwhitepass.com/fragments/... only
export function fetchWhitePassFragment(url: string, nowMs?: number): Promise<string | null>; // cache + back-off; last good on 429/5xx
export function _resetWhitePassFragmentStateForTests(): void;
export interface WhitePassConditions {
  mountainNotesText: string | null; mountainNotesHtml: string | null;   // .conditions-notes .prose
  snowNotesText: string | null;                                         // .snow-notes .prose
  snowReportUpdatedText: string | null;                                 // "#snow-report p.timestamp"
  newSnow12hIn: number | null; newSnow24hIn: number | null; baseDepthIn: number | null; // "Variable" -> null
  seasonSignal: "PRE_SEASON" | "IN_SEASON" | "UNKNOWN";
  announcedOpeningDate: string | null;                                  // parseAnnouncedDate on the sentence containing "Opening Day"
}
export function parseWhitePassConditions(fragmentHtml: string | null, todayIso: string): WhitePassConditions;
// WhitePassHtmlFetchResult: `nocacheRegions` replaced by `fragmentHtml: string | null`
```

Rules (ruling C2):
- **Season signal.**
  - `PRE_SEASON` when either notes text matches `/\bopening day\b/i`, `/\bawaiting colder temps\b/i`, `/\btypically requires about \d+/i` or `/\bnot (?:yet )?open\b/i`.
  - `IN_SEASON` when notes exist and none of those match.
  - `UNKNOWN` when both notes are missing.
- **Lifts by signal.**
  - `PRE_SEASON`: every lift is `Closed`, `liftsOpen` is 0, `isOpen` is false, and `operationsClosure = { kind: "PRE_SEASON", reopensOn: announcedOpeningDate, asOf: null, sourceText: mountainNotesText cut to 200 chars }`.
  - `UNKNOWN`: lift counts are omitted, every lift has status `"Unknown"`, `isOpen` is false, and the status is `"Lift status unconfirmed"`.
  - `IN_SEASON`: the existing table logic.
- **Fragment fetch.**
  - A good body is cached for `WHITE_PASS_FRAGMENT_TTL_MS`.
  - On 429/5xx it returns the last good body (or null) and makes no request for `WHITE_PASS_FRAGMENT_BACKOFF_MS`.

Fixtures used below:
- `page` and `frag` are the two copied files. `hours` is the captured hours page.
- `IN_SEASON_FRAG = '<div class="conditions-notes"><div class="prose"><p>All lifts running today.</p></div></div>'`.
- `mockFetch(routes)` maps a URL prefix to `{ status, body }` and records each requested URL in `calls`.

- [ ] **Step 1: Capture the hours fixture** (one request), then write the failing tests.

```ts
assert.match(extractSnowReportFragmentUrl(page)!, /^https:\/\/skiwhitepass\.com\/fragments\/blocks\//);
assert.equal(extractSnowReportFragmentUrl(page.replace("https://skiwhitepass.com/fragments", "https://evil.example/fragments")), null); // edge
assert.equal(extractSnowReportFragmentUrl("<html></html>"), null);
const c = parseWhitePassConditions(frag, "2026-12-09");
assert.deepEqual([c.seasonSignal, c.newSnow24hIn, c.newSnow12hIn, c.baseDepthIn, c.snowReportUpdatedText], ["PRE_SEASON", 5, 3, null, "Updated Tuesday 12/8, 8:00 am"]);
assert.ok(c.mountainNotesText!.includes("Opening Day") && !/merch/i.test(c.mountainNotesText!));
assert.equal(parseWhitePassConditions(IN_SEASON_FRAG, "2026-12-09").seasonSignal, "IN_SEASON");   // negative
assert.equal(parseWhitePassConditions(null, "2026-12-09").seasonSignal, "UNKNOWN");               // edge
// provider
mockFetch({ [HOURS_URL]: { status: 200, body: hours }, [SNOW_PAGE_URL]: { status: 200, body: page }, [FRAGMENT_URL]: { status: 200, body: frag } });
const s = await fetchWhitePassResortStatus();
assert.deepEqual([s.liftsOpen, s.isOpen, s.operationsClosure?.kind], [0, false, "PRE_SEASON"]);
assert.ok(s.operationsData!.lifts.every(l => l.status === "Closed"));
clearWhitePassHtmlCaches(); _resetWhitePassFragmentStateForTests();
mockFetch({ [HOURS_URL]: { status: 200, body: hours }, [SNOW_PAGE_URL]: { status: 200, body: page }, [FRAGMENT_URL]: { status: 200, body: IN_SEASON_FRAG } });
const tableOpen = (await fetchWhitePassResortStatus()).liftsOpen;
assert.equal(tableOpen, countOpenRowsWithExistingParser(hours));                                   // IN_SEASON: table trusted (unchanged)
clearWhitePassHtmlCaches(); _resetWhitePassFragmentStateForTests();
mockFetch({ [HOURS_URL]: { status: 200, body: hours }, [SNOW_PAGE_URL]: { status: 200, body: page }, [FRAGMENT_URL]: { status: 500, body: "" } });
const u = await fetchWhitePassResortStatus();
assert.deepEqual([u.liftsTotal, u.liftsOpen, u.isOpen, u.status], [undefined, undefined, false, "Lift status unconfirmed"]); // Review Focus 4
// back-off and last good
_resetWhitePassFragmentStateForTests();
mockFetch({ [FRAGMENT_URL]: { status: 200, body: "A" } });
assert.equal(await fetchWhitePassFragment(FRAGMENT_URL, 0), "A");
mockFetch({ [FRAGMENT_URL]: { status: 429, body: "" } });
assert.equal(await fetchWhitePassFragment(FRAGMENT_URL, WHITE_PASS_FRAGMENT_TTL_MS + 1), "A");     // last good returned
assert.equal(await fetchWhitePassFragment(FRAGMENT_URL, WHITE_PASS_FRAGMENT_TTL_MS + 60_000), "A");
assert.equal(calls.length, 1);                                                                     // no request during back-off
await fetchWhitePassFragment(FRAGMENT_URL, WHITE_PASS_FRAGMENT_TTL_MS + 1 + WHITE_PASS_FRAGMENT_BACKOFF_MS + 1);
assert.equal(calls.length, 2);
assert.ok(calls.every(() => lastUserAgent === "resortstatus/1.0 (+https://resortstatus.com)"));
// snow report
const rep = await fetchWhitePassSnowReport(); // with the PRE_SEASON routes
assert.ok(rep!.resortSummary!.includes("Opening Day") && !/merch/i.test(rep!.resortSummary!));
assert.deepEqual(rep!.recentSnowfall, { newSnowIn: null, snow24hIn: 5, snow48hIn: null });
assert.equal(rep!.reportDateTime, "Updated Tuesday 12/8, 8:00 am");
```

`HOURS_URL`, `SNOW_PAGE_URL` and `fetchWhitePassSnowReport` are the existing names in `source-client.ts` and `snow-report.ts`; import them. `countOpenRowsWithExistingParser` calls the existing hours-table parser. `FRAGMENT_URL` is the `data-url` from the fixture.

- [ ] **Step 2: Register the test** by appending `"tests/white-pass-season-signal.test.ts"` to `testFiles`.
- [ ] **Step 3: Run it and check that it fails.** Run `NODE_ENV=test npx ts-node tests/white-pass-season-signal.test.ts`. Expected: FAIL.
- [ ] **Step 4: Implement the client, the parser and the provider rules.**
  - The snow report's `resortSummary` is `mountainNotesHtml` followed by the snow notes. With no notes it is `null`; there is no prose fallback.
- [ ] **Step 5: Run the tests.** The file passes, `tests/p0-white-pass-grooming.test.ts` passes, and `npm run build` passes.
- [ ] **Step 6: Commit.** `fix(white-pass): season signal from conditions notes; real notes as notice (C2, I7)`.

---

### Task 4: Real 3-hour snowfall (C5)

**Files:**
- Modify `src/core/resorts/snowfall/types.ts` (`RecentSnowIntervals`, 32–49).
- Modify `src/fetchers/snowfall/snotel/snotel-timeseries.ts` (296–315).
- Modify `src/fetchers/snowfall/nws-wrh/nws-wrh-timeseries.ts`: the interval build inside `fetchNwsWrhTimeseriesRecentSnow`, at 884–902 at HEAD. Cite the function name, because Task 9 shifts these lines.
- Modify `src/helpers/ui-weather/recent-snow-calculator.ts` (bundled), `src/helpers/ui-tiles/at-glance-recent-snow.ts` (38–108) and `src/helpers/ui-tiles/recent-snow-modal.ts` (around 222 and 279–283).
- Test: `tests/recent-snow-3h.test.ts`.

**Interfaces:**
- Produces:

```ts
// RecentSnowIntervals gains (optional: old caches and dev scenarios lack it):
last3h?: RecentSnowIntervalValue;
// recent-snow-calculator.ts
export function resolveShortWindowSnow(i: RecentSnowIntervals | null | undefined): { label: "3h" | "1h"; inches: number | null };
```

Rule:
- When `last3h` exists, use `last3h.inches` with label `3h`, even if the value is null. Otherwise use `last1h.inches` with label `1h`.
- In the modal, the card label is `3 Hour` or `1 Hour`.

Fixture used below: `makeIntervals({ last1h, last6h, last24h, last3h? })` returns a full `RecentSnowIntervals`:
- `centimeters = Math.round(inches * 2.54 * 10) / 10`.
- `station: { id: "TEST", provider: "SNOTEL" }`.
- `asOfIso` and `fetchedAtIso`: `"2026-12-09T20:00:00Z"`.
- `seriesHourly: []`, `isStaleFallback: false`, `source: "INTERVAL_TIMESERIES"`.

- [ ] **Step 1: Write the failing tests.**

```ts
// SNOTEL: CSV with hourly depth rising 0.5 in per hour for the last 4 hours (mock fetch)
assert.deepEqual([snotel!.last1h.inches, snotel!.last3h!.inches], [0.5, 1.5]);
// WRH: one parsed row with snowInterval3hInches 1.2 (mock HTML with that row)
assert.equal(wrh!.last3h!.inches, 1.2);
assert.deepEqual(resolveShortWindowSnow(makeIntervals({ last1h: 0.5, last6h: 2, last24h: 4, last3h: 1.5 })), { label: "3h", inches: 1.5 });
assert.deepEqual(resolveShortWindowSnow(makeIntervals({ last1h: 0.4, last6h: 1, last24h: 2.5 })), { label: "1h", inches: 0.4 }); // negative
assert.deepEqual(resolveShortWindowSnow(null), { label: "1h", inches: null });                                                   // edge
const tile1h = renderAtGlanceRecentSnowTile(makeIntervals({ last1h: 0.4, last6h: 1, last24h: 2.5 }), "imperial");
assert.ok(tile1h.includes("1h:") && !tile1h.includes("3h:"));
assert.ok(renderAtGlanceRecentSnowTile(makeIntervals({ last1h: 0.5, last6h: 2, last24h: 4, last3h: 1.5 }), "metric").includes("3h:"));
const modal1h = renderRecentSnowModal(makeIntervals({ last1h: 0.4, last6h: 1, last24h: 2.5 }), "imperial");
assert.ok(modal1h.includes("1 Hour") && !modal1h.includes("3 Hour"));
assert.ok(renderRecentSnowModal(makeIntervals({ last1h: 0.5, last6h: 2, last24h: 4, last3h: 1.5 }), "imperial").includes("3 Hour"));
```

- [ ] **Step 2: Register the test** by appending `"tests/recent-snow-3h.test.ts"` to `testFiles`.
- [ ] **Step 3: Run it and check that it fails.**
- [ ] **Step 4: Implement.**
  - SNOTEL: `last3h: toIntervalValue(sumRecentHours(series, 3))`.
  - WRH: `last3h` from `asOfRow?.snowInterval3hInches`.
  - The tile and the modal use `resolveShortWindowSnow`.
  - `src/core/dev-scenarios.ts` stays unchanged; it exercises the `1h` fallback.
- [ ] **Step 5: Run the tests.** The file passes. `npm run build` passes, including `tests/fetchers/nws-wrh-timeseries.test.ts`, `tests/fetchers/recent-snowfall-router.test.ts` and `tests/no-data-states.test.ts`.
- [ ] **Step 6: Commit.** `fix(snow): 3h figure is a real 3-hour sum, else labelled 1h (C5)`.

---

### Task 5: Resort-reported 24h/48h next to station values (I2)

**Files:**
- Modify `src/helpers/ui-tiles/at-glance-recent-snow.ts` (38–108) and `src/helpers/ui-tiles/recent-snow-modal.ts` (the station branch, 119 onward).
- Modify `src/fetchers/snowfall/resort-snow-report-types.ts`: add an optional `recentSnowfallLabel`.
- Test: `tests/recent-snow-resort-report.test.ts`.

**Interfaces:**
- Consumes: `getReportedSnowfall` (existing, `at-glance-recent-snow.ts:16`); Task 4 `makeIntervals` pattern.
- Produces: `ResortSnowReport.recentSnowfallLabel?: string`. Task 7 sets it for Summit.
- Tile: when station intervals and a resort report both exist, add a row `.at-glance-recent-snow-row-resort` reading `Resort 24h:` and the value.
- Modal: add a section `.recent-snow-row-resort` headed `Resort report`.
  - The heading adds `· <reportDateTime>` and `· <recentSnowfallLabel>` when those are present.
  - The section holds a `24 Hour` card and a `48 Hour` card.
  - The station header keeps the station name.

Fixtures used below:
- `STATION = makeIntervals({ last1h: 0, last6h: 1, last24h: 2.5 })`.
- `ZERO = makeIntervals({ last1h: 0, last6h: 0, last24h: 0 })`.
- `STEVENS = { newSnowIn: 10, snow24hIn: 10, snow48hIn: 10 }`.
- `REPORT = { depths: {}, recentSnowfall: STEVENS, reportDateTime: "4:00 PM" }` cast to `ResortSnowReport`.
- `resortRow(html)` returns `html.match(/<div[^>]*at-glance-recent-snow-row-resort[\s\S]*?<\/div>/)?.[0] ?? ""`.

- [ ] **Step 1: Write the failing tests.**

```ts
const tile = renderAtGlanceRecentSnowTile(STATION, "imperial", false, 3.1, STEVENS);
assert.ok(resortRow(tile).includes("Resort 24h:") && resortRow(tile).includes("10 in"));
assert.ok(tile.includes("24h:"));                                                       // station row kept
assert.ok(!renderAtGlanceRecentSnowTile(ZERO, "imperial", false, 0, STEVENS).includes("No new snow")); // edge: station 0, resort 10
assert.equal(resortRow(renderAtGlanceRecentSnowTile(STATION, "imperial", false, 3.1, null)), "");      // negative
assert.ok(resortRow(renderAtGlanceRecentSnowTile(STATION, "imperial", false, 3.1, { newSnowIn: null, snow24hIn: 0, snow48hIn: null })).includes("0 in")); // zero shows
const modal = renderRecentSnowModal(STATION, "metric", null, REPORT);
assert.ok(modal.includes("Resort report") && modal.includes("4:00 PM") && modal.includes("25 cm"));
assert.ok(!renderRecentSnowModal(STATION, "metric", null, null).includes("Resort report"));
assert.ok(renderRecentSnowModal(STATION, "imperial", null, { ...REPORT, recentSnowfallLabel: "Alpental Mid" } as never).includes("Alpental Mid"));
```

- [ ] **Step 2: Register the test** by appending `"tests/recent-snow-resort-report.test.ts"` to `testFiles`.
- [ ] **Step 3: Run it and check that it fails.**
- [ ] **Step 4: Implement.** The sad face now also requires that no reported 24h value is above 0. The no-station branch stays byte-identical.
- [ ] **Step 5: Run the tests.** The file passes and `npm run build` passes.
- [ ] **Step 6: Commit.** `fix(snow): show resort-reported 24h/48h beside station values (I2)`.

---

### Task 6: Road report age and "Typical" commute fallback (I4, I3)

**Files:**
- Modify `src/fetchers/road/conditions/wsdot/wsdot.ts` (418–428; result at 486–496): set `reportUpdatedAt` from `DateUpdated`, independent of temperature.
- Modify `src/core/types.ts`: add `RoadStatus.reportUpdatedAt?: Date` and `SourceCheck.reportUpdatedAt?: Date | string`.
- Modify `src/core/resolver.ts`:
  - Pass `reportUpdatedAt` through (149–166).
  - `resolveStatus` ignores an Advisory when `isRoadReportStale` is true.
- Create `src/helpers/ui-road/road-report-age.ts` and register it in the bundle.
- Modify `src/services/road/service.ts` (21–83) and its `types.ts`; `src/advisor/AdvisorText.ts`; `src/advisor/RoadRiskEvaluator.ts`.
- Modify `src/helpers/ui-tiles/road-details.ts` (`renderRoadDetailsForModal` at 48):
  - Add the age line after the conditions (58–94).
  - The static branch (184–216) says `Typical`.
- Modify `src/helpers/ui-road/road-action-helpers.ts` (18–55).
- Change the config distances (`usualDistanceMiles`, both directions) to Google's measured values from the report. `usualTravelMinutes` stays unchanged.

  | Resort | File | Old | New |
  |---|---|---|---|
  | Stevens | `src/resorts/stevens/config/resort-config.ts:68` | 65 | 50 (80.6 km) |
  | Crystal | `src/resorts/crystal/config/resort-config.ts:66` | 33 | 40 (63.6 km) |
  | Summit | `src/resorts/summit-snoqualmie/config/resort-config.ts:68` | 37 | 38 (61.2 km) |
  | Mt Baker | `src/resorts/mt-baker/config/resort-config.ts:71` | 35 | 38 (60.4 km) |
  | White Pass | `src/resorts/white-pass/config/resort-config.ts:67` | 20 | Step 1 |

- Test: `tests/road-report-age.test.ts`.

**Interfaces:**
- Produces:

```ts
export const ROAD_REPORT_STALE_MS = 24 * 60 * 60 * 1000;
export function isRoadReportStale(updatedAt: Date | string | null | undefined, now: Date): boolean; // missing/invalid -> false
export function renderRoadReportAge(updatedAt: Date | string | null | undefined, now: Date, timezone?: string): string; // "" when missing
// NormalizedRoadStatus gains roadReportStale: boolean; roadReportUpdatedAt: Date | null.
// AdvisorContext gains optional roadReportStale?: boolean (read as `=== true`).
```

Stale rules:
- `chainsRequired`, `tractionAdvised`, `hasAdvisory` and `roadPartial` are set to false, and `roadNotes` to `""`.
- `roadClosed` is kept: a closure is never dropped for being old.
- The advisor adds the caution `ROAD_REPORT_OUTDATED`.
- The modal age line reads `Updated 2:53 PM`, with the date added when it is not today, or `Report from Nov 18` with class `is-stale` when stale.
- `getRoadActionState`: no warning class when stale, and the label `View road details (report out of date)`.

- [ ] **Step 1: Read the White Pass distance from cache only.**
  - Use the :3001 server that is already running; this step does not need the new build. Do not start a server for this step, and never call the refresh route.
  - Run `curl -s 'localhost:3001/api/v2/commute?resortKey=white-pass' | jq '.eastbound,.westbound|{provider,distanceMeters}'`. This is a cache read (`commuteRoute.ts:83`).
  - If a direction has `provider == "GOOGLE"` and a `distanceMeters` value, the new value is `Math.round(distanceMeters / 1609.344)`.
  - Otherwise (no server, a cold cache, or no Google value): BLOCKED. Keep 20 and record it in the task report.
- [ ] **Step 2: Write the failing tests.**

```ts
const now = new Date("2026-12-09T23:00:00Z");
assert.equal(isRoadReportStale(new Date("2026-11-18T21:21:00Z"), now), true);
assert.equal(isRoadReportStale(new Date("2026-12-09T13:10:00Z"), now), false);
assert.equal(isRoadReportStale(undefined, now), false);                                  // edge: missing is not stale
assert.equal(isRoadReportStale("not a date", now), false);
const crystal = normalizeRoadStatus({ isOpen: true, lastChecked: now, source: "wsdot", status: "Advisory", details: "Traction Tires Advised", reportUpdatedAt: new Date("2026-11-18T21:21:00Z") } as never, 3_600_000, now);
assert.deepEqual([crystal.tractionAdvised, crystal.hasAdvisory, crystal.roadReportStale], [false, false, true]);
const fresh = normalizeRoadStatus({ isOpen: true, lastChecked: now, source: "wsdot", status: "Advisory", details: "Traction Tires Advised", reportUpdatedAt: new Date("2026-12-09T22:00:00Z") } as never, 3_600_000, now);
assert.deepEqual([fresh.tractionAdvised, fresh.roadReportStale], [true, false]);         // negative
const closedStale = normalizeRoadStatus({ isOpen: false, lastChecked: now, source: "wsdot", status: "Closed", reportUpdatedAt: new Date("2026-11-18T21:21:00Z") } as never, 3_600_000, now);
assert.equal(closedStale.roadClosed, true);                                               // closure kept
assert.equal(resolveStatus({ isOpen: true, status: "Advisory", lastChecked: now, reportUpdatedAt: new Date("2026-11-18T21:21:00Z") } as never, { isOpen: true, lastChecked: now } as never), Status.OPEN);
assert.ok(renderRoadReportAge(new Date("2026-11-18T21:21:00Z"), now).includes("Report from Nov 18"));
assert.ok(renderRoadReportAge(new Date("2026-12-09T22:53:00Z"), now).includes("Updated 2:53 PM"));
assert.equal(renderRoadReportAge(null, now), "");
const html = renderRoadDetailsForModal(wsdotAdvisoryCheck, "imperial", { eastbound: { provider: "NONE" }, westbound: liveGoogle } as never);
assert.ok(html.includes("Typical"));
assert.equal(html.split("Google").length - 1, 1);                                         // only the live card says Google
assert.ok(html.includes("50 mi"));                                                        // Stevens static distance
assert.equal(getRoadActionState(staleCheck, now).label, "View road details (report out of date)");
```

`wsdotAdvisoryCheck` and `staleCheck` are Stevens `SourceCheck`s: `source: "wsdot"`, `status: "Advisory"`, with `reportUpdatedAt` set to `2026-12-09T22:00:00Z` and `2026-11-18T21:21:00Z` respectively. `liveGoogle` is `{ provider: "GOOGLE", durationMinutes: 95, distanceMeters: 80600 }`.

- [ ] **Step 3: Register the test** by appending `"tests/road-report-age.test.ts"` to `testFiles`.
- [ ] **Step 4: Run it and check that it fails.**
- [ ] **Step 5: Implement** the age plumbing, the stale handling, the age line, the action-state change, the `Typical` label and the config distances.
- [ ] **Step 6: Run the tests.** The file passes. `npm run build` passes, including `tests/services/road/service.test.ts`, `road-fetch-failure.test.ts`, `p0-road-weather-modals.test.ts` and `commute-duration-format.test.ts`. The P0 byte-identical WSDOT assertions only gain the age line; update them in this commit.
- [ ] **Step 7: Commit.** `fix(road): show report age, ignore stale advisories, label static commute Typical (I4, I3)`.

---

### Task 7: Summit depths, alpine-only trails and empty-state copy (I5, I10, M3)

**Files:**
- **Fixture.** `tests/fixtures/summit/reportpal-<date>.json`. Capture it once with `curl -s -A 'resortstatus/1.0 (+https://resortstatus.com)' 'https://www.summitatsnoqualmie.com/api/reportpal?resortName=ss&useReportPal=true'`. Record in a comment at the top of the test:
  - the `resortLocations.location[].name` values;
  - the area names that hold the Nordic trails and the uphill routes.
- Modify `src/resorts/summit-snoqualmie/snowfall/snow-report.ts`:
  - Replace `findLocation` with an exact match (108–119).
  - Fix the mapping (161–169).
  - Populate the existing `depthLabels`, plus `recentSnowfall` and `recentSnowfallLabel`.
  - Set the UA to `RESORTSTATUS_USER_AGENT` (line 135).
- Modify `src/resorts/summit-snoqualmie/providers/summit-reportpal-parser.ts` (78–147, 186–189), and the client UA at `summit-reportpal-client.ts:136`.
- Modify `src/core/types.ts`: add `ResortOperationsData.excludedTrailsNote?: string`.
- Modify `src/helpers/ui-tiles/recent-snow-modal.ts` `renderDepthCards` (65–118): the label becomes `resortSnowReport.depthLabels?.[key] ?? getElevationLabel(key)`.
- Modify `src/helpers/ui-tiles/operations.ts`: the empty states (621, 632) and the excluded-trails note near the summary (1064).
- Test: `tests/summit-reportpal-mapping.test.ts`.

**Interfaces:**
- Produces:

```ts
export function mapSummitDepths(locations: ReportpalLocation[]): Pick<ResortSnowReport, "depths" | "depthLabels" | "recentSnowfall" | "recentSnowfallLabel">;
const SUMMIT_DEPTH_LOCATIONS = { base: ["Summit Central", "Summit West"], mid: ["Alpental Mid"], peak: ["Alpental Top"] } as const; // case-insensitive equality, first name found wins
// recentSnowfall from the mid location: { newSnowIn: snowSince5am, snow24hIn: snow24Hours, snow48hIn: snow48Hours }; recentSnowfallLabel = mid location name
export const SUMMIT_EXCLUDED_AREA_NAMES: readonly string[]; // exact Nordic/uphill area names from the fixture
// parser: trails in SUMMIT_EXCLUDED_AREA_NAMES are dropped from operationsData.trails and every count;
// excludedTrailsNote = "Nordic and uphill routes are not included."; groomed = isOpen && trail.groomed === true;
// trailsTotal/trailsOpen/terrainPercent come from the alpine list
```

- **Empty state.** An empty trail list with no `operationsNotice` shows `Trail status is not published by the resort.` and no filters. When filters empty the list, the text stays `No trails match selected filters.`
- **BLOCKED path.** If the fixture has no area you can identify as Nordic or uphill, `SUMMIT_EXCLUDED_AREA_NAMES = []`, no note is shown, and the task report says BLOCKED.

Fixtures used below:
- `LOCS`: a `ReportpalLocation[]` with names and base inches `Alpental` 0, `Alpental Mid` 12 (`snow24Hours` 2, `snow48Hours` 3, `snowSince5am` 1), `Alpental Top` 24, `Summit West` 0.
- `PAYLOAD`: a reportpal payload with two areas.
  - `Summit West`: trails `{ open, groomed:true }` and `{ closed, groomed:true }`.
  - `SUMMIT_EXCLUDED_AREA_NAMES[0]`: one open trail.

- [ ] **Step 1: Capture the fixture** and record the names.
- [ ] **Step 2: Write the failing tests.**

```ts
const r = mapSummitDepths(LOCS);
assert.deepEqual([r.depths.base?.inches, r.depths.mid?.inches, r.depths.peak?.inches], [0, 12, 24]);
assert.deepEqual(r.depthLabels, { base: "Summit West", mid: "Alpental Mid", peak: "Alpental Top" });
assert.deepEqual([r.recentSnowfall?.snow24hIn, r.recentSnowfall?.snow48hIn, r.recentSnowfallLabel], [2, 3, "Alpental Mid"]);
assert.equal(mapSummitDepths([{ name: "Alpental", base: { inches: "0" } }] as never).depths.peak ?? null, null); // negative: no substring match
const ops = parseAreaLiftsAndTrails(PAYLOAD);
assert.deepEqual([ops.trailsTotal, ops.trailsOpen], [2, 1]);
assert.deepEqual(ops.operationsData.trails.map(t => t.groomed), [true, false]);                  // edge: closed and groomed gives false
assert.equal(ops.operationsData.excludedTrailsNote, "Nordic and uphill routes are not included.");
const fx = parseAreaLiftsAndTrails(fixture);
assert.equal(fx.trailsTotal, alpineTrailCount(fixture));                                         // alpine trails only
assert.ok(fx.operationsData.trails.every(t => !SUMMIT_EXCLUDED_AREA_NAMES.includes(t.area ?? "")));
const empty = renderResortOperationsModal([{ source: "summit-snoqualmie", operationsData: { lifts: [], trails: [] } } as never]);
assert.ok(empty.includes("Trail status is not published by the resort.") && !empty.includes("data-ops-filter"));
const recentSnow = renderRecentSnowModal(makeIntervals({ last1h: 0, last6h: 0, last24h: 0 }), "imperial", null, { ...r, depths: r.depths } as never);
assert.ok(recentSnow.includes("Alpental Top") && recentSnow.includes("Summit West"));            // depth cards use depthLabels
```

`alpineTrailCount(fixture)` sums the trail arrays of every area not in `SUMMIT_EXCLUDED_AREA_NAMES`. `parseAreaLiftsAndTrails` is the existing parser export; its result exposes the counts and `operationsData`. `data-ops-filter` is the filter-control attribute in `operations.ts`; use the actual attribute name found there.

- [ ] **Step 3: Register the test** by appending `"tests/summit-reportpal-mapping.test.ts"` to `testFiles`.
- [ ] **Step 4: Run it and check that it fails.**
- [ ] **Step 5: Implement.** Extract `mapSummitDepths` from `fetchSnowReport`.
- [ ] **Step 6: Run the tests.** The file passes. `npm run build` passes, including `tests/no-data-states.test.ts` and `p0-white-pass-grooming.test.ts`.
- [ ] **Step 7: Commit.** `fix(summit): exact depth locations, alpine-only trail counts, honest empty state (I5, I10, M3)`.

---

### Task 8: Crystal hold, lower-open and wind-closure semantics (I6)

**Files:**
- Modify `src/core/types.ts`: add `statusDetail?: string | null` to `ResortLiftDetails` (73) and `ResortTrailDetails` (84).
- Modify `src/resorts/crystal/providers/source-parser.ts`: `normalizeTrailIsOpen` (127–145) and `buildCrystalOperationsData` (223–286).
- Modify `src/resorts/crystal/providers/resort-status.ts`: export `computeTrailsOpenCount` (35–41). It feeds `trailsOpen` at 80.
- Modify `src/helpers/ui-operations/ui-operations-helper.ts` (trail view, 192–232) and the lifts modal row renderer in `src/helpers/ui-tiles/lifts.ts`.
- Test: `tests/crystal-status-semantics.test.ts`.

**Interfaces:**
- Produces:

```ts
export function describeCrystalStatus(raw: string | null): string | null; // "wind_closure"->"Wind closure", "lower_open"->"Lower open", "hold"->"On hold", else null
export function computeTrailsOpenCount(trails: ReturnType<typeof getCrystalMountainTrails>): number;
```

Rules:
- **Trails.** `normalizeTrailIsOpen` returns true for `open`, `lower_open` and `hold`. That makes `trailsOpen` and the normalized `status` (`"Open"` vs `"Closed"`) agree with the official "10/85" count of 2026-12-09. `statusDetail` comes from `describeCrystalStatus`.
- **Lifts.** The status stays the existing `normalizeLiftStatus` output (`Open | Scheduled | On-Hold | Closed`). `statusDetail` is `Wind closure` for `wind_closure`.
- **UI.** A row shows `statusDetail` instead of the generic label when it exists. Filters still use `statusKey`.

Fixture used below: `trail(s)` and `lift(s)` build a `CrystalMountainTrail`/`CrystalMountainLift` with `StatusEnglish: s` and a unique `Id`/`Name`. `REPORT(trails, lifts)` wraps them in the snow-report shape that `getCrystalMountainTrails`/`getCrystalMountainLifts` read.

- [ ] **Step 1: Record the raw statuses.** On the running :3001 server, run `curl -s 'localhost:3001/api/v2/status?resortKey=crystal-mountain' | jq '[.sourceChecks[]|(.operationsData?.lifts[]?.status, .operationsData?.trails[]?.status)]|unique'`. List any value that `describeCrystalStatus` does not map in the task report.
- [ ] **Step 2: Write the failing tests.**

```ts
assert.equal(describeCrystalStatus("wind_closure"), "Wind closure");
assert.equal(describeCrystalStatus("open"), null);                                    // negative
assert.equal(describeCrystalStatus(null), null);                                      // edge
assert.equal(computeTrailsOpenCount(["open", "lower_open", "hold", "closed", "wind_closure"].map(trail)), 3);
assert.equal(computeTrailsOpenCount([]), 0);
const ops = buildCrystalOperationsData(REPORT(["open", "open", "lower_open", "hold", "closed"].map(trail), ["open", "wind_closure"].map(lift)), "2026-12-09T20:00:00Z");
assert.deepEqual(ops.trails.map(t => [t.status, t.statusDetail ?? null]), [["Open", null], ["Open", null], ["Open", "Lower open"], ["Open", "On hold"], ["Closed", null]]);
assert.deepEqual(ops.lifts.map(l => [l.status, l.statusDetail ?? null]), [["Open", null], ["Closed", "Wind closure"]]);
const vm = buildOperationsViewModel([{ source: "crystal-mountain", operationsData: ops } as never]);
const holdRow = vm.trails.find(t => t.label === "On hold")!;
assert.equal(holdRow.statusKey, "open");
assert.ok(!vm.trails.some(t => t.label === "Unknown"));
assert.equal(applyLiftFeedTrustWindow({ isOpen: true, liftsOpen: 1, liftsScheduled: 0, lastChecked: new Date(), operationsData: ops } as never, new Date("2026-12-10T00:10:00Z"), TEST_CFG).operationsData!.lifts[0].status, "Scheduled"); // Task 2 still demotes
```

`buildOperationsViewModel` is the existing view-model export in `ui-operations-helper.ts`; use its real name. `TEST_CFG` is copied from Task 2.

- [ ] **Step 3: Register the test** by appending `"tests/crystal-status-semantics.test.ts"` to `testFiles`.
- [ ] **Step 4: Run it and check that it fails.**
- [ ] **Step 5: Implement.**
- [ ] **Step 6: Run the tests.** The file passes, along with `tests/crystal-operating-window.test.ts` and `npm run build`.
- [ ] **Step 7: Commit.** `fix(crystal): hold/lower-open counted like the resort; wind closure shown (I6)`.

---

### Task 9: Synoptic token from env

**Files:**
- Modify `src/core/config.ts`: add `get SYNOPTIC_API_TOKEN(): string` next to `GOOGLE_MAPS_API_KEY` (line 500).
- Modify `src/fetchers/snowfall/nws-wrh/nws-wrh-timeseries.ts`:
  - Delete `WRH_API_KEY_DEFAULT_URL` (13), `extractApiKeyScriptUrl` (458–465), `parseMesoTokenFromScript` (467–470) and `fetchMesoToken` (528–542).
  - Remove both from `_testUtils`: `parseMesoTokenFromScript` at 1106 and `extractApiKeyScriptUrl` at 1112.
  - `fetchSynopticTimeseries` (946–976): set the UA to `RESORTSTATUS_USER_AGENT` and drop `Referer`/`Origin`.
  - Main flow: 989–1075.
- Modify `.env.example:38–41`: say that the placeholder value counts as unset. Update `docs/setup/configuration.md` the same way.
- Test: `tests/fetchers/synoptic-token.test.ts`.

**Interfaces:**
- Produces:

```ts
export function normalizeSynopticToken(raw: string | undefined): string; // "" for empty, whitespace, "your_synoptic_public_token", or /^your_/i; else trimmed value
// config getter: get SYNOPTIC_API_TOKEN(): string { return normalizeSynopticToken(getStringEnv("SYNOPTIC_API_TOKEN", "")); }
const SYNOPTIC_AUTH_BACKOFF_MS = 60 * 60 * 1000;
export function _resetSynopticStateForTests(): void; // clears the log-once flag and the auth back-off
```

Behaviour:

| Case | What happens |
|---|---|
| Token is `""` after normalizing | Return null before any network call. Log once per process at info: `[snowfall:nws-wrh-timeseries] SYNOPTIC_API_TOKEN not set; skipping WRH source`. The router falls back to SNOTEL. |
| Token set | The existing HTML fetch, then Synoptic with `token` from config. |
| 401/403, or Synoptic `RESPONSE_CODE` 2 | A process-wide 60-minute auth back-off and one warn, with the token never in the text. No Synoptic request during the back-off; return the stale cache fallback or null. |
| 429/5xx | Per-station retry after `WRH_RETRY_SOONER_MS`. |

- [ ] **Step 1: Write the failing tests.** Mock `globalThis.fetch` to record URLs and headers, and set `process.env` before the import.

```ts
for (const v of ["", "   ", "your_synoptic_public_token", "your_token_here", "YOUR_KEY"]) assert.equal(normalizeSynopticToken(v), "");
assert.equal(normalizeSynopticToken(" abc123 "), "abc123");                                         // positive
assert.equal(normalizeSynopticToken(undefined), "");
process.env.SYNOPTIC_API_TOKEN = "your_synoptic_public_token"; _resetSynopticStateForTests();
assert.equal(await fetchNwsWrhTimeseriesRecentSnow(STATION_A), null);
assert.equal(calls.length, 0);                                                                     // placeholder: no request at all
await fetchNwsWrhTimeseriesRecentSnow(STATION_B);
assert.equal(infoLogs.filter(l => l.includes("SYNOPTIC_API_TOKEN not set")).length, 1);           // logged once
process.env.SYNOPTIC_API_TOKEN = "tok"; _resetSynopticStateForTests();
routes = { wrhHtml: EMPTY_TABLE_HTML, synoptic: { status: 200, body: SYNOPTIC_OK_JSON } };
const ok = await fetchNwsWrhTimeseriesRecentSnow(STATION_A);
const syn = calls.find(c => c.url.includes("api.synopticdata.com"))!;
assert.ok(syn.url.includes("token=tok"));
assert.equal(syn.headers["Referer"] ?? syn.headers["referer"], undefined);
assert.equal(syn.headers["Origin"] ?? syn.headers["origin"], undefined);
assert.equal(syn.headers["User-Agent"], "resortstatus/1.0 (+https://resortstatus.com)");
assert.equal(ok!.last24h.inches, SYNOPTIC_OK_24H_IN);
_resetSynopticStateForTests(); calls.length = 0;
routes = { wrhHtml: EMPTY_TABLE_HTML, synoptic: { status: 401, body: "{}" } };
assert.equal(await fetchNwsWrhTimeseriesRecentSnow(STATION_A), null);
await fetchNwsWrhTimeseriesRecentSnow(STATION_B);
assert.equal(calls.filter(c => c.url.includes("api.synopticdata.com")).length, 1);                 // no storm (Review Focus 4)
assert.equal(warnLogs.length, 1);
assert.ok(![...infoLogs, ...warnLogs].join(" ").includes("tok"));                                  // token never logged
assert.ok(!/apiKey\.js|mesoToken|extractApiKeyScriptUrl/.test(readFileSync("src/fetchers/snowfall/nws-wrh/nws-wrh-timeseries.ts", "utf8")));
```

`SYNOPTIC_OK_JSON` is a minimal Synoptic `timeseries` body with one station and a 24h total of `SYNOPTIC_OK_24H_IN = 2`. `EMPTY_TABLE_HTML` is a WRH page with no rows, so the code goes to Synoptic. `STATION_A`/`STATION_B` are two station configs taken from the Stevens and Mt Baker runtime configs.

- [ ] **Step 2: Register the test** by appending `"tests/fetchers/synoptic-token.test.ts"` to `testFiles`.
- [ ] **Step 3: Run it and check that it fails.**
- [ ] **Step 4: Implement.**
- [ ] **Step 5: Run the tests.** The file passes, along with `tests/fetchers/nws-wrh-timeseries.test.ts`, `tests/fetchers/recent-snowfall-router.test.ts`, `tests/log-redaction.test.ts` and `npm run build`.
- [ ] **Step 6: Commit.** `fix(synoptic): token from SYNOPTIC_API_TOKEN, placeholder is unset, remove scrape, back off on 401`.
- [ ] **Owner action (not the implementer):** set a real `SYNOPTIC_API_TOKEN` in the local `.env`, and in prod at deploy time.

---

### Task 10: Manual alert expiry, API message, allowlist warning and copy (C3, M6, M4, M13, allowlist addendum)

**Files:**
- Modify `src/core/config.ts` `getManualResortAlert` (332–339).
- Modify `src/core/resolver.ts`: the message (139–145) and the alert (201).
- Modify `src/core/resorts/context/resort-context-resolver.ts` `parseAllowedResortKeys` (59–73), and call the warning once from server startup next to the `[Resort] Scheduling config` log (`src/core/server.ts:124`).
- Modify `src/resorts/crystal/assets/config.ts:31`.
- Modify `src/advisor/AdvisorText.ts:40`:
  - Rename the key to `RAIN_OR_MIXED_LIKELY_ON_MOUNTAIN`.
  - Update `WeatherQualityEvaluator.ts:51,169`.
  - Add `"mixed precip"` to the emphasis keywords in `src/helpers/ui-formatting/formatting-helpers.ts:875`.
- Modify `.env.example`: document `RESORT_ALERT_<KEY>_EXPIRES`.
- Test: `tests/status-copy-and-alerts.test.ts`.

**Interfaces:**
- Produces:

```ts
getManualResortAlert(resortKey: string, now?: Date, timeZone?: string): string | undefined; // defaults new Date(), "America/Los_Angeles"; the resolver passes now and scheduling.timezone
export function findUnknownAllowedResortKeys(rawCsv: string): string[];             // trimmed, lowercased, deduped, in input order
export function warnUnknownAllowedResortKeysOnce(rawCsv: string, warn?: (msg: string) => void): void;
```

Rules:
- **Alert expiry.** `RESORT_ALERT_<KEY>_EXPIRES` holds a `YYYY-MM-DD` date.
  - The alert is hidden once today (resort timezone) is after that date. It still shows on the expiry day.
  - An invalid value logs one `console.warn` that names the env key, and the alert is shown.
- **M6.** `message = getStatusMessage(status)`, where `status` is the resolved status (Task 1's effective status), not the season status.
- **Allowlist warning.**
  - Message: `[Resort] Unknown ALLOWED_RESORT_KEYS entries ignored: <a>, <b>`, listing key names only, each cut to 40 characters.
  - When every entry is invalid, append ` (none valid; serving all launched resorts)`.
  - Nothing is logged when there are no unknown entries. The message is logged at most once per process.
- **M4.** The subtitle is `Next to Mount Rainier National Park`.
- **M13.** The caution text is `Rain or mixed precip likely on the mountain`.

Fixtures used below:
- Before any import: `RESORT_OVERRIDES = '{"whistler-blackcomb":{"status":"OPEN"},"mt-baker":{"status":"OPEN"}}'`.
- `OPEN_ROAD` and `RAW_OPEN` as in Task 1.
- `WB_AFTER_CLOSE`: a Whistler `ResortStatus` with `isOpen: false`, `liftsOpen: 0`, `liftsTotal: 20`, `liftsClosed: 20`, `lastChecked: 2026-12-10T02:55:00Z`.

- [ ] **Step 1: Write the failing tests.**

```ts
process.env.RESORT_ALERT_STEVENS_PASS = "Old spring notice";
process.env.RESORT_ALERT_STEVENS_PASS_EXPIRES = "2026-04-13";
assert.equal(config.getManualResortAlert("stevens-pass", new Date("2026-12-09T20:00:00Z")), undefined);
process.env.RESORT_ALERT_STEVENS_PASS_EXPIRES = "2026-12-09";
assert.equal(config.getManualResortAlert("stevens-pass", new Date("2026-12-10T07:30:00Z")), "Old spring notice"); // edge: 23:30 PT on the expiry day
process.env.RESORT_ALERT_STEVENS_PASS_EXPIRES = "soon";
assert.equal(config.getManualResortAlert("stevens-pass", new Date("2026-12-09T20:00:00Z")), "Old spring notice"); // negative: invalid -> shown
assert.equal(warnings.filter(w => w.includes("RESORT_ALERT_STEVENS_PASS_EXPIRES")).length, 1);
// M6
const open = buildStatusResponse(OPEN_ROAD, RAW_OPEN, new Date("2026-12-09T20:00:00Z"), stevensResortSchedulingConfig, "stevens-pass");
assert.equal(open.status, Status.OPEN); assert.ok(STATUS_MESSAGES[Status.OPEN].includes(open.message));
const baker = buildStatusResponse(OPEN_ROAD, { ...RAW_OPEN, source: "mt-baker", isOpen: false, liftsOpen: 0, operationsClosure: { kind: "CLOSED_TODAY", reopensOn: null, asOf: "2026-12-09", sourceText: null } }, new Date("2026-12-09T20:00:00Z"), mtBakerResortSchedulingConfig, "mt-baker");
assert.equal(baker.status, Status.OPEN_NO_SNOW);
assert.ok(STATUS_MESSAGES[Status.OPEN_NO_SNOW].includes(baker.message) && !STATUS_MESSAGES[Status.OPEN].includes(baker.message)); // override OPEN does not set the message
const wb = buildStatusResponse(null, WB_AFTER_CLOSE, new Date("2026-12-10T03:00:00Z"), whistlerBlackcombResortSchedulingConfig, "whistler-blackcomb"); // 19:00 PT, no road wired
assert.equal(wb.status, Status.UNKNOWN);
assert.ok(STATUS_MESSAGES[Status.UNKNOWN].includes(wb.message));
assert.notEqual(wb.message, "🔵 Yes, open.");
// allowlist
assert.deepEqual(findUnknownAllowedResortKeys("stevens-pass,crystal-mountain"), []);
assert.deepEqual(findUnknownAllowedResortKeys("stevens-pass, Crytsal-Mountain"), ["crytsal-mountain"]);
assert.deepEqual(findUnknownAllowedResortKeys("foo,bar,foo"), ["foo", "bar"]);
assert.deepEqual(findUnknownAllowedResortKeys(""), []);
const seen: string[] = [];
warnUnknownAllowedResortKeysOnce("stevens-pass,crytsal-mountain", m => seen.push(m));
warnUnknownAllowedResortKeysOnce("stevens-pass,crytsal-mountain", m => seen.push(m));
assert.deepEqual(seen, ["[Resort] Unknown ALLOWED_RESORT_KEYS entries ignored: crytsal-mountain"]);   // once
// all-invalid and valid-only cases run in child processes so the once-flag is fresh:
assert.equal(runWarnInChild("foo,bar"), "[Resort] Unknown ALLOWED_RESORT_KEYS entries ignored: foo, bar (none valid; serving all launched resorts)");
assert.equal(runWarnInChild("stevens-pass"), "");                                                      // valid: no warning
assert.equal(runWarnInChild("x".repeat(100)), `[Resort] Unknown ALLOWED_RESORT_KEYS entries ignored: ${"x".repeat(40)} (none valid; serving all launched resorts)`); // edge: truncated
// M4, M13
assert.equal(getResortConfig("crystal-mountain").ui.header.subtitle, "Next to Mount Rainier National Park");
const rainy = evaluateAdvisor("today", makeContext({ rainLikely: true }));
assert.ok(rainy.cautions.includes("Rain or mixed precip likely on the mountain"));
assert.ok(!rainy.cautions.some(c => c.includes("pass elevation")));
```

- `runWarnInChild(csv)` uses `spawnSync` to run `npx ts-node -e` with `warnUnknownAllowedResortKeysOnce(csv, m => process.stdout.write(m))`, and returns stdout.
- `rainLikely: true` stands for the rain fields that `WeatherQualityEvaluator.ts:51` reads; set them to the values that make it fire.
- `getResortConfig(...).ui.header.subtitle` is the path where `assets/config.ts:31` lands; use the real path.

- [ ] **Step 2: Register the test** by appending `"tests/status-copy-and-alerts.test.ts"` to `testFiles`.
- [ ] **Step 3: Run it and check that it fails.**
- [ ] **Step 4: Implement.** Update every test that asserts the old caution string (`grep -rn "pass elevation" tests src`). Leave the AI prompt example at `ai-summary-prompt.ts:48` alone.
- [ ] **Step 5: Run the tests.** The file passes and `npm run build` passes.
- [ ] **Step 6: Commit.** `fix(status): alert expiry, message from real status, allowlist warning, Crystal subtitle, rain copy (C3, M6, M4, M13)`.
- [ ] **Owner action (C3):** clear `RESORT_ALERT_STEVENS_PASS` or set `RESORT_ALERT_STEVENS_PASS_EXPIRES`, both locally and in prod.

---

### Task 11: Keyboard, focus, labels and touch fixes (I8, Settings `aria-expanded`, M1, M2 lift chips, tile label addendum)

The I9 picker rebuild, M2's "More resorts" 44px target and M5's picker URL ship in Plan D (`2026-12-10-country-resort-menu.md`): Task 6 covers the picker and Settings `aria-expanded`, Task 7 the 44px target. Per the rulings, this task adds only Settings `aria-expanded`, plus the tile-label edge case.

**Files:**
- Modify `src/helpers/ui-tiles/alerts.ts` (`renderWeatherAlertsTile` 229, markup 288–304), and the `public/app.js` alert toggle (368–376) and expanded-state restore (432–440).
- Modify `public/header-actions.js`: the Settings button (306–308), `openSettingsPopover` (144–152) and `closeAllPopovers`.
- Modify `src/helpers/ui-tiles/elevation-forecast.ts` (new pure helper) and `public/app.js` `renderGrid` (908–962).
- Modify `src/helpers/ui-tiles/at-glance-weather.ts:90`: the no-current-reading branch opens the `elevation` modal, so its label becomes `View elevation weather`.
- Modify the lift chip styles: `.lift-status-item` gets `min-height: 24px`.
- Test: `tests/wa-a11y-interactions.test.ts`.

**Interfaces:**
- Produces:

```ts
// alerts.ts (bundled)
export function setDisclosureExpanded(header: { setAttribute(n: string, v: string): void; parentElement: { classList: { toggle(c: string, on?: boolean): boolean } } | null },
                                      content: { setAttribute(n: string, v: string): void; removeAttribute(n: string): void } | null,
                                      expanded: boolean): void;
// elevation-forecast.ts (bundled)
export function computeExpandedDayScrollLeft(p: { columnOffsetLeft: number; stickyWidth: number; maxScrollLeft: number }): number; // clamp(columnOffsetLeft - stickyWidth, 0, maxScrollLeft)
```

Markup and behaviour:
- **Alerts header:** `<div class="details-header" data-weather-alerts-toggle role="button" tabindex="0" aria-expanded="false" aria-controls="weather-alerts-content">`. The content gets `id="weather-alerts-content"`, `aria-hidden="true"` and `inert` while collapsed.
- **`app.js`:** click, Enter and Space (with `preventDefault`) toggle through `setDisclosureExpanded`; the restore path calls it with `true`.
- **Settings:** `aria-expanded="false"`, `"true"` on open, `"false"` in `closeAllPopovers`.
- **M1:** after a day expands, set `scroller.scrollLeft = computeExpandedDayScrollLeft(...)`.

Fixtures used below:
- `WSW`: one Winter Storm Warning alert in a `WeatherAlertsResult`.
- `h` and `c`: stub elements with an `attrs` map, `setAttribute`, `removeAttribute`, and (for `h`) `parentElement.classList` backed by a `Set`.
- `loadInVm(file, dom)` runs `public/app.js` or `public/header-actions.js` in `vm` against a stub document, the same way the P0 B2 test in `tests/p0-road-weather-modals.test.ts` does.
- `NOAA_NOW`: a `WeatherStationData` with a temperature of 28°F.

- [ ] **Step 1: Write the failing tests.**

```ts
const html = renderWeatherAlertsTile(WSW, true);
assert.match(html, /data-weather-alerts-toggle[^>]*role="button"[^>]*tabindex="0"[^>]*aria-expanded="false"[^>]*aria-controls="weather-alerts-content"/);
assert.match(html, /id="weather-alerts-content"[^>]*aria-hidden="true"[^>]*inert/);
setDisclosureExpanded(h, c, true);
assert.deepEqual([h.attrs["aria-expanded"], "inert" in c.attrs, c.attrs["aria-hidden"]], ["true", false, undefined]);
assert.ok(h.parentElement!.classList.has("expanded"));
setDisclosureExpanded(h, c, false);
assert.deepEqual([h.attrs["aria-expanded"], c.attrs["aria-hidden"], "inert" in c.attrs], ["false", "true", true]); // collapse re-hides
assert.doesNotThrow(() => setDisclosureExpanded(h, null, true));                                    // edge
assert.equal(computeExpandedDayScrollLeft({ columnOffsetLeft: 453, stickyWidth: 72, maxScrollLeft: 900 }), 381);
assert.equal(computeExpandedDayScrollLeft({ columnOffsetLeft: 40, stickyWidth: 72, maxScrollLeft: 900 }), 0);
assert.equal(computeExpandedDayScrollLeft({ columnOffsetLeft: 2000, stickyWidth: 72, maxScrollLeft: 900 }), 900);
// app.js in vm
const app = loadInVm("public/app.js", domWith(html));
app.keydown("[data-weather-alerts-toggle]", "Enter");
assert.equal(app.attr("[data-weather-alerts-toggle]", "aria-expanded"), "true");
app.keydown("[data-weather-alerts-toggle]", " ");
assert.equal(app.attr("[data-weather-alerts-toggle]", "aria-expanded"), "false");
app.keydown("[data-weather-alerts-toggle]", "a");
assert.equal(app.attr("[data-weather-alerts-toggle]", "aria-expanded"), "false");                // other keys do nothing
// header-actions.js in vm
const hdr = loadInVm("public/header-actions.js", domWithHeader());
assert.equal(hdr.attr("#btn-settings", "aria-expanded"), "false");
hdr.click("#btn-settings");  assert.equal(hdr.attr("#btn-settings", "aria-expanded"), "true");
hdr.keydown("document", "Escape"); assert.equal(hdr.attr("#btn-settings", "aria-expanded"), "false");
// tile label must match the modal it opens (addendum)
const noCurrent = renderAtGlanceWeatherTile(null, null, "imperial");                                // forecast-only and no-data both take this branch
assert.match(noCurrent, /data-modal-trigger="elevation" aria-label="View elevation weather"/);
assert.ok(!noCurrent.includes("View current weather"));
assert.match(renderAtGlanceWeatherTile(null, NOAA_NOW, "imperial"), /data-modal-trigger="elevation" aria-label="View elevation weather"/); // unchanged branch
// CSS
assert.match(readFileSync("public/styles.css", "utf8"), /\.lift-status-item\{[^}]*min-height:24px/);
```

The CSS path and minified form follow what `build:css` writes; use the real output file.

- [ ] **Step 2: Register the test** by appending `"tests/wa-a11y-interactions.test.ts"` to `testFiles`.
- [ ] **Step 3: Run it and check that it fails.**
- [ ] **Step 4: Implement.**
- [ ] **Step 5: Run the tests.** The file passes and `npm run build` passes, including `ui-bundle-integrity` and `p0-road-weather-modals`.
- [ ] **Step 6: Commit.** `fix(a11y): keyboard alert disclosure, settings aria-expanded, forecast scroll, chip target, weather tile label (I8, I9 part, M1, M2 part)`.

---

### Task 12: Presentation minors (M7, M8, M9, M10, M11, M12, M14)

**Files:**
- **M7:**
  - Create `src/advisor/precip-intensity-thresholds.ts` (bundled). It holds the rain values 10/18/25 mm per 3h that the `AdvisorRulesConfig` getters (112–138) now read.
  - `src/helpers/ui-tiles/elevation-forecast.ts` calls `reconcileConditionIntensity` around line 388.
- **M8:** `recent-snow-modal.ts` `formatDepthEntries` (48–58) and `renderDepthCards` use the report's centimeters when present. Task 7 already changed the label expression in `renderDepthCards`; keep it.
- **M9:** `src/helpers/unit-converter.ts` `formatSpeed` (504–520): `kph` becomes `km/h`. Add `km\/h` to `src/services/ai-summary/sanitizer/rules/numeric-scrub.ts:11`.
- **M10:** `src/helpers/ui-tiles/cameras.ts`:
  - `renderMountainCameraTiles` (56) gets a YouTube click-to-play facade in the YouTube branch (98–128).
  - `bindMountainCameraPlayers` (130) swaps in the iframe on click. It is already called at `public/app.js:1058`.
- **M11:** `src/helpers/ui-summaries/summary-helpers.ts` `formatAlertValidityWindow` (350–365).
- **M12:** `src/resorts/crystal/coordinates/coordinates.ts` and `src/resorts/crystal/providers/index.ts`. Add a preferred station following the White Pass pattern (`src/resorts/white-pass/coordinates/coordinates.ts:41–51`, `providers/index.ts:19–28`, `createNoaaFetcher(lat, lon, key, PREFERRED_STATION_ID, PREFERRED_STATION_META)`).
- **M14:**
  - Create `src/core/strip-analytics.ts`.
  - In `public/index.html` (4–17), wrap the gtag block in `<!-- analytics:start -->` / `<!-- analytics:end -->`.
  - The `src/core/server.ts` root route (from 519) calls `stripAnalyticsForHost`.
- Test: `tests/wa-minor-presentation.test.ts`.

**Interfaces:**
- Produces:

```ts
// src/advisor/precip-intensity-thresholds.ts
export const RAIN_LIGHT_MAX_MM_3H = 10, RAIN_MODERATE_MAX_MM_3H = 18, RAIN_HEAVY_MAX_MM_3H = 25;
export const SNOW_LABEL_HEAVY_MIN_IN_3H = 0.5;  // "Heavy"/"Moderate" snow dropped below this (presentation; owner may tune)
export const SNOW_LABEL_LIGHT_MAX_IN_3H = 2.0;  // "Light" snow dropped at or above this
export function reconcileConditionIntensity(label: string, slice: { snowIn: number | null; liquidMm: number | null }): string;
// src/core/strip-analytics.ts
export function stripAnalyticsForHost(html: string, opts: { isProduction: boolean; hostname: string }): string; // strips between markers unless production and host not localhost/127.0.0.1/::1
```

- **M10 facade.** A `<button class="mountain-camera-play" data-youtube-id="<id>" aria-label="Play <label> live">` wrapped around `<img src="https://i.ytimg.com/vi/<id>/hqdefault.jpg" loading="lazy" alt="<label>">`. CSP `imgSrc` already allows `https:`. On click, the button is replaced with the existing iframe markup.
- **M11.** When `ends` exists, leave out `Expires`. Without `ends`, `Expires` becomes `Until`.
- **M12 fact.** One request: `curl -s -A '<NWS_USER_AGENT from noaa.ts>' https://api.weather.gov/gridpoints/SEW/146,32/stations`.
  - Take the nearest station that reports temperature and is closer than TWHIT (about 40 mi).
  - Set `CRYSTAL_PREFERRED_STATION_ID`/`_META` from that response, with a comment citing the URL and date.
  - If no station is closer: M12 is BLOCKED. Report the candidate list and change nothing.

Fixtures used below:
- `indexHtml = readFileSync("public/index.html", "utf8")`.
- `YT = { id: "abc123XYZ", label: "Summit Central", provider: <value that takes the YouTube branch> }`.
- `BR = { id: "base", label: "Base", provider: <brownrice value> }`.
- `BR_BEFORE` is `renderMountainCameraTiles([BR])` captured at HEAD and pasted into the test as a string.

- [ ] **Step 1: Do the M12 station lookup** (one request), then write the failing tests.

```ts
assert.equal(reconcileConditionIntensity("Heavy Snow", { snowIn: 0.2, liquidMm: 2 }), "Snow");
assert.equal(reconcileConditionIntensity("Light Snow", { snowIn: 2.5, liquidMm: 20 }), "Snow");
assert.equal(reconcileConditionIntensity("Heavy Rain", { snowIn: 0, liquidMm: 4 }), "Rain");
assert.equal(reconcileConditionIntensity("Heavy Snow", { snowIn: 1.2, liquidMm: 8 }), "Heavy Snow");     // negative: consistent label kept
assert.equal(reconcileConditionIntensity("Light Snow", { snowIn: null, liquidMm: null }), "Light Snow"); // edge: no amounts
assert.equal(reconcileConditionIntensity("Wintry Mix", { snowIn: 0.1, liquidMm: 1 }), "Wintry Mix");
assert.deepEqual([AdvisorRulesConfig.rainLightMaxMm, AdvisorRulesConfig.rainModerateMaxMm, AdvisorRulesConfig.rainHeavyMaxMm], [10, 18, 25]); // the real getter names
// M8
assert.ok(renderRecentSnowModal(makeIntervals({ last1h: 0, last6h: 0, last24h: 0 }), "metric", null, { depths: { base: { inches: 25, centimeters: 63 } } } as never).includes("63 cm"));
assert.ok(renderRecentSnowModal(makeIntervals({ last1h: 0, last6h: 0, last24h: 0 }), "metric", null, { depths: { base: { inches: 25, centimeters: null } } } as never).includes("64 cm")); // edge: converted
// M9
assert.equal(UnitConverter.formatSpeed(15, "metric"), "24 km/h");
assert.equal(UnitConverter.formatSpeed(15, "imperial"), "15 mph");
assert.equal(UnitConverter.formatSpeed(null, "metric"), "Unknown");
// M10
const yt = renderMountainCameraTiles([YT]);
assert.ok(yt.includes('data-youtube-id="abc123XYZ"') && yt.includes("https://i.ytimg.com/vi/abc123XYZ/hqdefault.jpg") && !yt.includes("<iframe"));
assert.equal(renderMountainCameraTiles([BR]), BR_BEFORE);                                             // negative: other providers unchanged
const btn = stubButton({ "data-youtube-id": "abc123XYZ" });
bindMountainCameraPlayers(stubContainer([btn])); btn.click();
assert.match(btn.replacedWith!.outerHTML, /<iframe[^>]+youtube\.com\/embed\/abc123XYZ[^>]+autoplay=1/);
assert.doesNotThrow(() => bindMountainCameraPlayers(stubContainer([])));                              // edge
// M11
const w = { effective: "2026-12-09T10:00:00-08:00", onset: "2026-12-09T16:00:00-08:00", expires: "2026-12-09T14:00:00-08:00", ends: "2026-12-10T10:00:00-08:00" };
assert.ok(formatAlertValidityWindow(w as never).includes("Ends:") && !formatAlertValidityWindow(w as never).includes("Expires"));
assert.ok(formatAlertValidityWindow({ ...w, ends: undefined } as never).includes("Until:"));
assert.equal(formatAlertValidityWindow({} as never), "");
// M12 (skip only when BLOCKED)
assert.equal(CRYSTAL_PREFERRED_STATION_ID, "<id recorded in Step 1>");
assert.equal(WHITE_PASS_PREFERRED_STATION_ID, WHITE_PASS_ID_AT_HEAD);                                  // negative: White Pass untouched
// M14
assert.ok(!stripAnalyticsForHost(indexHtml, { isProduction: true, hostname: "localhost" }).includes("googletagmanager"));
assert.ok(stripAnalyticsForHost(indexHtml, { isProduction: true, hostname: "resortstatus.com" }).includes("googletagmanager")); // negative
assert.ok(!stripAnalyticsForHost(indexHtml, { isProduction: false, hostname: "resortstatus.com" }).includes("gtag("));            // edge: dev
assert.equal(stripAnalyticsForHost("<p>x</p>", { isProduction: false, hostname: "localhost" }), "<p>x</p>");                      // no markers
```

- [ ] **Step 2: Register the test** by appending `"tests/wa-minor-presentation.test.ts"` to `testFiles`.
- [ ] **Step 3: Run it and check that it fails.**
- [ ] **Step 4: Implement** each item. List the M7 snow constants in the task report for the owner.
- [ ] **Step 5: Run the tests.** The file passes. `npm run build` passes, including `root-html-injection.test.ts`, `security-endpoints.test.ts`, `tests/advisor/rain-signal.test.ts`, `unit-converter.test.ts` and the ai-summary sanitizer tests.
- [ ] **Step 6: Commit.** `fix(ui): forecast intensity labels, cm depth, km/h, click-to-play cams, alert times, Crystal station, no GA on localhost (M7–M12, M14)`.

---

### Task 13: Localhost Gate

**Files:**
- Evidence only, under `/Users/matheusgoncalves/CODE/GIT/is-stevens-open/.superpowers/sdd/2026-12-10-localhost-flawless/`: screenshots `planA-<resort>-<view>.png` and `planA-gate.md`.
- No code changes unless a defect is found. A defect gets a fix plus a regression test in the owning task's test file.

**Interfaces:**
- Consumes: everything above.
- Official sources: at most 3 manual requests per site, with the honest UA; Crystal is browser-only. No billed calls (Global Constraints).

- [ ] **Step 1: Build and start.**
  - `npm run build` passes. Stop any old :3001 server.
  - Start the server with the launch command documented in `p2-tz-report.md`, with `ALLOWED_RESORT_KEYS=stevens-pass,crystal-mountain,summit-snoqualmie,white-pass,mt-baker AI_SUMMARY_ENABLED=false PORT=3001` set at launch. Log to `<scratchpad>/server-3001-planA.log`.
  - If that report is missing, the gate is BLOCKED until P2 lands.
  - Restart after every rebuild.
  - Set `S='localhost:3001/api/v2/status?resortKey='` and `A='localhost:3001/api/v2/advice?resortKey='`.
- [ ] **Step 2: Curl checks, every resort.**
  - `/api/v2/{status,advice?day=today,advice?day=tomorrow,road-cameras,resorts}` return 200.
  - `GET /api/v2/commute` is cache-only. A direction with no cached value is recorded as BLOCKED, not refreshed. Never call the refresh route.
  - `curl -s 'localhost:3001/?resortKey=stevens-pass' | grep -c googletagmanager` prints `0` (M14).
  - The log has no `mesoToken`/`apiKey.js` request and no Synoptic 401 storm. With the token unset or a placeholder: exactly one "SYNOPTIC_API_TOKEN not set" line. With a real token: a WRH success, or one auth warn.
  - The log has no "Unknown ALLOWED_RESORT_KEYS" line for this five-key launch.
  - `jq '.recentSnowIntervals.last3h'` is present wherever `.recentSnowIntervals.station.provider` is SNOTEL or WRH (C5).
- [ ] **Step 3: Stevens.**
  - Compare `https://www.stevenspass.com/the-mountain/mountain-conditions/terrain-and-lift-status.aspx` with `curl -s "$S"stevens-pass | jq '.status, .message, .resortOperatingStatusReason, (.sourceChecks[]|select(.source=="stevens-pass")|.operationsClosure)'`.
    - Lifts 0/0 in December: `PRE_SEASON`, tomorrow `decision == "STAY"`, body `status-CLOSED`, and `.message` not from the OPEN set.
    - Lifts listed: no closure, and the counts match the page.
  - Repeat once with `RESORT_OVERRIDES='{"stevens-pass":{"status":"OPEN"}}'` set at launch. A live PRE_SEASON still shows "Not open yet" and `status-CLOSED` (C4 precedence). Restart without it afterwards.
  - `.manualResortAlert` is absent if the owner cleared it or it has expired; otherwise record the value for the owner (C3).
  - Recent Snow: the tile shows `Resort 24h:`, and the modal's "Resort report" 24h/48h equal `https://www.stevenspass.com/the-mountain/mountain-conditions/snow-and-weather-report.aspx`.
  - Road modal: `Updated <time>` matches WSDOT US 2 (`https://wsdot.com/travel/real-time/mountainpasses/stevens`). The static card shows `Typical`, `50 mi`, and the "Xh Ym" duration from `2884dc6`.
  - The Settings gear toggles `aria-expanded`. The Winter Storm Warning tile works with Tab and Enter only.
- [ ] **Step 4: Crystal.**
  - Check at the current time, then with `&devTime=12:00`.
    - Inside the hours, the counts match the feed.
    - If Task 2 Step 1 was VERIFIED: also check with `&devTime=` set to 10 minutes after a verified close. Expect `liftsOpen == 0` and no "Open" pill.
    - If it was BLOCKED: skip that check and record "hours BLOCKED".
  - If the banner on `https://www.crystalmountainresort.com/` (Chrome, within the 3-visit budget) says the resort is closed today or resumes later:
    - `operationsClosure.kind == "CLOSED_TODAY"` with the right `reopensOn`;
    - `.status != "OPEN"` and `.message` not from the OPEN set;
    - the tile reads "Closed today" with "Reopens …";
    - tomorrow is not capped when the reopening is tomorrow.
  - Trails: the open count equals the official N/85. Hold trails show "On hold" and wind-closed lifts show "Wind closure" (I6).
  - Road: an SR 410 report over 24h old shows `Report from <date>`, with no "Traction" chip and no traction reason in `/advice`.
  - Subtitle reads "Next to Mount Rainier National Park". The static commute reads `Typical`, 40 mi.
- [ ] **Step 5: Summit.**
  - Depth cards Summit West / Alpental Mid / Alpental Top equal reportpal (I5).
  - The trails summary equals the alpine total, with "Nordic and uphill routes are not included." unless that item is BLOCKED. No closed trail shows "Groomed" (I10).
  - Resort 24h equals Alpental Mid.
  - Mountain cams: no iframe until a play button is clicked, then one stream plays (M10).
- [ ] **Step 6: White Pass.** Fetch the snow-report fragment once.
  - Notes still say opening day or awaiting snow: "Not open yet", 0 lifts open, tomorrow STAY, and the bell notice shows the conditions notes (no merch).
  - Notes say open: lift counts equal the table.
  - Resort 24h equals the fragment's "New Snow 24 Hours".
- [ ] **Step 7: Mt Baker.** Compare `https://www.mtbaker.us/snow-report/` (slope conditions).
  - CLOSED: "Closed today" tile, `status-CLOSED`, today STAY, tomorrow at most PROBABLY_NOT, and `.message` not from the OPEN set (M6).
  - Open: none of those.
  - Resort 24h/48h appear beside the station values. The road modal has an age line.
- [ ] **Step 8: Every resort, both units, desktop 1280px and 390px mobile.**
  - Every tile and modal opens and closes by button, Esc and backdrop, and focus returns to the trigger.
  - The weather tile's label matches the modal it opens.
  - Units: °F/°C, in/cm, mph/`km/h`, and depth cm equals the resort's cm.
  - Expanding a forecast day on mobile scrolls its columns into view. No "Heavy" label with under 0.5".
  - Alert times show no "Expires" before "Onset". Lift chips are at least 24px tall.
  - Crystal's weather station is not TWHIT, unless M12 is BLOCKED.
  - The console is clean, with no 4xx/5xx from localhost and no CSP violations.
- [ ] **Step 9: Record** every check as pass, fail or BLOCKED, with evidence, and every defect with its owning task. Do not deploy.

---

## Self-Review

**1. Spec coverage**

| Finding, ruling or addendum | Task |
|---|---|
| C1 | 2 |
| C2 | 3 |
| C3 code (expiry) | 10 |
| C3 owner action | listed in Task 10 |
| C4 | 1 |
| C4 precedence addendum | 1, with the gate check in Task 13 Step 3 |
| C5/I1 | 4 |
| I2 | 5, with data from Tasks 3 and 7 |
| I3, I4 | 6 |
| I5, I10 | 7 |
| I6 | 8 |
| I7 | 3 |
| I8 and Settings `aria-expanded` | 11 |
| I9 picker | Plan D Task 6 |
| M1 and M2 lift chips | 11 |
| M2 "More resorts" | Plan D Task 7 |
| M3 | 7 (Summit), with P0 covering White Pass |
| M4, M6 (WB case included), M13 | 10 |
| M5 | Plan D Task 6 |
| M7–M12, M14 | 12 |
| Synoptic (set / unset / placeholder / invalid) | 9 |
| ALLOWED_RESORT_KEYS warning | 10 |
| Tile `aria-label` addendum | 11 |
| Commute "Xh Ym" addendum | already done at `2884dc6`; checked in Task 13 Step 3 |
| Active closure reaches `status`/`message` | Task 1 helper, tested in Task 2 (Crystal) and Task 10 (Baker) |
| Global (UA, tests, bundle, copy, no billed calls, P2 launch) | Global Constraints, Task 13 |

**2. Step scan**
- Each implement step names its files, functions and exact rules or values.
- Facts the plan cannot know are verification steps with a URL and a BLOCKED path whose assertions are stated:
  - Crystal hours: Task 2 Step 1, with Task 13 Step 4.
  - White Pass distance: Task 6 Step 1, cache-only.
  - Summit areas: Task 7 Step 1.
  - Crystal raw statuses: Task 8 Step 1.
  - Crystal station: Task 12 Step 1.
- Every test block has concrete inputs and expected values. Where a name must match existing code (a view-model export, a CSS output path, a config path), the test says to use the real name.

**3. Type consistency**
- `ResortOperationsClosure {kind, reopensOn, asOf, sourceText}` is the same in Tasks 1, 2, 3 and 10.
- The AdvisorContext field is `resortOperationsClosure?`; the normalized and status field is `operationsClosure`.
- `resolveEffectiveResortStatus` is defined in Task 1 and extended in Task 2. It is the single entry used by `buildStatusResponse` and `normalizeResortOperations`.
- `parseAnnouncedDate(text, referenceIso)` is used in Tasks 1, 2 and 3. `formatIsoDateShort` is defined in Task 1 and used by the Lifts tile and the advisor.
- `resolveDayScheduling(schedule, at)` is used in Task 2, by the server consumers and by `getAdvisorDisplayPhase`.
- `resolveShortWindowSnow` and `makeIntervals` are used in Tasks 4, 5, 7 and 12.
- `statusDetail` is added in Task 8. Task 2's demotion is case-insensitive, so it works before and after Task 8; Task 8 tests this.
- `UnitConverter.formatSpeed` is the real method (`unit-converter.ts:504`).
- `_testUtils` loses both scrape helpers.

**4. Review Focus.** Each of the 5 lines has a test in its owning task: timezone (Tasks 1, 2, 10), response-time window (Task 2), year rollover and weekday mismatch (Task 1), source failure and back-off (Tasks 1, 3, 9), zero vs missing and placeholders (Tasks 5, 6, 9).

**5. Proportion.** One task per area. Code blocks hold signatures and assertions, not bodies. Task 13 is the longest because it runs per resort.
