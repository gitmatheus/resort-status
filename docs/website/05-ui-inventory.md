# 05 - UI inventory of resortstatus.com (legacy website)

Purpose: a source-verified inventory of every screen, tile, modal, state, token, asset and accessibility fact in the current website, so the new Expo app (iOS, Android, web, one UI codebase) can reach v1 parity and then do better on purpose.
Everything below was checked against the `is-stevens-open` repo. Citations are `path:line` relative to that repo root. `public/ui-helper.js` is a build of `src/helpers/**`, so the TypeScript sources are cited instead.
Related docs: forecast grid in [06-snow-forecast-spec.md](06-snow-forecast-spec.md), wording rules in [07-copy-and-tone.md](07-copy-and-tone.md), patterns not to copy in [08-ux-debt-dont-carry.md](08-ux-debt-dont-carry.md).

---

## 1. Views, routes and resort selection

The site is a single HTML page. JavaScript fills `#content` (`public/index.html:59-66`). No client-side router exists. Every "screen" is a body class plus a full re-render of `#content`, or a modal on top of it.

| Surface | How it is reached | What renders | Source |
|---|---|---|---|
| Main resort page | `GET /` | Header group, At-a-Glance panel, weather-alerts accordion, footer | `src/core/server.ts:458`, `public/app.js:201` |
| Skeleton shell | First load with no cached data | Header plus two skeleton slots | `public/app.js:1134-1147` |
| Seasonal closure page | `data.isSeasonalClosure === true` | Header plus one closure card, nothing else | `src/helpers/ui-helper.ts:356-371`, `public/app.js:257-271` |
| Error / UNKNOWN page | Status fetch throws and nothing is cached | Header is removed. One random sentence on a lavender body | `public/app.js:1323-1360` |
| Terms of Use | `/terms.html`, linked from the footer | Static page: brand header, "Back to site", 9 sections | `public/terms.html:1-173`, `src/helpers/ui-helper.ts:338-343` |
| Offline page | The service worker cannot fetch HTML | "Offline" / "Unable to load page. Please check your connection." | `public/sw.js:105-121` |
| Dev tools (non-prod only) | Test mode meta tag | Resort, scenario and dev-time dropdowns at the bottom of the page | `public/app.js:1588-1943` |

APIs used by the page: `/api/v2/status`, `/api/v2/advice?day=today|tomorrow`, `/api/v2/commute`, and `/api/v2/road-cameras` (lazy). The v1 endpoints are used only when no resort key exists (`public/app.js:1171-1178`, `public/app.js:1226-1227`).

### Resort selection

- **Server precedence** (`src/core/resorts/context/resort-context-resolver.ts:190-262`): `?resortKey=` query, then the `x-resort-key` header (`:120-126`), then the domain map, then the `resortKey` cookie, then the default active resort. The server writes the result into `window.RESORT_UI_CONFIG`, `RESORT_STYLE_CONFIG`, `HOST_POLICY`, `RESORT_CAMERAS` and `<body data-resort-key>` (`src/core/server.ts:484-488`, `:529-538`).
- **Client precedence** (`public/app.js:45-54`): URL `resortKey`, then `localStorage.devResortKey`, then the cookie, then `RESORT_UI_CONFIG.resortKey`.
- **Clean URLs:** outside dev mode, `?resortKey` is removed with `history.replaceState` before the first fetch (`public/app.js:1941-1951`). URLs never contain the resort, so a resort page cannot be deep-linked or bookmarked.
- **Switching** (`public/header-actions.js:255-273`): picking a resort sets the cookie `resortKey=<key>; max-age=1 year`, writes `localStorage.devResortKey`, and does a **full page reload**. Everything changes: theme (through `data-resort-key`), header photo, copy from config, cameras, data, notices read-state scope and cache keys.
- **Risk (plausible, not reproduced):** opening a shared `?resortKey=X` link after picking Y earlier makes the server render X's branding. The client, however, reads the stale `localStorage.devResortKey` (Y) once the URL is cleaned, so it can fetch Y's data under X's header (`public/app.js:45-54` vs `:1941-1951`; the server never sets the cookie).
- Resort keys: `stevens-pass`, `crystal-mountain`, `summit-snoqualmie`, `white-pass`, `mt-baker`.

---

## 2. Page structure (top to bottom)

1. `.container`: a white card at 95% opacity with a 10px backdrop blur, radius 20px, max width 900px, padding 20px/35px, or 4px/20px at 600px and below (`src/styles/layout/_container.scss`). It floats on the status-colored body gradient.
2. Header group (`src/helpers/ui-page/page-section-builders.ts:37-103`): brand bar with RESORTSTATUS logo and wordmark plus header actions, then the resort header with name, bell and subtitle. A grayscale photo and a dark scrim sit behind both.
3. At-a-Glance panel `[data-at-glance]` (`src/helpers/ui-helper.ts:700-787`): content grid, then full-width tiles, then the weather-alerts accordion.
4. Footer (`src/helpers/ui-helper.ts:304-344`): "matheus.dev - Not affiliated with {Resort}", "Made with [heart emoji] for the {Resort} community", "Terms of Use", and an optional donation block with the title "Buy me a coffee", PayPal and Venmo buttons, and the microcopy "This site never sees your payment info." (`src/helpers/ui-page/page-section-builders.ts:22`, `:107-137`).
5. Weather overlays (`.snow-overlay` and `.rain-overlay`): fixed, full viewport, behind content (section 7).

The site has no auto-refresh, pull-to-refresh or "updated at" line at page level. The only interval is a 20-minute camera-cache clear (`public/app.js:1406-1426`). `DESIGN.md:128-131` claims auto-refresh, which is out of date.

---

## 3. Header

