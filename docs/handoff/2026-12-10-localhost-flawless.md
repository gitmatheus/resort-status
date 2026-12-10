# Handoff: website "localhost flawless" push (2026-12-10)

Read this first in a new session, then the one ledger named in "Next step". It replaces the old session's memory. Ledgers and git are the source of truth: trust them over this file if they disagree.

## Goal (owner mandate)
Make the 6-resort website work flawlessly on **localhost**:
- every tile shows accurate data;
- the endpoint results are triple-checked;
- every click works: modals, snowfall details, forecast navigation, lifts, terrain;
- after that: code review, fixes, retest, with unit tests for positive, negative and edge cases.

**No deploy.** Be token-mindful: work in batches and don't go down rabbit holes.

## Repos
| Repo | Path | Branch | Commits |
|---|---|---|---|
| Website | `/Users/matheusgoncalves/CODE/GIT/is-stevens-open` | `fix/vail-page-feed` (HEAD `284f273` + uncommitted batch C1) | Controller commits here (never `main`) |
| Docs/plans | `/Users/matheusgoncalves/CODE/GIT/resort-status` | `main` | Controller may commit here |

Heroku app `is-stevens-pass-open`: **owner only**. Nothing deploys now.

## Environment
- **Node 24.24.0 is required** (the default 24.13.1 fails 7 tz tests). Every shell and every subagent dispatch starts with:
  `export PATH=/private/tmp/claude-501/s/903059285941/scratchpad/node24240/node-v24.24.0-darwin-arm64/bin:$PATH`
  - If the scratchpad was cleared, install Node 24.24.0 again, or ask the owner to run `nvm install 24.24.0 && nvm alias default 24.24.0`.
- **Build:** `npm run build` runs sass, tsc, the browser bundle and all tests. Expected: exit 0, all test files pass (99 test files with C1).
  - Always confirm with `echo $?`.
  - The browser bundle uses a hand-maintained module map in `scripts/build-ui-helper-browser.js`. A new ui-helper module must be added there too.
