# Midnight New-Day Today Summary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** At 00:05 resort-local, one AI call writes a fresh Today summary for the day that just began. Code adds three things when the card is served: a recap of yesterday's lifts (every resort), the existing lift area sentence (Stevens backside), and the next check time with the usual lift status posting time. The 05:00 first call still happens once.

**Architecture:** The existing after-midnight refresh (00:05, `AFTER_MIDNIGHT_REFRESH_MINUTES`) already runs the advisor and reaches `generateSummary`. A new-day call is allowed only for Today, only inside `isInAfterMidnightRefresh`, and only while nothing is stored for the new local date. The stored entry carries `isNewDaySummary: true`. `decideRefresh` treats it as current only before `SUMMARY_DAY_START_MINUTES`, so 05:00 makes one normal call. The AI gets a `newDay` input block (weather at opening, alerts that start later, an announced road closure). It never gets yesterday's operations or any clock time. The advisor adds `newDayInfo` (`previousDayRecap`, `liftStatusUsualPostMinutes`, `summaryUpdateMinutes`) to Today results before 05:00. `withNewDayServedText` writes the recap and the next check line at serve time, next to `withLiftAreaServedText`.

**Tech Stack:** TypeScript, Node, ts-node test runner (`npm test`), history views and app_state (memory store in tests), FakeClient for the provider.

**Spec:** Owner answers of 2026-12-23 (coordinator session):

> "Call at midnight, or 00:01, and refresh the today summary, with details about what ran yesterday, the AI summary expectation for the new day that is about to begin."

> Parts selected: "Yesterday recap, Snow and base weather, Pass and alerts now, Next check time. The yesterday recap must apply to all resorts, just to be clear. The exception is that for Stevens Pass, we have the note about the backside. So, think this refactor carefully"

Also owner decision 18 of 2026-12-23: code writes the area sentence when the card is served, and the AI never mentions the area. And the approved exception: the card may state when lift status usually posts, never when lifts open.

**Decisions taken in this plan (each is an owner question at the end):**
1. The 00:05 refresh, not a new 00:01 timer.
2. Code writes the recap and the next check line.
3. 05:00 still calls once.
4. The midnight call is trimmed at 80 percent of the monthly budget.
5. No catch-up call outside 00:05 to 00:25.
6. Tomorrow is not called at midnight.

## Owner decisions 2026-12-23 (binding, supersede the plan text where they differ)

1. Code writes the yesterday recap for every resort (Task 6, Task 8). Copy approved: "Lifts ran yesterday, with most terrain open." ("some" / "little"), "Lifts ran yesterday." when the share is unknown, "Lifts did not run yesterday."; nothing when unknown.
2. The call runs in the existing 00:05 after-midnight refresh. No 00:01 timer.
3. 05:00 still makes one normal call after a midnight summary.
4. The midnight call is trimmed at 80 percent of the monthly budget (Task 3). The 05:00 call is never trimmed.
5. Whistler bills the previous PT day: accept a cap refusal, log it, the card fills at 05:00. No reserved headroom.
6. No catch-up call outside 00:05 to 00:25.
7. Today only. Tomorrow is not called at midnight.
8. NO posting-time store and NO backfill: Task 7 and Task 11 are DROPPED. `liftStatusUsualPostMinutes` is removed from every interface. The next check line is fixed copy, the same for every resort: "Next update by 5:00 AM. Lift status usually posts early in the morning."
9. Task 12 is IN, with one change: on a resort with a named lift area, the yesterday fact and today's area sentence are ONE sentence placed right after the recap, e.g. "The backside (Mill Valley) was open yesterday and is not open yet." The separate area sentence at the end is not added on the new-day card. When yesterday is unknown, only today's area sentence shows, in that same place. Copy comes ONLY from the area's decision table (src/resorts/stevens/config/backside-sentence-table.ts, owner decision 22 of 2026-12-23: today first, yesterday only while today is unsure), e.g. "The backside (Mill Valley) is not open yet; it was open yesterday." The night card places that same table sentence right after the recap; no separate night wording.
10. Midnight lines end at 05:00. The recap is not kept after 05:00 (revisit after a week of logs).
11. `AI_SUMMARY_INPUT_VERSION` goes to 5 (owner rule: a deploy that changes what the summary reads rewrites stored summaries).
12. Mockup the owner reviewed: /Users/matheusgoncalves/CODE/GIT/is-stevens-open/.impeccable/night-card-mock/index.html

## Amendments 2026-12-23 evening (binding, after the backside and hours deploys)

