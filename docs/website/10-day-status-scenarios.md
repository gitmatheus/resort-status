# Day status scenarios: open, closed for the day, closed for the season

Status: working catalog, 2026-12-10. It drives two things: how the page reads a resort's day (the "outside hours" batch, OH, in `is-stevens-open`), and what the short-retention history DB must store (a separate plan after the Whistler release).

"Now" means the behaviour of the OH batch as built (uncommitted at the time of writing, tests in `tests/oh-outside-hours.test.ts`). "Gap" marks a case the current inputs cannot get right.

## Inputs the logic has today

| Input | Where | Limits |
|---|---|---|
| Local time vs the day's window | `scheduling-config.ts` per resort, `dailyHours` per weekday | Official hours only for Whistler (8:30-16:00), Mt Baker (9:00-15:30), White Pass (8:45-16:00), flagged `hoursKnown`. Stevens, Crystal and Summit use a wide 09:00/09:30-22:00/22:30 window. |
| Lift counts | resort feed: open, on hold, scheduled, closed, total | Crystal's feed lags the real close (`liftFeedTrustedOutsideHours: false`). Feeds can be stale, degraded (0 lifts) or down. |
| Terrain % | resort feed | Unknown whether every feed keeps it above 0 after close. |
| Stated closures | resort notes: `PRE_SEASON`, `CLOSED_TODAY`, wind closure | Only for resorts whose notes we parse. |
| Overrides | `RESORT_OVERRIDES` env: `OPEN`, `CLOSED`, `SEASON_OVER` | Manual. |
| Lift-run tracker | in-memory (`lift-run-tracker.ts`): first and last run and the stop time, today and yesterday | Lost on every server restart. Heroku restarts dynos about daily. Each dyno has its own. |

Evidence that a resort is in season (needed before saying "Closed for the day"): the tracker saw lifts run today or yesterday, or fresh feed data shows terrain above 0%. Scheduled lifts alone are not evidence, because a feed can list opening-day lifts the evening before the season starts.

## A. Normal in-season days

| # | Scenario | Now | Desired | Gap / note |
|---|---|---|---|---|
| A1 | Lifts running in the window | Open | Open | — |
| A2 | After the published close (hours known), lifts ran today | Closed for the day | Same | — |
| A3 | Same, but the feed now shows the lifts as Scheduled (tomorrow) | Closed for the day (run today = evidence) | Same | Before OH this read OPEN (Whistler bug). |
| A4 | After close, hours unknown (Stevens, Crystal, Summit), lifts ran and stopped at or after 15:30 | Closed for the day | Same | `earliestDailyCloseMinutes` default 15:30. |
| A5 | Resort runs past the published close (holiday, event) | Open while the feed shows open or held lifts | Same | Fresh data beats the hours table. |
| A6 | After midnight, before open | "Status not yet available" (PENDING_HOURS) | See decision D1 | — |
| A7 | Before open, feed lists today's lifts as Scheduled | PENDING_HOURS (before OH: OPEN) | See D1 | **Behaviour change in OH.** |
| A8 | Delayed opening (avalanche control): lifts Scheduled inside the window | Open (scheduled counts as not closed) | "Delayed opening" or "Opening soon" | Gap: no delayed-opening signal. Pre-existing. |
| A9 | Only a beginner conveyor or one lift open | Open | Open, with the lift count showing the scale | — |

## B. Holds, early closes, closed days

