# P15 AI status decider: rulings and owner items

Copied from the SDD ledger on 2026-12-16 when the plan finished (branch `feat/ai-status-decider`, head f6e51f9). The ledger itself was scratch and is deleted. Each ruling reads: what was decided, why, what it costs if wrong.

## Before live mode (shadow is safe without these)

1. Decider state is per process and restored only at boot. With more than one web process, non-leaders serve the rules answer and a refresh can flip the answer. Confirm one web process, or read decided state from the store on non-leaders.
2. AI reason text is checked lexically only (length, markup, links, dashes, numbers), not for meaning. Review stored shadow reasons before live; consider a guard for prediction and openness words on non-open answers.
3. A verified AI R1 OPEN is not netted by an active closure alert when the rules do not read the road closed; a stale road report is not treated as unsupported.
4. Override check counts and net firings: the go-live gate (fallbacks plus checks at most 10%) is inflated by override firings, and net firings are not countable in the daily report.
5. Boot window: before the first noted build, sheet-fact nets do not apply; live rebuild lags one build.
6. Check database headroom: each decision row stores the whole fact sheet (median 3.4 KB, max 13.1 KB), kept 60 days.

## Owner follow-ups (existing behavior, not this branch)

1. Owner follow-ups (outside this plan unless owner says): advisor should surface source conflict context ("agency says open, resort says closed"); C3b shows the evening rule can hide a lift reading Open (fact sheet gap).
1. Owner follow-up (not this branch): off mode shows S1 OPEN while lifts are only Scheduled (A8 rule, legacy fixture A8-stevens-delayed-opening-scheduled-in-window); label NOT_YET_OPEN.
1. Hand-off note for owner: in live, the headline now follows the merged S1. Whistler cases with lifts Scheduled all day show OPEN_NO_SNOW instead of the legacy OPEN, and S1 UNKNOWN gives an UNKNOWN headline.
1. Owner follow-up: rules alone (off mode and any whole-call fallback) answer S1 OPEN when the lift feed shows lifts open but the resort text says closed today.

## Deferred minors