1. Base: cut `feat/new-day-summary` from main 42a1d9bc (it contains the backside decision table, the Stevens 9:00 opening, the night schedule and hoursKnown). Task 0 step 1 checks `merge-base --is-ancestor 42a1d9bc main` instead of f96400b0. Re-check every anchor in Task 0 step 3 against 42a1d9bc; line numbers moved.
2. `AI_SUMMARY_INPUT_VERSION` is already 5 on main (hours fix). This plan bumps it to 6 (owner decision 11 still applies).
3. Stevens now has hoursKnown true and opens at 9:00. At 00:05 the operating mode is PENDING_HOURS for every resort with known hours; the Review Focus 2 check stays valid. Test the 00:05 call on Stevens (known hours) and on Summit (unknown hours).
4. The lift area sentence on the new-day card comes from the existing sentence table through the existing method (owner decisions 21c, 22 and 23 of 2026-12-23): before the lift window the table gives yesterday only, for example "The backside (Mill Valley) was open yesterday.", or no sentence when yesterday is unknown. Task 12 must not add its own "was open yesterday" wording. It places the table's sentence right after the recap, and drops the separate end-of-card area sentence on the new-day card (owner decision 9).
5. Gates: run `npm test` and `npm run test:db` one after another, never in parallel (a database creation race was seen).
6. Owner rule 2026-12-23: reuse as much existing code as possible, never reinvent the wheel. Extend the existing after-midnight refresh, refresh policy, budget, cache entry, served-text writers (withLiftAreaServedText pattern), the lift area sentence table and its method, ops_daily history reads and the assessed-operations pattern. Before adding any function, type or file, search for an owner; each new one is listed in the report with the reason no existing one fits.

## Global Constraints

1. Repo: /Users/matheusgoncalves/CODE/GIT/is-stevens-open. Branch `feat/new-day-summary`, cut from `main` only after feat/lift-area-code-sentence (f96400b0) is merged (Task 0).
2. Never use single-character names in source, tests, scripts or snippets. `npm run check:names` must pass.
3. No `/**` comments in new code; use `//`. Never remove existing comments; update the ones this change makes wrong (operating-windows.ts:105-108, background-scheduler.ts:108-113).
4. No em or en dashes in code, comments, copy or docs.
5. Shared code names no resort and no provider. New names: `previousDayRecap`, `liftStatusUsualPostMinutes`, `newDay`, `morningAtBase`, `alertsAhead`, `announcedRoadClosure`, `isNewDaySummary`, `isNewDayCall`, `isDeferrableSummaryCall`. Booleans start with is, has, can or should.
6. No billed AI calls in tests: FakeClient (`fresh()`) only. Tests use only DATABASE_URL_TEST; this plan needs no DB test.
7. The AI never writes a clock time or an opening time. NUMBER_IN_PROSE and OPENING_TIME_IN_PROSE stay as they are. Only code-written served text carries "5:00 AM" and the posting time, and never a lift opening time.
8. Every Competing rule holds (engineering-rules.md). No new rule shares the stop or emptied allowance, the gap, the failed-facts entry, the freeze or a budget counter. Pair tests go in tests/services/ai-summary/refresh-rule-pairs.test.ts (Task 9).
9. Rule 8 of Competing rules: the one existing test whose expectation changes (tests/after-midnight-refresh.test.ts:727) names the rule it protected, owner decision 2026-12-21 ("One refresh after midnight ... No AI calls"), and the decision that replaces it for the Today summary (2026-12-23).
10. Every git command uses `git -C` with a literal absolute path. Every commit message ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
11. Copy is marked OWNER COPY until approved.

## Review Focus

1. **Quiet-hours exception scope.** It applies to Today only, inside 00:05 to 00:25 local, with nothing stored for the new local date. A second read at 00:06 serves the stored entry; a late timer at 00:30 makes no call. Tasks 3 and 9.
2. **Final mode at midnight.** A road closed at 00:05 gives a final call with `isDayOver` false (`isAfterClose` must read PENDING_HOURS, not OUTSIDE_HOURS). At 05:00 the same stopKey still calls once, because a new-day entry is not current from 05:00. Tasks 2 and 9.
3. **Whistler billing day.** America/Vancouver is UTC-7 all year (tzdata 2026e). From December, its 00:05 is 23:05 PT and bills the previous PT day; after 2027-03-14 it bills the same PT day. Tasks 3 and 9.
4. **Duplicate "not posted" text.** The safety caution "Lift status not posted yet. Check the resort before you go." already shows on AI cards (ResortConditionsAdvisor.ts:1555). The served next check line must not repeat it. Task 8.
5. **The posting time is never an opening time.** Only readings with Scheduled or on-hold lifts and none open become samples. Task 7.
6. **Whistler freezing level.** A missing freezing level makes `missingRequiredInputs` set `canCall` false, which blocks the midnight call. That fix is separate; this plan only tests that the block holds.

---

