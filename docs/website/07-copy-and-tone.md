# 07 - Copy and tone

Purpose: catalog every user-visible string on resortstatus.com (the `is-stevens-open` repo), describe the voice it speaks in today, and set the voice and copy rules for the Expo app that replaces it.
All citations are `path:line` relative to the `is-stevens-open` root. Strings are quoted exactly; `{x}` marks an interpolated value.
Related: [05-ui-inventory.md](05-ui-inventory.md) (components and layout), [06-snow-forecast-spec.md](06-snow-forecast-spec.md) (forecast and snow modal behaviour), [08-ux-debt-dont-carry.md](08-ux-debt-dont-carry.md) (defects not to port).

---

## 1. Voice

### 1.1 Current voice: five registers that do not agree

| Register | Where | Examples (exact) |
|---|---|---|
| Terse utility labels, Title Case | Tile labels and CTAs | "Weather Now", "Snow Accumulation", "Trails & Grooming", "Road Conditions" |
| Playful or cheeky | Advisor modal title, empty and error states, footer | "[multiple musical notes emoji] Should I Stay Or Should I Go?" (`public/app.js:733`), "No fresh Reddit ride reports yet, the locals are still typing." (`src/core/resorts/ui/resort-ui-config.ts:139`), "Can't tell. Data's unclear." (`public/app.js:1332`), "Made with [heart emoji] for the {Resort} community" (`src/helpers/ui-helper.ts:332`) |
| Hedged or legal | Advisor top note and footer | "Suggestion only, not advice." (`src/helpers/ui-advisor/advisor-tile-renderer.ts:289`), "Verify conditions before traveling." (`:335-336`) |
| Rider-to-friend verdicts (AI) | Advisor narrative and AI support text | Prompt target: "Skip it. The mountain is above freezing, it is raining at the pass, and you will be riding wet slush. Not worth the drive." (`src/services/ai-summary/ai-summary-prompt.ts:39`) |
| Telegraphic deterministic phrases | Deterministic support text and reasons | "Cold and firm, groomer day" (`src/advisor/AdvisorSupportText.ts:107`), "Resort: out of working hours" (`src/advisor/AdvisorText.ts:8`) |
| Engineering leakage | Pills, sources, freshness | Raw "UNKNOWN" pill fallback (`src/helpers/ui-advisor/advisor-message-helpers.ts:272`), "Station Forecast" + "{n} periods" (`src/helpers/ui-tiles/elevation-forecast.ts:654,661`), "NOHRSC 72h analysis" (`src/helpers/ui-tiles/recent-snow-modal.ts:150`), "Limited Data" (`src/helpers/ui-summaries/summary-helpers.ts:237`), "Pending" for unknown grooming (`src/helpers/ui-tiles/operations.ts:112`) |

Casing and naming are inconsistent: the same decision renders as "Probably Yes" (tile, `src/helpers/ui-tiles/at-glance-sisosig.ts:64`) and "PROBABLY YES" (modal pill, `advisor-message-helpers.ts:264`); sort options mix "Most comments" and "Most Helpful" (`src/helpers/ui-tiles/reddit.ts:55-56`); the advisor is called "Should I go today?", "Should I Stay or Should I Go", "Advisor" (skeleton) and "SISOSIG" (code) in different places. Missing values show as "—", "Unknown", "Unavailable", "Limited Data", "Pending" or "Unrated" depending on the component.

### 1.2 Target voice for the app

A knowledgeable local friend at 6 a.m.: answers "where do I go today?" first, then shows the evidence.

| Rule | Do | Do not |
|---|---|---|
| Verdict first, evidence second | "Go to Baker. Most snow overnight, road open." | "Baker: 8 in / 24h, WSDOT: open, lifts 8/10." as the lead |
| Plain, calm, second person, present tense | "Chains required on US 2." | "Traction devices are mandated per WSDOT." |
| Honest about uncertainty, never cute about it | "We could not reach the road report. Last update 6:10 a.m." | "Can't tell. Data's unclear." / "We do not know yet." |
| Numbers live in data UI, not in AI prose | Tiles show "12 cm"; AI says "a good refresh overnight" | AI: "about 5 inches of fresh snow" |
| Sentence case for all UI text | "Trails and grooming", "Probably yes" | "Trails & Grooming", "PROBABLY YES" |
| One name per concept | "Today's call" everywhere (or whatever is chosen) | Four names for the advisor |
| No emoji in product copy | Icons carry meaning, text stays plain | "[multiple musical notes emoji]", "[heart emoji]", "[video camera emoji]" |
| Warmth only where nothing is at stake | Off-season card, donation line | Errors, closures, alerts, safety copy |
| Attribute sources plainly | "Source: WSDOT" | Provider acronyms as headings ("NOHRSC analysis") |

---

## 2. Microcopy catalog (current site)

### 2.1 Page title and meta

| Element | String | Source |
|---|---|---|
| Static `<title>` | "Is Stevens Pass Open?" | `public/index.html:20` |
| Server-rewritten `<title>`, `og:title`, `twitter:title` | "Resort Status" (appName) | `src/core/server.ts:496,518,530`; value `src/core/domains/main/config.ts:5` |
| Runtime `document.title` (final) | "{Resort Name} Info" | `src/helpers/ui-helper.ts:284-288,301`, called at `public/app.js:1923-1924` |
| Static meta description / og / twitter | "Current road and resort status." | `public/index.html:37,40,46` |
| Server-rewritten description | "Live ski resort conditions! Road status, lifts, weather, and snow reports for the best resorts near you." | `src/core/domains/main/config.ts:8`, applied `src/core/server.ts:513-534` |
| Static og/twitter title | "Is Your Resort Open?" | `public/index.html:39,43` |
| PWA short name | "ResortStatus" | `src/core/domains/main/config.ts:6` |
| Terms page title | "Terms of Use - ResortStatus" | `public/terms.html:6` |

The tab title passes through three names ("Is Stevens Pass Open?" -> "Resort Status" -> "Stevens Pass Info"). The "Is ... open?" question is never answered in text anywhere: resort status only changes the body background class (`src/helpers/ui-status/status-helpers.ts:82-115`).

### 2.2 Header, resort switcher, settings, bell

