# SDD ledger — plan: /Users/matheusgoncalves/CODE/GIT/resort-status/docs/superpowers/plans/2026-12-08-w2-ai-quick-fixes.md

Spec: /Users/matheusgoncalves/CODE/GIT/resort-status/docs/superpowers/specs/2026-12-08-resort-status-app-design.md (Track W2); decisions: resort-status/docs/ai/05-tomorrow-after-closure.md
Workspace: in place, /Users/matheusgoncalves/CODE/GIT/is-stevens-open, branch feature/2026-reactivation-pre-app-development (owner's choice). Base 182adbb.
Process: agents never commit (global hook). Implementer leaves changes unstaged; review package = `git diff` (+ `git add -N` new files); after clean review controller stages; owner commits per task with the suggested message (owner may commit between tasks).

## Rulings
- Ruling: Task 0b script NOT built — a read-only capture of the public /api/v2/status + advice for all 5 resorts is already running (resort-status/scripts/feed-capture.cjs → resort-status/.capture/feed-20261208.jsonl, 15-min interval, 24h from 2026-12-09T00:12Z). Controller writes docs/ai/06-feed-capture-findings.md from it; lift counts come from sourceChecks status text ("Lifts 0/11"). — cost if wrong: no reusable tested capture script; Task 9b eligibility read from coarser fields.
- Ruling: preflight is per-dispatch — W2 tasks are sequential and touch overlapping advisor files; each dispatch carries the interfaces produced by earlier tasks. — cost if wrong: a cross-task conflict found at review instead of up front.

## Task log
Task 0: complete (baseline build exit 0, 49/49 test files, tree clean at 182adbb)
Task 1: complete (base 182adbb, uncommitted → staged; review clean, Approved). RED proven by controller mutation check (gate removed → "road closed: no provider call" fails). Commit msg: task-1-COMMIT_MSG.txt
- Parked minor: ai-summary-service.test.ts:583 `fake.calls.length >= 1` should pin `=== 2` (1 call + 1 retry bound). Ruling: carry into Task 8 (owns retry path) — cost if wrong: retry-bound regression undetected until Task 8.
- Owner decision Q8 (2026-12-08): daily Claude web check → W3 (bug-fix batch), recorded in resort-status docs/ai/05.
Task 2: complete (base edece52, staged; review clean, Approved). RED proven by controller mutations M1–M3 (see task-2-report.md). Commit msg: task-2-COMMIT_MSG.txt
- Parked minor: tomorrowCeiling patched onto result after buildAdvisorResult (ResortConditionsAdvisor.ts:871). Ruling: carry into Task 2b (touches the same cap) — cost if wrong: field dropped if builder starts cloning.
- Parked minor: caution text says "closed today" also for SEASON_OVER override. Ruling: revisit with the status-model rebuild (W3, Q7) — cost if wrong: slightly odd copy off-season.
- Owner decision (2026-12-08): DRIVE_BUFFER_MINUTES = 120 confirmed.
Task 2b: dispatched (base edece52 + Task 2 staged). Ruling: multiple tomorrow ceilings combine to the LOWEST; one collector sets computed.tomorrowCeiling (absorbs Task 2 parked post-build patch) — cost if wrong: a looser ceiling than intended in combined-closure cases.
Owner committed Task 1 = edece52, Task 2 = 7d8877a. Task 2b review base = 7d8877a.
Task 2b: review 1 = Needs fixes (2 Important). FIX_BASE tree 77e4c46eb5d7523cac2406a5cf181d26345f6f4f (temp index; real index untouched).
Task 2b: minor (deferred): alertMaxSeverity stays "extreme" after tomorrow extreme gate skipped → "Extreme alert" chip / storm_skiing / AI prompt maxSeverity (AdvisorChipSelector.ts:178, AdvisorDecisionEngine.ts:645, ai-summary-prompt.ts:273)
Task 2b: minor (deferred): hard_stop policy road branch says "no reopening announced" even with planned reopen; ai-gating hard_stop path unreachable
Task 2b: minor (deferred): overdue power restore estimate (restoreBy < now) still downgrades; consider restoreBy > now
Task 2b: minor (deferred): under hard_stop policy, resortNotOperating/power gates return PROBABLY_NOT above STAY ceiling
Task 2b: minor (deferred): duplicated capAt(...) as "PROBABLY_NOT"|"STAY" cast (AdvisorHardStops ~275, ~489)
Task 2b: minor (deferred): alertWindows shape declared twice with severity:string
Task 2b: minor (deferred): layering — core corridor matcher imports advisor-policy; road service imports advisor/closure-context; computePowerRestoreBy in closure-context
Task 2b: minor (deferred): makeContext fixture lacks defaults for roadClosure/alertWindows/powerRestoreBy
Task 2b: minor (deferred): weak assertion closure-context.test ~166 (∈{PROBABLY_NOT,STAY} should be === PROBABLY_NOT); explicit+power test checks ceiling only
Task 2b: fix round 1/5 (2 addressed, 0 open — future-start closures active; power caution dropped on early gate; trees 77e4c46..920de17)
Task 2b: complete (base 7d8877a, staged; review clean after 1 fix round). Commit msg: task-2b-COMMIT_MSG.txt
Task 3: dispatched (base 7d8877a + 2b staged). Rulings: tomorrow alerts.maxSeverity from filtered windows (partly absorbs 2b deferred minor re AI prompt); officialEnd/closedFor reuse 2b boundary helper — cost if wrong: duplicated boundary math.
Owner committed Task 2b = 5e105bf. Task 3 review base = 5e105bf.
Task 3: note — system prompt doesn't describe roadTomorrow yet. Ruling: Task 7 (static prompt rewrite) must document roadTomorrow fields — cost if wrong: model sees undocumented coded field until Task 7.
Task 3: complete (base 5e105bf, staged; review clean, Approved). Commit msg: task-3-COMMIT_MSG.txt
Task 3: minor (deferred): 6h closedFor cutoff is a magic number (ai-summary-prompt.ts ~325); move next to LONG_CLOSURE_HOURS
Task 3: minor (deferred): closed road with null roadClosure → cause "unknown" undocumented/untested
Task 3: minor (deferred): no exact-equality test at tomorrowOpening − DRIVE_BUFFER_MINUTES (helper's <= unpinned)
Task 3: minor (deferred): three isTomorrow ternaries for wind/temp could be one today-only block
Task 4: review clean (Approved); NOT staged yet — Task 3 still staged/uncommitted by owner. Ruling: hold Task 4 staging and Task 5 dispatch until owner commits Task 3, to keep per-task commits separable — cost if wrong: short idle wait. Commit msg: task-4-COMMIT_MSG.txt
Task 4: minor (deferred): orphaned "Build advisor context" JSDoc above deriveNightSkiStatus; trailing whitespace semantic-validator.test; duplicate fixture import in scenario-scope.test
Owner committed Task 3 = 5ed6f9d. Task 4: complete (staged; review clean).
Task 5: dispatched (base 5ed6f9d + Task 4 staged).
Owner committed Task 4 = 2fa429b. Task 5 review base = 2fa429b.
Task 5: review 1 = Approved with 1 Important (allowed range not re-checked on dedup/LKG hit). Enters fix loop (global constraint: verdict ranges enforced in code). FIX_BASE tree b97025b1fbe308d7ec808b31bd925f6a201a2b45.
Task 5: minor (deferred): src/services/ai-summary/docs/fetching-and-caching.md:141,416 still describe getMostRecentCachedSummary / content-hash cache
Task 5: minor (deferred): unused _cacheTtlMs param; logResult field contentHash now holds factsHash
Task 5: minor (deferred): computeDecisionFactsHash derefs schedule/weather without guards; hash tests miss wind/precip/freezing/snow/terrain rounding
Task 5: fix round 1/5 (1 addressed, 0 open — range not re-checked on cache hit)
Task 5: complete (base 2fa429b, staged; review clean after 1 fix round). Commit msg: task-5-COMMIT_MSG.txt
Task 6: dispatched (base 2fa429b + Task 5 staged). Ruling: logic-only (which source fills existing markup), no visual change → Impeccable pass not required for this task; UI redesign stays in the design track — cost if wrong: a visual regression caught only at owner smoke test.
Task 6: review clean (Approved). Commit msg: task-6-COMMIT_MSG.txt
Task 6: minor (deferred): AI branch supportText falls back to engine text (advisor-display.ts:39) — make strict (?? undefined)
Task 6: minor (deferred): loose "Pass:"/"is a mess" substring asserts; empty aiPrimaryReasons and footer hasAIContent untested
Ruling: Task 7 dispatched before Task 6 staged (Task 5 still uncommitted by owner). Files disjoint: Task 6 = run-tests.ts, AdvisorTypes.ts, ResortConditionsAdvisor.ts, advisor-phase-helpers.ts, advisor-tile-renderer.ts, at-glance-sisosig.ts, advisor-display.ts(new), advisor-display.test.ts(new); Task 7 = ai-summary-prompt.ts, ai-summary-service.ts, ai-summary-prompt.test.ts. Stage Task 6 by explicit path list after owner commits Task 5 — cost if wrong: mixed commit if Task 7 touches a Task 6 file (check status before staging). Task 7 also carries Task 3 ruling (document roadTomorrow in prompt).
Task 7: review clean (Approved). Not staged yet (waiting on owner Task 5 commit; then stage Task 6 then Task 7 by path).
Task 7: Ruling: carry minor 1 (</resort_text> delimiter breakout — escape "<" in stringified resort text) into Task 8 — security hardening of the injection boundary; cost if wrong: low-likelihood prompt injection until then.
Task 7: minor (deferred): no service-level test that generateSummary passes getTargetLocalDate(evaluationTime, tz, scenario)
Task 7: minor (deferred): <resort_background> (trusted AI_CONTEXT.md) not labelled as trusted vs scraped; <evaluation_context> not labelled
Ruling: Task 8 dispatch held — it edits ai-summary-prompt.ts/service (overlap with unstaged Task 7). Order once owner commits Task 5: stage Task 6 (paths) → owner commits → stage Task 7 → dispatch Task 8.
Owner committed Task 5 = 9e2be79. Task 6: complete (staged by path).
Process change (owner, 2026-12-08): hook allowlist ~/.claude/hooks/no-commit-allowlist.txt permits Claude commits in is-stevens-open (not on main/master). Controller now commits each task after clean review. Task 6 = 27a27e2, Task 7 = 16988d0.
Task 8: dispatched (base 16988d0, tree clean; build at HEAD green 53/53). Carries Task 1 parked (=== 2) and Task 7 ruling (escape < > in resort_text).
Task 8: implementer DONE_WITH_CONCERNS; mutations M1–M3 caught. Out-of-scope note: whitespace-rules turns '2,500' into '2, 500' (pre-existing formatter bug) → deferred minor.
Task 8: review 1 = Needs fixes (1 Important: PROBABLY_GO typo → MISSING_REOPEN_CAVEAT skips PROBABLY_YES; duplicated tier list). FIX_BASE tree 7b0d431155c683875bdc785be9e3c73bdd98195a.
Ruling: fold two OD2-consistency items into round 1 — (a) system prompt: no numbered lift/chair names in prose (Baker AI_CONTEXT "Chair 8" would cause content_failed retries/fallbacks); (b) road pattern accepts "Hwy." with period. — cost if wrong: slightly larger fix diff.
Task 8: minor (deferred): retry provider failure logged with first attempt's status (service ~259-266); non-object toolInput now retried; success path status "content_failed"; "us 3 inches" false negative from /gi road pattern; content-checks.test uses hand-rolled assert; numeric-scrub.ts name now a misnomer; feedback span "8 is"
Task 8: minor (deferred): watch content_failed rate per resort in shadow logs (4WD, Interstate 90, US 2/97 still flagged)
Task 8: fix round 1/5 (1 addressed + 2 rulings, 0 open)
Task 8: complete, committed d5b6651 by controller.
Task 9: dispatched (base d5b6651). Controller API check (claude-api skill model-migration.md): Haiku 5.5 supports output_config.effort low..max (default medium); temperature/top_p/top_k non-default → 400 (must omit); prefill 400; structured outputs via output_config.format is the documented replacement; cache minimum below threshold silently no-cache (no error); safeguard refusals have no server-side fallback → refusal handling required.
Task 9: implementer DONE_WITH_CONCERNS; mutations caught. Ruling: Step 4 grep's 2 remaining 'temperature' hits are prompt copy ('No ... temperatures') and input data (forecast?.temperature), not API params — accepted. Owner hand-off (Task 10) must check Heroku AI_SUMMARY_TIMEOUT_MS / MAX_TOKENS / MODEL values.
Heroku (read-only, non-secret values, 2026-12-08): AI_SUMMARY_MODEL=claude-haiku-4-5-20251001 (pins old model — overrides new default), AI_SUMMARY_MAX_TOKENS=400, AI_SUMMARY_TIMEOUT_MS=10000, AI_SUMMARY_EFFORT unset, AI_SUMMARY_ENABLED=true, SHADOW_MODE=false. Task 10 owner hand-off: unset AI_SUMMARY_MODEL, AI_SUMMARY_MAX_TOKENS, AI_SUMMARY_TIMEOUT_MS at deploy (rollback = set AI_SUMMARY_MODEL back).
Task 9: complete, review clean (Approved), committed ca7acbc by controller.
Task 9: minor (deferred, FLAG FOR FINAL REVIEW — cost): SDK default maxRetries 2 → up to 3 HTTP attempts per callProvider (6 per generation), timed-out requests may bill; consider maxRetries 0/1 (ai-summary-provider.ts:37)
Task 9: minor (deferred): no timeout floor/warning for stale AI_SUMMARY_TIMEOUT_MS; supportsEffort true for any non-haiku-4-5 model (old model names 400); fallback price by array index; docs fetching-and-caching.md :88 TTL and :263-266 log strings stale; retry refusal outcome only on per-call log; floor warning / logProviderCall untested; float strict equality in cost test
Task 9b: Ruling — DEFERRED. Capture only ~2h in (started 2026-12-09T00:12Z, ends 2026-12-10T00:12Z). Early data: White Pass 'Open, Lifts 8/8' at 17:57 PST (stale/lagging), Crystal OPERATING with lifts 0/11 (inconsistent), Stevens feed Error. W2 ships without 9b (9b only adds calls); revisit after findings doc — cost if wrong: no 16:30 tomorrow AI call until then (engine verdict shows).
- Task 10 lint: +1 error (no-undef Headers in tests/services/ai-summary/ai-summary-provider.test.ts:101), +4 no-explicit-any warnings (decision-facts.ts:32, advisor-display.test.ts:11,85,94) → final fix wave.
Task 10 smoke: BLOCKER — browser bundle (scripts/build-ui-helper-browser.js) lacks ui-advisor/advisor-display (Task 6, commit 27a27e2) → 'Module not found: ./advisor-display' → UI dead. Tests run in Node so missed it. Ruling: fix + regression test that every relative require in bundled modules resolves to a bundle entry.
Task 10: bundle fix committed de6ddce. Browser smoke (AI disabled, :3999): tile + modal render engine verdicts, 0 console errors (advice 404 ~1 min after start = cache warm-up, expected). Note: hook blocks commit when the same bash command has unparsable quoting (shlex fallback) — run commits as standalone simple commands.

## Final whole-branch review (182adbb..de6ddce)
Final review: With fixes. 0 Critical, 4 Important, 5 Minor. Findings file: final-fix-findings.md
Owner decision (2026-12-08): engine safety cautions ALWAYS render on AI days (allowlist, deduped vs aiCautions).
Ruling: maxRetries 0 (not 1) — our own feedback retry + LKG/engine fallback cover 529s; keeps ≤2 HTTP attempts per generation — cost if wrong: a transient 529 shows engine verdict for one slot.
Ruling: fix wave includes Minor 5 (overdue power), 6 (tomorrow roadNotes filter), 8 (strict supportText); Minor 7 handled in owner hand-off text; Minor 9 later (rollback uses exact haiku-4-5 id) — cost if wrong: small extra diff.
Fix wave: dispatched (base de6ddce)
Fix wave: DONE_WITH_CONCERNS (build green 56/56); scoped re-review dispatched. Concern adjudicated: pre-deploy cached days lack safetyCautions — moot, cache is in-memory and deploy restarts dyno.
Fix wave: scoped re-review Approved (0 Critical/Important). Controller build green 56/56. Committed a6003ab.
Final review Minor 7 (prompt caching may not show on parallel slot bursts; Haiku 4.5 rollback prompt below cache minimum) → owner hand-off note. Minor 9 (effort sent to pre-4.5 ids) → later.
Deferred to later (from final triage): SEASON_OVER "closed today" copy (W3 status model); alertMaxSeverity stays extreme after tomorrow gate skipped; hard_stop-policy-only items; duplicated capAt cast; alertWindows declared twice; closure-context weak asserts/fixture defaults; T3 6h magic number + boundary tests; T4 orphan JSDoc/dup import; T5 stale fetching-and-caching.md, unused _cacheTtlMs, log field contentHash holds factsHash; T6 loose asserts/untested footer; T7 targetDate service test, trust labels; T8 retry log status, "us 3 inches" false negative, numeric-scrub rename; T9 no timeout floor, price fallback by index, stale docs strings, floor-warning untested; in-window skip could serve LKG instead of null; exact-string caution dedupe (AI paraphrase shows twice).
Task 9b (16:30 evening tomorrow call): deferred pending feed-capture findings (capture ends ~2026-12-10T00:12Z).
