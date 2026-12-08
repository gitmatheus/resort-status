# AI advisor: current pipeline (website, as of 2026-12-08)

What the AI advisor in `is-stevens-open` does today, which guardrails work, and why the owner has seen four kinds of mistakes. All source paths are relative to the `is-stevens-open` repo (read-only). Line numbers were checked against commit `678dc0f`.

Number labels:
- **[MEASURED: code]**: a constant or behavior read directly from source.
- **[DERIVED: code]**: arithmetic on code constants (for example, call counts from the schedule).
- **[ESTIMATE]**: a judgment or approximation. No production logs with token usage were available, so no number here is measured from logs.

Short version for the owner: the AI is free to override the rules engine, including on a closed road. Nothing checks its text against the data, and the checks that exist only log warnings. The tomorrow verdict is built from today's live data. The prompt and the engine both push toward "Your Call". The target design that fixes this is in [01-target-architecture.md](01-target-architecture.md).

---

## 1. Flow

```mermaid
flowchart TD
  S[Scheduler: refresh every 20 min, 5 min from 08:00 to 10:00<br/>03:00 to 23:30 local] --> B[buildContext today + tomorrow<br/>AdvisorContextBuilder.ts]
  B --> E[evaluateAdvisor: rules engine<br/>ResortConditionsAdvisor.ts:358]
  E --> C[(In-memory advisor cache<br/>engine result served at once)]
  E --> G{generateSummary gates<br/>ai-summary-service.ts:116}
  G -- "disabled / no key / resort closed / quiet hours" --> N[No AI]
  G -- "outside 06:00, 08:00, 10:00, 16:30 ±10 min<br/>and a same-day result exists" --> LKG[Serve last-known-good AI result]
  G -- "in window, or cold start" --> I[buildAISummaryInput<br/>ai-summary-prompt.ts:170]
  I --> H{Content-hash cache<br/>hash includes evaluationTimeIso}
  H -- "never hits" --> P[System prompt + boundary policy + user JSON]
  P --> M[Claude Haiku 4.5, forced tool generate_summary<br/>ai-summary-provider.ts:59]
  M --> V1{Schema validator}
  V1 -- fail --> R[Retry once, same prompt] --> V1b{Schema valid?}
  V1b -- fail --> N
  V1 -- pass --> SAN[Sanitizer: temporal, forbidden phrases,<br/>numeric scrub, provider scrub, formatting]
  V1b -- pass --> SAN
  SAN --> SEM[Semantic validator: 10 regex rules<br/>warn/rewrite only, nothing blocks]
  SEM --> OUT[Cache + last-known-good + stdout log]
  OUT -- "live mode only" --> APPLY[applyAISummaryToResult<br/>copies aiDecision, aiConfidence, agree flag,<br/>support text, narrative]
  APPLY --> UI[UI shows AI verdict + AI support text + AI narrative<br/>beside engine confidence, reasons, chips, icons]
```

Step by step:

