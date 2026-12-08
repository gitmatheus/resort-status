# 08 - UX debt: what NOT to carry into the app

Purpose: a verified list of the UI patterns, bugs and stale docs in the current resortstatus.com frontend that the Expo app must not copy. Each section gives the evidence (file:line, relative to the `is-stevens-open` repo root, checked by grep or reading) and a better direction.
Scope: frontend only (`public/*`, `src/helpers/**`, `src/styles/**`, `src/resorts/*/style/theme.scss`, `design/**`, `DESIGN.md`). The forecast's heat colors and blended gradients are locked decision D9 and are not listed here; the forecast's other flaws are in `06-snow-forecast-spec.md`. Copy and tone are in `07-copy-and-tone.md`, and component inventory is in `05-ui-inventory.md`.

Conventions: `public/ui-helper.js` (14,357 lines) is the esbuild bundle of `src/helpers/**`, and `public/styles.css` is the minified build of `src/styles/main.scss`. Citations point at the sources. The bundles are mentioned only where they differ.

---

## 1. Glassmorphism and card-in-card nesting

The page is a stack of translucent white rounded surfaces on top of a full-page gradient. A typical tile is three cards deep, and every interactive control inside it is a fourth bordered box.

| Layer | Selector | Evidence |
|---|---|---|
| 0 page | `body.status-*` full-viewport gradient or flat color | `src/styles/layout/_body.scss:6-42` |
| 1 frosted sheet | `.container`: `rgba(255,255,255,0.95)`, `backdrop-filter: blur(10px)`, radius 20px, `--shadow-xl` | `src/styles/layout/_container.scss:5-15` |
| 2 panel | `.at-glance-panel`: `rgba(255,255,255,0.95)`, radius 10px, `--shadow-md` | `src/styles/components/_at-glance.scss:11-33` |
| 3 tile | `.at-glance-cell`: grey bg, radius 8px, hover changes bg | `src/styles/components/_at-glance.scss:85-130` |
| 4 control | `.at-glance-action` outlined button, `.lift-status-item` bordered pill | `_at-glance.scss:1014-1065`, `_lift-status-modal.scss:16-51` |

Every `backdrop-filter` in the codebase:

| File:line | Element | Note |
|---|---|---|
| `src/styles/layout/_container.scss:7` | main `.container` | 95% opaque white, so the 10px blur does almost nothing visually but still costs GPU time |
| `src/styles/layout/_terms.scss:20-21` | `.terms-header` | blur 12px on the terms page |
| `src/styles/components/_seasonal-closure.scss:73-80` | `.seasonal-closure-glass` "Frosted glass panel" | **Bug:** `-webkit-backdrop-filter: blur(24px)` (78) but `backdrop-filter: blur(2px)` (79), so Safari and Chrome render different blur |
| `src/styles/components/_site-header.scss:248-249` | `.popover-backdrop` (mobile sheet scrim) | blur 2px |
| `src/styles/components/_lift-status-modal.scss:111-114` | `.lift-status-modal::backdrop` | dead selector, see section 13 |

Side effects of the nesting:
- The header has to break out of the container with magic negative margins: `margin: calc(-1 * var(--space-8) - 1px) calc(-1 * var(--space-10) - 1px)` and `-5px -21px` on mobile (`src/styles/components/_header.scss:21-25`).
- The tile padding shrinks at three breakpoints to fit everything (`_at-glance.scss:22-32, 101-104`).

**Better direction:** one surface level. Put content directly on the app background and separate groups with spacing, type weight and hairline dividers, not nested shadows. Native has no cheap `backdrop-filter`, so skip blur except where the OS gives it for free (iOS sheet or tab bar materials). Cards are only for things you can tap as a unit, for example one resort row in the comparison list.

## 2. Stock purple #667eea / #764ba2 leftovers

`#667eea` → `#764ba2` is the default gradient from countless templates. Every occurrence:

