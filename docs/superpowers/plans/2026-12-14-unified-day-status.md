# Unified rules DayStatus (P13) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One pure rules function answers the nine day-status questions per resort (road now, later today, tomorrow morning, earlier today; resort open now, will open today, was open today, tomorrow, night). The headline, page colour, Travel tile, advisor gates and AI-summary gate all read that one answer, so they can no longer contradict each other.

**Architecture:** A new module `src/services/day-status/` holds the types, a pure `computeDayStatus(inputs)`, one input builder used by both the status service and the advisor, and `deriveSurfaces(dayStatus)`, which maps the answers to what each surface shows. Each surface switches to read it behind `DAY_STATUS_MODE` (`off` / `shadow` / `on`). A parity harness records today's output of every surface for a scenario matrix before anything changes. After each switch, every difference must be either zero or an intended change listed in this plan.

**Tech Stack:** TypeScript, Node 24.24, Express, the browser bundle `public/ui-helper.js` (built from `src/helpers`), ts-node test files run by `scripts/run-tests.ts` (an explicit list).

**Spec:**
- [docs/ai/07-ai-status-decider.md](../../ai/07-ai-status-decider.md): §3.1 questions, §3.7 one decided state, §5.1 order, §5.6 W0, §7.1 snow-first.
- [docs/website/10-day-status-scenarios.md](../../website/10-day-status-scenarios.md): scenarios A1-F4 and owner decisions D1-D11.
- Code maps: produced 2026-12-14 from `is-stevens-open` at `5c41218`. Their key facts are copied into §1.

---

## Progress

Times are real local timestamps (`date`), written when a task starts and when it finishes. Duration = finish − start. The board ([../../progress/board.md](../../progress/board.md), plan P13) is updated at the same moments.

| Task | Title | Status | Started | Finished | Duration | Commits |
|---|---|---|---|---|---|---|
| D | Owner decisions DS1-DS4 | Done (DS2b answered (a) 2026-12-14 after Task R) | 2026-12-14 00:11 | 2026-12-14 00:16 | 5 min | n/a |
| 0 | Branch and baseline | Done: branch created 00:20 off `5c41218`, fast-forwarded to `73263e2` (prod v336) 12:28; baseline on `73263e2`: build 191/191, lint 302, golden OK (P12 release gates) | 2026-12-14 00:20 | 2026-12-14 12:28 | n/a (paused for P12) | n/a |
| R | Approach research: every way in, per resort, from real cases (DS2 caveat) | Done: review approved (1 fix round, re-review clean); `feedCovers` added (ruling); DS2b answered (a) | 2026-12-14 00:20 | 2026-12-14 12:39 | 11 min build + 12:28-12:39 review (paused 00:31-12:28 for P12) | `aad3527`, `2d4980a` |
| 1 | Parity harness and legacy snapshot | Done: 367 scenarios pinned; review 1 fix round (season-over served page; AI gate 3 shared as `resolveResortClosedGate`), re-review clean | 2026-12-14 12:39 | 2026-12-14 13:17 | 40 min | `8086e45`, `ad47604` |
| 2 | Types and road answers (R1-R4) | Done: `decideRoad` pure, DS2b `openFrom`; review 1 fix round (closure alert wins over a dead feed, WSDOT chains/traction from text via shared helpers), re-review clean | 2026-12-14 13:17 | 2026-12-14 13:38 | 21 min | `861d31d`, `0b3c563` |
| 3 | Resort answers (S1-S5) | Done: `decideResort` pure; review 1 fix round (A8 scheduled lifts OPEN, V3 OPEN override wins over a dead feed, no night on a closed day, S3 unknown for a pending night start), re-review clean | 2026-12-14 13:38 | 2026-12-14 14:00 | 22 min | `eddac8d`, `f9d1893` |
| 4 | Input builder, `StatusResponse.dayStatus`, mode flag, shadow diff | Done: one guarded builder (`computeSafely`), `DAY_STATUS_MODE` default shadow (response omits `surfaces`), AI hash and history untouched, shadow parity equals legacy; review approved first pass | 2026-12-14 14:00 | 2026-12-14 14:22 | 22 min | `a67a4b1` |
| 5 | Surface: server status and headline | Done | 2026-12-14 14:22 | 2026-12-14 14:51 | 29 min | 29bf8d3 |
| 6 | Surface: page colour | Done | 2026-12-14 14:52 | 2026-12-14 15:26 | 34 min | 594943b, f991f24 |
| 7 | Surface: Travel tile and road action button | Done | 2026-12-14 15:26 | 2026-12-14 16:14 | 48 min | 8218ad2, 3e00678 |
| 8 | Surface: advisor gates and context | Done | 2026-12-14 16:14 | 2026-12-14 17:09 | 55 min | 67d49a1, c193d30 |
| 9 | Surface: AI-summary gate and road input | Done | 2026-12-14 17:09 | 2026-12-14 17:30 | 21 min | 3ca501d |
| 10 | Localhost verification, whole-branch review, docs | Done: localhost shadow/on + Chrome 320/390/1280; whole-branch review (C1, I1-I5, M1-M6); owner decisions C1/I3/I5; one fix wave + follow-up, re-reviews clean; runbook; branch pushed. Owner deploy pending | 2026-12-14 17:30 | 2026-12-14 19:57 | 2 h 27 min | de42861, f8df10e, 016f227 |
| 11 | After the owner sets `on` in prod: remove the duplicate predicates | Pending (gated) | | | | |

Status words: Pending · In progress · Done · Blocked (owner).

---

## 1. Why: four rule sets answer one question

These facts were measured from the code at `5c41218`.

| Surface | Where | What it reads | Known disagreement |
|---|---|---|---|
| Server status + headline | `src/core/resolver.ts` `resolveStatus` (8 rules), `buildStatusResponse` overlays (closed for the day, night line, pre-open line, tubing, D12 road gate) | feed `isOpen`, alert `hasActiveClosure`, effective resort `isOpen`, operating reason | An active closure alert reads closed; one direction closed reads partial; a stale partial reads partial (no 24 h rule) |
| Page colour | `src/helpers/ui-status/status-helpers.ts` `resolveStatusBodyClass`, run **in the browser** (`public/app.js:218-265`, bundle `public/ui-helper.js`) | season status, operating status and reason, `statusHeadline`, in-season evidence | Ignores the road once operating is evaluated: closed road + operating resort shows green while server `status` is ROAD_PARTIAL |
| Travel tile + action button | `src/helpers/ui-tiles/commute.ts`, `src/helpers/ui-road/road-action-helpers.ts` (`getRoadActionState`), `road-helpers.ts` (`getRoadStatusSummary`) | the raw `sourceChecks` | Any one direction closed is red "road closed"; ignores alerts; an error check reads open in `isRoadOpenOrPartiallyOpen` |
| Advisor gates | `src/advisor/AdvisorHardStops.ts`, gate order in `ResortConditionsAdvisor.ts:451-671`, context from `AdvisorContextBuilder.buildContext` → `normalizeRoadStatus` + `normalizeResortOperations` | `roadClosed` (feed only), season `isOpen`, operating reason, its own opens-today and tubing derivation | An alert-only closure is a caution, not a stop (pinned by `tests/advisor/drivebc-advisor.test.ts:82`); WSDOT one direction closed is partial, DriveBC to-resort closed is closed |
| AI-summary gate | `src/services/ai-summary/ai-summary-service.ts:151-168`, `ai-summary-prompt.ts` `roadDisruptionOf` | `resortClosed`, `isPreOpenAdvice`, `roadClosed || hasActiveClosureAlert` | Treats an alert-only closure as "closed" while the advisor does not |

