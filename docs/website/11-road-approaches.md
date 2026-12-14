# Road approaches per resort (DS2 caveat)

Status: research, 2026-12-14 (Task R of the unified DayStatus plan). It feeds the rule "inbound closed = road closed" and its caveat: some resorts have a second way in that can stay open. The config built from this doc is `src/core/resorts/road-approaches.ts` in `is-stevens-open`.

How to read the tables:

- **Feed + direction** is the `RoadStatus` field that carries the trip *to* the resort for riders on that approach. WSDOT pass reports use compass directions, so a west-side approach is `eastbound` and an east-side approach is `westbound`. DriveBC maps `toResort` onto `eastbound` and `fromResort` onto `westbound`.
- **Covered** says whether that feed reports the road riders on that approach actually drive. "Unknown" means it could not be confirmed.
- A real case cites a dated source. "Not stated" means the source did not say. Cases marked *(search result)* were read from a search summary, not from the page itself.

## Key findings

1. **The owner's example is real, and the feed probably cannot see it.** US 2 was closed west of Stevens Pass from 2025-12-10 to 2026-01-04. From 2025-12-29 the resort opened while the only way in was from Leavenworth (daytime pilot car, Tumwater Canyon detour via Chumstick Highway). The closure was a stretch of road on one side of the resort, not a one-way closure. Both directions were shut west of the resort, so a per-direction field most likely read "closed" both ways. Whether WSDOT's pass report showed this as closed or partial is unknown, because no snapshot exists. Seeing "open from the other side" probably needs closure *location* (mileposts from highway alerts or restriction text), not direction.
2. **A direction field gives the traffic direction, not the location.** For the three resorts at a pass summit (Stevens, Summit, White Pass), "eastbound closed at North Bend" blocks Seattle riders. "Westbound closed at the summit" (Oct 2026, I-90 MP 52) may not block Ellensburg riders at all. Direction alone maps to the right approach only when WSDOT closes at the far gates (North Bend / Easton, Skykomish / Coles Corner). That is the common pattern, but it does not always hold.
3. **Several approaches are not covered by any feed.** Each case below appeared in no feed:
   - Whistler's north approach (Pemberton) lies outside the DriveBC corridor.
   - White Pass's east approach beyond the summit zone: the Naches washout, Dec 2025 to Feb 2026.
   - Crystal's SR 410 between Enumclaw and Greenwater is outside the pass report. The Dec 2025 washout at MP 26.6 is also outside the alert range, which starts at MP 30.
   - Stevens' Tumwater Canyon: the pass report's coverage is unknown, and the canyon is outside the alert range.
4. **"Open" can mean daytime only.** In Dec 2025 to Jan 2026, US 2 east of Stevens and SR 542 to Mt Baker reopened 6 a.m. to 6 p.m. only, with a full closure every night. That matters for night skiing at Stevens.
5. **Two resorts have one way in during winter.** Crystal (SR 410 from Enumclaw; Chinook and Cayuse close each winter) and Mt Baker (SR 542 from Bellingham, a dead end) have no second approach, so the DS2b caveat never applies to them.
6. **The local history DB (2026-12-11 to 2026-12-13, about 42 rows per resort) holds no closures.** Every road observation is `open` or `restrictions`. The three alert lifecycles are DriveBC roadwork on Highway 99. It gives no real case yet.

## Stevens Pass

| Approach | Origins | Feed + direction | Seasonal | Notes |
|---|---|---|---|---|
| **US 2 from the west (Skykomish)**, primary | Monroe (commute origin), Seattle, Everett, Skykomish | WSDOT pass 10 "Stevens Pass US 2", `eastbound`. Alerts: US 2 MP 50-70 | Year round | Resort at about MP 64 |
| US 2 from the east (Leavenworth) | Leavenworth, Wenatchee, Coles Corner | WSDOT pass 10, `westbound`. Covered: unknown east of the summit. Tumwater Canyon (MP 85-99) and Coles Corner (about MP 84-85) are outside the alert range | Year round | Chumstick Highway is the passenger-car detour when Tumwater Canyon is closed |

Real cases:

