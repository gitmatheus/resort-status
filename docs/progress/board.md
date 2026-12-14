# ResortStatus work board

**Last updated:** 2026-12-14 00:16 PST · Prod: **v335 = `5c41218`** (deployed 00:04; smoke test OK 00:08)

One view of all work: every plan, what it contains, where it stands, what is open, and what waits on the owner.
Detail lives in each plan's own **Progress** table (start, finish, duration per task). This board links to them.

**Status words:** `Done` (in prod) · `Shipped-pending` (built, on a branch, not in prod) · `In progress` · `Planned` (plan written, not started) · `Not started` · `Blocked (owner)` · `Parked` (decided to wait).

**Update rule (Claude):** update this board and the plan's Progress table when a task starts, when it finishes, at every deploy, and whenever an item is added or closed. Times are real local timestamps from `date`, never estimates.

---

## 1. Now

| What | State | Next action | Who |
|---|---|---|---|
| Merge `release/2026-12-14-snow-first` (`5c41218`) into `main` | Deployed as v335 (00:04); prod smoke test passed 00:08 (health 200, 6 resorts, 0 log errors) | Merge to `main` | Owner |
| P13 Unified rules `DayStatus` (roadmap step 2) | Plan written 00:10; DS1-DS4 answered 00:16 | Owner reviews the plan; next task is R (road approaches research), then DS2b: [2026-12-14-unified-day-status.md](../superpowers/plans/2026-12-14-unified-day-status.md) | Owner, then Claude |

## 2. Plans

| ID | Plan | Goal (one line) | Status | Open / next | Code location |
|---|---|---|---|---|---|
| P01 | [W1 website security](../superpowers/plans/2026-12-08-w1-website-security.md) | XSS, CSP, OAuth gating, log redaction | Done (`2d8184b`) | Deferred minors (§4) | main |
| P02 | [W2 AI quick fixes](../superpowers/plans/2026-12-08-w2-ai-quick-fixes.md) | Hard stops gate the AI, dedup, frozen prompt, Haiku 5.5 | Done (`edece52..39fb7c4`, 9b `6b78525`) | Deferred minors (§4) | main |
| P03 | [Vail resort-data service](../superpowers/plans/2026-12-09-vail-resort-data-service.md) | Stevens data from the Vail page feed | Done (`6c4bd37`) | Tasks 5-6 (gate, docs): unknown | main |
| P04 | [Whistler skeleton](../superpowers/plans/2026-12-09-whistler-skeleton.md) | Whistler as hidden sixth resort | Done, hidden | Unhide decision (owner); docs task unknown | main |
| P05 | [Country resort menu (Plan D)](../superpowers/plans/2026-12-10-country-resort-menu.md) | Country-grouped resort menu | Done (`223baf2..3a21cac`) | A11y parked items (§4) | main |
| P06 | [WA accuracy fixes (Plan A)](../superpowers/plans/2026-12-10-wa-accuracy-fixes.md) | WA validation report fixes | Done (`5a7ff9a..6f61cac`) | Plan header says "NOT STARTED" (stale) | main |
| P07 | [Whistler Canada weather (Plan B)](../superpowers/plans/2026-12-10-whistler-slice4-canada-weather.md) | ECCC/GeoMet weather for Whistler | Done (`f8b00ca..8d9489f`) | Minors (§4); header stale | main |
| P08 | [Whistler DriveBC (Plan C)](../superpowers/plans/2026-12-10-whistler-slice5-drivebc.md) | DriveBC roads, cameras for Whistler | Done (`516ffca..6d6dc61`) | Hwy 99 URL, camera licence, owner notes N-1/N-2 | main |
| P09 | Localhost-flawless / outside-hours batch (no plan file; ledger `2026-12-10-localhost-flawless`) | Closed for the day, opens today, D1-D7 | Done | — | main |
| P10 | Batch 2 owner decisions (ledger `2026-12-13-batch2-owner-decisions`) | Closed-for-day headline, night line, "Planned to open today" (D16) | Done (v335) | Merge to `main` pending | `release/2026-12-14-snow-first` |
| P11 | Crystal pre-open AI + snow-first (no plan file; owner decisions 2026-12-13) | Crystal summary before open; great snow outweighs minor road warnings | Done (v335) | Merge to `main` pending | `release/2026-12-14-snow-first` |
| P12 | [History DB v1](../superpowers/plans/2026-12-11-history-db.md) | Postgres history, recorder, warm start, D11 v2 | Shipped-pending (`8ee284b`, all 11 tasks + final review) | Go-live gate, Postgres provisioning, rebase onto new main (§3, §5) | `feat/history-db` (diverged) |
| P13 | [Unified rules DayStatus](../superpowers/plans/2026-12-14-unified-day-status.md) | One rules answer to the 9 status questions, read by every surface | Planned; decisions DS1-DS4 done | Task R (approach research), then Task 0 | `feat/unified-day-status` off `5c41218` |
| P14 | [History program v2](../superpowers/plans/2026-12-12-history-program-v2.md) | Long-term retention/archive | Not started | Waits on P12 deploy (G21) | — |

