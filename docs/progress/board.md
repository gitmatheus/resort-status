# ResortStatus work board

**Last updated:** 2026-12-18 21:10 PST · Prod: **v357 = `4eee407d`** = `origin/main` (AI status decider live: `DAY_STATUS_MODE=on`, `AI_STATUS_DECIDER_MODE=live` since v357; resolver night-open and clock fix; go-live review fixes; `AI_STATUS_REASONS_VISIBLE` unset, reasons hidden)

One view of all work: every plan, what it contains, where it stands, what is open, and what waits on the owner.
Detail lives in each plan's own **Progress** table (start, finish, duration per task). This board links to them.

**Status words:** `Done` (in prod) · `Shipped-pending` (built, on a branch, not in prod) · `In progress` · `Planned` (plan written, not started) · `Not started` · `Blocked (owner)` · `Parked` (decided to wait).

**Update rule (Claude):** update this board and the plan's Progress table when a task starts, when it finishes, at every deploy, and whenever an item is added or closed. Times are real local timestamps from `date`, never estimates.

---

## 1. Now (priority order)

| # | What | State | Next action | Who |
|---|---|---|---|---|
| 1 | Season override fix | Done. Deployed v349 (`3107d9fe`) 2026-12-18 14:50; `RESORT_OVERRIDES` White Pass and Baker `OPEN_FOR_SEASON` v350. Values: OPEN_FOR_SEASON, PRE_SEASON, SEASON_OVER; none changes a rules day output. AI decider reads them as season context. Page colour fixed per resort; snow and rain run whatever the status. Prod 14:51: health ok, White Pass UNKNOWN in hours, Baker OPEN | Claude checks White Pass after 16:00 | Claude |
| 2 | Test run speed and development process | Done. Deployed v353 (`ef586df5`) 2026-12-18 16:57 through the new `npm run deploy` gate: npm test 474.5 s to 25.5 s, whole deploy 85 s. Analysis: [test-perf-2026-12-18.md](test-perf-2026-12-18.md) | Follow-up done: v354 (`920fa822`) Ctrl-C/SIGTERM/SIGHUP cleanup, gate minors, `.claude/skills/fast-test-loop` skill; deploy took 75 s | Claude |
| 3 | P13 Unified rules `DayStatus` + P15 AI status decider, together | Live in prod since v357 (2026-12-18 21:05 PST): `DAY_STATUS_MODE=on`, `AI_STATUS_DECIDER_MODE=live`. Full Haiku eval PASS on the shipped prompt (unsafe 0, fallbacks 0/156, merged at or above rules on every question, $0.28). Rollback: `AI_STATUS_DECIDER_MODE=shadow` and/or `DAY_STATUS_MODE=shadow`, no deploy | Owner: reason lines copy (reworded before showing); relabel 6 S1 UNKNOWN eval labels against the Dec 16 ruling; skier guidance plan (camera tip on road closed with lifts running); S1 label agreement 93% vs 95% target; 14-day shadow gate waived by going live | Claude monitoring, then owner |
| 4 | P12 History DB | Recording; `HISTORY_CONSUMERS_ENABLED=true`. Go-live report 2026-12-17 FAIL on one gate (Baker weather coverage 90.3% on 2026-12-16, needs 95%). No write errors since v345. Then roadmap step 3 (advisor decision in the DB), P14, Stevens advisor captures report | After item 3 | Claude |

**Deployed 2026-12-18 afternoon:** v351 (`e1dc54b4`) AI text regenerates once after a restart when out of date; operations read from lift counts when terrain is missing (Baker). v352 (`8251b8f6`) served status follows the lifts inside hours on reliable feeds (text says Open, no lift running reads resort not operating).

**Deployed this week:** v345 history connection fix, v346 White Pass untrusted lift feed, v347 status headline and tubing removed, v348 White Pass lifts shown with the note "Might not reflect actual operations".