| # | Scenario | Now | Desired | Gap / note |
|---|---|---|---|---|
| B1 | Wind hold mid-day, lifts restart | Not closed for the day; Open again on restart | Same | Tested. |
| B2 | All lifts stop before 15:30 and never restart (all-day hold or early close) | Lifts not running until 15:30, then Closed for the day | Same | Can't tell a hold from an early close without a resort statement. |
| B3 | Resort announces an early close ("closing at 1 pm") | As B2 | Closed for the day from the stated time | Gap: we don't parse early-close statements. |
| B4 | Resort closed today by schedule (Mt Baker midweek; tonight's live data shows Mt Baker `CLOSED_TODAY`) | Stated closure wins (CLOSED_TODAY) | Same | Works only where notes are parsed. |
| B5 | Scheduled closed day with no statement, ran yesterday | In the window: lifts not running. After a known close: Closed for the day | "Closed today" all day | Gap: needs the resort's operating calendar. |
| B6 | Second closed day in a row, no statement | No evidence, so the old behaviour | "Closed today" | Gap: calendar or DB history (ran 2+ days ago). |
| B7 | A lift left "On hold" overnight by the feed | Lagging feeds (Crystal): held lifts demoted after hours and held day lifts in the evening (D2). Trusted feeds: hold counts as running | Closed for the day on lagging feeds; real holds kept on trusted feeds | A trusted feed that leaves a hold overnight would still block it; revisit with DB history. |

## C. Night skiing

| # | Scenario | Now | Desired | Gap / note |
|---|---|---|---|---|
| C1 | Stevens night skiing until 22:00 | Open until the lifts stop, then Closed for the day | Same | — |
| C2 | Stevens day-only day (no night session) | Closed for the day once lifts stop after 15:30 | Same | — |
| C3 | Crystal evening, feed still shows day lifts (Chinook Express, Rainier Express, Green Valley) Open | From 16:30 only the night lifts (Discovery, Gold Hills, Quicksilver) count | Same | The list is NOT verified: it comes from a web check for 25/26 plus names in the feed on 2026-12-10. The feed has per-lift `Hours`/`NightHours` fields, empty today. OH2: prefer the feed fields when filled, normalized names, and no evening rule if no configured name matches (renamed lifts). "Discovery Conveyor" counts as a day lift. |
| C3b | Crystal adds or renames a night lift | Before OH2: shown Scheduled at night, so a wrong "Closed for the day" | Open while it runs | OH2 fail-safe; later: learn night lifts from DB history (lifts seen open after 16:30). |
| C4 | Crystal night session ends about 20:00 but the lagging feed keeps the night lifts Open | Open until 22:00 | Closed for the day at the real end | **Gap:** Crystal night hours and days are unverified (Thu-Sun from Dec 26 per a web check); needs `dailyHours`. |
| C5 | Crystal day without night skiing; night lifts lag Open in the evening | Open until 22:00 | Closed for the day | Same gap as C4. |
| C6 | Summit night areas and tubing | Wide window plus the tracker | Per-area truth | Parked: tubing-only day reads as operating. |

## D. Season edges

| # | Scenario | Now | Desired | Gap / note |
|---|---|---|---|---|
| D-1 | Pre-season, nothing ever ran | Pre-season or closed, never Closed for the day | Same | Tested (Whistler, all Scheduled, terrain 0). |
| D-2 | Evening before opening day, lifts listed as Scheduled | Not in season, so pre-season | "Opens tomorrow" if stated | Scheduled is deliberately not evidence. |
| D-3 | Opening day before first run | PENDING_HOURS | "Opening day" | — |
| D-4 | Last day of the season, after close | Closed for the day | Same | — |
| D-5 | Day after the last day (no override yet) | Closed for the day after close, from yesterday's run | "Season over" once known | Until someone sets `SEASON_OVER` or the resort says so. |
| D-6 | Spring weekends-only: Monday after a Sunday run | Like B5 | "Open weekends" | Calendar gap. Tomorrow verdict is covered by D11 v2 (ran in the last 7 days is evidence). |
| D-7 | `SEASON_OVER` or `CLOSED` override | Override wins, never Closed for the day | Same | Tested. |
| D-8 | Stated PRE_SEASON (White Pass, Stevens tonight) | Stated closure wins | Same | Tested. |

## E. Data quality and infrastructure

| # | Scenario | Now | Desired | Gap / note |
|---|---|---|---|---|
| E1 | Feed stale after close (no refresh 23:30-03:00) | Tracker still says Closed for the day | Same | — |
| E2 | Server restart after close, hours known, feed shows terrain > 0 | Closed for the day | Same | — |
| E3 | Restart after close, hours unknown, or terrain 0 | Old behaviour (no evidence) | Closed for the day | **Gap → DB:** run history must survive restarts. |
| E4 | Heroku daily dyno restart; more than one dyno | Tracker per process, wiped daily | One shared history | **Gap → DB.** |
| E5 | Degraded parse (total 0 or missing) | Not recorded; MISSING_LIFTS | Same | Fixed in the review round. |
| E6 | Feed down | UNKNOWN | Same; tracker kept | — |
| E7 | Dev time override | Not recorded | Same | Fixed in the review round. |
| E8 | DST spring-forward and fall-back days; Whistler (Vancouver) vs WA (Los Angeles) | Local-date keys per resort | Same | Tested (Mar 8/9, Nov 1). Node's tz data (ICU 78.3) puts America/Vancouver at UTC-7 in December 2026 (BC permanent Pacific daylight time), so Whistler is one hour ahead of WA in winter. Always use per-resort zones, never a shared "Pacific" assumption. |
| E9 | Road closed or unknown at the same time | Road status keeps its own headline; "Closed for the day" only when the status ends up CLOSED | Same | Fixed in the review round. |

## F. Downstream consumers

| # | Consumer | Now | Note |
|---|---|---|---|
| F1 | Advisor "tomorrow" verdict after close | OUTSIDE_HOURS acts like the old after-close state | Existing F2 tests pass. |
| F2 | Advisor hard stops and "Outside hours" chip | Shared `isAfterCloseReason` | — |
| F3 | Future push alerts (app) | n/a | "Closed for the day" must never fire a "resort closed" alert. |
| F4 | AI summary | Reads time-based modes, not the reason | No change. |
| F5 | DayStatus: every consumer reads one decision | Headline, page colour, Travel tile, advisor gates and the AI summary gate read one `DayStatus` in `DAY_STATUS_MODE=on` ([P13 plan](../superpowers/plans/2026-12-14-unified-day-status.md)) | Shadow first; `off` is the kill switch. |

## Decisions for the owner (one at a time)

- **D1, before open: DECIDED 2026-12-10 (owner): "Opens today".** Known hours: "Opens today at 8:30 AM"; unknown hours: "Lifts scheduled today". Neutral style, never green OPEN. Only with Scheduled lifts plus in-season evidence and no stated closure (batch OH2). Live trigger: Whistler at 00:09 local said "It is Open!" before open.
- **D2, held lifts after close (B7): DECIDED 2026-12-10 (owner): stopped, on lagging feeds only.** On Crystal (`liftFeedTrustedOutsideHours: false`) a lift still On hold outside the day's hours, or a held day lift in the evening window, is shown Scheduled and stops counting. Trusted feeds keep holds as running (a real evening wind hold during night skiing).
- **D3, Crystal night hours (C4/C5): DECIDED 2026-12-11 (owner): feed only.** The hardcoded `nightLiftNames` list is removed. Night lifts come only from Crystal's per-lift `NightHours` / weekday `Hours` (close at or after 18:00). While the feed carries no hours, every lift still Open or On hold after the evening threshold (16:30) counts as stopped. Accepted trade-off: on a real night-skiing evening with empty feed hours the page reads closed.
- **D4, early-close statements (B3): DECIDED 2026-12-11 (owner): lift-feed backstop only.** No note parsing. Sources checked: Crystal (banner), Summit (report comments) and Mt Baker (status/reopen text) carry notes; Stevens and Whistler (Vail feed) carry none; resorts often post early closes only on social media. A mid-day stop after lifts ran today already yields "Closed for the day"; tests cover it. Note parsing moves to the post-release ops-history plan.
- **D5, advisor before open: DECIDED 2026-12-11 (owner): keep Go.** "Should I go today?" is a trip plan, so Go before open is right; the reason reads "Lifts scheduled to open at 8:30 AM" (or "Lifts scheduled today") instead of "Partial operations".
- **D6, Summit tubing-only day: DECIDED 2026-12-11 (owner): closed for skiing + note.** 0 ski lifts open with tubing open: status Closed, status line "Tubing only today, no ski lifts", advisor No-go for skiing.
- **D7, restart gap (E3/E4): DECIDED 2026-12-11 (owner): accept until the history DB.** After a restart an in-season resort may show plain Closed at night; the post-release ops-history DB fixes it.
- **D8, routine roadwork (Whistler 2026-12-11): DECIDED (owner): minor, caution only.** Roadwork with the road open (single-lane alternating, one lane closed, daytime maintenance) is `minor_roadwork`: a caution ("expect brief roadwork delays"), the verdict can be Go, the Travel tile says "Roadwork" not "Restrictions", and the AI gets a structured `minor_roadwork` flag and must not contradict Go. Still caps: full closures, closure windows overlapping today's travel hours, chains/traction rules, stated delays of 30+ min. Applies to DriveBC and WSDOT construction alerts alike.
- **D9, rain flag (bug, 2026-12-11):** "Rain likely on the mountain" needs forecast rain/mixed precipitation plus an above-freezing elevation; a warm sunny base alone is not rain.
- **D10, ops terrain cutoff: DECIDED 2026-12-11 (owner): partial from 25%.** Operations count as partial (Go-eligible) from 25% open terrain, all resorts; under 25% stays limited. Lift-ratio fallback unchanged. Trigger: Whistler 84/295 runs (28.5%), 15/15 listed lifts, 7 in fresh, clear -> was Your Call, now Go. WA road guard: D8 applied to WSDOT; owner allowed one reviewed regeneration, not needed (919 cases unchanged). Live traffic as a road signal: deferred to the history-DB plan.
- **D11, "tomorrow" advisor verdict (v2): DECIDED 2026-12-11 via ADR-0005 (Q22), replaces the parked in-memory version.** Tomorrow may rise above STAY only when there is some sign the resort runs ski lifts tomorrow. Always evidence: ski lifts open, on hold or scheduled now (tubing never counts); a stated closure whose reopening date is today or tomorrow (a past date is not evidence). With usable history, also evidence: lifts ran on any of the last 7 resort-local days (today included), open terrain today, or an OPEN override. So a weekend-only resort that ran last Saturday is not forced to STAY on a Friday. Usable history means the feature flag is on, the warm load seeded the views, coverage reaches back 7 days and at least 5 of those days are known; a day with no row, a feed outage or no coverage is unknown and never counts as "did not run". Without usable history (DB down, thin coverage), the answer is STAY only on an explicit not-open-yet signal (a stated pre-season closure, or the resort saying lifts are not spinning yet); otherwise it is not forced. `SEASON_OVER` (only ever set by a `RESORT_OVERRIDES` entry) is never evidence, whatever history shows. Behind `HISTORY_CONSUMERS_ENABLED` (off by default). Code: `hasTomorrowOpeningEvidence` in `is-stevens-open/src/services/resort-operations/service.ts`.

## What the history DB (5-7 days) must answer

Derived from the gaps above (E3, E4, B5, B6, D-5, D-6, C4):

- Per resort and local day: first lift run, last lift run, stop time, the peak number of lifts open, terrain % over the day, and which named lifts ran (night lifts vs day lifts).
- Per day: stated closures and their source text, overrides active, notices shown.
- The observed close time per weekday, so known hours can be learned instead of guessed (Crystal, Stevens, Summit).
- Ran-N-days-ago queries, so a closed day after a weekend still counts as in season.
- Survives restarts and is shared by every dyno.
