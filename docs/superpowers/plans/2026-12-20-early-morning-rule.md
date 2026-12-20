# Early Morning Assessed-Open Rule Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Before lifts post today, a resort whose operations were assessed open yesterday (from any source), with no closure stated by the resort or the road, may reach Probably yes, always with a check-lift-operations caution. It never infers OPEN.

**Architecture:** A small store, `assessed-operations.ts`, notes "assessed open" per resort and local day from the final DayStatus (rules, or the decider's live merge), keeps it in memory and persists it to app_state. A boot seeder restores it. `normalizeResortOperations` turns "yesterday was assessed open" into a new optional contract field, `assessedOpenYesterday`. The advisor reads it only in a new before-open ceiling step, and the AI summary reads it only as an input fact. DayStatus answers, status surfaces and the deterministic verdict are not changed.

**Tech Stack:** TypeScript, Node, ts-node test runner (`npm test`), history recorder and app_state (memory store in tests).

**Spec:** the owner rule of 2026-12-20, quoted below, and docs/ai/08-before-open-gap-rules.md.

> "Only when we could assess operations yesterday and the resorts nor roads states closures. I say assess operations because for some resorts, sometimes that info comes from sources other than the lift operations. Example: Yesterday was great, today we have snow, road is feasible, that should be a probably yes, with the warning to check the resort lifts operations."

**Extension point (decided):** a new evidence value on the operations contract (`assessedOpenYesterday`), used by a new ceiling step next to `applyFeedOnlyClosureCeiling`.
1. `resolveRecentRunEvidence` is rejected: it only runs inside the lift-feed gap, which ignored feeds never reach (before-open-gap.ts:125).
2. The DayStatus layer is rejected: S1 and S2 feed the status line and the decider, and rule 4 forbids changing them.

## Global Constraints

1. Repo: /Users/matheusgoncalves/CODE/GIT/is-stevens-open. Branch `feat/early-morning-assessed-open`, cut from `main` only after feat/ai-summary-refresh is merged (Task 0).
2. Never use single-character names, in source, tests or snippets. `npm run check:names` must pass.
3. No `/**` JSDoc in new code; use `//` comments. Never remove existing comments.
4. No em or en dashes in code, comments, copy or docs.
5. No provider or resort names in shared code (src outside src/resorts). Tests may use resort keys.
6. Tests use only DATABASE_URL_TEST=postgres://localhost/resortstatus_test. This plan needs no DB test: it uses the memory store.
7. No billed AI calls in tests: no provider client, or `FakeClient` only.
8. Never infer OPEN. The new evidence only lowers or sets `aiCeiling` (at most PROBABLY_YES) and adds a caution. S1 to S5, R1 to R4, the status surfaces and `result.decision` are unchanged.
9. The existing caps stay: a missed day gives YOUR_CALL, no recent runs gives PROBABLY_NOT, and the most cautious ceiling wins (`capAi`).
10. Every git command uses `git -C` with a literal absolute path.
11. Every commit message ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
12. The caution copy is a placeholder marked OWNER COPY until the owner approves it.

## Review Focus

1. **Feed error or no feed before open.** The resort states nothing, so "no closure" cannot be confirmed. Expect no assessed ceiling and no caution. Tested in Task 3.
2. **Weak open readings.** An S1 OPEN that comes only from Scheduled lifts (`S1_LIFTS_SCHEDULED`), or S1 ON_HOLD, never counts as assessed open. Tested in Task 2.
3. **Midnight rollover.** A DayStatus computed at 23:59 local notes that local day, never the next one. Tested in Task 2.
4. **Inside the lift window or in the night-start window.** No assessed ceiling. Tested in Task 3.
5. **Repeated DayStatus computations.** app_state is written once per resort per day, not on every computation. Tested in Task 1.

---

### Task 0: Branch precondition

- [ ] **Step 1:** Run `git -C /Users/matheusgoncalves/CODE/GIT/is-stevens-open merge-base --is-ancestor feat/ai-summary-refresh main && echo ok`. Expected: `ok`. If it fails, stop: `isSeasonOpenForAI` and the 05:00 start gate are not on main yet.
- [ ] **Step 2:** Create the worktree and branch from main.
- [ ] **Step 3:** Re-check the anchors this plan names. They were verified on feat/ai-summary-refresh at af11de17 and may have moved: before-open-gap.ts:63-81 and :141-169, ResortConditionsAdvisor.ts:943 and :1225-1250, mode.ts:106-119, ai-gating.ts:150-157, ai-summary-prompt.ts:69 and :271-288, content-checks.ts:168-171.

### Task 1: Assessed-operations store (memory, app_state, boot restore)

**Files:**
- Create: `src/services/resort-operations/assessed-operations.ts`
- Test: `tests/assessed-operations.test.ts`

**Interfaces:**
- Consumes: `withHistoryRecorder` (history/observe-safe), `stateView.entries` (history/views), `registerBootSeeder` (history/warm-seeders) and `localDateKey` (helpers/timezone). It follows the pattern in status-decider/state.ts:108-200.
- Produces:
  - `export type AssessedOpenSource = "lift_runs" | "resort_status" | "status_decider";`
  - `export interface AssessedOpenDay { date: string; source: AssessedOpenSource; notedAt: string }`
  - `export interface AssessedOpenRecord { resortKey: string; days: AssessedOpenDay[] }` (newest first)
  - `export const ASSESSED_OPEN_STATE_PREFIX = "assessed_open:";`
  - `export const ASSESSED_OPEN_DAYS_KEPT = 2;`
  - `export function noteAssessedOpen(resortKey: string, now: Date, timezone: string, source: AssessedOpenSource): void`
  - `export function wasAssessedOpenOn(resortKey: string, dateKey: string): boolean`
  - `export function restoreAssessedOperations(): void`
  - `export function _resetAssessedOperationsForTests(): void`

- [ ] **Step 1: Write the failing tests.** Use the harness shape of tests/history/warm-start.test.ts, with the synthetic key `"test-resort"`, `DAY = "2026-12-18"` and the LA timezone.
  1. `noting today makes today assessed, never yesterday`.
  2. `a second note the same day keeps the first source and writes app_state once`: record `putState` calls through `setHistoryRecorderForTests`. Note lift_runs, then status_decider twice. Assert one write, to key `assessed_open:test-resort`, with source lift_runs.
  3. `only the two newest days are kept`.
  4. `persisted and restored after a restart, with history consumers off`: use `bootstrapHistory`.
  5. `a malformed stored value is skipped`: no throw, and `wasAssessedOpenOn` is false.
  6. `live notes merge with restored ones`.
- [ ] **Step 2:** Run `npm test -- tests/assessed-operations.test.ts`. Expected: FAIL, the module is missing.
- [ ] **Step 3: Implement.**
  1. Keep a `Map<string, AssessedOpenDay[]>` in memory.
  2. `noteAssessedOpen` adds the local date only when it is absent, then calls `putState` through `withHistoryRecorder`. That path is leader-only and never throws.
  3. `restoreAssessedOperations` validates entries: a `YYYY-MM-DD` date, a known source and a parseable `notedAt`. It skips a malformed entry with a `console.warn` that names no data. It unions valid entries with the live ones (live wins on the same date), then trims to the 2 newest days.
  4. Register `registerBootSeeder("assessed-operations", ({ loaded }) => { if (loaded) restoreAssessedOperations(); })` with a `//` comment.
- [ ] **Step 4:** Run the tests again. Expected: PASS.
- [ ] **Step 5:** Commit as `feat(operations): persist operations assessed open per resort and local day`.

### Task 2: Note assessed open from the final DayStatus

**Files:**
- Modify: `src/services/resort-operations/assessed-operations.ts`
- Modify: `src/services/day-status/mode.ts:106-119` (computeSafely, right after `decidedOrRules`)
- Test: `tests/day-status/assessed-open-recording.test.ts`

**Interfaces:**
- `export function assessedOpenSourceOf(dayStatus: DayStatus): AssessedOpenSource | null`. The rules, in order:
  1. S3 YES_RAN gives `"status_decider"` when its source is ai, else `"lift_runs"`.
  2. S1 OPEN with source ai gives `"status_decider"`.
  3. S1 OPEN with any other source, and a rule that is not `S1_LIFTS_SCHEDULED`, gives `"resort_status"`.
  4. Anything else, ON_HOLD included, gives `null`.
- `export function noteAssessedOperations(dayStatus: DayStatus, inputs: Pick<DayStatusInputs, "resortKey" | "now" | "timezone">): void`. It never throws.
- Where the final merged answers live: `computeSafely` (mode.ts:110) returns `decidedOrRules(computeDayStatus(inputs), inputs)`. In decider live mode that value is `mergeDecision` (status-decider/live.ts:33-39).

- [ ] **Step 1: Write the failing tests.** Build inputs with `buildDayStatusInputs`, as tests/before-open-gap.test.ts does.
  1. Rules S1 OPEN with lifts running notes resort_status.
  2. A tracker run notes lift_runs.
  3. A Scheduled-only S1 OPEN and an S1 ON_HOLD never count.
  4. An ignored lift feed showing lifts open never counts by rules.
  5. A decided S1 OPEN for an ignored-feed resort notes status_decider. Use `registerDayStatusDecision`, and reset it with `registerDayStatusDecision(null)` in `finally`.
  6. DAY_STATUS_MODE off notes nothing.
  7. At 23:59 local, only that local day is noted.
- [ ] **Step 2:** Run the tests and confirm they fail.
- [ ] **Step 3:** Implement. Call `noteAssessedOperations(day, inputs)` in `computeSafely`, with the comment: "Operations assessed open today, from rules or the decider's live merge, for tomorrow's before-open ceiling (owner rule 2026-12-20). Reads answers only; changes none."
- [ ] **Step 4:** Run those tests plus tests/day-status/parity.test.ts and tests/untrusted-lift-feed.test.ts. Expected: PASS, no output change.
- [ ] **Step 5:** Commit as `feat(day-status): note operations assessed open from the final DayStatus`.

### Task 3: Evidence value, before-open ceiling, caution, AI season gate

**Files:**
- `src/services/resort-operations/before-open-gap.ts`, `types.ts:44-46`, `service.ts:141-170`
- `src/advisor/AdvisorTypes.ts`, `AdvisorContextBuilder.ts:597-600`, `AdvisorDecisionEngine.ts`, `ResortConditionsAdvisor.ts:943` and after :1250
- `src/services/ai-summary/ai-gating.ts:150-157` (`isSeasonOpenForAI`)
- Tests: `tests/early-morning-assessed-open.test.ts`, `tests/services/ai-summary/ai-season-gate.test.ts`

**Interfaces:**
- `export const ASSESSED_OPEN_YESTERDAY_CAUTION = "<OWNER COPY>";` with the comment `// OWNER COPY: owner approval pending (2026-12-20).` Proposed text: "Operations ran yesterday, but today's lift status isn't posted yet. Check the resort's lift operations before you go."
- `export function resolveAssessedOpenYesterday(resortStatus, now, scheduling, resortKey, operatingReason, opensToday): boolean`. It is true only when all of these hold:
  1. scheduling and resortKey are set;
  2. the operating reason is PENDING_HOURS;
  3. it is not the night-start window;
  4. resortStatus is present and has no error;
  5. there is no explicitClosure and no operationsClosure;
  6. the override is neither SEASON_OVER nor PRE_SEASON;
  7. opensToday is null (lifts not posted);
  8. `wasAssessedOpenOn(resortKey, previous local date)`.
  It does not depend on `isLiftFeedIgnored`.
- `NormalizedResortOperations.assessedOpenYesterday?: boolean` and `AdvisorContext.assessedOpenYesterday?: boolean`. Present only when true, today only.
- `RuleId.CEILING_ASSESSED_OPEN_YESTERDAY`.
- `export function isAssessedOpenBeforeOpen(context): boolean`. It is true when the scenario is today, the field is true, the road is not closed, and either feedOnlyClosure is null or (evidence is not no_recent_runs and missedDay is null).
- `applyAssessedOpenCeiling(decision, scenario, context, state)`. It pushes the RuleId, calls `capAi("PROBABLY_YES")`, adds the caution and returns `capAt(decision, "PROBABLY_YES")`. Call it right after `applyFeedOnlyClosureCeiling`.
- `isSeasonOpenForAI`: add `if (context.assessedOpenYesterday === true) return true;`. This is the AI gate only.

- [ ] **Step 1: Write the failing tests.**
  1. A lift-read gap assessed yesterday gives the Probably yes ceiling, the caution and the rule.
  2. Not assessed: unchanged.
  3. A missed day yesterday wins with Your call.
  4. No recent runs wins with Probably not.
  5. An ignored feed with OPEN_FOR_SEASON and assessed gives Probably yes with the caution. Without the note the ceiling is undefined, which pins today's behaviour.
  6. Season gate: an ignored feed with no override is true with the note and false without it.
  7. Each of these disqualifies: a stated CLOSED_TODAY, a stated PRE_SEASON, an explicit closure, the SEASON_OVER override and the PRE_SEASON override.
  8. Road closed: a STAY hard stop and no caution.
  9. A feed error or no feed: no assessed ceiling.
  10. Inside the lift window, or in the night-start window: no assessed ceiling.
  11. DayStatus, the status and `result.decision` are equal with and without the note.
  12. The note survives a restart.
- [ ] **Step 2:** Run the tests and confirm they fail.
- [ ] **Step 3:** Implement. Compute the field in `normalizeResortOperations`, today only. Map it in `buildContext` only when true.
- [ ] **Step 4:** Run those tests plus tests/before-open-gap.test.ts, tests/untrusted-lift-feed.test.ts and tests/advisor. Expected: PASS.
- [ ] **Step 5:** Commit as `feat(advisor): Probably yes ceiling before lifts post when operations were assessed open yesterday`.

### Task 4: AI input fact, prompt rule, content checks, rules doc

**Files:**
- `src/services/ai-summary/ai-summary-types.ts:89-96`, `ai-summary-prompt.ts:69` and `:271-288`, `content-checks.ts:168` (comment only)
- `/Users/matheusgoncalves/CODE/GIT/resort-status/docs/ai/08-before-open-gap-rules.md` (new row G7)
- Tests: `tests/services/ai-summary/content-checks.test.ts`, `tests/early-morning-assessed-open.test.ts`

**Interfaces:**
- `operations.operatedYesterday?: true`, with the comment: "Today before lifts post: operations were assessed open yesterday from any source, and no closure is stated. Present only then; always with liftStatusNotPosted."
- In `buildAISummaryInput`, set `assessedOpen = !preOpen && isAssessedOpenBeforeOpen(context)`. Then:
  1. `closed` is false when the resort is pre-open, in the gap, or assessedOpen;
  2. `liftStatusNotPosted: true` is set when in the gap or assessedOpen;
  3. `operatedYesterday: true` is set when assessedOpen.
- Prompt rule 4 gains one sentence: "operations.operatedYesterday means the resort operated yesterday and today's lift status is not posted yet: you may say it operated yesterday and that today's lift status is not posted yet, never say it is open today or that lifts are running, and tell the reader to check the resort's lift operations."
- `OPEN_CLAIM_BEFORE_OPEN` and `OPENING_TIME_IN_PROSE` stay. They fire for this case because `liftStatusNotPosted` is set. Note that "lifts running yesterday" trips the open-now pattern, so the prompt steers the AI to "operated yesterday".

- [ ] **Step 1: Write the failing tests.**
  1. The input facts are set with the note and absent without it.
  2. These must flag: "The resort is open with fresh snow.", "Lifts are running." and "Lifts running yesterday and today." (open claim), and "Lifts open at nine." (opening time).
  3. This must pass: "The resort operated yesterday and today's lift status is not posted yet. Check the resort's lift operations before you go."
  4. The caution shows on AI days, through `mergeSafetyCautions`.
  5. The facts hash changes with the fact.
  6. The prompt names the fact.
- [ ] **Step 2:** Run the tests and confirm they fail.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npm test && npm run type-check && npm run check:names && npm run lint`. Expected: all pass.
- [ ] **Step 5:** Commit as `feat(ai-summary): operated yesterday fact before lifts post, open claims still checked`.
- [ ] **Step 6:** Add docs/ai/08 row G7: "Gap or ignored lift feed, operations assessed open yesterday (any source), no stated resort or road closure | AI ceiling Probably yes (rules keep Your call); G2 and G3 still win | Caution: OWNER COPY". Commit in resort-status.

## Open owner questions

1. The caution copy (OWNER COPY).
2. Whether "Only when" tightens the current rule: lift-tracked resorts already reach the Probably yes AI ceiling before open with recent or unsure evidence (G1). Recommended: keep G1 as it is.
3. Rules-only fallback (AI off or failed): it stays at Your call. Recommended: keep.
4. Ignored feed with OPEN_FOR_SEASON and nothing assessed: the AI ceiling before open is currently Go (no cap). Recommended: cap at Probably yes before lifts post, as a one-line follow-up.
5. The AI season gate, when assessed open yesterday is true and there is no override. Recommended: allow it. For ignored-feed resorts the only source is the decider's live merge.

## Owner answers (2026-12-20)

1. Caution copy: the shorter line, "Lift status not posted yet. Check the resort before you go."
2. Keep G1 as is (recent lift runs keep the Probably yes AI ceiling); do not tighten.
3. Ignored-feed resort with the override and nothing assessed: cap the AI at Probably yes before lifts post, same as the others. In scope (Task 3).
