# ResortStatus work board

**Last updated:** 2026-12-14 00:19 PST · Prod: **v335 = `5c41218`** = `origin/main` (deployed 00:04, smoke test OK 00:08, merged to main)

One view of all work: every plan, what it contains, where it stands, what is open, and what waits on the owner.
Detail lives in each plan's own **Progress** table (start, finish, duration per task). This board links to them.

**Status words:** `Done` (in prod) · `Shipped-pending` (built, on a branch, not in prod) · `In progress` · `Planned` (plan written, not started) · `Not started` · `Blocked (owner)` · `Parked` (decided to wait).

**Update rule (Claude):** update this board and the plan's Progress table when a task starts, when it finishes, at every deploy, and whenever an item is added or closed. Times are real local timestamps from `date`, never estimates.

---

## 1. Now

| What | State | Next action | Who |
|---|---|---|---|
| P13 Unified rules `DayStatus` (roadmap step 2) | Executing (subagent-driven); Task R started 00:20 | Task R (road approaches research) running; then DS2b: [2026-12-14-unified-day-status.md](../superpowers/plans/2026-12-14-unified-day-status.md) | Claude |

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
| P09 | Localhost-flawless / outside-hours batch (no plan file; ledger `2026-12-10-localhost-flawless`) | Closed for the day, opens today, D1-D7 | Done | — | main |
| P10 | Batch 2 owner decisions (ledger `2026-12-13-batch2-owner-decisions`) | Closed-for-day headline, night line, "Planned to open today" (D16) | Done (v335) | — | main |
| P11 | Crystal pre-open AI + snow-first (no plan file; owner decisions 2026-12-13) | Crystal summary before open; great snow outweighs minor road warnings | Done (v335) | — | main |
| P12 | [History DB v1](../superpowers/plans/2026-12-11-history-db.md) | Postgres history, recorder, warm start, D11 v2 | Shipped-pending (`8ee284b`, all 11 tasks + final review) | Rebase onto `5c41218`, go-live gate, deploy + migrate, flags (§5). Postgres already provisioned | `feat/history-db` (diverged; not in main) |
| P13 | [Unified rules DayStatus](../superpowers/plans/2026-12-14-unified-day-status.md) | One rules answer to the 9 status questions, read by every surface | Planned; decisions DS1-DS4 done | Task R (approach research), then Task 0 | `feat/unified-day-status` off `5c41218` |
| P14 | [History program v2](../superpowers/plans/2026-12-12-history-program-v2.md) | Long-term retention/archive | Not started | Waits on P12 deploy (G21) | — |

## 3. Roadmap: AI status decider (D17, [07-ai-status-decider.md](../ai/07-ai-status-decider.md))

| Step | Work | Status | Depends on |
|---|---|---|---|
| 1 | Owner decisions §6 #1 (unify rules first) | Done 2026-12-13 | — |
| 1b | Owner decisions §6 #2-12 (call shape, trigger, model, budget, vetoes, shadow, go-live) | Not started | — |
| 2 | **P13 Unified rules `DayStatus`** (W0) | In progress (Task R) | DS2b after Task R |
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
- **P08:** no stable Hwy 99 URL; camera OGL licence; minor-event cross-check; page colour follows resort status, not `resolveStatus`, when the road is closed (→ P13, DS3).
- **P10:** Thu/Fri 16:00-16:30 gap; headline copy M-1; restart inside the night window reads OPERATING; no night line on a partial/unknown road (→ P13).
- **P11:** DriveBC free-text descriptions mostly read chains as all vehicles (safe side, accepted).
- **Unplanned:** White Pass lift feed frozen at night reads OPERATING (seen v335 00:08; 07 §5.3 "frozen feed"); candidate for P13 inputs (staleness) or its own fix.
- **P12:** final-review minors (hostless URL treated local, sticky `/health` `lastErrorCode`, `HISTORY_MIGRATE=skip` warning, DOMAINS duplicate); owner questions: on-hold lifts line, 320 px verdict-pill overflow.

## 5. Waiting on the owner

Checked 2026-12-14 00:19 against git (`origin/main`), Heroku (`is-stevens-pass-open`: releases, add-ons, non-secret config, secrets as SET/UNSET only), the code on `main` and the SDD ledgers.

| Item | Plan | Evidence today | Steps |
|---|---|---|---|
| History DB go-live | P12 | `feat/history-db` (`8ee284b`) not in `main`; prod code has no `src/history`. Heroku Postgres **Essential-0 already attached** (`DATABASE_URL` SET) but unused by prod code. `HISTORY_ENABLED` and `HISTORY_CONSUMERS_ENABLED` UNSET | 1) Claude rebases `feat/history-db` onto `5c41218` and re-runs gates; 2) owner gives the go-live gate verdict (P12 Task 10 shadow report); 3) owner deploys; migration runs on release; 4) owner sets `HISTORY_ENABLED=true`, later `HISTORY_CONSUMERS_ENABLED=true` |
| AI decider decisions §6 #2-12 | Roadmap 1b | 07 §6: only #1 decided | Asked one at a time when P13 nears its end (needed before roadmap step 4) |
| Confirm `REDDIT_EXTERNAL_KEY` was rotated after the Reddit re-auth | P01 | Key SET (length 38); rotation can't be verified from config | Owner confirms, or rotates |
| DS2b: road "now" when the main approach is closed but another is open | P13 | Coming after Task R | One question, options from the research |

**Closed by this check:** merge of `release/2026-12-14-snow-first` (`origin/main` = `5c41218`); Whistler unhide (live); `NODE_ENV=production` (verified); `REDDIT_OAUTH_SETUP_ENABLED` unset (verified); `HEROKU_API_KEY` not set on the app (nothing to narrow there); DriveBC N-1 and N-2 (shipped); P13 plan review (owner chose subagent-driven execution); Postgres provisioning (done). `AI_SUMMARY_MODEL`, `_MAX_TOKENS`, `_TIMEOUT_MS` unset (defaults apply, as intended).

## 6. Releases

| Release | Commit | Date | Contains |
|---|---|---|---|
| v335 | `5c41218` | 2026-12-14 00:04 | **Prod.** P10 + P11 (batch 2, Crystal pre-open AI, snow-first) |
| v334 | `0ec137a` | 2026-12-12 17:40 | Previous |

## 7. Housekeeping

- `docs/progress/checkpoint.md` and `history.md` are stale (stop at 2026-12-11).
- Stale plan headers: P06 "NOT STARTED", P07 "NOT STARTED", P08 "IN PROGRESS"; no plan's checkboxes were ever ticked (status above comes from git + ledgers, audited 2026-12-14).
- `RESORT_ALERT_MT_BAKER` is set to an empty value on Heroku (shows nothing); can be unset.
- Old branches: `fix/warmup-gap` (likely superseded by `8bae5ca`), `onboard-white-pass` (abandoned, remote gone).
