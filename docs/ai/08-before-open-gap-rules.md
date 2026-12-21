# Before-open gap rules (decided 2026-12-15)

Bug: Stevens 2026-12-15 about 06:45. Before Vail marks lifts Scheduled (06:40 that day, 08:00 the day before), every lift reads Closed. The advisor said "Stay: Resort is closed", the AI was skipped, and the status page said "Road's open. Mountain isn't". Reported on r/stevenspass. The night before, tomorrow's card also showed a "Resort closed" chip and lost its Go tiers for the same reason.

Root cause: a feed with no lift open, held or Scheduled sets the season status to CLOSED. Before the lift window that only means "nothing posted yet", but the today gate (legacy and P13 `resortClosedToday`), the ops profile (today and tomorrow), the AI gate and the page all read it as "closed today".

Owner principle: outside operating hours is the most important time for this app (the night before, early morning). Lifts are not running then. "Closed" before the lift window comes only from a CLOSED or SEASON_OVER override (the break glass), a closure the resort states, or the existing hard stops (road closed, extreme alert, power outage). From the lift window start, "no lifts running" may read closed, as today.

## Terms

- **Feed-only closed (FOC):** the feed reads closed with no lift open or on hold (Scheduled lifts may be listed, as on feeds that read closed until a lift spins); no closure stated by the resort; no override.
- **Gap (today):** FOC, before the day's lift window (operating reason PENDING_HOURS), outside the night-start window, not a tubing-only day (tubing open, no ski lift: the resort says skiing is closed), and not G5.
- **Recent runs (E):** lifts ran today or on any of the 6 days before (live tracker or history `ops_daily`, read even while history consumers are off), or the feed shows terrain above 0.
- **No recent runs (N):** not E, and history knows at least 2 of those 7 days (coverage not "none").
- **Unsure (U):** neither E nor N (history down, fresh boot, new resort). Treated like E: never "closed".
- **Missed day:** E, and the last day that should have run (yesterday for today; today after its lift window for tomorrow) was observed (coverage "partial" or "full"; a live row stays "partial" until a restart loads the finalized one) with no run in history or the tracker.
- **In-season evidence** (used by G5 and the evening AI call) includes a history run in the last 7 days, so it survives restarts and a quiet wind-hold day.

## Today, before the lift window (the gap)

| ID | When | Decision | Copy |
|---|---|---|---|
| G1 | Gap + E or U | From snow, weather and road. Rules ceiling Your call, the same as any morning before lifts are confirmed (also with Scheduled lifts). The AI runs on the normal morning schedule and may say Probably yes from the conditions (never Go: lifts not posted). | Support and reason: "Lift status not posted yet". Snow, weather and road reasons as usual. No "Resort closed" chip. |
| G2 | G1 + missed day | Ceiling Your call | Caution: "Lifts didn't run yesterday. Check the resort before you go." |
| G3 | Gap + N | Ceiling Probably not. The AI may judge Probably not or Stay from context (road, weather, stated reason). | Caution: "Lifts haven't run in recent days. Check the resort before you go." |
| G4 | Road closed, extreme alert, power outage, stated closure, override CLOSED or SEASON_OVER | Unchanged hard stops (Stay) | Unchanged |
| G5 | Lifts Scheduled before open, with in-season evidence | Unchanged ("Planned to open today" / "Lifts scheduled today") | Unchanged |
| G5b | Lifts Scheduled before open, no in-season evidence (opening-day morning, stale data) | The gap, evidence unsure (the schedule outweighs "no recent runs"): G1 or G2 | "Lifts scheduled today" |
| G6 | Night-start window (Crystal Thu/Fri) | Unchanged night line | Unchanged |
| G7 | Before lifts post (any lift feed that loaded), operations assessed open yesterday (any source), no stated resort or road closure | AI ceiling Probably yes (rules keep Your call); G2 and G3 still win. The AI input says it operated yesterday and is not closed (bounded mode only), and the AI season gate opens only while this cap applies | Caution: "Lift status not posted yet. Check the resort before you go." |
| G8 | Ignored lift feed with OPEN_FOR_SEASON, before lifts post, nothing assessed yesterday | AI ceiling Probably yes; a feed error keeps it; only an active stated resort or road closure removes it; G2 and G3 still win | Caution: the same line |
| G9 | Any other resort before lifts post (owner decision 2026-12-20), whatever the lift feed: a failed feed, no feed, an open reading kept overnight, with or without an assessed day | AI ceiling Probably yes (rules keep their own verdict); only an active stated resort closure, a closed road, G2, G3 or a hard or soft stop removes it. No operated-yesterday fact, no season gate | Caution: the same line |

