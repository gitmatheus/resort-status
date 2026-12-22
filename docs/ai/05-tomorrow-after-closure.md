# Tomorrow's verdict when the pass or resort is closed today

Feeds: W2 plan OD1 and Tasks 1-3 ([plan](../superpowers/plans/2026-12-08-w2-ai-quick-fixes.md)). Code paths are in `is-stevens-open` (read-only), checked at `2d8184b`. Verdict names follow the code: `STAY < PROBABLY_NOT < YOUR_CALL < PROBABLY_YES < GO`. The brief's "PROBABLY_GO" is `PROBABLY_YES` in code.

**Short answer.** A closure tells us little about tomorrow until we know three things: what is closed, why, and whether an official end comes before tomorrow's first chair. We already fetch most of what we need to answer those questions, but it gets thrown away before it reaches the advisor. The recommended default is a **PROBABLY_NOT ceiling**, which is what OD1 already proposes. Two changes go with it:

- The ceiling should key off a correct "closed" signal. The current one is wrong (finding F1).
- The ceiling should widen as soon as the road reopens or the closure has an official end time before opening.

## Findings that change the plan

| # | Finding | Evidence | Covered by our data? |
|---|---|---|---|
| F1 | **`resortClosed` means "no lift is running according to the feed right now". It does not mean "closed today".** Season status comes from the provider's live `isOpen` flag unless `RESORT_OVERRIDES` is set, and the scenario is ignored. Crystal sets `isOpen` only when a lift is `Open`. Stevens and White Pass count any lift that isn't `Closed`. Summit uses status text or lift counts. Baker parses page text. So overnight and pre-opening behaviour differs by resort and **is unverified**. If a feed marks lifts closed after hours, two things happen. First, Gate 3 already skips the tomorrow AI call (`ai-summary-service.ts:136`) at 16:30. Second, W2 Task 2's cap (`tomorrow && resortClosed`) would cap tomorrow at PROBABLY_NOT **every evening**. | `services/resort-operations/service.ts:41-43`; `resort-operational-status.ts:104-126`; `resorts/crystal/providers/resort-status.ts:89`; `stevens/.../resort-status.ts:344-345`; `white-pass/.../resort-status.ts:99-100`; `summit-snoqualmie/.../summit-reportpal-parser.ts:192-194`; `mt-baker/.../resort-status.ts:11-41` | The signal exists but means the wrong thing. No signal says "closed for the day" or gives a reason. |
| F2 | **The closure's cause, start, end and category are fetched, then dropped.** `fetchWsdotHighwayAlerts` keeps `EventCategory`, `EventStatus`, `StartTime`, `EndTime`, `ExtendedDescription` and `LastUpdatedTime`. The assessor reduces them to four booleans plus a headline string. `AdvisorContext` sees only `hasActiveClosureAlert` and similar flags. | `fetchers/road-alerts/wsdot/wsdot-highway-alerts-fetcher.ts:50-62`; `core/road-alerts/processors/road-alert-assessor.ts:94-117`; `services/road/service.ts:53-56`; `advisor/AdvisorContextBuilder.ts:434-438` | **Yes, already fetched.** Wiring it through is the cheapest win. |
| F3 | **"Active" ignores `EndTime`.** An alert counts as active if it was updated in the last 12 h. A closure that has ended but was edited recently stays "active". A multi-day closure that nobody edited for 12 h drops to "recent". Separately, the closure keyword `"closed"` also matches lane closures. | `road-alert-corridor-matcher.ts:138-152`; `road-alert-semantic-normalizer.ts:23-39, 147-165` | Data is present; the logic is wrong. |
| F4 | **A failed WSDOT fetch can read as "pass closed".** On error the pass fetcher returns `isOpen:false`, and when the fallback alerts fetch is also null, the road service sets `roadClosed = !isOpen` without checking `error`. | `fetchers/road/conditions/wsdot/wsdot.ts:532-542, 764-768`; `services/road/service.ts:25-26` | Bug. A data error isn't a closure. |
| F5 | **The tomorrow path uses today's state with no expiry.** The road gate always returns PROBABLY_NOT for tomorrow. The power gate caps tomorrow at PROBABLY_NOT on today's outage. The extreme-alert gate returns STAY for tomorrow even if the alert ends tonight. NWS `ends`/`expires` and the power `estimatedRestoreTime` are fetched but never reach the context. W2 Task 3 then **removes `road` and `alerts` from tomorrow's AI input**, so the AI gets the cap but none of the facts behind it. | `AdvisorHardStops.ts:127-163, 207-226, 409-433`; `fetchers/forecast/nws/nws-alerts.ts:174-177` vs `services/alerts/service.ts:64-100`; `fetchers/infrastructure/power/power-status-normalizer.ts:9` vs `AdvisorContextBuilder.ts:458-460` | Fetched but dropped. |

