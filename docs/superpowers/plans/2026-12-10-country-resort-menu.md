# Country Resort Menu Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the "More resorts" menu on resortstatus.com as an accessible, keyboard-operable disclosure of resort links grouped by country (inline-SVG flag plus name, visitor country first, headings only with 2+ launched countries), with typed `country`/`region` on every resort config, the header subtitle contrast fix, and dev-only testing controls.

**Architecture:** Typed `country` and `region` live on `ResortConfig` and flow through `getResortPickerEntries()` into `window.HOST_POLICY.resorts`. A pure, bundled grouping function (`groupResortPickerEntries`) and a pure, escaping markup builder feed `public/header-actions.js`, which only handles DOM events, focus and the `<dialog>` sheet. The visitor country is derived by one shared function (`getLocaleRegion`) that the unit default also uses; a dev-only override feeds both, and never writes the saved unit choice.

**Tech Stack:** TypeScript (ts-node tests via `scripts/run-tests.ts`), plain browser JS in `public/`, SCSS, the UI helper browser bundle (`scripts/build-ui-helper-browser.js`), `jsdom` as a dev-only dependency for DOM tests (owner decision D1 below).

**Spec:** `/Users/matheusgoncalves/CODE/GIT/resort-status/docs/superpowers/specs/2026-12-09-country-flags-and-resort-menu.md` (owner decisions at the top override its sections 1 and 6). Rulings: `/Users/matheusgoncalves/CODE/GIT/is-stevens-open/.superpowers/sdd/2026-12-10-localhost-flawless/rulings.md` ("Global" and "Plan D"). Findings: `.../validation-wa-report.md` I9 and M2. Code repo: `/Users/matheusgoncalves/CODE/GIT/is-stevens-open`, branch `fix/vail-page-feed`.

## Global Constraints

- No deploys or external account actions. Commits only when the owner asks; each task's commit step is for the executor once authorised. Never read `.env` or `.claude/settings.local.json`.
- Localhost gate (Task 9): exact build on :3001, curl + Chrome + server log, every click, both units, desktop and 390px mobile.
- Every behaviour change has a positive, a negative and an edge test. New test files are registered in `scripts/run-tests.ts`. New browser modules are registered in `scripts/build-ui-helper-browser.js` (`tests/ui-bundle-integrity.test.ts` must pass).
- Reuse existing helpers and registries: `getResortConfig`, `getAllowedResortKeysForRuntime`, `UIHelper` bundle, `ui-svg-helper`, `focus-outline` mixin. No duplicated locale logic.
- Heading wording is "United States" and "Canada" from a fixed English map (not "USA", no `Intl.DisplayNames`).
- Flags: small inline SVG followed by the country name, `aria-hidden="true"`, no alt text, no emoji anywhere (copy rule `docs/website/07-copy-and-tone.md:36`). Header gets no flag.
- Headings (and flags) render only when 2 or more countries are launched. With one country (prod today) the menu looks unchanged apart from the a11y fixes.
- Keep current resort subtitles as the row's second line.
- Prod HTML/behaviour: no "Canada" group while `whistler-blackcomb` is unlaunched (`UNLAUNCHED_RESORT_KEYS`). Headings derive from the filtered picker entries, never from all configs.
- Group order: visitor's locale country first (same `Intl.Locale(...).region` source as units); then resort count descending, ties alphabetical by country name; unknown or unlaunched visitor country means United States first. Inside a group: alphabetical by `name`.
- Visitor-country override: dev/test-mode only, absent from the DOM and ignored outside dev (even with stale storage), never writes `unitPreference`. Saved unit choice and `?units=` keep precedence.
- Accessibility: disclosure pattern (button with `aria-expanded` and `aria-controls`, panel `<nav aria-label="Resorts">`, `<h2>` per group, `<ul aria-labelledby>` of `<a href>`); current resort has a check glyph plus `aria-current="page"`; rows at least 48px tall; Escape closes and returns focus to the trigger; mobile sheet is `<dialog>.showModal()`; keep the `prefers-reduced-motion` guard.
- Names and regions are never concatenated into `innerHTML`; use the escaping builder or `textContent`.
- Header subtitle must reach at least 4.5:1 (drop the double alpha: `opacity:.7` together with `rgba(255,255,255,.7)`).
- WA output is byte-identical otherwise.