| Step | Where | What happens |
|---|---|---|
| Refresh | `src/scheduling/operating-windows.ts:346-390`, `src/core/resorts/scheduling/default.ts:3-27` | Every 20 min on fixed boundaries from 03:00 (5 min from 08:00 to 10:00). Quiet from 23:30 to 03:00. [MEASURED: code] |
| Rules engine | `src/advisor/ResortConditionsAdvisor.ts:358-856` | Hard stops, then quality bracket, friction caps, blizzard and night caps, major-lift floor, confidence. Result cached and served immediately (`:963-967`). |
| AI enrichment | `src/advisor/ResortConditionsAdvisor.ts:870-917, 1018-1022` | Always awaited after the engine runs. Results are applied only when `AI_SUMMARY_SHADOW_MODE` is false (`:901`). Shadow mode still pays for the calls. |
| Gates | `src/services/ai-summary/ai-summary-service.ts:129-170` | (1) `AI_SUMMARY_ENABLED`, (2) API key, (3) `context.resortClosed`, (4) quiet hours, (5) schedule window or cold start, (6) evening freeze after 20:00 for today. |
| Input | `src/services/ai-summary/ai-summary-prompt.ts:170-324` | About 100 fields: engine decision, reasons and cautions (sent twice, `:211-212` and `:294-295`), road, ops (null for tomorrow), weather, snow, alerts, power, flags, freshness, schedule, signal summary, missing data, scraped resort text. |
| Prompt | `ai-summary-prompt.ts:22-84, 106-166` | A base prompt, three "skills" (`skills/*.ts`), the resort's `AI_CONTEXT.md`, and a per-call policy section that includes `Local time` with seconds (`boundary-rules-engine.ts:106-115`). |
| Model call | `src/services/ai-summary/ai-summary-provider.ts:59-73`; `src/core/config.ts:1178-1207` | `claude-haiku-4-5-20251001`, `temperature: 0.3`, `max_tokens` 500, 10 s timeout, forced `tool_choice` on `generate_summary`, system block with `cache_control` 1 h. [MEASURED: code] |
| Output schema | `src/services/ai-summary/ai-summary-types.ts:193-259` | `aiDecision` (6 values), `aiConfidence`, `aiAgreesWithDecision`, `supportText`, `summary`, `primaryReasons`, `cautions`, four nullable notes. |
| Post-processing | `ai-summary-service.ts:223-279` | Schema check, then one retry on schema failure, sanitizer, semantic validator, cache, log. |
| Display | `src/advisor/ResortConditionsAdvisor.ts:858-864`; `src/helpers/ui-advisor/advisor-tile-renderer.ts:110-114`; `src/helpers/ui-tiles/at-glance-sisosig.ts:56, 80, 84` | AI verdict, support text and narrative replace the engine's. Confidence, reasons, chips and signal icons stay the engine's. |

Defaults: `AI_SUMMARY_ENABLED` false (`config.ts:1183-1184`) and `AI_SUMMARY_SHADOW_MODE` true (`:1188-1189`). Production values live in Heroku config vars, which were not read. Since the owner has seen AI-specific mistakes, live mode was on in production at some point.

---

## 2. Guardrail inventory

"Works?" means: does it actually prevent the bad output from reaching the user?

### 2.1 Before the model

