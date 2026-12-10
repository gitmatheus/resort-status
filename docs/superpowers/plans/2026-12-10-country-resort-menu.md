# Country Resort Menu Implementation Plan

> **Status 2026-12-10: COMPLETE.** Plan D committed on `fix/vail-page-feed` (`223baf2`..`3a21cac`), gate-verified on localhost (ledger `is-stevens-open/.superpowers/sdd/2026-12-10-country-resort-menu/`). Final review folded into the whole-branch review (Ruling D8).

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the "More resorts" menu on resortstatus.com as an accessible, keyboard-operable disclosure of resort links grouped by country (inline-SVG flag plus name, visitor country first, headings only with 2+ launched countries), with typed `country`/`region` on every resort config, the header subtitle contrast fix, and dev-only testing controls.

**Architecture:** Typed `country` and `region` live on `ResortConfig` and flow through `getResortPickerEntries()` into `window.HOST_POLICY.resorts`. A pure, bundled grouping function (`groupResortPickerEntries`) and a pure, escaping markup builder feed `public/header-actions.js`, which only handles DOM events, focus and the `<dialog>` sheet. The visitor country is derived by one shared function (`getLocaleRegion`) that the unit default also uses; a dev-only override feeds both, and never writes the saved unit choice.

**Tech Stack:** TypeScript (ts-node tests via `scripts/run-tests.ts`), plain browser JS in `public/`, SCSS, the UI helper browser bundle (`scripts/build-ui-helper-browser.js`), no new dependencies (no `jsdom`): DOM behaviour is tested through a small seam in `header-actions.js` and the existing vm `FakeEl/FakeDoc` harness in `tests/p3b-whistler-accuracy.test.ts`, with layout, focus-trap and real-key checks in Chrome (Task 9).

**Spec:** `/Users/matheusgoncalves/CODE/GIT/resort-status/docs/superpowers/specs/2026-12-09-country-flags-and-resort-menu.md` (owner decisions at the top override its sections 1 and 6). Rulings: `/Users/matheusgoncalves/CODE/GIT/is-stevens-open/.superpowers/sdd/2026-12-10-localhost-flawless/rulings.md` ("Global" and "Plan D") and Rulings D1 to D4 in `/Users/matheusgoncalves/CODE/GIT/is-stevens-open/.superpowers/sdd/2026-12-10-country-resort-menu/progress.md`; pre-flight `.../2026-12-10-country-resort-menu/preflight.md`. Findings: `.../validation-wa-report.md` I9 and M2. Code repo: `/Users/matheusgoncalves/CODE/GIT/is-stevens-open`, branch `fix/vail-page-feed` (HEAD `2ed895e` when scanned). **Start only after P3c and P3d are committed** (they edit `public/app.js`, `scripts/build-ui-helper-browser.js`, `scripts/run-tests.ts`, `src/helpers/ui-helper.ts`, `src/helpers/ui-page/index.ts`). All line numbers in this plan are hints only; anchor by function or symbol name.

## Global Constraints

- No deploys or external account actions. Commits only when the owner asks; each task's commit step is for the executor once authorised. Never read `.env` or `.claude/settings.local.json`. No new npm dependencies, no network fetches of assets.
- Localhost gate (Task 9): exact build on :3001, curl + Chrome + server log, every click, both units, desktop and 390px mobile. No billed calls.
- Every behaviour change has a positive, a negative and an edge test, each a concrete assertion with inputs and expected values. Every new test file is registered in `scripts/run-tests.ts` (an explicit step in its task). Every new browser module is registered in the module map of `scripts/build-ui-helper-browser.js` in dependency order (an explicit step in its task); `tests/ui-bundle-integrity.test.ts` must pass.
- Reuse existing helpers and registries: `getResortConfig`, `getAllowedResortKeysForRuntime`, `UIHelper` bundle, `ui-svg-helper`, `focus-outline` mixin, and the existing exported `escapeHtml` (`src/helpers/ui-formatting/formatting-helpers.ts`, on `UIHelper`). No duplicated locale or escaping logic; no new `escapeHtml`.
- Tests use node plus `vm` (pattern: `tests/p0-road-weather-modals.test.ts`, `tests/lifts-chip-keyboard.test.ts`, and the `FakeEl/FakeDoc` harness for the real `header-actions.js` in `tests/p3b-whistler-accuracy.test.ts`). The fake DOM cannot parse HTML, so markup is tested as strings (pure builders) and behaviour through element-like fakes. Anything a vm cannot prove (real Tab order, `<dialog>` focus trap and top layer, native Escape, Enter/Space to click, layout, sticky headings, rendered sizes) is recorded as Chrome evidence in Task 9.
- Heading wording is "United States" and "Canada" from a fixed English map (not "USA", no `Intl.DisplayNames`).
- Flags: small hand-drawn inline SVG in the repo (`ui-svg-helper.ts`) followed by the country name, `aria-hidden="true"`, no alt text, no emoji anywhere (copy rule `docs/website/07-copy-and-tone.md:36`). No third-party flag assets, no download, no npm package. Header gets no flag.
- Header is unchanged (owner decision): no change to subtitle colour, opacity, size or pill dimensions in this plan. Header subtitle contrast moves to the whole-branch a11y review (measured in Chrome on real header images per resort theme).
- Headings (and flags) render only when 2 or more countries are launched. With one country (prod today) the menu keeps the same rows and second lines; the only differences are the a11y fixes (links in an `<nav>`, inline-SVG check plus `aria-current` on the active row).
- Keep current resort subtitles as the row's second line. Tests read subtitles from config; they never hardcode them (Plan A changes the Crystal subtitle).
- Prod HTML/behaviour: no "Canada" group while `whistler-blackcomb` is unlaunched (`UNLAUNCHED_RESORT_KEYS`). Headings derive from the filtered picker entries, never from all configs. Server HTML is unchanged except the new `HOST_POLICY.resorts` fields. `/api/v2/resorts` is not changed.
- Group order: visitor's locale country first (same `getBrowserLocales()` plus `Intl.Locale(...).region` source as units); then resort count descending, ties alphabetical by country name; unknown or unlaunched visitor country means United States first. Inside a group: alphabetical by `name`.
- Visitor-country override: dev/test-mode only, absent from the DOM and ignored outside dev (even with stale storage), never writes `unitPreference`. Saved unit choice and `?units=` keep precedence.
- Accessibility: disclosure pattern (button with `aria-expanded` and `aria-controls`, panel `<nav aria-label="Resorts">`, `<h2>` per group, `<ul aria-labelledby>` of `<a href>`); current resort has an inline-SVG check (`aria-hidden`) plus `aria-current="page"`; rows at least 48px tall; Escape closes and returns focus to the trigger; on mobile the resort picker (only) is a `<dialog>.showModal()`; Settings keeps its `div` panel and `.popover-backdrop`; keep the `prefers-reduced-motion` guard.
- P3c contract (committed before this plan runs) must be kept and tested: `#btn-settings` and `#btn-more-resorts` carry `aria-haspopup` and `aria-expanded`; closing a popover dispatches a `header-popover-close` CustomEvent on `document` one tick later; `app.js` reads `aria-expanded="true"` inside `#header-actions` and the open state of `<dialog id="section-modal">` to defer re-renders.
- Names and regions are never concatenated into `innerHTML`; use the escaping builder or `textContent`.
- Touch target: the "More resorts" trigger gets a 44px hit area through an invisible extension (pseudo-element); its visible size and the header pill are unchanged.
- Shareable links (M5): every resort row is a real `href="/?resortKey=KEY"`; the visible URL keeps `?resortKey=`; the click handler preserves the current `units`, `scenario` and `devTime` parameters.