| Element | String | Source |
|---|---|---|
| Brand bar wordmark | "RESORT" (bold) + "STATUS" | `src/helpers/ui-page/page-section-builders.ts:92` |
| Resort name (h1) | "{resortName}" | `page-section-builders.ts:72` |
| Logo alt | "{resortName} mark" | `page-section-builders.ts:69` |
| Subtitle per resort | "Cascade Mountains of Washington" (Stevens), "Cascade Range of Washington" (White Pass), "Snoqualmie Pass, Washington" (Summit), "Mount Rainier National Park" (Crystal), "North Cascades of Washington" (Baker) | `src/resorts/stevens/assets/config.ts:32`, `white-pass/assets/config.ts:33`, `summit-snoqualmie/assets/config.ts:34`, `crystal/assets/config.ts:31`, `mt-baker/assets/config.ts:33` |
| Switcher button | "More resorts" | `public/header-actions.js:301` |
| Switcher sheet title / list aria / cancel | "Choose resort" / "Select a resort" / "Cancel" | `header-actions.js:234,235,238` |
| Switcher row | "{name}" + "{region}" | `header-actions.js:220-225` |
| Gear button aria | "Settings" | `header-actions.js:311` |
| Settings sheet | "Settings", row label "Units", group aria "Temperature unit", buttons "°F" / "°C" | `header-actions.js:127,129,130,135,141` |
| Bell aria | "View resort notices" / "View resort notices ({n} new)" | `src/helpers/ui-notices/notice-renderer.ts:38-40` |
| Notices modal title / empty | "Resort Notices" / "No current notices." | `notice-renderer.ts:68,77` |
| Notice source line | "Source: {sourceLabel}" | `notice-renderer.ts:131,147` |
| Notice titles + source labels | "Resort Notice" + "Site Operator"; "Travel Advisory" + "Resort Advisory"; "Resort Announcement" + "Resort Homepage"; "Resort Update" + "Snow Report"; "Road Closure" or "Road Alert" + "WSDOT" | `src/helpers/ui-notices/notice-builder.ts:33-36,46-49,60-63,75-78,92-94` |
| Generic modal close aria | "Close" | `src/helpers/ui-helper.ts:513` |

Note: the units control changes temperature, distance, elevation and snow, but its aria label says "Temperature unit". Dead code still in `public/app.js`: a second unit toggle ("Use Fahrenheit and feet" / "Use Celsius and meters", `:1531-1547`) and a header camera icon ("View live {resortName} cameras (online)", `:1503-1505`); neither mount point exists in `public/index.html`.

### 2.3 At-a-Glance tiles

Render order: Weather, Forecast, Recent Snow, Lifts, Travel, Advisor, utility row (`src/helpers/ui-helper.ts:765`). Behaviour per tile is in [05-ui-inventory.md](05-ui-inventory.md).

| Tile | Label | Body strings | CTA (aria) | Source |
|---|---|---|---|---|
| Weather | "Weather" | upstream condition text; temperature or "—" | "Weather Now" ("View elevation weather") | `src/helpers/ui-tiles/at-glance-weather.ts:56,71,77,81-82` |
| Forecast (7-day available) | "Today's Forecast" | "↑{high}" "↓{low}", snowflake + snow amount, rain icon + liquid amount | "7-Day Forecast" ("View NOAA forecast") | `src/helpers/ui-weather/index.ts:190-229`; strings `src/resorts/stevens/forecast/forecast-ui.ts:8-10` (identical for all five resorts) |
| Forecast (station fallback) | NOAA period name or "Upcoming" | condition text, temp or "—" | "Forecast" | `ui-weather/index.ts:241,247,253,264` |
| Forecast (no data) | "Forecast" | "Unavailable" | "Forecast" | `ui-weather/index.ts:273-278` |
| Recent Snow | "Recent Snow" | "24h:" "6h:" "3h:" + amount or "—"; empty: sad-face icon + "No new snow" | "Snow Accumulation" ("View recent snow accumulation details") | `src/helpers/ui-tiles/at-glance-recent-snow.ts:39,43-44,47,51,55,60-61`; "—" from `src/helpers/ui-weather/recent-snow-formatter.ts:15` |
| Lifts | "Lifts" | "Open" / "Scheduled" / "On-Hold" / "Closed" + count each; tile hidden when total is 0 | "Trails & Grooming" ("View lift and trail details") | `src/helpers/ui-tiles/at-glance-lifts.ts:53,73,82,91,100,108,114` |
| Travel (traffic) | "Travel" | "{Light/Normal/Heavy/Severe} Traffic" or "Traffic unavailable"; rows "{city} → {resort}" / "{resort} → {city}" with duration or "Unavailable" | "Road Conditions" (aria "View road details", "... (road closed)", "... (restrictions in effect)") | `src/helpers/ui-tiles/commute.ts:50-53,100,148,260-261,298,309,317`; aria `src/helpers/ui-road/road-action-helpers.ts:48-52` |
| Travel (road fallback) | "Travel" | road headline (truncated 40 chars), "Eastbound" / "Westbound" + status; or "Traffic unavailable" | "Road Conditions" | `commute.ts:198-203,210,214,221,228,237` |
| Advisor | "Should I go today?" / "Should I go tomorrow?" (after close) | decision word (see 2.6), support text, three signal rows "Snow" / "Weather" / "Road" + one-word descriptor; tile hidden when decision is UNKNOWN | "Details" ("View the 'Should I Stay or Should I Go' details") | `src/helpers/ui-tiles/at-glance-sisosig.ts:51-53,59-77,117,122,130`; title `src/helpers/ui-advisor/advisor-phase-helpers.ts:89-93`; rows `src/helpers/ui-advisor/advisor-ui-helpers.ts:474-478,487-489` |
| Utility row | none | buttons "Road", "Mountain", "Reddit", "Parking" | arias "View road cameras", "View {short} cameras", "Open {redditModalTitle}", "Reserve parking" | `src/helpers/ui-tiles/cameras.ts:156,163-172,183,190,194`; `src/core/resorts/ui/resort-ui-config.ts:97` |
| Weather alerts banner (below grid) | first NWS event name or "Weather Alert", plus "{n} alerts" if more than one | per card: event title, severity badge (raw NWS: Extreme/Severe/Moderate/Minor/Unknown), "Effective: / Onset: / Expires: / Ends:" joined by " • ", area, instruction | "View official alert details" | `src/helpers/ui-tiles/alerts.ts:170,219,245,265,292`; validity `src/helpers/ui-summaries/summary-helpers.ts:350-364` |

