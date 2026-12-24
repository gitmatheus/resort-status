# ResortStatus checkpoint: 2026-12-23 18:00 PT

## Where we are
Website work (repo `is-stevens-open`). On 2026-12-23 these shipped: the Stevens backside decision-table sentence, the
resort hours fixes, the midnight new-day Today summary, the test runner isolation, the leftover nits, another session's
footer snow drift, and the test tooling gap fixes. Prod runs Heroku release v388 at `7e0d55ac`, and
`heroku/main` = `origin/main` = `7e0d55ac`.

## Done (with evidence)
- Backside decision-table sentence (`StevensBacksideSentenceTable`). Heroku release `c296a90a`. Live check at 12:58 PT
  showed one area sentence per card.
- Hours fixes (Stevens 9:00 start, official night schedule, hoursKnown, night cap from 16:00; Whistler periods; White
  Pass Mar 6 removed). Release `42a1d9bc`, live 14:21 PT, AI_SUMMARY_INPUT_VERSION 5.
- Post-hours nits (labels.json S5 NONE_TODAY, comments) at `70934b85`. Review PASS, on main.
- Midnight new-day Today summary (plan `docs/superpowers/plans/2026-12-23-midnight-new-day-summary.md`):
  - Release v386 `95393801`, deployed about 15:25 PT, pushed to origin.
  - Opus xhigh review: FIX FIRST, then fix round 1, then scoped re-review PASS.
  - Deploy gate: npm test 289/289, test:db 6/6.
  - After boot all 6 resorts made `provider_call ok`. One Crystal `content_failed` (NUMBER_IN_PROSE, "half the
    terrain"). The retry served a summary.
  - AI_SUMMARY_INPUT_VERSION 6, ADVISOR_RECORD_SCHEMA_VERSION 4.
- Test runner isolation (owner "Fix both"). On main at `a97775fe`, not deployed (tests and scripts only).
  - Each test reports on its own (`tests/support/isolated-test.ts`).
  - test:db runs share one advisory lock (`scripts/test-database-lock.ts`).
  - Review FIX FIRST, then re-review PASS. Gates after rebase: npm test 289/289, test:db 7/7.
- Leftover nits at `0d090d21` and `cc7ff61c`, review and re-review PASS:
  - One clock read per resort page, pinned by a test in `tests/resort-page-route.test.ts`.
  - testing.md groups, v5 comment wording.
  - Gates: npm test 290/290, test:db 7/7.
- Worktree cleanup (owner approved each group): 23 scratch review copies removed, 13 merged feature worktrees and
  branches removed, unmerged `feat/summary-midnight-carryover` and `fix/lift-area-no-run` force-deleted.
- Main `923c25fd` deployed (owner rule: prod always equals main), gate npm test 290/290.
- Test tooling gaps (from session "Close test runner and db lock gaps", taken over by owner request):
  - `dd323f8e` runner, db lock limits, deploy gate paths; `47baa29c` the 23 remaining stall-blind test files.
  - Fix rounds `ee91361e` and `7e0d55ac`: hang probe cap, lock wait text in minutes or ms, lock wait length guard,
    deploy gate paths derived from the db test imports.
  - Opus xhigh reviews: dd323f8e FIX FIRST (solved by 47baa29c), 47baa29c PASS, ee91361e FIX FIRST, 7e0d55ac PASS.
  - Released v388 `7e0d55ac`, gate npm test 290/290, test:db 7/7. Page 200, advice fresh after deploy.
- White Pass after-hours branches dropped (setting inert while its lift feed is ignored), owner "Drop it".
- Time sinks logged in `docs/progress/time-sinks.md`.

## In progress
- Nothing of this session's is running. No background tasks, agents, emulators or dev servers.

## Next steps (ordered)
1. After 23:00 PT (Whistler's 00:05 local) and 00:05 PT (the others), check the first live new-day cards:
   - `curl "https://resortstatus.com/api/v2/advice?resortKey=stevens-pass&day=today"`. Expect `newDayInfo`, a recap
     first, the backside sentence for Stevens only, and "Next update by 5:00 AM..." only while lifts are not posted.
   - Heroku logs: `[ai-summary]` lines with `isNewDayCall`. Measure first-night cost (plan Task 10 step 3).
2. At 05:00 PT, check the midnight lines are gone and the area sentence moved back after the AI text.
3. Optional, latent: `tests/scripts/deploy-gate.test.ts` scans only db test files, not the `tests/` helpers they reach.
   No ungated import today.

## Waiting on the owner
- None.

## Open risks / unknowns
- First 00:05 new-day cards are unverified live until tonight. Whistler bills the previous Pacific day, so a daily cap
  refusal is possible and accepted (owner decision 5). The card then fills at 05:00.
- `tests/resort-page-route.test.ts` uses exactly the 60 root-limiter requests. The next page request added there gets
  a 429 unless it sends its own `X-Forwarded-For`.
- `npm run lint` reports 293 problems repo-wide. They were not compared with main, and none are in the changed files.
- Season-specific dates need extending next season: Stevens night season ends Mar 14; Whistler and White Pass dates.
- Old resort names remain in shared comments (`src/core/resorts/scheduling/daily.ts:49-65`,
  `AdvisorContextBuilder.ts:495`). Three S2 label reasons still say "evening window".
- The no-recent-runs caution also drops the recap line. This goes slightly past owner answer B. The owner was told and
  has not objected.

## Resume instructions
- Read: this file, then memory `project_ai_summary_refresh_rule.md` (new-day items 1 to 13),
  `project_stevens_backside_summary.md`, `feedback_resort_hours_backed_by_data.md`, `feedback_test_db_scratch_exception.md`,
  then the plan `docs/superpowers/plans/2026-12-23-midnight-new-day-summary.md`.
- Verify:
  - `git -C /Users/matheusgoncalves/CODE/GIT/is-stevens-open-next log --oneline heroku/main..origin/main`, after
    `fetch heroku` and `fetch origin`.
  - `heroku releases -a is-stevens-pass-open -n 3`
  - the advice curl above for today and tomorrow.
- Background work to resume or inspect: none.