## Decisions for the owner (rulings applied)

- D1 (Ruling D1): no `jsdom`. A seam in `public/header-actions.js` plus the extended p3b vm harness; Chrome evidence in Task 9.
- D2 (Ruling D2): header subtitle contrast is out of this plan.
- D3 (Ruling D3): plan starts after P3c and P3d are committed.
- D4 (Ruling D4): registry, escaping, M5 `href`, localhost launch line, 44px hit area and hand-drawn flags as stated in Global Constraints and Tasks.
- D5: dev override is stored in `localStorage["devVisitorCountry"]` (`"US"`, `"CA"`, or absent for Auto) and applied on page reload.
- D6: the second line under each row stays the existing subtitle.
- D7: Settings `aria-expanded` is already implemented by P3c; this plan keeps and tests it (S9 is "keep and test", not "add"). Plan A Task 11 drops its implementation step. Plan A re-scopes M14 (already shipped as `applyAnalyticsGate`).
- Optional owner task (end of Task 9 evidence): VoiceOver pass.

## Review Focus

1. Hidden Whistler with a stale `HOST_POLICY` or `?hostMode`: no Canada heading, no flag, no empty group (Tasks 2, 4). Entries missing `country` (stale or older payload) give a flat list and the menu still opens (Task 6).
2. Visitor locale not launched (de-DE, `fr`, empty `navigator.languages`, invalid tag): United States first, no throw; `languages=[]` with `language="en-CA"` agrees with the unit default (Tasks 3, 4).
3. Resort names or regions with `<`, `&`, quotes (a future "O'Brien's" or `<script>`): rendered as text in menu, dev select and optgroup (Tasks 5, 6, 8).
4. Keyboard: open with Enter/Space, focus lands on current resort link, boundary Tab closes and lets the browser move on from the trigger, Escape returns focus to the trigger, second activation toggles closed, outside click does not steal focus, mobile dialog traps focus and Escape closes it once (Task 6 seam tests; real keys and trap in Task 9).
5. Dev override persistence: switching Visitor country twice leaves a saved `unitPreference` untouched; a stale `devVisitorCountry` in a non-test-mode page changes nothing (Tasks 3, 8).
6. Real `href` navigation keeps `units`, `scenario`, `devTime`, does not double-navigate, and shows `?resortKey=` in the URL (Task 6).
7. Header and trigger visible size unchanged; 44px hit area only (Tasks 7, 9).
8. P3c contract kept: `aria-expanded`/`aria-haspopup` on both triggers and the `header-popover-close` event after a close (Task 6).

## File Structure

- Modify `src/core/resorts/types/index.ts`: `CountryCode`, `ResortRegion`, `COUNTRY_NAMES`, `isCountryCode`, required `country` and `region` on `ResortConfig`.
- Modify `src/resorts/{stevens,crystal,summit-snoqualmie,white-pass,mt-baker,whistler-blackcomb}/config/resort-config.ts`: set the two fields.
- Modify `src/core/host-policy.ts`: extended `ResortPickerEntry` (`country` added; `region` stays the subtitle string). No `server.ts` change.
- Create `src/helpers/visitor-country.ts`: `getBrowserLocales` (moved from `unit-preference.ts`), `getLocaleRegion`, `resolveVisitorCountry`, `getDevVisitorCountryOverride`.
- Modify `src/helpers/unit-preference.ts`: import `getBrowserLocales` and `getLocaleRegion`; accept the dev override for the first-time default only.
- Create `src/helpers/ui-page/resort-picker-groups.ts`: pure grouping.
- Create `src/helpers/ui-page/resort-menu-markup.ts`: pure escaping markup builder (nav only).
- Modify `src/helpers/ui-icons/ui-svg-helper.ts` (+ exports in `src/helpers/ui-helper.ts`): `getCountryFlagIcon`, `getCheckIcon`.
- Modify `scripts/build-ui-helper-browser.js` (module map: `core/resorts/types/index`, `visitor-country`, `ui-page/resort-picker-groups`, `ui-page/resort-menu-markup`), `scripts/run-tests.ts`.
- Modify `public/header-actions.js` (seam `window.HeaderMenu`, picker wrapper; P3c `aria-expanded`/`header-popover-close` kept), `public/app.js` (dev controls inside `initDevScenarioDropdown`; stop stripping `?resortKey`).
- Modify `src/styles/components/_site-header.scss` (picker panel, rows, headings, hit area). Not `_header.scss`, not `_variables.scss`, not any `theme.scss`.
- Tests (new): `tests/resort-config-country.test.ts`, `tests/visitor-country.test.ts`, `tests/resort-picker-groups.test.ts`, `tests/resort-menu-markup.test.ts`, `tests/header-menu-seam.test.ts`, `tests/dev-visitor-country-controls.test.ts`, `tests/resort-menu-styles.test.ts`. Extend `tests/resort-context-resolver.test.ts` (`testEmptyAllowListExcludesUnlaunched`, `testExplicitAllowListEnablesUnlaunched`), `tests/unit-preference-locale.test.ts`, `tests/p3b-whistler-accuracy.test.ts`.

---

### Task 1: Typed country and region on every resort config