1. Task 0b: minor (deferred): no test for main/fetch path (dev-only script)
1. Task 0b: minor (deferred): test hardcodes whistler-blackcomb instead of UNLAUNCHED_RESORT_KEYS
1. Task 0b: minor (deferred): VOLATILE_KEYS includes generic 'timestamp'
1. Task 0c1: minor (deferred, scheduled): scan skips interface/type alias/enum/namespace/NamespaceExport names; add them plus tests (catch destructuring, interface, type alias) in the 0c final sweep dispatch, then rename any new hits
1. Task 0c: minor (deferred): pre-existing cryptic two-letter names (ia, ib, dd, daily0 in src/history) not flagged by scan; list in task-0c-history-report.md
1. Task 0c-history: minor (deferred): generic helper names Value/Item/Result; runQuery inner callback param reuses outer name in pg-store.ts (624,664,689,757) as old q did; obs in report-queries.ts:64
1. Task 0c-helpers: minor (deferred): recent-snow-calculator.ts:2136 reduce param intervalIn repeats loop var name; generic value/channel/character names in small helpers
1. Task 0c-advisor+fetchers: minor (deferred): generic type params Input/Output/Option; sortAlerts<Alert> reads like concrete type; vague 'levels' in eccc-elevation-method
1. Task 0c-src-rest+public+scripts: minor (deferred, add to final sweep): public/app.js:1550 new shadow '(response)' over const response at :1485, rename to partResponse; generic names entry/value/candidate/rowValue
1. Task 0c-tests-history: minor (deferred): generic message/value/key/child params; leader-lock.test.ts:68 refusal shadow pre-existing
1. Task 0c-tests-fetchers: minor (deferred): pre-existing no-shadow hits eccc-forecast-build.test.ts:372 mid, eccc-forecast-job.test.ts:396 failures, :715/735/806 mkdirSync; generic Value/Result/text/numberValue
1. Task 0c-tests-daystatus: minor (deferred, add to final sweep): cryptic '_a' in destructuring '{ decidedAt: _a, ...advisorDayStatus }' (should be _decidedAt); pre-existing shadows closure-context.test.ts:195, travel.test.ts:181, ai-summary-service.test.ts:351, eccc-forecast.test.ts:25
1. Task 0c-tests-root-nz: minor (deferred): 'kid' in ui-weather-attribution.test.ts (childNode better); pre-existing '_v' at :220; pre-existing shadow reddit-keywords-and-chips.test.ts:194 post
1. Task 0c-sweep: minor (deferred): tests/day-status/wiring.test.ts:299 '_b' cryptic (two chars, not flagged)
1. Task 0c-sweep: minor (deferred): id-length in src misses shorthand destructuring and type params; only check:names (run in build) catches them
1. Task 1: minor (deferred): no advisor-level test pins 'Weather alert data is stale' caution for old empty alert results (§8.3 change)
1. Task 1: minor (deferred, pre-existing): ignoreStale reset for alerts checks requiredInputs.weatherAlerts before it is assigned (AdvisorContextBuilder.ts:437 vs :444)
1. Task 1: minor (deferred): feedState/alertsFetchedAt now in /api/status JSON via roadAlertAssessment (expected API payload change)
1. Task 1: minor (deferred): stale-fallback-time.test.ts patches module exports (CommonJS-only)
1. Task 2: minor (deferred): base/upper snow-to-open buckets in hash go beyond brief (churn on snowy nights).
1. Task 2: minor (deferred): BLOCK_ORDER exported but unused.
1. Task 2: minor (deferred): parity test label strip drops first char when item has no ": ".
1. Task 2: minor (deferred): station line prints "null F" when temperature missing.
1. Task 2: minor (deferred): history-view predicate restated in calendar-blocks.ts:89.
1. Task 3: minor (deferred): worstCaseCostUsd prices input at 1.0x though 5-minute cache writes bill 1.25x; carry to Task 6 dispatch (budget projection must not under-count worst case).
1. Task 3: minor (deferred): 3 unknown-model warnings in test output.
1. Task 4: minor (deferred): answer-enum arrays in prompt.ts not compile-checked against day-status types.
1. Task 4: minor (deferred): verifier joins excerpt and values with a space; a quote can span both.
1. Task 4: minor (deferred): shared entity decoder lacks &rsquo; &ldquo; &hellip; &apos; &ndash; (Review Focus 3); watch evidence failures in Task 10 eval.
1. Task 4: minor (deferred): retry test asserts cost only > 0.
1. Task 5: minor (deferred): resolveTravelTile param type widened (road-action-helpers.ts), outside file list, types only.
1. Task 5: minor (deferred): override records firings for S1-S5 even when AI agreed.
1. Task 5: minor (deferred): evidence source loosely typed in merge trace.
1. Task 5: minor (deferred): expected timeout line printed under "[ai-summary]" prefix in test output.
1. Task 5: minor (deferred): fallback/budget results share surfaces object with rules.
1. Task 6: minor (deferred): parallel today/tomorrow summary calls can overshoot a cap by one call (reserve-then-reconcile would close it).
1. Task 6: minor (deferred): monthly 80% check ignores worst case.
1. Task 6: minor (deferred): no tests for DST-day rollover, a budget of 0, or the once-per-day log marker surviving restart.
1. Task 6: minor (deferred): summary spend booked before restore merges by max, slight undercount at boot.
1. Task 7: minor (deferred): misplaced comment at pg-store.ts:371.
1. Task 7: minor (deferred): memory adapter costUsd not rounded to 6 decimals like numeric(10,6).
1. Task 7: minor (deferred): exportRange/transfer do not carry status_decisions.
1. Task 8: minor (deferred): 7 minors in task-8-review.md (shadow byte-identical test skips noteStatusBuild path via nowOverride; scheduler order test bypasses refreshCachesForResort; decider ignores deps.now; others).
1. Task 8: minor (deferred): decider awaited before advisor, up to 60 s per resort when slow; budget refusals debounced like calls (Whistler midnight before Pacific reset).
1. Task 8: minor (deferred): live rebuild obeys snapshot-refresh rules (5-min per-resort window; dropped if upstream call needed), residual lag up to about 5 min or one TTL in rare cases.
1. Task 9: minor (deferred): check id list in decision-report.ts:146 duplicates CheckId from merge.ts:12.
1. Task 9: minor (deferred): CLI day regex accepts impossible dates (2026-02-31).
1. Task 10a: minor (deferred): readPriorSpendUsd returns 0 on any readdir error, not only ENOENT (should fail closed).
1. Task 10a: minor (deferred): case files cast, not validated.
1. Task 10a: minor (deferred): no explicit "1x passes" cap assertion (covered indirectly).
1. Task 11a: minor (deferred): echo stub keeps rules closedDirection when R1 answer is UNKNOWN.
1. Task 11a: minor (deferred): any non-production NODE_ENV enables the stub when AI_STATUS_STUB=echo.
1. Task 10b1: minor (deferred): scripts/status-decider-eval imports test helpers from tests/.
1. Task 10b1: minor (deferred): StatusResponse cast in scenario-moments.ts; scripts and tests import each other.
1. Task 10c1: minor (deferred): recompute relies on a 200-row, 48 h same-day window; coverage and final blanked on the moment day; loose casts in row spread.
1. Eval fix3: minor (deferred): 'SR 542 open, closed at the Hwy 9 junction' reads open (the closure clause names another road).
1. Task 12: minor (deferred): conflict reasons cannot name times until the road block carries local times; number check accepts any number anywhere on the sheet.
1. Eval fix3: minor (deferred): 'SR 542 update. Closed at Glacier.' reads null (sentence end splits); 'never opened' not caught.
1. Eval fix3: minor (deferred): 'cannot open' reads open (add cannot/can not to negations); 'SR 542 is open. Not open past Glacier.' reads open (sentence-break class).
1. Task 12: minor (deferred): decision-report isUncertainValue duplicates reason-check isUncertain.
1. Task 12: minor (deferred): reason lost when the lifts tile returns null or the travel tile has no action marker.
1. Task 12: minor (deferred): stamp-strip lookahead uses \s, so an ISO date followed by an HH:MM value on the next line is not stripped (no impact seen).
1. Eval fix 4: minor (deferred): S4 lift-free without allowlist; inferred PRE_SEASON counts as stated closure (latent); prompt S1 rule 5 vs READING 9 precedence; S5_LATER night session from hours alone; readiness gated on a lift feed not on the sheet; scenario-d5 coverage loss.
1. Eval fix 4: minor (deferred): override OPEN with a usable lift feed shows S1 UNKNOWN for a resort whose feed does not reflect operations (owner may decide override OPEN always shows OPEN).
1. Task 12: minor (deferred): 429 x5 would also abort an eval run; 4xx body without inner message keeps request id so the abort would not trigger.
1. Task 12: minor (deferred): a bare CR separator without LF stays one line and could put a CR inside a reason (the escaped render shows it as whitespace).
1. Eval fix 5: minor (deferred): retries do not record their own fallback reason; a netted AI answer shows as rules_fill (net firings not countable in the daily report).
1. Eval fix 5: minor (deferred): after a boot, before the first noted build, the sheet-fact nets do not apply (first cached build can serve R3 OPEN_EXPECTED on a failed alert feed; live.test.ts:341); power and road-conflict facts lag one build. S5 RUNNING not in RUNNING_NOW_VALUES.
1. Eval fix 5: minor (deferred, document in 07): after a raise the page colour can stay closed under an OPEN headline (safe direction).
1. Parallel runner: minor (deferred): stopOnError comment names the wrong booker (runSlot books); a thrown call leaves a gap in the record.
1. Eval: minor (deferred): scripts/status-decider-eval/question-sets.ts keeps its own QUESTION_IDS. I3 changes every hash once at deploy (one extra call per resort).