### Task 0: Preconditions

- [ ] **Step 1:** `git -C /Users/matheusgoncalves/CODE/GIT/is-stevens-open merge-base --is-ancestor f96400b0 main && echo ok`. Expected `ok`, else stop.
- [ ] **Step 2:** Create branch `feat/new-day-summary` from main in a worktree.
- [ ] **Step 3:** Re-check the anchors (verified on f96400b0):
   1. ai-summary-service.ts:62-64 and :201-204, :215-226, :284-286, :397-400
   2. refresh-policy.ts:10-21 and :48-56
   3. ai-summary-cache.ts:17-26 and :82-118
   4. operating-windows.ts:105-108 and :194-205
   5. lift-area-served-text.ts, served-advice.ts:21-25
   6. ai-summary-prompt.ts:216 and :658-701
   7. budget.ts:121-167
   8. assessed-operations.ts (pattern)
   9. resort-operational-status.ts:252-273
   10. advisor-cache-persistence.ts:23-26
   11. AdvisorDecisionEngine.ts:583-602

### Task 1: Summary clock helpers

**Files:**
1. Create `src/services/ai-summary/summary-clock.ts`
2. Modify `src/services/ai-summary/ai-summary-service.ts` (import, delete the local constant)
3. Test `tests/services/ai-summary/summary-clock.test.ts`

**Interfaces:**
1. `export const SUMMARY_DAY_START_MINUTES = 5 * 60;` (moved; owner 2026-12-20 comment moves with it)
2. `export function isBeforeSummaryDayStart(now: Date, timezone: string): boolean`
3. `export function isNewDaySummaryWindow(now: Date, scheduling: ResortSchedulingConfig | undefined): boolean`. It returns `isInAfterMidnightRefresh(now, scheduling)` (00:05 inclusive to 00:25 exclusive, false when the window opens at or before 00:05).

- [ ] **Step 1 (test first):** America/Los_Angeles on 2026-12-08: 00:04 false, 00:05 true, 00:24 true, 00:25 false, 04:59 false. `isBeforeSummaryDayStart` is true at 04:59 and false at 05:00. Same checks on 2027-03-14 (00:05 PST is 08:05Z) and 2027-11-07 (00:05 PDT is 07:05Z). America/Vancouver: 2026-12-24T07:05Z true (00:05 local, 23:05 PT).
- [ ] **Step 2:** Implement. Run `npm test -- tests/services/ai-summary/summary-clock.test.ts`. Expected PASS.
- [ ] **Step 3:** Commit `feat(ai-summary): summary clock helpers for the new-day call`.

### Task 2: Refresh policy and cache entry

**Files:**
1. Modify `src/services/ai-summary/refresh-policy.ts` and `src/services/ai-summary/ai-summary-cache.ts`
2. Test `tests/services/ai-summary/refresh-policy.test.ts` and `tests/services/ai-summary/ai-summary-cache.test.ts`

**Interfaces:**
1. `LastKnownGoodEntry.isNewDaySummary?: true` (written by the new-day call; current only before the summary day start).
2. `RefreshInputs.isNewDayPhase: boolean` (Today before SUMMARY_DAY_START_MINUTES; false for Tomorrow).
3. In `isCurrent`, right after the version check: `if (entry.isNewDaySummary === true && !inputs.isNewDayPhase) return false;`
4. `isRestorableEntry` accepts `isNewDaySummary` undefined or `true`. `restoreLastKnownGoodFromHistory` copies it.

- [ ] **Step 1 (tests first):**
   1. A new-day entry, same facts, `isNewDayPhase` true gives `serve` with why `current`.
   2. Same entry, `isNewDayPhase` false: `call` with `gapBypass` null and `servable` equal to the entry.
   3. Final mode, new-day entry with the same stopKey at 05:00: `call` with `gapBypass` null.
   4. `isCallBlocked` true at 05:00 gives `serve` with why `blocked` (the season gate at 05:00 keeps it showing).
   5. An entry without the flag behaves exactly as before. Existing tests are unchanged.
   6. Cache: the flag round-trips through `putState` and restore, and `isNewDaySummary: "yes"` is rejected.
- [ ] **Step 2:** Implement and pass `isNewDayPhase: false` from every existing caller and test helper. Run `npm test -- tests/services/ai-summary/refresh-policy.test.ts tests/services/ai-summary/ai-summary-cache.test.ts`.
- [ ] **Step 3:** Commit `feat(ai-summary): a new-day summary is current only before the summary day start`.

### Task 3: Budget option for a deferrable call

**Files:**
1. Modify `src/services/status-decider/budget.ts`
2. Test `tests/services/status-decider/budget.test.ts`