## Decisions for the owner (defaults used by this plan)

- D1: add `jsdom` as a devDependency for DOM tests of `header-actions.js`. Fallback if refused: replace Task 6's jsdom tests with a vm stub test of the pure key-handler plus the Chrome checks in Task 9.
- D2: dev override is stored in `localStorage["devVisitorCountry"]` (`"US"`, `"CA"`, or absent for Auto) and applied on page reload.
- D3: the second line under each heading-less single-country row stays the existing subtitle.

## Review Focus

1. Hidden Whistler with a stale `HOST_POLICY` or `?hostMode`: no Canada heading, no flag, no empty group (Tasks 2, 4).
2. Visitor locale not launched (de-DE, `fr`, empty `navigator.languages`, invalid tag): United States first, no throw (Tasks 3, 4).
3. Resort names or regions with `<`, `&`, quotes (a future "O'Brien's" or `<script>`): rendered as text in menu, dev select and optgroup (Tasks 5, 6, 8).
4. Keyboard: open with Enter/Space, focus lands on current resort link, Tab leaves and closes, Escape returns focus to the trigger, second activation toggles closed, outside click does not steal focus, mobile dialog traps focus and Escape closes it (Task 6).
5. Dev override persistence: switching Visitor country twice leaves a saved `unitPreference` untouched; setting a stale `devVisitorCountry` in a non-test-mode page changes nothing (Tasks 3, 8).

## File Structure

- Modify `src/core/resorts/types/index.ts`: `CountryCode`, `ResortRegion`, `COUNTRY_NAMES`, required `country` and `region` on `ResortConfig`.
- Modify `src/resorts/{stevens,crystal,summit-snoqualmie,white-pass,mt-baker,whistler-blackcomb}/config/resort-config.ts`: set the two fields.
- Modify `src/core/host-policy.ts`: extended `ResortPickerEntry`.
- Modify `src/core/server.ts` (`/api/v2/resorts`, ~677): add `country` and `region` to each item.
- Create `src/helpers/visitor-country.ts`: `getLocaleRegion`, `resolveVisitorCountry`, `getDevVisitorCountryOverride`.
- Modify `src/helpers/unit-preference.ts`: reuse `getLocaleRegion`; accept the dev override for the first-time default only.
- Create `src/helpers/ui-page/resort-picker-groups.ts`: pure grouping.
- Create `src/helpers/ui-page/resort-menu-markup.ts`: pure escaping markup builder.
- Modify `src/helpers/ui-icons/ui-svg-helper.ts` (+ export in `src/helpers/ui-helper.ts`): `getCountryFlagIcon`.
- Modify `scripts/build-ui-helper-browser.js`, `scripts/run-tests.ts`.
- Modify `public/header-actions.js`, `public/app.js` (dev controls ~1600-1830).
- Modify `src/styles/components/_site-header.scss` (415-470 and touch target), `_header.scss` (110-119).
- Tests (new): `tests/resort-config-country.test.ts`, `tests/visitor-country.test.ts`, `tests/resort-picker-groups.test.ts`, `tests/resort-menu-markup.test.ts`, `tests/header-menu-dom.test.ts`, `tests/dev-visitor-country-controls.test.ts`, `tests/header-subtitle-contrast.test.ts`. Extend `tests/resort-context-resolver.test.ts` and `tests/unit-preference-locale.test.ts`.

---

### Task 1: Typed country and region on every resort config

**Files:**
- Modify: `src/core/resorts/types/index.ts` (near `ResortConfig`, ~141-164)
- Modify: the six `src/resorts/*/config/resort-config.ts`
- Test: `tests/resort-config-country.test.ts` (new, register in `scripts/run-tests.ts`)