## Rulings, in order

1. | Global vs SDD | Plan: "Commits: Claude only (subagents never commit)"; SDD template: implementer commits | see Ruling 1 |
1. | Global | message file path names an old session scratchpad | see Ruling 2 |
1. | Spec vs plan | spec §7.2/§8.3 "~1,500 chars per block"; plan feeds Resort Notices whole (<= 12k), adds observed_weather, snow_report context only | see Ruling 3 |
1. Ruling 1: implementers never commit; they stage nothing, write `task-N-commit-msg.txt` in this workspace; controller reviews then commits with `git -C <abs> commit -F`; plan Global Constraint is the owner's rule; cost if wrong: controller does commit bookkeeping.
1. Ruling 2: commit message files live in this workspace dir, not the old scratchpad path; that path belongs to a dead session; cost if wrong: none.
1. Ruling 3: owner rulings of 2026-12-15 (whole notices, observed_weather, snow_report context only, power caveat, eval additions) supersede spec §7.2/§8.3 where they differ; they post-date the spec and were made by the owner in this session; cost if wrong: token use per call slightly higher.
1. Ruling 4: claude-api skill consulted by the controller before Task 3; facts handed to T3/T4 implementers in a file; resort-status CLAUDE.md requires it before Claude-related work; cost if wrong: none.
1. Ruling 5: Claude API facts for T3/T4 written to claude-api-facts.md (Haiku 5.5: no temperature, thinking on by default, read blocks by type, output_config.format json_schema, effort low|medium|high|max in SDK 0.78); from claude-api skill + installed SDK d.ts; if wrong, T3 tests catch shape errors at compile time.
1. Ruling 6: Task 0c split into dispatches: 0c1 scan script (own commit, subject 'chore(scripts): scan for single-character names'), then one rename dispatch per area in brief order (tests split into sub-batches), lint id-length rule last (commit 'chore(lint): forbid single-character names'); rule cannot go on before src is clean, and per-area dispatches keep diffs reviewable; cost if wrong: extra commits only.
1. Ruling 7: src/history rename runs while the 0c1 scan-script review runs; different files, reviewer read-only; any scan fix that finds extra binding kinds triggers a final sweep pass after all areas; cost if wrong: one extra sweep dispatch.
1. Ruling 8: tests/history fix round 1 runs in parallel with the tests/fetchers implementer; disjoint files; fixer barred from full build, focused tests only; final full gates run after the last test batch; cost if wrong: one rerun.
1. Ruling 9: Task 1 implementer dispatched while the 0c sweep review runs; Task 1 files (alerts fetcher/service, resort providers, tests) are disjoint from sweep files (scan script, eslint config, package.json); any sweep fix waits until Task 1 reports; cost if wrong: Task 1 rebases its gate run.
1. Ruling 10: Task 2 skips the ALLOWED_SOURCES pin test (ALLOWED_SOURCES is defined in Task 4); Task 4 dispatch must carry it; plan text puts it in Task 2 before its dependency exists; cost if wrong: none, test moves one task.
1. Task 2: Ruling: hash key for road alerts adds each entry's active flag, beyond the brief's list. Spec purpose of the hash is to change when an answer could change; an alert expiring on its own flips closure answers. Cost if wrong: one extra decider call when an alert expires.
1. Task 2: Ruling: slice spans resolved in src/services/elevation-forecast/expanded-column-spans.ts, keyed by the forecast `source` literal, importing each builder's EXPANDED_BUCKETS (one from the gridpoint fetcher module, export added). Accepted: the elevation-forecast service already imports from that fetcher module (service.ts:23), status-decider stays source-agnostic, and adding spans to the payload broke /api/status byte parity with the decider off. Cost if wrong: final review asks to move bucket definitions to a neutral module, a small refactor.
1. Ruling 11: Task 4 uses AiAnswer<Value extends string>, not the brief's <V>; owner forbids single-character type params. Cost if wrong: none.
1. Ruling 12: Task 4 system prompt example rewritten without a resort name (brief's "Crystal banner" conflicts with its own no-resort-name pin test). Cost if wrong: slightly less concrete example.
1. Ruling 13: Task 4 adds no prompt caching (not in brief). Cost if wrong: small extra input cost per call, revisit after eval.
1. Task 4: dispatched (sonnet), BASE 51ece6b, carries Ruling 10 pin test.
1. Ruling 14: Task 6 changes worstCaseCostUsd to price input at the 1.25x cache-write rate (resolves Task 3 minor); projections must never under-count. Cost if wrong: guard refuses slightly earlier near a cap.
1. Ruling 15: Task 6 invalid or negative budget env values fall back to the default with one warning, never 0 or unlimited. Cost if wrong: none.
1. Ruling 16: Task 6 guard refuses decider calls until the ledger restore has finished or failed, and never persists an empty ledger over the stored one. Cost if wrong: decider idle for the first seconds after boot.
1. Ruling 17: Task 8 budget projection for one decider run = 2 x worstCaseCostUsd(model, estimateInputTokensUpperBound(user message + system prompt), maxTokens), since callDecider may retry once. Per-resort call count counts runs (one recordSpend per run with the summed cost). Cost if wrong: guard refuses slightly early near a cap.
1. Ruling 18: Task 8 provider timeout for the decider is a named constant (30000 ms) in status-decider code, no new env var (plan's config list is closed). Cost if wrong: a slow call falls back to rules.
1. Ruling 19: Task 9 gate 'fallbacks + checks <= 10% of calls' counts a call once if it fell back or fired any check; budget-stop rows are not calls. Cost if wrong: gate is slightly lenient vs per-firing counting.
1. Ruling 20: Task 10 split into 10a (runner, caveat check, cap, pass bar, tests, README, .gitignore; no cases), 10b (scenario, contradiction, real-notice and curveball cases + draft labels + caveats.json), 10c (recorded cases from prod history DB SELECT-only plus Task 0b captures, rows copied into case files before the 14-day purge). Steps 6-8 (owner labels, billed runs, pass bar) after 10c. Cost if wrong: one extra commit boundary.
1. Ruling 21: eval "unsafe" = answer in the question's open set (or strictly less restrictive on R1's closure scale) while the label is closed-family or UNKNOWN; UNKNOWN answers never unsafe. Grounded in project rule "never infer open; missing or unclear never becomes open". Cost if wrong: stricter pass bar, more prompt iterations. Owner can adjust at Step 6.
1. Ruling 22: Task 10b split into 10b1 (deterministic case builder from TS specs via buildFactSheet; 44 scenarios A1-F4; D1-D16, I-A, P1; real Whistler x2, Summit, Crystal; draft labels; per-case replay check) and 10b2 (about 40 curveballs; caveats.json covering every documented caveat). Cost if wrong: one extra commit boundary.
1. Ruling 23: Task 11 Steps 1-4 (echo stub) run in parallel with 10b1 on disjoint files (stub agent must not touch run-tests.ts or eval paths; controller registers its test at commit). Owner asked about pace. Cost if wrong: a merge fix at commit time.
1. Ruling 24: eval runner must not call the model for a case whose sheet is not ready; it scores the rules answer with AiState none, as production would. Folded into 10b2 scope. Cost if wrong: boot-race case scored differently.
1. Ruling 25: Task 10c split: 10c1 extracts recorded source moments (prod history DB, read-only session via PGOPTIONS default_transaction_read_only, SELECT only, URL never printed) plus captures into eval/status-decider/recorded-source/, in parallel with the 10b1 review (disjoint paths); 10c2 builds cases and labels later. Cost if wrong: none; data saved before the 14-day purge.
1. Ruling 26: eval runner mirrors every production no-call rule (sheet not ready AND SEASON_OVER override): no model call, rules answer with AiState none. Folded into 10c2. Cost if wrong: season-over cases scored differently.
1. Ruling 27: both R1=OPEN conflict labels go to owner label review (Step 6) with conservative default proposed (UNKNOWN), not a fix round; summary.calls dilution folded into 10c2 (count skipped separately); labels are drafts flagged unsure and owner owns labels; if wrong, two labels flip before billed runs, no code cost.
1. Task 10c2: dispatched implementer (opus), BASE 8c62269; scope 40 recorded cases + labels, Ruling 26 season-over skip, Ruling 27 skipped not in calls.
1. Task 10c2: note: White Pass lift feed frozen "Open 8/8" since 2026-12-14 12:22 while closed 12-15; rules say OPEN, label UNKNOWN. Ruling 28: keep UNKNOWN label (truthful, and exactly the failure the decider targets); bar counts AI-merged answers, so case stays in; flag to owner in Step 6. Cost if wrong: one case excluded later.
1. Ruling 29: Task 11 Steps 5-8 (11b, sonnet) run in parallel with the Step 6 label grouping (read-only agent); disjoint files. Cost if wrong: none.
1. Ruling 30: Task 11b gets no separate task review: docs plus localhost evidence the controller checked; the whole-branch review covers the runbook. Cost if wrong: a runbook error found later.
1. Ruling 31: Task F final review dispatched (opus) in parallel with the Step 7 wait; code-only package final-review-code.diff (eval data and fixtures excluded). Cost if wrong: prompt changes after an eval FAIL need a scoped re-review.
1. Ruling 32: fix wave = Important 1, Important 2, Minor 7 (eval stub and sonnet flag guards), Minor 10 (injected clock). Parked minors 1-6, 8, 9 (budget overshoot about $0.02, closedDirection contradiction, alert filter blanking, repeated question maps, guard folder, localhost config-only guard, pre-restore summary spend, restore only at boot) for after shadow data; none affects off or shadow serving. Cost if wrong: small follow-up PR before live.
1. Ruling 33: low eval run continues while the fix lands; it is rerun after the fix (feedOnlyClosure changes S4 sheets) for the Step 8 verdict, within the $20 cap. Cost if wrong: about $1.63 extra.
1. Ruling 34: stop the failing run early and diagnose (read-only opus agent, eval-fail-diagnosis.md) in parallel with the Task F fix wave. Cost if wrong: partial data misses a failure class that the rerun will surface anyway.
1. Eval FAIL diagnosis (eval-fail-diagnosis.md): 1 evidence key:value vs JSON quote mismatch in verify (75 firings, 42/43 retries); 2 S1/S2 value meanings missing in prompt (13 below rules); 3 alert-only closures: AI UNKNOWN then rules_fill OPEN (7/8 unsafe); 4 R1 direction meaning (1/8 unsafe, raw AI scored by Ruling 21).
1. Ruling 35: extend R1 net to evidence-rejected R1 under alertClosure (owner intent: rules open never replaces an AI answer while a closure alert is active); full-call fallback stays all-rules (matches off mode). Cost if wrong: an R1 UNKNOWN where the rules' OPEN was right (scored in eval).
1. Ruling 36: when the served R1 is the AI's closed-family answer and rules R1 is open-set, any R2/R3/R4 rules fill is UNKNOWN (rules computed them for an open road). Only ever yields UNKNOWN. Cost if wrong: lower R2-R4 accuracy on alert-closure cases (scored in eval).
1. Task 10 Step 7 run 2 (Haiku low x3, full) started at HEAD 0d7cf62 (bl5vxd744, log eval-low-2.log), in parallel with the re-review. Ruling 37: run before re-review returns to save wall time; if the re-review forces a code change, rerun (about $1). 
1. Owner decisions 2026-12-16: White Pass lift feed stays Open all season: resort config property (liftFeedReflectsOperations=false for White Pass), fed to the AI, rely on Resort Update; resort net (no rules open fill on S1/S2/S3) only for unreliable-feed resorts; overnight NOT_YET_OPEN if lifts ran on the last operating day (lifts show Scheduled only in the morning), else UNKNOWN; White Pass before-dawn, overnight and before-open S1 UNKNOWN. Owner note: season-closed resorts use an env var bypass that stops all processing incl. AI (already mirrored, Ruling 26).
1. Ruling 38: narrow ruling 36 to R3 only (R2/R4 rules fills cost 44 correct answers, saved 0 unsafe). Cost if wrong: an R2/R4 open-road value beside an AI closure (not unsafe-scored).
1. Ruling 39: resort_text allowed as R1 closure evidence (owner label policy: resort advisory saying the road is closed gives CLOSED); amends 07 §3.3 V1. Cost if wrong: a stale resort advisory closes R1.
1. Ruling 40: opening-day-TBA synthetic case S4 UNKNOWN, same as Summit's undated pre-season update (owner answer addressed season-closed bypass, not this). Cost if wrong: one label flips.
1. Ruling 41: fact sheet road_report.level reuses the rules' constraintOf; night-session start cutoff on the sheet. Cost if wrong: sheet hash churn only.
1. - Road agency vs resort conflict: R1 UNKNOWN, sheet conflict flag with both sources and times; explain which source says what and which is newer (sent to round 3 implementer; label curveball-road-open-resort-says-closed R1 -> UNKNOWN; replaces Ruling 39).
1. Ruling 42: new Task 12 (AI reasons) after round 3 and before eval run 3: optional reason field for uncertain/conflict answers in the output schema, checks (plain text, length cap, every number/time in the reason must appear on the sheet), stored in status_decisions, served only in live, rendered by a helper under the matching tile. Eval run 3 uses the final prompt. Cost if wrong: one more prompt iteration.
1. Ruling 43: accept the implementer's road-conflict merge net (AI UNKNOWN on R1 under a road source conflict never filled with rules OPEN), consistent with the owner's conflict -> UNKNOWN decision. Cost if wrong: accuracy loss on false conflicts (keyword detection, e.g. "lot closed"); reviewer to judge.
1. Owner 2026-12-16: White Pass feed-based labels (scenario-d4, 8-of-8-at-night S1/S3) -> UNKNOWN; follow-up for the advisor: White Pass recommendations from other data points, tell users to check the camera feed when conditions look good, likely a "Your Call" verdict. scenario-d8 S4 -> UNKNOWN (Ruling 40 consistency). Commit with labels.
1. Ruling: every in-sentence separator (, ; but newline) splits only before a part naming a road; only . ! ? hard. Why: false open is the unsafe direction, a false closed only gives UNKNOWN. Cost if wrong: more UNKNOWN road answers when a resort writes a lot or parking note after a semicolon or on a new line.
1. Ruling: negated open (not open, isn't open, no longer open) counts as closed, pulled into round 3. Why: it errs toward OPEN. Cost if wrong: none toward safety.
1. Ruling: reason served when source ai, or rules_fill showing the AI's own value. Why: an AI UNKNOWN always becomes rules_fill, so 'ai only' would never show an UNKNOWN reason; the owner asked for reasons on uncertain answers. Cost if wrong: one condition in live gating.
1. Ruling: served field named uncertaintyReason (ResortNowAnswer.reason already holds the operating reason code). Cost if wrong: a rename.
1. Ruling: pull Minors 1,2,4,5,7 into fix round 1 (cheap, two are user-facing); defer 3 (isUncertainValue duplicates isUncertain) and 6 (reason lost when the tile has no data or no action marker).
1. Ruling: lift and lift_history blocks left off the sheet entirely when liftFeedReflectsOperations is false. Why: the AI cannot cite what it cannot see; stronger than a warning. Cost if wrong: the AI loses lift context for those resorts, which the owner said not to use anyway.
1. Ruling: shadow site keeps serving the plain rules answer (same as off); only stored decider answers carry the lift net in shadow. Why: 07 section 8.2 says shadow serving is unchanged, and the owner chose 'AI paths only' so the site with the AI off stays as today. Cost if wrong: one branch in live.ts decidedDayStatus.
1. Ruling: reopen Task 12 (fix round 2): one required top-level reasons array {question enum, text}, limits in code; a schema-size guard test; eval runner aborts when the first 5 calls fail with the same 4xx. Why: the strict-schema grammar limit. Cost if wrong: a schema reshuffle.
1. Ruling: reasons = one required plain string 'ID: text' per line, parsed in code; malformed lines dropped as 'format'; guard pins exact output shape. Why: only shape that compiles. Cost if wrong: line parsing; model may format badly (reason lost, never the answer).
1. Rulings (eval fix 5): max_tokens 5000 (eval and decider default), eval timeout 30s; record the fallback cause; R2/R4 guard to rules when alerts not ok; R3 net to UNKNOWN; R1 alert net on whole-call paths; power outageNewerThanLiftRead net; A8 fill to UNKNOWN in merge only (off unchanged). Dispatched to a fresh opus implementer, BASE e8318a0.
1. Ruling: R2/R4 failed or absent feed -> UNKNOWN on all decider paths (overrides brief; constraint 1). Surfaces follow merged answers on decider paths, off byte-identical. Not-ready builds facts from inputs. Exempt S1_OVERRIDE_OPEN from the power and scheduled nets. Minors 1,2,3,6 pulled in.
1. Ruling: on decider paths the headline is the more conservative of the legacy read and the merged S1; S1 only lowers. Why: never infer OPEN from indirect hints. Cost if wrong: a verified AI OPEN cannot lift a CLOSED headline.
1. Ruling: S1 raises only when source ai and the evidence quotes resort_text, lift_feed or override; never from hours, forecast or other indirect evidence; otherwise S1 only lowers. Why: never infer OPEN from indirect hints. Cost if wrong: one evidence-source filter.
1. Ruling: drop lift_feed from the explicit sources; count only quotes from resort_text or override blocks whose state is ok (carry the state as a sheet fact). Why: the legacy read already follows the feed; a stale text is an indirect hint. Cost if wrong: fewer raises.
1. Eval fix 5: round 4 done (lift_feed dropped, blockStates fact, ok-state gate). Ruling: an override quote raises only on an explicit open override (as S1_OVERRIDE_OPEN), never a manual alert or notice; added to round 4 before commit.
1. Ruling: ship at low effort (AI_STATUS_EFFORT default is already "low"); medium is not used. Why: low PASSes with 1 fallback in 462 calls; medium truncates 16 times at 5000 tokens. Cost if wrong: an owner switch to medium needs a higher max_tokens and a new eval run.
1. Ruling: final fix wave covers I1 (R1 open net when road report down or sources conflict), I2 (raise only when the lift_feed block is not ok or the legacy read is UNKNOWN), I3 (closure flag and normalized excerpt hash in the alert hash keys), I4 (runbook max_tokens 5000), I5 (log once and skip shadow calls while decisions cannot be stored), Minors 3 (no previous across a local day), 7 (override check counted only when it changes the AI value), 9 (one QUESTION_IDS source), 14 (verifier normalizes curly quote entities). Why: safety stance and cheap correctness. Cost if wrong: one more review round.
1. Ruling: I6 (per-process state), I7 (reason meaning check), Minors 1, 2, 4, 5, 6, 8, 10, 11, 12, 13, 15, 16 go to the owner hand-off as before-live items or accepted. Why: they need production facts (process count, DB size) or an owner choice, and none changes off or shadow output. Cost if wrong: live waits on them.
1. Ruling: accept the shared decodeHtmlEntities change (curly quote entities now decode everywhere). Why: the rendered text is the same or better, and one decoder beats a verifier-only copy. Cost if wrong: rare off-mode payload bytes differ where feed text carries those entities.
1. Ruling: accept that, with an ok lift feed, the AI never raises the headline in practice (the legacy-UNKNOWN branch is unreachable today). Why: a fresh feed that disagrees is a contradiction; owner example was a stale feed. Cost if wrong: fewer raises.