Signal descriptors (one word, shown next to each bar): Snow, Weather and Road rows draw from "Advisory, Blizzard, Building, Caution, Chains, Clear, Closed, Cloudy, Damp, Decent, Dense, Extreme, Fresh, Groomed, Hot, Low vis, Mild, Open, Overcast, Packed, Rainy, Severe, Shifting, Snowing, Soft, Stormy, Traction, Unclear, Ungroomed, Variable, Wet, Windy" (`advisor-ui-helpers.ts:233-419`).

Traffic impact semantics: "Light" means within 10 minutes of usual and "Normal" means 10-30 minutes over usual (`commute.ts:50-53`), so "Normal Traffic" actually signals a slowdown.

### 2.4 Modals

Titles are set in `public/app.js:563-800` unless noted.

**Road Conditions** (`app.js:580`)
- Empty: "Road data unavailable." (`app.js:582`, `src/helpers/ui-tiles/road-details.ts:49`); "No active road restrictions reported." (`road-details.ts:66`).
- Link: "View on WSDOT.com" (`road-details.ts:72`); direction cards "Eastbound" / "Westbound" (`:115-117`), labels "ETA" (aria), "Distance", "Source", value "Google" (`:170-216`); link arias "Open route in Google Maps", "Open WSDOT travel time report" (`:147,157,198`).
- Road status values: "Chains required", "AWD/Chains", "Restrictions" (`src/helpers/ui-road/road-helpers.ts:25-27`), "Unknown" (`:46`), "Closed" (`:59,73`), "{dir} Closed" (`:83`), "Open" (`:96,119`), "{dir} Restrictions" (`:111`); "Limited Data" (`summary-helpers.ts:237,272`).
- Alerts: group headers "1 alert" / "{n} alerts", "1 recent alert" / "{n} recent alerts" (`src/helpers/ui-road/road-alert-helpers.ts:140,156`); badges "Closed", "Restriction", "Advisory", "Weather", "Incident", "Construction" (`:88-93`); fallbacks "Road closure reported", "Road disruption reported", "Recent: {headline}", "Recent road closure" (`:17,27,45`); ages "just now", "{n}m ago", "{n}h ago", "{n}d ago" (`:62-69`); disclaimer "Alerts may be delayed. Check the road conditions page for the latest information." (`:173`).
- Commute detail card (shared renderer): "Commute ETA", "{commuteSummaryLabel}" e.g. "Traffic-aware estimates for Monroe ⇄ Stevens Pass", "ETA", "Distance", "Source: {Google/WSDOT/Unknown}", "Updated {x}", "stale" badge, "Road closed, ETA shown is informational only." (`src/helpers/ui-tiles/commute.ts:356-406`; label `src/resorts/stevens/config/resort-config.ts:59-60`).

**Forecast** - "7-Day Elevation Forecast" or "Elevation Forecast" (`app.js:597-599`). Full structure in [06-snow-forecast-spec.md](06-snow-forecast-spec.md). Key strings: elevation tabs "Base" / "Mid" / "Peak" (`src/helpers/ui-tiles/elevation-forecast.ts:444-446`); time columns "7 AM" ... "10 PM", "AM" / "PM" / "Night" (`:223-234`); metric rows "Snow ({unit})", "Rain ({unit})", "Max ({unit})", "Min ({unit})", "Chill ({unit})" (`:263,270,277,285,293`); condition rewrites to "Wintry Mix", "Wet Snow", "Freezing Rain" (`:56-65`); toggles "Expand {day}" / "Collapse {day}" (`:491`); stale "Using cached data from {ts}" (`:574`); empty "NOAA elevation forecast data unavailable." (`:554`), "Forecast data unavailable." (`app.js:616`, `elevation-forecast.ts:622`), "Elevation data unavailable." (`app.js:911`); station fallback "Station Forecast", "{station}, {n} periods", "Full NOAA Forecast" (`elevation-forecast.ts:654,661-662,671`).

**Elevation Weather** (opened by "Weather Now", `app.js:660`): inner title "Elevation Weather Snapshot" (`src/helpers/ui-tiles/forecast-detail.ts:259`); "High:" / "Low:" (`:46,58`); "Unavailable" per elevation (`:153`); "Depth: {x}" (`:193`); "Using cached data from {ts}" (`:229`); freezing level context "Below base", "Below mid mountain", "Below peak", "Peak Level", "Above peak", "Limited Data" (`src/resorts/stevens/weather/weather-context.ts:13-18`); link "{Resort} Weather Forecast" (`src/core/resorts/ui/resort-ui-config.ts:93`, rendered `forecast-detail.ts:249-251`).

**Recent Snow Accumulation** (`app.js:684`): cards "72 Hour" + "NOHRSC analysis ending {asOf}" or "NOHRSC 72h analysis"; "24 Hour" + "Overnight / day total" or "No new snow"; "6 Hour" + "Recent" or "No new snow"; "3 Hour" + "Latest reading" or "No new snow"; "Current Depth" + "Base total"; per-elevation "Snow base"; "Elevation {x}"; empty "Recent snow data unavailable."; stale "Data may be delayed, showing last known update."; note "Values are estimated from precipitation gauge readings and temperature. Actual snow-to-liquid ratios vary by storm." (SNOTEL) or "Values may be derived from snow depth measurements. Wind, melting, and compression can affect accuracy."; "Source: {label}" (`src/helpers/ui-tiles/recent-snow-modal.ts:55,112,114,148-150,159,215,228,238-259,269-276`).

**Weather Alerts** (`app.js:718`): empty "No active weather alerts." (`app.js:719`); body = alerts banner above.