| File:line | What | Live? |
|---|---|---|
| `src/styles/abstracts/_variables.scss:49` | `--color-default-start: #667eea` | Defined but **never referenced** (the loading state uses `--color-status-default`, `_body.scss:36-42`) |
| `src/styles/abstracts/_variables.scss:50` | `--color-default-end: #764ba2` | Defined but never referenced |
| `src/styles/abstracts/_variables.scss:99` | `--color-info: #667eea` | **Live**, see below |
| `src/styles/abstracts/_variables.scss:101` | `--color-info-dark: #4c51bf` (same indigo family) | **Live** |
| `src/styles/base/_animations.scss:20` | `.refresh-btn:hover` shadow `rgba(102,126,234,0.4)` | Dead (`.refresh-btn` is never rendered) |
| `src/styles/components/_modal.scss:294` | `.recent-snow-hero-now` gradient to `rgba(102,126,234,0.08)` | Dead class |
| `src/styles/components/_modal.scss:414` | `.recent-snow-card-primary` gradient to `rgba(102,126,234,0.05)` | Live |
| `src/styles/components/_modal.scss:741` | `.operations-notice` gradient to `rgba(102,126,234,0.03)` | Live |
| `public/index.html:26` | `<meta name="theme-color" content="#667eea">` | The server rewrites it to each resort's `themeColor` (`src/core/server.ts:497-500`, `src/resorts/*/assets/config.ts`), so you only see it if the HTML is served without that patch |
| `design/modularity/ui/recent-snow-modal-visual-guide.md:134` | Documents `--color-info (#667eea)` as the "Info/Data" color | Doc |
| `public/styles.css` (line 1, minified) | Compiled copies of the above | Build output |