**Interfaces:**
1. `budgetAllows(spender, resortKey, worstCaseUsd, now, opts: { isRefreshOfServableSummary?: boolean; isDeferrableSummaryCall?: boolean } = {})`
2. `findRefusal` trims at `monthly_80` when either flag is true. A comment says a deferrable call is one the card had no summary for before (owner question 4).

- [ ] **Step 1 (tests first):** At 80 percent of the month a deferrable summary call is refused with `monthly_80`; at 79 percent it is allowed. The daily summary cap refuses it like any summary call. Decider calls are unaffected.
- [ ] **Step 2:** Implement. Run `npm test -- tests/services/status-decider/budget.test.ts`.
- [ ] **Step 3:** Commit `feat(budget): a deferrable summary call is trimmed at 80 percent of the month`.

### Task 4: Service gating for the new-day call

**Files:**
1. Modify `src/services/ai-summary/ai-summary-service.ts`
2. Modify `tests/after-midnight-refresh.test.ts` (one test, rule 8)
3. Create `tests/services/ai-summary/ai-summary-new-day.test.ts`

**Interfaces (in `runSummary`):**
1. `const isNewDayPhase = scenario === "today" && isBeforeSummaryDayStart(now, tz);`
2. `const storedEntry = getLastKnownGood(resortKey, scenario, tz, now);` (read once, passed to `decideRefresh`)
3. `const isNewDayCall = isNewDayPhase && isNewDaySummaryWindow(now, scheduling) && storedEntry === null;`
4. `const isClockBlocked = !isInActiveWindow(now, scheduling) || localMinutes < SUMMARY_DAY_START_MINUTES;`
5. `isCallBlocked = isAiSummaryOff || (isClockBlocked && !isNewDayCall) || !isSeasonOpenForAI(context, resortKey) || isClosedGateBlocking`
6. `buildAISummaryInput(..., { ..., isNewDay: isNewDayCall })` (Task 5)
7. `setLastKnownGood` adds `...(isNewDayCall ? { isNewDaySummary: true as const } : {})`
8. Budget: `isRefreshOfServableSummary = refresh.servable !== null && !isStopExplanationPending && refresh.servable.isNewDaySummary !== true` and `isDeferrableSummaryCall: isNewDayCall`.
9. `ResultLogDetails.isNewDayCall?: true` is logged on success and failure, so the first night's cost can be read.

- [ ] **Step 1 (tests first), ai-summary-new-day.test.ts, Pacific on 2026-12-08 unless stated:**
   1. 00:05 Today with nothing stored makes 1 provider call. The user message contains `<new_day>`, and the stored entry has `isNewDaySummary` true.
   2. 00:06 with the same facts makes no call (current). 00:10 with changed facts serves the entry, no call (blocked).
   3. 00:05 Tomorrow returns null, no call.
   4. 00:04, 00:25 and 02:00 make no call.
   5. 05:00 makes exactly one call (normal, the gap from 00:05 passed); 05:10 is current.
   6. Provider error at 00:05 returns null. 00:10 and 03:00 make no call; 05:00 calls.
   7. Daily summary cap reached at 00:05: null, and `getLastFailedAttempt` is null. 05:00 calls.
   8. `AI_SUMMARY_ENABLED=false`: no call at 00:05.
   9. Season closed (`isSeasonOpenForAI` false): no call. Bounded closed-resort gate: no call. Missing required input (`canCall` false): no call.
   10. Road closed at 00:05: one final call, and the stored `stopKey` has `isDayOver` false.
   11. Monthly spend at 80 percent: 00:05 is refused (`monthly_80`). With a stored new-day entry, 05:00 is still allowed.
   12. Whistler at 2026-12-24T07:05Z: one call. `aiBudgetHealth(2026-12-24T07:30Z).dayUsd > 0`, and `aiBudgetHealth(2026-12-24T08:05Z).dayUsd === 0`, so it billed PT day 2026-12-23.
   13. The in-flight guard: two parallel Today runs at 00:05 make one provider call.
- [ ] **Step 2:** Change after-midnight-refresh.test.ts:727. Rename it "Today calls once at 00:05 for the new day; Tomorrow and the billed decider and commute still never call at night". Comment: "Replaces the Today part of owner decision 2026-12-21 ('One refresh after midnight ... No AI calls') with owner decision 2026-12-23 (new-day Today summary)." Assert that Today at 00:06 calls once, Tomorrow at 00:06 returns null, and lines 406-407 are unchanged.
- [ ] **Step 3:** Implement. Run `npm test -- tests/services/ai-summary/ai-summary-new-day.test.ts tests/after-midnight-refresh.test.ts tests/services/ai-summary/ai-summary-refresh.test.ts`.
- [ ] **Step 4:** Commit `feat(ai-summary): one Today call at 00:05 for the new day`.

