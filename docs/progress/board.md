# ResortStatus work board

**Last updated:** 2026-12-14 14:22 PST · Prod: **v337 = `73263e2`** = `origin/main` (deployed v336 12:18, `HISTORY_ENABLED=true` v337 12:22, smoke test OK 12:26)

One view of all work: every plan, what it contains, where it stands, what is open, and what waits on the owner.
Detail lives in each plan's own **Progress** table (start, finish, duration per task). This board links to them.

**Status words:** `Done` (in prod) · `Shipped-pending` (built, on a branch, not in prod) · `In progress` · `Planned` (plan written, not started) · `Not started` · `Blocked (owner)` · `Parked` (decided to wait).

**Update rule (Claude):** update this board and the plan's Progress table when a task starts, when it finishes, at every deploy, and whenever an item is added or closed. Times are real local timestamps from `date`, never estimates.

---

## 1. Now

| What | State | Next action | Who |
|---|---|---|---|
| P12 History DB shadow period | Live: v336 deploy 12:18 (migrations 001-003 applied), `HISTORY_ENABLED=true` v337 12:22, recording since 12:22. `/health`: enabled, leader, warmLoaded, no error. Consumers off | Wait for 3 completed days. Owner runs the go-live report on **2026-12-17** (§5), then `HISTORY_CONSUMERS_ENABLED=true`. Claude checks `/health` daily | Owner (report, flag) |
| P13 Unified rules `DayStatus` (roadmap step 2) | Built: Tasks 0-10 done, branch pushed at `016f227` (fix wave `de42861`, `f8df10e`; re-reviews clean) | Owner: merge to main (fast-forward) and deploy; shadow is the default. 2-3 days later Claude reads the diff logs, then `on`: [2026-12-14-unified-day-status.md](../superpowers/plans/2026-12-14-unified-day-status.md) | Claude |

## 2. Plans

| ID | Plan | Goal (one line) | Status | Open / next | Code location |
|---|---|---|---|---|---|
| P01 | [W1 website security](../superpowers/plans/2026-12-08-w1-website-security.md) | XSS, CSP, OAuth gating, log redaction | Done (`2d8184b`) | Deferred minors (§4) | main |
| P02 | [W2 AI quick fixes](../superpowers/plans/2026-12-08-w2-ai-quick-fixes.md) | Hard stops gate the AI, dedup, frozen prompt, Haiku 5.5 | Done (`edece52..39fb7c4`, 9b `6b78525`) | Deferred minors (§4) | main |
| P03 | [Vail resort-data service](../superpowers/plans/2026-12-09-vail-resort-data-service.md) | Stevens data from the Vail page feed | Done (`6c4bd37`) | Tasks 5-6 (gate, docs): unknown | main |
| P04 | [Whistler skeleton](../superpowers/plans/2026-12-09-whistler-skeleton.md) | Whistler as sixth resort | Done, **live** (in `ALLOWED_RESORT_KEYS`, listed by `/api/v2/resorts`, verified 2026-12-14) | Docs task unknown | main |
| P05 | [Country resort menu (Plan D)](../superpowers/plans/2026-12-10-country-resort-menu.md) | Country-grouped resort menu | Done (`223baf2..3a21cac`) | A11y parked items (§4) | main |
| P06 | [WA accuracy fixes (Plan A)](../superpowers/plans/2026-12-10-wa-accuracy-fixes.md) | WA validation report fixes | Done (`5a7ff9a..6f61cac`) | Plan header says "NOT STARTED" (stale) | main |
| P07 | [Whistler Canada weather (Plan B)](../superpowers/plans/2026-12-10-whistler-slice4-canada-weather.md) | ECCC/GeoMet weather for Whistler | Done (`f8b00ca..8d9489f`) | Minors (§4); header stale | main |
| P08 | [Whistler DriveBC (Plan C)](../superpowers/plans/2026-12-10-whistler-slice5-drivebc.md) | DriveBC roads, cameras for Whistler | Done (`516ffca..6d6dc61`); owner notes N-1 (one merged road-warning notice, `6773832`) and N-2 (Google Maps source label, accessible link names) shipped | Hwy 99 URL, camera licence | main |
| P09 | Localhost-flawless / outside-hours batch (no plan file; ledger `2026-12-10-localhost-flawless`) | Closed for the day, opens today, D1-D7 | Done | n/a | main |
| P10 | Batch 2 owner decisions (ledger `2026-12-13-batch2-owner-decisions`) | Closed-for-day headline, night line, "Planned to open today" (D16) | Done (v335) | n/a | main |
| P11 | Crystal pre-open AI + snow-first (no plan file; owner decisions 2026-12-13) | Crystal summary before open; great snow outweighs minor road warnings | Done (v335) | n/a | main |
| P12 | [History DB v1](../superpowers/plans/2026-12-11-history-db.md) | Postgres history, recorder, warm start, D11 v2 | Done, recording (v336 `73263e2` 2026-12-14 12:18; `HISTORY_ENABLED=true` v337 12:22). Gates: build 191/191, DB 4/4, lint 302, golden OK; reviews clean; localhost and prod smoke OK | Go-live report 2026-12-17, then consumers flag (§5). Transfer skipped (copies nothing, see §5) | main |
| P13 | [Unified rules DayStatus](../superpowers/plans/2026-12-14-unified-day-status.md) | One rules answer to the 9 status questions, read by every surface | Built; all tasks done; awaiting owner deploy | Owner deploy (shadow) | `feat/unified-day-status` on `73263e2` (pushed) |
| P14 | [History program v2](../superpowers/plans/2026-12-12-history-program-v2.md) | Long-term retention/archive | Not started | Unblocked by P12 deploy (G21); after P12 consumers go on | n/a |