Other facts the tasks rely on:
- The browser fetches JSON from `/api/status` or `/api/v2/status` (`src/routes/statusRoute.ts:200,210`). The HTML has no status in it. The only headline text shown is `statusHeadline`. `message` and `messages` are built but no page code reads them (verified with grep 2026-12-14).
- `getStatus` (`src/core/status-service.ts:77`) caches a full `StatusResponse` per resort in memory. On a cache hit it can rebuild the response with `buildStatusResponse` and merge it as `{...cached, ...refreshed}` (`:220-237`). The scheduler force-refreshes every 20 min, 03:00-23:30 local.
- The lift-run tracker is in memory only (`src/services/resort-operations/lift-run-tracker.ts`). It keeps today and yesterday and is lost on restart. `src/history/` does not exist on this branch.
- A failed alert fetch is `null`. `normalizeRoadStatus` turns that into all alert flags false, so it can't be told apart from "no alerts" (`src/services/road/service.ts:80-83`).
- `buildContext(scenario, snapshot, now, {scheduling, resortKey})` (`src/advisor/AdvisorContextBuilder.ts:238`) builds advisor context from the same raw feeds that `buildStatusResponse` reads. Tests already use it this way (`tests/road-fetch-failure.test.ts:62`).
- WSDOT direction mapping: `eastbound` means toward the resort and `westbound` means from it (`src/core/types.ts:64,70`). DriveBC fills the same fields from `corridor.directions`.

## 2. Requirements

1. **R-ONE:** exactly one function decides the nine answers: `computeDayStatus(inputs: DayStatusInputs): DayStatus`. It is pure, takes no clock or cache reads inside, and is deterministic.
2. **R-SAME-INPUTS:** the status service and the advisor build `DayStatusInputs` through the same `buildDayStatusInputs(...)` from the same cached feeds. On the same tick, both get an equal `DayStatus` apart from `decidedAt`.
3. **R-SURFACES:** server `status` and `statusHeadline`, page colour, the Travel tile action state and road note, the advisor road-closed, resort-closed, not-operating, pre-open, night-start and tubing gates, and the AI-summary closed-resort gate and road disruption all read `DayStatus` (through `deriveSurfaces`) when `DAY_STATUS_MODE=on`.
4. **R-PARITY:** with `DAY_STATUS_MODE=on`, every surface output for every scenario in the parity matrix equals the legacy output, except the intended changes in §4. The parity test enforces this.
5. **R-TRACE:** every answer carries the rule that produced it (`rule: DayStatusRuleId`) and `source: "rules"`. This is the veto and fallback contract the AI decider needs later (07 §3.3-3.4).
6. **R-API:** `/api/status` and `/api/v2/status` responses carry `dayStatus` (additive; no existing field is removed or renamed).
7. **R-SAFE-DEFAULT:** `DAY_STATUS_MODE` defaults to `shadow`. `off` bypasses DayStatus entirely. `shadow` computes it and logs differences without changing any output. `on` lets the surfaces read it. Switching modes needs no deploy (a Heroku config var).
8. **R-SOURCE-AGNOSTIC:** rules read normalized fields only (direction flags, `chainsLevel`, alert flags, operating reason). No WSDOT- or WA-only wording appears in rule names or copy.
9. **R-UNKNOWN-IS-NOT-FALSE:** missing, errored or stale inputs give `UNKNOWN` (or the existing stale behaviour), never "open", "closed" or "did not run". In particular a `null` alert assessment means "alerts unknown", not "no alerts".
10. **R-NO-TIME:** no answer and no headline contains an opening time (D16).

## 3. Owner decisions (asked one at a time; answers recorded here)

| # | Question | Options | Recommended | Answer |
|---|---|---|---|---|
| DS1 | An official closure alert is active but the road feed says open. What does "road now" say? | (a) `CLOSED` everywhere: advisor stops with "road closed per official alert"; (b) a separate level: headline closed, advisor Probably not; (c) keep today's split | (a): matches D15 and veto V1; the alert path is already filtered by corridor and active window | **(a), 2026-12-14** |
| DS2 | Only one direction is closed. | (a) Toward the resort closed = `CLOSED`; only away from the resort = `ONE_DIRECTION_CLOSED` (yellow, caution); (b) any one direction = `ONE_DIRECTION_CLOSED`; (c) any one direction = `CLOSED` | (a): the same rule for every source; you can't drive in if the inbound side is shut | **(a) with a caveat, 2026-12-14:** "As long as this is about the road and not the resort, inbound closed = road closed." Caveat: some resorts have more than one way in, and one can be open. Example: last season US 2 was closed toward Seattle, but riders from Leavenworth could still reach Stevens. Research real cases for every supported resort and add that as a valid evaluation. That work is Task R plus DS2b. |
| DS3 | The road is closed but the resort is running. What colour is the page? | (a) partial (yellow), matching the server status; (b) keep green | (a) | **(a), 2026-12-14** |
| DS2b | After Task R: when the main approach is closed but another approach is open, what does "road now" say, and what do the headline and advisor show? | (a) `CLOSED` + note "Open from <other side>" when the feed fully covers that side; (b) new yellow `OPEN_OTHER_APPROACH`; (c) rider picks an origin; (d) milepost-aware note now ([11-road-approaches.md](../../website/11-road-approaches.md)) | (a): safe for the commute-origin audience, no new state | **(a), 2026-12-14.** R1 stays `CLOSED` (red; headline and advisor unchanged). The road line adds "Open from <origin>" only when a non-primary approach has `feedCovers: "full"` and its feed direction reads open (today: Summit, I-90 from Ellensburg). The milepost-aware note (d) is a follow-up after the history DB records a real one-side closure. |
| DS4 | Rollout. | (a) Deploy in `shadow`, read 2-3 days of diff logs, then the owner sets `on`; (b) deploy with `on`, keeping the flag as a kill switch | (a) | **(a), 2026-12-14** |

Tasks 5-9 apply whatever answer is recorded. If an answer differs from the recommendation, the intended-change list in §4 is edited before Task 1's allowlist is written.

## 4. Intended changes (the only differences parity may show)