### Task 5: New-day AI input, guidance and input version

**Files:**
1. Modify `src/services/ai-summary/ai-summary-types.ts`, `src/services/ai-summary/ai-summary-prompt.ts`, `src/services/ai-summary/decision-facts.ts`
2. Modify `src/services/alerts/types.ts`, `src/services/alerts/service.ts` (`startsAt`)
3. Modify `src/services/weather/service.ts` (`morningAtBase`)
4. Modify `src/advisor/closure-context.ts` (`buildAnnouncedRoadClosure`), `src/advisor/AdvisorTypes.ts`, `src/advisor/AdvisorContextBuilder.ts`
5. Test `tests/services/ai-summary/ai-summary-prompt.test.ts`, `tests/services/ai-summary/ai-summary-cache.test.ts` (hash), plus alerts and weather unit tests

**Interfaces:**
1. `alertWindows` items gain `startsAt: Date | null` (onset, then effective; invalid gives null).
2. `AdvisorContext.morningAtBase?: { precipitation: "snow" | "rain" | "mixed" | "none"; temperature: "below_freezing" | "near_freezing" | "above_freezing" | null }`. It is built in the weather service from today's base `detailsByDateAndElevation`: the latest expanded `tHHMM` column at or before the day's lift window start, else the summary `am` column. Near freezing uses `advisorRulesConfig.getNearFreezingBandC()`. Absent when there are no details.
3. `AdvisorContext.announcedRoadClosure?: { cause: "avalanche_control" | "planned_work"; startsAt: Date; endsAt: Date | null }` from `buildAnnouncedRoadClosure(assessment, now)`: the earliest `roadClosed` alert in `relevantActiveAlerts` with `startTime > now` and a planned cause (`classifyClosureCause`).
4. `export interface NewDayFact { morningAtBase?: ...; alertsAhead?: Array<{ event: string; startWhen: string }>; announcedRoadClosure?: { cause: "avalanche_control" | "planned_work"; startWhen: string; endWhen?: string } }`. Day words come from `relativeTimeWords`.
5. `AISummaryInput.newDay?: NewDayFact`, present only when `opts.isNewDay` is true (an empty object is still present, so the guidance applies).
6. `buildAISummaryInput(..., opts: { ...; isNewDay?: boolean })`. With `isNewDay`, `operatedYesterday` is left out (closed stays false as now).
7. `export function newDayGuidance(input: AISummaryInput): string | null` gives a `<new_day>` block in `buildUserMessage`, before `<final_verdict>`. OWNER COPY: "newDay: it is just after midnight and this card is for the day that just began; readers check before bed or early. Cover snow overnight so far and through the morning, rain or snow at the base at opening (newDay.morningAtBase), how cold, windy or foggy it looks at opening, the pass right now, and any alert or announced road closure with its start in the day words given. The app states yesterday's lift operations, lift areas and when to check again itself: never mention them, never give a time, never say whether or when the resort or its lifts open."
8. `AI_SUMMARY_INPUT_VERSION = 5` with the comment line "5: the new-day Today summary (2026-12-23): the new-day block and its guidance."

- [ ] **Step 1:** Check that a closure alert with a later `startTime` reaches `relevantActiveAlerts` (road-alert-assessor.ts:~118). If it does not, drop `announcedRoadClosure` from this task and note it in the commit. No new fetch.
- [ ] **Step 2 (tests first):**
   1. With `isNewDay` false the input and its facts hash are byte-identical to before for every existing fixture.
   2. With `isNewDay` true: `newDay` is present, `<new_day>` is in the message, and `operatedYesterday` is absent.
   3. `alertsAhead` lists only alerts with `startsAt` after the evaluation time, with day words (for example "later tonight").
   4. `morningAtBase` gives "rain" for liquid with no snow, "snow" for snow at or below freezing, "mixed" for both.
   5. Size bound: the new-day message minus the same message without it is under 1,500 characters.
   6. The system prompt is unchanged (`buildSystemPrompt()` equals its pre-change snapshot).
- [ ] **Step 3:** Implement. Run `npm test -- tests/services/ai-summary/ai-summary-prompt.test.ts tests/services/ai-summary/ai-summary-cache.test.ts`, plus the alerts and weather tests touched.
- [ ] **Step 4:** Commit `feat(ai-summary): new-day input block, guidance and input version 5`.

### Task 6: Previous-day recap (every resort)

**Files:**
1. Modify `src/history/views.ts` (`opsView.ranOn`)
2. Create `src/domain/open-share.ts` (extracted from `classifyOpenShare`)
3. Modify `src/advisor/AdvisorDecisionEngine.ts` (use it, no behaviour change)
4. Create `src/services/resort-operations/previous-day-recap.ts`
5. Modify `src/services/resort-operations/service.ts`, `types.ts`, `src/advisor/AdvisorContextBuilder.ts`, `AdvisorTypes.ts`
6. Test `tests/history/views.test.ts`, `tests/services/resort-operations/previous-day-recap.test.ts`, `tests/advisor/open-share.test.ts`