## 1. Open questions, phrased so code can answer them

| ID | Question | Answer from |
|---|---|---|
| Q1 | Is the closure real? Is the road source healthy (no `error`) and fresh, and is this something other than a fetch failure? | `RoadStatus.error`, freshness (F4) |
| Q2 | What is closed: the access road (both directions or one), the resort, or both? | `roadClosed` / `roadPartial` (`wsdot.ts:355-387`); resort signal (F1) |
| Q3 | What type of closure is it? One of: avalanche control, collision/spinout, weather/avalanche danger, slide/flood/washout, planned work, seasonal, or unknown. | Alert `EventCategory` + headline + `ExtendedDescription`; pass `RoadCondition` / `RestrictionText` |
| Q4 | Does the closure have an **official end before tomorrow's opening minus the drive buffer**? | Closure alert `EndTime`; text such as "no estimated time" or "until further notice" |
| Q5 | How long has it been closed: under 6 h, 6-24 h, or over 24 h? WSDOT berms closures it expects to last more than 24 h. | Alert `StartTime` |
| Q6 | Does tonight's or tomorrow's forecast keep the hazard going? Signals: a winter storm, blizzard or high-wind warning whose `ends` is after opening; heavy snow or an atmospheric river; freezing rain; rain on snow with a high snow level. | NWS alert `ends`/`expires` (dropped); `tonightForecast` and `tomorrowDaytimeForecast` text and wind |
| Q7 | Is the resort closure **scheduled** (pre-season, a non-operating day) or **unplanned** (wind or ice hold, power, road, low snow)? | `RESORT_OVERRIDES`; Baker `isAreaClosed` / `isTemporarilyClosed` / `reopenMessage`; Summit `operations.resortStatus`; Crystal/Summit/Baker banners. No calendar exists. |
| Q8 | Does a power outage near the resort have an estimated restore time before opening? | `outages[].estimatedRestoreTime` (Stevens, Crystal, Summit only) |
| Q9 | When will we know more? Is the road reopening, or the next scheduled re-run, before the rider must decide? | Scheduler; reopen event |

## 2. Closure-cause taxonomy