## 3. Roadmap: AI status decider (D17, [07-ai-status-decider.md](../ai/07-ai-status-decider.md))

| Step | Work | Status | Depends on |
|---|---|---|---|
| 1 | Owner decisions §6 #1 (unify rules first) | Done 2026-12-13 | — |
| 1b | Owner decisions §6 #2-12 (call shape, trigger, model, budget, vetoes, shadow, go-live) | Not started | — |
| 2 | **P13 Unified rules `DayStatus`** (W0) | Planned | Owner review + DS1-DS4 |
| 3 | Record advisor decision + rule trace in the history DB (shadow data) | Not started | P12 live, P13 |
| 4 | AI decider in shadow (W1-W6) | Not started | 1b, 2, 3 |
| 5 | Go live per question group (W7-W8) | Not started | 4 + go-live gates |

## 4. Open items by plan (follow-ups not yet scheduled)

- **P01:** un-nonced HTML on the catch-path `sendFile`; HTTPS redirect built from `Host`; F4.
- **P02:** SEASON_OVER "closed today" copy; `alertMaxSeverity` stays extreme after the tomorrow gate; 6 h `closedFor` magic number; stale lines in `docs/fetching-and-caching.md`; "us 3 inches" false negative; no timeout floor; LKG served in-window skip.
- **P03:** OpenSnow still sends a Vail Origin header (follow-up plan pending).
- **P04:** R11 follow-ups (B-M5..M9, B-I4 refactor, F10 for the other five resorts).
- **P05:** Settings inactive unit low contrast; gear button 32×32 (< 44); Travel tile origin text clipped at 340 px.
- **P07:** grid aria-label "NOAA" on Whistler; ECCC night column; "PT" label on Whistler; "at pass elevation" copy; 72 h "0 cm" card.
- **P08:** no stable Hwy 99 URL; camera OGL licence; minor-event cross-check; page colour follows resort status, not `resolveStatus`, when the road is closed.
- **P10:** Thu/Fri 16:00-16:30 gap; headline copy M-1; restart inside the night window reads OPERATING; no night line on a partial/unknown road (→ P13).
- **P11:** DriveBC free-text descriptions mostly read chains as all vehicles (safe side, accepted).
- **Unplanned:** White Pass lift feed frozen at night reads OPERATING (seen v335 00:08; 07 §5.3 "frozen feed"); candidate for P13 inputs (staleness) or its own fix.
- **P12:** final-review minors (hostless URL treated local, sticky `/health` `lastErrorCode`, `HISTORY_MIGRATE=skip` warning, DOMAINS duplicate); owner questions: on-hold lifts line, 320 px verdict-pill overflow.

## 5. Waiting on the owner

| Item | Plan | Steps |
|---|---|---|
| Merge `release/2026-12-14-snow-first` into `main` (deployed as v335) | P10, P11 | `git -C /Users/matheusgoncalves/CODE/GIT/is-stevens-open-next merge --ff-only origin/release/2026-12-14-snow-first` then push `main` (fast-forward from `0ec137a`) |
| Review the P13 plan (DS1-DS4 answered); DS2b after Task R | P13 | Plan §3 |
| History DB go-live: gate verdict, provision Heroku Postgres Essential-0, enable `HISTORY_ENABLED` then `HISTORY_CONSUMERS_ENABLED` | P12 | Per the P12 runbook |
| §6 decisions #2-12 of the AI decider | Roadmap 1b | One question at a time |
| Unhide Whistler | P04 | Decision |
| Unverified hand-off steps: rotate `REDDIT_EXTERNAL_KEY`, `NODE_ENV=production`, narrow `HEROKU_API_KEY` | P01 | Owner checks |
| DriveBC owner notes N-1 (road events in Resort Notices) and N-2 (Typical commute label) | P08 | Decision |

## 6. Releases

| Release | Commit | Date | Contains |
|---|---|---|---|
| v335 | `5c41218` | 2026-12-14 00:04 | **Prod.** P10 + P11 (batch 2, Crystal pre-open AI, snow-first) |
| v334 | `0ec137a` | 2026-12-12 17:40 | Previous |

## 7. Housekeeping

- `docs/progress/checkpoint.md` and `history.md` are stale (stop at 2026-12-11).
- Stale plan headers: P06 "NOT STARTED", P07 "NOT STARTED", P08 "IN PROGRESS"; no plan's checkboxes were ever ticked (status above comes from git + ledgers, audited 2026-12-14).
- Old branches: `fix/warmup-gap` (likely superseded by `8bae5ca`), `onboard-white-pass` (abandoned, remote gone).