**Interfaces:**
1. `opsView.ranOn(resortKey: string, localDate: string): "ran" | "did_not_run" | "unknown"`. A coverage "none" day or a missing row is "unknown".
2. `export type OpenShareBand = "full" | "partial" | "limited" | "unknown"`; `export function openShareBand(terrainPercent: number | undefined | null, liftsOpen: number, liftsTotal: number): OpenShareBand`. Thresholds stay as in AdvisorDecisionEngine.ts:583-602 (terrain 60 and 25; lift share 0.6 and 0.3).
3. `export interface PreviousDayRecap { liftsRan: "ran" | "did_not_run" | "unknown"; openShare?: Exclude<OpenShareBand, "unknown"> }`
4. `export function resolvePreviousDayRecap(resortKey: string, now: Date, timezone: string, liftsTotal: number | undefined): PreviousDayRecap`. "ran" if the tracker's yesterday run, `opsView.ranOn` or `wasAssessedOpenOn(yesterday)` says so. "did_not_run" only when `opsView.ranOn` says so and neither other source shows a run. `openShare` comes from yesterday's `maxTerrainPct` and `peakLiftsOpen`, only with "ran".
5. Resort operations contract: `previousDayRecap?: PreviousDayRecap`, Today only, present only while `beforeLiftsPostBasis` is set.

- [ ] **Step 1 (tests first):**
   1. The engine's ops profile is unchanged for terrain 59, 60, 24, 25 and for lift ratios 0.29, 0.3, 0.59, 0.6.
   2. A tracker run without a history row gives "ran"; assessed open without a run gives "ran" with no `openShare`.
   3. Known history with no run and no tracker run gives "did_not_run"; a coverage "none" day gives "unknown".
   4. An ignored lift feed with assessed open gives "ran"; with nothing gives "unknown".
   5. At 23:59 local the recap reads the day before that day, not the current day.
- [ ] **Step 2:** Implement. Run the three tests and `npm test -- tests/advisor`.
- [ ] **Step 3:** Commit `feat(operations): previous-day recap from history, tracker and assessed days`.

### Task 7: Lift status posting store (DROPPED, owner decision 8)

**Files:**
1. Create `src/services/resort-operations/lift-status-posting.ts`
2. Modify `src/services/resort-operations/resort-operational-status.ts` (note from `recordEffectiveLiftObservation`), `service.ts`, `types.ts`
3. Test `tests/services/resort-operations/lift-status-posting.test.ts`

**Interfaces (pattern of assessed-operations.ts):**
1. app_state key prefix `lift_status_posted:`. `LIFT_STATUS_POSTING_DAYS_KEPT = 14`, `LIFT_STATUS_POSTING_MIN_SAMPLES = 3`, `LIFT_STATUS_POSTING_ROUND_MINUTES = 15`.
2. `export interface LiftStatusPostingDay { date: string; postedMinutes: number; notedAt: string }`
3. `export function noteLiftStatusReading(resortKey: string, now: Date, timezone: string, reading: { liftsOpen: number; liftsOnHold: number; liftsScheduled: number }): void`. A posting is noted once per local day, on the first reading with Scheduled or on-hold lifts and none open, after an earlier reading the same day with none listed. It skips ignored feeds and feed errors.
4. `export function liftStatusUsualPostMinutes(resortKey: string, now: Date, timezone: string): number | null`. It is the median of the kept days before today, rounded to 15 minutes, or null under 3 samples.
5. A boot seeder restores the store. Contract: `liftStatusUsualPostMinutes?: number`, Today only, while `beforeLiftsPostBasis` is set.

- [ ] **Step 1 (tests first):**
   1. Readings at 00:05 (none), 06:40 (Scheduled 4) and 07:00 (Scheduled 6) note 400 once.
   2. A first reading with lifts open (straight to open) is never noted.
   3. An open reading kept overnight with no "none" reading before it is not noted.
   4. Postings at 400, 410 and 460 give 405 (6:45 AM). Two samples give null.
   5. Restore after a restart keeps the days. A malformed day is skipped with a warning that names no data.
- [ ] **Step 2:** Implement. Run `npm test -- tests/services/resort-operations/lift-status-posting.test.ts`.
- [ ] **Step 3:** Commit `feat(operations): remember when lift status posts each morning`.

### Task 8: New-day info and served text