**Advisor** - title "[multiple musical notes emoji] Should I Stay Or Should I Go?" (`app.js:733`, emoji flagged); empty "Advisor data unavailable." (`app.js:735`).
- Top note "Suggestion only, not advice." (`advisor-tile-renderer.ts:289`); day tabs "Today" / "Tomorrow", aria "Select day" (`:293,301,310`); day heading "Today" / "Tomorrow" (`:146,156`).
- Decision pill (see 2.6) + "Data checked {h:mm AM} PT" (`advisor-message-helpers.ts:293-302`, timezone hardcoded to America/Los_Angeles at `:298`).
- AI narrative: pending "Analyzing conditions..." (`advisor-tile-renderer.ts:90`); missing renders an empty div (`:96-98`); present renders the AI `summary` with bolded keywords from `ADVISOR_NARRATIVE_KEYWORDS` (`src/helpers/ui-formatting/formatting-helpers.ts:852-889`).
- "Reasons" heading (`:168`); groups "Risk" / "Caution" / "Info" (`:59,69`); empty "No additional reasons were provided." (`:40`); max 10 rows (`:144`). Reason prefixes are rewritten to bold labels by 42 patterns, e.g. "Road closed", "Snow forecast", "Recent snow", "Lift status", "Night skiing", "Weather alert", "Warm temps" (`src/helpers/ui-advisor/advisor-reason-formatter.ts:34-91`); synthetic row "New snow: {x} expected" (`advisor-message-helpers.ts:183-191`).
- Footer: "AI assisted analysis. Verify conditions before traveling." when AI content exists, else "Suggestion only, not advice. Verify conditions before traveling." (`advisor-tile-renderer.ts:334-336`).

**Lifts** (`app.js:759`): filter pills "All" (`src/helpers/ui-tiles/lifts.ts:75`), "Open", "Scheduled", "On-Hold", "Closed" (`:98-101`) with counts; "{n} of {m} lifts shown" (`:645,707`); "Last updated {x}" (`:637`); search placeholder "Search lifts...", sr label "Search lift or area name" (`:550-551`); sort aria "Sort lifts", options "Name (A to Z)", "Name (Z to A)", "Area (A to Z)", "Area (Z to A)" (`:83-86,560`); "Group by Area" (`:576`); headers "Lift", "Area", "Type", "Status" (`:370-373`); default area "All Terrain" (`:90`); empty "No lifts match the selected filter." (`:492,499`), "Lift details are unavailable right now." (`:627`).

**Trails & Grooming** (`app.js:769`): filter groups "Status", "Grooming", "Difficulty" (`src/helpers/ui-tiles/operations.ts:827,833,839`); values "Easy", "Intermediate", "Difficult", "Very Difficult", "Terrain Park", "Unrated"; "Open", "Closed", "Unknown"; "Groomed", "Ungroomed", "Pending" (`:94-113`); "Reset All" (`:692`); placeholders "Search trail or area name" / "Search trails" (mobile) (`:65-66`); sort "Name (A to Z)", "Name (Z to A)", "Easy to Hard", "Hard to Easy", "Area (A to Z)", "Area (Z to A)" (`:69-74`); "Group by Area" (`:883`); headers "Difficulty", "Trail", "Area", "Status", "Grooming" (`:559-563`); "{n} of {m} trails shown" (`:1053`); "Last updated {x}" (`:894`); "Unnamed Trail" (`:120`); empty "No trails match selected filters." (`:621,632`), "Lift and trail details are unavailable right now." (`:1025`). Resort notice (Baker only, contains HTML): "Mt. Baker does not publish individual trail or grooming status online. When the resort is open, terrain accessible from open lifts is generally available. Check the Snow Report for current conditions." (`src/resorts/mt-baker/config/resort-config.ts:74-75`). A second difficulty vocabulary ("Double Black", "Black", "Intermediate", "Beginner", "Terrain Park") exists in `src/helpers/ui-operations/ui-operations-helper.ts:92-96`.

**Reddit** - title "r/{subreddit}" or "{short} Reddit Updates" (`src/helpers/ui-tiles/reddit.ts:937-947`, `resort-ui-config.ts:99`), fallback "Reddit Updates" (`app.js:782`). Disclaimer "Recent Reddit posts. Not an official report."; unavailable "Reddit posts unavailable right now."; empty "No fresh Reddit ride reports for {short} yet." (`resort-ui-config.ts:100,137-138`; the "locals are still typing" default at `:139` is overridden for every configured resort). "{n} posts shown" (`reddit.ts:884`); "Search posts" (`:898`); sort "New", "Top score", "Most comments", "Most Helpful" (`:53-56`); signal chips "Ice", "Rocks", "Slush", "Powder", "Fresh", "Coverage", "Groomers", "Visibility", "Wind", "Closed", "Parking" (`:66-80`); "No posts match your filters." + "Clear filters" (`:558-559`); "No text preview available." (`:477`); "{age} ago" (`:514`); "▲ {score}" / "▼ {n}" (`:502,509`); aria "Open Reddit post" (`:529`).

**Cameras** - "Road Cameras" (`app.js:1003`), "{camerasLabel} Cameras" e.g. "Stevens Pass Cameras" (`app.js:1043`); empty "Camera data unavailable." (`app.js:1007`), "No road cameras available for this area." (`:1012`), "Mountain camera data unavailable." (`:1045`, `src/helpers/ui-tiles/cameras.ts:60`), "Camera data unavailable right now." (`src/helpers/ui-cameras/ui-camera-helper.ts:84`), "Cameras unavailable" (`:179`); arias "Watch {title} live", "Open {title} on YouTube" (`cameras.ts:77,116`).

### 2.5 States