Before lifts post means today, operating reason PENDING_HOURS, outside the night-start window (G6) and with no pre-open plan (G5). The most cautious ceiling wins. The advisor always adds the caution; the rules card leaves it out when a reason or the support line already starts with "Lift status not posted yet" (owner decision 2026-12-20), and the AI card keeps it, since its reasons are the AI's. While G7 to G9 apply, in bounded and final mode, the AI input carries `liftStatusNotPosted`, so open claims fail the content check, including a pronoun or the resort's own name as the subject and future lift phrasings ("lifts will run today"). Road sentences pass: a road as the nearest subject before the claim (a road named earlier, before a resort or lift subject, does not hide the claim), "it" or "they" after a road subject in the sentence, or, for a resort named after a pass, a road-only ending ("to all vehicles", "eastbound", "chains", "traction") or "open again" after a closure make it a road claim.

## Today, inside and after the lift window (unchanged)

- W1: inside the window, no lift open, held or Scheduled: closed (no lifts running), as today. Known risk: a delayed opening on a storm day reads closed until a lift is Scheduled. Not in this fix.
- W2: after the window: "Closed for the day", as today.

## Tomorrow (any time, mostly the night before)

| ID | When | Decision | Copy |
|---|---|---|---|
| T1 | FOC + E or U | Today's closed feed says nothing about tomorrow: ops not "closed", no "Resort closed" chip. Ceiling Probably yes (rules and AI), except once today's lifts are done and most of them ran (owner decision 2026-12-21: no ceiling then; unknown count keeps it). Evening AI call eligible; the AI prompt no longer says "closed". | Conditions as usual |
| T2 | T1 + missed day (today's window ended with no run) | Ceiling Your call | Caution: "Lifts didn't run today. Check the resort before you go." |
| T3 | FOC + N | Ceiling Probably not, AI eligible with that ceiling | Caution: "Lifts haven't run in recent days. Check the resort before you go." |
| T3b | FOC with lifts Scheduled + N (the evening before opening day) | As T1 with evidence unsure: the schedule outweighs "no recent runs" (same as G5b) | Conditions as usual |
| T4 | Stated closure, override, D11 no-opening signal | Unchanged (no feed-only closure when D11 fires) | Unchanged |

AI input in the gap: `operations.closed` false, `operations.liftStatusNotPosted` true, plus `operations.noRecentLiftRuns` with N; never `plannedToOpenToday` (that stays for the Crystal pre-open line); no operating hours; open-now claims fail the content check.

## Status page (today)

- P1: gap + E or U: neutral grey page, headline "Lift status not posted yet". Never red, never "closed".
- P2: gap + N: neutral grey page, headline "Lifts haven't run in recent days".
- DAY_STATUS_MODE on gives the same page and the same advisor flags (P13 `resortClosedToday` false in the gap).
- Tubing-only day before open: red "tubing only" page and a Stay advisor on both legacy and on mode (a stated closure, not the gap).
- Known difference (IC5, ends at the P13 `on` flip): one road direction closed before open, legacy shows the red road page, DayStatus the gap line; shadow logs `day_status_diff` for it.

## Lessons learned (for new sessions)

1. **Off-hours is the main use.** Skiers check the night before and before dawn, when no lift runs. Every rule that reads lift state must be tested at those times: the night before (tomorrow card), pre-dawn (today card and page), and after close. Tests written only inside operating hours hid this bug for weeks.
2. **"No lift running" is not "closed".** A lift feed is a live snapshot. Before the lift window it says only that nothing is posted yet. Vail resorts list lifts Scheduled late (Stevens 06:40 to 08:00); other feeds read closed until a lift spins (Crystal). Closure needs a stated reason or the owner's override.
3. **False "closed" costs more than false "maybe".** Telling people an open resort is closed sends them home on a powder day and loses trust in public (r/stevenspass). Unsure resolves to "not confirmed yet", never "closed".
4. **In-season proof must survive restarts.** The lift run tracker is in memory; every deploy and daily dyno cycle wipes it. Read history (`ops_daily` through `opsView`) for recent runs, even while history consumers are off.
5. **Workarounds hide bugs.** The RESORT_OVERRIDES OPEN override for Stevens (set 12-08, removed 12-11 in v330) masked this. When a workaround is removed, re-check the off-hours states it covered.
6. **One state, every surface.** The same root cause showed up in four places: advisor today, advisor tomorrow (chip and lost Go tiers), the AI gate and prompt, and the status page. P13 DayStatus must change in step, or shadow mode logs diffs. Fix at a shared resolver, then test each surface.
7. **Watch the data, not just the code.** The history DB (`ops_observations`) showed exactly when the feed changed (Stevens Scheduled at 06:40 and 08:00). Use it to confirm timing before designing a rule.

## Not in this fix

- Reddit as unverified AI context: P15 (AI status decider).
- Delayed opening inside the lift window (W1).
- Pushing finalized `ops_daily` rows into the in-process views (not needed once a "partial" day counts as observed).