**Files:**
1. Create `src/advisor/new-day-info.ts` and `src/advisor/new-day-served-text.ts`
2. Modify `src/advisor/ResortConditionsAdvisor.ts` (`evaluateAdvisor` adds `newDayInfo`, like `liftAreaInfo`), `src/advisor/AdvisorTypes.ts`, `src/advisor/served-advice.ts`, `src/advisor/advisor-result-shape.ts`, `src/advisor/advisor-cache-persistence.ts`
3. Test `tests/advisor/new-day-served-text.test.ts`, `tests/advisor/advisor-cache-restore.test.ts`

**Interfaces:**
1. `export interface NewDayInfo { previousDayRecap: PreviousDayRecap; summaryUpdateMinutes: number; liftStatusUsualPostMinutes: number | null }`
2. `export function buildNewDayInfo(context: AdvisorContext): NewDayInfo | null`. It is non-null only for Today, before SUMMARY_DAY_START_MINUTES, with `beforeLiftsPostBasis` set.
3. `export function withNewDayServedText(result: AdvisorResult, day: ServedAdviceDay): AdvisorResult`. It returns a copy; the cached result never changes. It acts only on Today with an AI narrative and `newDayInfo`. Narrative order: recap sentence, AI text, area sentence (already added), next check sentence.
4. `served-advice.ts`: `withNewDayServedText(withLiftAreaServedText(cached, day, getLiftAreas(resortKey)), day)`
5. OWNER COPY:
   1. "full": "Lifts ran yesterday, with most terrain open."; "partial": "... some terrain open."; "limited": "... little terrain open."; no band: "Lifts ran yesterday."
   2. "Lifts did not run yesterday."; unknown adds nothing.
   3. "Next update by 5:00 AM; lift status usually posts around 7:15 AM." Without a usual time: "Next update by 5:00 AM." Times come from `formatMinutesAsTime`.
6. `ADVISOR_RECORD_SCHEMA_VERSION = 4` ("4: newDayInfo added to AdvisorResult."), and `newDayInfo` is added to the known result fields.

- [ ] **Step 1 (tests first):**
   1. Stevens Today at 00:05 serves: "Lifts ran yesterday, with most terrain open. <AI text> The backside (Mill Valley) is not open yet. Next update by 5:00 AM; lift status usually posts around 7:15 AM."
   2. A resort without areas gets the same lines without the area sentence.
   3. No served line contains "Lift status not posted yet" (the safety caution owns it), "opens" or "open at".
   4. Tomorrow is unchanged. Today at 05:00 has no `newDayInfo` and no line.
   5. With no AI narrative the result is unchanged.
   6. Reading Today then Tomorrow, and Tomorrow then Today, gives identical results and no provider call.
   7. A record of schema 3 is skipped on restore; schema 4 with `newDayInfo` restores.
- [ ] **Step 2:** Implement. Run `npm test -- tests/advisor`.
- [ ] **Step 3:** Commit `feat(advisor): code writes the yesterday recap and the next check time on the new-day card`.

### Task 9: Rule pair tests

**Files:**
1. Modify `tests/services/ai-summary/refresh-rule-pairs.test.ts` (new section "new-day call", service level like `runServicePairs`, plus a `decideRefresh` table)

Each pair runs in both orders where the order can differ, and Step 2 breaks the rule on purpose.
- [ ] **Step 1:** Add the pairs:
   1. Never above the engine. The verdict drops before 00:05 (call under the new verdict) or after it (blocked; the entry hides when it is above the engine; nothing calls before 05:00).
   2. Emptied-card allowance. Used at 23:20 the day before, it does not hold the 00:05 call. After the 00:05 call, a verdict drop at 05:10 still has its skip free.
   3. Stop allowance. A road closing at 23:10 the day before does not hold the 00:05 final call. A road closing at 00:15 is blocked until 05:00, where it calls with `gapBypass` null and the stop skip stays free.
   4. 30 minute gap. A failed attempt at 23:29 the day before does not hold 00:05 (attempts are per local date), and the 00:05 call never holds 05:00.
   5. Daily cap. Pacific bills the new PT day. Whistler bills the old PT day in December and the same day in July 2027. A refusal records no failed attempt and 05:00 calls.
   6. Monthly 80 percent. 00:05 is refused; the 05:00 rewrite of a new-day entry is not.
   7. 20:00 freeze. The day before's frozen entry is gone at midnight, and the 00:05 call is never "frozen".
   8. Pre-open cap. At 00:05 the allowed decisions stop at PROBABLY_YES and the safety caution is present.
   9. Season gate. Closed season: no call at 00:05 or 05:00.
   10. Closed-resort gate. Bounded closed: no call. A stated closure that is a hard stop: one final call.
   11. Hard stop at midnight. Final at 00:05 with `isDayOver` false; same stopKey at 05:00 calls once.
   12. Input version. An older-version new-day entry at 00:10 is served (blocked) and rewritten at 05:00 by one call.
   13. 05:00 first call. After success, failure or budget refusal at 00:05, 05:00 calls exactly once.
   14. Restart. With the 00:05 entry restored at 02:00: no call before 05:00. With nothing stored at 00:10: one call. At 02:00: none.
   15. Lift area change. A backside change between 00:05 and 05:00 makes no call.
   16. Both card read orders. One provider call, for Today.
   17. DST nights 2027-03-14 and 2027-11-07 for Pacific, and Whistler on 2026-12-24: one call at 00:05 local each.