**Owner calls still open (parked, existing behavior):** Summit "not spinning" wording missed by the regex (owner prefers the AI); rules answer OPEN when the lift feed shows lifts open but the resort text says closed today; off mode shows OPEN while lifts are only Scheduled; advisor does not show source conflicts ("agency says open, resort says closed"); duplicate keys in `RESORT_OVERRIDES` keep the last one.

**Time sinks:** [time-sinks.md](time-sinks.md).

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
| P13 | [Unified rules DayStatus](../superpowers/plans/2026-12-14-unified-day-status.md) | One rules answer to the 9 status questions, read by every surface | Live in shadow (v338, 2026-12-14) | Diff log review, then `on` | merged to `main` at `016f227` |
| P14 | [History program v2](../superpowers/plans/2026-12-12-history-program-v2.md) | Long-term retention/archive | Not started | Unblocked by P12 deploy (G21); after P12 consumers go on | n/a |
| P15 | [AI status decider](../superpowers/plans/2026-12-15-ai-status-decider.md) | AI fills the 9 DayStatus answers, 3 checks, rules fallback, budget guard, shadow table, eval | Done, deployed v341, shadow mode v342 (f6e51f9) | Shadow 14+ days; before-live items in the rulings file | `feat/ai-status-decider` |

## 3. Roadmap: AI status decider (D17, [07-ai-status-decider.md](../ai/07-ai-status-decider.md))

| Step | Work | Status | Depends on |
|---|---|---|---|
| 1 | Owner decisions §6 #1 (unify rules first) | Done 2026-12-13 | n/a |
| 1b | Owner decisions §6 #2-12 (call shape, trigger, model, budget, vetoes, shadow, go-live) | Done 2026-12-14 (07 §8) | n/a |
| 2 | **P13 Unified rules `DayStatus`** (W0) | Prod shadow since v338 (2026-12-14 21:56 PT); `on` after 2-3 days of diff logs | n/a |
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
- **Unplanned (resolved v346, 2026-12-17):** White Pass lift feed frozen at night reads OPERATING (seen v335 00:08; 07 §5.3 "frozen feed"); candidate for P13 inputs (staleness) or its own fix.
- **White Pass fix (v346):** the Lifts tile shows "Not confirmed" before open on a closed road; trusted resort page colour under an OPEN override with a closed road (`status-helpers.ts:121`, owner decision); trusted resorts let a decided OPEN outrank a stated closure (`compute.ts:339`, owner decision).
- **History fix (v345):** report-queries ROLLBACK failure handling and unbounded ROLLBACK; a client is reused after a FATAL 57P01.
- **P12 release (2026-12-14):** history road rows lack `chainsLevel` (lives on the services road summary, not core `RoadStatus`; rebase review M-3); `a152fbc` (status cache reads the status as served) has no dedicated test; "limited, all lifts running" can show together; half the lifts counts as "most". Fixed in the release: `tests/status-late-arrival.test.ts` failed during the 5-min-TTL morning peak (test fake only, prod code unchanged, also failed on `5c41218`).
- **P12:** final-review minors (hostless URL treated local, sticky `/health` `lastErrorCode`, `HISTORY_MIGRATE=skip` warning, DOMAINS duplicate); owner questions: on-hold lifts line, 320 px verdict-pill overflow.

## 5. Waiting on the owner

Checked 2026-12-14 12:24 against git (`origin/main`), Heroku (`is-stevens-pass-open`: releases, add-ons, non-secret config, secrets as SET/UNSET only), the code on `main` and the SDD ledgers.

| Item | Plan | Evidence today | Steps |
|---|---|---|---|
| History DB go-live report | P12 | Recording since 2026-12-14 12:22 PST (v337). The report excuses time before the recorder started, so today's partial day does not fail coverage. `--days` counts back from today, and today is shown but not gated | **On 2026-12-17 (morning or later)**, from `is-stevens-open-histrel` (built): `DATABASE_URL=$(heroku config:get DATABASE_URL -a is-stevens-pass-open) npm run history:report -- --days 4 --health-url https://resortstatus.com/health` (gates 12-14, 12-15, 12-16). Exit 0 = PASS. Paste the output to Claude. Optional early sanity check on 2026-12-15 with `--days 2` |
| History consumers on | P12 | Waits on the PASS above | `heroku config:set HISTORY_CONSUMERS_ENABLED=true -a is-stevens-pass-open` (or OK Claude to set it). Rollback: `heroku config:unset HISTORY_CONSUMERS_ENABLED -a is-stevens-pass-open` |