| State | String | Source |
|---|---|---|
| Before JS runs | "Loading resort data..." + "If this message persists, please refresh the page." | `public/index.html:62-63` |
| Skeleton | slot labels "Conditions" and "Advisor" | `public/app.js:1142`; `src/helpers/ui-loading/skeleton-helpers.ts:42` |
| Static fallback (exported, never called) | "Unable to load resort data" + "Please refresh the page. If the problem persists, try clearing your browser cache." | `skeleton-helpers.ts:53-56` |
| Helper bundle missing | "Error: UI Helper not loaded. Please refresh the page." (inline red) | `public/app.js:294` |
| Fetch failed, no cache (UNKNOWN) | one at random: "Can't tell. Data's unclear." / "Unknown status." / "Unclear." / "Sources disagree." / "Nothing reliable right now." / "We do not know yet." / "Check back later." | `public/app.js:1331-1340`; default `src/helpers/ui-helper.ts:376` |
| Fetch failed, cache present | no copy at all, stale data shown silently | `public/app.js:1324-1326` |
| Cached or stale (component level) | "Using cached data from {ts}"; "Data may be delayed, showing last known update."; "stale" badge | `forecast-detail.ts:229`; `elevation-forecast.ts:574`; `recent-snow-modal.ts:228`; `commute.ts:356` |
| Freshness | "Data checked {t} PT"; "Last updated {x}"; "Updated {x}"; "{n}m ago" | see 2.4 |
| Missing value | "—", "Unknown", "Unavailable", "Limited Data", "Pending", "Unrated" | `recent-snow-formatter.ts:15`; `src/helpers/unit-converter.ts:406-511`; `ui-weather/index.ts:275`; `summary-helpers.ts:237`; `operations.ts:100,112` |
| AI pending | "Analyzing conditions..." | `advisor-tile-renderer.ts:90` |
| AI retry | no copy; one silent refetch after 4000 ms; if still pending the text stays | `src/helpers/ui-advisor/advisor-ai-retry.ts:8,53,59` |
| AI failed or disabled | empty narrative block; deterministic decision and support text remain | `advisor-tile-renderer.ts:96-98`; `at-glance-sisosig.ts:80` |
| Override warning (removed) | "Not operating right now" (constant kept, render disabled) | `src/helpers/ui-status/status-helpers.ts:15`; `public/app.js:298-299` |
| Dev only (never ship) | "Dev Scenario: ", "Resort: ", "Dev Time: ", "Now (real time)", scenario labels incl. "[video camera emoji] Webcams: All Offline (Power Outage)" | `public/app.js:1622,1646,1733-1768,1737,1837,1853` |

### 2.6 Decision and status labels

| Domain | Internal values | Displayed as | Source |
|---|---|---|---|
| Advisor decision (engine and AI) | GO, PROBABLY_YES, YOUR_CALL, PROBABLY_NOT, STAY, UNKNOWN | Tile: "Go", "Probably Yes", "Your Call", "Probably Not", "Stay" (UNKNOWN hides tile). Modal pill: "GO", "PROBABLY YES", "YOUR CALL", "PROBABLY NOT", "STAY", else raw value or "UNKNOWN" | `src/advisor/AdvisorTypes.ts:20`; `at-glance-sisosig.ts:59-77`; `advisor-message-helpers.ts:259-273` |
| Decision meaning (AI scale) | "STAY: dangerous, inaccessible, closed, not worth attempting." / "PROBABLY_NOT: mostly negative, technically possible but weak." / "YOUR_CALL: mixed signals, rider preference matters." / "PROBABLY_YES: mostly positive with manageable caveats." / "GO: strong evidence across all signals. Should be rare." / "UNKNOWN: insufficient or stale data." | not shown to users | `src/services/ai-summary/ai-summary-prompt.ts:58-64` |
| Decision colour bucket | go / maybe / stay | CSS only; CTA turns danger on Stay, warning on Probably Not | `at-glance-sisosig.ts:104-109,130` |
| Advisor confidence | HIGH, MEDIUM, LOW | not displayed | `src/services/ai-summary/ai-summary-validator.ts:39` |
| Resort status | OPEN, CLOSED, SEASON_OVER, ROAD_PARTIAL_RESORT_OPEN, UNKNOWN | background colour only, no text | `status-helpers.ts:82-115` |
| Lift status | open, scheduled, on-hold, closed | "Open", "Scheduled", "On-Hold", "Closed" | `lifts.ts:98-101` |
| Trail status / grooming | open, closed, unknown / groomed, not-groomed, unknown | "Open", "Closed", "Unknown" / "Groomed", "Ungroomed", "Pending" | `operations.ts:103-113` |
| Road | derived from WSDOT text | "Open", "Closed", "{dir} Closed", "Restrictions", "Chains required", "AWD/Chains", "Limited Data", "Unknown" | `road-helpers.ts:25-119` |
| Traffic | Light, Normal, Heavy, Severe | "{x} Traffic" | `commute.ts:23,50-53,298` |
| Reason severity | Risk, Caution, Info | same | `advisor-tile-renderer.ts:59` |
| Notice severity | critical, warning, info | bell colour only | `notice-renderer.ts:31-34` |

Deterministic support text (shown on the tile when AI text is absent): hard stops "Not enough data to evaluate", "Extreme weather alert active", "Road closure may persist overnight", "Road is closed to travel", "Resort is closed", "Outside operating hours", "Resort is not operating", "Power outage near resort" / "Power outage restoration uncertain", "Rain and poor conditions" (`src/advisor/AdvisorHardStops.ts:96,161,224,243,275,358,372,428-431,458`); ops "Limited operations", "Partial operations", "Operations unconfirmed" (`src/advisor/AdvisorSupportText.ts:34-36`); day types such as "Deep snow, cold and dry", "Cold and firm, groomer day", "Sunny spring day, soft snow", "Steady rain on the mountain", "Low visibility, stick to familiar runs" (`:77-133`); tier fallbacks "{surface}, road open", "Good conditions, a few caveats", "Mixed conditions", "Conditions may not be worth the trip", "Conditions not favorable", "Conditions unclear" (`:147-175`). Reason strings come from `src/advisor/AdvisorText.ts:3-58` (e.g. "Chains required on the pass", "Night skiing may be active. Check resort for current hours").

### 2.7 Disclaimers and attributions

| Context | String | Source |
|---|---|---|
| Advisor | "Suggestion only, not advice." / "AI assisted analysis. Verify conditions before traveling." | `advisor-tile-renderer.ts:289,335-336` |
| Forecast | "Note: Before traveling, check the full official NOAA forecast and current conditions for the {short} area." | `elevation-forecast.ts:605`; area label `resort-ui-config.ts:96` |
| Snow data | SNOTEL / depth-derived notes (see 2.4) and "Source: {label}" | `recent-snow-modal.ts:269-276` |
| Road | "Alerts may be delayed. Check the road conditions page for the latest information." | `road-alert-helpers.ts:173` |
| Reddit | "Recent Reddit posts. Not an official report." | `resort-ui-config.ts:137` |
| Notices | "Source: {Site Operator / Resort Advisory / Resort Homepage / Snow Report / WSDOT}" | `notice-builder.ts`, `notice-renderer.ts:131,147` |
| Affiliation | "Not affiliated with {Resort}" | `src/helpers/ui-helper.ts:326` |