- **Lint:** `npm run lint` reports **307 pre-existing problems** (mostly `no-undef`). It must not rise.
- **Local server** on :3001 (owner's normal config). Start it in the background from the repo:
  `AI_SUMMARY_ENABLED=false PORT=3001 node dist/core/server.js > <scratchpad>/server-3001.log 2>&1`
  - Rebuild first.
  - Restart after substantial commits (not every one) and tell the owner what to check.
  - Production-mode local test: `NODE_ENV=production` plus the header `X-Forwarded-Proto: https`.
  - The Synoptic 401 for MTB42 in the logs is known (Plan A Task 9).

## Standing rules (verbatim intent, all still binding)
- **Never read `.env` or `.claude/settings.local.json`.** Never print or commit secrets; redact `token=` in logs.
- **Owner only:** deploys, secret values, add-ons or anything billed, account or store actions, merging or pushing to `main`.
  - Before any future deploy: run `heroku config:get ALLOWED_RESORT_KEYS` and confirm `whistler-blackcomb` is absent.
- **Order of checks:** localhost before Heroku; emulator before phone.
- **No billed calls:** no Google Routes commute refresh and no Anthropic/AI summary calls. Local runs use `AI_SUMMARY_ENABLED=false` (and `COMMUTE_ENABLED=false` for Plan C/B gates).
- **Data sources:** respect bot protection. Use the honest UA `resortstatus/1.0 (+https://resortstatus.com)`. Never work around access controls. DriveBC Open511 returned 429 after about 4 requests in 2 s, so space requests 20 s apart.
- **Dependencies:** no new dependencies without the owner (jsdom is NOT added). Don't approve npm install-scripts (@parcel/watcher, fsevents).
- **Commits:**
  - Subagents never commit or `git add`.
  - The controller writes the message with Write to a scratch file, then runs `git -C <repo> commit -F <file>` as its own command.
  - End every message with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Replies:** terse (caveman), one AskUserQuestion per decision, owner action items at the bottom.

## Owner decisions in force
- Commute: one live direction; the inactive card is labelled "Typical".
- Prod: `NODE_ENV=production`; `ALLOWED_RESORT_KEYS` = the 5 WA resorts (no whistler); `SYNOPTIC_API_TOKEN` is set in prod.
- PEAK 2 PEAK is listed under both mountains, with a "Shared with" label; totals count it once.
- Reddit: "snow" keyword unchanged; Crystal gains "chair".
- ECCC: hard cap of 1,800 calls per day.
- Country menu: SVG flag plus country name, visitor's country first; country selector added to the dev controls.
- npm audit: fixed in lockfile only. 3 dev-only moderate advisories remain (glob, minimatch, rimraf), held by the package.json `overrides`. Changing them is the owner's call.
- **Execution mode for the remaining plans: BATCHED**
  - 3–4 tasks per batch;
  - one Sonnet implementer and one Sonnet review per batch;
  - one fix round, then commit;
  - one whole-branch review on the most capable model at the end.

## Done (committed on `fix/vail-page-feed`)
- Slice 3 skeleton (Whistler).
- Shared Vail resort-data service.
- P0–P3d fixes. P3d (`5c7ba09`) covers PEAK 2 PEAK shared, Crystal "chair", "?!" questions and a per-group scheduler log.
- Plan D country menu (`223baf2`..`3a21cac`), gate-verified.
- Audit fix (`284f273`). Production `npm audit --omit=dev` reports 0 vulnerabilities.

## Priority list (do in order)
1. **Plan C: Whistler roads (DriveBC)**
   - Plan: `docs/superpowers/plans/2026-12-10-whistler-slice5-drivebc.md`
   - Ledger: `is-stevens-open/.superpowers/sdd/2026-12-10-whistler-slice5-drivebc/progress.md`
2. **Plan B: Whistler weather (ECCC)**, `...-whistler-slice4-canada-weather.md`. It fixes the "pending" weather, forecast and recent snow on WB.
3. **Plan A: WA accuracy fixes**, `...-wa-accuracy-fixes.md`. Re-run its preflight against the post-B tip first.
4. One 6-resort localhost validation pass: endpoints, page and modals. A single pass only.
5. Whole-branch review (most capable model), including the parked defects below; one fix wave; retest.
6. Docs:
   - data-sources rows and onboarding §6 slices 4–5 in resort-status;
   - commit the plans and spikes in resort-status;
   - `/checkpoint`.
7. Present branch options (finishing-a-development-branch). No merge, push or deploy.

Batch maps:
- **C:** C1 = T1–4, C2 = 5–7, C3 = 8–11, then T12 gate and T13 docs (controller).
- **B:** B1 = T1–4, B2 = 5–8, B3 = 9–12, B4 = 13–15, then T16 gate and T17 docs.
- **A:** preflight, then A1 = T1–3, A2 = 4–6, A3 = 7–10, A4 = 11–12, then T13 gate.

## Next step (exact)
State at handoff: **batch C1 (Plan C Tasks 1–4) is implemented but UNCOMMITTED** in is-stevens-open. 27 files: `src/fetchers/road/conditions/drivebc/*`, `tests/fetchers/drivebc-*.test.ts`, `tests/fixtures/drivebc/*`, WA road golden, config and types. The new files are intent-to-add (`git add -N`).

1. Read `.superpowers/sdd/2026-12-10-whistler-slice5-drivebc/batch-c1-review.md`.
   - If it is missing, the review didn't finish. Regenerate the package with `git diff -U10 284f273` and dispatch one Sonnet reviewer with the task 1–4 briefs, `batch-c1-report.md` and the package.
2. Dispatch one fix round (Sonnet implementer, the briefs plus the review file) covering:
   - every Critical and Important finding;
   - **Ruling C7**: drop an "Other Roads" event whose only highway mention is "Highway N underpass/overpass". Example: RIDE-105243, Cypress Bowl Road under Hwy 1. Update `tests/fetchers/drivebc-corridor.test.ts`. The live `open511-bbox.json` contains 105243, so the test should drop it again.
3. Verify: `npm run build` exit 0, lint at 307. Commit C1 with one message covering Tasks 1–4 and the live-fixture capture.
4. Extract briefs for C2: they are already at `.superpowers/sdd/2026-12-10-whistler-slice5-drivebc/task-5..13-brief.md`. Context: `global-and-context.md`, `preflight.md`, `progress.md`.

Brief script: `bash /Users/matheusgoncalves/.claude/plugins/cache/claude-plugins-official/superpowers/7.0.2/skills/subagent-driven-development/scripts/task-brief <plan> N`.

## Plan C facts already settled (don't re-research)
- Camera 691 is live (200 JPEG, 2026-12-10). Ship six cameras.
- Winter tires on Hwy 99 (Horseshoe Bay–Whistler–Pemberton): **Oct 1 – Mar 31**, from the gov.bc.ca South Coast map (page updated 2026-11-24). Task 9 Part B ships with `activeFrom {10,1}`, `activeTo {3,31}`.
- There is **no stable DriveBC Hwy 99 URL** (the site only has trip-planner pan/zoom URLs). Task 8 takes its BLOCKED path: keep `https://www.drivebc.ca/` and tell the owner.
- Corridor overlay on live data is correct; `maxDistanceM` stays 1000. The only false positive is 105243 (C7).
- Live fixtures captured 2026-12-10: bbox (10 events), Hwy 99 (9), province-closed (RIDE-102273). The synthetic chain-up event is in `open511-closed-chainup-synthetic.json`.
- Still open:
  - Open511 interval offset: keep the 8 h tolerance until the Task 12 gate compares one event on drivebc.ca.
  - Camera OGL licence: cameras on, with a kill switch; the owner may disable them.

## Parked defects (fix in the whole-branch review, not separately)
- The error page ("Nothing reliable right now.", e.g. a 400 for an unknown `?scenario`) renders no header or menu. Check API 5xx and timeouts too.
- Stevens advisor says "Spring conditions, best early" in December during a Winter Storm Warning.
- The Travel tile's route text is clipped at 340 px.
- The chevron and gear SVGs appear as unnamed image nodes. The 4 dev selects lack labels.
- Settings: the inactive unit (°C) has low contrast; the gear button is 32×32. Header subtitle contrast.
- P3c M5: per-part snapshot max age (product decision).
- Scan the tests for other wall-clock dependence.

## Owner action items (optional, not blocking)
- At deploy time: clear `RESORT_ALERT_STEVENS_PASS`.
- Email MSC about ECCC usage.
- `nvm alias default 24.24.0`.
- Update the Heroku CLI.
- VoiceOver pass.
- Decide on the dev-only audit overrides (glob ^11, rimraf ^6).

## Ledgers (all under `is-stevens-open/.superpowers/sdd/`)
- `2026-12-10-localhost-flawless/progress.md`: master ledger (P0–P3d, decisions, priority list).
- `2026-12-10-whistler-slice5-drivebc/`: Plan C (rulings C1–C7, briefs, C1 report and review).
- `2026-12-10-whistler-slice4-canada-weather/`: Plan B (rulings B1–B5, preflight).
- `2026-12-10-wa-accuracy-fixes/`: Plan A (rulings A1–A12, preflight, global constraints).
- `2026-12-10-country-resort-menu/`: Plan D (complete).