## 3. Roadmap: AI status decider (D17, [07-ai-status-decider.md](../ai/07-ai-status-decider.md))

| Step | Work | Status | Depends on |
|---|---|---|---|
| 1 | Owner decisions §6 #1 (unify rules first) | Done 2026-12-13 | n/a |
| 1b | Owner decisions §6 #2-12 (call shape, trigger, model, budget, vetoes, shadow, go-live) | Done 2026-12-14 (07 §8) | n/a |
| 2 | **P13 Unified rules `DayStatus`** (W0) | Built (pushed `016f227`); owner deploy, prod shadow 2-3 days, then `on` | n/a |
| 3 | Record advisor decision + rule trace in the history DB (shadow data) | Not started | P12 live (done 2026-12-14), P13 |
| 4 | AI decider in shadow (W1-W6): plan to write after the P13 fix wave | Not started | 1b, 2, 3 |
| 5 | Go live, all 9 answers at once (W7-W8; 07 §8.5) | Not started | 4 + go-live gates |

## 4. Open items by plan (follow-ups not yet scheduled)

- **P01:** un-nonced HTML on the catch-path `sendFile`; HTTPS redirect built from `Host`; F4.
- **P02:** SEASON_OVER "closed today" copy; `alertMaxSeverity` stays extreme after the tomorrow gate; 6 h `closedFor` magic number; stale lines in `docs/fetching-and-caching.md`; "us 3 inches" false negative; no timeout floor; LKG served in-window skip.
- **P03:** OpenSnow still sends a Vail Origin header (follow-up plan pending).
- **P04:** R11 follow-ups (B-M5..M9, B-I4 refactor, F10 for the other five resorts).
- **P05:** Settings inactive unit low contrast; gear button 32×32 (< 44); Travel tile origin text clipped at 340 px.
- **P07:** grid aria-label "NOAA" on Whistler; ECCC night column; "PT" label on Whistler; "at pass elevation" copy; 72 h "0 cm" card.
- **P08:** no stable Hwy 99 URL; camera OGL licence; minor-event cross-check; page colour follows resort status, not `resolveStatus`, when the road is closed (→ P13, DS3).
- **P10:** Thu/Fri 16:00-16:30 gap; headline copy M-1; restart inside the night window reads OPERATING; no night line on a partial/unknown road (→ P13).
- **P11:** DriveBC free-text descriptions mostly read chains as all vehicles (safe side, accepted).
- **Unplanned:** White Pass lift feed frozen at night reads OPERATING (seen v335 00:08; 07 §5.3 "frozen feed"); candidate for P13 inputs (staleness) or its own fix.
- **P12 release (2026-12-14):** history road rows lack `chainsLevel` (lives on the services road summary, not core `RoadStatus`; rebase review M-3); `a152fbc` (status cache reads the status as served) has no dedicated test; "limited, all lifts running" can show together; half the lifts counts as "most". Fixed in the release: `tests/status-late-arrival.test.ts` failed during the 5-min-TTL morning peak (test fake only, prod code unchanged, also failed on `5c41218`).
- **P12:** final-review minors (hostless URL treated local, sticky `/health` `lastErrorCode`, `HISTORY_MIGRATE=skip` warning, DOMAINS duplicate); owner questions: on-hold lifts line, 320 px verdict-pill overflow.

## 5. Waiting on the owner

Checked 2026-12-14 12:24 against git (`origin/main`), Heroku (`is-stevens-pass-open`: releases, add-ons, non-secret config, secrets as SET/UNSET only), the code on `main` and the SDD ledgers.

