# AI Summary Refresh Rule Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task by task. Each task is TDD: failing test, run, implement, run, commit.

**Goal:** Every resort and scenario always shows an AI summary while one exists that matches the rules verdict. A new call happens at any time in the active window when a material fact changes, or when hard stop reasons change. Calls are at least 30 minutes apart per resort+scenario, stay inside the $0.15 daily summary cap, and only happen while the season is open. Hard stops and closed-for-the-day get one explaining summary that never changes the verdict.

**Architecture:** A new pure module `refresh-policy.ts` makes every serve, call or none decision. It works from a summary mode (`bounded`, `final`, `none`, resolved in `ai-gating.ts`), the stored last known good entry (which now records the `stopKey` it explains), the facts hash and material key, and the last failed attempt. `generateSummary` loses the fixed slots. On every path that makes no call (gap, freeze, quiet hours, season gate, closed-resort gate, budget refusal, provider or validation failure) it returns the servable stored output instead of null. A final verdict is enforced by sending a single-value `aiDecision` enum (the engine verdict). The UI renders `aiDecision` as the verdict (`src/helpers/ui-advisor/advisor-display.ts`), so the stored output must carry the engine verdict anyway.

**Tech Stack:** TypeScript (strict), Node assert test scripts run by `scripts/run-tests.ts` (`npm test`), `tsc -p tsconfig.typecheck.json` (`npm run type-check`), `npm run check:names`, mocked Anthropic provider (`FakeClient`, `setProviderClientForTesting`).

**Spec:** Owner decisions 2026-12-19 (listed in Global Constraints)

**Worktree:** `/Users/matheusgoncalves/CODE/GIT/is-stevens-open-summary` (branch `feat/ai-summary-refresh`, at `4eee407d`, same commit as prod `main`). All paths below are relative to it. All commands run from it.

## Global Constraints