### 2.8 Off-season page

Shipped (`src/helpers/ui-tiles/seasonal-closure-tile.ts:32-36`): "The snow season is over." / "See you next winter." / "Meanwhile..." / "Hike, bike, swim, explore the great outdoors."
Design spec (`design/season/end/end-of-season-ui-changes.md:112-116`) wrote "Hike, bike, swim on the lakes, explore the great outdoors."; shipped copy dropped "on the lakes". Tone brief: "uplifting, calm, and slightly warm", and must not feel "Gimmicky", "Sad", "Overly playful", "Generic corporate", "AI generated" (`:169-179`). Header and footer still render; tiles, advisor and AI are hidden.

### 2.9 Footer and donation

| Element | String | Source |
|---|---|---|
| Static (pre-JS) | "matheus.dev - Not affiliated with this resort" / "Made with [heart emoji] for the local community" | `public/index.html:70-74` |
| Runtime | "matheus.dev - Not affiliated with {Resort}" / "Made with [heart emoji] for the {Resort} community" / "Terms of Use" | `src/helpers/ui-helper.ts:313-342` |
| Donation | coffee icon + "Buy me a coffee"; buttons "PayPal" (aria "Donate via PayPal"), "Venmo" (aria "Donate via Venmo"); microcopy "This site never sees your payment info." Hidden when donation config is absent. | `src/helpers/ui-page/page-section-builders.ts:22,109-135` |
| Terms page | "Back to site"; h1 "Terms of Use"; "Last updated: March 2026" | `public/terms.html:50,55,56` |

Emoji in shipped copy: "[heart emoji]" (footer), "[multiple musical notes emoji]" (advisor modal title), "[video camera emoji]" (dev scenario labels). Non-emoji symbols: "→" "⇄" (commute labels), "↑" "↓" (forecast), "▲" "▼" (Reddit), "▾" (sort caret), "•" "·" (separators).

---

## 3. AI output style limits

Pipeline: prompt (`src/services/ai-summary/ai-summary-prompt.ts`) -> tool schema (`ai-summary-types.ts:193-259`) -> structural validator (`ai-summary-validator.ts`) -> sanitizer (`sanitizer/sanitizer.ts` + `sanitizer/rules/*`). Only three AI outputs reach the UI: `aiDecision` (tile and pill), `supportText` (tile, `at-glance-sisosig.ts:80`) and `summary` as `aiNarrativeSummary` (modal, `advisor-tile-renderer.ts:101`; assembled at `ai-summary-types.ts:265-267`). `primaryReasons`, `cautions` and the four notes are generated but never rendered; the Reasons list is deterministic.

### 3.1 Exact rules

| Rule | Exact text | Source |
|---|---|---|
| Persona | "You are a veteran mountain conditions analyst. Write like a rider talking to a friend, not a weather report." | prompt `:22` |
| Brevity | "CRITICAL: be extremely brief. Every field has a hard character limit." | prompt `:24` |
| Summary role | "The summary field is the ONLY text the rider sees as a narrative. It must be a complete, human, useful verdict in 1-2 sentences. Do not list conditions. Tell the rider what the day will feel like, whether it is worth the drive, and what the main risk is." | prompt `:26` |
| supportText | "supportText: 5-8 words. Bumper sticker. \"Save the gas money\" or \"Cold smoke, worth the chains.\"" | prompt `:31` |
| summary | "summary: 1-2 sentences. This is your main narrative. Make it count. Max 200 chars." | prompt `:32` |
| primaryReasons | "primaryReasons: 1-2 items (not 3). Each under 50 chars. Plain language." | prompt `:33` |
| cautions | "cautions: 0-1 item (not 2). Under 50 chars. Only if genuinely important." | prompt `:34` |
| No fact lists | "DO NOT list facts. \"Road wet. Above freezing. Lifts delayed. Flood watch.\" is useless." | prompt `:37` |
| Examples | DO / DO NOT pairs | prompt `:39-42` |
| Voice and no numbers | "Voice: second person, present tense, short sentences, plain language, conversational. No numbers, percentages, counts, units, measurements, temperatures, or elevations. Use qualitative language only (a few, some, most)." | prompt `:44` |
| Framing | "Answer two questions: will I have fun? What could ruin my day?" | prompt `:46` |
| Night skiing | "NEVER state that night skiing is open, running, live, or available as fact. ... Always frame as tentative using \"may\", \"might\", or \"could\" ..." | prompt `:66` |
| Cameras | "only suggest \"check cameras\" when flags.hasMountainCameras or flags.hasRoadCameras is true. If neither is available, suggest \"check the resort's website\" instead." | prompt `:70` |
| No phone calls | "Never suggest calling, phoning, or contacting anyone by phone." | prompt `:82` |
| Tool schema supportText | "HARD LIMIT 40 chars. Bumper sticker, 5-8 words. Example: 'save the gas money'" | `ai-summary-types.ts:220` |
| Tool schema summary | "Your main narrative. 1-2 sentences, max 200 chars. This is the ONLY prose the rider sees. ..." | `ai-summary-types.ts:224` |
| Tool schema reasons / cautions / notes | "1-2 items, HARD LIMIT 50 chars each." / "0-1 items, HARD LIMIT 50 chars each." / "Max 60 chars. Almost always null." | `ai-summary-types.ts:229,234,238-250` |
| Domain skills | trace snow: "Never say \"fresh snow\", \"new snow\", or \"powder\" for trace amounts."; road: "Never predict reopening. Never downplay chain requirements."; ops: "Never predict when delayed lifts will open." | `src/services/ai-summary/skills/snow-conditions.ts:9`, `road-travel.ts:11`, `resort-operations.ts:17` |

### 3.2 Verification of the limits (they differ)