`public/ui-helper.js` and `public/app.js` have 0 hits. `DESIGN.md` has none. No `118, 75, 162` (the rgb form of #764ba2) appears anywhere. Outside the requested scope, `docs/development/css-architecture.md:227` also hard-codes `outline: 2px solid #667eea`.

How `--color-info` spreads the purple: it is the default focus ring for every `@include focus-outline` (`src/styles/abstracts/_mixins.scss:33`, used in `_unit-toggle.scss:46`, `_modal-filters.scss:20,50,112`, `_donation.scss:84`, `_header.scss:174`, `_modal.scss:827,852,932,1014`, and directly at `_modal.scss:143`). It also colors info borders and text in `_weather-alerts.scss:279,308,331,406`, `_road-alerts.scss:98,107` (and `--color-info-dark` at 102,111,151,192), `_reddit-reports.scss:296,319,438`, `_advisor.scss:247,323`, `_road-cameras.scss:242`, `_modal.scss:321,341,418,423,573,582,681,748,1031`, and the `.refresh-btn` fill (`_animations.scss:8,18`). So you see periwinkle focus rings and info accents inside brand-blue or teal resort themes.

**Better direction:** no purple or indigo anywhere in the app palette. Focus rings use a high-contrast neutral or the resort accent, checked for 3:1 contrast against the surface. Define "info" in the token set from the brand or neutral ramp. Delete the unused `default-start` and `default-end` tokens.

## 3. Lavender full-page UNKNOWN state

- `--color-unknown: #c294f3` and `--color-unknown-dark: #c294f3` (the "dark" variant is identical) are at `src/styles/abstracts/_variables.scss:21-22`.
- `body.status-UNKNOWN { background: var(--color-unknown) }` paints the **whole viewport** lavender (`src/styles/layout/_body.scss:31-33`). It is reused for a source pill at `_sources.scss:133`.
- When a fetch fails with no cache, `public/app.js:1328-1343` sets `status-UNKNOWN` on `<body>` and replaces all content with one random quip (for example "Check back later.") in a bare `.message` div. There is no retry button, no last-known data and no timestamp.
- Related: `OPEN_NO_SNOW` (road open, resort closed) shares the CLOSED red full-page fill (`_body.scss:24-27`). A distinct state looks identical to "closed".

**Better direction:** status is a small, labeled element (word plus icon plus color) on a resort row, never a full-screen color wash. "Unknown" uses a neutral treatment (grey, dashed or outlined), not a saturated hue that looks like a brand color. On failure, keep the last good data visible, mark it as stale with an age ("as of 6:12 AM"), and offer a retry.

## 4. Emoji in titles, footer and status strings

| File:line | Emoji text | Surface |
|---|---|---|
| `public/index.html:74` | "Made with [heart emoji] for the local community" | Static footer (fallback) |
| `src/helpers/ui-helper.ts:332` | `` `Made with [heart emoji] for the ${resortDisplayName} community` `` | Runtime footer, every page |
| `public/app.js:733` | "[multiple musical notes emoji] Should I Stay Or Should I Go?" | Advisor modal `<h2>` title (rendered through `ui-helper.ts:512`) |
| `src/core/types.ts:560-599` | `STATUS_MESSAGES`: "[large red circle emoji] Nope, closed", "[large red circle emoji] Closed. This is fine [fire emoji]", "[large blue circle emoji] YEP!", "[large yellow circle emoji] Open, but…" (26 strings) | Sent in the API `messages` field (`src/core/resolver.ts:206`). The current web UI does not render it (`selectStatusMessage`, `ui-helper.ts:381`, has no caller), but the strings ship in the payload. |
| `src/helpers/ui-icons/icons-helpers.ts:200-307` | `getWeatherIcon()` returns emoji ([white sun with small cloud emoji] [snowflake emoji] [cloud with snow emoji] [thunder cloud and rain emoji] [cloud with rain emoji] …) | Exported through `ui-helper.ts:91`, but no runtime caller. A server twin is `src/core/weather.ts:331-438`. |
| `public/app.js:1734-1777` | [video camera emoji] [camera emoji] [warning sign emoji] [test tube emoji] [snowflake emoji] [cloud with rain emoji] in dev scenario `<option>` labels | Dev-only tool |

**Better direction:** no emoji in headings, status words, footers or icons. Use one drawn icon set (the site already has custom SVG weather icons in `src/helpers/ui-icons/ui-svg-helper.ts`) and plain status words. The app must not show the API `messages` strings verbatim; if any of them are kept, strip the emoji on the server. Credits go in Settings > About, not in a footer on every screen.

## 5. A CTA button on every tile

Every at-a-glance tile ends with a full-width outlined button (`.at-glance-action`, `src/styles/components/_at-glance.scss:1014-1065`, `margin-top: auto`, 0.7rem text) that opens a modal:

| Tile | Visible label | aria-label | Source |
|---|---|---|---|
| Weather | "Weather Now" | "View elevation weather" | `src/helpers/ui-tiles/at-glance-weather.ts:81-83` |
| Recent snow | "Snow Accumulation" | "View recent snow accumulation details" | `at-glance-recent-snow.ts:60-62` |
| Lifts | "Trails & Grooming" | "View lift and trail details" | `at-glance-lifts.ts:114` |
| Advisor | "Details" | "View the 'Should I Stay or Should I Go' details" | `at-glance-sisosig.ts:130` |
| Road/commute | "Road Conditions" | "View road details (…)" | `ui-tiles/commute.ts:202,236,316`, `ui-road/road-action-helpers.ts:52-56` |
| Forecast | "7-Day Forecast" | "View NOAA forecast" | `ui-weather/index.ts:228,263,277` |

Below the grid there is also a row of utility buttons (Reddit, parking, road cams, resort cams: `src/helpers/ui-tiles/cameras.ts:163-192`).

Problems:
- 6+ buttons of equal weight on one screen, so nothing is primary.
- The tile itself is not tappable, only the small button is.
- The button labels are nouns that repeat the tile title ("Weather" tile, "Weather Now" button).
- The aria-labels differ from the visible text, which fails WCAG 2.5.3 Label in Name: voice-control users say "Trails & Grooming" and nothing matches.

**Better direction:** the whole row or tile is the hit target and opens detail through native navigation (push or sheet). Show a chevron instead of a button. Use at most one primary action per screen. The accessible name starts with the visible text.

## 6. Tiny type (8-10px)

The font-size token scale itself starts at 8px: `--font-size-xxs: 0.5rem`, `--font-size-xs: 0.65rem` (10.4px), and 14 tokens squeezed between 0.5rem and 1rem in 0.05rem steps (`src/styles/abstracts/_variables.scss:168-180`). That is not a usable scale. Every declaration at or below 10px (assuming a 16px root):

| px | File:line | Selector |
|---|---|---|
| 7.7 | `_at-glance.scss:280` | `.at-glance-commute-direction` (narrow mq) |
| 8.0 | `_at-glance.scss:845` | `.signal-cat-label` (<=480px) |
| 8.0 | `_at-glance.scss:871` | `.signal-desc` (<=480px) |
| 8.0 | `_elevation-forecast.scss:734` | `.elev-forecast-weather-label` |
| 8.0 | `_elevation-forecast.scss:760` | `.elev-forecast-details-metric-label` |
| 8.0 | `_header.scss:139` | `.resort-header__info` via `--font-size-xxs` (class is dead) |
| 8.3 | `_at-glance.scss:276` | `.at-glance-commute-direction` (mq) |
| 8.8 | `_at-glance.scss:154` | `.at-glance-label`, the tile titles (<=480px) |
| 8.8 | `_at-glance.scss:216` | `.at-glance-commute-refresh-note` |
| 8.8 | `_at-glance.scss:664` | `.at-glance-weather-condition` (mq) |
| 8.8 | `_at-glance.scss:796` | `.sisosig-support-text` (mq) |
| 8.8 | `_at-glance.scss:835` | `.signal-cat-label` |
| 8.8 | `_at-glance.scss:863` | `.signal-desc` |
| 8.8 | `_modal.scss:1564,1569` | `.operations-chip`, `.operations-chip-label` (mq) |
| 9.6 | `_at-glance.scss:269` | `.at-glance-commute-direction` |
| 9.6 | `_at-glance.scss:986` | `.at-glance-utility-btn` text (<=480px) |
| 9.6 | `_at-glance.scss:1096` | `.at-glance-modal-btn` (dead) |
| 9.6 | `_unit-toggle.scss:24` | `.unit-toggle` |
| 9.6 | `_weather-alerts.scss:137` | `.weather-alert-severity-badge` |
| 9.6 | `_weather-alerts.scss:227` | `.weather-alert-structured-label` |
| 9.6 | `_glance.scss:55` | `.glance-label` |
| 9.6 | `_resort-notices.scss:39` | `.resort-bell__badge` |
| 9.6 | `_sources.scss:352` | `.source-commute-label` |
| 9.6 | `_modal.scss:653` | `.recent-snow-timeline-legend` (dead) |
| 9.6 | `_modal.scss:1553,1558` | `.operations-chip`, `.operations-chip-label` |

Tiles get smaller as the screen gets smaller: tile titles go 0.75 → 0.7 → 0.65 → 0.55rem. `.at-glance-label` even has two competing `mq(480px)` blocks (`_at-glance.scss:142-144` and `154-156`). The pattern is uppercase, 0.08em tracking and grey at 8.8px.

**Better direction:** minimum 12pt for any label and 15-17pt body. Use a 5-6 step type scale with real contrast between steps. Respect Dynamic Type and Android font scale (no fixed sizes that ignore OS settings). Never shrink type to fit a grid; reflow instead.

## 7. Lift pills: no hierarchy

`src/helpers/ui-tiles/at-glance-lifts.ts:68-118`, with styles in `src/styles/components/_lift-status-modal.scss:8-73` and `_at-glance.scss:696-750`.
- Up to four pills of identical size and weight (Open, Scheduled, On-Hold, Closed). The label comes first and the count second. The one number that matters ("6 of 10 open") is never shown; `liftsTotal` is computed (line 43) but not rendered. `.lift-status-total` exists in CSS (`_lift-status-modal.scss:54-57`) but nothing emits it.
- Statuses with a count of 0 are omitted (lines 69, 78, 87, 96), so the tile changes shape between resorts and between days, and you cannot compare at a glance.
- Hue clash: Open is `--color-open` `#5284f0` (blue) and Scheduled is `rgb(14,165,233)` (sky blue) (`_variables.scss:13,32`; `_lift-status-modal.scss:59-73`). Two blues mean opposite things for skiing now. Open is also the same blue as the brand background.
- On <=480px each pill becomes an 85%-wide stacked row (`_at-glance.scss:719-732`), so the tile turns into a list of four buttons.
- Pills are `div role="button"` that open a modal pre-filtered by status (line 65), so a count is also a navigation control. See section 11 for the keyboard bug.

**Better direction:** lead with "N/M lifts open" (and terrain %, section 10) as the primary figure. Show a single proportional bar or a short secondary line for scheduled and on-hold. Use consistent slots across resorts so the comparison list lines up. Make the whole row open the lift list.

## 8. Full page reload on resort switch

- Production picker: `public/header-actions.js:253-274`. Selecting a resort writes a `resortKey` cookie (260) and a `localStorage` key (263), then runs `window.location.href = url.toString()` (272), which is a full reload. The page then repaints the skeleton and refetches everything.
- Dev picker does the same through `window.location.replace` (`public/app.js:1687-1722`). The comment at 1718-1720 says why: the server injects `RESORT_UI_CONFIG` and other `window` globals per resort into the HTML, so the client cannot switch resort without a new document.
- The picker is one resort at a time ("More resorts", `header-actions.js:300-303`), the opposite of the v1 home (morning-of cross-resort comparison).

**Better direction:** resort config is data (a bundled or fetched JSON per resort), not server-injected globals. Switching resorts is client-side navigation with cached data. The home screen shows every favorite resort at once, so "switching" is mostly scrolling.

## 9. No auto-refresh and no global "updated at"

- `loadStatus()` runs once on page load (`public/app.js:1954`). The only other callers are dev dropdowns (1829, 1907). There is no `setInterval`, `visibilitychange` or focus refetch in `public/app.js`, `public/header-actions.js`, `public/sw.js` or `src/helpers/**`. The only interval clears a camera cache key and does not refetch (`app.js:1418-1425`).
- A tab left open overnight shows yesterday's lifts with no warning. The cache paths (`app.js:1106-1133`) render stale snapshots first, also without a visible age.
- Freshness is scattered inside modals: "Last updated" in the lifts modal (`src/helpers/ui-tiles/lifts.ts:635-646`) and the operations modal (`operations.ts:891-894`), "Updated …" in commute (`commute.ts:390`), "Using cached data from …" in the forecast (`forecast-detail.ts:229`, `elevation-forecast.ts:574`), and an as-of line in recent snow (`recent-snow-modal.ts:179`). The home screen has none. The per-source timestamp renderer `renderSourceSection` (`src/helpers/ui-helper.ts:412-450`) has no caller.

**Better direction:** one global "Updated 6:42 AM" line on the home screen, plus a per-source age wherever a value can be stale. Refetch on app foreground, on pull-to-refresh, and on a sensible interval while visible. Show stale data clearly marked rather than blank.

## 10. Terrain % is in the data, not in the UI

- `SourceCheck` and `ResortStatus` carry `trailsOpen`, `trailsTotal` and `terrainPercent` (`src/core/types.ts:117-119, 157-159`).
- Providers populate them: Stevens `src/resorts/stevens/providers/resort-status.ts:339-379`, Crystal `src/resorts/crystal/providers/resort-status.ts:83-110`, Summit `src/resorts/summit-snoqualmie/providers/resort-status.ts:33`, White Pass `src/resorts/white-pass/providers/resort-status.ts:94`. The AI summary prompt uses them too (`src/services/ai-summary/ai-summary-prompt.ts:240`).
- The frontend uses none of them: 0 references to `terrainPercent`, `trailsOpen` or `trailsTotal` in `src/helpers/**` or `public/app.js`. The only place the number appears is inside the free-text `status` string ("Lifts 5/10, Trails 30/60, Terrain 50%", `stevens/providers/resort-status.ts:361-365`), and the renderer that would print that string (`renderSourceSection`) is never called.

**Better direction:** terrain % (with trails N/M) is a first-class metric on every resort row in the comparison view, next to lifts open and new snow. It is the most decision-relevant number for "where do I go today?".

## 11. Accessibility bugs

| # | Bug | Evidence | Fix in app |
|---|---|---|---|
| a | Lift pills are `div role="button" tabindex="0"` with a **click-only** listener, so Enter and Space do nothing | markup `src/helpers/ui-tiles/at-glance-lifts.ts:65`; binding `public/app.js:533-557` (only `click`) | Use real `Pressable` or button roles. Native handles activation. |
| b | Resort picker options are `<li role="option">` with no `tabindex` and no key handler, so a keyboard user cannot choose a resort | `public/header-actions.js:212-226, 253-275` | Use a native list or picker with focusable rows |
| c | The picker's "focus first" targets `button, a, [tabindex]`. In the picker that is `.sheet-cancel`, which is `display:none` on desktop, so focus stays on the trigger. The comment says "Trap focus" but there is no trap. The popover has no `role="dialog"` and the trigger has no `aria-expanded` or `aria-haspopup`. | `header-actions.js:105-107, 78-95, 300`; `src/styles/components/_site-header.scss:317-319` | Use a modal sheet with real focus management |
| d | **Focus-return bug.** In the Escape handler, `closeAllPopovers()` (356) sets `openPopover = null` (line 65) **before** line 359 reads `openPopover === "settings"`. The ternary is therefore always false, so focus always returns to `#btn-more-resorts`, even when the Settings (gear) popover was open. | `public/header-actions.js:354-363` (bug lines 356 and 358-361) | Capture the trigger before closing, or store a trigger ref |
| e | Two `role="tablist"` widgets with no arrow-key navigation, no roving `tabindex`, no `aria-controls` and no `role="tabpanel"`. The repo has no `ArrowLeft` or `ArrowRight` handler at all. | Advisor day tabs `src/helpers/ui-advisor/advisor-tile-renderer.ts:293-313` (activation 194-208); elevation tabs `src/helpers/ui-tiles/elevation-forecast.ts:580, 593` (Enter/Space only, `public/app.js:984-990`) | Use a segmented control with platform semantics |
| f | Lifts modal sort options are `div role="option"` with no tabindex. The shared dropdown only handles Escape. | `src/helpers/ui-tiles/lifts.ts:521-533`; `src/helpers/ui-modal/ui-modal-filters.ts:117-123` | Use an action sheet or menu |
| g | Expandable tile headers are plain `div`s with click handlers: no role, tabindex or `aria-expanded` | `src/helpers/ui-tiles/alerts.ts:290`, `ui-tiles/cameras.ts:212`, `forecast-detail.ts:257`, `elevation-forecast.ts:659`; handlers `public/app.js:394-434` | Use a disclosure button with expanded state |
| h | Accessible name does not match visible label on all tile CTAs | section 5 | Make the name start with the visible text |
| i | Undefined CSS custom properties (below) | grep of every `var(--x)` against every `--x:` definition | Typed tokens, so undefined is a compile error |

Undefined custom properties (used, never defined in `src/styles`, `src/resorts` or set from JS):

| Var | Uses | Effect |
|---|---|---|
| `--color-text-tertiary` | `_at-glance.scss:839, 893, 899, 924` (no fallback); `_skeleton.scss:72, 112` (fallback `#999`) | `.signal-seg-unknown` loses its dashed border, because an invalid `border` shorthand resets to none. Unknown advisor segments therefore render as nothing. `.signal-seg-filled` gets no background. Labels inherit color by accident. |
| `--radius-pill` | `_reddit-reports.scss:111, 335, 358` | Reddit clear button, signal chips and meta pills render square (radius becomes 0) |
| `--color-border` | `_modal-grid.scss:71, 226, 246`; `_lifts-modal.scss:118` (others have it only as a fallback) | Missing borders in lifts and operations grids |
| `--color-border-medium` | `_reddit-reports.scss:123, 221`; `_modal.scss:823` | Hover border change is a no-op |
| `--color-surface` | `_lifts-modal.scss:120, 234` (141 has fallback) | Transparent backgrounds |
| `--text-secondary` | `_elevation-forecast.scss:737` (fallback `#6b7280`) | Bypasses the theme |

Hard-coded focus color `#3b82f6` on lift pills (`_lift-status-modal.scss:47-50`) ignores both the focus mixin and the resort theme.

## 12. Stale DESIGN.md

`DESIGN.md` describes the original single-resort, single-question v0. Concrete mismatches:

| DESIGN.md claim | Reality |
|---|---|
| Title "Is Stevens Pass Open" and a Browser → Express → WSDOT + Stevens scraper diagram (1, 17-52) | Multi-resort: 5 resort packages in `src/resorts/` (crystal, mt-baker, stevens, summit-snoqualmie, white-pass), a resort picker (`public/header-actions.js:202-285`), and NOAA, Reddit, advisor and commute fetchers (`src/fetchers/*`) |
| Status colors: CLOSED red `#e53e3e`, OPEN green `#38a169`, OPEN_NO_SNOW yellow `#d69e2e`, UNKNOWN gray `#718096` (122-126) | CLOSED `#a95353`, OPEN blue `#5284f0` (with a brand gradient background), OPEN_NO_SNOW uses the CLOSED red, UNKNOWN lavender `#c294f3` (`_variables.scss:13-22`, `_body.scss:6-33`). `ROAD_PARTIAL_RESORT_OPEN` (`src/core/types.ts:16`) and `SEASON_OVER` (`_seasonal-closure.scss:13`) are not documented. |
| "Manual refresh button; auto-refresh every 5 minutes; shows last checked timestamps" (128-131) | No refresh button is rendered (`.refresh-btn` CSS exists only at `_animations.scss:5-26`). No auto-refresh (section 9). No global timestamp. |
| "Single Purpose: One question, one answer" (116) | 6 at-a-glance tiles, a utility row, around 10 modal types (`public/app.js:577+`), advisor, forecast, cameras, Reddit |
| "Fast Loading: Minimal assets, inline CSS" (119) | External `/styles.css`, Google Fonts (`public/index.html:50-56`), a 14,357-line `ui-helper.js` bundle and a 1,957-line `app.js`, plus GA (`index.html:5-17`) |
| "Accessible: Semantic HTML, proper contrast" (120) | See section 11 |
| Limitations: "No forecasting or predictions", "No third-party data sources", "No user accounts or personalization" (172-176) | NOAA 7-day forecast, an advisor that predicts stay or go, Reddit; unit preference and resort cookie personalization |
| File structure `src/types.ts`, `resolver.ts`, `status-service.ts`, `server.ts`, `fetchers/wsdot.ts`, `fetchers/stevens-pass.ts`, `.eslintrc.json` (195-213) | `src/core/{types,resolver,status-service,server}.ts`, `src/fetchers/{road,resort,forecast,...}/`, `src/helpers/**`, `src/styles/**`; `eslint.config.js` (no `.eslintrc.json`) |
| "Node.js 18.x" (142) | `package.json:24-27` engines `node 24.x`, `npm 11.x` |
| Font and theming not mentioned | Plus Jakarta Sans (`_variables.scss:148-153`), per-resort theme tokens (`src/resorts/*/style/theme.scss`) |

**Better direction:** treat `DESIGN.md` as historical and do not use it as a spec. The app's design source of truth is the new token file plus `05`-`07` in this folder.

## 13. Dead and empty CSS

Empty or placeholder files:
- `src/styles/abstracts/_functions.scss` is 0 bytes but still `@use`d (`src/styles/main.scss:8`).
- `src/styles/utilities/_colors.scss` and `_spacing.scss` contain only comments ("Currently no … utilities needed").
- `src/styles/utilities/_helpers.scss` has only `.hidden`, which is live (`public/index.html:76`).

Dead selectors (verified: no emitter in `src/helpers/**`, `public/app.js`, `public/header-actions.js`, `public/*.html`, resort TS, and 0 hits in the built `public/ui-helper.js`):

| Selector(s) | Where |
|---|---|
| `.temp-cold-1..5`, `.temp-neutral`, `.temp-warm-1..5` | `src/styles/components/_elevation-forecast.scss:911-965`. The forecast uses inline `tempColorCelsius()` (`src/helpers/unit-converter.ts:43`, `elevation-forecast.ts:348-355`), so this is a stale copy of the D9 palette, not D9 itself. |
| `.noaa-forecast-card*`, `.noaa-station-forecast-*`, `.noaa-current-*`, `.noaa-detailed-forecast-*`, `.elevation-forecast-table/-day*/-row/-nav/...` | `_elevation-forecast.scss:24+, 312+, 1066+, 1144+` (about 60 selectors, the largest dead block) |
| `.lift-status-modal*` (whole old modal, including its `::backdrop` blur) | `_lift-status-modal.scss:92-245` (to end of file) |
| `.lift-status-total` | `_lift-status-modal.scss:54-57` |
| `.at-glance-actions`, `.at-glance-modal-btn` | `_at-glance.scss:1067-1100` |
| `.at-glance-freezing-*` | `_at-glance.scss:171, 354-390` |
| `.recent-snow-hero-now*`, `.recent-snow-timeline*` | `_modal.scss:291-357, 467-520, 648-655` |
| `.refresh-btn` | `src/styles/base/_animations.scss:5-26` |
| `.sources-grid`, `.source-status-pill`, `.source-resort-facts`, `.lift-operating*` | `_sources.scss:11+, 112+` |
| `.details-facts-grid`, `.details-fact*` | `_details-tile.scss:139+` |
| `.camera-health*` | `_road-cameras.scss:163+` |
| `.resort-header__info` | `_header.scss:121-140` |

Correction to the brief: `src/styles/components/_temperature-bands.scss` is **not dead**. `UnitConverter.formatTemperature()` wraps temperatures in `temp-band-T0..T5` spans by default (`src/helpers/unit-converter.ts:145-148, 283-307`). Callers include the at-a-glance weather tile (`ui-tiles/at-glance-weather.ts:56`), `ui-weather/index.ts:140` and `ui-formatting/formatting-helpers.ts:224`. It is a separate six-band text-color scheme next to the D9 forecast palette (T1 to T3 are all `#3a7bc8`, lines 14-26). That makes two temperature color systems, and the app should have only the D9 one.

Token hygiene:
- "Dark" and "darker" variants equal the base (`--color-open*` all `#5284f0`, `--color-closed*` all `#a95353`, `--color-unknown*`), so the ramps are fake (`_variables.scss:13-22`).
- Stray `;;` at `_variables.scss:18-19`.

## 14. Other significant issues

- **Radii drift.** Tokens 4/6/8/10/20px plus literals 1, 2, 2.5, 3, 14, 16, 999px and `50%` (`_skeleton.scss:51` 14px, `_seasonal-closure.scss:20` 16px and 144 14px, `_lift-status-modal.scss:119` 14px, `_site-header.scss:264` 14px top, `_lifts-modal.scss:119` 999px), plus the undefined `--radius-pill`.
- **Shadows drift.** 36 `box-shadow` declarations with 15+ distinct values. About half bypass the `--shadow-*` tokens: `0 2px 8px rgba(0,0,0,.1)` is written out at `_elevation-forecast.scss:1149` and `_resort-forecast.scss:37` even though it equals `--shadow-md`; `_sources.scss:120, 266`; `0 -4px 24px` on the sheet; and the purple hover glow.
- **Too many gradients.** 25 gradient declarations:
  - full-page body gradients (`_body.scss:8, 17, 38`)
  - two header gradients that duplicate each other (`_header.scss:20`, `_site-header.scss:16`) plus a photo scrim per resort (`src/resorts/*/style/theme.scss:53-57`)
  - 135deg tinted "wash" gradients on cards (`_modal.scss:294, 414, 741`, `_resort-notices.scss:88, 93`) and a radial glow (`_modal.scss:307`)
  - bar fills (`_modal.scss:504, 510`)
  - The forecast's own gradients are D9 and excluded.
- **Status colors are not semantic.** Open is blue, the same as the brand. "Restrictions" is brown `#844f00`. Lift "not operating" is pink `#ef9191` (`_variables.scss:24-34`). There is no green or neutral and the status colors are not documented.
- **Centered everything.** `.container { text-align: center }` (`_container.scss:13`), and tiles use `align-items: center; text-align: center` (`_at-glance.scss:88-93`). Numbers do not align across tiles, so values cannot be scanned in a column.
- **Grid reflow hacks.** A 6-column grid with `nth-child(3n+1)` and `(3n+2)` remainder rules so incomplete rows do not look broken (`_at-glance.scss:40-81`). The layout is a grid of identical tiles rather than an ordered list by importance.
- **Decorative full-screen weather FX.** Animated snow and rain overlays cover the page whenever today's forecast has snow or rain (`_body.scss:49-123, 129-235`; `src/helpers/ui-weather/snow-effect.ts`, `rain-effect.ts`). Reduced-motion is respected (`_body.scss:261`), but the effect is decoration on a utility screen.
- **Unescaped HTML in the picker.** `resort.name` and `resort.region` are concatenated into `innerHTML` (`public/header-actions.js:221, 224`). That is not a UI pattern to port, but React's default escaping must not be bypassed for these fields.

---

## Generic AI-UI tells to avoid (for Impeccable)

| Tell | Evidence on this site | Instead |
|---|---|---|
| Purple-blue gradient (`#667eea` → `#764ba2`) and indigo accents | Section 2: tokens, focus rings, card washes | Brand-derived or neutral palette; no purple |
| Glass cards (`backdrop-filter`, 95% white over a gradient) | Section 1: `.container`, seasonal glass, terms header | Opaque surfaces, a single level |
| Card inside card inside card | Section 1: body → container → panel → tile → button | Flat list with dividers and spacing |
| Emoji as headings and icons | Section 4: [multiple musical notes emoji] modal title, [heart emoji] footer, [large red circle emoji][large blue circle emoji][large yellow circle emoji] status strings, emoji weather icons | One custom icon set and plain words |
| Uniform rounded cards with drop shadows | `.at-glance-cell` and `card()` mixin (`_mixins.scss:69-81`) used for every tile; 15+ shadow values | Vary density by importance; shadows only for elevation that means something (sheets) |
| Grid of identical tiles, each with a CTA | Section 5; `_at-glance.scss:40-81` | Ranked list; whole row tappable |
| Centered everything | Section 14 | Left-aligned text, right-aligned or tabular numbers |
| Tiny uppercase tracked grey labels | `.at-glance-label` 8.8px uppercase 0.08em (`_at-glance.scss:135-157`) | Sentence-case labels at 12pt or more |
| Full-bleed status color wash | Sections 3 and 14: whole page red, lavender or blue by status | Status as a labeled element on each resort row |
| Soft tinted 135deg gradient "washes" on cards | `_modal.scss:294, 414, 741`; `_resort-notices.scss:88, 93` | Flat fills; color only where it carries meaning |
| Gratuitous ambient animation | Snow and rain overlays (section 14) | Motion only for state change and feedback |
| Gradient text | Not present on this site; keep it that way | Solid text |
| Generic icon soup (gear, chevron, clock on everything) | An icon on every utility button and the gear and chevron header buttons (`cameras.ts:163-192`, `header-actions.js:16-26`) | Icons only where they speed recognition (weather, lift status) |

---

## Carry into the app

Do carry:
1. Per-resort brand tokens as data (`src/resorts/*/style/theme.scss`: header colors, accent, theme color). Port them as a typed token object, not CSS.
2. The D9 forecast heat palette and blended gradients exactly as specified in `06-snow-forecast-spec.md`, and only that one temperature color system.
3. The existing custom SVG icons (`src/helpers/ui-icons/ui-svg-helper.ts`) as a starting icon set, minus any emoji paths.
4. Reduced-motion awareness (already in `_body.scss:261`, `snow-effect.ts:46`).
5. Data the site already has but hides: `terrainPercent`, `trailsOpen/Total`, `liftsTotal`, and per-source timestamps.

Do not carry:
1. Purple or indigo anywhere, including focus rings.
2. Glass, `backdrop-filter`, or more than one surface level.
3. Full-page status color washes, including the lavender UNKNOWN state.
4. Emoji in UI text, and the API `messages` strings as-is.
5. A CTA button per tile, or aria-labels that differ from visible text.
6. Any text under 12pt, or a type scale with 14 near-identical steps.
7. Equal-weight lift pills without an "N/M open" headline.
8. Full reloads or server-injected globals for switching resort.
9. "Load once" data. The app needs foreground, pull and interval refresh plus a global "Updated" line.
10. Custom ARIA widgets. Use native controls (Pressable, segmented control, sheet, menu) so keyboard, VoiceOver and TalkBack work by default. Add a CI check so undefined tokens fail the build.
11. `DESIGN.md` as a reference. It is historical.
12. Dead selectors and their ideas: the old lift modal, NOAA cards, the refresh button, and the `temp-cold/warm` duplicate palette.