**Files:**
- Modify: `src/core/resorts/types/index.ts` (by symbol: `ResortConfig`)
- Modify: the six `src/resorts/*/config/resort-config.ts`
- Modify: `scripts/run-tests.ts` (register the new test)
- Test: `tests/resort-config-country.test.ts` (new)

**Interfaces:**
- Produces: `export type CountryCode = "US" | "CA";` `export type ResortRegion = { code: string; name: string };` `export const COUNTRY_NAMES: Record<CountryCode, string> = { US: "United States", CA: "Canada" };` `export function isCountryCode(v: unknown): v is CountryCode;` and required `country: CountryCode; region: ResortRegion;` on `ResortConfig`. `ResortConfig.region` is an object; `ResortPickerEntry.region` (Task 2) remains the subtitle string, and the two are documented side by side in `host-policy.ts`.

- [ ] **Step 1: Write the failing test.** `testEveryConfigHasCountryAndRegion`: for each key in `ALL_RESORT_KEYS` (includes Whistler), `isCountryCode(getResortConfig(key).country)` is true, `region.code` matches `/^[A-Z]{2,3}$/` and `region.name` is non-empty. `testExpectedValues`: the five WA keys are `US`/`WA`/"Washington"; `whistler-blackcomb` is `CA`/`BC`/"British Columbia". Negative `testIsCountryCodeRejects`: `isCountryCode("USA")`, `("us")`, `(undefined)`, `("")` all return false. Edge `testCountryNamesCoverCodes`: `COUNTRY_NAMES.US === "United States"`, `COUNTRY_NAMES.CA === "Canada"`, and every config country is a key of `COUNTRY_NAMES`.
- [ ] **Step 2: Register** `tests/resort-config-country.test.ts` in `scripts/run-tests.ts`. Run `npx ts-node tests/resort-config-country.test.ts`. Expected: FAIL (missing exports).
- [ ] **Step 3: Implement** the types, map and guard; make the two fields required so `tsc` forces all six configs (each is typed `: ResortConfig`; Whistler's base spreads into the final config, so one pair per file suffices); ISO 3166-2 suffix codes.
- [ ] **Step 4: Run** the test, then `npx tsc --noEmit`. Expected: PASS, no type errors.
- [ ] **Step 5: Commit** `feat: typed country and region on resort configs`.

### Task 2: Picker payload carries country, gating preserved

**Files:**
- Modify: `src/core/host-policy.ts` (by symbol: `ResortPickerEntry`, `getResortPickerEntries`)
- Test: extend `tests/resort-context-resolver.test.ts` (`testEmptyAllowListExcludesUnlaunched`, `testExplicitAllowListEnablesUnlaunched`)

**Interfaces:**
- Consumes: Task 1 types.
- Produces: `type ResortPickerEntry = { key: ResortKey; name: string; region: string; country: CountryCode };` (`region` stays the subtitle string; no `countryName` or `regionName`, nothing reads them; heading labels come from `COUNTRY_NAMES`). `window.HOST_POLICY.resorts` carries `country`. `/api/v2/resorts` and `server.ts` are not touched (the dev panel reads `HOST_POLICY.resorts`, Task 8).

- [ ] **Step 1: Write failing tests.** Positive `testPickerEntriesHaveCountry`: with `ALLOWED_RESORT_KEYS=""`, every entry has `country === "US"` and exactly five entries. Positive `testExplicitAllowListYieldsTwoCountries`: `ALLOWED_RESORT_KEYS` listing the five WA keys plus `whistler-blackcomb` yields `new Set(entries.map(e=>e.country)).size === 2`, and the Whistler entry has `country === "CA"`. Negative (extend `testEmptyAllowListExcludesUnlaunched`): no entry has `country === "CA"` and none has `key === "whistler-blackcomb"`. Edge: an invalid-only allow list (`"nope,also-nope"`) yields zero `CA` entries. Edge: every entry's `region` is still a non-empty string (not an object).
- [ ] **Step 2: Run** `npx ts-node tests/resort-context-resolver.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the extended entry from `config.country`; keep `getAllowedResortKeysForRuntime()` filtering exactly as is. Comment in the file why `region` is a string here and an object on `ResortConfig`.
- [ ] **Step 4: Run** the test file and `npx tsc --noEmit`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: country field in picker entries`.

### Task 3: Visitor country resolution and dev override (unit default reuses it)

**Files:**
- Create: `src/helpers/visitor-country.ts`
- Modify: `src/helpers/unit-preference.ts` (by symbol: `getDefaultUnitSystemForLocales`, `getBrowserLocales`, `getUnitPreference`)
- Modify: `scripts/build-ui-helper-browser.js`, `src/helpers/ui-helper.ts`, `scripts/run-tests.ts`
- Test: `tests/visitor-country.test.ts` (new); extend `tests/unit-preference-locale.test.ts` (extend its `loadBrowser` sandbox so `document.querySelector` returns a stubbed `<meta name="test-mode-enabled">` when configured)

**Interfaces:**
- Produces:
  - `getBrowserLocales(): string[]` (moved from `unit-preference.ts`: `navigator.languages` if non-empty, else `[navigator.language]`, else `[]`; used by both units and the menu).
  - `getLocaleRegion(locales: readonly string[] | undefined): string | undefined` (first tag with a region; invalid tags skipped).
  - `resolveVisitorCountry(locales: readonly string[] | undefined, launched: readonly CountryCode[], override?: CountryCode | null): CountryCode | undefined` (override wins when launched; else locale region if launched; else `"US"` if launched; else the first launched; else `undefined`).
  - `getDevVisitorCountryOverride(): CountryCode | null` (reads `localStorage["devVisitorCountry"]` only when `<meta name="test-mode-enabled" content="true">` exists; else `null`).
  - `getDefaultUnitSystemForLocales(locales, regionOverride?: CountryCode | null): UnitSystem` (override replaces the locale region for the first-time default only).
- Consumes: `isCountryCode`, `CountryCode` from Task 1 (runtime values, hence the bundle registration below).

- [ ] **Step 1: Write failing tests.** Positive: `getLocaleRegion(["en-CA"]) === "CA"`; `resolveVisitorCountry(["en-CA"], ["US","CA"]) === "CA"`; override `"CA"` with `["en-US"]` gives `"CA"` and `getDefaultUnitSystemForLocales(["en-US"], "CA") === "metric"`; override `"US"` with `["en-CA"]` gives `"imperial"`. Negative: `["en-US"]` gives `"US"`; `["de-DE"]`, `["fr"]`, `[]`, `undefined`, `["not a tag"]` each resolve to `"US"` with no throw; override `"CA"` when only `["US"]` is launched resolves to `"US"` (never a ghost group); `getDevVisitorCountryOverride()` returns `null` when the meta tag is absent or `content="false"` even with `devVisitorCountry="CA"` stored; a stored `"ZZ"` returns `null`. Edge: `["not a tag","en-CA"]` gives `"CA"`; only `["CA"]` launched with `en-US` gives `"CA"`; `getBrowserLocales()` with `navigator.languages=[]` and `navigator.language="en-CA"` returns `["en-CA"]`, and with both empty returns `[]`; all existing `unit-preference-locale` cases still pass unchanged; `getDefaultUnitSystemForLocales(["en-CA"], null)` equals the result with no second argument. Browser-sandbox: with override `CA`, stored `unitPreference="imperial"` still returns `imperial`; `?units=metric` still wins; after calling the override reader three times, `storage.get("unitPreference")` is unchanged.
- [ ] **Step 2: Register** `tests/visitor-country.test.ts` in `scripts/run-tests.ts`. Run both test files. Expected: FAIL.
- [ ] **Step 3: Implement** the module (move `getBrowserLocales` here; `unit-preference.ts` imports it); `getDefaultUnitSystemForLocales` calls `getLocaleRegion` (behaviour identical when `regionOverride` is null); `getUnitPreference` passes `getDevVisitorCountryOverride()` only in the final default branch.
- [ ] **Step 4: Register in the bundle map** (`scripts/build-ui-helper-browser.js`): add `core/resorts/types/index` to `moduleFiles` and the loader order first (it contains only `import type` besides runtime values, so it is safe to bundle), then `visitor-country`, both before `unit-preference`; export `getBrowserLocales`, `resolveVisitorCountry`, `getDevVisitorCountryOverride`, `COUNTRY_NAMES`, `isCountryCode` from `src/helpers/ui-helper.ts` onto `UIHelper`. Expected: the bundled modules load with no "Module not found: ../core/resorts/types".
- [ ] **Step 5: Run** both tests plus `npm run build:light && npx ts-node tests/ui-bundle-integrity.test.ts`. Expected: PASS.
- [ ] **Step 6: Commit** `feat: shared visitor country resolution with dev override`.

### Task 4: Pure grouping function

**Files:**
- Create: `src/helpers/ui-page/resort-picker-groups.ts`
- Modify: `scripts/build-ui-helper-browser.js`, `src/helpers/ui-helper.ts` (export `groupResortPickerEntries`), `scripts/run-tests.ts`
- Test: `tests/resort-picker-groups.test.ts` (new)

**Interfaces:**
- Consumes: `ResortPickerEntry` (Task 2; `import type` only, because `host-policy.ts` imports server config), `COUNTRY_NAMES`, `CountryCode` (Task 1), `resolveVisitorCountry` (Task 3).
- Produces: `type ResortPickerGroup = { country: CountryCode; label: string; entries: ResortPickerEntry[] }`; `groupResortPickerEntries(entries: readonly ResortPickerEntry[], locales?: readonly string[], override?: CountryCode | null): { showHeadings: boolean; groups: ResortPickerGroup[] }`. Throws `Error("unknown country: <code>")` on an entry whose country is not in `COUNTRY_NAMES`. The pure function keeps throwing; the caller (Task 6) catches.

- [ ] **Step 1: Write failing tests** with fixtures of five WA entries plus Whistler. Positive: US+CA gives `showHeadings === true` and two groups; locale `["en-CA"]` gives `groups[0].country === "CA"`; `["en-US"]` gives `"US"` first; entries sorted by `name` inside a group; override `"CA"` with `["en-US"]` gives Canada first; override `null` keeps locale behaviour. Negative: five WA entries only gives `showHeadings === false` and one group; Whistler removed gives no `CA` group and no group with zero entries; an entry with country `"FR"` throws `unknown country: FR`; an entry with `country` undefined throws. Edge: empty list gives `{showHeadings:false, groups:[]}`; one resort gives `showHeadings:false`; locales `["de-DE"]`, `[]`, `undefined` put US first; invalid tag `["not a tag"]` skipped; only-CA entries with `en-US` give one group and `showHeadings:false`; groups with equal counts order alphabetically by label; the input array is not mutated (same order and length after the call).
- [ ] **Step 2: Register** `tests/resort-picker-groups.test.ts` in `scripts/run-tests.ts`. Run it. Expected: FAIL.
- [ ] **Step 3: Implement**: bucket by country, order visitor first then count desc then label asc, `showHeadings = groups.length >= 2`, sort entries with `localeCompare`.
- [ ] **Step 4: Register in the bundle map** (`ui-page/resort-picker-groups`, after `visitor-country`, before `ui-page/resort-menu-markup`).
- [ ] **Step 5: Run** the test and `npm run build:light && npx ts-node tests/ui-bundle-integrity.test.ts`. Expected: PASS.
- [ ] **Step 6: Commit** `feat: pure resort picker grouping`.

### Task 5: Flag and check SVGs, escaping menu markup builder

**Files:**
- Modify: `src/helpers/ui-icons/ui-svg-helper.ts` (by symbol, near `getChevronIcon`), `src/helpers/ui-helper.ts` (export `getCountryFlagIcon`, `getCheckIcon`, `buildResortMenuHtml`), `scripts/run-tests.ts`
- Create: `src/helpers/ui-page/resort-menu-markup.ts`
- Test: `tests/resort-menu-markup.test.ts` (new)

**Interfaces:**
- Consumes: `groupResortPickerEntries` result (Task 4); existing `escapeHtml` from `ui-formatting/formatting-helpers` (no new copy).
- Produces:
  - `getCountryFlagIcon(country: CountryCode): string`: inline `<svg class="country-flag" aria-hidden="true" focusable="false" height="12" ...>` hand-drawn at the true aspect ratio (US 19:10, Canada 2:1) fitted into a 12px-high box, with a 1px hairline `rect`; unknown code returns `""`. Authored in the repo only: US is 7 red stripes plus a blue canton (simplified dot field or none); Canada is two red bands plus a hand-drawn maple-leaf polygon. No fetch, no third-party file.
  - `getCheckIcon(): string`: inline `<svg class="resort-picker-check" aria-hidden="true" focusable="false">` check mark.
  - `buildResortMenuHtml(result: ReturnType<typeof groupResortPickerEntries>, activeKey: string, flagFor: (c: CountryCode) => string, checkHtml: string): string` returns the `<nav id="resort-nav" aria-label="Resorts">` only (the mobile dialog wrapper with title, handle and Cancel is owned by Task 6). Single country: one `<ul class="resort-picker-list">`, no heading. Multiple: per group `<h2 id="grp-ca" class="resort-menu__heading">flag + label</h2><ul class="resort-picker-list" aria-labelledby="grp-ca">`. Each row `<li><a class="resort-picker-item" href="/?resortKey=KEY" data-resort-key="KEY">` with name and subtitle spans; the active link has `aria-current="page"`, class `active` and the check markup. Class names are fixed here and consumed by Tasks 6 and 7: `resort-picker-list` (each `<ul>`), `resort-picker-item` (the `<a>`), `resort-picker-check`, `resort-menu__heading`, `country-flag`.

- [ ] **Step 1: Write failing tests.** Positive: two-country markup contains `<h2` whose flag `<svg` index is before the text "Canada"; the svg has `aria-hidden="true"` and neither `alt=` nor `<title`; contains `href="/?resortKey=whistler-blackcomb"`; the active row has `aria-current="page"`, class `active` and a `resort-picker-check` svg; `getCountryFlagIcon("CA")` contains `height="12"` and a hairline `<rect`. Negative: one-country markup has no `<h2`, no `country-flag`, exactly one `<ul`; markup matches none of `/[\u{1F1E6}-\u{1F1FF}\u{1F300}-\u{1FAFF}]/u`; `getCountryFlagIcon("FR" as never) === ""`; every `<h2` lacks `tabindex` and every `<a` has an `href` and no `tabindex="-"`. Edge: names `<img src=x onerror=1>`, `A & B`, `O'Brien "Peak"` and a subtitle `</span>` appear only escaped (`&lt;img`, `A &amp; B`, `O&#39;Brien &quot;Peak&quot;`, `&lt;/span&gt;`) and the output contains no raw `<img`; an `activeKey` of `"nope"` yields zero `aria-current`; empty groups yield `<nav id="resort-nav" aria-label="Resorts"></nav>` without throwing; heading ids are unique and each `aria-labelledby` equals one heading id; DOM order of rows equals group order then name order.
- [ ] **Step 2: Register** `tests/resort-menu-markup.test.ts` in `scripts/run-tests.ts`. Run it. Expected: FAIL.
- [ ] **Step 3: Implement** the three functions, importing the existing `escapeHtml`.
- [ ] **Step 4: Register in the bundle map** (`ui-page/resort-menu-markup`, after `ui-page/resort-picker-groups`; the svg helper is already bundled).
- [ ] **Step 5: Run** the test plus `npm run build:light && npx ts-node tests/ui-bundle-integrity.test.ts`. Expected: PASS.
- [ ] **Step 6: Commit** `feat: escaped resort menu markup and hand-drawn country flags`.

### Task 6: Disclosure menu behaviour in header-actions.js (I9 fix, M5, keep P3c aria-expanded contract)

**Files:**
- Modify: `public/header-actions.js` (by symbol: `buildResortPickerHtml`, `openResortPicker`, `initHeaderActions`, `closeAllPopovers`, `createPopover`, `openSettingsPopover`)
- Modify: `public/app.js` (the `?resortKey` strip: by symbol, the `HOST_POLICY.mode !== "dev"` `history.replaceState` block)
- Modify: `tests/p3b-whistler-accuracy.test.ts` (the M7 picker and Settings tests; extend the `FakeEl/FakeDoc` harness instead of writing a second one)
- Modify: `scripts/run-tests.ts`
- Test: `tests/header-menu-seam.test.ts` (new)

**Interfaces:**
- Consumes: `window.UIHelper.groupResortPickerEntries`, `buildResortMenuHtml`, `getCountryFlagIcon`, `getCheckIcon`, `getDevVisitorCountryOverride`, `getBrowserLocales` (Tasks 3-5). The p3b harness `UIHelper` stub gains these (or loads the real bundle).
- Produces (DOM contract): trigger `#btn-more-resorts` is a `<button>` with `aria-expanded="false|true"`, `aria-controls="resort-nav"`, no `role`, no `tabindex`; `aria-haspopup` is kept exactly as the P3c client-cache fix sets it. P3c contract this task MUST keep: both `#btn-settings` and `#btn-more-resorts` carry `aria-haspopup` and `aria-expanded` (already implemented by P3c, so Settings `aria-expanded` is kept and tested here, not added); when a popover closes, `document` receives a `header-popover-close` CustomEvent one tick later; `app.js` reads `aria-expanded="true"` inside `#header-actions` and the open state of `<dialog id="section-modal">` to defer background re-renders. The picker rebuild reuses the existing expanded-state and close paths instead of adding a second mechanism. Desktop picker panel is `div.popover-card` containing the `nav`. Mobile picker panel is `<dialog class="popover-sheet">` opened with `showModal()`, owned by `header-actions.js`: handle, "Choose resort" title, the `nav`, and a "Cancel" button as the last focusable element. Settings stays a `div` panel with `.popover-backdrop`.
- Produces (seam, on `window.HeaderMenu`, pure over element-like objects with `contains`, `focus`, `setAttribute`, `getAttribute`, `addEventListener`, `matches`, `closest`):
  - `initialFocusTarget(links, activeKey): Element | null` (link whose `data-resort-key === activeKey`, else the first link, else `null`).
  - `onPanelKeydown(event, ctx): void` where `ctx = { links, trigger, close }`: Escape closes and focuses the trigger; Tab or Shift+Tab on the boundary link (last for Tab, first for Shift+Tab) calls `close()`, focuses the trigger and does NOT call `preventDefault` (the browser's default Tab then moves on from the trigger).
  - `shouldCloseOnFocusOut(panel, trigger, relatedTarget): boolean` (true when `relatedTarget` is non-null and outside both).
  - `buildResortUrl(currentHref: string, key: string): string` (sets `resortKey=key`, keeps every other query parameter including `units`, `scenario`, `devTime`).
  - `groupForMenu(entries, locales, override, group = UIHelper.groupResortPickerEntries): { showHeadings; groups }` wraps grouping in try/catch and on a throw returns one flat group (`showHeadings:false`, all entries, no heading).

- [ ] **Step 1: Write failing tests.** Seam tests with fakes (positive): `initialFocusTarget` with links keyed `["a","b","c"]` and `activeKey "b"` returns link b; with `activeKey "zz"` returns link a; with `[]` returns `null`. `onPanelKeydown` Escape: `close` called once and `trigger.focus` called once. Boundary Tab on the last link: `close` called, `trigger.focus` called, `event.defaultPrevented === false`; Shift+Tab on the first link likewise; Tab on a middle link calls nothing. `shouldCloseOnFocusOut(panel, trigger, outsideEl) === true`; with `relatedTarget` inside the panel `false`; with `relatedTarget` equal to the trigger `false`; with `null` `false`. `buildResortUrl("https://x.test/?units=metric&scenario=s1&devTime=9&resortKey=old","crystal-mountain")` has `searchParams` `units=metric`, `scenario=s1`, `devTime=9`, `resortKey=crystal-mountain`. `groupForMenu` with entries lacking `country` returns `showHeadings:false` and one group holding all entries (no throw); with Whistler absent returns no CA group. Harness tests through the real `header-actions.js` (extend p3b harness; positive): clicking the fake trigger sets `attrs["aria-expanded"]==="true"`, `doc.activeElement` is the fake link whose `data-resort-key` equals the active key; `doc.key("Escape")` sets `aria-expanded` `"false"` and `activeElement` is the trigger; a second trigger click closes; clicking a link writes the `resortKey` cookie and `devResortKey` storage, calls `preventDefault` on a plain left click and navigates to `buildResortUrl(...)` output (units, scenario, devTime preserved), and does not call `preventDefault` on a ctrl-click; en-CA locale with US+CA entries puts the Canada heading first (markup string passed to `innerHTML`); mobile (matchMedia max-width 640 true) calls `dialog.showModal` once, a `close` listener removes the dialog, and the Cancel button is the last `button` in the wrapper markup; Settings click sets `#btn-settings` `aria-expanded` `"true"` and `closeAllPopovers` resets it to `"false"` (kept P3c behaviour); both triggers still have `aria-haspopup` equal to its P3c value; P3c contract test: opening then closing the picker (desktop panel and mobile dialog) leaves `#btn-more-resorts` `aria-expanded` `"false"` and dispatches exactly one `header-popover-close` event on the fake `document` after one timer tick (zero before the tick), and the same for Settings; while the picker is open `#header-actions` contains an element with `aria-expanded="true"`. Negative: one-country policy markup has no `<h2`; Whistler absent from `HOST_POLICY.resorts` gives no `Canada`; Escape with nothing open leaves `activeElement` unchanged; outside click closes without calling `trigger.focus`; opening Settings sets the picker trigger `aria-expanded` `"false"`; `header-actions.js` source contains no `role="listbox"` and no `role="option"`; source never assigns a resort name to `innerHTML` except via `buildResortMenuHtml` (grep-style assertion as in the existing M7 label source test). Edge: a resort named `<img src=x onerror=1>` yields markup with `&lt;img` and no `<img`; `navigator.languages=[]`, `language="en-CA"` and entries US+CA puts Canada first (same source as units); `languages=[]`, `language=""` puts US first; empty `HOST_POLICY.resorts` opens a panel with zero links and no throw; open/close/open leaves exactly one panel appended (count `appendChild` minus `remove` on the fake body) and one backdrop for Settings; native-style double Escape (document keydown then dialog `cancel`) closes once (`close` mock call count `1`); existing M7 Settings assertions (`aria-label="Units"`, focus returns to Settings after a unit click) still pass.
- [ ] **Step 2: Register** `tests/header-menu-seam.test.ts` in `scripts/run-tests.ts`. Run it and `npx ts-node tests/p3b-whistler-accuracy.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** in `header-actions.js`: expose `window.HeaderMenu`; replace `buildResortPickerHtml` with `groupForMenu` plus the bundled builder (nav only) and own the mobile wrapper (handle, "Choose resort", Cancel); keep the P3c `aria-expanded`/`aria-haspopup` handling and the `header-popover-close` dispatch for both triggers (do not reimplement; route the new picker and dialog through the same close path); focus `initialFocusTarget` on open; close on `shouldCloseOnFocusOut`; mobile picker uses `<dialog>` and `showModal()` with idempotent close; drop `role="listbox"`/`option`; links carry real `href`; plain-click handler writes the cookie and `localStorage`, calls `preventDefault`, navigates to `buildResortUrl(location.href, key)`; modified clicks fall through to the browser. In `app.js` remove the `history.replaceState` block that strips `?resortKey` so shared URLs keep it. The Escape fix (capture `which` before `closeAllPopovers()`) is already at HEAD; leave it. Update the p3b harness stubs (`UIHelper`, `HOST_POLICY.resorts`, `createElement(tag)`, `querySelector`, `contains`, `dialog.showModal`).
- [ ] **Step 4: Run** `npx ts-node tests/header-menu-seam.test.ts`, `npx ts-node tests/p3b-whistler-accuracy.test.ts`, then `npx ts-node scripts/run-tests.ts`. Expected: PASS. Real Tab order, native Enter/Space to click, dialog focus trap, native Escape and no-double-navigation are verified in Chrome in Task 9, not here.
- [ ] **Step 5: Commit** `fix: keyboard-operable resort disclosure menu with shareable links`.

### Task 7: Menu styles and touch target

**Files:**
- Modify: `src/styles/components/_site-header.scss` (by selector: `.popover-card`, `.popover-sheet`, `.resort-picker-item`, the picker styles; add `.header-action-btn--resorts`)
- Modify: `scripts/run-tests.ts`
- Test: `tests/resort-menu-styles.test.ts` (new; reads `src/styles/components/_site-header.scss` and the compiled `public/styles.css` text; no jsdom)

**Interfaces:**
- Consumes: classes from Task 5 (`resort-picker-list`, `resort-picker-item`, `resort-picker-check`, `resort-menu__heading`, `country-flag`, `.active`) and the Task 6 `dialog.popover-sheet`.
- Produces: styles only. `_header.scss`, `_variables.scss`, every `theme.scss` and every resort `assets/config.ts` are NOT modified (header unchanged).

- [ ] **Step 1: Write failing tests.** Positive: compiled `public/styles.css` has a `.resort-picker-item` rule with `min-height:48px` and `display:flex`; a `.resort-picker-list` rule exists; separators are written as `li + li` (no `.resort-picker-item + .resort-picker-item` or `& + &` remains for the picker); `.header-action-btn--resorts` has a `::after` (or `::before`) rule with `position:absolute` and an inset of at most `-10px` giving a 44px hit area while the button's own `min-height` is not set above its current value; `dialog.popover-sheet` resets default chrome (`border:0` or `border:none`). Negative: `_header.scss` text is byte-identical in the subtitle block (still contains `opacity:.7` or `opacity: .7`, proving the header was not touched); no `.header-action-btn--resorts` rule in the compiled CSS sets `min-height:44px` or `height:44px` (visible size unchanged); `.popover-backdrop` rule still exists (Settings keeps it). Edge: the heading colour token from the SCSS values computes at least 4.5:1 against `--color-bg-primary` (compute relative luminance from the two hex or rgba values read from the stylesheet); `prefers-reduced-motion` guard still present in `_site-header.scss`.
- [ ] **Step 2: Register** `tests/resort-menu-styles.test.ts` in `scripts/run-tests.ts`. Run `npm run build:css && npx ts-node tests/resort-menu-styles.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** styles: `.resort-picker-list` resets list; `.resort-picker-item` on the `<a>` (`display:flex`, flex column, `min-height:48px`); separators `li + li`; heading (uppercase small label, muted colour at least 4.5:1 on `--color-bg-primary`, flag with 1px hairline, `gap` before the name, sticky in the mobile sheet, not interactive); `.resort-picker-check` beside the active row; `:focus-visible` uses `@include focus-outline`; invisible 44px hit area on `.header-action-btn--resorts` via pseudo-element (the rule is new; the button has `display:none` at `mq(360px)` already, keep that); `dialog.popover-sheet` resets default chrome and `::backdrop` styles apply to the picker dialog only; keep `.popover-backdrop` for Settings.
- [ ] **Step 4: Run** `npm run build:css && npx ts-node tests/resort-menu-styles.test.ts`. Expected: PASS. Rendered sizes, sticky headings and header height are confirmed in Chrome in Task 9.
- [ ] **Step 5: Commit** `fix: resort menu styles and 44px hit area`.

### Task 8: Dev testing controls (Visitor country, grouped Resort select)

**Files:**
- Modify: `public/app.js` (by symbol: `initDevScenarioDropdown`: the `/api/v2/resorts` fetch, the option loop, `resortRow`; add two small non-async top-level helpers)
- Modify: `scripts/run-tests.ts`
- Test: `tests/dev-visitor-country-controls.test.ts` (new)

**Interfaces:**
- Consumes: `window.HOST_POLICY.resorts` (Task 2; the dev select no longer fetches `/api/v2/resorts`), `window.UIHelper.groupResortPickerEntries` and `getDevVisitorCountryOverride`, `getBrowserLocales`, `COUNTRY_NAMES` (Tasks 3-4).
- Produces:
  - top-level non-async `buildDevResortOptions(resorts, currentKey, locales, override): { showHeadings: boolean; groups: { label: string; options: { value: string; label: string; selected: boolean }[] }[] }` (plain data, uses `groupForMenu` semantics: a throw falls back to a flat group).
  - top-level non-async `applyDevResortSelect(select, data, doc)` (builds `<optgroup>` elements only when `showHeadings`, otherwise a flat list of `<option>`; uses `textContent`).
  - `<select id="dev-visitor-country-select">` with options `""` Auto (browser), `US` United States, `CA` Canada, plus a dev-only help line when the policy lists no Canada resort ("Affects the unit default only; no Canada resort is launched").
  - Test extraction note: `extractFunction` drops a leading `async`; test only the two non-async helpers and keep the gate as a separate source/behaviour check.

- [ ] **Step 1: Write failing tests.** Positive `buildDevResortOptions` with US+CA fixtures: `showHeadings === true`, `groups.map(g=>g.label)` equals `["Canada","United States"]` for locale `["en-CA"]` and `["United States","Canada"]` for `["en-US"]`; override `"CA"` with `["en-US"]` puts Canada first; exactly one option has `selected === true` and it is the option whose `value === currentKey`; option values equal resort keys. `applyDevResortSelect` on a fake select (using the fake `createElement` tree) appends two `optgroup` children with `label` "Canada" and "United States". The new control markup exists with three options in order `""`, `US`, `CA`; choosing `CA` writes `localStorage["devVisitorCountry"]==="CA"` and triggers one reload call; choosing Auto calls `removeItem("devVisitorCountry")`; `setItem("unitPreference", ...)` is never called by any control handler (spy count 0). Negative: five-WA-only entries give `showHeadings:false`, a single group, and `applyDevResortSelect` appends zero `optgroup` and five `option` children (flat list, same rule as the menu); with `document.querySelector` returning no `test-mode-enabled` meta, `initDevScenarioDropdown` mounts nothing (zero `appendChild` calls) and a stored `devVisitorCountry="CA"` changes no ordering; a saved `unitPreference="imperial"` is still `"imperial"` after switching to Canada and back. Edge: entries lacking `country` give a flat list and no throw; a resort named `<b>x</b>` is set through `textContent` (the fake option's `textContent === "<b>x</b>"`, `innerHTML` never assigned); empty `HOST_POLICY.resorts` gives zero options and no throw; no label matches `/[\u{1F1E6}-\u{1F1FF}\u{1F300}-\u{1FAFF}]/u`; the help line is present only when no entry has `country === "CA"`.
- [ ] **Step 2: Register** `tests/dev-visitor-country-controls.test.ts` in `scripts/run-tests.ts`. Run it. Expected: FAIL.
- [ ] **Step 3: Implement** the helpers, the control and the grouped select with `textContent` and `document.createElement("optgroup")`, reading `window.HOST_POLICY.resorts`; the new control mounts only inside the existing test-mode meta guard; the change handler stores or removes the key and reloads. Never call `setUnitPreference`. Remove the `/api/v2/resorts` fetch from the resort select population only if no other code in the panel uses it.
- [ ] **Step 4: Run** the test and `npx ts-node scripts/run-tests.ts`. Expected: PASS. Real optgroup rendering and `select.value` after reload are verified in Chrome (Task 9 step 7).
- [ ] **Step 5: Commit** `feat: dev visitor country override and grouped resort select`.

### Task 9: Localhost Gate

**Files:**
- Evidence only under `/Users/matheusgoncalves/CODE/GIT/is-stevens-open/.superpowers/sdd/2026-12-10-country-resort-menu/` (screenshots, `take_snapshot` output, script output, notes). No code changes unless a defect is found (then a fix plus a regression test in the owning task's file).
- Read-only on `.env` (do not open it).

**Interfaces:**
- Consumes: everything above; exact branch build via `npm run build:light` and `npm test`, server on :3001.

- [ ] **Step 1: Build and start.** `npm run build` (build:light then tests) passes. Start with `AI_SUMMARY_ENABLED=false COMMUTE_ENABLED=false PORT=3001 node dist/core/server.js`, `ALLOWED_RESORT_KEYS` set to the five WA keys (via the environment or the `.env` that already allows them; do not open `.env`), log to a named file. No billed calls (AI summary and commute are off). Note the log path.
- [ ] **Step 2: curl checks.** `curl -s localhost:3001/?resortKey=stevens-pass` shows `window.HOST_POLICY.resorts` with `country` on every entry and no `whistler-blackcomb`; `/health` ok; server log has no errors. Restart with `ALLOWED_RESORT_KEYS` listing the five WA keys plus `whistler-blackcomb` (Whistler is excluded from the default dev list at HEAD) and confirm Whistler appears with `country:"CA"` in `HOST_POLICY.resorts`.
- [ ] **Step 3: One-country desktop (1280px) and mobile (390px).** Menu shows no headings or flags, rows look as before, current resort has a check plus `aria-current`, rows measure at least 48px (computed style), the "More resorts" button's visible size and the header height are identical to the pre-change build (measure both via `evaluate_script`; the 44px hit area is checked with `elementFromPoint` just outside the visible edge). Header subtitle contrast is NOT measured here (moved to the whole-branch a11y review).
- [ ] **Step 4: Two-country desktop and mobile** (allow list includes Whistler). Headings with flag then country name; en-CA locale puts Canada first (browser language override or the dev control), en-US and an unknown locale put United States first; a build with Whistler hidden produces no Canada heading; both units checked (`?units=metric`, `imperial`; first-time default flips with the override and a saved choice is untouched). Shareable link: open a row's `href` in a new tab and confirm the URL keeps `?resortKey=KEY`; click a row with `?units=metric&scenario=...` present and confirm those parameters survive.
- [ ] **Step 5: Keyboard only.** Tab to More resorts, Enter or Space opens (real key events), focus on the current link, Tab and Shift+Tab move through links, boundary Tab closes the panel and moves focus onward from the trigger, Escape closes with focus on the trigger, Enter on a link navigates; mobile (390px) `<dialog>` traps focus, Cancel is last, Escape closes once. Settings gear shows `aria-expanded` true/false. No mouse used; record each step.
- [ ] **Step 6: Screen reader name check via the accessibility tree** (Chrome DevTools `take_snapshot`): trigger "More resorts" expanded/collapsed; navigation "Resorts"; heading level 2 "Canada" with no flag name or "image" node; list with link names built from the configured name and subtitle (read from config, not hardcoded) and current page state; gear button named "Settings" with expanded state.
- [ ] **Step 7: Dev controls.** Dev-panel gate is the `test-mode-enabled` meta (any non-production run, with or without `?dev=1`): confirm the panel and Visitor country select show Auto/United States/Canada; Canada reorders the menu and the Resort select optgroups and sets the metric default for a fresh profile; Auto restores; saved unit choice persists across switches. Absence check: run the production-mode build (meta false) once and confirm no panel, no control, stale `devVisitorCountry` ignored; the unit test of the meta gate (Task 8) is the repeatable backstop.
- [ ] **Step 8: Console and network** clean on all pages (no CSP violations, no missing module errors, no failed requests); record results and screenshots; list any defects with the task that owns the fix. Do not deploy.
- [ ] **Step 9: Owner tasks.** List at the bottom of the evidence file: optional VoiceOver pass (owner present); header subtitle contrast review (whole-branch a11y review).

---

## Self-Review

- **Spec coverage:** typed fields (T1); picker payload and gating, no API change (T2); locale-first order, shared `getBrowserLocales` source, dev override of unit default (T3); grouping, headings only at 2+ countries, flat fallback for stale payloads (T4, T6); hand-drawn inline-SVG flag and check, decorative, escaping via the existing `escapeHtml` (T5); disclosure, keyboard seam, focus return, boundary Tab, picker-only `<dialog>`, P3c `aria-expanded`/`aria-haspopup`/`header-popover-close` contract kept and tested for both triggers, M5 real `href`, I9 (T6); 48px rows, 44px invisible hit area, heading contrast, header untouched (T7); Visitor country control and optgroup or flat Resort select (T8); Localhost Gate with no-billing launch line (T9). Rulings: D1 no jsdom, D2 subtitle contrast removed, D3 ordering stated in the header, D4 items applied. Spec's filter input (about 12 resorts), option G headings and Expo SectionList are deferred (not triggered at 6 resorts).
- **Step scan:** every task lists a failing-test step with concrete inputs and expected values, a run step, and an explicit `scripts/run-tests.ts` registration for each new test file (T1 to T8). Each new browser module (`core/resorts/types/index`, `visitor-country`, `ui-page/resort-picker-groups`, `ui-page/resort-menu-markup`) has a bundle-map step (T3, T4, T5). No TBD, no comment-only tests, no jsdom.
- **Type consistency:** `CountryCode`, `ResortPickerEntry` (key, name, region string, country), `groupResortPickerEntries(entries, locales?, override?)`, `groupForMenu(...)`, `buildResortMenuHtml(result, activeKey, flagFor, checkHtml)`, `getDevVisitorCountryOverride()`, `getBrowserLocales()` used consistently in T3 to T8; class names fixed in T5 and consumed in T6 and T7; dev storage key `devVisitorCountry` the same in T3 and T8.
- **Review Focus:** each of the eight lines has tests in T2 to T8 as noted; real keys, focus trap and layout land in T9.
- **Risks:** `app.js` and `header-actions.js` are shared with Plan A (this plan lands first; Plan A rebases by symbol and drops its Settings `aria-expanded` implementation); extending the p3b harness is shared test infrastructure and must keep the M7 tests green; subtitle contrast over bright photos is not in this plan (whole-branch a11y review).
- **Proportion:** nine tasks, signatures and assertions only.