| Element | Structure and behavior | Source |
|---|---|---|
| Brand bar | `logo-icon.png` (58x36; 54px tall, 40px at 600px and below) plus the wordmark "**RESORT**STATUS": weight 300 with a 900 `<strong>`, 0.88rem (0.72rem on mobile), tracking 0.08em | `page-section-builders.ts:88-93`, `src/styles/components/_site-header.scss:66-120` |
| Resort name | `<h1 class="resort-header__name">` holding `resortName`. Weight 800, size `--font-size-3xl-mid` (1.75rem), 1.4rem on mobile, white. The bell slot is **inside** the h1 | `page-section-builders.ts:72`, `src/styles/components/_header.scss:97-145` |
| Subtitle | Region line from config, e.g. "Cascade Mountains of Washington". 0.65rem at 0.7 white alpha | `page-section-builders.ts:73`, `src/resorts/*/assets/config.ts` |
| Per-resort mark | Rendered as an `<img>` but hidden with `display:none` inside the group | `_site-header.scss:46-49` |
| Header actions | A pill group (`rgba(255,255,255,.1)`) containing "More resorts" plus a chevron, a 1px divider, and a gear icon button (`aria-label="Settings"`, 36px, or 32px at 640px and below). Below 360px the "More resorts" label is hidden, which leaves a chevron-only button with no name | `public/header-actions.js:291-336`, `_site-header.scss:129-210` |
| Resort picker | Desktop: a popover card under the trigger (160-260px wide, 0.12s fade). At 640px and below: a bottom sheet at 70vh max with a handle, title "Choose resort", alphabetical list (name + region), a "Cancel" button and a 0.4 black backdrop. Each item is `<li role="option">`, click only | `header-actions.js:75-110`, `:202-285`, `_site-header.scss:215-300` |
| Settings | Same popover/sheet with title "Settings" and one row: "Units" `°F` \| `°C`. Choosing a unit saves it, closes the popover and re-renders the page in place, keeping expanded state | `header-actions.js:116-196` |
| Unit persistence | `localStorage.unitPreference` = `imperial` \| `metric`. The URL `?units=` overrides it. The default is imperial and is not inferred from locale. The setting switches every unit at once: °F/°C, ft/m, in/cm, mph/km/h | `public/app.js:10-11`, `:66-92` |
| Notices bell | Appears only when notices exist (otherwise it is absent, not greyed). An 18px bell with a badge counting unread notices. Badge color follows the highest severity: info = accent, warning `#e67e22`, critical `#e74c3c`. Read state lives in `sessionStorage` under `resort-notices-read-<key>` and is keyed by a hash of notice IDs, so any change resets it. Clicking marks the set as read and opens the "Resort Notices" modal | `src/helpers/ui-notices/notice-renderer.ts:21-70`, `notice-read-cache.ts:11-26`, `src/styles/components/_resort-notices.scss:31-63`, `public/app.js:362-381` |
| Notice sources, in order | 1. Manual operator alert: "Resort Notice", warning, "Site Operator". 2. "Travel Advisory": warning, "Resort Advisory". 3. "Resort Announcement": info, "Resort Homepage". 4. "Resort Update": info, "Snow Report". 5. WSDOT alerts: "Road Closure" (critical) or "Road Alert" (warning) | `src/helpers/ui-notices/notice-builder.ts:12-101` |

Popovers close on an outside click or on Escape (`header-actions.js:343-363`).

---

## 4. At-a-Glance tiles, in render order

Order is fixed at `src/helpers/ui-helper.ts:765`: `weather, forecast, recentSnow, lifts, commute, sisosig, cameras`. A tile that returns `null` is skipped. Tiles whose markup contains `at-glance-cell-full` move below the grid (`:760-773`). The only such tile in practice is the utility row.