**Interfaces:**
- Produces: `export type CountryCode = "US" | "CA";` `export type ResortRegion = { code: string; name: string };` `export const COUNTRY_NAMES: Record<CountryCode, string> = { US: "United States", CA: "Canada" };` `export function isCountryCode(v: unknown): v is CountryCode;` and required `country: CountryCode; region: ResortRegion;` on `ResortConfig`.

- [ ] **Step 1: Write the failing test.** `testEveryConfigHasCountryAndRegion`: for each `ALL_RESORT_KEYS`, `getResortConfig(key)` has `isCountryCode(country)` and `region.code` matching `/^[A-Z]{2,3}$/` and a non-empty `region.name`. `testExpectedValues`: the five WA keys are `US`/`WA`/"Washington"; `whistler-blackcomb` is `CA`/`BC`/"British Columbia". Negative `testIsCountryCodeRejects`: `isCountryCode("USA")`, `("us")`, `(undefined)`, `("")` all false. Edge `testCountryNamesCoverCodes`: `COUNTRY_NAMES.US === "United States"`, `COUNTRY_NAMES.CA === "Canada"`, and every launched config country is a key of `COUNTRY_NAMES`.
- [ ] **Step 2: Run** `npx ts-node tests/resort-config-country.test.ts`. Expected: FAIL (missing exports).
- [ ] **Step 3: Implement** the types, map and guard in `types/index.ts`; make the two config fields required so `tsc` forces all six configs; fill each config with ISO 3166-2 suffix codes.
- [ ] **Step 4: Run** the test, then `npx tsc --noEmit`. Expected: PASS, no type errors.
- [ ] **Step 5: Commit** `feat: typed country and region on resort configs`.

### Task 2: Picker payload carries country and region, gating preserved

**Files:**
- Modify: `src/core/host-policy.ts` (`ResortPickerEntry`, `getResortPickerEntries`, 40-96)
- Modify: `src/core/server.ts` (`/api/v2/resorts` map)
- Test: extend `tests/resort-context-resolver.test.ts` (near line 125)

**Interfaces:**
- Consumes: Task 1 types.
- Produces: `type ResortPickerEntry = { key: ResortKey; name: string; region: string; country: CountryCode; countryName: string; regionName: string };` (`region` stays the subtitle string.) `/api/v2/resorts` items gain `country: CountryCode` and `region: { code; name }`.