| Guardrail | Where | Targets | Works? |
|---|---|---|---|
| Resort-closed gate (no AI call) | `ai-summary-service.ts:136` | Paying for obvious "closed" days | **Yes**, but it is the only hard stop that skips the AI. The comment at `:88-90` and `docs/architecture/costs/api-cost-expectations.md:147-149` say hard stops skip calls; they don't. Road closed, extreme alert, rain-dominant, missing data, not-operating and power outage all call the AI, and the AI can override them. |
| Schedule windows 06:00, 08:00, 10:00, 16:30 (±10 min) | `ai-summary-service.ts:33-65, 148-157` | Cost | **Partly.** The peak 5-min refresh puts 3 cycles into the 08:00 and 10:00 windows, and the 16:20 and 16:40 boundaries both fall inside the 16:30 window (§4). |
| Evening freeze after 20:00 (today) | `ai-summary-service.ts:46-48, 160-170` | Cost | Yes, but there is no slot after 16:30, so it only affects cold starts. |
| Content-hash dedup | `ai-summary-cache.ts:18-21`; `ai-summary-service.ts:175-182` | Re-calling on unchanged data | **No.** The hash covers `evaluationTimeIso` (`ai-summary-prompt.ts:203`), plus freshness minutes and remaining minutes, which change every cycle. It never hits. |
| Last-known-good between windows | `ai-summary-service.ts:148-153`; `ai-summary-cache.ts:64-94` | Cost, empty tiles | **Harmful.** It serves the last AI verdict whatever the current data says. A 10:00 verdict is served until 16:30 even if the pass closes at noon (the engine verdict updates, but the UI shows the AI's). |
| Ops removed for tomorrow | `ai-summary-prompt.ts:229-243, 328-355` | Today ops leaking into tomorrow | Partly. Ops fields and ops-like reason strings are removed, but other live fields stay (§3, mistake c). |
| Trace-snow flag | `ai-summary-prompt.ts:357-369`; `skills/snow-conditions.ts` | "Fresh snow" on a dusting | Prompt only. The numeric scrub later turns "0.5 inches of snow" into "fresh snow" (§2.3). |
| Camera / phone / night-ski prompt rules | `ai-summary-prompt.ts:66-70, 82` | Fixes after commits `1555c0e`, `b02843f`, `b412088`, `3b7312d`, `30ef538` | Prompt only, plus partial sanitizer patterns. |
| Boundary policy (open/closed/daylight/time language) | `boundary/*.ts`; prompt section `ai-summary-prompt.ts:130-166` | Unsupported open/closed and time claims | Partly. It is injected as prompt text and checked by regex (semantic rules 6-7), which only warn. |
| Per-resort boundary configs | `boundary-rules-engine.ts:25-32` | Resort quirks | **Mt Baker has none.** Its `AI_CONTEXT.md` exists, but there is no `ai-boundary-config.ts`. |
| Resort text marked "most authoritative" | `ai-summary-prompt.ts:82`; builder `AdvisorContextBuilder.ts:513-531` | Using the resort's own report | **Risky.** The text is scraped, undated and untrusted, yet the prompt tells the model to trust it over station data. Road `details` and alert headlines also flow in as raw text. This is a prompt-injection and staleness surface. |

### 2.2 The model call

| Item | Where | Effect |
|---|---|---|
| Forced tool use | `ai-summary-provider.ts:68-69` | Guarantees a tool call. The schema has no length limits and no range limit on `aiDecision`. |
| System prompt caching (1 h TTL) | `ai-summary-provider.ts:67` | **Never caches.** The system prompt is about 10.5k chars, roughly 2.6k tokens [ESTIMATE], below Haiku 4.5's 4,096-token minimum (claude-api `shared/prompt-caching.md` §API reference table). It also changes every call: `Local time` with seconds, day phase and policy lines (`ai-summary-prompt.ts:130-140`). |
| `temperature: 0.3` | `ai-summary-provider.ts:64` | Rejected on newer models and API versions; see [04-migration-notes.md](04-migration-notes.md). |
| Timeout 10 s, `max_tokens` 500 | `config.ts:1200-1207` | A truncated response only logs a warning (`ai-summary-service.ts:212-214`). |

### 2.3 After the model

| Guardrail | Where | Targets | Works? |
|---|---|---|---|
| Schema validator | `ai-summary-validator.ts:22-79` | Shape, enums, agree-flag consistency | Yes for shape. **There is no range check:** any `aiDecision` is accepted, including GO on a closed road. |
| Retry | `ai-summary-service.ts:226-247` | Schema failures | Only on schema failure, with the same prompt and no feedback. It never fires for content errors. |
| Temporal rules | `sanitizer/rules/temporal-rules.ts` | Time-left, daylight language | Partial regex rewrites. |
| Forbidden phrases | `sanitizer/rules/forbidden-phrases.ts:6-36` | Night-ski "is open", phone, reopen predictions, counts | Deletes matches, which leaves fragments ("Good news: ."). |
| Boundary "forbidden conclusions" | `boundary/global-rules.ts:18-26`; `forbidden-phrases.ts:59-70`; `boundary-rules-engine.ts:97-100` | Invented times, inferred ops, outage durations | **No-op.** These are instruction sentences ("Do not invent exact times…") matched as literal regex against model output. They never match, and they are not in the prompt. |
| Cautious phrasing list | `global-rules.ts:29-33`; `boundary-rules-engine.ts:132` | Approved hedges | Unused anywhere. |
| Numeric scrub | `sanitizer/rules/numeric-scrub.ts` | Numbers in prose | **Counter-productive.** `:62` rewrites any "N inches of snow" (including 0.5) to "fresh snow", which undoes the trace-snow rule. Deletions leave broken sentences. `matchCase` gets an offset from the mutated string but reads the original (`:155`), so capitalization is wrong after an earlier edit. |
| Length limits | `sanitizer/sanitizer.ts:56-60` | Field length | Logged, not enforced. |
| Semantic validator, rules 1-7 | `semantic-validator/semantic-validator.ts:72-196` | Ops, road, tomorrow ops, fresh snow, open/closed claims | **Detects only.** Severities are `rewrite` or `warn`. No rewrite code exists. |
| Semantic rule 8: resort closed + GO | `semantic-validator.ts:198-209` | Wrong verdict | Dead code. Gate 3 already skips the AI when `resortClosed`, and the rule only warns anyway. |
| Semantic rule 9: road closed + not STAY | `semantic-validator.ts:211-220` | Wrong verdict | **Warn only.** It also fires falsely for tomorrow, where the engine's own answer is PROBABLY_NOT (`AdvisorHardStops.ts:207-226`). |
| Reject on `block` | `ai-summary-service.ts:276-279` | Anything | **Unreachable.** No rule emits `block`. |
| Not covered at all | n/a | Chains, temperatures, wind, night-ski availability, today/tomorrow words, verdict vs reasons | No checks. |

### 2.4 Observability and tests

- Logs go to stdout only (`ai-summary-service.ts:333-407`), without the input. Shadow mode cannot be evaluated later.
- `estimateCostUsd` uses Haiku 3.5 prices ($0.80/$4.00, `:92-96`); Haiku 4.5 is $1/$5 (claude-api `shared/model-migration.md` §Migrating to Claude Haiku 5.5). It also subtracts cache reads from `input_tokens`, which already excludes them (`shared/prompt-caching.md` §Verifying cache hits). Reads are always 0 here, so only the price table is wrong in practice.
- Tests: 6 files and roughly 100-110 test cases in `tests/services/ai-summary/` (unit tests for cache, prompt, validator, boundary, sanitizer, semantic validator). `tests/services/ai-summary/fixtures/` is empty. `tests/advisor/` has 4 files (about 1,650 lines) on the engine. No test runs the model, and there is no regression library. It was planned in `design/ai/guardrails/claude/prompt-pipeline-plan.md:557-563` and never built.
- The contradiction fallback ("contradiction detected → deterministic fallback") was planned in `design/adjustments/sisosig/ai-assisted/plans/advisor-ai-decision-logic-plan.md:643` and never built.

---

## 3. Root causes of the four mistake types

The owner has personally seen all four.

### (a) Wrong verdict

| Cause | Evidence |
|---|---|
| The AI owns the verdict, unbounded. The types call it an analyst that "can validate/correct deterministic decisions". The UI shows `aiDecision` over the engine's. | `ai-summary-types.ts:3`; `advisor-tile-renderer.ts:110-114`; `at-glance-sisosig.ts:56` |
| Hard stops don't stop the AI (except resort closed), and no code checks the AI's verdict against them. | `ai-summary-service.ts:136`; `ai-summary-validator.ts:22-79`; semantic rules 8-9 are warnings |
| The prompt contradicts itself: "recommendation must come from the input data… use the deterministic decision… only as cross checks" versus "advisorReasons and advisorCautions are guardrails. Do not contradict them." | `ai-summary-prompt.ts:48` vs `:72` |
| The prompt carries its own conservative bias: "Tie breaker: choose the safer recommendation", "GO… Should be rare". | `ai-summary-prompt.ts:56, 63` |
| A stale verdict is served after the data changes. | `ai-summary-service.ts:148-153` |
| Engine inputs are wrong for today: sky quality reads **tomorrow's** forecast first, even for today. This feeds today's chips, support text and signal summary. | `AdvisorDecisionEngine.ts:508-517` (used at `:695`, `:1050`; `AdvisorSupportText.ts:106-114`) |
| The UI mixes sources: AI verdict next to engine confidence, reasons, chips and icons. An AI STAY can sit beside reasons that argue PROBABLY_YES. `aiConfidence` is never shown. | `at-glance-sisosig.ts:80-87`; `advisor-tile-renderer.ts:121-130` |
| No eval or regression set exists, so prompt edits (`6120a7d`, `5df12c5`, `1555c0e`) ship unmeasured. | §2.4 |

### (b) Text facts that contradict the data (open/closed, snow, chains, night skiing)

| Cause | Evidence |
|---|---|
| No claim is checked against the data. The semantic validator is regex-based, and every rule only warns. | §2.3 |
| No rule exists for chains, temperatures or wind. | `semantic-validator.ts` (rules 1-9) |
| Night skiing: `nightSkiAvailable` is true whenever the resort has a configured window and the time is before its end (22:00 Stevens/Crystal, 22:30 Summit). The config has no day-of-week or season, so the flag is true on days without night skiing. Prompt-only fixes followed (`1555c0e`). | `AdvisorContextBuilder.ts:390-401`; `src/resorts/*/scheduling/scheduling-config.ts:22-31` |
| Snow: the numeric scrub turns any measured amount into "fresh snow", which undoes the trace rule (`923b9c4`). | `numeric-scrub.ts:62` |
| Resort text overrides measured data ("trust that over station data") and is undated. | `ai-summary-prompt.ts:82` |
| Reasons contain unfilled tokens (`{{SNOWFALL_24H}}`). The model sees "Recent snowfall: {{SNOWFALL_24H}} in last 24h" twice, and the number only appears elsewhere. | `ResortConditionsAdvisor.ts:675-680`; `ai-summary-prompt.ts:211, 294` |
| Raw external text (road notes, alert headlines) is injected as engine "reasons". | `AdvisorHardStops.ts:148-150, 212-214, 232-234` |
| The suppression lists never fire (forbidden conclusions) or leave fragments (forbidden phrases). | §2.3 |

### (c) Today/tomorrow mixups

| Cause | Evidence |
|---|---|
| The tomorrow payload carries today's live data: road status and details, `currentTempC`, wind falling back to the current observation, all alerts, the scraped resort text and `nightSkiHours`. | `ai-summary-prompt.ts:216-227, 247, 252-253, 272-275, 307-309, 322` |
| The engine reads tomorrow's sky forecast for today. | `AdvisorDecisionEngine.ts:512-517` |
| One system prompt holds both scenarios' rules, and the "Scenario" line sits in a per-call block next to a wall-clock timestamp. | `ai-summary-prompt.ts:53, 130-140` |
| "Tomorrow" is keyed by scenario name, not by target date. The same-day check prevents the worst rollover (`ai-summary-cache.ts:50-80`), but the prompt never states the target date. | `ai-summary-cache.ts:64-81` |
| Semantic rule 9 pushes tomorrow toward STAY on today's road closure, against the engine's design. | `semantic-validator.ts:211-220` vs `AdvisorHardStops.ts:207-226` |

### (d) Wishy-washy, hedging, too many YOUR_CALL

| Cause | Evidence |
|---|---|
| Prompt bias: "Tie breaker: choose the safer", "GO … should be rare", "UNKNOWN or downgrade confidence", mandatory "may/might/could" for night skiing. | `ai-summary-prompt.ts:52, 56, 63, 66` |
| The engine's fallback is YOUR_CALL: any unclassified signal mix becomes "mixed". The bracket never returns "bad", so the quality path can't say STAY. | `AdvisorDecisionEngine.ts:829-831, 836-844` |
| YOUR_CALL caps: ops unknown, severe alert, blizzard, any time inside the night-ski window. | `AdvisorDecisionEngine.ts:917-951`; `ResortConditionsAdvisor.ts:591-605` |
| A YOUR_CALL floor: 4+ major lifts lifts PROBABLY_NOT and STAY up to YOUR_CALL. | `AdvisorDecisionEngine.ts:496-503`, called at `ResortConditionsAdvisor.ts:786` |
| YOUR_CALL is defined vaguely ("mixed signals, rider preference matters"), with no requirement to say what the toss-up is. | `ai-summary-prompt.ts:61` |
| Hedge-shaped design intent ("cautious phrasing"), and no metric for assertiveness. | `global-rules.ts:29-33` |

Design notes already in the repo agree with this diagnosis. `design/refactors/advisor/smarter-tiers-for-advisor-decision-engine.md:1-40` says the engine's few enums "guarantee contradictions" and the support text is "a second decision engine". `design/ai/guardrails/claude/prompt-pipeline-tech-spec.md:474-479` shows the daylight-language example the sanitizer was meant to rewrite.

---

## 4. Call volume and cost (current design)

Schedule arithmetic, per resort and scenario, on the 03:00-anchored refresh grid [DERIVED: code]:

| Slot (±10 min) | Refresh cycles inside the window | Calls |
|---|---|---|
| 06:00 | 06:00 | 1 |
| 08:00 | 08:00, 08:05, 08:10 (5-min peak) | 3 |
| 10:00 | 09:50, 09:55, 10:00 (5-min peak) | 3 |
| 16:30 | 16:20, 16:40 (both exactly 10 min away; minutes are floored, `helpers/timezone.ts:102-108`) | 2 |
| **Per resort per scenario per day** | | **9** |

- Upper bound: 9 × 2 scenarios × 5 resorts = **90 calls/day** [DERIVED: code]. Add cold starts after each dyno restart or deploy: one call per resort and scenario, since the cache is in memory. Subtract days and slots where `resortClosed` is true, and seasonal closures.
- Realistic: **60-90 calls/day** [ESTIMATE]. The owner's spec uses 40-80.
- Tokens per call: about 2.6k system + 1.3k user JSON + tool schema, so roughly **4.3k input** (uncached; it can't cache) and **~250 output** [ESTIMATE]. These come from a character count of the prompt sources (10.5k chars) and a representative input built from `ai-summary-types.ts` (~4k chars), not from logs.
- Cost at Haiku 4.5 ($1/$5 per MTok): about $0.0056 per call, **$0.35-0.60/day, $10-18/month** [ESTIMATE].
- The repo's own docs are stale. `src/services/ai-summary/docs/fetching-and-caching.md:205-220` describes a 4-hour tomorrow interval that commit `61d8d82` replaced with the fixed schedule. `docs/architecture/costs/api-cost-expectations.md:133-137, 162-176` lists Haiku 3.5 prices and an ~800-token cached system prompt. Neither matches the code.

## 5. Evidence from history

| Commit | Date | What it patched | Mistake type |
|---|---|---|---|
| `1555c0e` | 2026-03-21 | Night-skiing prompt guardrail | b |
| `b412088`, `3b7312d`, `b02843f` | 2026-03-10 to 03-21 | Camera suggestions for resorts without cameras | b |
| `30ef538` | 2026-03-21 | Resort-summary text plus phone-call phrases | b |
| `5df12c5` | 2026-03-17 | `suspectLiftStatus` and contextual warnings in the prompt | b, c |
| `6120a7d` | 2026-03-19 | Prompt rewrite with DO / DO NOT examples | d |
| `923b9c4` | 2026-03-23 | Trace snowfall (prompt + semantic rule 4b) | b |
| `61d8d82` | 2026-03-25 | Fixed AI windows plus numeric-scrub replacements | cost, b |

Each fix was a prompt line or a regex, with no test that runs the model. 16 commits touched `src/services/ai-summary` between 2026-03-14 and 2026-03-25.