- D1: Rule of thumb: always show a summary. Facts unchanged: serve the stored summary.
- D2: On a material fact change, a new call may happen at any time inside the active window (no fixed slots). Minimum gap per resort+scenario since that summary's previous call: 30 minutes (`MIN_CALL_GAP_MS = 30 * 60 * 1000`). Inside the gap, or when the budget refuses, serve the stored summary (never hide it). `SUMMARY_DAILY_CAP_USD = 0.15` stays.
- D3: `computeMaterialKey` no longer contains `snow24h`, `forecastPrecipType` or `rainDominant`. They stay in `AISummaryInput` and in `computeDecisionFactsHash`. Reason: the hash is exact dedup only, and hash equality already implies key equality, so keeping them adds no call. It also keeps every persisted `factsHash` valid across the deploy.
- D4: No batching of several resorts into one call.
- D5: Calls only while the season is open: `getSeasonOverrideValue(resortKey) === "OPEN_FOR_SEASON"`, OR `context.resortInSeasonEvidence === true`, OR a pre-season opening day the resort states for today or tomorrow. That opening day comes from the provider-normalized `operationsClosure.reopensOn` (kind `PRE_SEASON`), read before resolution as the new `statedSeasonOpeningOn`. No text parsing in the summary layer.
- D6: Today after lifts close (`isAfterClose`, reason `OUTSIDE_HOURS`/`FORCED_CLOSED` or DayStatus `afterClose`): one recap call ("how the day went"), served on Today for the rest of the local day.
- D7: Hard stops (`classifyAIGate` final with a non-null `ruleId`): one call explaining the stop reasons (plus how the day went if lifts ran). `allowedDecisions = [engine verdict]`. `aiAgreesWithDecision` is forced to `true` and `aiConfidence` to the engine confidence. A new call happens only when `stopKey` changes, respecting the 30 minute gap, except D7a.
- D7a (owner 2026-12-19): when the stop state changes (a stop starts, clears, or its key changes) and nothing stored is servable, the call skips the 30 minute gap. A failed call since the stored entry still restarts the gap, so a failing provider cannot loop.
- D7b (owner 2026-12-19): the stop summary shows on both tabs, each about its own day. On a final verdict the modal shows the AI reasons and support text (engine safety cautions still first, verdict and confidence the engine's); no UI change.
- D8: The 20:00 today freeze (`TODAY_EVENING_FREEZE_MINUTES = 1200`) and quiet hours (`isInActiveWindow`) stay. They block refresh calls but serve the stored summary. During the freeze, a today tile with nothing servable may still make one call (existing cold-start precedent).
- Never single-character identifiers (lambdas, loops, catch, generics, tests). Unused params use `_name`.
- No em or en dashes anywhere in code, comments or docs.
- No `/** */` JSDoc in new code; use `//` comments. Never remove existing comments unless their code is removed. Otherwise update them.
- No provider or resort names in shared code (`src/services/ai-summary/**`, `src/advisor/**`).
- Strict TS, no `any`.
- Tests: no billed AI calls (always `setProviderClientForTesting(new FakeClient())`). Each test file sets `AI_SUMMARY_ENABLED`, `ANTHROPIC_API_KEY`, `AI_SUMMARY_SHADOW_MODE` before imports, like `tests/services/ai-summary/ai-summary-service.test.ts`.
- Every commit message ends with a second paragraph: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **A stored summary that contradicts the engine verdict gets served.** Examples: the pre-stop GO during a road closure, or the stop's STAY after the road reopens. The UI shows `aiDecision` as the verdict, so this silently overrides a hard stop. Tests: Task 5 `isServable`/`decideRefresh` final and bounded matrix. Task 8 "road stop transition" asserts the pre-stop GO is never served: the stop start at 08:20 and the stop clear at 09:05 each call at once (D7a) and serve the new verdict.
2. **The gap is measured wrongly.** Risks: wall clock instead of `context.evaluationTime`, failed attempts ignored, or `>` vs `>=` at exactly 30 minutes. Any of these lets calls land inside 30 minutes, or blocks them forever. Tests: Task 5 boundary (29 min serves, 30 min calls, failure inside gap blocks). Task 6 storm-day sequence (11:20 serves, 11:30 calls). Updated F2(3).
3. **A no-call path still returns null while a servable summary exists.** Paths: freeze, quiet hours, budget refusal, provider failure, failed facts, closed-resort gate, missing inputs. This is the 2026-12-19 bug class. Test: Task 6 "stored summary survives every no-call path".
4. **`stopKey` is lost on warm restore, or not stored on success.** After a restart, every hard-stop or day-over summary would then look stale and re-bill each restart and refresh. Tests: Task 2 restore round trip. Task 8 "the recap serves for the rest of the day" (23:00 no call).
5. **The stated opening day is lost on opening day.** `resolveActiveClosure` drops a closure once `reopensOn <= today`. If the gate reads only the resolved closure, the season gate closes on the day the resort opens. Tests: Task 3 normalization (`operationsClosure === null` but `statedSeasonOpeningOn === "2026-12-09"`) and the gate date window.

### Task 1: Material key drops the 24h snow band, forecast precip type and rain flag

**Files:**
- Modify: `src/services/ai-summary/decision-facts.ts`
- Test: `tests/services/ai-summary/ai-summary-cache.test.ts`

**Interfaces:**
- Consumes: `computeMaterialKey(input: AISummaryInput): string`, `computeDecisionFactsHash(input: AISummaryInput): string`
- Produces: same signatures. The key no longer has the `snow24h`, `forecastPrecipType` or `rainDominant` members. `snowTier` is deleted (it becomes unused under `noUnusedLocals`).

- [ ] **Step 1: Failing test.** Append after the "material key ignores forecast temperature" test:
```ts
test("material key ignores the 24h snow band, forecast precip type and rain flag (owner 2026-12-19)", () => {
  const base = makeInput();
  const baseMaterialKey = computeMaterialKey(base);
  const stormShift = clone(base, (mutableInput) => {
    mutableInput.snow.recentSnowfall24hIn = 0.5;
    mutableInput.weather.forecastPrecipType = "RAIN";
    mutableInput.flags.rainDominant = true;
  });
  assert(baseMaterialKey === computeMaterialKey(stormShift), "snow band, precip type and rain flag are not material");
  assert(computeDecisionFactsHash(base) !== computeDecisionFactsHash(stormShift), "the facts hash still tracks them");
  for (const removedField of ["snow24h", "forecastPrecipType", "rainDominant"]) {
    assert(!baseMaterialKey.includes(removedField), `${removedField} gone from the key`);
  }
});
```
- [ ] **Step 2: Run** `npm test -- tests/services/ai-summary/ai-summary-cache.test.ts`. Expected FAIL: `FAIL: snow band, precip type and rain flag are not material`.
- [ ] **Step 3: Implement.** In `computeMaterialKey`, delete the three members `snow24h`, `forecastPrecipType` and `rainDominant`. Delete `snowTier`. Update the file header comment to: "the material key is coarser still and decides whether a stored verdict is stale (owner decision 2026-12-19: the 24h snow band, forecast precip type and rain flag stay in the input and the hash, but never trigger a call)".
- [ ] **Step 4: Run** the same command. Expected PASS. Also run `npm test -- tests/day-status/wiring.test.ts tests/history/alert-lifecycle.test.ts tests/services/ai-summary/ai-summary-prompt.test.ts`. Expected PASS.
- [ ] **Step 5: Commit** `git -C /Users/matheusgoncalves/CODE/GIT/is-stevens-open-summary add src/services/ai-summary/decision-facts.ts tests/services/ai-summary/ai-summary-cache.test.ts && git -C /Users/matheusgoncalves/CODE/GIT/is-stevens-open-summary commit -m "feat(ai-summary): snow band, precip type and rain flag no longer trigger a summary call" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"`

### Task 2: Stored entries remember the stop they explain

**Files:**
- Modify: `src/services/ai-summary/ai-summary-cache.ts`
- Test: `tests/services/ai-summary/ai-summary-cache.test.ts`

**Interfaces:**
- Produces: `LastKnownGoodEntry.stopKey?: string` (a field comment says final verdict entries only, see `computeStopKey`). `setLastKnownGood` is unchanged and accepts it through `Omit<LastKnownGoodEntry, "localDate" | "at">`.

- [ ] **Step 1: Failing test.** Add imports: `restoreLastKnownGoodFromHistory` (cache), and `seedHistoryViews, _resetHistoryViewsForTests` from `../../../src/history/views`. Then:
```ts
test("stopKey survives set and warm restore; a malformed stopKey is not restored", () => {
  clearLastKnownGood();
  const day1 = new Date("2026-12-08T20:00:00Z");
  setLastKnownGood("stevens", "today", { output: makeOutput({ aiDecision: "STAY" }), factsHash: "f", materialKey: "m", stopKey: "stop-a" }, TZ, day1);
  assert(getLastKnownGood("stevens", "today", TZ, day1)?.stopKey === "stop-a", "live entry keeps stopKey");
  clearLastKnownGood();
  const persisted = { output: makeOutput(), factsHash: "f", materialKey: "m", localDate: "2026-12-08", at: day1.getTime() };
  seedHistoryViews({ opsDaily: [], alertLifecycles: [], openOutages: [], lastHashes: {}, coverageStart: {}, state: {
    "ai:stevens:today": { ...persisted, stopKey: "stop-a" },
    "ai:stevens:tomorrow": { ...persisted, stopKey: 7 },
  } }, day1);
  assert(restoreLastKnownGoodFromHistory() === 1, "only the well-formed entry restores");
  assert(getLastKnownGood("stevens", "today", TZ, day1)?.stopKey === "stop-a", "restored entry keeps stopKey");
  _resetHistoryViewsForTests();
});
```
- [ ] **Step 2: Run** `npm test -- tests/services/ai-summary/ai-summary-cache.test.ts`. Expected FAIL: type error on `stopKey`, or `FAIL: only the well-formed entry restores`.
- [ ] **Step 3: Implement.** Add the `stopKey?: string` field to `LastKnownGoodEntry`. In `isRestorableEntry`, add `(candidateEntry.stopKey === undefined || typeof candidateEntry.stopKey === "string")`. In `restoreLastKnownGoodFromHistory`, destructure `stopKey` and store `...(stopKey !== undefined ? { stopKey } : {})`.
- [ ] **Step 4: Run** the same command. Expected PASS.
- [ ] **Step 5: Commit** `git -C /Users/matheusgoncalves/CODE/GIT/is-stevens-open-summary add src/services/ai-summary/ai-summary-cache.ts tests/services/ai-summary/ai-summary-cache.test.ts && git -C /Users/matheusgoncalves/CODE/GIT/is-stevens-open-summary commit -m "feat(ai-summary): last known good records the stop key it explains" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"`

### Task 3: Season gate with the resort's stated opening day

Preflight ruling: the Step 5 `git add` list also includes any test files fixed in Step 4.

**Files:**
- Modify: `src/services/resort-operations/types.ts`, `src/services/resort-operations/service.ts`, `src/advisor/AdvisorTypes.ts`, `src/advisor/AdvisorContextBuilder.ts`, `src/services/ai-summary/ai-gating.ts`
- Test: `tests/advisor/operations-closure.test.ts`
- Create: `tests/services/ai-summary/ai-season-gate.test.ts`

**Interfaces:**
- Produces:
  - `NormalizedResortOperations.statedSeasonOpeningOn: string | null` (resort-local YYYY-MM-DD).
  - `AdvisorContext.statedSeasonOpeningOn?: string | null`.
  - `export function isSeasonOpenForAI(context: AdvisorContext, resortKey: ResortKey): boolean` in `ai-gating.ts`.
- Consumes: `getSeasonOverrideValue`, `getDateString` (`src/helpers/timezone`), `addDaysToIsoDate` (`src/services/resort-operations/operations-closure`).

- [ ] **Step 1: Failing tests.** In `tests/advisor/operations-closure.test.ts`, next to "normalizeResortOperations carries the effective closure":
```ts
await test("normalizeResortOperations keeps the stated season opening day after the closure is spent", () => {
  const opts = { scheduling: stevensResortSchedulingConfig, resortKey: "stevens-pass", scenario: "today" as const, now: NOON, maxAgeMs: 3_600_000 };
  const openingToday = normalizeResortOperations({ ...RAW_OPEN, operationsClosure: { ...PRE, reopensOn: "2026-12-09" } }, opts);
  assert.equal(openingToday.operationsClosure, null);
  assert.equal(openingToday.statedSeasonOpeningOn, "2026-12-09");
  assert.equal(normalizeResortOperations({ ...RAW_OPEN, operationsClosure: CLOSED }, opts).statedSeasonOpeningOn, null);
  assert.equal(normalizeResortOperations(RAW_OPEN, opts).statedSeasonOpeningOn, null);
});
```
Create `tests/services/ai-summary/ai-season-gate.test.ts`:
```ts
// Season gate for AI summary calls (owner decision 2026-12-19).
delete process.env.RESORT_OVERRIDES;
import assert from "node:assert/strict";
import { isSeasonOpenForAI } from "../../../src/services/ai-summary/ai-gating";
import { makeContext } from "./fixtures/advisor-fixtures";

const NOON = new Date("2026-12-09T20:00:00Z"); // 12:00 PT, local date 2026-12-09
const quiet = { evaluationTime: NOON, resortInSeasonEvidence: false, statedSeasonOpeningOn: null };
const open = (over: Record<string, unknown> = {}): boolean => isSeasonOpenForAI(makeContext({ ...quiet, ...over }), "stevens-pass");
assert.equal(open(), false, "no override, no runs, no stated opening");
assert.equal(open({ resortInSeasonEvidence: true }), true, "recent lift runs");
assert.equal(open({ statedSeasonOpeningOn: "2026-12-09" }), true, "stated opening today");
assert.equal(open({ statedSeasonOpeningOn: "2026-12-10" }), true, "stated opening tomorrow");
assert.equal(open({ statedSeasonOpeningOn: "2026-12-11" }), false, "stated opening after tomorrow");
assert.equal(open({ statedSeasonOpeningOn: "2026-12-08" }), false, "stated opening already past");
process.env.RESORT_OVERRIDES = JSON.stringify({ "stevens-pass": { status: "OPEN_FOR_SEASON" } });
assert.equal(open(), true, "OPEN_FOR_SEASON override");
process.env.RESORT_OVERRIDES = JSON.stringify({ "stevens-pass": { status: "PRE_SEASON" } });
assert.equal(open(), false, "PRE_SEASON override is not open");
delete process.env.RESORT_OVERRIDES;
console.log("ai-season-gate tests passed");
```
- [ ] **Step 2: Run** `npm test -- tests/advisor/operations-closure.test.ts tests/services/ai-summary/ai-season-gate.test.ts`. Expected FAIL: `statedSeasonOpeningOn` is undefined, and `isSeasonOpenForAI` is not exported.
- [ ] **Step 3: Implement.**
  - `types.ts`: add `statedSeasonOpeningOn: string | null;` with a `//` comment.
  - `service.ts` return object: `statedSeasonOpeningOn: rawInput?.operationsClosure?.kind === "PRE_SEASON" ? rawInput.operationsClosure.reopensOn : null,`, with the comment "The resort's own announced opening day, read before the closure is resolved: on that day the resolved closure is already spent (AI season gate, owner decision 2026-12-19)."
  - `AdvisorTypes.ts`: add the optional field next to `resortInSeasonEvidence`.
  - `AdvisorContextBuilder.ts`: add `statedSeasonOpeningOn: resort.statedSeasonOpeningOn,` next to `resortOperationsClosure`.
  - `ai-gating.ts`:
```ts
// Owner decision 2026-12-19: the AI summary calls only while the season is open:
// the OPEN_FOR_SEASON override, recent lift runs, or a pre-season opening day the
// resort itself states for today or tomorrow. The closed-resort gate below is unchanged.
export function isSeasonOpenForAI(context: AdvisorContext, resortKey: ResortKey): boolean {
  if (getSeasonOverrideValue(resortKey) === "OPEN_FOR_SEASON") return true;
  if (context.resortInSeasonEvidence === true) return true;
  const openingDay = context.statedSeasonOpeningOn ?? null;
  if (openingDay === null) return false;
  const today = getDateString(context.evaluationTime, context.scheduling.timezone);
  return openingDay >= today && openingDay <= addDaysToIsoDate(today, 1);
}
```
- [ ] **Step 4: Run** the same command. Expected PASS. Then run `npm run type-check`. Expected PASS (fix any literal of `NormalizedResortOperations` in tests that type-check flags by adding `statedSeasonOpeningOn: null`).
- [ ] **Step 5: Commit** `git -C /Users/matheusgoncalves/CODE/GIT/is-stevens-open-summary add src/services/resort-operations/types.ts src/services/resort-operations/service.ts src/advisor/AdvisorTypes.ts src/advisor/AdvisorContextBuilder.ts src/services/ai-summary/ai-gating.ts tests/advisor/operations-closure.test.ts tests/services/ai-summary/ai-season-gate.test.ts && git -C /Users/matheusgoncalves/CODE/GIT/is-stevens-open-summary commit -m "feat(ai-summary): season gate reads override, lift runs and the stated opening day" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"`

### Task 4: Summary mode, stop key and the final verdict fact

**Files:**
- Modify: `src/advisor/AdvisorHardStops.ts` (export `isAfterClose`; its comment is kept), `src/services/ai-summary/ai-summary-types.ts`, `src/services/ai-summary/decision-facts.ts`, `src/services/ai-summary/ai-gating.ts`
- Create: `tests/services/ai-summary/ai-summary-mode.test.ts`

**Interfaces:**
- Produces:
```ts
// ai-summary-types.ts
export interface FinalVerdictFact {
  stopRules: string[]; // hard-stop rule ids behind the verdict, sorted, unique
  dayOver: boolean; // today only: lifts are done for the day
  liftsRanToday?: true; // today only, present only when a lift is known to have run
}
// AISummaryInput: finalVerdict?: FinalVerdictFact; (present only on a final verdict)
// decision-facts.ts
export function computeStopKey(decision: AdvisorDecision, fact: FinalVerdictFact): string;
// ai-gating.ts
export type SummaryMode =
  | { kind: "bounded"; allowedDecisions: readonly AIDecision[]; callsAllowed: boolean }
  | { kind: "final"; decision: AIDecision; stopKey: string; fact: FinalVerdictFact }
  | { kind: "none" };
export function resolveSummaryMode(context: AdvisorContext, result: AdvisorResult, resortKey: ResortKey, gate?: AIGate): SummaryMode;
export function finalVerdictAllowsClosedDeclaration(fact: FinalVerdictFact): boolean;
// AdvisorHardStops.ts
export function isAfterClose(context: AdvisorContext): boolean;
```
- Consumes: `classifyAIGate` (unchanged, also used by `tests/day-status/legacy-surfaces.ts`), `HARD_STOP_RULE_IDS`, `getLiftRunDay` (`src/services/resort-operations/lift-run-tracker`), `isLiftFeedIgnored`.

- [ ] **Step 1: Failing test** `tests/services/ai-summary/ai-summary-mode.test.ts`:
```ts
// Summary modes (owner decisions 2026-12-19): bounded, final (hard stop, day over), none.
import assert from "node:assert/strict";
import { RuleId } from "../../../src/advisor/AdvisorTypes";
import type { AdvisorDecision } from "../../../src/advisor/AdvisorTypes";
import { AI_DECISION_TIERS, classifyAIGate, finalVerdictAllowsClosedDeclaration, resolveSummaryMode } from "../../../src/services/ai-summary/ai-gating";
import { computeStopKey } from "../../../src/services/ai-summary/decision-facts";
import { seedLiftRunDay, _resetLiftRunTrackerForTests } from "../../../src/services/resort-operations/lift-run-tracker";
import { makeContext, makeResult } from "./fixtures/advisor-fixtures";

const PM5 = new Date("2026-12-09T01:00:00Z"); // 17:00 PT on 2026-12-08
const stop = (ruleTrace: RuleId[], decision: AdvisorDecision = "STAY") => makeResult({ decision, computed: { ...makeResult().computed, ruleTrace } });
const key = "stevens-pass";

assert.deepEqual(resolveSummaryMode(makeContext(), makeResult(), key), { kind: "bounded", allowedDecisions: [...AI_DECISION_TIERS], callsAllowed: true });
assert.deepEqual(resolveSummaryMode(makeContext(), makeResult({ decision: "UNKNOWN" }), key), { kind: "none" });
const partial = makeResult({ decision: "GO", computed: { ...makeResult().computed, missingRequiredInputs: ["Resort status is missing"] } });
assert.deepEqual(resolveSummaryMode(makeContext(), partial, key), { kind: "bounded", allowedDecisions: ["GO"], callsAllowed: false });

const roadMode = resolveSummaryMode(makeContext(), stop([RuleId.QUALITY_ASSESSMENT, RuleId.ROAD_CLOSED_HARD_STOP]), key);
assert.ok(roadMode.kind === "final");
assert.equal(roadMode.decision, "STAY");
assert.deepEqual(roadMode.fact, { stopRules: ["ROAD_CLOSED_HARD_STOP"], dayOver: false });
assert.equal(roadMode.stopKey, computeStopKey("STAY", roadMode.fact));

const downgrade = stop([RuleId.ROAD_CLOSED_TOMORROW_DOWNGRADE], "PROBABLY_NOT");
const policyStop = resolveSummaryMode(makeContext({ scenario: "tomorrow" }), downgrade, key, classifyAIGate("tomorrow", downgrade, { mode: "hard_stop" }));
assert.ok(policyStop.kind === "final");
assert.deepEqual([policyStop.decision, policyStop.fact.stopRules], ["PROBABLY_NOT", ["ROAD_CLOSED_TOMORROW_DOWNGRADE"]]);

const keyA = computeStopKey("STAY", { stopRules: ["ROAD_CLOSED_HARD_STOP", "POWER_OUTAGE_GATE"], dayOver: false });
assert.equal(keyA, computeStopKey("STAY", { stopRules: ["POWER_OUTAGE_GATE", "ROAD_CLOSED_HARD_STOP"], dayOver: false, liftsRanToday: true }));
assert.notEqual(keyA, computeStopKey("STAY", { stopRules: ["ROAD_CLOSED_HARD_STOP"], dayOver: false }));
assert.notEqual(keyA, computeStopKey("STAY", { stopRules: ["ROAD_CLOSED_HARD_STOP", "POWER_OUTAGE_GATE"], dayOver: true }));
assert.notEqual(keyA, computeStopKey("PROBABLY_NOT", { stopRules: ["ROAD_CLOSED_HARD_STOP", "POWER_OUTAGE_GATE"], dayOver: false }));

_resetLiftRunTrackerForTests();
seedLiftRunDay(key, { date: "2026-12-08", firstRunAt: new Date("2026-12-08T17:30:00Z"), lastRunAt: new Date("2026-12-09T00:00:00Z"), stoppedAt: new Date("2026-12-09T00:10:00Z") });
const afterClose = makeContext({ evaluationTime: PM5, resortOperatingStatusToday: "NOT_OPERATING", resortOperatingStatusEvaluated: true, resortOperatingStatusReason: "OUTSIDE_HOURS" });
const dayOverMode = resolveSummaryMode(afterClose, stop([RuleId.RESORT_NOT_OPERATING_HARD_STOP]), key);
assert.ok(dayOverMode.kind === "final");
assert.deepEqual(dayOverMode.fact, { stopRules: ["RESORT_NOT_OPERATING_HARD_STOP"], dayOver: true, liftsRanToday: true });
const tomorrowMode = resolveSummaryMode({ ...afterClose, scenario: "tomorrow" }, stop([RuleId.ALERT_EXTREME_HARD_STOP]), key);
assert.ok(tomorrowMode.kind === "final");
assert.deepEqual(tomorrowMode.fact, { stopRules: ["ALERT_EXTREME_HARD_STOP"], dayOver: false }, "tomorrow never carries dayOver or liftsRanToday");
_resetLiftRunTrackerForTests();

assert.equal(finalVerdictAllowsClosedDeclaration({ stopRules: ["ROAD_CLOSED_HARD_STOP"], dayOver: true }), true);
assert.equal(finalVerdictAllowsClosedDeclaration({ stopRules: ["RESORT_CLOSED_HARD_STOP"], dayOver: false }), true);
assert.equal(finalVerdictAllowsClosedDeclaration({ stopRules: ["ROAD_CLOSED_HARD_STOP"], dayOver: false }), false);
console.log("ai-summary-mode tests passed");
```
- [ ] **Step 2: Run** `npm test -- tests/services/ai-summary/ai-summary-mode.test.ts`. Expected FAIL: `resolveSummaryMode` is not exported.
- [ ] **Step 3: Implement.**
  - `computeStopKey` returns `stableStringify({ decision, stopRules: [...fact.stopRules].sort(), dayOver: fact.dayOver })`. `liftsRanToday` is left out because it can become known later (a restart wipes the tracker) and is not a stop reason.
  - `resolveSummaryMode` algorithm:
    1. Resolve `gate ?? classifyAIGate(context.scenario, result)`.
    2. Bounded gate: return `{ kind: "bounded", allowedDecisions, callsAllowed: true }`.
    3. Decision `UNKNOWN`: return `{ kind: "none" }`.
    4. Final gate with `ruleId === null` (missing inputs): return `{ kind: "bounded", allowedDecisions: [result.decision], callsAllowed: false }`.
    5. Otherwise build `stopRules` as the unique sorted ids from `result.computed.ruleTrace` that are in `HARD_STOP_RULE_IDS`, plus `gate.ruleId`.
    6. `dayOver = scenario === "today" && isAfterClose(context)`.
    7. `liftsRanToday` (today only) is computed by a private `liftsRanToday(context, resortKey)`. If `context.dayStatus` is present, use `context.dayStatus.resort.wasOpenToday.value === "YES_RAN"`. Otherwise use `!isLiftFeedIgnored(resortKey) && !!getLiftRunDay(resortKey, context.evaluationTime, context.scheduling.timezone)?.firstRunAt`.
  - `finalVerdictAllowsClosedDeclaration` returns `fact.dayOver || fact.stopRules.some((ruleId) => RESORT_STATE_STOP_RULES.has(ruleId))`, with `RESORT_STATE_STOP_RULES = new Set<string>([RuleId.RESORT_CLOSED_HARD_STOP, RuleId.RESORT_NOT_OPERATING_HARD_STOP])`.
  - Update the `ai-gating.ts` header line 2 to: "Hard stops are final: the AI never overrides them. Owner decision 2026-12-19: it may explain them (final mode, one call per distinct stop)."
- [ ] **Step 4: Run** the same command. Expected PASS. Then run `npm test -- tests/services/ai-summary/ai-summary-service.test.ts tests/services/ai-summary/ai-summary-day-status.test.ts`. Expected PASS (no behavior change yet).
- [ ] **Step 5: Commit** `git -C /Users/matheusgoncalves/CODE/GIT/is-stevens-open-summary add src/advisor/AdvisorHardStops.ts src/services/ai-summary/ai-summary-types.ts src/services/ai-summary/decision-facts.ts src/services/ai-summary/ai-gating.ts tests/services/ai-summary/ai-summary-mode.test.ts && git -C /Users/matheusgoncalves/CODE/GIT/is-stevens-open-summary commit -m "feat(ai-summary): summary modes with a stop key for final verdicts" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"`

### Task 5: Pure refresh policy

**Files:**
- Create: `src/services/ai-summary/refresh-policy.ts`, `tests/services/ai-summary/refresh-policy.test.ts`

**Interfaces:**
- Consumes: `SummaryMode` (Task 4), `LastKnownGoodEntry` (with `stopKey`, Task 2), `LastAttemptEntry`.
- Produces:
```ts
export const MIN_CALL_GAP_MS = 30 * 60 * 1000;
export type CallableSummaryMode = Exclude<SummaryMode, { kind: "none" }>;
export interface RefreshInputs {
  mode: CallableSummaryMode;
  stored: LastKnownGoodEntry | null;
  factsHash: string;
  materialKey: string;
  lastFailed: LastAttemptEntry | null;
  callsBlocked: boolean; // quiet hours, season gate, closed-resort gate, missing inputs
  frozen: boolean; // today after 20:00
  nowMs: number; // context.evaluationTime, never the wall clock
}
export type RefreshDecision =
  | { kind: "serve"; entry: LastKnownGoodEntry; why: "current" | "blocked" | "frozen" | "failed_facts" | "gap" }
  | { kind: "call"; servable: LastKnownGoodEntry | null }
  | { kind: "none" };
export function isServable(entry: LastKnownGoodEntry, mode: CallableSummaryMode): boolean;
export function decideRefresh(inputs: RefreshInputs): RefreshDecision;
```

- [ ] **Step 1: Failing test** `tests/services/ai-summary/refresh-policy.test.ts`:
```ts
// Refresh policy (owner decisions 2026-12-19): serve, call or none.
import assert from "node:assert/strict";
import { AI_DECISION_TIERS } from "../../../src/services/ai-summary/ai-gating";
import type { LastKnownGoodEntry } from "../../../src/services/ai-summary/ai-summary-cache";
import { parseValidatedOutput } from "../../../src/services/ai-summary/ai-summary-validator";
import { decideRefresh, isServable, MIN_CALL_GAP_MS } from "../../../src/services/ai-summary/refresh-policy";
import type { CallableSummaryMode, RefreshInputs } from "../../../src/services/ai-summary/refresh-policy";
import { validOutput } from "./fixtures/advisor-fixtures";

const T0 = Date.UTC(2026, 11, 8, 18, 0); // 10:00 PT
const MINUTE = 60_000;
const goOutput = parseValidatedOutput(validOutput(), "GO");
assert.ok(goOutput);
const entry = (over: Partial<LastKnownGoodEntry> = {}): LastKnownGoodEntry =>
  ({ output: goOutput, factsHash: "hash-a", materialKey: "key-a", localDate: "2026-12-08", at: T0, ...over });
const stayEntry = (over: Partial<LastKnownGoodEntry> = {}) => entry({ output: { ...goOutput, aiDecision: "STAY" }, ...over });
const bounded: CallableSummaryMode = { kind: "bounded", allowedDecisions: [...AI_DECISION_TIERS], callsAllowed: true };
const ceilingProbablyNot: CallableSummaryMode = { kind: "bounded", allowedDecisions: ["STAY", "PROBABLY_NOT"], callsAllowed: true };
const roadStop: CallableSummaryMode = { kind: "final", decision: "STAY", stopKey: "stop-road", fact: { stopRules: ["ROAD_CLOSED_HARD_STOP"], dayOver: false } };
const decide = (over: Partial<RefreshInputs>) => decideRefresh({
  mode: bounded, stored: entry(), factsHash: "hash-a", materialKey: "key-a", lastFailed: null,
  callsBlocked: false, frozen: false, nowMs: T0 + 40 * MINUTE, ...over,
});
const changed = { factsHash: "hash-b", materialKey: "key-b" };

assert.equal(MIN_CALL_GAP_MS, 1_800_000);
assert.deepEqual(decide({}), { kind: "serve", entry: entry(), why: "current" });
assert.deepEqual(decide({ factsHash: "hash-b" }), { kind: "serve", entry: entry(), why: "current" }, "material key unchanged");
assert.deepEqual(decide(changed), { kind: "call", servable: entry() });
assert.deepEqual(decide({ ...changed, nowMs: T0 + 29 * MINUTE }), { kind: "serve", entry: entry(), why: "gap" });
assert.deepEqual(decide({ ...changed, nowMs: T0 + 30 * MINUTE }), { kind: "call", servable: entry() }, "exactly 30 minutes may call");
assert.deepEqual(decide({ ...changed, nowMs: T0 - MINUTE }), { kind: "serve", entry: entry(), why: "gap" }, "a clock behind the entry never calls");
assert.deepEqual(decide({ ...changed, callsBlocked: true }), { kind: "serve", entry: entry(), why: "blocked" });
assert.deepEqual(decide({ ...changed, callsBlocked: true, stored: null }), { kind: "none" });
assert.deepEqual(decide({ ...changed, frozen: true }), { kind: "serve", entry: entry(), why: "frozen" });
assert.deepEqual(decide({ ...changed, frozen: true, stored: null }), { kind: "call", servable: null }, "frozen with nothing servable calls once");
const failedSame = { factsHash: "hash-b", at: T0 + 5 * MINUTE, localDate: "2026-12-08" };
assert.deepEqual(decide({ ...changed, lastFailed: failedSame }), { kind: "serve", entry: entry(), why: "failed_facts" });
assert.deepEqual(decide({ ...changed, lastFailed: failedSame, stored: null }), { kind: "none" });
const failedRecent = { factsHash: "hash-c", at: T0 + 35 * MINUTE, localDate: "2026-12-08" };
assert.deepEqual(decide({ ...changed, lastFailed: failedRecent }), { kind: "serve", entry: entry(), why: "gap" }, "a failure restarts the gap");
assert.deepEqual(decide({ ...changed, lastFailed: failedRecent, stored: null }), { kind: "none" });

assert.equal(isServable(entry(), ceilingProbablyNot), false, "above the ceiling");
assert.deepEqual(decide({ mode: ceilingProbablyNot, nowMs: T0 + 10 * MINUTE }), { kind: "none" }, "the gap holds even with nothing servable");
assert.deepEqual(decide({ mode: ceilingProbablyNot }), { kind: "call", servable: null });

assert.equal(isServable(entry(), roadStop), false, "a GO is never served on a STAY stop");
assert.equal(isServable(stayEntry(), roadStop), true);
assert.equal(isServable(stayEntry({ stopKey: "stop-road" }), bounded), false, "a stop summary is never served after the stop");
assert.deepEqual(decide({ mode: roadStop, stored: stayEntry({ stopKey: "stop-road" }), ...changed }), { kind: "serve", entry: stayEntry({ stopKey: "stop-road" }), why: "current" }, "same stop, new facts");
assert.deepEqual(decide({ mode: roadStop, stored: stayEntry({ stopKey: "stop-other" }) }), { kind: "call", servable: stayEntry({ stopKey: "stop-other" }) }, "stop reasons changed");
assert.deepEqual(decide({ mode: roadStop, stored: stayEntry(), nowMs: T0 + 10 * MINUTE }), { kind: "serve", entry: stayEntry(), why: "gap" });
assert.deepEqual(decide({ mode: roadStop, nowMs: T0 + 10 * MINUTE }), { kind: "call", servable: null }, "a stop starting skips the gap");
assert.deepEqual(decide({ stored: stayEntry({ stopKey: "stop-road" }), nowMs: T0 + 10 * MINUTE }), { kind: "call", servable: null }, "a stop clearing skips the gap");
const failedStopCall = { factsHash: "hash-z", at: T0 + 5 * MINUTE, localDate: "2026-12-08" };
assert.deepEqual(decide({ mode: roadStop, nowMs: T0 + 10 * MINUTE, lastFailed: failedStopCall }), { kind: "none" }, "a failed stop call waits for the gap");
console.log("refresh-policy tests passed");
```
- [ ] **Step 2: Run** `npm test -- tests/services/ai-summary/refresh-policy.test.ts`. Expected FAIL: `Cannot find module '../../../src/services/ai-summary/refresh-policy'`.
- [ ] **Step 3: Implement** `refresh-policy.ts`. Header comment: "Refresh policy (owner decisions 2026-12-19): one place decides whether a summary is served, called or neither. Pure; the clock is the evaluation time."
  - `isServable`: in final mode, `entry.output.aiDecision === mode.decision`. In bounded mode, `entry.stopKey === undefined && allowedDecisions.includes(entry.output.aiDecision)`.
  - A private `isCurrent`: in bounded mode, `factsHash` equal or `materialKey` equal. In final mode, `entry.stopKey === mode.stopKey`.
  - `decideRefresh` checks these in order:
    1. `servable` = the stored entry if `isServable`, else null.
    2. Servable and current: serve `current`.
    3. `callsBlocked`: serve `blocked`, or none.
    4. `frozen` and servable: serve `frozen`.
    5. `lastFailed?.factsHash === factsHash`: serve `failed_facts`, or none.
    6. Stop transition (D7a): servable is null, `stored` exists, and its stop state differs from the mode (final: `stored.stopKey !== mode.stopKey`; bounded: `stored.stopKey !== undefined`). Then measure the gap from `lastFailed.at` only when it is later than `stored.at`; with no such failure, skip to step 8.
    7. Otherwise let `lastCallMs` be the max of `stored?.at` and `lastFailed?.at`. If it exists and `nowMs - lastCallMs < MIN_CALL_GAP_MS`: serve `gap`, or none.
    8. `{ kind: "call", servable }`.
- [ ] **Step 4: Run** the same command. Expected PASS.
- [ ] **Step 5: Commit** `git -C /Users/matheusgoncalves/CODE/GIT/is-stevens-open-summary add src/services/ai-summary/refresh-policy.ts tests/services/ai-summary/refresh-policy.test.ts && git -C /Users/matheusgoncalves/CODE/GIT/is-stevens-open-summary commit -m "feat(ai-summary): pure refresh policy with the 30 minute gap" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"`

### Task 6: Wire the refresh rule into generateSummary (bounded mode)

Preflight rulings: (a) also modify `src/services/ai-summary/ai-gating.ts` comments only: `resolveResortClosedGate` no longer says "only inside the 16:30 slot (the caller's cache-only branch)"; describe the 16:20 opening and the general rule. Update the `generateSummary` header comment ("null on any failure or skip condition") to say null only when nothing is servable. Add ai-gating.ts to the commit. (b) Export `at(hour, minute)` and `fresh()` from `tests/services/ai-summary/fixtures/advisor-fixtures.ts` and import them in the new test files instead of copying; replace the existing local `at` in ai-summary-service.test.ts only if its signature matches.

**Files:**
- Modify: `src/services/ai-summary/ai-summary-service.ts`, `src/services/ai-summary/ai-summary-cache.ts` (remove the restart refresh set and its two functions, now unused; update the restore comment), `src/services/status-decider/budget.ts` (comment only on the `opts` parameter of `budgetAllows`), `src/advisor/advisor-policy.ts` (comment above `EVENING_TOMORROW_CALL_RESORTS`)
- Modify: `tests/services/ai-summary/fixtures/advisor-fixtures.ts` (`makeContext` default `resortInSeasonEvidence: true`), `tests/services/ai-summary/ai-summary-service.test.ts`
- Create: `tests/services/ai-summary/ai-summary-refresh.test.ts`

**Interfaces:**
- Consumes: `resolveSummaryMode`, `isSeasonOpenForAI`, `resolveResortClosedGate`, `decideRefresh`, `getLastKnownGood`, `getLastFailedAttempt`, `budgetAllows`.
- Produces:
  - `generateSummary` keeps its signature. The return value is a servable stored output on every path that makes no call.
  - `const EVENING_TOMORROW_OPENS_LEAD_MINUTES = 10;` and `export const EVENING_TOMORROW_OPENS_MINUTES = EVENING_TOMORROW_SLOT.hour * 60 + EVENING_TOMORROW_SLOT.minute - EVENING_TOMORROW_OPENS_LEAD_MINUTES; // 16:20`.
  - Removed: `AI_SUMMARY_SCHEDULED_TIMES`, `SCHEDULE_TOLERANCE_MINUTES`, `isInAIGenerationWindow`, `withinSlot`, `mostRecentWindowStart`, `withinAllowedRange`, `isRestartRefreshPending`, `markRestartRefreshUsed`.

- [ ] **Step 1: Failing test** `tests/services/ai-summary/ai-summary-refresh.test.ts`:
```ts
// Refresh rule (owner decisions 2026-12-19): calls at any time on a material change,
// a 30 minute gap, and the stored summary on every path that makes no call.
process.env.AI_SUMMARY_ENABLED = "true";
process.env.ANTHROPIC_API_KEY = "test-key";
process.env.AI_SUMMARY_SHADOW_MODE = "true";
delete process.env.RESORT_OVERRIDES;
import assert from "node:assert/strict";
import { generateSummary } from "../../../src/services/ai-summary/ai-summary-service";
import { clearLastKnownGood } from "../../../src/services/ai-summary/ai-summary-cache";
import { setProviderClientForTesting } from "../../../src/services/ai-summary/ai-summary-provider";
import { _resetBudgetForTests, recordSpend } from "../../../src/services/status-decider/budget";
import type { AdvisorContext, AdvisorDecision } from "../../../src/advisor/AdvisorTypes";
import { makeContext, makeResult, validOutput, jsonMessage, refusalMessage, FakeClient } from "./fixtures/advisor-fixtures";

const at = (hour: number, minute: number): Date => new Date(Date.UTC(2026, 11, 8, hour + 8, minute)); // PST
const run = (when: Date, over: Partial<AdvisorContext> = {}, decision: AdvisorDecision = "GO") =>
  generateSummary(makeContext({ scenario: "today", evaluationTime: when, ...over }), makeResult({ decision }), "stevens" as never, "Stevens Pass", "America/Los_Angeles");
function fresh(): FakeClient {
  clearLastKnownGood(); _resetBudgetForTests();
  const client = new FakeClient(); setProviderClientForTesting(client); return client;
}

async function main(): Promise<void> {
  { // 2026-12-19 storm day
    const client = fresh();
    client.queue(jsonMessage(validOutput()));
    const first = await run(at(10, 0));
    assert.ok(first);
    const stormShift = await run(at(10, 40), {
      recentSnowIntervals: { last1hIn: 0, last6hIn: 1, last24hIn: 2, asOfIso: "2026-12-08T18:30:00Z", isStaleFallback: false },
      todayDaytimeForecast: { temperature: 1, precipChance: 90, precipType: "RAIN", windSpeedKph: 15, windGustKph: 30, shortForecast: "Rain" },
      scenarioRainDominant: true,
    });
    assert.deepEqual(stormShift, first, "snow band, precip type and rain flag serve the stored summary");
    assert.equal(client.calls.length, 1);
    client.queue(jsonMessage(validOutput({ supportText: "chains off, go" })));
    const chainsOff = await run(at(11, 0), { chainsRequired: false });
    assert.ok(chainsOff);
    assert.notDeepEqual(chainsOff, first, "a material change outside the old slots calls");
    assert.equal(client.calls.length, 2);
    assert.deepEqual(await run(at(11, 20), { chainsRequired: false, terrainPercent: 30 }), chainsOff, "inside the gap the stored summary serves");
    assert.equal(client.calls.length, 2);
    client.queue(jsonMessage(validOutput({ supportText: "less terrain, still go" })));
    assert.ok(await run(at(11, 30), { chainsRequired: false, terrainPercent: 30 }));
    assert.equal(client.calls.length, 3, "30 minutes after the last call a new call is made");
  }
  { // stored summary survives every no-call path
    const client = fresh();
    client.queue(jsonMessage(validOutput()));
    const evening = await run(at(19, 50));
    assert.deepEqual(await run(at(20, 30), { chainsRequired: false }), evening, "evening freeze");
    assert.deepEqual(await run(at(23, 45), { chainsRequired: false }), evening, "quiet hours");
    assert.equal(client.calls.length, 1);
    const morning = fresh();
    morning.queue(jsonMessage(validOutput()));
    const stored = await run(at(8, 0));
    recordSpend("summary", "stevens", 0.15, at(8, 0));
    assert.deepEqual(await run(at(9, 0), { chainsRequired: false }), stored, "budget refusal");
    assert.equal(morning.calls.length, 1, "budget refusal makes no provider call");
    _resetBudgetForTests();
    morning.queue(refusalMessage("general_harms"));
    assert.deepEqual(await run(at(9, 40), { chainsRequired: false }), stored, "a failed refresh");
    assert.equal(morning.calls.length, 2);
    assert.deepEqual(await run(at(10, 20), { chainsRequired: false }), stored, "the failed facts are not retried");
    assert.equal(morning.calls.length, 2);
    const partial = (decision: AdvisorDecision) => generateSummary(makeContext({ evaluationTime: at(12, 0) }),
      makeResult({ decision, computed: { ...makeResult().computed, missingRequiredInputs: ["Resort status is missing"] } }),
      "stevens" as never, "Stevens Pass", "America/Los_Angeles");
    assert.deepEqual(await partial("GO"), stored, "missing inputs, same verdict: stored serves");
    assert.equal(await partial("PROBABLY_NOT"), null, "missing inputs, other verdict: engine only");
    assert.equal(morning.calls.length, 2, "missing inputs never call");
  }
  { // season gate
    const client = fresh();
    assert.equal(await run(at(8, 0), { resortInSeasonEvidence: false }), null);
    assert.equal(client.calls.length, 0, "season not open: no call");
    client.queue(jsonMessage(validOutput()));
    assert.ok(await run(at(8, 0), { resortInSeasonEvidence: false, statedSeasonOpeningOn: "2026-12-08" }), "stated opening today");
    clearLastKnownGood();
    process.env.RESORT_OVERRIDES = JSON.stringify({ stevens: { status: "OPEN_FOR_SEASON" } });
    client.queue(jsonMessage(validOutput()));
    assert.ok(await run(at(8, 0), { resortInSeasonEvidence: false }), "OPEN_FOR_SEASON");
    assert.equal(client.calls.length, 2);
    delete process.env.RESORT_OVERRIDES;
  }
  { // closed in-season resort, tomorrow: from 16:20 local under the general rule
    const client = fresh();
    const closedTonight = (when: Date) => generateSummary(makeContext({ scenario: "tomorrow", evaluationTime: when, resortClosed: true,
      resortOpen: false, resortClosureExplicit: false, resortInSeasonEvidence: true }), makeResult({ decision: "STAY" }),
      "stevens-pass", "Stevens Pass", "America/Los_Angeles");
    assert.equal(await closedTonight(at(16, 0)), null);
    assert.equal(client.calls.length, 0, "before 16:20 no call");
    client.queue(jsonMessage(validOutput({ aiDecision: "STAY" })));
    assert.ok(await closedTonight(at(16, 41)), "16:41 calls (was outside the 16:30 slot)");
    assert.equal(client.calls.length, 1);
  }
  setProviderClientForTesting(null);
  console.log("ai-summary-refresh tests passed");
}
main().catch((mainError) => { console.error(mainError); process.exit(1); });
```
- [ ] **Step 2: Run** `npm test -- tests/services/ai-summary/ai-summary-refresh.test.ts`. Expected FAIL: `snow band, precip type and rain flag serve the stored summary` (the current code returns null at 10:40, outside a slot).
- [ ] **Step 3: Implement.** Replace the slot comment block and constants with:
```ts
// Refresh rule (owner decisions 2026-12-19). A stored summary (last known good) is
// served whenever no call is made, while it still matches the verdict. A new call is
// made at any time in the active window when a material fact changed (bounded mode)
// or the stop reasons changed (final mode), at most once per MIN_CALL_GAP_MS per
// resort+scenario (refresh-policy.ts), inside the daily budget cap. A closed
// in-season resort's tomorrow summary may call from 16:20 local on (the opening of
// the former 16:30 evening slot).
```
  Update the freeze comment to: "Evening freeze: after 8 PM local no call refreshes a servable today summary; the stored one keeps serving. A today tile with nothing servable may still call once (always show a summary)."

  New order in `generateSummary` after Gates 1 and 2:
  1. `gate = classifyAIGate(scenario, result)`, then `mode = resolveSummaryMode(context, result, resortKey, gate)`. Return null if `mode.kind === "none"`. For now also return null if `mode.kind === "final"`, with the comment "Hard stops: the rules verdict shows alone." (Task 8 removes this line.)
  2. `closedGate = resolveResortClosedGate(context, resortKey)` and `localMinutes = getMinutesSinceMidnight(now, tz)`. Set `closedGateBlocks = closedGate.blocked || (closedGate.resortClosed && localMinutes < EVENING_TOMORROW_OPENS_MINUTES)`, which applies to bounded mode only.
  3. `callsBlocked = !isInActiveWindow(now, scheduling) || !isSeasonOpenForAI(context, resortKey) || !mode.callsAllowed || closedGateBlocks`.
  4. `frozen = scenario === "today" && localMinutes >= TODAY_EVENING_FREEZE_MINUTES`.
  5. Build the input, `factsHash` and `materialKey` as today.
  6. `refresh = decideRefresh({ mode, stored: getLastKnownGood(...), factsHash, materialKey, lastFailed: getLastFailedAttempt(...), callsBlocked, frozen, nowMs: now.getTime() })`.
  7. `none` returns null. `serve` logs `cache_hit` and returns `refresh.entry.output`.
  8. `call`: `const fallback = refresh.servable?.output ?? null`. A budget refusal returns `fallback`. `fail()` records the failed attempt and returns `fallback`. Budget opts are `{ summaryBetweenSlots: refresh.servable !== null }`, with the comment "a refresh of a summary that can still be served: trimmed at 80 percent of the month; filling an empty tile is not".
  9. Success stores `{ output, factsHash, materialKey }` as today.

  In `ai-summary-cache.ts`, delete `restartRefreshPending`, `isRestartRefreshPending`, `markRestartRefreshUsed` and their add/delete lines. Update the restore comment to say a restored entry follows the refresh rule like any stored entry. In the fixture, add `resortInSeasonEvidence: true,` next to `resortClosed`.

  Update `ai-summary-service.test.ts`. Keep each comment, reworded to the new rule:

| Assertion (label) | Old | New |
|---|---|---|
| `(b) material change drops stale verdict` at 12:00 | `null`, calls 1 | `deepEqual(bFlip, a1)` ("failed refresh keeps the stored verdict"), calls 2 |
| `(b) still one call` at 12:20 | calls 1 | calls 2 |
| `(c) no call` | calls 1 | calls 2 |
| `(d) one new call` | calls 2 | calls 3 |
| `frozen + material change -> null` at 21:00 | `null`, calls 2 | `deepEqual(eve, coldStartOutput)`, calls 3 |
| `restart: later material change waits for a slot` at 12:40 | `null`, calls 2 | `deepEqual(..., refreshedOutput)`, calls 3 |
| `restart: refused refresh shows the engine` | `null`, calls 3 | `deepEqual(..., slotOutput)`, calls 4 |
| `restart: refresh not retried` at 12:20 | `null`, calls 3 | `deepEqual(..., slotOutput)`, calls 4 |
| `restart: frozen, no refresh` at 21:00 | `null`, calls 3 | `deepEqual(..., slotOutput)`, calls 4 |
| Fix round 1, `dedup hit above ceiling is not served` + `in-window miss regenerates in range` | two steps | one step: queue the PROBABLY_NOT output before `tom(tomorrowAt(12, 0), "PROBABLY_NOT")`, assert `aiDecision === "PROBABLY_NOT"`, calls 2 |
| `F2(3) changed facts regenerate` at 8:08 | output, calls 3 | `null` (failure restarts the gap), calls 2; then `run(at(8, 30), { chainsRequired: false })` is ok, calls 3 |
| `F2(4) next window retries and can succeed` at 10:00 | output, calls 3 | same facts at 10:00: `null`, calls 2; then `run(at(10, 0), { chainsRequired: false })` is ok, calls 3 |
| `9b: outside tolerance -> 0` (16:41) | 0 | 1 |
| `9b: whistler 17:30 local -> 0` | 0 | 1 |
| `9b: explicit closure after 16:30 -> null` | `null` | `deepEqual(..., first)` |
| `9b: at most 1 evening generation per local day` | calls 2 | calls 2, label "inside the 30 minute gap" |
| `budget: refused call yields null` | `null` | `deepEqual(refused, storedVerdict.output)` |
- [ ] **Step 4: Run** `npm test -- tests/services/ai-summary/ai-summary-refresh.test.ts tests/services/ai-summary/ai-summary-service.test.ts tests/services/ai-summary/ai-summary-cache.test.ts tests/services/status-decider/budget.test.ts tests/day-status/legacy-snapshot.test.ts tests/day-status/parity.test.ts`. Expected PASS.
- [ ] **Step 5: Commit** `git -C /Users/matheusgoncalves/CODE/GIT/is-stevens-open-summary add src/services/ai-summary/ai-summary-service.ts src/services/ai-summary/ai-summary-cache.ts src/services/status-decider/budget.ts src/advisor/advisor-policy.ts tests/services/ai-summary && git -C /Users/matheusgoncalves/CODE/GIT/is-stevens-open-summary commit -m "feat(ai-summary): refresh on material change any time with a 30 minute gap, never hide the stored summary" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"`

### Task 7: Prompt support for final verdicts

**Files:**
- Modify: `src/services/ai-summary/ai-summary-prompt.ts`, `src/services/ai-summary/boundary/boundary-rules-engine.ts`
- Test: `tests/services/ai-summary/ai-summary-prompt.test.ts`

**Interfaces:**
- Consumes: `FinalVerdictFact` (Task 4).
- Produces:
  - `buildAISummaryInput(context, result, resortName, timezone, opts: { preOpen?: boolean; beforeOpenGap?: BeforeOpenGap | null; finalVerdict?: FinalVerdictFact | null } = {}): AISummaryInput`. It adds `finalVerdict` only when set.
  - `export function finalVerdictGuidance(input: AISummaryInput): string | null`.
  - `export function allowClosedDeclaration(boundary: BoundaryContext): BoundaryContext` (a copy with `allowDeclareClosed: true`; the input is not mutated).

- [ ] **Step 1: Failing tests.** Append after the history facts tests. They use the existing `boundary` and `msg` helpers:
```ts
test("final verdict: input fact and final_verdict guidance", () => {
  const fact = { stopRules: ["RESORT_NOT_OPERATING_HARD_STOP"], dayOver: true, liftsRanToday: true as const };
  const input = buildAISummaryInput(makeContext(), makeResult({ decision: "STAY" }), "Stevens Pass", "America/Los_Angeles", { finalVerdict: fact });
  assert(JSON.stringify(input.finalVerdict) === JSON.stringify(fact), "fact on the input");
  const plain = buildAISummaryInput(makeContext(), makeResult(), "Stevens Pass", "America/Los_Angeles");
  assert(!("finalVerdict" in plain), "absent otherwise, so other hashes are unchanged");
  const recap = msg(input);
  assert(recap.includes("<final_verdict>") && recap.includes("Explain why the verdict is final"), "block present");
  assert(recap.includes("how the day went") && recap.includes("Lifts ran today"), "day recap with runs");
  const unknownRuns = msg({ ...input, finalVerdict: { stopRules: fact.stopRules, dayOver: true } });
  assert(unknownRuns.includes("never say whether lifts ran"), "unknown runs");
  const roadStop = msg({ ...input, finalVerdict: { stopRules: ["ROAD_CLOSED_HARD_STOP"], dayOver: false } });
  assert(roadStop.includes("Explain why the verdict is final") && !roadStop.includes("how the day went"), "stop only");
  assert(!msg(plain).includes("<final_verdict>"), "no block without the fact");
});
test("allowClosedDeclaration lifts only the closed-declaration ban", () => {
  const banned = { ...boundary, inferencePolicy: { ...boundary.inferencePolicy, allowDeclareOpen: false, allowDeclareClosed: false } };
  const lifted = allowClosedDeclaration(banned);
  assert(lifted.inferencePolicy.allowDeclareClosed && !lifted.inferencePolicy.allowDeclareOpen, "only closed lifted");
  assert(!banned.inferencePolicy.allowDeclareClosed, "input not mutated");
  const message = msg(buildAISummaryInput(makeContext(), makeResult(), "Stevens Pass", "America/Los_Angeles"), "2025-01-15", lifted);
  assert(!message.includes("Do NOT declare the resort as closed.") && message.includes("Do NOT declare the resort as open."), "prompt lines follow");
});
test("system prompt names the final_verdict block", () => {
  assert(buildSystemPrompt().includes("<final_verdict>"), "final_verdict documented");
});
```
- [ ] **Step 2: Run** `npm test -- tests/services/ai-summary/ai-summary-prompt.test.ts`. Expected FAIL: `allowClosedDeclaration` is not exported, and `FAIL: block present`.
- [ ] **Step 3: Implement.**
  - System prompt, item 1 of the decision priority becomes: "1. Your decision must be one of the values the output format allows. Safety stops are handled before you are called; when a <final_verdict> block is present, the verdict is already final: explain it, never argue against it."
  - `buildAISummaryInput` adds `...(opts.finalVerdict ? { finalVerdict: opts.finalVerdict } : {})`.
  - `buildUserMessage` appends `<final_verdict>\n${guidance}\n</final_verdict>` after the history facts block when `finalVerdictGuidance(input)` is non-null.
  - `finalVerdictGuidance` copy (pinned; see Open questions):
    - Always: "finalVerdict: safety rules already set this verdict and it will not change. aiDecision is the one allowed value and aiAgreesWithDecision is true. Explain why the verdict is final in plain words, from advisorReasons and advisorCautions; never suggest the trip may still be worth it."
    - If `dayOver`: "finalVerdict.dayOver: lifts are done for today. Write the summary as a short recap of how the day went, in the past tense, from the snow, weather and road facts. Say the lifts are done for the day; never call the resort closed for the season, and do not judge tomorrow."
    - If `liftsRanToday` and `dayOver`: "finalVerdict.liftsRanToday: Lifts ran today; you may say so in the past tense."
    - If `liftsRanToday` and not `dayOver`: "finalVerdict.liftsRanToday: Lifts ran today before the stop; add at most one short past-tense line on how the day went."
    - If `dayOver` without runs: "Whether lifts ran today is unknown: never say whether lifts ran."
  - `allowClosedDeclaration` returns `{ ...boundary, inferencePolicy: { ...boundary.inferencePolicy, allowDeclareClosed: true } }`.
- [ ] **Step 4: Run** the same command. Expected PASS.
- [ ] **Step 5: Commit** `git -C /Users/matheusgoncalves/CODE/GIT/is-stevens-open-summary add src/services/ai-summary/ai-summary-prompt.ts src/services/ai-summary/boundary/boundary-rules-engine.ts tests/services/ai-summary/ai-summary-prompt.test.ts && git -C /Users/matheusgoncalves/CODE/GIT/is-stevens-open-summary commit -m "feat(ai-summary): final verdict input fact and prompt guidance" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"`

### Task 8: Final mode in generateSummary (hard stops and the closed-for-the-day recap)

Preflight rulings: (a) import `at` and `fresh` from `./fixtures/advisor-fixtures` (Task 6) and import the type `AdvisorResult` from `../../../src/advisor/AdvisorTypes`. (b) In the `finalCases` loop, reset `fake.calls.length = 0` after each case and read the sent enum from `fake.calls[0]`, so the later asserts "partial missing data tomorrow: no provider call" (calls 0) and "out-of-range: 1 call + 1 retry" (calls 2) still hold.

**Files:**
- Modify: `src/services/ai-summary/ai-summary-service.ts`, `tests/services/ai-summary/ai-summary-service.test.ts`
- Create: `tests/services/ai-summary/ai-summary-final.test.ts`

**Interfaces:**
- Consumes: `SummaryMode` final, `finalVerdictAllowsClosedDeclaration`, `allowClosedDeclaration`, `buildAISummaryInput(..., { finalVerdict })`, `buildOutputSchema([mode.decision])`.
- Produces:
  - Final-mode outputs carry `aiDecision === result.decision`, `aiAgreesWithDecision === true` and `aiConfidence === result.confidence`.
  - They are stored with `stopKey: mode.stopKey`.

- [ ] **Step 1: Failing test** `tests/services/ai-summary/ai-summary-final.test.ts`. Use the same header, env, `at` and `fresh` as Task 6, plus `RuleId`, `ResortSchedulingConfig`, `seedLiftRunDay` and `_resetLiftRunTrackerForTests`:
```ts
const stopResult = (ruleTrace: RuleId[]): AdvisorResult => makeResult({ decision: "STAY", computed: { ...makeResult().computed, ruleTrace } });
const stayOutput = (over: Record<string, unknown> = {}) => jsonMessage(validOutput({
  aiDecision: "STAY", supportText: "stay home today", summary: "The pass is closed, so stay home today.", primaryReasons: ["Pass closed"], ...over }));
const sentEnum = (client: FakeClient, index: number): string[] =>
  (client.calls[index] as unknown as { output_config: { format: { schema: { properties: { aiDecision: { enum: string[] } } } } } })
    .output_config.format.schema.properties.aiDecision.enum;
const sentMessage = (client: FakeClient, index: number): string => String(client.calls[index].messages[0].content);
const runWith = (when: Date, result: AdvisorResult, over: Partial<AdvisorContext> = {}, scheduling?: ResortSchedulingConfig) =>
  generateSummary(makeContext({ scenario: "today", evaluationTime: when, ...over }), result, "stevens" as never, "Stevens Pass", "America/Los_Angeles", scheduling);

// road stop transition
const client = fresh();
client.queue(jsonMessage(validOutput()));
assert.equal((await runWith(at(8, 0), makeResult({ decision: "GO" })))?.aiDecision, "GO");
const roadClosed = { roadClosed: true, roadOpen: false };
const roadStop = stopResult([RuleId.ROAD_CLOSED_HARD_STOP]);
client.queue(stayOutput());
const explained = await runWith(at(8, 20), roadStop, roadClosed);
assert.equal(explained?.aiDecision, "STAY", "a stop starting calls at once, inside the gap");
assert.equal(client.calls.length, 2);
assert.deepEqual(sentEnum(client, 1), ["STAY"], "final mode allows only the engine verdict");
assert.ok(sentMessage(client, 1).includes("<final_verdict>"));
assert.deepEqual(await runWith(at(8, 30), roadStop, { ...roadClosed, freezingLevelM: 1500 }), explained, "same stop reasons: no call");
const twoStops = stopResult([RuleId.ROAD_CLOSED_HARD_STOP, RuleId.ALERT_EXTREME_HARD_STOP]);
assert.deepEqual(await runWith(at(8, 45), twoStops, roadClosed), explained, "changed stop reasons with a servable summary wait for the gap");
assert.equal(client.calls.length, 2);
client.queue(stayOutput({ supportText: "pass closed, alert out" }));
assert.notDeepEqual(await runWith(at(8, 55), twoStops, roadClosed), explained);
assert.equal(client.calls.length, 3);
client.queue(jsonMessage(validOutput()));
assert.equal((await runWith(at(9, 5), makeResult({ decision: "GO" })))?.aiDecision, "GO", "a stop clearing calls at once; the stop summary is never served after it");
assert.equal(client.calls.length, 4);

// agreement and confidence are the engine's, without a billed retry
const coerceClient = fresh();
coerceClient.queue(stayOutput({ aiAgreesWithDecision: false, aiConfidence: "LOW" }));
const coerced = await runWith(at(8, 0), roadStop, roadClosed);
assert.equal(coerceClient.calls.length, 1);
assert.deepEqual([coerced?.aiAgreesWithDecision, coerced?.aiConfidence], [true, "HIGH"]);

// closed for the day: one recap past the freeze, served for the rest of the day
const recapClient = fresh();
_resetLiftRunTrackerForTests();
seedLiftRunDay("stevens", { date: "2026-12-08", firstRunAt: at(9, 30), lastRunAt: at(21, 50), stoppedAt: at(22, 0) });
recapClient.queue(jsonMessage(validOutput()));
assert.ok(await runWith(at(19, 50), makeResult({ decision: "GO" })));
const afterClose = { resortOperatingStatusToday: "NOT_OPERATING" as const, resortOperatingStatusEvaluated: true,
  resortOperatingStatusReason: "OUTSIDE_HOURS" as const, resortOperatingNow: false, liftsOpen: 0 };
const dayOver = stopResult([RuleId.RESORT_NOT_OPERATING_HARD_STOP]);
recapClient.queue(stayOutput({ summary: "A snowy day on the hill, and the lifts are done for today." }));
const recap = await runWith(at(22, 10), dayOver, afterClose);
assert.equal(recap?.aiDecision, "STAY");
assert.equal(recapClient.calls.length, 2, "one recap call after close, past the 20:00 freeze");
assert.ok(sentMessage(recapClient, 1).includes('"dayOver": true') && sentMessage(recapClient, 1).includes("liftsRanToday"));
assert.deepEqual(await runWith(at(23, 0), dayOver, { ...afterClose, freezingLevelM: 1500 }), recap, "the recap serves for the rest of the day");
assert.equal(recapClient.calls.length, 2);
_resetLiftRunTrackerForTests();

// a day-over recap may say the lifts are done even when the phase bans closed claims
const phaseClient = fresh();
const closesAtFour: ResortSchedulingConfig = { ...makeContext().scheduling, operatingHours: { startMinutes: 540, endMinutes: 960 },
  nightSkiWindow: { startMinutes: 960, endMinutes: 960, likelyThresholdMinutes: 960 } };
phaseClient.queue(stayOutput());
await runWith(at(18, 30), dayOver, afterClose, closesAtFour);
assert.ok(sentMessage(phaseClient, 0).includes("Day phase: overnight"), "precondition");
assert.ok(!sentMessage(phaseClient, 0).includes("Do NOT declare the resort as closed."));
```
  Wrap the test in `main()` like Task 6. Update `ai-summary-service.test.ts`:
  - `finalCases` loop: call `clearLastKnownGood()` and `fake.queue(jsonMessage(validOutput({ aiDecision: "STAY", summary: "Not today, the rules call it." , primaryReasons: ["Safety stop"] })))` per case. Assert `out?.aiDecision === "STAY"`, the sent enum is `["STAY"]`, and the label reads "<name>: one explaining call".
  - Review Focus 5: queue a STAY output. Assert `second?.aiDecision === "STAY"` (never the cached GO) and calls 2.
  - `9b: hard stop stays final`: expected 1 (label "9b: hard stop explained once").
- [ ] **Step 2: Run** `npm test -- tests/services/ai-summary/ai-summary-final.test.ts`. Expected FAIL: `explained?.aiDecision` is undefined at 08:20, because the final mode still returns null.
- [ ] **Step 3: Implement** in `generateSummary`:
  - Remove the temporary final return.
  - Apply `closedGateBlocks` only when `mode.kind === "bounded"`, and `!mode.callsAllowed` only for bounded.
  - Pass `finalVerdict: mode.kind === "final" ? mode.fact : null` to `buildAISummaryInput`.
  - `allowed = mode.kind === "final" ? [mode.decision] : mode.allowedDecisions`.
  - `boundaryContext` is wrapped by `allowClosedDeclaration` when `mode.kind === "final" && finalVerdictAllowsClosedDeclaration(mode.fact)`.
  - In `evaluate`, for final mode, validate `{ ...(raw as Record<string, unknown>), aiAgreesWithDecision: true }` (the verdict is the engine's by construction). After parsing, set `out.aiConfidence = result.confidence`.
  - The success path stores `...(mode.kind === "final" ? { stopKey: mode.stopKey } : {})`.
  - Update the comment "Hard stops are final: the AI is never called and never overrides them." to "Hard stops are final: the AI never overrides them; final mode explains them with the engine verdict as the only allowed decision (owner decision 2026-12-19)."
- [ ] **Step 4: Run** `npm test -- tests/services/ai-summary/ai-summary-final.test.ts tests/services/ai-summary/ai-summary-service.test.ts tests/services/ai-summary/ai-summary-refresh.test.ts`. Expected PASS.
- [ ] **Step 5: Commit** `git -C /Users/matheusgoncalves/CODE/GIT/is-stevens-open-summary add src/services/ai-summary/ai-summary-service.ts tests/services/ai-summary && git -C /Users/matheusgoncalves/CODE/GIT/is-stevens-open-summary commit -m "feat(ai-summary): explain hard stops and recap the day after close, verdict unchanged" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"`

### Task 9: Docs and full gates

Preflight ruling: also add one line for `refresh-policy.ts` to the File Map in `fetching-and-caching.md`.

**Files:**
- Modify: `src/services/ai-summary/docs/fetching-and-caching.md`, `docs/architecture/ai-summary-pipeline.md` (no `docs/ai/` directory exists in this repo)

- [ ] **Step 1: Update `fetching-and-caching.md`.** Rewrite these sections to match the code; do not remove sections.
  - "Gate Chain": flags, mode (none, bounded, final), calls blocked (quiet hours, season gate, closed-resort gate with the 16:20 tomorrow opening, missing inputs), current, freeze, failed facts, 30 minute gap, budget, call.
  - "Layer 2/3": the facts hash, the material key fields (without the snow band, precip type and rain flag), `stopKey`.
  - "Timeline": a storm-day example matching Task 6.
  - "Cost Control": 12 resort+scenario pairs, at most one call (plus one retry) per 30 minutes each, the $0.15 cap binds on storm days, and at 80 percent of the month only empty tiles call.
  - "Timing Gates": the serve-stored rows.
  - "Troubleshooting": `cache_hit` now also covers gap, freeze, blocked and failed facts; null means nothing servable.
  - In `ai-summary-pipeline.md`, update the cache bullet (line 62), the gate list (lines 74 to 76) and "Cache Invalidation".
  - No em or en dashes, and no provider or resort names in prose that are not already there.
- [ ] **Step 2: Run** `npm run check:names`. Expected: no hits.
- [ ] **Step 3: Run** `npm run type-check`. Expected: exit 0.
- [ ] **Step 4: Run** `npm test`. Expected: every file passes.
- [ ] **Step 5: Commit** `git -C /Users/matheusgoncalves/CODE/GIT/is-stevens-open-summary add src/services/ai-summary/docs/fetching-and-caching.md docs/architecture/ai-summary-pipeline.md && git -C /Users/matheusgoncalves/CODE/GIT/is-stevens-open-summary commit -m "docs(ai-summary): refresh rule, final mode and season gate" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"`

Rollout note: stored factsHash values stay valid across the deploy (D3), so a stored entry whose facts are unchanged stays current and makes no call. A call happens only where facts changed, under the 30 minute gap.

### Task 10: Deploy and post-deploy monitoring (owner requirement 2026-12-19)

The change is not done at deploy. After it, keep monitoring the refresh rule and the summaries it produces, to make sure they make sense.

- [ ] **Step 1: Gates and deploy.** Whole-branch xhigh review clean, then `npm run check:names`, `npm run type-check`, `npm test` all pass. Fast-forward main, push, deploy with `npm run deploy` on Node 24. Health ok, warmLoaded true.
- [ ] **Step 2: Monitor for a while (owner): every 20 minutes through the first full ski day, then at least morning, midday and after-close checks daily for 7 days, longer if anything looks off.** Each check reads only:
  1. `/api/v2/advice?day=today|tomorrow&resortKey=<key>` for all six resorts: an AI summary is present (`aiDecision` set) wherever the season is open. Any tile without one is investigated.
  2. On every hard stop the AI verdict equals the engine verdict, on both tabs.
  3. Call spacing from `[ai-summary] provider_call` log lines: no two calls for one resort+scenario under 30 minutes apart, except a stop start or clear (D7a).
  4. Spend from `ai_budget:ledger` in `app_state` (read-only SQL) against the $0.15 summary cap.
- [ ] **Step 3: Read every new summary for sense.** Each one must agree with the data shown on the page (road, lifts, alerts, snow), speak only about its own resort and day, explain a stop without softening it, and read as a past-tense recap after close. Log anything odd with the resort, time and text.
- [ ] **Step 4: Report to the owner, action items only.** Rollback if a summary is unsafe or nonsensical: `git revert` the merge and `npm run deploy` (not `AI_SUMMARY_ENABLED=false`, which hides every summary).

## Owner answers (2026-12-19)

1. Copy for the day-over recap and the stop summary: the Task 7 guidance (owner intent: a summary about the stop reasons, and how the day went).
2. Stop summary on Tomorrow: yes, both tabs (D7b).
3. Stop starts or clears inside the gap: call at once (D7a).
4. Tomorrow call for a closed in-season resort: from 16:20 local under the general rule (plan default, follows D1 and D2).
5. Missing required inputs: no call; the stored summary serves only while its verdict equals the engine verdict (plan default, safety).
6. AI reasons on a final verdict: accepted, no UI change (D7b).

## Owner answers (2026-12-20)

1. Mid-day triggers only: road open, closed or partly closed; the verdict level; lifts going from not posted to posted (once a morning). 30 minute gap stays.
2. End-of-day recap stays.
3. A hard stop changing reason under the same verdict does not call.
4. Summary calls start at 05:00 local (the first summary for today no later than 5 AM).
5. Follow-up, separate plan: before lifts post, when yesterday operations were assessed open from any source and neither resort nor road states a closure, the early verdict may be Probably yes with a caution to check lift operations.

Task 11 (narrow triggers) brief: is-stevens-open-summary .superpowers/sdd/2026-12-19-ai-summary-refresh/task-11-brief.md.