Grid (`src/styles/components/_at-glance.scss:40-83`): 6 columns with each tile spanning 2, so 3 per row. At 700px and below it switches to 2 columns. Rows are filled automatically: on desktop, 1 leftover tile spans the full width and 2 leftovers span half each; on mobile, an odd last tile spans the full width. Cells use `--color-bg-secondary` (#f7fafc), 8px radius, min height 170px (156px at 480px and below). Every cell has the same anatomy: small uppercase-style label, content, then one outlined text button at the bottom (`.at-glance-action`, 0.7rem, accent-dark outline; danger or warning variants at `_at-glance.scss:1014-1065`).

| # | Label | What it shows | Data source | Tap / CTA | Hidden when |
|---|---|---|---|---|---|
| 1 | "Weather" | Condition icon (32px), condition text, mid-mountain temperature, or "—" | `resortForecast.locations[key=mid].currentTempF` / `weatherShortDescription`, then `weatherStation.current`, then `weatherStation.forecast.periods[0]` (`src/helpers/ui-tiles/at-glance-weather.ts:20-59`) | "Weather Now" opens the "Elevation Weather" modal. If `resortForecast` is missing it opens the resort's forecast URL in a new tab instead (`public/app.js:654-680`) | Never |
| 2 | "Today's Forecast" (from resort forecast-UI config) | Up arrow + high, down arrow + low, snowflake + snow, raindrop + liquid, all for mid elevation today | `elevationForecast7Day.days[0].mid.{tempMaxF,tempMinF,snowIn,liquidPrecipIn}` (`src/helpers/ui-weather/index.ts:166-233`) | "7-Day Forecast" opens the "7-Day Elevation Forecast" modal | Never. Fallback 1: label = NOAA period name (else "Upcoming"), icon + text + temp, CTA "Forecast" (`:236-267`). Fallback 2: label "Forecast", value "Unavailable" (`:270-281`) |
| 3 | "Recent Snow" | Three rows, largest first: "24h:", "6h:", "3h:" | `recentSnowIntervals.last24h/last6h/last1h.inches`. **The "3h" row actually reads `last1h`** (`src/helpers/ui-tiles/at-glance-recent-snow.ts:17-19`) | "Snow Accumulation" opens "Recent Snow Accumulation" | Never. Shows a sad-face icon and "No new snow" when every interval is 0, today's forecast has no meaningful snow, and the 72h analysis is 0 (`:27-44`) |
| 4 | "Lifts" | Status pills, each with icon, label and count: Open / Scheduled / On-Hold / Closed. Pills with count 0 are omitted | Resort `sourceCheck.liftsOpen/liftsScheduled/liftsOnHold/liftsClosed/liftsTotal` (`src/helpers/ui-tiles/at-glance-lifts.ts:29-45`) | Each pill opens the "Lifts" modal pre-filtered to that status (`data-lifts-entry-status`). The "Trails & Grooming" button appears only when an operations view model exists | `liftsTotal <= 0` (`:53`) |
| 5 | "Travel" | Traffic headline "{Light\|Normal\|Heavy\|Severe} Traffic", then a single direction row: "{Origin} → {Resort}" with duration. The direction shown is whichever was fetched most recently | `commute.eastbound/westbound` compared with `usualTravelMinutes`. Light < 10 min over usual, Normal < 30, Heavy < 60, Severe 60 or more (`src/helpers/ui-tiles/commute.ts:29-54`, `:250-325`) | "Road Conditions" opens the "Road Conditions" modal. The button turns danger when the road is closed and warning when restrictions apply, with matching aria-label "View road details (road closed)" / "(restrictions in effect)" (`src/helpers/ui-road/road-action-helpers.ts:43-52`) | Never. Falls back to road-status text (headline cut to 40 chars, "Eastbound"/"Westbound" rows cut to 30) when commute data is missing, unavailable or **older than 1h** (`commute.ts:186-243`, `:292-296`). Otherwise shows "Traffic unavailable" |
| 6 | "Should I go today?" (after closing time: "Should I go tomorrow?") | Decision word ("Go", "Probably Yes", "Your Call", "Probably Not", "Stay"), one-line support text, and 3 signal bars (Snow / Weather / Road, 4 segments each, plus a descriptor such as "Fresh" or "Chains") | `/api/v2/advice` today and tomorrow. `aiDecision ?? decision`, `aiSupportText ?? supportText`, `signalSummary` (`src/helpers/ui-tiles/at-glance-sisosig.ts:30-91`, `src/helpers/ui-advisor/advisor-ui-helpers.ts:442-483`). Before 06:00 PT it reuses tomorrow's result; after closing it shows tomorrow (`src/helpers/ui-advisor/advisor-phase-helpers.ts:74-93`) | "Details" opens the advisor modal. The button is danger for Stay and warning for Probably Not (`at-glance-sisosig.ts:130`) | No known decision, or decision `UNKNOWN` |
| 7 | Utility row (full width, no label) | Small buttons: "Road" (camera icon), "Mountain" (camera icon), "Parking" (P icon), "Reddit" (Reddit icon) | Resort UI config: `hasRoadCameras`, `camerasUrl`, `cameraPresentationMode`, `parkingUrl`. Reddit appears when `communityReportsReddit.posts.length > 0` (`src/helpers/ui-tiles/cameras.ts:148-201`, `public/app.js:308-311`) | Road opens the "Road Cameras" modal. Mountain opens the "{Label} Cameras" modal (`modal-embed`) or the resort cam page in a new tab. Parking opens an external link. Reddit opens the Reddit modal | Road is hidden for Mt. Baker (`hasRoadCameras:false`). Mountain is hidden when `camerasUrl` is empty (Mt. Baker) |
| - | Weather alerts accordion (below the panel, not a grid tile) | Collapsed header showing the top alert title and "{n} alerts". Expanded: one card per merged NWS alert with a severity badge, validity window, area, WHAT/WHERE/WHEN/IMPACTS sections, instructions, and "View official alert details" | `data.weatherAlerts` (`src/helpers/ui-tiles/alerts.ts:229-305`) | Clicking the header toggles `.expanded` in place (`public/app.js:390-396`) | No alerts |

The weather alerts are also wired to an "alerts" modal (`public/app.js:717-729`), but no element triggers it, so that modal is unreachable.

Per-resort CTA availability: Stevens, Summit and White Pass use the in-app Mountain-cam modal. Crystal links out. Mt. Baker shows only Parking and Reddit, and also shows an operations notice saying trail data is not published (`src/resorts/mt-baker/config/resort-config.ts:73-75`).

---

## 5. Modals

**Shared shell** (`src/helpers/ui-helper.ts:507-661`). One native `<dialog id="section-modal">` (`aria-labelledby` points at the title) is reused for every modal. The header holds a centered `<h2>` title and a 32px close button (`aria-label="Close"`, X icon). The body is scrollable. The container is at most 800px wide with radius 10px. The overlay is `rgba(0,0,0,.6)`. Wide variants: forecast up to `min(92vw,1800px)`, recent snow up to 980px (`src/styles/components/_modal.scss:12-160`).
- **Close:** X button, backdrop click, Esc, or browser/Android back. Opening pushes one synthetic history entry, and closing pops it (`ui-helper.ts:487-505`, `:557-587`). Closing clears the body and removes YouTube iframes (`:647-660`).
- **Focus:** native `showModal()` traps Tab inside the dialog. The first focusable element gets focus, which is usually the close button (`:638-642`). Focus is not returned to the trigger explicitly; only native dialog behavior applies.
- **Units:** some modals register an `onUnitChange` re-render. Unit changes happen in a popover, so this rarely runs.

| Modal title | Trigger | Contents and data | Interactions | Empty / error copy |
|---|---|---|---|---|
| "Road Conditions" | Travel "Road Conditions" | WSDOT conditions text. Road-alert section: "{n} alert(s)" with items showing a severity badge (Closed/Restriction/Advisory/Weather/Incident/Construction/Alert), route and relative time ("12m ago"), plus a collapsible "{n} recent alert(s)" `<details>` group. Eastbound/Westbound direction cards with status text and ETA/Distance/Source from Google or WSDOT with a maps link. Ends with "View on WSDOT.com" (shown even for non-WSDOT resorts). Data: `sourceChecks[wsdot]`, `commute`, `roadAlertAssessment` (`src/helpers/ui-tiles/road-details.ts:41-89`, `src/helpers/ui-road/road-alert-helpers.ts:100-160`) | Links open in new tabs. `<details>` toggle | "Road data unavailable."; "No active road restrictions reported."; disclaimer "Alerts may be delayed. Check the road conditions page for the latest information." |
| "7-Day Elevation Forecast" (falls back to "Elevation Forecast") | Forecast tile CTA | Base / Mid / Peak segmented selector (`role="tab"`, Mid by default) over a horizontally scrolling 7-day grid with day expansion. NOAA disclaimer "Note: Before traveling, check the full official NOAA forecast and current conditions for the {Resort} area." Full spec, including the D9 temperature heat colors: [06-snow-forecast-spec.md](06-snow-forecast-spec.md). Code: `src/helpers/ui-tiles/elevation-forecast.ts:548-611`, `public/app.js:808-992` | Segment click or Enter/Space. Disabled segments show "Elevation data unavailable" in an aria-live region. Scroll position is kept when a day expands. A station-forecast fallback renders "Station Forecast" columns plus "Full NOAA Forecast" (`elevation-forecast.ts:615-676`) | "NOAA elevation forecast data unavailable."; "Forecast data unavailable."; "Elevation data unavailable."; stale: "Using cached data from {time}" |
| "Elevation Weather" | Weather tile "Weather Now" | "Elevation Weather Snapshot" card: freezing-level summary, then Base / Mid / Peak columns, each with icon, condition, current temp, high/low, "Depth: {x}" and wind. Ends with the link "{Resort} Weather Forecast". Data: `resortForecast`, `weatherStation.freezingLevel` (`src/helpers/ui-tiles/forecast-detail.ts:119-275`) | The chevron header looks like a toggle but is forced open in the modal (`_modal.scss:198-207`), so it is dead UI | Per column: "Unavailable". The whole modal can be **blank** when `shouldDisplaySnowForecast` is false (`forecast-detail.ts:125-127`). Stale: "Using cached data from {time}" |
| "Recent Snow Accumulation" | Recent Snow CTA | Header with station label, "Elevation {x}" and "As of {time}". Hero card "72 Hour" with an "NOHRSC analysis ending {time}" link. Cards "24 Hour" / "6 Hour" / "3 Hour" (the 3-hour card again uses `last1h`), with sublabels "Overnight / day total", "Recent", "Latest reading" or "No new snow". Depth cards per elevation ("Snow base") or a single "Current Depth" card ("Base total"). Footer note on method, plus "Source: {provider}" (`src/helpers/ui-tiles/recent-snow-modal.ts:118-280`) | Links only | "Recent snow data unavailable."; stale: "Data may be delayed, showing last known update." |
| "[music-note emoji] Should I Stay Or Should I Go?" | SISOSIG "Details" | Top note "Suggestion only, not advice." Day switcher Today / Tomorrow (mobile only). One card per day: heading, decision pill (GO / PROBABLY YES / YOUR CALL / PROBABLY NOT / STAY), "Data checked {h:mm} PT", AI narrative, "Reasons" grouped Risk / Caution / Info (max 10). Footer "AI assisted analysis. Verify conditions before traveling." or "Suggestion only, not advice. Verify conditions before traveling." (`src/helpers/ui-advisor/advisor-tile-renderer.ts:115-340`) | Tab click switches the day (mobile). Desktop shows both days side by side | "Advisor data unavailable."; "No additional reasons were provided."; AI pending: "Analyzing conditions..."; returns **blank** when neither day is known |
| "Lifts" | Lift pills | Summary "{n} of {total} lifts shown · Last updated {h:mm} PT" (aria-live). Multi-select status pills with counts (All / Open / Scheduled / On-Hold / Closed), search "Search lifts...", sort (Name A to Z / Z to A, Area A to Z / Z to A), "Group by Area" checkbox. Desktop shows a table (Lift, Area, Type, Status) with a lift-type PNG icon. Mobile shows cards (icon, name, area · type, status badge). Data: `operationsData.lifts`, falling back to `liftNamesByStatus` (`src/helpers/ui-tiles/lifts.ts:604-803`) | Pills (toggle with exclusive "All" logic), search, sort listbox, group toggle | "Lift details are unavailable right now."; "No lifts match the selected filter." |
| "Trails & Grooming" | Lifts tile button | Optional resort notice (Mt. Baker). Summary "{n} of {total} trails shown • Last updated {time}". Filter chips: Status (Open / Closed / Unknown, default Open), Grooming (Groomed / Ungroomed / Pending), Difficulty (Easy / Intermediate / Difficult / Very Difficult / Terrain Park / Unrated; Unrated off by default) plus "Reset All". Search "Search trail or area name" ("Search trails" on mobile). Sort includes "Easy to Hard" / "Hard to Easy". "Group by Area" is on by default. Table: Difficulty, Trail, Area, Status, Grooming (`src/helpers/ui-tiles/operations.ts:63-112`, `:293-318`, `:820-890`, `:1020-1065`) | Checkbox chips, search, sort, group toggle | "Lift and trail details are unavailable right now."; "No trails match selected filters."; trail fallback name "Unnamed Trail" |
| "r/{subreddit}" (else "{Resort} Reddit Updates") | Utility "Reddit" | Disclaimer "Recent Reddit posts. Not an official report.", "{n} posts shown", "Last fetched {time} PT". Search "Search posts". Sort New / Top score / Most comments / Most Helpful. Post cards: "{age} ago", title, flair chip, excerpt, ▲ score, comments, ▼ downvotes, keyword signal chips (Ice, Rocks, Slush, Powder, Fresh, Coverage, Groomers, Visibility, Wind, Closed, Parking; max 3), open-in-Reddit icon (`src/helpers/ui-tiles/reddit.ts:51-82`, `:484-560`, `:831-948`) | Search (150ms debounce), sort, "Clear filters" | "Reddit posts unavailable right now."; "No fresh Reddit ride reports for {Resort} yet."; "No posts match your filters."; "No text preview available." |
| "Road Cameras" | Utility "Road" | Grid of camera tiles: still image through `/api/v2/road-cameras/{id}/image`, title, and a red camera-off fallback icon when the image errors. Data is lazy-loaded on first open (`public/app.js:997-1034`, `src/helpers/ui-tiles/cameras.ts:14-49`) | None beyond scrolling. Images lazy-load | "Camera data unavailable."; "No road cameras available for this area." |
| "{camerasLabel} Cameras" (e.g. "Stevens Pass Cameras") | Utility "Mountain" (`modal-embed` resorts) | YouTube: muted **autoplaying** iframes with an "Open {title} on YouTube" link. Brownrice: snapshot plus a play overlay that opens the player in a new tab. Data: `window.RESORT_CAMERAS` (`cameras.ts:56-124`, `public/app.js:1037-1060`) | iframes are removed on close | "Mountain camera data unavailable." |
| "Resort Notices" | Header bell | Fewer than 4 notices: full cards (icon, title, severity label Closure / Advisory / Info, sanitized body with keyword emphasis, "Source: {link}"). 4 or more: `<details>` accordions with a 120-character preview (`src/helpers/ui-notices/notice-renderer.ts:75-150`) | `<details>` toggles | "No current notices." (unreachable because the bell is hidden when there are none) |

---

## 6. Webcams, seasonal closure, weather effects

**Webcams.** Two systems.
- Road cameras come from a provider, mostly WSDOT. They are proxied images with no auto-refresh inside the modal. Health signals were turned off: the buttons always look online (`public/app.js:1462-1475`, `cameras.ts:143-147`).
- Mountain cameras are per-resort entries in `window.RESORT_CAMERAS`. Providers are `youtube` (inline autoplay embeds) and `brownrice` (snapshot plus a link out).
- A legacy header camera icon (`#camera-icon-container`, `public/app.js:1479-1518`) is never rendered by the current header, so that code path is dead.

**Seasonal closure** (`src/helpers/ui-tiles/seasonal-closure-tile.ts:17-41`, `src/styles/components/_seasonal-closure.scss`).
- Trigger: the server sets `isSeasonalClosure`, which comes from the `SEASON_OVER` override. Advisor and commute fetches are then skipped (`public/app.js:1199-1204`).
- Body: `status-SEASON_OVER` with background `--header-bg-end`.
- Card layers: the resort's `/assets/body/seasonal-closure.jpg` slowly drifting (30s alternate keyframes, disabled under reduced motion; `_seasonal-closure.scss:49-56`, `:169-172`), then a radial vignette, then a frosted glass panel (white at 0.25 with backdrop blur), then the text.
- Copy: "The snow season is over." / "See you next winter." / divider in the accent color / "Meanwhile..." / "Hike, bike, swim, explore the great outdoors."
- The header and footer stay. There is no bell and no tiles.

**Weather effects overlay** (`src/helpers/ui-weather/weather-effects-helper.ts:145-189`).

| | Snow | Rain |
|---|---|---|
| Trigger | Snow at any elevation now (resort current conditions, then NOAA) **and** estimated snow of at least **1.0 in** (`:153`, `:164-166`). The amount is NOAA mid-elevation snow for today, else a text estimate | NWS periods that have already started today mention rain, drizzle, thunderstorm, wintry mix, or showers (but not "snow showers"). Or today's mid liquid > 0 with no snow, or above freezing (max > 34°F or min > 32°F). Or resort condition text mentions rain (`:36-100`) |
| Body class | `forecast-snow-today` | `forecast-rain-today` |
| Density | Front layer 25-150 flakes, back layer 30-200, scaled by viewport width / 1920 and by an intensity curve (1 in = 0.15, 5 in = 0.50, 12 in = 0.78, 24 in or more = 1.0). Sizes 6-18px, opacity 0.3-0.9, fall time 6-14s, 4 white SVG flake shapes, back layer blurred 1px (`src/helpers/ui-weather/snow-effect.ts:7-106`) | Front layer 30-70 drops, back layer 20-50, scaled the same way, then multiplied by intensity from today's mm: < 3 = 0.05, < 6 = 0.08, < 10 = 0.12, < 15 = 0.15, < 25 = 0.2, < 40 = 0.8, else 1.0. Code comments claim other percentages (`src/helpers/ui-weather/rain-effect.ts:6-74`) |
| Both can run | Yes (wintry mix) | Yes |
| Reduced motion | JS skips creation (`snow-effect.ts:219`) and CSS hides the overlay (`src/styles/layout/_body.scss:261-279`). The setting is checked once, with no listener for changes | Same (`rain-effect.ts:157`) |
| Content layering | Overlay at z-index 0. Body children are lifted to z-index 1 when snow is active (`_body.scss:119-123`) | Same |

---

## 7. States and exact copy

Tone rules: [07-copy-and-tone.md](07-copy-and-tone.md). The strings below are verbatim.

| State | Where | Exact copy / behavior | Source |
|---|---|---|---|
| Pre-JS fallback | `#content` before scripts run | "Loading resort data..." / "If this message persists, please refresh the page." | `public/index.html:62-63` |
| Skeleton | No cache on first load | Header, then a slot labeled "Conditions" (100px, three shimmer bars), then a slot labeled "Advisor" (pill plus three bars). Shimmer runs 1.5s and is static under reduced motion. Slots use `role="status" aria-busy="true"` | `public/app.js:1134-1147`, `src/helpers/ui-loading/skeleton-helpers.ts:12-48`, `src/styles/components/_skeleton.scss:6-31` |
| Loading body | Before a status class exists | Brand "default" gradient (`body:not([class*=status-])`) | `_body.scss:36-42` |
| Static load failure (defined, not called) | - | "Unable to load resort data" / "Please refresh the page. If the problem persists, try clearing your browser cache." | `skeleton-helpers.ts:52-57` |
| Helper bundle missing | `renderContent` | "Error: UI Helper not loaded. Please refresh the page." in inline red | `public/app.js:294` |
| Cached render | IndexedDB snapshot, 10 min TTL per resort, holding status + advice + commute. Then `localStorage` status cache, 2 min TTL | Renders silently with **no "cached" or "as of" indicator** at page level. A cache hit skips the network entirely | `public/app.js:1077-1132`, `src/helpers/ui-cache/resort-snapshot-cache.ts:12-19` |
| Stale inside modals | Forecast, elevation weather, recent snow, lifts, trails, Reddit, advisor | "Using cached data from {time}" · "Data may be delayed, showing last known update." · "Last updated {h:mm} PT" · "Last fetched {time} PT" · "Data checked {time} PT" | `elevation-forecast.ts:574`, `forecast-detail.ts:229`, `recent-snow-modal.ts:228`, `lifts.ts:637`, `operations.ts:894`, `reddit.ts:242`, `src/helpers/ui-advisor/advisor-message-helpers.ts:302` |
| Stale commute | Travel tile | Data older than 1h is silently replaced by the road-status fallback | `commute.ts:292-296` |
| Network error with cache | - | Keeps the cached render and logs a warning. Nothing shown to the user | `public/app.js:1324-1327` |
| Error / UNKNOWN | No data at all | Body `status-UNKNOWN` (#c294f3). `#content` is replaced by one random line from: "Can't tell. Data's unclear." · "Unknown status." · "Unclear." · "Sources disagree." · "Nothing reliable right now." · "We do not know yet." · "Check back later." There is no header, retry button or cause | `public/app.js:1328-1347`, `src/helpers/ui-helper.ts:374-379` |
| UNKNOWN body (data present) | Season status unknown | Lavender body behind normal tiles | `src/helpers/ui-status/status-helpers.ts:84-86` |
| Empty: Weather | No temp | "—" and blank condition text | `at-glance-weather.ts:56` |
| Empty: Forecast | No data | Label "Forecast", value "Unavailable", CTA "Forecast" | `src/helpers/ui-weather/index.ts:270-281` |
| Empty: Recent Snow | Nulls | Each value "—". **If all three are null, the tile still shows the sad face and "No new snow"**, because nulls are treated as 0 | `at-glance-recent-snow.ts:21-44` |
| Empty: Lifts / SISOSIG / alerts / bell | No data | Element omitted entirely, and the grid reflows | `at-glance-lifts.ts:53`, `at-glance-sisosig.ts:102`, `alerts.ts:233`, `notice-renderer.ts:25` |
| Empty: Travel | No commute or road data | "Traffic unavailable"; duration "Unavailable" | `commute.ts:148`, `:200`, `:298` |
| AI pending (advisor) | `aiPending: true` | Tile: deterministic decision, no indicator. Modal: "Analyzing conditions...". One retry after 4000 ms re-renders the whole page if AI fields arrive (`src/helpers/ui-advisor/advisor-ai-retry.ts:8`, `:36-60`, `public/app.js:1259-1280`). When AI is off or failed, the narrative slot is an empty div | `advisor-tile-renderer.ts:84-104` |
| AI vs rules footer | Advisor modal | "AI assisted analysis. Verify conditions before traveling." vs "Suggestion only, not advice. Verify conditions before traveling." | `advisor-tile-renderer.ts:333-337` |
| Seasonal closure | Season over | See section 6 | `seasonal-closure-tile.ts:32-36` |
| Offline (SW) | HTML fetch fails | "Offline" / "Unable to load page. Please check your connection." | `public/sw.js:113` |
| Modal empties | - | See the last column of section 5 | - |

---

## 8. Design tokens (verified)

**Fonts.** Plus Jakarta Sans is verified (`src/styles/abstracts/_variables.scss:148-153`, `public/index.html:52-55`). Weights loaded: 400, 500, 600, 700, 800. The terms page also loads 300. The brand wordmark uses weights **300 and 900**, which the main page never loads, so the browser fakes them (`_site-header.scss:104-118`). Body text color is `#333` (`src/styles/base/_typography.scss`). Headings: h1 at 2.5rem / 800, h2 at 2rem / 800 white with a text shadow.

**Font-size tokens** (`_variables.scss:168-180`): xxs 0.5rem, xs 0.65, sm 0.7, base 0.75, md 0.8, lg 0.85, xl 0.9, 2xl 0.95, 3xl 1, 3xl-sm 1.4, 3xl-mid 1.75, 4xl 2, 5xl 2.5. Components mostly hard-code rem values instead, from 0.48rem to 1.35rem. Key values: tile label 0.75rem (0.55rem at 480px and below), temperature 1.3rem, 24h snow 1.35rem, travel headline 1.1rem, action button 0.7rem, signal bars 0.5-0.55rem, commute direction 0.48rem at 480px and below (`_at-glance.scss:135-280`, `:835-871`).

**Spacing** (`_variables.scss:110-117`): 1 = 4px, 2 = 6, 3 = 8, 4 = 10, 5 = 12, 6 = 16, 8 = 20, 10 = 35. The scale is irregular, and there are no 7 or 9 steps.
**Radii** (`:122-127`): sm 4, md 6, lg 8, xl 10, 2xl 20, full 999. The bottom sheet uses 14px.
**Shadows** (`:132-135`): sm `0 1px 2px rgba(0,0,0,.08)`, md `0 2px 8px rgba(0,0,0,.1)`, lg `0 6px 12px rgba(0,0,0,.2)`, xl `0 20px 60px rgba(0,0,0,.2)`.
**Motion** (`:140-143`): fast 0.15s, base 0.2s, slow 0.3s, background 0.5s.
**Breakpoints** (`:190-194`): 480 / 640 / 768 / 1024 / 1280. Components also use 340, 360, 600 and 700.
**Grays** (`:55-64`): 50 #f8fafc, 100 #f1f5f9, 200 #e2e8f0, 300 #cbd5e0, 400 #a0aec0, 500 #718096, 600 #4a5568, 700 #2d3748, 800 #1a202c, 900 #171923. Text primary is gray-700 by default, but each resort overrides it with its dark brand color. Secondary is gray-500, muted gray-400. Backgrounds: #fff / #f7fafc / #edf2f7. `--color-text-tertiary` is used but never defined (`_at-glance.scss:841`, `:900`).
**Semantic** (`:91-105`): danger #dc2626 / light #fee2e2 / dark #991b1b. Warning #f59e0b / #fef3c7 / #92400e. Info #667eea / #e0e7ff / #4c51bf. Success #22c55e / #dcfce7 / #166534.

**Status colors**, all verified (`_variables.scss:13-34`):

| Token | Value | Used for |
|---|---|---|
| `--color-open` | #5284f0 (blue, not green) | Open lift text, at-glance `status-open` |
| `--color-closed` | #a95353 | Closed lifts. Body background for `CLOSED` and `OPEN_NO_SNOW` (flat) |
| `--color-unknown` | #c294f3 | Body background for `UNKNOWN` (flat lavender) |
| `--color-restrictions` | #844f00 | Road restrictions text |
| `--color-operating-scheduled` | rgb(14,165,233) | Scheduled lifts |
| `--color-operating-onhold` | #b18a29 | On-hold lifts |
| `--color-not-operating` | #ef9191 | Not operating |
| Advisor pills | GO success-light/dark · PROBABLY YES rgba(16,185,129,.10) · YOUR CALL warning-light/dark · PROBABLY NOT rgba(239,68,68,.08) · STAY danger-light/dark | `src/styles/components/_advisor.scss:143-177` |
| Commute impact | Light success-dark · Normal text-primary · Heavy and Severe warning-dark (identical) | `_at-glance.scss:285-305` |
| Bell badge | info = accent · warning #e67e22 · critical #e74c3c | `_resort-notices.scss:48-58` |

The at-a-glance decision word ("Go" / "Stay") has no color; its color rules are commented out (`_at-glance.scss:771-782`). Signal bars always fill with `--accent-color-dark` whatever the level (`:900-919`), so level shows only as the number of filled segments. `DESIGN.md:122-126` lists other status colors (green #38a169 and so on); that list is out of date.

**Body backgrounds** (`src/styles/layout/_body.scss:6-42`):
- `status-OPEN`: per-resort `--color-status-open` → `-open-end` gradient.
- `status-ROAD_PARTIAL_RESORT_OPEN`: the partial gradient. The resolver also uses it for "season open but not operating today" (`status-helpers.ts:100-104`).
- Loading: the default gradient.
- `CLOSED` / `OPEN_NO_SNOW` / `UNKNOWN`: flat shared colors, not branded.
- `SEASON_OVER`: `--header-bg-end`.

**Per-resort theme** (`src/resorts/<r>/style/theme.scss`, `src/resorts/<r>/assets/config.ts`):

| Resort (`data-resort-key`) | `--header-bg-start → end` | Effective header fill + photo opacity | Scrim (top → mid → bottom) | Accent / accent-dark | Text primary / secondary | Body OPEN gradient | Body partial + loading | PWA theme-color | Subtitle |
|---|---|---|---|---|---|---|---|---|---|
| stevens-pass | #1e3a5f → #0f2440 | flat #1e3a5f; photo 35% (55% at 600px and below), height 115% | rgba(15,36,64,.5) → .65 → rgba(10,22,40,.9) | #4a90d9 / #2a6ab0 | #0f2440 / #718096 | #4e7db2 → #0a1628 | #3a6294 → #081220 | #1e3a5f | Cascade Mountains of Washington |
| crystal-mountain | #1a4d4d → #0f3333 | flat #1a4d4d; 35% / 55% | rgba(15,51,51,.35) → .5 → rgba(7,28,28,.8) | #2dd4bf / #2b5c53 | #0f3333 / #718096 | #2d7a7a → #071c1c | #236363 → #061818 | #1a4d4d | Mount Rainier National Park |
| summit-snoqualmie | #0a1c20 → #01394a | flat #0a1c20; 20%, no mobile bump | rgba(10,28,32,.3) → .45 → rgba(1,57,74,.75) | #3598a1 / #027694 | #112c31 / #718096 | #1d6e7a → #071a1d | #155a64 → #061618 | #112c31 | Snoqualmie Pass, Washington |
| white-pass | #042a2f → #021a1d | flat #042a2f; 35% / 55%, height 115% | rgba(4,42,47,.35) → .5 → rgba(1,17,20,.8) | #09708b / #09708b | #042a2f / #4a6b6e | #0a4550 → #011114 | same as OPEN | **#1a3a2a** (does not match) | Cascade Range of Washington |
| mt-baker | #182032 → #1a1a1a | flat #182032; 35% / 55%, `center top` | rgba(24,32,50,.35) → .5 → rgba(13,13,13,.8) | #99cccc / #3e6e6e | #182032 / #5a6a7e | #1e2a40 → #0d0d0d | same as OPEN | #182032 | North Cascades of Washington |

The multi-resort default (`src/core/domains/main/config.ts`) is #1a2a44 → #0f1a2e with accent #4a90d9. The tab title is "Resort Status", and the client then renames it to "{Resort} Info" (`src/helpers/ui-helper.ts:295-302`).

**Discrepancies vs the brief's notes.** All hex values in the notes match the source. Corrections:
- The header is **not** rendered as the start → end gradient. Every theme overrides `.resort-header-group` with the flat start color (`src/resorts/stevens/style/theme.scss:27-29`, same pattern in the other four). On top sit a grayscale photo and a dark scrim gradient. The gradient in `_site-header.scss:16` and `_header.scss:20` is dead for all five resorts.
- The body gradient in the notes, #4e7db2 → #0a1628, is the OPEN state only.
- White Pass accent-dark equals its accent.
- Mt. Baker accent #99cccc is too light to carry white text.

---

## 9. Icons and imagery inventory

**`public/assets/**`**

| File | Size | Depicts | Used |
|---|---|---|---|
| `lifts/chair-lift-1..6.png` | 600x300 each | Black pictograms of a chair with 1 to 6 seated riders under a hanger bar | Lifts modal rows, chosen by capacity (`src/helpers/ui-operations/lift-type-normalizer.ts:215-220`). Default is chair-lift-4 |
| `lifts/gondola.png` | 600x300 | Gondola cabin on a cable | Gondolas and trams |
| `lifts/rope-lift.png` | 600x300 | Skier holding a tow rope | Surface lifts (T-bar, platter, rope) |
| `lifts/carpet-lift.png` | 600x300 | Crouched skier on an inclined belt | Magic carpet |
| `logos/resortstatus.com/logo-icon.png` | 300x187 | Brand mark: blue and white stylized peaks with pine trees and a sweeping white ski trail | Brand bar, mark fallback |
| `logos/resortstatus.com/logo-icon.svg` | 144 KB (traced bitmap) | Same mark | Terms page only |
| `logos/resortstatus.com/logo-icon.ico` | 32x20 | Same mark | Favicon on the multi-resort domain |
| `logos/resortstatus.com/logo-l.png`, `logo-square.png` | 800x498, 838x838 | Same mark, large and square | Not referenced |
| `snowflakeloading.gif` | 256x256 | Spinning cyan snowflake | Not referenced (the skeleton replaced it) |
| `.DS_Store` (x2) | - | Junk | - |

**`src/resorts/<r>/assets/**`** (served at `/assets/*` with the active resort key)

| File | Stevens | Crystal | Summit | White Pass | Mt. Baker | Used |
|---|---|---|---|---|---|---|
| `header/header-overlay.*` | PNG 1199x185: grayscale Cascades panorama with jagged snowy ridges | PNG 1199x185: grayscale Mt. Rainier with a ridge on the left | PNG 1199x185: grayscale forested, snowy ridgeline | PNG 960x205: grayscale Mt. Rainier from White Pass with a pine on the right | **JPG** 960x205: grayscale Mt. Baker massif | Header photo |
| `header/header-overlay.svg` | Flat vector of distant peaks at 8% white | Vector peaks | - | - | - | Not referenced (legacy) |
| `body/seasonal-closure.jpg` | 1200x676: dusk-pink sky, groomed run, chairlift terminal, snowy firs | 1200x676: blue-sky view across to Mt. Rainier from a snowy ridge | 1200x675: frozen Snoqualmie Falls with a teal pool and a lodge on the cliff | 1200x676: Mt. Rainier over forested snowfields | 1200x600: chairlift towers and cables with a snowy peak behind | Seasonal closure card |
| `brand/mark.svg` | White mountain with a winding road (48px) | White angular twin peaks | - | - | - | Not referenced |
| `header/icon.png`, `header/logo.png` | 512 / 500: navy rounded-square app icon with peaks, winding road and a blue bird | 512 / 512: dark navy icon with a faceted white and blue peak | - | - | - | Not referenced |
| `android/*` (96 / 192 / 512), `ios/152.png`, `ios/180.png`, `resort.ico` | Stevens navy icon | Crystal faceted peak | ResortStatus mark on white | **Same files as Summit** (identical MD5) | **Same files as Crystal** (identical MD5) | PWA manifest, apple-touch, favicon |
| `assets/config.ts` | PWA and theme config (not an image) | | | | | |

**SVG icon set** (inline strings in `src/helpers/ui-icons/ui-svg-helper.ts`, with a mirror in `icons-helpers.ts`). Only 13 of the 77 `<svg>` strings set `aria-hidden`.
- **Weather** (`:48-276`), keyword-mapped from forecast text: sunny, partly cloudy (day/night variants before 19:00 PT), overcast, fog, windy, drizzle, showers, light rain, heavy rain, thunderstorm, mixed precip, snow, snow showers.
- **Elevation and altitude:** above-peak / peak / mid / base / below-base, plus altitude bands LOW / MEDIUM / HIGH for the forecast selector (`:295-455`).
- **Snow:** snowflake, snow depth, accumulation, droplet, rain, thermometer, temperature.
- **Operations:** groomer and groomer-disabled, terrain park, difficulty easy / intermediate / difficult / very difficult / unrated (`:547-600`), lift status open (check), on-hold (pause), scheduled (clock), closed (X) at 12px (`:603-633`).
- **Status:** camera online and offline (slash), severity, warning, info, notification bell, close, external link, open-source link, time, time-check, calendar plus left and right arrows, commute drive, source logos (`:636-930`).
- **Chrome:** gear, chevron, details chevron, expand, collapse, sad face (empty snow), coffee (donation), parking.
- **Community:** Reddit and Reddit-thin, comments, YouTube play.
- **Advisor:** confidence gauge, signal indicators (snow / rain / road / sky).
- **Alert sections:** WHAT / WHERE / WHEN / IMPACTS / details (`:888-921`).
- **Weather-effect shapes:** 4 white snowflake data-URI SVGs inside `snow-effect.ts:26-35`.

---

## 10. Accessibility state

**Good:**
- `<html lang="en">` is set.
- Modals use the native `<dialog>` with `showModal()` (built-in focus trap and inert background), `aria-labelledby`, a labeled close button, Esc, backdrop close, and Android back closing the modal (`src/helpers/ui-helper.ts:507-587`).
- Filter controls carry ARIA: `aria-pressed` pills, an `aria-expanded` sort trigger, `aria-live="polite"` result counts, screen-reader-only labels on search, and `:focus-visible` rings (`src/styles/components/_modal-filters.scss:19-111`, `lifts.ts:640`, `operations.ts:1053`).
- The unit toggle uses `role="group"` and `aria-pressed`. The gear has `aria-label="Settings"`. Popovers close on Esc. Tile CTAs have descriptive aria-labels, and the road CTA label encodes closure or restriction state.
- Snow, rain, skeleton shimmer, the bottom sheet and the seasonal drift all respect `prefers-reduced-motion`.
- Decorative images use `alt=""` + `aria-hidden` (header photo, closure background). Lift icons carry the lift type in `alt`. Signal rows expose "Snow: Fresh" through `aria-label`.

**Gaps:**

| Issue | Where |
|---|---|
| Lift-status pills are `div role="button" tabindex="0"` but only listen for click. Enter and Space do nothing | `at-glance-lifts.ts:65`, `public/app.js:533-555` |
| Resort picker items are non-focusable `<li role="option">` with click only, and the listbox has no arrow keys. **Keyboard users cannot switch resorts** | `public/header-actions.js:213-226`, `:253-275` |
| The popover's initial focus targets the first button. In the picker that is "Cancel", which is hidden on desktop. Focus is not trapped in the popover or sheet | `header-actions.js:105-107`, `:238` |
| Escape always returns focus to "More resorts", even after closing Settings, because `openPopover` is cleared before it is read | `header-actions.js:356-361` |
| Sort menus are `div role="option"` items with no tabindex and no arrow keys, so they are mouse-only | `lifts.ts:521-533`, operations and Reddit equivalents |
| The weather-alerts accordion header is a clickable `div` with no role, tabindex or `aria-expanded` | `src/helpers/ui-tiles/alerts.ts:290`, `public/app.js:390-396` |
| Forecast segments use `role="tab"` without tabpanels, roving tabindex or arrow keys | `elevation-forecast.ts:580`, `:592` |
| Advisor: on desktop both day cards are visible, but the inactive card has `aria-hidden="true"`, so screen readers skip visible content | `advisor-tile-renderer.ts:155`, `_advisor.scss:74-99` |
| The bell `<button>` sits inside the resort `<h1>`, so the heading's accessible name includes button text | `page-section-builders.ts:72` |
| Below 360px "More resorts" has no accessible name (the label is hidden, there is no aria-label, and the chevron SVG is unlabeled) | `_site-header.scss:204-209`, `header-actions.js:300-303` |
| The unit toggle is labeled "Temperature unit" but changes every unit | `header-actions.js:130` |
| The UNKNOWN/error state replaces the whole page with one sentence. It has no heading, no live region and no retry | `public/app.js:1344-1346` |
| Mountain cams autoplay video (muted) with no pause control and no reduced-motion check | `cameras.ts:101-113` |
| Most inline SVGs (64 of 77) lack `aria-hidden` or a title | `ui-svg-helper.ts` |
| Tiny type: 0.48rem (7.7px) commute direction; 0.5-0.55rem signal labels, tile labels and weather condition at 480px and below; 0.6rem badges | `_at-glance.scss:154`, `:280`, `:664`, `:835-871`, `_resort-notices.scss:39` |
| Contrast (computed WCAG ratios): secondary text #718096 on #f7fafc = 3.83. Muted #a0aec0 on #f7fafc = 2.15. Scheduled lift #0ea5e9 on white = 2.77. On-hold #b18a29 = 3.21. Open #5284f0 = 3.55. Bell badges with white text: Crystal #2dd4bf 1.86, Mt. Baker #99cccc 1.77, warning #e67e22 2.85, default accent #4a90d9 3.34. White text on the UNKNOWN body #c294f3 = 2.38 | tokens in `_variables.scss`, `_resort-notices.scss` |
| Every link opens a new tab without warning (`target=_blank`) | throughout |
| No skip link and no landmarks (`<main>`, `<header>`, `<nav>`). The footer is the only landmark | `public/index.html:58-77` |

---

## 11. Carry into the app

**Keep (parity contract):**
- One resort-themed screen built from the same 7 slots in the same order: Weather → Today's Forecast → Recent Snow → Lifts → Travel → Should I go → Utilities, then weather alerts. Every slot has one clear CTA into a detail view. Tiles disappear when they have no data instead of showing empty boxes. The home screen becomes the cross-resort morning comparison, but each resort detail keeps this order.
- The detail views and their data contracts from section 5:
  - Lifts with status-prefiltered entry, multi-select status, search, sort and group-by-area.
  - Trails with the "Open only, Unrated hidden" defaults.
  - Recent snow with 72h / 24h / 6h / 3h windows and depth.
  - Advisor with Today/Tomorrow, the 5-level decision, the 3-bar Snow/Weather/Road signal and grouped reasons.
  - Road conditions with alerts and per-direction ETA.
  - Reddit with search, sort and signal chips.
  - Road and mountain cameras.
  - Notices with severity, hash-based unread state and source attribution.
- The 7-day forecast exactly as in [06-snow-forecast-spec.md](06-snow-forecast-spec.md). D9 is locked: temperature heat colors and blended transitions are identical on every surface.
- Advisor time phases: the 06:00 PT switch and the after-close switch to tomorrow, plus the labels "Should I go today?" / "Should I go tomorrow?".
- Per-resort identity: the five palettes in section 8 (accent and accent-dark, dark text-primary, OPEN body gradient), grayscale panoramas under a dark scrim, and region subtitles. Treat the resort photo plus brand color as the hero, not a generic gradient.
- Status color semantics: open = blue #5284f0, closed = muted red #a95353, unknown = lavender #c294f3, restrictions = brown #844f00. Re-check contrast before reuse.
- Unit system: one imperial/metric switch covering every unit, saved locally with a default. Add locale inference.
- Weather ambience: snow only when at least 1 in is forecast now, rain from today's started periods. Density scales with the amount. Fully disabled under reduced motion, and the app must react to the OS setting changing.
- Seasonal closure as a distinct calm state using the resort's photo, with no tiles, and the four-line copy (rewrite per [07-copy-and-tone.md](07-copy-and-tone.md)).
- Stale-while-revalidate snapshot per resort (status + advice + commute). AI-pending shows rules first, then upgrades.
- Lift-type pictograms (chair by capacity, gondola, rope, carpet). Redraw them as vector icons.

**Fix while carrying (details in [08-ux-debt-dont-carry.md](08-ux-debt-dont-carry.md)):**
- Show a visible "as of {time}" on every surface and an explicit offline/cached banner.
- Replace the random UNKNOWN sentence with a real error state that keeps the header and offers retry.
- Stop rendering missing snow data as "No new snow". Label the 1-hour value honestly, or fetch a true 3h value.
- Make every control natively focusable and operable: picker, pills, sort menus, accordions, tabs. Use platform sheets and dialogs that return focus correctly.
- Minimum type size of 11-12pt and AA contrast for every status and badge color. Several per-resort accents fail with white text.
- Bring back a single icon set with accessibility labels instead of 77 inline SVG strings.
- Put the resort in the route (deep links such as `/resort/stevens-pass` and app links) instead of a cookie plus localStorage, and remove the client/server key mismatch.
- Don't carry over the unreachable "Weather Alerts" modal, the dead header camera icon and details/advisor toggles, the dead toggle chevron in Elevation Weather, the blank-modal paths, or the unused logos, SVG overlays and GIF.
- Give White Pass and Mt. Baker their own app icons (they currently reuse Summit's and Crystal's files), and align White Pass theme-color with its palette.
- Load only the font weights in use, or design without 300 and 900.