| Cause | How we detect it today | Predicts tomorrow | Typical duration (sources) |
|---|---|---|---|
| **R1 Avalanche control** | Headline or description text (e.g. "for avalanche control"); `EventCategory`. Not surfaced (F2). | Usually ends before morning. WSDOT schedules it midnight-06:00 where possible. A planned window may have `EndTime`. | 30 min-2 h, longer with heavy debris ([WSDOT avalanche control](https://wsdot.wa.gov/travel/operations-services/avalanche-control)) |
| **R2 Collision / spinout / stuck vehicles** | Category "Collision" maps to `incident` (`road-alert-semantic-normalizer.ts:71-83`), but closure keywords take precedence, so the cause is lost | Short. Rarely relevant to tomorrow unless the storm continues. | Main cause of closures; "for hours" ([WSDOT blog, Jan 2025](https://wsdotblog.blogspot.com/2025/01/why-did-pass-close-examining-common.html)) |
| **R3 Weather / avalanche danger (storm closure)** | Text such as "high avalanche danger", "until further notice" or "no estimated time" in `RoadCondition` / description. NWS warnings run in parallel. | Persists while the storm lasts. Use NWS `ends` and forecast (Q6). | Hours to days. All four passes closed 6-9 Jan 2022, with Stevens closed about a week ([Herald](https://www.heraldnet.com/?p=753203), [Columbian](https://columbian.com/news/2022/jan/11/washingtons-white-pass-stevens-pass-remain-closed-to-travelers)) |
| **R4 Slide / flood / washout / trees** | Category "Rockslide"/"Landslide" maps to `incident`, "Flooding" to `weather`; also text | Multi-day. Never fixed overnight. | US 2 closed MP 50-99 for flood damage in Dec 2025; Stevens access reopened 1 Jan 2026 ([WSDOT](https://wsdot.wa.gov/about/news/2025/us-2-travel-reopen-east-skykomish-sunday-jan-4), [WSDOT](https://wsdot.wa.gov/about/news/2025/access-us-2-stevens-pass-reopen-daytime-pilot-car-operations-starting-dec-29)) |
| **R5 Planned work** | Category "Construction"/"Maintenance"; `StartTime`/`EndTime` usually set | Official window is reliable | Published in advance |
| **R6 Seasonal** | Excluded by config: Crystal excludes Chinook/Cayuse, Baker excludes Artist Point (`resorts/*/road/alert-config.ts`) | **Doesn't apply to access routes.** US 2, I-90, US 12 and SR 410 up to Crystal Mountain Blvd are kept open, and SR 542 is kept open up to Heather Meadows ([WSDOT SR 410](https://wsdot.wa.gov/about/news/2025/sr-410-chinook-pass-and-sr-123-cayuse-pass-close-season-friday-oct-24), [WSDOT SR 542](https://wsdot.wa.gov/about/news/2024/sr-542-road-artist-point-has-closed-season)) | Season-long |
| **R7 One direction closed** | `status = "Partially Open"`, `roadClosed=false` (`wsdot.ts:371-387`) | Not a closure for the gate. Matters only if the closed direction is the rider's. | n/a |
| **R8 Data error** | Reads as closed (F4) | Nothing | n/a |
| **S1 Pre-season / season over** | `RESORT_OVERRIDES` `CLOSED`/`SEASON_OVER`; Baker "closed for the season" (`mt-baker/.../source-parser.ts:249-252`) | Closed tomorrow unless the opening date is tomorrow. No opening-date field. | Until the announced date |
| **S2 Scheduled non-operating day** (limited early-season days, lift-specific days) | **Can't detect.** No operating calendar (`resorts/*/scheduling/scheduling-config.ts` has hours only). | Fully predictable if we had the calendar | Calendar |
| **S3 Weather hold (wind, ice)** | Lifts `On-Hold`/`Closed` during hours; no reason field | Depends on tomorrow's wind and ice forecast (Q6) | Usually hours |
| **S4 Power outage** | `powerStatus` (Stevens, Crystal, Summit only); the restore estimate and whether it passed reach the AI as information only | Not from the estimate. Info only (owner decision 2026-12-21): a utility restore estimate never changes a verdict, cap, stop or caution | Varies |
| **S5 Low snow** | Free text only (banners) | Won't fix overnight. Resorts announce reopenings ahead of time. | Days or more |
| **S6 Resort closed because the road is closed** | Road + resort both closed | Follows the road. The stated reason may differ: Stevens cited snow while US 2 was cut in Dec 2025 ([KUOW](https://www.kuow.org/economy/2025-12-23/is-stevens-pass-closed-because-of-a-lack-of-snow-or-is-it-just-saying-that-to-avoid-refunds)) | Follows the road |
| **U Unknown** | Closed, with no category or text match | Treat with the default (§4) | n/a |

**Reliability of "estimated reopening".** Neither WSDOT API has a reopening field ([HighwayAlerts schema](https://wsdot.wa.gov/traffic/api/HighwayAlerts/HighwayAlertsREST.svc/help/operations/GetAlertsAsJson), [MountainPassConditions schema](https://wsdot.wa.gov/traffic/api/MountainPassConditions/MountainPassConditionsREST.svc/help/operations/GetMountainPassConditionsAsJson)). `EndTime` is nullable. WSDOT reopens "after … clearing … is completed", not on a timetable. Unplanned closures commonly say "no estimated time for reopening", which is also our own fixture's wording (`core/dev-scenarios.ts:921`).

Treat the signals this way:

- An `EndTime` on a **planned** closure (avalanche control window or construction) is strong evidence.
- An `EndTime` on an unplanned closure is weak evidence.
- A missing `EndTime` is the norm.

The site serves the tomorrow verdict mostly between 16:30 and 23:30, and closures that are still in effect in the evening skew toward R3 and R4. Short R1 and R2 closures have usually cleared by then.

## 3. Decision matrix (tomorrow range; the AI picks within min..max)

Preconditions: Q1 passes, meaning the data is not an error. A closure that has **already lifted** at evaluation time gets the full range plus a "recent closure" caution. That is the existing `hasRecentClosureAlert` path.

| Cause | Tomorrow signals | Range | Copy (no numbers, per OD2) | Re-evaluate |
|---|---|---|---|---|
| R1/R2 short type | Official end before opening, or planned window | PROBABLY_NOT..YOUR_CALL. The engine's quality verdict applies once the road reopens. | "Pass is closed now for avalanche work; crews expect it open before morning." | On reopen (next engine cycle); morning run |
| R1/R2 short type | No end time, closed under 6 h, no storm warning past opening | PROBABLY_NOT..YOUR_CALL | "Pass closed now for a crash. These usually clear within hours; check before you leave." | On reopen |
| R3 storm closure | Warning `ends` after opening, heavy snow or wind forecast, or "until further notice" | STAY..PROBABLY_NOT | "Pass closed for avalanche danger and the storm continues tomorrow." | On reopen; morning run |
| R3 storm closure | Storm ends before opening, closed under 24 h | PROBABLY_NOT..YOUR_CALL | "Pass closed now; the storm eases overnight, so it may reopen by morning. Big snow if it does." | On reopen |
| R4 damage, or any closure over 24 h | Any | **STAY (final, no AI)** | "Highway closed for storm damage; no reopening announced." | On reopen only |
| R5 planned | Window ends before opening | Full range | "Overnight road work ends before morning." | n/a |
| R7 one direction | Any | Full range, plus a friction caution | "One direction of the pass is closed." | n/a |
| R8 data error | Any | UNKNOWN for the road. Cap YOUR_CALL and add a missing-data caution; **never treat as closed**. | "Road status unavailable right now." | Next cycle |
| S1 pre-season | Opening date isn't tomorrow | STAY (final) | "Not open for the season yet." | n/a |
| S1 pre-season | Opening date is tomorrow | Full range, opening-day caution | "Opening day tomorrow, with limited terrain likely." | Morning |
| S2 scheduled day | Tomorrow is an operating day | Full range (closure irrelevant) | "Closed today as scheduled; open tomorrow." | n/a |
| S3 weather hold | Tomorrow's wind or ice signal is lower | PROBABLY_NOT..YOUR_CALL | "Lifts on wind hold today; winds ease tomorrow." | Morning |
| S3 weather hold | Same or worse tomorrow | STAY..PROBABLY_NOT | "Winds stay strong tomorrow; more lift holds likely." | Morning |
| S4 power | Outage listed, with or without a utility restore estimate (owner decision 2026-12-21, "Info only": the estimate never changes the verdict, ceiling, stop or caution; it reaches the decider and the summary as information, marked outdated once passed) | STAY..PROBABLY_NOT (final stop) | "Power: outage restoration not yet confirmed" | Outage leaves the utility's list |
| S5 low snow | Any | STAY (final) until the resort announces reopening | "Closed for lack of snow." | n/a |
| S6 road-driven | Follows the road row | Road row | Road row | Road row |
| U unknown | Any | **STAY..PROBABLY_NOT** (default, §4) | "Closed today; we don't know yet whether that holds for tomorrow." | On reopen; morning |

Two operating rules:

- **Timing.** After 16:30 no tomorrow AI slot exists (`ai-summary-service.ts:33-38`). Only the engine refreshes, every 20 min until 23:30 (`core/resorts/scheduling/default.ts:5-7`). So **cause → range must live in the engine**. When the road reopens, the material key (Task 5) drops the cached AI verdict and the engine verdict shows. The morning question is handled by today's scenario: the 03:00 engine run and the 06:00 AI run.
- **Provider names.** The skills say AI prose must never name providers, but the owner's sample copy says "WSDOT expects". See OQ6.

## 4. Recommended default (cause or forecast unknown)

**Range STAY..PROBABLY_NOT, with engine default PROBABLY_NOT, widened automatically on reopen.** This keeps OD1's `{ mode: "cap", ceiling: "PROBABLY_NOT" }`, but applies it only to a correct closed-now signal. The reasons:

1. **Costs are asymmetric.** A wasted drive over a closed pass costs a rider a day plus hours of travel. Missing a good day after an unexpected overnight reopening costs a check of the site in the morning, which today's scenario already covers.
2. **Selection effect.** Closures still in effect at evening viewing time skew toward long types (R3/R4).
3. **Not STAY-final.** Most closures by count are short (R1/R2), and forcing STAY would repeat mistake type (a).
4. **Not YOUR_CALL.** That would feed mistake type (d), hedging.

## 5. Data gaps, ranked

| Rank | Gap | Effort | Legal | Unlocks |
|---|---|---|---|---|
| 1 | Pass the closure alert's `startTime`, `endTime`, `eventCategory`, headline and description into a typed `roadClosure` context. Classify cause by category and keywords. Make "active" honor `endTime` (F2, F3). | S | Official-keyed, already in use | Q3-Q5, rows R1-R5 |
| 2 | Fix road error → closed (F4) | XS | n/a | Q1 |
| 3 | A real "resort closed for the day" signal. Record whether any lift ran today (in memory; DB in the app). Expose provider reason text: Baker `isAreaClosed` / `isTemporarilyClosed` / `reopenMessage`, Summit `resortStatus` (F1). | S-M | Same sources as today. The risky scrapes stay risky (see [02-data-sources](../website/02-data-sources.md)). | Q2, Q7 |
| 4 | NWS alert `ends`/`expires` into `normalizeAlerts`. Scope the extreme gate to alerts active at tomorrow's opening. | S | Official-public | Q6; fixes STAY on an alert that ends tonight |
| 5 | Power `estimatedRestoreTime` into the context | S | As today | Q8 |
| 6 | Owner-maintained resort calendar: opening date and non-operating days | S code + owner time | Clean (no scrape) | S1/S2 |
| 7 | NWS period `probabilityOfPrecipitation` (unset for tomorrow, `services/weather/service.ts:159`); gridpoint `snowLevel`/`windGust`. Today we fetch only temperature, wind chill, QPF and snowfall (`noaa-elevation-forecast.ts:389`). | M | Official-public | Q6 precision |
| 8 | Planned closures announced ahead of time. Verify whether `SearchAlertsAsJson` with `SearchTimeEnd=now` (`road-alert-service.ts:30-37`) returns alerts that start in the future. | S to verify | Official-keyed | R1/R5 |
| 9 | Store the closure history ourselves, to measure real per-pass durations | M | Ours | Calibrates the ranges (Track AI) |
| 10 | Power for White Pass and Baker (no provider today) | M | Utility ToS unreviewed | S4 at two resorts |

## 6. W2 vs later

| Item | Where |
|---|---|
| **Task 1 amend:** replace the fixed `ROAD_CLOSED_TOMORROW_DOWNGRADE → [STAY, PROBABLY_NOT]` with `tomorrowClosureRange(closure)` from §3, rows R1-R5/R8/U. Extend the policy: `{ mode: "cause_aware", unknownCeiling: "PROBABLY_NOT" }`, keeping `hard_stop` as the flip. | W2 Task 1 |
| **Task 2 amend: do not ship `tomorrow && context.resortClosed` as written** (F1). In W2, cap only on `RESORT_OVERRIDES` `CLOSED` or explicit provider closure text (Baker flags). Otherwise no cap. | W2 Task 2 |
| New **Task 2b:** gaps 1, 2, 4 and 5 (alert fields, error ≠ closed, alert `ends`, power restore time). They use data we already fetch, with no new sources or calls. | W2 (new) |
| **Task 3 amend:** for tomorrow, replace `road: null` with a coded `roadTomorrow` = { closedNow, cause, officialEnd: `before_opening` \| `after_opening` \| `none`, closedFor: `lt6h` \| `6to24h` \| `gt24h` }. No raw text. Without it the AI can't word the copy in §3. | W2 Task 3 |
| Verify per-feed overnight `isOpen` with a 24 h read-only capture of each resort feed, before or alongside Task 2 | W2 Task 0 / pre-req |
| Gap 3 (a "closed for the day" signal), gap 6 (calendar), gap 7 (NWS precision), gap 9 (history) | Track AI |
| Push on reopen; app copy with the official time shown from data; per-resort morning refresh | App track |

## 7. Owner questions (each has a recommended answer)

| # | Question | Recommendation |
|---|---|---|
| OQ1 | Default when the cause is unknown: PROBABLY_NOT ceiling or STAY? | **PROBABLY_NOT ceiling** (§4) |
| OQ2 | The pass is closed now, but there is an official reopening before first chair. How high can tomorrow go before the reopening is confirmed? | **YOUR_CALL**. Full range once it reopens. |
| OQ3 | Damage, washout, or any closure over 24 h: STAY final with no AI call? | **Yes** |
| OQ4 | After a reopening, cap tomorrow or only add a caution? | **Caution only**, for 12 h |
| OQ5 | Gate 3 also skips the tomorrow AI call whenever `resortClosed` is true. If the feed capture shows that this fires after hours, let the 16:30 tomorrow call run? That is up to 1 extra call per resort per day, against W2's "calls must not go up". | **Yes, after the feed check.** Otherwise tomorrow AI is silently dead for that resort every evening. |
| OQ6 | May copy name the road agency ("WSDOT expects…")? | **No.** Use "road crews expect…". The UI links to the source alert. |
| OQ7 | Will you maintain a small per-resort calendar (opening date, non-operating days)? | **Yes.** About 10 min per season; it removes guessing on S1/S2. |

## Owner decisions (2026-12-08)

| # | Question | Decision |
|---|---|---|
| Q1 | Tomorrow ceiling when closed today, cause unknown | **PROBABLY_NOT** (range STAY…PROBABLY_NOT); range opens automatically on reopening |
| Q2 | Pass closed but planned end before first chair | **Up to YOUR_CALL, with an explicit caveat in the copy** (e.g. "only if the pass reopens as planned"); full range once reopening is confirmed |
| Q3 | Damage/washout or closure > 24h | **STAY, no AI call** (code hard stop) until reopening |
| Q4 | Road recently reopened | **Caution only for 12h**, no cap |
| Q5 | 16:30 tomorrow AI call when lifts merely stopped for the evening | **Allow, after a 24h read-only feed capture** confirms overnight feed behaviour |
| Q6 | Name WSDOT in advice text | **No** — generic ("road crews expect…") + source link in UI |
| Q7 | Resort status model | **Hybrid**: expiring override (config var, `reason` + `until`, old `RESORT_OVERRIDES` format still accepted) → live lift signal (any lift open = OPEN) → partial calendar (repo file; opening/closing/closed days, unknown allowed) → feed text → UNKNOWN. Cost skip kept for PRE_SEASON / SEASON_OVER / scheduled closed days. `/health` flags stale overrides. Ships in W3 |
| Q8 | Use Google-style "AI overview" insights for resort status | **Yes, as a daily Claude web check** (2026-12-08): read official resort pages + WSDOT first, capped web search (allowed domains only) as fallback; structured result with source URL + verbatim quote, verified in code; one signal in the Q7 hybrid model below override and live lifts; shadow-logged ~2 weeks before it drives anything; ~$1–3/month. Ships with the website bug-fix batch (W3). Scraping Google AI Overviews rejected (no API, against Google terms) |