- [ ] **Step 1: Write failing tests.** Positive `testPickerEntriesHaveCountryFields`: with `ALLOWED_RESORT_KEYS=""`, every entry has `country === "US"`, `countryName === "United States"`, `regionName === "Washington"`. Positive `testExplicitAllowListYieldsTwoCountries`: `ALLOWED_RESORT_KEYS` listing the five WA keys plus `whistler-blackcomb` yields `new Set(entries.map(e=>e.country)).size === 2` and the Whistler entry has `countryName === "Canada"`. Negative: extend the existing empty-allow-list test to assert no entry has `country === "CA"`. Edge: invalid-only allow list still yields zero `CA` entries. Add an `/api/v2/resorts` payload test mirroring existing server-test style (or call the mapping helper if extracted) asserting `country` and `region.code` for Whistler when enabled and absence when not.
- [ ] **Step 2: Run** `npx ts-node tests/resort-context-resolver.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the extended entry built from `config.country`, `COUNTRY_NAMES[config.country]`, `config.region.name`; keep `getAllowedResortKeysForRuntime()` filtering exactly as is. Add the two fields in `/api/v2/resorts`.
- [ ] **Step 4: Run** the test file. Expected: PASS.
- [ ] **Step 5: Commit** `feat: country fields in picker entries and resorts api`.

### Task 3: Visitor country resolution and dev override (unit default reuses it)

**Files:**
- Create: `src/helpers/visitor-country.ts`
- Modify: `src/helpers/unit-preference.ts` (19-34, 56-70)
- Modify: `scripts/build-ui-helper-browser.js` (register `visitor-country` before `unit-preference`), `src/helpers/ui-helper.ts` (export)
- Test: `tests/visitor-country.test.ts` (new); extend `tests/unit-preference-locale.test.ts`

**Interfaces:**
- Produces:
  - `getLocaleRegion(locales: readonly string[] | undefined): string | undefined` (first tag with a region; invalid tags skipped).
  - `resolveVisitorCountry(locales: readonly string[] | undefined, launched: readonly CountryCode[], override?: CountryCode | null): CountryCode | undefined` (override wins when launched; else locale region if launched; else `"US"` if launched; else `undefined`).
  - `getDevVisitorCountryOverride(): CountryCode | null` (reads `localStorage["devVisitorCountry"]` only when `<meta name="test-mode-enabled" content="true">` exists; else `null`).
  - `getDefaultUnitSystemForLocales(locales, regionOverride?: CountryCode | null): UnitSystem` (override replaces the locale region for the first-time default only).
- Consumes: `isCountryCode` from Task 1.

- [ ] **Step 1: Write failing tests.** Positive: `getLocaleRegion(["en-CA"]) === "CA"`; `resolveVisitorCountry(["en-CA"], ["US","CA"]) === "CA"`; override `"CA"` with `["en-US"]` gives `"CA"` and unit default `"metric"`; override `"US"` with `["en-CA"]` gives `"imperial"`. Negative: `["en-US"]` gives `"US"`; `["de-DE"]`, `["fr"]`, `[]`, `undefined`, `["not a tag"]` all resolve to `"US"` with no throw; override `"CA"` when only `["US"]` launched resolves to `"US"` (never a ghost group); `getDevVisitorCountryOverride()` returns `null` when the meta tag is absent or `content="false"` even with `devVisitorCountry="CA"` stored; a garbage stored value (`"ZZ"`) returns `null`. Edge: `["not a tag","en-CA"]` gives `"CA"`; only `["CA"]` launched and `en-US` locale resolves to `"CA"` (fallback to the launched one); all existing `unit-preference-locale` cases still pass unchanged; `getDefaultUnitSystemForLocales(["en-CA"], null)` equals the no-override result. Browser-sandbox test (reuse `loadBrowser` in `unit-preference-locale.test.ts`): with override `CA`, stored `unitPreference="imperial"` still returns `imperial`; `?units=metric` still wins; after calling the override reader repeatedly, `storage.get("unitPreference")` is unchanged (never written).
- [ ] **Step 2: Run** both test files. Expected: FAIL.
- [ ] **Step 3: Implement** the module; have `getDefaultUnitSystemForLocales` call `getLocaleRegion` (behaviour identical when `regionOverride` is null); have `getUnitPreference` pass `getDevVisitorCountryOverride()` only in the final default branch. Register in the bundle map and `UIHelper` exports.
- [ ] **Step 4: Run** both tests plus `npm run build:light && npx ts-node tests/ui-bundle-integrity.test.ts`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: shared visitor country resolution with dev override`.

### Task 4: Pure grouping function

**Files:**
- Create: `src/helpers/ui-page/resort-picker-groups.ts`
- Modify: `scripts/build-ui-helper-browser.js` (register `ui-page/resort-picker-groups`), `src/helpers/ui-helper.ts` (export `groupResortPickerEntries`)
- Test: `tests/resort-picker-groups.test.ts` (new)

**Interfaces:**
- Consumes: `ResortPickerEntry` (Task 2), `COUNTRY_NAMES`, `CountryCode` (Task 1), `resolveVisitorCountry` (Task 3).
- Produces: `type ResortPickerGroup = { country: CountryCode; label: string; entries: ResortPickerEntry[] }`; `groupResortPickerEntries(entries: readonly ResortPickerEntry[], locales?: readonly string[], override?: CountryCode | null): { showHeadings: boolean; groups: ResortPickerGroup[] }`. Throws `Error("unknown country: <code>")` on an entry whose country is not in `COUNTRY_NAMES`.