| Field | Prompt | Tool schema | `FIELD_LIMITS` (`sanitizer/rules/length-rules.ts:5-14`) | Interface comment (`ai-summary-types.ts`) | Enforced? |
|---|---|---|---|---|---|
| supportText | 5-8 words | 40 chars, 5-8 words | 40 | "Max 50 chars" (`:167`) | No. Validator only checks non-empty (`ai-summary-validator.ts:46-48`); word count is never checked anywhere |
| summary | 1-2 sentences, 200 chars | 200 chars | 200 | "Max 140 chars" (`:171`) | No. Over-limit is logged, not truncated (`sanitizer.ts:56-60`) |
| primaryReasons | 1-2 items, <50 chars | 1-2, 50 | 50 per item | "Max 3 items, max 60 chars each" (`:174`) | No count or length enforcement; not rendered |
| cautions | 0-1 item, <50 chars | 0-1, 50 | 50 per item | "Max 2 items, max 60 chars each" (`:177`) | No; not rendered |
| notes (x4) | "Almost always null" | 60 chars | 60 | none | No; not rendered |

`truncateField` and `truncateArrayField` (`length-rules.ts:18-58`) exist but have no callers. The UI does not clamp either (`advisor-tile-renderer.ts:101`, `at-glance-sisosig.ts:117`).

### 3.3 Sanitizer rewrites (what actually reaches users)

| Rule | Behaviour | Source |
|---|---|---|
| Forbidden phrases | removes ops-unknown phrasing ("resort operations status is unknown" and 6 variants), night-skiing confirmations ("night skiing is open/underway/available/active/running"), reopening predictions ("expected to reopen" etc.), "{n}% of lifts/terrain", "{n} of {m} lifts"; rewrites "call the resort" / "call the mountain" / "phone the resort" to "check the resort's website", "call ahead" to "check online before" | `sanitizer/rules/forbidden-phrases.ts:8-35` |
| Boundary forbidden conclusions | per-resort literals removed, case-insensitive | `forbidden-phrases.ts:59-71` |
| Numeric scrub | strips temperatures, elevations, clock times, counts, "X of Y"; fractions become "a small portion / some / much / most of the mountain"; measured amounts become qualitative phrases | `sanitizer/rules/numeric-scrub.ts:8-60` |
| Provider names | removes noaa, nws, wsdot, opensnow, nwac, snotel, nohrsc, wrh, synoptic | `sanitizer/rules/provider-scrub.ts:6` |
| AI provenance | removes "ai", "generated", "language model", "llm", "chatgpt", "claude" | `provider-scrub.ts:9` |
| Temporal (policy-driven) | removes time-remaining and daylight language when the boundary policy forbids it | `sanitizer/rules/temporal-rules.ts:8-45` |
| Formatting | strips HTML; em dash, en dash, spaced hyphen and "--" become ", "; forces a terminal period on every field | `sanitizer/rules/whitespace-rules.ts:9-49` |
| Semantic checks | flags active-ops claims, fresh-snow claims and open/closed declarations against data | `semantic-validator/semantic-validator.ts:74-185` |

Consequences for copy: every AI support text ends with a period (so "Save the gas money" ships as "Save the gas money."); removals can leave fragments because deletion is plain regex replace; the summary is bolded by a fixed keyword list (`formatting-helpers.ts:852-889`) that the model does not know about.

---

## 4. Keep vs rewrite

| String or pattern | Keep / rewrite | Why | Suggested direction |
|---|---|---|---|
| Decision scale GO .. STAY + UNKNOWN | Keep the six values | Graded, well defined (`ai-summary-prompt.ts:58-64`), already the core of the advisor | One display map, sentence case: "Go", "Probably yes", "Your call", "Probably not", "Stay", "Not sure yet". Same words on tile, detail, push and home ranking |
| "Should I go today?" / "Should I go tomorrow?" | Keep the question form | Matches the home intent | On a cross-resort home, lead with "Today's best bet" and keep the per-resort question in detail |
| "[multiple musical notes emoji] Should I Stay Or Should I Go?" | Rewrite | Emoji, song pun, fourth name for the advisor | Use the same name as the tile question |
| Modal pill in ALL CAPS | Rewrite | Shouting, mismatches tile casing | Sentence case; colour and icon carry severity |
| Raw "UNKNOWN" pill fallback | Rewrite | Engineering value leaks | "Not sure yet" + reason ("Road report missing") |
| AI persona "rider talking to a friend" | Keep | Best-performing voice on the site | Make it the house voice for all generated and hand-written verdicts |
| AI no-numbers rule | Keep for prose | Avoids contradicting the tiles | Tiles and cards carry the numbers, unit-aware |
| supportText 5-8 words / summary 200 chars | Keep, but enforce | Today they are advisory only (3.2) | Enforce server-side and clamp in UI; drop forced terminal period on supportText |
| Unused AI fields (primaryReasons, cautions, notes) | Decide | Generated, paid for, never shown | Either render (detail view) or stop requesting |
| "Suggestion only, not advice." + "Verify conditions before traveling." | Keep meaning, shorten | Needed hedge, currently shown twice in one modal | One line in detail footer: "A suggestion, not a guarantee. Check conditions before you drive." |
| "AI assisted analysis." | Keep the disclosure | Honest provenance | "Written with AI from live data" near the narrative, not only in the footer |
| Random UNKNOWN messages ("Can't tell. Data's unclear." etc.) | Rewrite | Random, flippant, gives no next step | Fixed copy per cause: "Can't reach conditions right now. Showing your last update from {time}." + retry |
| Silent stale fallback | Rewrite (add copy) | User cannot tell data is old | Persistent stale banner with age |
| "Using cached data from {ts}", "Data may be delayed, showing last known update.", "stale" badge | Rewrite to one pattern | Three phrasings for one state | "Updated {relative time}" everywhere; amber when older than threshold |
| "Data checked {t} PT" | Rewrite | Hardcoded Pacific time (`advisor-message-helpers.ts:298`) | Resort-local time from config, relative where possible |
| Missing values "—", "Unknown", "Unavailable", "Limited Data", "Pending", "Unrated" | Rewrite | Six tokens for "no data" | "—" in numeric cells, "No data" in text cells, "Not reported" where the source does not publish |
| "No new snow" + sad face | Keep text, drop the face | Clear; the face is editorial | "No new snow" |
| "3h:" / "3 Hour" label | Rewrite | Shows the 1-hour interval (`at-glance-recent-snow.ts:19`, `recent-snow-modal.ts:186`) | Label what the data is ("1h") or change the data |
| "Light / Normal / Heavy / Severe Traffic" | Rewrite | "Normal" means 10-30 min slower than usual | "On time", "+{n} min", "Slow", "Very slow" relative to usual |
| "Weather Now", "Snow Accumulation", "Trails & Grooming" CTAs | Rewrite | CTA names differ from modal titles | CTA = destination title ("Weather", "Snow history", "Trails") |
| Lift labels "Open / Scheduled / On-Hold / Closed" | Keep, fix "On-Hold" | Industry terms, clear | "On hold" |
| Trail grooming "Pending" | Rewrite | Means unknown, reads as "about to happen" | "Not reported" |
| Two difficulty vocabularies | Rewrite | `operations.ts:94-100` vs `ui-operations-helper.ts:92-96` | One set: "Easy", "Intermediate", "Advanced", "Expert", "Terrain park" plus symbol |
| "View on WSDOT.com", "Source: WSDOT", hardcoded Skykomish fallback (`road-details.ts:226`) | Rewrite | Washington-only assumptions | Source label from resort config ("WSDOT", "DriveBC", "ODOT") |
| Road alert disclaimer | Keep | Honest, actionable | Shorten: "Alerts can lag. Check {source} before you go." |
| Reddit disclaimer "Not an official report." | Keep | Correct framing for UGC | Keep verbatim |
| "the locals are still typing" | Drop | Overridden already; joke in an empty state | "No recent posts." |
| Sort labels "Most comments" / "Most Helpful" | Rewrite | Casing mismatch | Sentence case throughout |
| Notice titles ("Resort Notice", "Resort Update", "Resort Announcement") | Rewrite | Near-synonyms, unclear difference | Title from content; source label carries origin |
| Weather alert severity badges (raw NWS) | Keep values | Official vocabulary | Map colour, keep words |
| Off-season copy | Keep | Matches its tone brief | Restore "on the lakes" only if owner wants spec parity; no emoji |
| "Buy me a coffee" + "This site never sees your payment info." | Keep | Warm, honest, low pressure | Check store rules for in-app donation links before shipping |
| "Made with [heart emoji] for the {Resort} community" | Rewrite | Emoji; per-resort wording on a multi-resort app | "Made for Pacific Northwest skiers and riders" (or regionless) |
| "Not affiliated with {Resort}" | Keep | Legal clarity | "Not affiliated with any resort" on multi-resort screens |
| Page title chain ("Is Stevens Pass Open?" -> "Resort Status" -> "{Resort} Info") | Rewrite | Three names; question never answered | App name "ResortStatus"; screen titles "Today", "{Resort}" |
| Description "Live ski resort conditions! ... best resorts near you." | Rewrite | Exclamation, vague claim | "Road, lift, snow and weather conditions for Washington ski areas, in one place." |
| Deterministic support text phrases | Keep most | Short, concrete, already 2-6 words | Audit for jargon ("Ops unconfirmed" -> "Lift status not confirmed") |
| Reason prefixes "Resort:", "Lifts:", "Terrain:" | Keep structure | Formatter relies on "Label: remainder" | Move label into a field; do not parse prose |