| ID | Change | Surfaces | From |
|---|---|---|---|
| IC1 | **Withdrawn 2026-12-14 (owner, after the final review C1).** Was: alert-only active closure gives `CLOSED` everywhere. The closure flag is a keyword heuristic that also matches lane, ramp, rest-area and chain-up closures, so in `on` an alert-only closure now equals legacy on every surface (caution, legacy D15 status rule) until the AI decider judges alert text. R1 carries the alert as a caution flag only | (none) | owner 2026-12-14 (supersedes DS1 (a) for alert-only closures) |
| IC2 | Only the from-resort direction closed gives `ONE_DIRECTION_CLOSED`: action button warning, not danger. Only the to-resort direction closed gives `CLOSED`, so the WSDOT advisor stops. When the closed side is the primary approach and a `feedCovers: "full"` approach reads open, R1 stays `CLOSED` and only the road line adds "Open from <origin>" (`openFrom`) | Travel, advisor, headline | DS2 (a), DS2b (a) |
| IC3 | Road `CLOSED` + resort operating gives page class `ROAD_PARTIAL_RESORT_OPEN` | page colour | DS3 (a) |
| IC4 | A stale report (24 h rule, D4) with status text "Partially Open" but no direction flagged closed reads `OPEN` (stale), not partial | headline | existing 24 h rule, applied in the one place that missed it |
| IC5 | The pre-open and night lines use one road predicate: R1 ∈ {`OPEN`, `RESTRICTIONS`, `ONE_DIRECTION_CLOSED`} (`ONE_DIRECTION_CLOSED` added 2026-12-14, owner, final review I3: one direction closed before opening shows the neutral line and page, not a red page). The advisor pre-open and night-start bypasses use R1 ≠ `CLOSED` (an unknown or one-direction road keeps them; Task 8 review ruling 2026-12-14: an unknown road must not turn an opening day into "Resort closed"). The snow-first road predicate reads R1 ∈ {`OPEN`, `RESTRICTIONS`} (Task 8) | headline, page colour, advisor | parked batch-2 item "no night line on partial/unknown road"; owner 2026-12-14 (I3) |
| IC6 | Owner `CLOSED` override (`RESORT_OVERRIDES`): status `CLOSED`, no line, page `CLOSED`, also before opening and with lifts running (legacy showed a green page or status OPEN beside an advisor STAY) | status, page colour | owner 2026-12-14 (final review I5) |

Anything else the parity test shows is a bug in the new code, not a change.

## Global Constraints