- [ ] **Step 1: Write failing tests** with fixtures of five WA entries plus Whistler. Positive: US+CA gives `showHeadings: true`, two groups; locale `["en-CA"]` puts Canada first; `["en-US"]` puts US first; entries sorted by `name` inside a group; override `"CA"` with `["en-US"]` puts Canada first, override `null` keeps locale behaviour ("Auto"). Negative: five WA entries only gives `showHeadings: false`, one group; Whistler removed from entries gives no `CA` group and no empty group; entry with country `"FR"` throws. Edge: empty list gives `{showHeadings:false, groups:[]}`; one resort gives `showHeadings:false`; unknown locale (`["de-DE"]`, `[]`, `undefined`) puts US first; invalid tag skipped; only-CA entries with `en-US` locale gives one group, no headings; ties in count order alphabetically by label; input array not mutated.
- [ ] **Step 2: Run** `npx ts-node tests/resort-picker-groups.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `groupResortPickerEntries`: bucket by country, order visitor first then count desc then label asc, `showHeadings = groups.length >= 2`, sort entries with `localeCompare`.
- [ ] **Step 4: Run** the test and `npm run build:light && npx ts-node tests/ui-bundle-integrity.test.ts`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: pure resort picker grouping`.

### Task 5: Flag SVG and escaping menu markup builder

**Files:**
- Modify: `src/helpers/ui-icons/ui-svg-helper.ts` (near `getChevronIcon`, ~875), `src/helpers/ui-helper.ts`
- Create: `src/helpers/ui-page/resort-menu-markup.ts` (register in bundle)
- Test: `tests/resort-menu-markup.test.ts` (new)

**Interfaces:**
- Consumes: `groupResortPickerEntries` result (Task 4).
- Produces: `getCountryFlagIcon(country: CountryCode): string` (inline `<svg class="country-flag" aria-hidden="true" focusable="false" width="16" height="12" viewBox=...>` with a 1px hairline rect; unknown code returns `""`). `escapeHtml(s: string): string`. `buildResortMenuHtml(result: ReturnType<typeof groupResortPickerEntries>, activeKey: string, flagFor: (c: CountryCode) => string): string` returning `<nav id="resort-nav" aria-label="Resorts">` markup: single country gives one `<ul>` with no heading; multiple gives per group `<h2 id="grp-ca" class="resort-menu__heading">flag + label</h2><ul aria-labelledby="grp-ca">`; each `<li><a class="resort-picker-item" href="/?resortKey=KEY" data-resort-key="KEY">` with name and subtitle spans; active link has `aria-current="page"`, class `active` and a check glyph span `aria-hidden="true"`.

- [ ] **Step 1: Write failing tests.** Positive: two-country markup contains `<h2` with the flag `<svg` before the text "Canada", the svg has `aria-hidden="true"` and no `alt`/`<title>`; `href="/?resortKey=whistler-blackcomb"`; active row has `aria-current="page"` and the check. Negative: one-country markup has no `<h2`, no `<svg`, exactly one `<ul`; markup contains no emoji or regional-indicator code points (`/[\u{1F1E6}-\u{1F1FF}\u{1F300}-\u{1FAFF}]/u` does not match); `getCountryFlagIcon("FR" as never) === ""`. Edge: names `<img src=x onerror=1>`, `A & B`, `O'Brien "Peak"`, and a region with `</span>` appear only escaped (`&lt;`, `&amp;`, `&#39;`, `&quot;`) and never as raw tags; an `activeKey` matching nothing marks no row; empty groups give an empty `<nav>` without throwing; heading ids are unique and `aria-labelledby` matches them.
- [ ] **Step 2: Run** the test. Expected: FAIL.
- [ ] **Step 3: Implement** both functions. Flags are simple US (stripes plus canton) and Canada (red-white-red with a maple-leaf path) SVGs, white regions bounded by a 1px hairline.
- [ ] **Step 4: Run** the test plus bundle integrity. Expected: PASS.
- [ ] **Step 5: Commit** `feat: escaped resort menu markup and country flag svg`.

### Task 6: Disclosure menu behaviour in header-actions.js (I9 fix)

**Files:**
- Modify: `public/header-actions.js` (picker 197-280, trigger 295-298, Escape 350-356)
- Modify: `package.json` (devDependency `jsdom`, per D1)
- Test: `tests/header-menu-dom.test.ts` (new, register)