- [ ] **Step 2:** Prove three pairs can fail. Remove `storedEntry === null` (pair 1 fails with a second call at 00:10). Remove the `isNewDaySummary` check in `isCurrent` (pair 13 fails, no 05:00 call). Set `gapBypass` to "emptied" for the new-day call (pair 2 fails). Revert each.
- [ ] **Step 3:** Run `npm test -- tests/services/ai-summary/refresh-rule-pairs.test.ts`. Expected `refresh-rule-pairs tests passed (N pairs)`.
- [ ] **Step 4:** Commit `test(ai-summary): pair the new-day call with every refresh rule`.

### Task 10: Docs, comments, cost check

**Files:**
1. Modify `src/services/ai-summary/docs/fetching-and-caching.md` (gate chain: quiet hours and day start exceptions; Layer 3 `isNewDaySummary`; timeline at 12:00 AM and 12:05 AM; cost control)
2. Modify `src/scheduling/operating-windows.ts:105-108` and `src/scheduling/background-scheduler.ts:108-113` comments ("No AI calls" now reads "no AI call except the new-day Today summary (owner 2026-12-23)")

- [ ] **Step 1:** Update the docs and comments. Cost table, Haiku 5.5 at $0.10 and $0.50 per million tokens, token sizes from docs/ai/02-cost-model.md section 3 (system and schema S 2,500; variable U 1,500 plus about 250 for the new-day block; output O 800):
   1. A cache write call costs $0.00089 and a cache read call $0.00060.
   2. One night: Pacific at 00:05 PT, 1 write and 4 reads, $0.00329; Whistler alone, $0.00089. Total $0.0042, $0.0048 with 15 percent retries, about $0.14 per month.
   3. Worst case, every call a write plus one retry: 12 × $0.00089 = $0.0107 per night, $0.32 per month.
   4. One-off version 5 rewrite: about $0.01.
   5. Tomorrow at midnight, if approved: about the same again.
- [ ] **Step 2:** Full gate: `npm run check:names && npm run type-check && npm run lint && npm test`.
- [ ] **Step 3:** After deploy, read the first night's `[ai-summary]` provider_call lines (`usage`, `estimatedCostUsd`, `isNewDayCall`) and record the measured cost in the doc.
- [ ] **Step 4:** Commit `docs(ai-summary): the new-day call in the gate chain, timeline and cost`.

### Task 11 (owner question 9): Backfill posting history (DROPPED, owner decision 8)

**Files:**
1. Create `scripts/backfill-lift-status-posting.ts`. It is owner-run, reads ops_observations (`lifts_open`, `lifts_on_hold`, `lifts_scheduled`, `observed_at`) for the last 14 local days, and writes the store through the recorder. It has a dry run by default and is tested on DATABASE_URL_TEST only.

### Task 12 (owner question 11): Lift area yesterday sentence (IN, see owner decision 9)

**Files:**
1. Modify `src/advisor/new-day-served-text.ts`. For each configured `NamedLiftArea`, yesterday's ops_daily `liftNamesRan` decides "was open yesterday" when it contains any of the area's `liftNames`, "was closed yesterday" when the day is known and contains none, and nothing when the day is unknown. OWNER COPY.

## Open owner questions (answered 2026-12-23, see Owner decisions)

The same 13 questions as at the top of this report, with the same recommendations.

### Critical Files for Implementation
1. /Users/matheusgoncalves/CODE/GIT/is-stevens-open-areasentence/src/services/ai-summary/ai-summary-service.ts
2. /Users/matheusgoncalves/CODE/GIT/is-stevens-open-areasentence/src/services/ai-summary/refresh-policy.ts
3. /Users/matheusgoncalves/CODE/GIT/is-stevens-open-areasentence/src/services/ai-summary/ai-summary-prompt.ts
4. /Users/matheusgoncalves/CODE/GIT/is-stevens-open-areasentence/src/advisor/served-advice.ts
5. /Users/matheusgoncalves/CODE/GIT/is-stevens-open-areasentence/tests/services/ai-summary/refresh-rule-pairs.test.ts