---

## 5. Carry into the app

1. **Copy keys catalog.** Every string in section 2 becomes a key in one catalog (for example `advisor.decision.probablyYes`, `tile.recentSnow.empty`, `state.stale.banner`). No literals in components. Keep resort-specific strings (subtitles, commute labels, notices) in resort config, not in the catalog.
2. **i18n-ready from day one.** Use ICU messages: plurals ("{count, plural, one {# alert} other {# alerts}}" replaces `road-alert-helpers.ts:140,156` and `alerts.ts:245`), interpolation instead of concatenation ("{shown} of {total} lifts shown"), no HTML inside strings (the Baker `operationsNotice` must become text + link fields).
3. **Unit-aware formatting in one place.** A single formatter module for temperature, snow amount, snow depth, liquid, distance, elevation, speed, duration. Today snow depth renders as `41"` while snow amount renders as "4 in" (`unit-converter.ts:408,450`) and speed uses "kph" (`:519`); pick one symbol set (`in`, `cm`, `mm`, `ft`, `m`, `mph`, `km/h`, `°F`, `°C`) and use `Intl.NumberFormat`. The units setting label must say what it changes ("Units: imperial / metric"), not "Temperature unit".
4. **Time and freshness.** Format times in the resort's time zone from config (never hardcode PT); use `Intl.RelativeTimeFormat` for "Updated 12 min ago"; one stale threshold and one stale pattern across all data.
5. **Single decision vocabulary.** One map from the six decision values to label, short label (push, widgets), colour token and icon. Use it on the cross-resort home ranking, resort detail, favorites and push alerts.
6. **AI copy contract.** Port the prompt rules in section 3.1, then actually enforce them: word count 5-8 and 40 chars for supportText, 200 chars for summary, at most two sentences; truncate at sentence boundary or reject and fall back to deterministic text. Do not append a period to supportText. Decide whether to render or stop requesting `primaryReasons`, `cautions` and notes. Label AI text visibly.
7. **No emoji in product copy.** Icons are components with accessible labels; strings stay plain text. This covers "[multiple musical notes emoji]", "[heart emoji]", "[video camera emoji]" and any future AI output (add an emoji strip to the sanitizer).
8. **Every state has copy and a next step.** Loading, empty, stale, offline, partial data, AI pending, AI failed, source down. No random message pools. Pending AI needs a timeout state ("Summary unavailable right now.") instead of indefinite "Analyzing conditions...".
9. **New copy the current site never needed.** Cross-resort home ("Today's best bet", ranking reasons), favorites (empty favorites, add/remove confirmations), push alerts (title under about 40 characters, body one sentence, verdict first, always resort name and time; for example "Baker: Go today. Road open, new snow overnight."), permission prompts, offline banner. Write these in the target voice in 1.2 and add them to the catalog before building screens.
10. **Region-neutral sources.** Source names, road-report links, and commute origin labels come from resort config; nothing in the catalog may name WSDOT, Washington or a specific town.
11. **Accessibility strings are copy.** Aria labels and screen-reader text (section 2 lists the current ones) belong in the catalog and get the same review as visible text.
12. **Do not port** the dead strings (legacy unit toggle, header camera icon, override warning, unused static fallback) or dev-scenario labels; see [08-ux-debt-dont-carry.md](08-ux-debt-dont-carry.md).