**Interfaces:**
- Consumes: `window.UIHelper.groupResortPickerEntries`, `buildResortMenuHtml`, `getCountryFlagIcon`, `getDevVisitorCountryOverride`, `navigator.languages` (Tasks 3-5).
- Produces (DOM contract): trigger `#btn-more-resorts` with `aria-expanded="false|true"`, `aria-controls="resort-nav"`, `aria-haspopup` absent; Settings button `#btn-settings` also gets `aria-expanded`. Desktop panel is `div.popover-card` containing the `nav`; mobile panel is `<dialog class="popover-sheet">` opened with `showModal()`, containing a "Cancel" button as last focusable element.

- [ ] **Step 1: Write failing jsdom tests** (load bundle plus `header-actions.js` into a window with `HOST_POLICY` fixtures). Positive: Enter and Space on the trigger open the menu, set `aria-expanded="true"`, focus the current resort link (or first link when none active); Escape closes, `aria-expanded="false"`, `document.activeElement` is the trigger; Tab order walks the links only (headings have no tabindex); second click closes; clicking a link writes the `resortKey` cookie and `devResortKey` storage, keeps `?resortKey` only when `dev` is in the URL (existing behaviour); with locale `en-CA` and US+CA entries the first heading is Canada; mobile (matchMedia max-width 640 true) opens a `dialog` with `open` and Escape closes it with focus returned. Negative: one-country policy renders no `<h2>` and no flag, markup otherwise equals today's rows; Whistler absent from `HOST_POLICY.resorts` gives no Canada heading; Escape with nothing open does not move focus; outside click closes without refocusing the trigger; opening Settings closes the menu and sets its `aria-expanded` correctly. Edge: a resort named `<img src=x onerror=window.__x=1>` creates no `img` element and `window.__x` stays undefined; unknown locale (`navigator.languages=[]`) lists US first; empty `resorts` array opens a panel with no links and no throw; Shift+Tab from the first link closes the panel and lands on the preceding header control; rapid open/close/open leaves exactly one panel and one backdrop in the DOM; dev override `CA` (test-mode meta present) reorders, and without the meta it does nothing.
- [ ] **Step 2: Run** `npx ts-node tests/header-menu-dom.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** in `header-actions.js`: replace `buildResortPickerHtml` with the bundled builder; state tracks the trigger element and passes it to the Escape handler (fixes the stale `openPopover` read: capture the id before `closeAllPopovers()`); set and reset `aria-expanded`; focus the active link on open; close when focus leaves the panel (focusout, relatedTarget outside); mobile uses `<dialog>` with `showModal()` and `close` event cleanup; drop `role="listbox"`/`option`; keep cookie and `localStorage` write on click while links carry real `href`.
- [ ] **Step 4: Run** the DOM test, then `npx ts-node scripts/run-tests.ts`. Expected: PASS.
- [ ] **Step 5: Commit** `fix: keyboard-operable resort disclosure menu`.

### Task 7: Menu styles, touch targets and header subtitle contrast

**Files:**
- Modify: `src/styles/components/_site-header.scss` (415-470; trigger `.header-action-btn` ~146)
- Modify: `src/styles/components/_header.scss` (110-119)
- Test: `tests/header-subtitle-contrast.test.ts` (new, register)

**Interfaces:**
- Consumes: classes from Task 5 (`resort-menu__heading`, `country-flag`, `resort-picker-item`, `.active`, check span).
- Produces: styles only; header subtitle selector `.resort-header__subtitle`.

- [ ] **Step 1: Write failing test.** Read `_header.scss`; positive: the `.resort-header__subtitle` block has no `opacity:` declaration. Compute contrast for the final subtitle colour (read from `_variables.scss` `--header-subtitle-color`) over the darkest-to-brightest assumed overlay stops (`#14263a` flat and white-ish `#d9e2ec` worst case): positive at least 4.5:1 on flat `#14263a`; negative: documents that the old `rgba(255,255,255,.7)` with opacity `.7` computed below 4.5:1 (guards regression); edge: reads the compiled `public/styles.css` (after `build:css`) and asserts `.resort-picker-item` has `min-height:48px` and `.header-action-btn--resorts` has `min-height:44px` (M2). The worst-case bright-photo value is verified in Task 9, not here.
- [ ] **Step 2: Run** the test. Expected: FAIL.
- [ ] **Step 3: Implement** styles: remove `opacity: .7` and raise subtitle alpha so flat-background contrast is at least 4.5:1 (target `rgba(255,255,255,.85)`); heading style (uppercase small label, muted colour at least 4.5:1 on `--color-bg-primary`, flag with 1px hairline, `gap` before the name, sticky in the mobile sheet, not interactive); rows `min-height: 48px`; check glyph beside the active row; `:focus-visible` uses `@include focus-outline`; `.header-action-btn--resorts` `min-height: 44px` (the 104x23 finding M2); keep `prefers-reduced-motion`; `dialog.popover-sheet` resets default dialog chrome and `::backdrop` replaces `.popover-backdrop`.
- [ ] **Step 4: Run** `npm run build:css && npx ts-node tests/header-subtitle-contrast.test.ts`. Expected: PASS.
- [ ] **Step 5: Commit** `fix: menu styles, 44px trigger, subtitle contrast`.