| Date | Closed | Open | Duration | Source |
|---|---|---|---|---|
| 2025-12-10 to 2025-12-28 | US 2 MP 50-99, Skykomish to Leavenworth, both sides | Nothing; no detour | 19 days | [Spokesman-Review 2025-12-13](https://www.spokesman.com/stories/2025/dec/13/us-highway-2-near-leavenworth-us-12-near-naches-cl), [WSDOT 2025-12-26](https://wsdot.wa.gov/about/news/2025/access-us-2-stevens-pass-reopen-daytime-pilot-car-operations-starting-dec-29) |
| 2025-12-29 to 2026-01-03 (owner's example) | West: MP 50-64 (Skykomish to the resort). Also Tumwater Canyon MP 85-99. Full closure MP 50-99 nightly after 6 p.m. | East: Coles Corner to the resort, pilot car MP 72-64, 6 a.m. to 6 p.m., Chumstick detour around the canyon. The resort's lifts first ran on 12-29 | 6 days | [WSDOT 2025-12-26](https://wsdot.wa.gov/about/news/2025/access-us-2-stevens-pass-reopen-daytime-pilot-car-operations-starting-dec-29), [FOX 13 2025-12-29](https://www.fox13seattle.com/news/highway-2-reopens-stevens-pass) |
| 2026-01-04 to 2026-01-09 | East partly: MP 64-71 pilot car daytime only; Tumwater Canyon MP 85-99 closed. Road at the resort closed nightly at 6 p.m. | West: MP 50-64 both directions, 24 h | 6 days (canyon until 2026-02-10) | [KIRO 7 via Yahoo 2025-12-30](https://www.yahoo.com/news/articles/u-2-reopen-near-skykomish-194303015.html); Stevens section normal from 2026-01-10 and Tumwater Canyon two-way from 2026-02-10 *(search result)*: [WSDOT 2026](https://wsdot.wa.gov/about/news/2026/us-2-tumwater-canyon-reopened-two-way-traffic) |
| 2020-01-06 | US 2 both directions, summit MP 66 to Coles Corner MP 84 (snow, trees) | West side: not stated | Not stated, no ETA | [HeraldNet 2020-01-06](https://www.heraldnet.com/news/u-s-2-closed-in-both-directions-east-of-stevens-pass) |
| 2024-01-09 | US 2 MP 59 (Scenic) to MP 80, blizzard. This spans the resort, so both approaches were blocked | None | Not stated, no ETA | [HeraldNet 2024-01-09](https://www.heraldnet.com/2024/01/09/u-s-2-closes-near-stevens-pass-as-blizzard-hits-cascades/) |

## Summit at Snoqualmie

| Approach | Origins | Feed + direction | Seasonal | Notes |
|---|---|---|---|---|
| **I-90 from the west (North Bend)**, primary | Issaquah (commute origin), Seattle, Bellevue, North Bend | WSDOT pass 11 "Snoqualmie Pass I-90", `eastbound`. Alerts: I-90 MP 47-62 | Year round | Eastbound closures usually at North Bend (MP 34) or MP 47; resort exits 52-54 |
| I-90 from the east (Cle Elum) | Ellensburg, Cle Elum, Easton | WSDOT pass 11, `westbound`. Covered for the pass; the Easton closure point (MP 70) is outside the alert range | Year round | A westbound closure *at* the summit may still let these riders arrive |

Real cases:

| Date | Closed | Open | Duration | Source |
|---|---|---|---|---|
| 2026-03-11 | Eastbound at North Bend (MP 34) and westbound at Easton (MP 70), spinouts | None | Afternoon, reopened by 17:20 | [KIRO 7 2026-03-11](https://www.kiro7.com/news/local/eastbound-i-90-closed-near-snoqualmie-pass-spinouts/CSLECXKA7NHINCAM5UAXXGPWY4/), [FOX 13 2026-03-11](https://www.fox13seattle.com/news/i-90-snoqualmie-pass-snow-crashes) |
| 2026-10-21 (pre-season) | Westbound, all lanes near MP 52 plus the westbound on-ramp there (maintenance) | Eastbound | Open-ended, weather-dependent | [MyNorthwest 2026-10-20](https://mynorthwest.com/chokepoints/temporary-closure-i-90/4288483). Whether east-side riders could still reach the summit exits: not stated. This is the location ambiguity from finding 2 |
| 2017-12-19 | Eastbound near MP 47 (Tinkham Rd), jackknifed semi, twice | Westbound: not stated | About 1.5 h, then a short second closure | [FOX 13 2017-12-19](https://www.fox13seattle.com/news/eastbound-i-90-closed-twice-over-snoqualmie-pass-after-spinouts) |

## Crystal Mountain

| Approach | Origins | Feed + direction | Seasonal | Notes |
|---|---|---|---|---|
| **SR 410 from Enumclaw (Greenwater)**, primary | Enumclaw (commute origin), Seattle, Tacoma, Greenwater | WSDOT pass 5 "Crystal to Greenwater SR 410", `eastbound`. Covered: Greenwater end only (exact limits unknown). Enumclaw to Greenwater (MP 25-43) is not in that report. Alerts: SR 410 MP 30-60 | Year round | Only winter approach. Crystal Mountain Blvd (the last miles to the base) is not a state route, and no feed covers it |
| SR 410 over Chinook Pass (Naches) | Yakima, Naches | Separate WSDOT pass, not in this feed. To-resort trip would be `westbound` | Winter closed | Closed from Crystal Mountain Blvd to Morse Creek each winter; 2025 closure from Oct 24 |
| SR 123 over Cayuse Pass (Packwood) | Packwood, Randle | Separate WSDOT pass, not in this feed. `westbound` on SR 410 | Winter closed | Closed from SR 410 south to Stevens Canyon Road each winter |

Seasonal source: [WSDOT 2025: Chinook and Cayuse close Oct 24](https://wsdot.wa.gov/about/news/2025/sr-410-chinook-pass-and-sr-123-cayuse-pass-close-season-friday-oct-24) *(search result)*.

Real cases (single approach in winter, so every case is "the only way in closed"):

| Date | Closed | Open | Duration | Source |
|---|---|---|---|---|
| 2025-12-10 to 2025-12-23 | SR 410 east of Enumclaw, eastbound lanes washed out at MP 26.6 (Boise Creek). News Tribune: closed MP 25-43 from 12-11, local and emergency convoys only | From 12-16: one alternating lane (signal); 12-23 two-way | 6 days closed, 13 days to full | [WSDOT project page](https://wsdot.wa.gov/construction-planning/search-projects/sr-410-east-enumclaw-emergency-road-repair-complete-december-2025), [News Tribune via Yahoo 2025-12-16](https://www.yahoo.com/news/articles/pierce-county-highway-crumbles-flooding-232039369.html). The sources differ: closure date 12-10 vs 12-11 |
| 2020-02-07 to at least 2020-02-09 | SR 410 Mud Mountain Rd to east of Greenwater, slides. The resort closed for the weekend | None | At least 3 days | [Patch 2020-02-07/08](https://patch.com/washington/enumclaw/crystal-mountain-closed-saturday-after-slides-sr-410) |
| 2026-03-12 | SR 410 MP 30-40, fallen trees, full closure | None | Morning, same day | [MyNorthwest 2026-03-12](https://mynorthwest.com/chokepoints/fallen-trees-sr-410/4215972) |

## White Pass

| Approach | Origins | Feed + direction | Seasonal | Notes |
|---|---|---|---|---|
| **US 12 from the west (Packwood)**, primary | Packwood (commute origin), Randle, Morton, Chehalis | WSDOT pass 12 "White Pass US 12", `eastbound`. Alerts: US 12 MP 125-165 | Year round | Ski area at the summit, about MP 151 |
| US 12 from the east (Naches) | Yakima, Naches, Rimrock | WSDOT pass 12, `westbound`. Covered: summit zone only; Naches and Yakima are outside the alert range and, as far as known, the pass report | Year round | Rider share unknown. White Pass draws heavily from Yakima, so the east side may matter more than the commute origin suggests |

Real cases:

| Date | Closed | Open | Duration | Source |
|---|---|---|---|---|
| 2025-12-10 to about mid-Feb 2026 | US 12 at the east entrance of Naches, washout of about 300 ft | Detour via local roads; west side: not stated | Over 2 months; reopened by 2026-02-17 | [WSDOT 2025-12-11](https://wsdot.wa.gov/about/news/2025/us-12-closed-naches-due-washout-repair-plan-underway), [KPQ 2026-02-17](https://kpq.com/us12-highway-reopens-naches/). Neither feed saw this |
| 2015-12-10 | US 12 both east and west of the pass (MP 138-183 per search result), washouts; resort stranded | None | Not stated | [NWPB 2015-12-10](https://www.nwnewsnetwork.org/transportation/2015-12-10/white-pass-closed-cutting-off-residents-ski-resort) |
| 2022-09-09 (off-season) | US 12 Packwood to White Pass, Goat Rocks Fire | East side: not stated | Reopened 9-11/12 *(search result)* | [InciWeb 2022-09-09](https://inciweb.wildfire.gov/incident-publication/wagpf-goat-rocks-fire/us-hwy12-closed-992022-200pm) |

## Mt. Baker

| Approach | Origins | Feed + direction | Seasonal | Notes |
|---|---|---|---|---|
| **SR 542 from Bellingham (Glacier)**, primary | Deming (commute origin), Bellingham, Glacier | WSDOT pass report matched by name ("baker", "542"); it reports per direction (the history DB shows eastbound and westbound restrictions). `eastbound`. Alerts: SR 542 MP 33-54 and I-5 MP 230-260 | Year round | Only approach. SR 542 dead-ends past the ski area; Artist Point (MP 54.7-57.3) closes for winter and is not a way in |

Real cases (single approach):

| Date | Closed | Open | Duration | Source |
|---|---|---|---|---|
| Early Dec 2025 to 2025-12-21 | SR 542 east of Glacier (MP 35), flood damage; start date not stated | From 12-21: 6 a.m. to 6 p.m. daily, one lane MP 41-44 | About 10+ days, then daytime-only | [WSDOT bulletin 2025-12-20](https://content.govdelivery.com/accounts/WADOT/bulletins/400dea9) |
| 2026-02-02 to 2026-02-06 (planned) | SR 542 at O'Keefe Creek MP 43, full closure for repairs | None | 5 days planned | [WSDOT 2026](https://wsdot.wa.gov/about/news/2026/repairs-sr-542-sections-damaged-floods-expected-begin-monday-jan-19-east-glacier) and Bellingham Herald via Yahoo *(search result)* |

## Whistler Blackcomb

| Approach | Origins | Feed + direction | Seasonal | Notes |
|---|---|---|---|---|
| **Highway 99 from the south (Squamish)**, primary | North Vancouver (commute origin), Vancouver, Squamish | DriveBC Open511 corridor Highway 1 (North Vancouver) plus Highway 99 to just north of the village. `eastbound` = `toResort` (Hwy 99 N, Hwy 1 W) | Year round | Labels "To Whistler" / "To North Vancouver" |
| Highway 99 from the north (Pemberton) | Pemberton, Mount Currie, Lillooet | **Not covered.** The corridor stops at lat 50.16 (`northCutLat`), south of Pemberton (about 50.32). The config sets `westbound` because the to-resort trip is southbound, but that field only reports southbound events between Whistler and North Vancouver | Year round (Duffey Lake Road closes often) | Not a practical detour for Vancouver riders (hours via the Fraser Canyon) |

Real cases:

| Date | Closed | Open | Duration | Source |
|---|---|---|---|---|
| 2025-02-09 | Highway 99 north of Britannia Beach (south approach), 3-vehicle crash | North approach: not stated | About 6 h per CBC *(search result; page returned 403)*. RCMP gave about 1 h more at release | [RCMP 2025-02-10](https://rcmp.ca/en/bc/squamish/news/2025/02/sea-sky-rcmp-squamish-investigate-three-vehicle-serious-collision-shut-down-highway) |
| 2025-03-26 | Highway 99 at Duffey Lake Road north of Pemberton, avalanche (blocks Lillooet riders, not Pemberton riders) | South approach: not stated | Overnight, reassessed at first light | [BC gov 2025-03-26](https://news.gov.bc.ca/releases/2025TT0025-000259) |
| 2021-12-01 to 2021-12-04 | Highway 99 Pemberton to Lillooet, slide near Duffey Lake (after the fatal slide of 2021-11-15) | Reopened 12-04 for essential travel only | 3 days | [Global News 2021-12-04](https://globalnews.ca/news/8425973/highway-99-pemberton-lillooet-reopens/) |

## Cross-resort: origins the site serves

The commute tile has one fixed origin per resort (`commuteOriginLabel` and `runtime-config.ts` `commute.origin`). That origin always uses the primary approach, so "main approach" can follow the commute origin with no new input. No resort lets the rider choose an origin.

| Resort | Commute origin | Primary approach | Second way in (winter) | Feed covers the second way in |
|---|---|---|---|---|
| Stevens Pass | Monroe | US 2 west | US 2 east (Leavenworth) | Partly; unknown east of the summit, no alerts for Tumwater Canyon |
| Summit | Issaquah | I-90 west | I-90 east (Ellensburg) | Yes for the pass; direction may not match location |
| Crystal | Enumclaw | SR 410 from Enumclaw | None | n/a |
| White Pass | Packwood | US 12 west | US 12 east (Yakima) | Summit zone only |
| Mt Baker | Deming, WA | SR 542 | None | n/a |
| Whistler | North Vancouver | Hwy 99 south | Hwy 99 north (Pemberton) | No |

What this means for DS2:

- "Inbound closed = road closed" is right for the site's stated audience (the commute origin) at every resort.
- A "but open from the other side" note is only trustworthy for Stevens, Summit and White Pass, and only near the summit. Whistler's other side is unknown to the feed. Crystal and Mt Baker have no other side.
- The owner's example (Stevens, Dec 2025) closed a stretch west of the resort in both directions. Direction fields cannot show "open from the east"; only closure location can (alert mileposts against the resort's milepost, about MP 64 for Stevens).
- Daytime-only reopenings (pilot car, 6 a.m. to 6 p.m.) look "open" at noon and "closed" at 19:00. Night skiing should not assume an open approach stays open.

Open unknowns:

- What the WSDOT Stevens pass report showed from 2025-12-29 to 2026-01-03. No snapshot exists. The history DB started 2026-12-11.
- The exact segment limits of each WSDOT pass report: the API has no milepost range.
- Whether Crystal's pass 5 report covers anything west of Greenwater.
- The share of White Pass riders from Yakima vs Packwood.

## DS2b option drafts

Situation: the primary approach's to-resort direction is closed, and another approach is or may be open.

| Option | What the page says | Trade-off |
|---|---|---|
| **(a) CLOSED + note** | R1 `CLOSED`; the road line adds "Open from <origin>" only when the feed fully covers that approach (`feedCovers: "full"`) and it reads open | Safe for commute-origin riders and simple. It needs a coverage flag, so Whistler never claims the north is open. It rarely fires, because real one-side closures (Dec 2025) close both directions |
| (b) `OPEN_OTHER_APPROACH` (yellow) | New R1 value shown in yellow; advisor "Probably not" | Honest for both audiences. But it is yellow on evidence that is often missing or ambiguous (location, coverage). Another enum value runs through headline, advisor and history |
| (c) Follow the rider's origin | Rider picks a side; R1 is computed for that approach | Most accurate. Needs new UI and storage for something that matters a few days a season, and it does nothing for Crystal or Mt Baker |
| (d) CLOSED + location-aware note (later) | Like (a), but the note comes from highway-alert mileposts compared with the resort's milepost (Stevens MP 64, White Pass about 151, Summit 52-54) | The only option that catches the owner's real case. It needs a resort milepost per approach and alert-location parsing, which is more work and more test surface |

Recommendation: **(a) now, (d) as a follow-up.** Keep `CLOSED` for the primary approach, as DS2 (a) decided. Add the "Open from <origin>" note only for approaches the feed covers. Plan (d) after the history DB has captured a real one-side closure. Option (a) needs to know which approaches the feed covers. The config now has `feedCovers: "full" | "partial" | "none"` on every `RoadApproach` (controller ruling 2026-12-14, data only, no behavior until Task 2):

| Approach | `feedCovers` | Basis |
|---|---|---|
| Stevens US 2 west | `partial` | Alerts cover MP 50-70 only; Monroe to Skykomish (below MP 50) is outside them |
| Stevens US 2 east | `partial` | Tumwater Canyon and Coles Corner are outside the alert range; pass report coverage east of the summit unknown |
| Summit I-90 west, I-90 east | `full`, `full` | Pass report covers North Bend to Easton, the usual closure gates |
| Crystal SR 410 Enumclaw | `partial` | Pass 5 covers the Greenwater end only; alerts start at MP 30 |
| Crystal Chinook, Cayuse | `none`, `none` | Separate WSDOT reports, closed all winter |
| White Pass US 12 west | `full` | Alerts MP 125-165 span Packwood (about MP 135) to the resort (about MP 151) |
| White Pass US 12 east | `partial` | Naches and Yakima are outside the alert range |
| Mt Baker SR 542 | `partial` | Pass report matched by name; its segment limits are unknown |
| Whistler Hwy 99 south | `full` | DriveBC corridor runs from North Vancouver to just north of the village |
| Whistler Hwy 99 north | `none` | The corridor stops at lat 50.16, south of Pemberton |

Which side the note is about: the main approach is always the primary one, the one the commute tile's origin drives. No rider picks a side. So the "other side" is always a non-primary approach, and the primary approach's `feedCovers` never decides the note. Under (a), the note fires only when the primary approach's direction is closed and a non-primary approach is `full` and reads open. Today that is Summit only (I-90 from Ellensburg).

**Owner decision DS2b, 2026-12-14: (a).** R1 stays `CLOSED` (red; headline and advisor unchanged). The road line adds "Open from <origin>" under the rule above. The milepost-aware note (d) is a follow-up once the history DB has recorded a real one-side closure.