| Item | Plan | Evidence today | Steps |
|---|---|---|---|
| P13 deploy (shadow) | P13 | Branch `feat/unified-day-status` at `016f227` pushed; `origin/main` (`73263e2`) is its ancestor; gates 201/201, lint 302, golden OK; localhost shadow 0 diffs, `on` equals shadow on live data | From `is-stevens-open-batch2`: `git push origin feat/unified-day-status:main` (fast-forward), then `npm run deploy`. Unset `DAY_STATUS_MODE` already means shadow. After 2-3 days Claude reads `day_status_diff` and asks before `heroku config:set DAY_STATUS_MODE=on -a is-stevens-pass-open`. Kill switch: `DAY_STATUS_MODE=off` |
| History DB go-live report | P12 | Recording since 2026-12-14 12:22 PST (v337). The report excuses time before the recorder started, so today's partial day does not fail coverage. `--days` counts back from today, and today is shown but not gated | **On 2026-12-17 (morning or later)**, from `is-stevens-open-histrel` (built): `DATABASE_URL=$(heroku config:get DATABASE_URL -a is-stevens-pass-open) npm run history:report -- --days 4 --health-url https://resortstatus.com/health` (gates 12-14, 12-15, 12-16). Exit 0 = PASS. Paste the output to Claude. Optional early sanity check on 2026-12-15 with `--days 2` |
| History consumers on | P12 | Waits on the PASS above | `heroku config:set HISTORY_CONSUMERS_ENABLED=true -a is-stevens-pass-open` (or OK Claude to set it). Rollback: `heroku config:unset HISTORY_CONSUMERS_ENABLED -a is-stevens-pass-open` |

**Closed 2026-12-14 19:10:** AI decider decisions §6 #2-12 (grilling; recorded in 07 §8). Future item: ntfy.sh phone push for budget and ops alerts.

**Closed 2026-12-14 12:33:** DS2b answered (a): road stays CLOSED, "Open from <origin>" note only when the other approach is fully covered by the feed and reads open.

**Closed 2026-12-14 12:24:** P12 deploy (v336 `73263e2`, migrations applied), merge to `main` (`origin/main` = `73263e2`, fast-forward), `HISTORY_ENABLED=true` (v337). **Dropped:** shadow transfer. It copies only days prod has no data on, and the shadow switched to the final build on 2026-12-14, the same day prod started recording, so it would copy nothing.

**Closed by the 00:19 check:** `REDDIT_EXTERNAL_KEY` rotated (owner confirmed 2026-12-14); merge of `release/2026-12-14-snow-first` (`origin/main` = `5c41218`); Whistler unhide (live); `NODE_ENV=production` (verified); `REDDIT_OAUTH_SETUP_ENABLED` unset (verified); `HEROKU_API_KEY` not set on the app (nothing to narrow there); DriveBC N-1 and N-2 (shipped); P13 plan review (owner chose subagent-driven execution); Postgres provisioning (done). `AI_SUMMARY_MODEL`, `_MAX_TOKENS`, `_TIMEOUT_MS` unset (defaults apply, as intended).

## 6. Releases

| Release | Commit | Date | Contains |
|---|---|---|---|
| v337 | `73263e2` | 2026-12-14 12:22 | **Prod.** Config only: `HISTORY_ENABLED=true` (recorder on, consumers off) |
| v336 | `73263e2` | 2026-12-14 12:18 | P12 History DB (migrations 001-003), advisor lift share and snow amounts in words (no numbers, no em dashes), finalize uses the live lift window. Prod smoke 12:26: 6 resorts, 0 snow numbers, 0 lift counts, 0 em dashes; logs 0 errors |
| v335 | `5c41218` | 2026-12-14 00:04 | P10 + P11 (batch 2, Crystal pre-open AI, snow-first) |
| v334 | `0ec137a` | 2026-12-12 17:40 | Previous |

## 7. Housekeeping

- Local servers: shadow :3002 (`73263e2`, history on) kept as a cross-check until the 2026-12-17 report, then stopped. :3001 (batch2 at `5c41218`) kept for P13. :3003 stopped 12:25.
- Worktree `is-stevens-open-histrel` and branch `release/2026-12-14-history-db` can be removed after the go-live report (merged).
- Stale plan headers: P06 "NOT STARTED", P07 "NOT STARTED", P08 "IN PROGRESS"; no plan's checkboxes were ever ticked (status above comes from git + ledgers, audited 2026-12-14).
- `RESORT_ALERT_MT_BAKER` is set to an empty value on Heroku (shows nothing); can be unset.
- Old branches: `fix/warmup-gap` (likely superseded by `8bae5ca`), `onboard-white-pass` (abandoned, remote gone).