### Task 8: Dev testing controls (Visitor country, grouped Resort select)

**Files:**
- Modify: `public/app.js` (dev panel ~1600-1830: resort select population 1648-1667, new row beside `resortRow`)
- Test: `tests/dev-visitor-country-controls.test.ts` (new, register)

**Interfaces:**
- Consumes: `/api/v2/resorts` now with `country` (Task 2), `groupResortPickerEntries`, `COUNTRY_NAMES` labels (Tasks 3-4), `getDevVisitorCountryOverride` (Task 3).
- Produces: `<select id="dev-visitor-country-select">` with options `""` Auto (browser), `US` United States, `CA` Canada; `#dev-resort-select` containing one `<optgroup label="Canada|United States">` per country in the menu's order (same grouping function), labels text only, option values unchanged.

- [ ] **Step 1: Write failing tests** (jsdom, load `app.js` dev-panel initializer with `test-mode-enabled=true` and a stubbed `fetch`). Positive: control exists with the three options and Auto selected by default; choosing Canada writes `devVisitorCountry="CA"`, reloads, and the Resort select lists Canada's optgroup first; choosing Auto removes the key and restores browser behaviour; unit default for a fresh profile flips with the override (CA metric, US imperial). Negative: with the meta absent or `content="false"` the panel and the control are not rendered and a stored `devVisitorCountry` has no effect (no optgroups, no reorder); saved `unitPreference="imperial"` is unchanged after switching to Canada and back; the selected resort option is still selected inside its optgroup. Edge: single-country list renders a single optgroup without crashing (or a flat list when headings are off, matching the menu rule: assert the chosen behaviour and keep it identical to `showHeadings`); a resort name `<b>x</b>` appears as literal text in the option; empty or failed `/api/v2/resorts` leaves the select empty without throwing; no emoji flags appear in labels.
- [ ] **Step 2: Run** the test. Expected: FAIL.
- [ ] **Step 3: Implement** the control and grouped select using `textContent` and `document.createElement("optgroup")`; reuse `groupResortPickerEntries` through `window.UIHelper`; the new control only mounts inside the existing test-mode early-return guard; change handler stores or removes the key and reloads. Never call `setUnitPreference`.
- [ ] **Step 4: Run** the test and the full suite. Expected: PASS.
- [ ] **Step 5: Commit** `feat: dev visitor country override and grouped resort select`.

### Task 9: Localhost Gate