- No new dependencies.
- `npm run build` exit 0 with every test passing; `npm run lint` stays at **302** problems (baseline) or lower.
- `tests/wa-road-golden.test.ts` and `tests/fixtures/wa-road-golden.json` unchanged: `git diff --quiet 0ec137a -- tests/wa-road-golden.test.ts tests/fixtures/wa-road-golden.json`. Legacy functions it pins (`normalizeRoadStatus`, `getRoadActionState`, `getRoadStatusSummary`, `isRoadOpenOrPartiallyOpen`, `renderAtGlanceCommuteTile`, `renderRoadDetailsForModal`) keep their signatures and outputs. New behaviour enters through new functions and new callers.
- New test files are added to the explicit array in `scripts/run-tests.ts`.
- Any change under `src/helpers` that the page uses requires `npm run build` to regenerate `public/ui-helper.js`, which is committed; `tests/ui-bundle-integrity.test.ts` must pass.
- Per-resort time zones only (Whistler is UTC-7 in December 2026; WA is UTC-8). Never a shared "Pacific" assumption.
- Headline copy never states an opening time (D16). Copy: "Planned to open today", "Lifts scheduled today", "Closed for the day", "Night skiing scheduled – check resort hours", "Tubing only today, no ski lifts" (existing constants; reuse, don't duplicate).
- Rules read normalized, source-agnostic fields (memory: source-agnostic rules).
- Local server runs: `AI_SUMMARY_ENABLED=false COMMUTE_ENABLED=false` (no billed calls).
- Git: work on branch `feat/unified-day-status`; Claude commits there and pushes it; never merges or pushes `main`. Commit message files are written to the scratchpad and committed with `git -C <abs> commit -q -F <file>`. Messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Subagents never commit.
- Localhost before Heroku: the exact branch build runs on :3001 (curl + Chrome + logs) before the owner deploys.

## Review Focus

1. **Whistler day boundaries:** at 23:30-01:00 Pacific, Whistler is already on the next local day. S1, S2 and S5 must use the resort zone. Test in Task 3.
2. **Restart with an empty tracker:** S3 must be `UNKNOWN`, never "did not run". S1 keeps the D7-accepted legacy behaviour. Test in Task 3.
3. **Alert feed failure (`null`):** R1 still comes from the road feed. R2 and R4 are `UNKNOWN`, not "no closure". Test in Task 2.
4. **Snapshot cached before deploy:** a cached `StatusResponse` without `dayStatus` (an old snapshot, or an old browser tab) must fall back to the legacy page-colour helper and render without errors. Tests in Tasks 4 and 6.
5. **Cache-hit rebuild path:** when `getStatus` rebuilds on a mode flip and merges `{...cached, ...refreshed}`, `dayStatus` must be recomputed in `refreshed`, never carried over stale. Test in Task 4.

---

## File structure

| File | Responsibility |
|---|---|
| `src/services/day-status/types.ts` (new) | Answer enums, `Answer<V>`, `DayStatus`, `DayStatusInputs`, `DayStatusRuleId`, `DayStatusSurfaces`, `DayStatusMode` |
| `src/services/day-status/road.ts` (new) | `decideRoad(inputs): DayStatus["road"]`: R1-R4 |
| `src/services/day-status/resort.ts` (new) | `decideResort(inputs): DayStatus["resort"]`: S1-S5 |
| `src/services/day-status/compute.ts` (new) | `computeDayStatus(inputs)` and `deriveSurfaces(dayStatus, inputs)` |
| `src/services/day-status/inputs.ts` (new) | `buildDayStatusInputs(...)`: the one builder used by both the status service and the advisor |
| `src/services/day-status/mode.ts` (new) | `getDayStatusMode()` reading `DAY_STATUS_MODE`; `logDayStatusDiff(...)` for shadow |
| `src/services/day-status/index.ts` (new) | Re-exports |
| `src/core/resolver.ts` | `buildStatusResponse` computes and attaches `dayStatus`; in `on` mode `status` and `statusHeadline` come from the surfaces |
| `src/core/types.ts` | `StatusResponse.dayStatus?: DayStatus` |
| `src/core/status-service.ts` | Recompute on the cache-hit rebuild path |
| `src/helpers/ui-status/status-helpers.ts` | `resolvePageClass(response)`: prefer `dayStatus.surfaces.pageClass`, else the legacy helper |
| `public/app.js` | Call `resolvePageClass` |
| `src/helpers/ui-road/road-action-helpers.ts` | `getRoadActionStateFromDayStatus(dayStatus, checks, now)` (new function; legacy one untouched) |
| `src/helpers/ui-helper.ts` | `renderAtAGlance` uses the DayStatus action state when present |
| `src/advisor/AdvisorTypes.ts`, `AdvisorContextBuilder.ts` | `AdvisorContext.dayStatus`; context flags fed from DayStatus in `on` mode |
| `src/advisor/AdvisorHardStops.ts`, `AdvisorDecisionEngine.ts` | Gates and `isPreOpenAdvice` / `isNightStartAdvice` read `context.dayStatus` surfaces in `on` mode |
| `src/services/ai-summary/ai-summary-service.ts`, `ai-summary-prompt.ts` | Closed-resort gate and `roadDisruptionOf` read DayStatus in `on` mode |
| `tests/day-status/scenarios.ts` (new) | Scenario matrix builder (raw feeds per scenario) |
| `tests/day-status/legacy-surfaces.ts` (new) | Runs every legacy surface for one scenario |
| `scripts/record-day-status-legacy.ts` (new) | Writes `tests/fixtures/day-status-legacy.json` once, at the baseline commit |
| `tests/day-status/*.test.ts` (new) | Unit, parity and wiring tests |

---

## Tasks

### Task D: Owner decisions DS1-DS4

- [ ] Ask DS1, DS2, DS3, DS4 one at a time (AskUserQuestion, options as in §3, recommendation first). Record each answer in §3 and adjust §4 if needed. Update Progress and the board.

### Task R: Approach research (DS2 caveat)

**Goal:** know, for each supported resort, every road approach riders use, how each road source reports it, and how real closures played out. That turns "inbound closed = closed" into a per-approach rule that still holds when another way in is open.

**Files:**
- Create: resort-status `docs/website/11-road-approaches.md` (research doc).
- Create: is-stevens-open `src/core/resorts/road-approaches.ts` (config only). It is wired in Task 2.

**Interfaces:**
- Produces: `interface RoadApproach { id: string; label: string; origins: string[]; feedDirection: "eastbound" | "westbound" | "both"; primary: boolean; seasonal: "year_round" | "winter_closed"; notes: string }` and `export function getRoadApproaches(resortKey: ResortKey): RoadApproach[]`.

- [ ] **Step 1: List the approaches** for each resort from official sources (WSDOT pass pages, DriveBC, resort "getting here" pages), with at most 3 manual requests per official site:
  - Stevens: US 2 from the west (Seattle, Skykomish) and from the east (Leavenworth, Wenatchee).
  - Summit: I-90 from the west (Seattle) and from the east (Ellensburg).
  - White Pass: US 12 from the west (Packwood) and from the east (Naches, Yakima).
  - Crystal: SR 410 from Enumclaw; Chinook and Cayuse passes are closed in winter.
  - Mt Baker: SR 542 from Bellingham only.
  - Whistler: Hwy 99 from the south (Squamish, Vancouver) and from the north (Pemberton, Duffey Lake).
  - For each approach record which feed direction reports it, and whether it is seasonal.
- [ ] **Step 2: Real cases.** For each resort, collect 2-3 past closures where one approach was closed and another open, or both were closed. Use news reports, WSDOT and DriveBC archives, resort posts, and the local history DB (read-only SELECTs). Starting point: Stevens, US 2 closed westside while Leavenworth traffic still reached the resort. Record the date, what was closed, what was open, how long it lasted and the source.
- [ ] **Step 3: Write the findings doc.** It holds one table per resort plus a cross-resort section on which rider origins the site serves. The commute tile already has an origin, so the doc says whether the main approach can follow the rider's origin.
- [ ] **Step 4: Write `road-approaches.ts`** from the doc, with a unit test that every resort has exactly one `primary` approach.
- [ ] **Step 5: Ask DS2b.** Options are built from the findings, for example:
  - (a) Main approach closed and another open gives `CLOSED` with the note "Open from <other side>".
  - (b) A separate value `OPEN_OTHER_APPROACH`, shown yellow, advisor Probably not.
  - (c) Follow the rider's origin.
  - Record the answer, update R1 rows 4-5 and IC2, then commit the docs (resort-status) and the config.

### Task 0: Branch and baseline

**Files:** none (git only).

- [ ] **Step 1:** In `/Users/matheusgoncalves/CODE/GIT/is-stevens-open-batch2`, create the branch off the deployed commit: `git -C <wt> switch -c feat/unified-day-status 5c41218` (if the owner has merged it, `origin/main` at the same commit).
- [ ] **Step 2:** Run the baseline gates and record their output in the ledger: `npm run build` → "All 175 tests passed"; `npm run lint` → 302; the golden diff check → no output.

### Task 1: Parity harness and legacy snapshot

**Files:**
- Create: `tests/day-status/scenarios.ts`, `tests/day-status/legacy-surfaces.ts`, `scripts/record-day-status-legacy.ts`, `tests/fixtures/day-status-legacy.json`, `tests/day-status/legacy-snapshot.test.ts`
- Modify: `scripts/run-tests.ts`

**Interfaces:**
- Produces: `interface DayScenario { id: string; resortKey: ResortKey; now: Date; road: RoadStatus | null; alerts: ProcessedRoadAlertAssessment | null; resort: ResortStatus | null; trackerRuns?: Array<{ at: Date; open: number; onHold: number }>; override?: "OPEN" | "CLOSED" | "SEASON_OVER" }`; `export const DAY_SCENARIOS: DayScenario[]`.
- Produces: `interface LegacySurfaces { status: Status; statusHeadline: string | null; pageClass: string; actionClass: string; actionLabel: string; commuteRoadClosedNote: boolean; advisorToday: { decision: string; ruleIds: string[]; chip: string | null }; aiGate: { final: boolean; resortClosedGate: boolean; roadDisruption: string } }`; `export function runLegacySurfaces(s: DayScenario): LegacySurfaces`.

- [ ] **Step 1: Build the matrix in `scenarios.ts`.** Cover at least these cases:
  - Every row of 10-day-status-scenarios A1-A9, B1-B7, C1-C5, D-1..D-8, E1-E9 that has a deterministic input. Rows marked "Gap" are included with their current output.
  - The contradiction cases in 07 §2.b: D1 evening, D11/D13 Crystal 16:00-17:00, I-A advisory road, D12 opens today on an advisory road, D16 Crystal pre-open, P1 pre-open with a closed road, D15 closure alert, and the parked "no night line on a partial/unknown road".
  - A road cross-product for one WA resort (Stevens) and Whistler: {open, restrictions, chains except AWD, advisory, minor roadwork, to-resort closed, from-resort closed, both closed, error, not wired, stale open, stale "Partially Open" with no direction closed} × alerts {null, none, active closure, recent closure} × resort {operating, pre-open, closed for the day}.
  - The Review Focus cases (Whistler 23:45 Pacific; empty tracker after restart; alerts `null`).
  - Override cases: `SEASON_OVER`, `CLOSED`, `OPEN`.
  - Ids are stable strings, e.g. `A2-whistler-after-close`, `road-tor-closed-x-alert-none-x-operating`.
- [ ] **Step 2: Write `runLegacySurfaces`.**
  - It calls `buildStatusResponse` and `resolveStatusBodyClass` with the response fields `app.js:218-230` passes.
  - It calls `getRoadActionState(response.sourceChecks, s.now)` and `isRoadOpenOrPartiallyOpen`, then `buildContext("today", snapshot, s.now, {scheduling, resortKey})` and `evaluateAdvisor`, then `classifyAIGate` plus the gate-3 expression from `ai-summary-service.ts:151-168` and `roadDisruptionOf`.
  - Tracker state is seeded with `recordLiftObservation`, and reset with `_resetLiftRunTrackerForTests` between scenarios.
  - Overrides are set through the config the existing tests use (`tests/fix-wave-a.test.ts` pattern), and restored after.
- [ ] **Step 3: Record the snapshot.** Write `scripts/record-day-status-legacy.ts`: it runs every scenario through `runLegacySurfaces` and writes `{ id: LegacySurfaces }` sorted by id to `tests/fixtures/day-status-legacy.json`. Run it once: `ts-node scripts/record-day-status-legacy.ts`. Expected: the file is written with one entry per scenario (≥ 150).
- [ ] **Step 4: Pin it.** Test `legacy-snapshot.test.ts`, "legacy surfaces still match the recorded snapshot": for every scenario, `assert.deepEqual(runLegacySurfaces(s), fixture[s.id])`. Add it to `scripts/run-tests.ts`. Run: `ts-node tests/day-status/legacy-snapshot.test.ts` → all pass.
- [ ] **Step 5:** Run the full gates. Commit: `test(day-status): parity matrix and legacy surface snapshot`.

### Task 2: Types and road answers (R1-R4)

**Files:**
- Create: `src/services/day-status/types.ts`, `src/services/day-status/road.ts`, `src/services/day-status/index.ts`, `tests/day-status/road.test.ts`
- Modify: `scripts/run-tests.ts`

**Interfaces:**
- Produces (types.ts):
  - `type RoadNow = "OPEN" | "RESTRICTIONS" | "ONE_DIRECTION_CLOSED" | "CLOSED" | "UNKNOWN"`
  - `type RoadLater = "REOPEN_EXPECTED" | "NO_CHANGE_EXPECTED" | "UNKNOWN"`
  - `type RoadTomorrow = "OPEN_EXPECTED" | "CLOSED_EXPECTED" | "UNKNOWN"`
  - `type RoadEarlier = "NO_CLOSURE" | "CLOSED_EARLIER_NOW_OPEN" | "UNKNOWN"`
  - `interface Answer<V extends string> { value: V; source: "rules"; rule: DayStatusRuleId }`
  - `interface RoadNowAnswer extends Answer<RoadNow> { stale: boolean; closedBy: "feed" | "alert" | null; closedDirection: "to_resort" | "from_resort" | "both" | null; constraint: "partial" | "advisory" | "chains" | "traction" | "restrictions" | null; openFrom: { approachId: string; origin: string } | null }`. `constraint` names what made row 7 match, so the server status can keep the legacy rule that only partial and advisory reads constrain the headline. `openFrom` is set only by row 4 (DS2b a): the first non-primary approach with `feedCovers: "full"` whose `feedDirection` field is not closed; `origin` is its `origins[0]`. Null everywhere else
  - `interface DayStatusInputs { resortKey: string; now: Date; timezone: string; scheduling: ResortSchedulingConfig; road: RoadStatus | null; alerts: ProcessedRoadAlertAssessment | null; effectiveResort: ResortStatus | null; seasonStatus: ResortSeasonStatus; overrideActive: boolean; override: "OPEN" | "CLOSED" | "SEASON_OVER" | null; operating: { status: ResortOperatingStatus; evaluated: boolean; reason?: ResortOperatingStatusReason }; opensTodayHeadline: string | null; nightStartPending: boolean; tubingOnly: boolean; inSeasonEvidence: boolean; trackerToday: LiftRunDay | null; tomorrowResortCeiling: "STAY" | "PROBABLY_NOT" | null; tomorrowRoadVerdict: TomorrowClosureVerdict | null; approaches: RoadApproach[] }` (`approaches` from `getRoadApproaches`, filled by `buildDayStatusInputs` in Task 4, so `decideRoad` stays pure; pre-flight ruling)
  - `type DayStatusRuleId`: a string-literal union of every rule id in the tables below, plus the Task 3 ones.
- Produces (road.ts): `export function decideRoad(i: DayStatusInputs): { now: RoadNowAnswer; laterToday: Answer<RoadLater>; tomorrowMorning: Answer<RoadTomorrow>; earlierToday: Answer<RoadEarlier> }`.

**R1, road now.** The first matching row wins. "Stale" means `isRoadReportStale(road.reportUpdatedAt, now)` and the source is not DriveBC (the existing 24 h rule).

| # | Condition | Value | Rule id |
|---|---|---|---|
| 1 | `road` null, or `isRoadFeedNotWired(road)` | UNKNOWN | `R1_NO_FEED` |
| 2 | `road.error` set | UNKNOWN | `R1_FEED_ERROR` |
| 3 | Both directions closed, or `isOpen === false` with no direction data | CLOSED, closedBy feed, both | `R1_FEED_CLOSED` |
| 4 | The primary approach's feed direction is closed (`inputs.approaches`, Task R) | CLOSED (DS2 a, DS2b a), closedBy feed, to_resort; `openFrom` set when a `feedCovers: "full"` non-primary approach reads open | `R1_TO_RESORT_CLOSED` |
| 5 | Only a non-primary approach's direction is closed | ONE_DIRECTION_CLOSED (DS2 a) | `R1_FROM_RESORT_CLOSED` |
| 6 | `alerts?.hasActiveClosure` | CLOSED (DS1 a), closedBy alert | `R1_ALERT_CLOSED` |
| 7 | Not stale and any of: status "Partially Open" with no direction closed (`constraint` partial), status or a direction "Advisory" (advisory), `chainsRequired` (chains), `tractionAdvised` (traction), status or a direction "Restrictions" (restrictions); the first in this order sets `constraint` | RESTRICTIONS | `R1_RESTRICTIONS` |
| 8 | Stale | OPEN, stale true | `R1_OPEN_STALE` |
| 9 | Otherwise (minor roadwork stays OPEN, per D8) | OPEN | `R1_OPEN` |

A closure is never neutralised by staleness (rows 3-6 come before rows 7-8).

**R2, later today:**
- R1 UNKNOWN or `alerts === null` → UNKNOWN (`R2_UNKNOWN`).
- R1 CLOSED and every active closure alert has an `endTime` on today's local date in the resort zone → REOPEN_EXPECTED (`R2_ALERT_END_TODAY`).
- Otherwise NO_CHANGE_EXPECTED (`R2_NO_CHANGE`). Future-start alerts are filtered out upstream, so "closure planned" is not answerable yet.

**R3, tomorrow morning:**
- R1 CLOSED, using `tomorrowRoadVerdict`: `final` → CLOSED_EXPECTED (`R3_CLOSURE_FINAL`); bounded with `plannedReopen` → OPEN_EXPECTED (`R3_PLANNED_REOPEN`); bounded otherwise → UNKNOWN (`R3_CLOSURE_BOUNDED`).
- R1 OPEN, RESTRICTIONS or ONE_DIRECTION_CLOSED and no active closure alert → OPEN_EXPECTED (`R3_NO_CLOSURE_KNOWN`).
- Otherwise UNKNOWN (`R3_UNKNOWN`).

**R4, earlier today:**
- `alerts === null` → UNKNOWN (`R4_ALERTS_UNKNOWN`).
- `alerts.hasRecentClosure` and R1 ≠ CLOSED → CLOSED_EARLIER_NOW_OPEN (`R4_RECENT_CLOSURE`). The rule name keeps the 48 h window explicit.
- Otherwise NO_CLOSURE (`R4_NONE`).

- [ ] **Step 1: Write the failing tests** in `tests/day-status/road.test.ts`, one test per table row. Name them after the rule id, e.g. `R1_TO_RESORT_CLOSED: inbound closed reads CLOSED for WSDOT and DriveBC alike`, and assert `value`, `rule`, `closedBy` and `closedDirection`. Also add these:
  - "stale closure stays CLOSED": a 30 h old report with both directions closed gives CLOSED, `R1_FEED_CLOSED`.
  - "stale restrictions read OPEN": `R1_OPEN_STALE`.
  - "alerts null: R2 and R4 UNKNOWN, R1 from feed" (Review Focus 3).
  - "DS2b: other side open adds openFrom only when the feed fully covers it": Summit eastbound closed, westbound open gives CLOSED with `openFrom` `{ approachId: "i90-east", origin: "Ellensburg" }`; Stevens and White Pass (other side `partial`) and Whistler (`none`) in the same shape give CLOSED with `openFrom` null; both directions closed gives `R1_FEED_CLOSED` with `openFrom` null.
  - "R2_ALERT_END_TODAY uses the resort zone": Whistler, alert end at 23:30 Vancouver time reads today; WA, alert end at 00:30 the next local day reads NO_CHANGE.
- [ ] **Step 2:** Run `ts-node tests/day-status/road.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement** `types.ts` and `decideRoad` in `road.ts`. Read only the `DayStatusInputs` fields. Reuse `isRoadReportStale` and `isRoadFeedNotWired`.
- [ ] **Step 4:** Run the test. Expected: PASS. Add it to `run-tests.ts` and run the full gates.
- [ ] **Step 5: Commit:** `feat(day-status): road answers R1-R4`.

### Task 3: Resort answers (S1-S5)

**Files:**
- Create: `src/services/day-status/resort.ts`, `tests/day-status/resort.test.ts`
- Modify: `src/services/day-status/types.ts`, `scripts/run-tests.ts`

**Interfaces:**
- Produces:
  - `type ResortNow = "OPEN" | "ON_HOLD" | "NOT_YET_OPEN" | "CLOSED_FOR_DAY" | "CLOSED_TODAY" | "CLOSED" | "NO_LIFTS_RUNNING" | "NIGHT_SCHEDULED" | "TUBING_ONLY" | "PRE_SEASON" | "SEASON_OVER" | "UNKNOWN"`
  - `type ResortWillOpen = "YES_PLANNED" | "ALREADY_OPEN" | "NO" | "UNKNOWN"`
  - `type ResortWasOpen = "YES_RAN" | "NOT_YET" | "UNKNOWN"`
  - `type ResortTomorrow = "EXPECTED_CLOSED" | "LIKELY_CLOSED" | "UNKNOWN"`
  - `type NightSession = "RUNNING" | "LATER_TODAY" | "NONE_TODAY" | "UNKNOWN"`
  - `export function decideResort(i: DayStatusInputs): { openNow: Answer<ResortNow> & { reason: ResortOperatingStatusReason | null }; willOpenToday: Answer<ResortWillOpen>; wasOpenToday: Answer<ResortWasOpen>; tomorrow: Answer<ResortTomorrow>; night: Answer<NightSession> }`

**S1, open now.** The first matching row wins. `reason` = `operating.reason`.

| # | Condition | Value | Rule id |
|---|---|---|---|
| 1 | override SEASON_OVER | SEASON_OVER | `S1_OVERRIDE_SEASON_OVER` |
| 2 | override CLOSED | CLOSED_TODAY | `S1_OVERRIDE_CLOSED` |
| 2b | override OPEN and (`effectiveResort` null or `.error`, or operating not evaluated) | OPEN | `S1_OVERRIDE_OPEN` (V3: overrides are final; review ruling 2026-12-14, replaces row 12) |
| 3 | `effectiveResort` null or `.error` | UNKNOWN | `S1_NO_FEED` |
| 4 | reason PRE_SEASON | PRE_SEASON | `S1_STATED_PRE_SEASON` |
| 5 | reason CLOSED_TODAY | CLOSED_TODAY | `S1_STATED_CLOSED_TODAY` |
| 6 | `tubingOnly` | TUBING_ONLY | `S1_TUBING_ONLY` |
| 7 | reason OPERATING, liftsOpen > 0 | OPEN | `S1_LIFTS_RUNNING` |
| 8 | reason OPERATING, liftsOpen 0, liftsOnHold > 0 | ON_HOLD | `S1_LIFTS_ON_HOLD` |
| 8b | reason OPERATING, none open or on hold, `liftsScheduled` > 0 | OPEN | `S1_LIFTS_SCHEDULED` (A8 delayed opening: scheduled counts as not closed; review ruling 2026-12-14) |
| 9 | reason OUTSIDE_HOURS | CLOSED_FOR_DAY | `S1_DAY_OVER` |
| 10 | reason PENDING_HOURS and `nightStartPending` | NIGHT_SCHEDULED | `S1_NIGHT_START` |
| 11 | reason PENDING_HOURS and `opensTodayHeadline` | NOT_YET_OPEN | `S1_PLANNED_TODAY` |
| 13 | reason PENDING_HOURS otherwise | UNKNOWN | `S1_BEFORE_OPEN_NO_EVIDENCE` |
| 14 | reason FORCED_CLOSED | CLOSED | `S1_OUTSIDE_WINDOW` |
| 15 | reason NO_LIFTS_OPEN or TERRAIN_ZERO | NO_LIFTS_RUNNING | `S1_NO_LIFTS` |
| 16 | reason DATA_STALE, MISSING_LIFTS or MISSING_TERRAIN | UNKNOWN | `S1_DATA_STALE`, `S1_DATA_MISSING_LIFTS`, `S1_DATA_MISSING_TERRAIN` |
| 17 | otherwise (e.g. OPERATING with lifts in other statuses) | UNKNOWN | `S1_UNKNOWN` |

**S2, will open today:**
- S1 OPEN or ON_HOLD → ALREADY_OPEN (`S2_ALREADY_OPEN`).
- S1 NOT_YET_OPEN or NIGHT_SCHEDULED → YES_PLANNED (`S2_PLANNED`).
- S1 CLOSED_FOR_DAY, CLOSED_TODAY, PRE_SEASON, SEASON_OVER or TUBING_ONLY → NO (`S2_NO`).
- Otherwise UNKNOWN (`S2_UNKNOWN`).

**S3, was open today:**
- `trackerToday?.firstRunAt` set → YES_RAN (`S3_TRACKER_RAN`).
- S1 NOT_YET_OPEN with no run recorded → NOT_YET (`S3_NOT_YET`). NIGHT_SCHEDULED with no run is UNKNOWN: the day session may have run before a restart (review ruling 2026-12-14).
- Otherwise UNKNOWN (`S3_UNKNOWN`). Never "did not run": the tracker is wiped on restart (V7, D7).

**S4, tomorrow:**
- override SEASON_OVER → EXPECTED_CLOSED (`S4_SEASON_OVER`).
- `tomorrowResortCeiling` STAY → EXPECTED_CLOSED (`S4_STATED_CLOSURE`).
- `tomorrowResortCeiling` PROBABLY_NOT → LIKELY_CLOSED (`S4_UNDATED_CLOSURE`).
- Otherwise UNKNOWN (`S4_UNKNOWN`). D11 v2 history evidence comes later with P12.

**S5, night:**
- Today has no night session (`!hasNightSkiing(resolveDayScheduling(scheduling, now))`) → NONE_TODAY (`S5_NO_NIGHT_TODAY`).
- S1 CLOSED_TODAY, SEASON_OVER or PRE_SEASON → NONE_TODAY (`S5_CLOSED_TODAY`); S1 rule `S1_NO_FEED` → UNKNOWN (`S5_NO_FEED`) (review ruling 2026-12-14).
- `nightStartPending` → LATER_TODAY (`S5_NIGHT_START`).
- Now inside `nightSkiWindow` and S1 OPEN or ON_HOLD → RUNNING (`S5_RUNNING`).
- Now before the night window start → LATER_TODAY (`S5_LATER`).
- Now after the night window end → NONE_TODAY (`S5_OVER`).
- Otherwise UNKNOWN (`S5_UNKNOWN`).

All clock maths uses `getMinutesSinceMidnight(now, scheduling.timezone)` and `resolveDayScheduling`.

- [ ] **Step 1: Write the failing tests** in `tests/day-status/resort.test.ts`, one test per row. Also add these:
  - "Whistler 23:45 Pacific is the next local day" (Review Focus 1): the scheduled lifts give S1 NOT_YET_OPEN via the opens-today headline; S2 is YES_PLANNED.
  - "empty tracker after restart" (Review Focus 2): S3 is UNKNOWN, never a "did not run" value.
  - "Crystal Thu 16:30": S1 NIGHT_SCHEDULED, S5 LATER_TODAY.
  - "Summit tubing-only": S1 TUBING_ONLY, S2 NO.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement `decideResort`.
- [ ] **Step 4:** Run it. Expected: PASS. Add it to the runner and run the full gates.
- [ ] **Step 5: Commit:** `feat(day-status): resort answers S1-S5`.

### Task 4: Input builder, `StatusResponse.dayStatus`, mode flag, shadow diff

**Files:**
- Create: `src/services/day-status/inputs.ts`, `src/services/day-status/compute.ts`, `src/services/day-status/mode.ts`, `tests/day-status/wiring.test.ts`
- Modify: `src/core/types.ts`, `src/core/resolver.ts`, `src/core/status-service.ts`, `src/routes/statusRoute.ts` (error fallback carries no `dayStatus`), `scripts/run-tests.ts`

**Interfaces:**
- Consumes: `decideRoad` and `decideResort`.
- Produces:
  - `export function buildDayStatusInputs(args: { resortKey: string; now: Date; scheduling: ResortSchedulingConfig; road: RoadStatus | null; alerts: ProcessedRoadAlertAssessment | null; rawResort: ResortStatus | null }): DayStatusInputs`. It derives every field with the existing primitives: `resolveEffectiveResortStatus`, `resolveResortSeasonStatus`, `resolveResortOperatingStatusToday`, `resolveOpensTodayHeadline`, `isNightStartPendingReason`, `isTubingOnlyDay`, `resolveInSeasonEvidence`, `getLiftRunDay`, `tomorrowCeilingForClosure`, `tomorrowClosureVerdict` + `buildRoadClosureContext` + `getTomorrowOpening`. They are called exactly as `buildStatusResponse` and `normalizeResortOperations` call them today.
  - `interface DayStatus { version: 1; resortKey: string; decidedAt: string; road: ReturnType<typeof decideRoad>; resort: ReturnType<typeof decideResort>; surfaces: DayStatusSurfaces }`.
  - `export function computeDayStatus(i: DayStatusInputs): DayStatus`.
  - `type DayStatusMode = "off" | "shadow" | "on"`; `export function getDayStatusMode(): DayStatusMode`. It reads `process.env.DAY_STATUS_MODE` on each call, defaults to `shadow`, and treats an unknown value as `shadow` with one warning log.
  - `export function logDayStatusDiff(resortKey: string, surface: string, legacy: unknown, unified: unknown): void`. It logs one structured line, `day_status_diff`, with resortKey, surface, legacy, unified and rule ids, at most once per resort+surface+value pair per hour.
  - `StatusResponse.dayStatus?: DayStatus`.

- [ ] **Step 1: Write the failing tests** in `wiring.test.ts`:
  - "buildStatusResponse attaches dayStatus in shadow and on, not in off".
  - "advisor and status service build equal DayStatus from the same feeds": `buildContext(...).dayStatus` deep-equals the response's, except `decidedAt` (R-SAME-INPUTS).
  - "cache-hit rebuild recomputes dayStatus" (Review Focus 5): use the `tests/fix-wave-a.test.ts` status-service rebuild pattern. Flip the mode across an OUTSIDE_HOURS boundary and assert `dayStatus.resort.openNow.value` changes.
  - "shadow mode does not change any surface": run the whole parity matrix with `DAY_STATUS_MODE=shadow` and assert it equals `tests/fixtures/day-status-legacy.json`.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3: Implement** `inputs.ts`, `compute.ts` (`surfaces` returns a placeholder object here; Tasks 5-9 fill it in) and `mode.ts`. Wire them in:
  - `buildStatusResponse` calls `buildDayStatusInputs` + `computeDayStatus` unless the mode is `off`.
  - `AdvisorContextBuilder.buildContext` sets `context.dayStatus` the same way. `AdvisorContext.dayStatus?: DayStatus` is added to `AdvisorTypes.ts`.
  - The seasonal short-circuit in `status-service.ts:627-641` attaches a DayStatus built from the override.
- [ ] **Step 4:** Run it. Expected: PASS. Run the full gates; the legacy snapshot test is still green.
- [ ] **Step 5: Commit:** `feat(day-status): one input builder, dayStatus on the status response, DAY_STATUS_MODE`.

### Tasks 5-9: one surface each

Each surface task follows the same five steps:
1. Add the surface's fields to `DayStatusSurfaces` and fill them in `deriveSurfaces(dayStatus, inputs)`.
2. Write the failing tests in `tests/day-status/parity.test.ts`. With the mode `on`, assert that every parity scenario equals the legacy snapshot for this surface, except the scenarios listed in `INTENDED_CHANGES` (a map `scenarioId → { icId: "IC1".."IC5"; field: string; expected: unknown }`), which must equal `expected`. Tests 5-9 share this file; each adds its own surface block.
3. Switch the surface to read DayStatus when `getDayStatusMode() === "on"`. In `shadow`, keep the legacy value and call `logDayStatusDiff` when the two differ.
4. Run the full gates (golden unchanged, lint ≤ 302, bundle integrity).
5. Commit.

**Task 5, server status and headline.**
- `DayStatusSurfaces.status: Status` and `statusHeadline: string | null`. They are derived from R1 + S1 + `opensTodayHeadline` + `tubingOnly` using the legacy precedence in `resolver.ts:149-214`:
  - The neutral line shows when `roadNotClosed` (IC5: R1 ∈ {OPEN, RESTRICTIONS}).
  - Tubing gives CLOSED plus the tubing line.
  - Day over with the road not closed gives CLOSED plus "Closed for the day".
  - A pending line with the road closed gives CLOSED.
  - Otherwise the base status, with "resort open" = `inputs.effectiveResort.isOpen` (the legacy input, not S1):
    - R1 UNKNOWN → UNKNOWN.
    - R1 CLOSED or ONE_DIRECTION_CLOSED, or RESTRICTIONS with `constraint` partial or advisory → resort open ? ROAD_PARTIAL_RESORT_OPEN : CLOSED (legacy rules 3, 4, 5 and 7 give the same pair).
    - Resort not open → OPEN_NO_SNOW.
    - Otherwise OPEN. Chains, traction or "Restrictions" alone keep OPEN, as legacy does.
- Intended change (V3, Task 3 review ruling 2026-12-14): an OPEN override with no lift feed (null, error or not evaluated) gives status OPEN when the road is not closed, where legacy gives UNKNOWN (legacy page colour is already green). Add a parity scenario for it and list it as an intended difference, not a parity failure.
- Commit: `feat(day-status): status and headline read DayStatus`.

**Task 6, page colour.**
- `DayStatusSurfaces.pageClass: "OPEN" | "ROAD_PARTIAL_RESORT_OPEN" | "CLOSED" | "CLOSED_FOR_DAY" | "SEASON_OVER" | "UNKNOWN" | "OPEN_NO_SNOW"`. It ports `resolveStatusBodyClass` order (`status-helpers.ts:77-152`) onto S1 values, plus IC3: R1 CLOSED with S1 OPEN or ON_HOLD gives ROAD_PARTIAL_RESORT_OPEN.
- New browser helper `resolvePageClass(response: { dayStatus?: DayStatus } & LegacyBodyClassFields): string`. It returns `response.dayStatus?.surfaces?.pageClass` when present (`surfaces?.`: the shadow response and older localStorage copies carry no `surfaces`; Task 4 review), else the legacy `resolveStatusBodyClass(...)` with today's arguments.
- `public/app.js:218-230` calls `window.UIHelper.resolvePageClass(data)`. The server sends `pageClass` only in `on` mode; in `shadow` it sends `dayStatus` without `surfaces.pageClass`, so the browser stays legacy.
- Extra test: "response without dayStatus uses the legacy helper" (Review Focus 4).
- Rebuild the bundle with `npm run build`.
- Commit: `feat(day-status): page colour from DayStatus`.

**Task 7, Travel tile and road action button.**
- `DayStatusSurfaces.travel: { tone: "danger" | "warning" | "none"; roadClosedNote: boolean; openFromNote: string | null }`.
  - R1 CLOSED gives danger, with the note. `openFromNote` = `Open from ${openFrom.origin}` when `road.now.openFrom` is set (DS2b a), else null; the tone stays danger.
  - ONE_DIRECTION_CLOSED or RESTRICTIONS gives warning.
  - OPEN, or UNKNOWN, gives none; UNKNOWN never shows the "road closed" note.
- New function `getRoadActionStateFromDayStatus(dayStatus, checks, now): { className: string; label: string }`. It keeps the legacy label text: "View road details (road closed)" and "(report out of date)".
- `renderAtAGlance` (`src/helpers/ui-helper.ts:772`) uses it when `dayStatus?.surfaces?.travel` exists (`surfaces?.`, as in Task 6), and the commute tile note reads `roadClosedNote`.
- The legacy `getRoadActionState`, `getRoadStatusSummary` and `isRoadOpenOrPartiallyOpen` are untouched (golden).
- Rebuild the bundle.
- Commit: `feat(day-status): Travel tile and road action read DayStatus`.

**Task 8, advisor gates and context.**
- `DayStatusSurfaces.advisor: { roadClosed: boolean; resortClosedToday: boolean; preOpen: boolean; nightStart: boolean; tubingOnly: boolean; afterClose: boolean; statedClosure: boolean }`:
  - `roadClosed` = R1 CLOSED (IC1, IC2).
  - `preOpen` = S1 NOT_YET_OPEN && `roadNotClosed` (IC5).
  - `nightStart` = S1 NIGHT_SCHEDULED && `roadNotClosed`.
  - `resortClosedToday` = season CLOSED (legacy gate input) && !preOpen.
  - `afterClose` = S1 CLOSED_FOR_DAY or CLOSED (reasons OUTSIDE_HOURS, FORCED_CLOSED).
  - `statedClosure` = S1 PRE_SEASON or CLOSED_TODAY.
- In `on` mode:
  - `applyRoadClosedGate` reads `context.dayStatus.surfaces.advisor.roadClosed` and keeps the `roadClosure` context for the copy. With `closedBy: "alert"`, the closure context is built from the active alerts: `buildRoadClosureContext(alerts, true, now)`.
  - `isPreOpenAdvice` and `isNightStartAdvice` read the surface flags.
  - `applyResortClosedGate` and `applyResortNotOperatingGate` read the resort flags.
  - The snow-first road predicate `isSnowFirstDay` reads R1 ∈ {OPEN, RESTRICTIONS} plus its existing alert checks.
  - `classifyOpsProfile` keeps its own logic (quality engine, out of scope).
  - Operating value (Task 4 review ruling 2026-12-14): the advisor's DayStatus uses the advisor's own operating evaluation (with `ignoreStale` when a last-good lift feed is served), so the gates match the legacy advisor. The status page keeps its own; the two can differ only while a last-good lift feed is served.
- Test update: `tests/advisor/drivebc-advisor.test.ts:82` pins the legacy alert-only behaviour. Keep it running under `DAY_STATUS_MODE=off` and add the IC1 expectation under `on`, rather than editing its assertion.
- Commit: `feat(day-status): advisor gates read DayStatus`.

**Task 9, AI-summary gate and road input.**
- In `on` mode:
  - `ai-summary-service.ts:151-168` uses `surfaces.advisor.resortClosedToday` and `preOpen`.
  - `roadDisruptionOf` returns "closed" when R1 CLOSED, and "major" for ONE_DIRECTION_CLOSED or RESTRICTIONS with chains, traction or an active major alert. Otherwise it keeps the existing rules.
  - `buildRoadTomorrow.closedNow` = R1 CLOSED, or null when R1 UNKNOWN.
- No prompt text changes, so no billed call is needed to test. Unit tests use the existing fixtures in `tests/services/ai-summary/`.
- Commit: `feat(day-status): AI summary gate reads DayStatus`.

### Task 10: Localhost verification, whole-branch review, docs

- [ ] **Step 1:** Run `npm run build` (all tests pass), `npm run lint` (≤ 302) and the golden check.
- [ ] **Step 2: Localhost.** Run :3001 with `DAY_STATUS_MODE=shadow`, then `on`, and `AI_SUMMARY_ENABLED=false COMMUTE_ENABLED=false`.
  - For all 6 resorts, `curl /api/v2/status?resortKey=<k>` and `/api/v2/advice?resortKey=<k>&day=today|tomorrow`.
  - In `shadow`, record every `day_status_diff` log line, and explain each one by an IC id.
  - In `on`, check Chrome at 320, 390 and 1280 px: body class, headline, Travel tile and advisor chip agree for each resort. The console is clean.
- [ ] **Step 3: Whole-branch review** by a fresh reviewer on the most capable model. Give it: this plan, the diff `5c41218..HEAD` and the parity fixture. Fix wave, then scoped re-review.
- [x] **Step 4: Docs** (resort-status):
  - 07 §5.1 step 1 marked done, with a link here.
  - The 10-day-status-scenarios F section gains "F5 DayStatus: every consumer reads one decision".
  - Board P13 updated.
  - A runbook line for `DAY_STATUS_MODE`.
- [ ] **Step 5:** Push `feat/unified-day-status` and hand the owner the deploy steps: deploy in `shadow` (DS4 a), read the diff logs, then set `on`.

### Task 11: Remove the duplicate predicates (gated)

Starts only after the owner has run `on` in prod for at least 7 days with no rollback.

- [ ] Delete the legacy branches behind `on`: the advisor's feed-only `roadClosed` use, `resolveStatus` as a public decision path (keep it as a pure helper if the golden needs it), and the browser fallback in `resolvePageClass` (keep it for snapshots older than 7 days only if logs still show them).
- [ ] The `off` mode stays as the kill switch.
- [ ] Parity tests drop their legacy side; the snapshot stays as history.
- [ ] Commit: `refactor(day-status): remove duplicate status predicates`.

---

## Size and order

These sizes are estimates. Real times go in the Progress table.

| Task | Size |
|---|---|
| 1 | M (largest risk: building the matrix) |
| 2, 3 | S-M each |
| 4 | M |
| 5-9 | S-M each |
| 10 | M |

Spec estimate for W0: 4-6 days.

Tasks run strictly in order. Task 1 must be committed before any code under `src/` changes, so the snapshot shows the true legacy behaviour.