**Closed 2026-12-14 19:10:** AI decider decisions §6 #2-12 (grilling; recorded in 07 §8). Future item: ntfy.sh phone push for budget and ops alerts.

**Closed 2026-12-14 12:33:** DS2b answered (a): road stays CLOSED, "Open from <origin>" note only when the other approach is fully covered by the feed and reads open.

**Closed 2026-12-14 12:24:** P12 deploy (v336 `73263e2`, migrations applied), merge to `main` (`origin/main` = `73263e2`, fast-forward), `HISTORY_ENABLED=true` (v337). **Dropped:** shadow transfer. It copies only days prod has no data on, and the shadow switched to the final build on 2026-12-14, the same day prod started recording, so it would copy nothing.

**Closed by the 00:19 check:** `REDDIT_EXTERNAL_KEY` rotated (owner confirmed 2026-12-14); merge of `release/2026-12-14-snow-first` (`origin/main` = `5c41218`); Whistler unhide (live); `NODE_ENV=production` (verified); `REDDIT_OAUTH_SETUP_ENABLED` unset (verified); `HEROKU_API_KEY` not set on the app (nothing to narrow there); DriveBC N-1 and N-2 (shipped); P13 plan review (owner chose subagent-driven execution); Postgres provisioning (done). `AI_SUMMARY_MODEL`, `_MAX_TOKENS`, `_TIMEOUT_MS` unset (defaults apply, as intended).

## 6. Releases

| Release | Commit | Date | Contains |
|---|---|---|---|
| v346 | `502776c` | 2026-12-17 17:05 | **Prod.** Untrusted lift feed: generic `liftFeedReflectsOperations` rule, White Pass status from stated closure, override and posted hours |
| v345 | `4ba6623` | 2026-12-17 15:37 | History connection fix: warm pool, keepalive, 10 s connect limit, decision row retry |
| v344 | n/a | 2026-12-17 09:37 | Config only: `RESORT_OVERRIDES` White Pass OPEN |
| v337 | `73263e2` | 2026-12-14 12:22 | Config only: `HISTORY_ENABLED=true` (recorder on, consumers off) |
| v336 | `73263e2` | 2026-12-14 12:18 | P12 History DB (migrations 001-003), advisor lift share and snow amounts in words (no numbers, no em dashes), finalize uses the live lift window. Prod smoke 12:26: 6 resorts, 0 snow numbers, 0 lift counts, 0 em dashes; logs 0 errors |
| v335 | `5c41218` | 2026-12-14 00:04 | P10 + P11 (batch 2, Crystal pre-open AI, snow-first) |
| v334 | `0ec137a` | 2026-12-12 17:40 | Previous |

## 7. Housekeeping

- Local servers: shadow :3002 (`73263e2`, history on) kept as a cross-check until the 2026-12-17 report, then stopped. :3001 (batch2 at `5c41218`) kept for P13. :3003 stopped 12:25.
- Worktree `is-stevens-open-histrel` and branch `release/2026-12-14-history-db` can be removed after the go-live report (merged).
- Stale plan headers: P06 "NOT STARTED", P07 "NOT STARTED", P08 "IN PROGRESS"; no plan's checkboxes were ever ticked (status above comes from git + ledgers, audited 2026-12-14).
- `RESORT_ALERT_MT_BAKER` is set to an empty value on Heroku (shows nothing); can be unset.
- Old branches: `fix/warmup-gap` (likely superseded by `8bae5ca`), `onboard-white-pass` (abandoned, remote gone).