**Files:**
- Evidence only under `/Users/matheusgoncalves/CODE/GIT/is-stevens-open/.superpowers/sdd/2026-12-10-localhost-flawless/` (screenshots, notes). No code changes unless a defect is found (then a fix plus a regression test in the owning task's file).
- Read-only on `.env` (do not open it).

**Interfaces:**
- Consumes: everything above; exact branch build via `npm run build:light` and `npm test`, server on :3001.

- [ ] **Step 1: Build and start.** `npm run build` (build:light then tests) passes; start the server on :3001 with prod-like `ALLOWED_RESORT_KEYS` (five WA resorts) and note the log file.
- [ ] **Step 2: curl checks.** `curl -s localhost:3001/?resortKey=stevens-pass` shows `window.HOST_POLICY.resorts` with `country`/`countryName` and no `whistler-blackcomb`; `/api/v2/resorts` has no `CA`; `/health` ok; server log has no errors. Restart with Whistler in the allow list and with `?dev=1`; confirm Whistler appears with `country:"CA"`.
- [ ] **Step 3: One-country desktop (1280px) and mobile (390px).** Menu shows no headings or flags, rows look as before, current resort has check plus `aria-current`, trigger is at least 44px tall, subtitle contrast measured over the brightest photo region at least 4.5:1 (use computed-style plus screenshot sampling; if it fails, raise alpha and add the regression to Task 7's test).
- [ ] **Step 4: Two-country desktop and mobile.** Headings with flag then country name; en-CA locale puts Canada first (use browser language override or the dev control), en-US and an unknown locale put United States first; hidden Whistler produces no Canada heading; both units checked (`?units=metric`, `imperial`; first-time default flips with the override and a saved choice is untouched).
- [ ] **Step 5: Keyboard only.** Tab to More resorts, Enter or Space opens, focus on the current link, Tab and Shift+Tab move through links, Escape closes with focus on the trigger, Enter on a link navigates; mobile (390px) dialog traps focus, Cancel last, Escape closes. No mouse used; record each step.
- [ ] **Step 6: Screen reader name check via the accessibility tree** (Chrome DevTools `take_snapshot`): trigger "More resorts" expanded/collapsed; navigation "Resorts"; heading level 2 "Canada" with no flag name or "image" node; list with link names "Whistler Blackcomb, Coast Mountains of British Columbia" and current page state; gear button named "Settings" with expanded state. Optional VoiceOver pass if the owner is present.
- [ ] **Step 7: Dev controls.** On `?dev=1`: Visitor country select shows Auto/United States/Canada; Canada reorders the menu and the Resort select optgroups and sets the metric default for a fresh profile; Auto restores; saved unit choice persists across switches. On a non-dev URL and with test mode off: no panel, no control, stale `devVisitorCountry` ignored.
- [ ] **Step 8: Console and network** clean on all pages (no CSP violations, no missing module errors); record results and screenshots; list any defects with the task that owns the fix. Do not deploy.

---

## Self-Review

- **Spec coverage:** typed fields (T1); picker payload and gating (T2); locale-first order and shared region source, dev override of unit default (T3); grouping, headings only at 2+ countries (T4); inline-SVG flag, decorative, escaping (T5); disclosure, keyboard, focus return, dialog, I9 (T6); 48px rows, check, M2 touch target, subtitle contrast (T7); Visitor country control and optgroup Resort select (T8); Localhost Gate (T9). Rulings: "United States" wording, subtitles kept, I9 and contrast shipped here. Spec's filter input (about 12 resorts), option G headings and Expo SectionList are deferred (not triggered at 6 resorts).
- **Step scan:** every code step names a signature and file; test steps list assertions. No TBD.
- **Type consistency:** `CountryCode`, `ResortPickerEntry`, `groupResortPickerEntries(entries, locales?, override?)`, `buildResortMenuHtml(result, activeKey, flagFor)`, `getDevVisitorCountryOverride()` used consistently in T3-T8. Dev storage key `devVisitorCountry` is the same in T3 and T8.
- **Review Focus:** each of the five lines has tests in T2-T8 as noted.
- **Risks:** the `jsdom` dependency (D1); `public/app.js` dev panel is a large file loaded in the page, so T8 may need a small extracted initializer to be testable (keep it inside `app.js`, expose via a function the test can call). Header subtitle contrast over the bright photo is only provable in the browser (T9 step 3).
- **Proportion:** nine tasks, signatures and assertions only.
