# Country flags and the resort menu: research and plan

- Date: 2026-12-09
- Status: proposal. Nothing is implemented. The owner decides.
- Code repo: `is-stevens-open`, branch `fix/vail-page-feed`. Line references are checked against HEAD `122a963`, which is the committed fix wave.
- Screenshots (git-ignored): `is-stevens-open/.superpowers/sdd/2026-12-09-whistler-skeleton/flags-0{1,2,3}-*.png`

> **Owner decision (2026-12-09), overrides §1 and §6 on flags:** menu country headings show a **small inline-SVG flag followed by the country name** (e.g. `[CA flag svg] Canada`), with no brackets or code letters. The flag is decorative (`aria-hidden="true"`, no alt text), because the country name next to it is the accessible label. Not emoji (Windows shows letters). Header: unchanged, no flag. Headings (and flags) still appear only when 2 or more countries are launched. Remaining open questions in §9 (2-6) are still to be asked.

> **Owner decision (2026-12-09), group order:** the visitor's country first, using the same browser-locale region as the unit default (`src/helpers/unit-preference.ts`). en-CA sees Canada first; en-US and every other locale see United States first.
>
> **Owner ask (2026-12-09), dev testing controls** (`public/app.js:1608-1830`, the Resort / Dev Scenario / Dev Time panel, dev only):
> - Add a **Visitor country** select: Auto (browser) / United States / Canada. It overrides the locale-derived country for the menu group order and the first-time unit default, so both orders and both unit defaults can be tested without changing the browser language. It must not overwrite a saved unit choice. Dev only, never shipped to prod.
> - Group the **Resort** select by country with `<optgroup label="Canada">` / `<optgroup label="United States">`. Native optgroups can't hold SVG, so the label is text only. Use the same grouping function and order as the menu.
> - Tests: the override changes group order and the unit default; "Auto" keeps the browser behaviour; the control is absent outside dev.

## 1. Recommendation

1. **No flags**, in either the header or the menu. The header subtitle already names the province. The site bans emoji, flag emoji show as letters on Windows, and "CA" reads as California to a US audience.
2. **Group the menu by country, with the country name as a text heading**, and only when 2 or more countries are launched. Prod today has one country, so it shows exactly what it shows now.
3. Add the typed data `country: "US" | "CA"` and `region: { code, name }` to the resort config. Keep the subtitle as a free-text tagline.
4. Rebuild the menu as a disclosure button that opens a list of links grouped under headings. Do it in the same slice, which also fixes the known keyboard bugs. Put the visitor's locale country first.
5. Ship it as a separate slice after the committed fix wave. It works unchanged in the Expo app's SectionList.

## 2. Current state

| What | Where |
|---|---|
| Header markup: `<h1 class="resort-header__name">`, then `<p class="resort-header__subtitle">` taken from `uiTheme.header.subtitle` | `src/helpers/ui-page/page-section-builders.ts:72-73` (subtitle read at `:57`) |
| Header type: name 28px/800 Plus Jakarta Sans. Subtitle 10.4px, `rgba(255,255,255,.7)` **and** `opacity:.7`, so about 49% white over the photo | `src/styles/components/_header.scss:97-119` (opacity at `:115`), measured live |
| Subtitles are free text and not consistent: Crystal says "Mount Rainier National Park" (no state), Summit says "Snoqualmie Pass, Washington", Whistler says "Coast Mountains of British Columbia" | `src/resorts/*/assets/config.ts` (e.g. `whistler-blackcomb/assets/config.ts:25`, `crystal/assets/config.ts:31`) |
| Config has **no country or state/province field**. The only location fields are `timezone` and coordinates | `src/core/resorts/types/index.ts:141-164` |
| Menu data: `ResortPickerEntry {key, name, region}`. `region` is the subtitle string | `src/core/host-policy.ts:40-44`, `:86-96` |
| The menu list is filtered by `ALLOWED_RESORT_KEYS`. When that is empty, `UNLAUNCHED_RESORT_KEYS` (`["whistler-blackcomb"]`) is excluded | `src/core/resorts/types/index.ts:36`, `src/core/resorts/context/resort-context-resolver.ts:59-72`, `:193` |
| The list is injected per request as `window.HOST_POLICY.resorts` | `src/core/server.ts:627` |
| A test checks that Whistler is not in the picker by default | `tests/resort-context-resolver.test.ts:125` |
| Menu render: sorted by name (`localeCompare`). `<ul role="listbox">` with `<li role="option">`. Name and region are concatenated into `innerHTML` without escaping | `public/header-actions.js:197-236` (sort `:204`, roles `:210`, `:230`) |
| Keyboard: the items have no `tabindex` and no key handler. Initial focus goes to the "Cancel" button, which is hidden on desktop. The trigger has no `aria-expanded` | `header-actions.js:105-107`, `:248-270`, `:295-298`. Already logged in `docs/website/05-ui-inventory.md:286-294` and `08-ux-debt-dont-carry.md:183-184` |
| The active row is marked by background colour only, with no check or text | `_site-header.scss:441-443` |
| Desktop popover is 160-260px wide. Mobile sheet is at most 70vh. Rows are at least 44px tall | `_site-header.scss:215-224`, `:257-268`, `:435` |
| Units come from the locale: the first `Intl.Locale(tag).region`, with US/LR/MM giving imperial | `src/helpers/unit-preference.ts:19-34` |
| Caching: the service worker never caches HTML. `HOST_POLICY` is built per request | `public/sw.js:105-121`, `server.ts:627` |
| Copy rule: no emoji in product copy | `docs/website/07-copy-and-tone.md:36`, `08-ux-debt-dont-carry.md:82` |

Live check on localhost:3001 (dev mode lists all 6 resorts): Whistler sorts between Summit and White Pass, so the one Canadian resort sits in the middle of the Washington resorts. With 6 rows the mobile sheet is nearly full.

## 3. Research

| Site | What it does | URL | Verified or inferred |
|---|---|---|---|
| OnTheSnow | Region index with **text country headings** ("United States", "Canada") and state/province links under each. The only flag is the US one in the site switcher, which uses text codes (US, UK, DE…) for country editions | https://www.onthesnow.com/skireport | Verified (fetched) |
| skiresort.info (now skiresort.com) | Groups by continent, then country, then region, with counts. Each entry shows a text location trail ("Europe Austria Tyrol …"). **No flags** | https://www.skiresort.com/en/ski-resorts/ | Verified |
| snow-forecast.com | The resort page has a breadcrumb "Countries > Canada - BC" plus a **small flag image with alt text** ("Ski Canada - BC"). The country picker uses "Canada - British Columbia"-style rows. The "Choose resort" menu is a **flat list** with no headings | https://www.snow-forecast.com/resorts/Whistler-Blackcomb/6day/mid | Verified |
| OpenSnow Explore | Has an "Explore by Country and State" section (its lists load by JS and were not captured). Region lists such as "Tahoe" and "Niseko" are text. No flags in the captured text | https://opensnow.com/explore | Partly verified. The list layout is inferred |
| Ikon Pass | The destination filter **mixes countries and US regions** ("Pacific NW", "Rockies", "Japan"…). Cards show "Town, Country" text. No flags seen | https://www.ikonpass.com/en/destinations | Verified (filter list). Card icons not identified |
| Epic Pass | The official page returned 404 to the fetch. Third-party guides list Whistler under a "Canada" heading, and Vail training tags it "Canada, BC" | https://www.nerdwallet.com/travel/learn/epic-ski-pass | Inferred (secondary sources) |
| Liftie | liftie.info returned 403. The README describes only a flat index plus a `?resorts=a,b` bookmarkable subset. No grouping documented | https://github.com/pirxpilot/liftie | Partly verified (README). The site layout is inferred |
| Apple country selector | Five **text region headings**. Country names in their local language. **No flags** | https://www.apple.com/choose-country-region/ | Verified |
| Smashing Magazine (selector patterns) | Flags are acceptable for **country** choice, not for language. Shows grouped-by-geography selectors (Logitech, Dell tabs) and autocomplete for long lists (Framework) | https://www.smashingmagazine.com/2022/05/designing-better-language-selector/ | Verified |
| Windows flag emoji | Segoe UI Emoji has no flag glyphs, so it shows the two regional-indicator letters (for example "CA") | https://bugzilla.mozilla.org/show_bug.cgi?id=1970980 | Verified (bug report) |

Pattern: ski sites put the country in **text** (headings, breadcrumbs, "Town, Country" lines). Where a flag appears, it is small, sits next to text and has alt text. No ski site checked uses a flag as the only country cue. Grouping by country, then state/province, is the norm on browse pages. Short "choose resort" menus stay flat.

## 4. Impeccable critique notes

- **Invoked:** `impeccable:impeccable` v4.7.1 through the Skill tool. `impeccable context` ran: no PRODUCT.md, existing visual system. Following `reference/critique.md` and `shape.md`.
- **Degraded run, said plainly:** the critique ran single-context. I did not spawn the two isolated sub-agents. The browser overlay injection and the snapshot persistence (`.impeccable/critique/`) were skipped, because the code repo is read-only and this doc is the only file allowed. **Shape** needs `init` to write PRODUCT.md (`BUILD_INIT_REQUIRED`), so it was not run. This plan is written as a shape-style brief with its assumptions marked.
- **Detector:** `impeccable detect --json public/header-actions.js src/helpers/ui-page/page-section-builders.ts` returned `[]` (exit 0). This is likely a false clean: the markup lives in JS strings.
- **Mode:** Operate. The visitor's job is to switch mountains fast. Familiar patterns win, and brand shows in the details.
- Heuristic notes on the header and menu: **visibility of status 2/4** (the current resort is marked by background only). **Consistency 2/4** (listbox semantics on what is page navigation). **Recognition 3/4** (the subtitle carries location, but it is free text and inconsistent). **Minimalism 3/4** (clean, and a flag would be the first ornament). **Flexibility 1/4** (keyboard users cannot choose a resort; no filter).
- **P1:** the keyboard cannot operate the menu. Fix this in the same slice, because the markup is being rebuilt anyway.
- **P2:** the header subtitle is about 49% white at 10.4px over a photo. The estimate is about 4.7:1 on the flat `#14263a`, and it falls below 4.5:1 over the bright snow in the photo. Any glyph added next to it makes this worse.
- **P2:** country is implicit. One Canadian resort sorted among five Washington resorts gives no cue that it is across a border, a currency change and a unit change away.
- Design-specificity view: a flag next to a 28px/800 wordmark-style name reads as travel-booking decoration. It competes with the resort photo, which is the hero. The brand is restrained and text-first, so the country belongs in type, not in a symbol.

## 5. Options compared

| Option | Signal | Cost or risk | Verdict |
|---|---|---|---|
| A. Flag emoji in header and menu | Low: the subtitle already says "British Columbia" | Breaks the no-emoji rule. Shows as "CA"/"US" letters on Windows. Looks different on each OS | Reject |
| B. Inline SVG flag (16×12, 1px hairline, `aria-hidden`) | Low to medium. Most useful in menu headings once there are many countries | One asset per country. The white parts of the Canadian flag vanish on the white menu without a hairline. A loaded symbol, see section 8 risks | Fallback only, if the owner insists. Menu headings only, never the header |
| C. Text country-code badge ("CA") | Ambiguous: for US readers "CA" means California | Small | Reject |
| D. Text country name as a group heading | High, and only where it matters (the menu) | Small. Screen readers read it as words | **Choose** |
| E. Append the country to the header subtitle ("…, Canada") | Medium for international visitors | It is the resort's own page, so it is redundant. It also makes a long tagline longer | Not now. Revisit with an Expo app header |
| F. Flat list as today | OK at 5 resorts in one state | Loses the border signal from the 2nd country onward | Keep for the single-country state |
| G. Country, then state/province headings ("Canada · British Columbia") | Needed once a country spans several states | Two heading levels is overkill for 6 resorts | Add later, at about 2 or more regions in a country or about 12 resorts |

## 6. Chosen design

Header: **unchanged**. No flag and no badge. A separate polish task fixes the double-alpha subtitle contrast.

```
Desktop header (unchanged)                         ┌──────────────┬───┐
  [logo] RESORTSTATUS                              │ More resorts ▾│ ⚙ │
  Whistler Blackcomb                               └──────────────┴───┘
  Coast Mountains of British Columbia
```

Desktop menu (popover anchored to the trigger, 2 or more countries launched; the visitor's locale is en-CA):

```
            ┌──────────────────────────────────┐
            │ CANADA                           │  <- heading, not focusable
            │ ✓ Whistler Blackcomb             │  <- current: check + aria-current
            │   Coast Mountains of British Col…│
            │──────────────────────────────────│
            │ UNITED STATES                    │
            │   Crystal Mountain               │
            │   Mount Rainier National Park    │
            │   Mt. Baker                      │
            │   North Cascades of Washington   │
            │   …Stevens Pass, Summit…, White… │
            └──────────────────────────────────┘
```

Mobile bottom sheet (at most 640px, `<dialog>` with a focus trap):

```
┌────────────────────────────────────┐
│               ────                 │
│           Choose resort            │
│ CANADA                             │  sticky while scrolling
│ ✓ Whistler Blackcomb               │  rows ≥ 48px
│   Coast Mountains of British Col…  │
│ UNITED STATES                      │
│   Crystal Mountain                 │
│   …                                │
│              Cancel                │
└────────────────────────────────────┘
```

Rules:
- **Headings** are small uppercase labels in the menu's muted text colour, meeting at least 4.5:1 on `--color-bg-primary`. Format: "Canada", "United States" (English, from a fixed map). Rendered only when `distinct(country) >= 2`.
- **Group order:** the visitor's locale country first, using the same `Intl.Locale(...).region` source as the units. After that, groups go by resort count, highest first, with ties alphabetical. With no locale match, the default is United States first. The order is computed on the client, so the HTML stays identical for every visitor.
- **Inside a group:** alphabetical by `name`, as today.
- **Rows:** the second line keeps the current subtitle unchanged. Repeated "Washington" under a "United States" heading is acceptable at 5 rows.
- **Current resort:** a check glyph plus `aria-current="page"` as well as the background, so the state does not rely on colour.
- **Scale:**
  - About 12 resorts: add a "Filter resorts" input at the top. It matches name, region name and country name, and shows the empty state "No resorts match "{q}"".
  - About 20-50 resorts: switch to option G headings ("British Columbia, Canada") with a sticky heading per group.
- **Expo app:** the same `groupResorts()` output feeds a `SectionList`, with section headers marked `accessibilityRole="header"`.
  - Home stays ranked by conditions, not grouped. Each row shows a short location line ("Whistler, BC" / "Stevens Pass, WA") built from `region.code`.
  - Country filter chips come later, only when favourites span 2 or more countries.

## 7. Accessibility spec

- **Pattern:** a disclosure, not `menu` or `listbox`. Choosing a resort loads a different page, so the items are navigation links.
  - Trigger: `<button aria-expanded aria-controls="resort-nav">`, with the visible label "More resorts" and the same `aria-label` below 360px.
  - Panel: `<nav id="resort-nav" aria-label="Resorts">`.
  - Each group: `<h2 id="grp-ca">` (visually small), followed by `<ul aria-labelledby="grp-ca">` with `<li><a href="/?resortKey=…">`.
  - Single country: one `<ul>` with no heading.
- **Screen reader output:** "Resorts, navigation. Canada, heading level 2. List, 1 item. Whistler Blackcomb, Coast Mountains of British Columbia, current page, link." If a flag is ever added (option B), it is `aria-hidden="true"` and gets no alt text, because the heading text already says the country.
- **Keyboard:**
  - Tab and Shift+Tab move through the links. Arrow keys are not required for a disclosure; adding Up/Down between links is optional.
  - On open, focus goes to the current resort's link, or the first link.
  - Escape closes the menu and returns focus to the trigger. This fixes the stale `openPopover` read, `header-actions.js:350-356`.
  - Desktop popover: non-modal, and it closes when focus leaves. Mobile sheet: `<dialog>.showModal()` with a real focus trap, and Cancel is the last focusable element.
- **Touch:** rows are at least 48px tall (up from 44). Headings are not interactive and stay out of the tab order.
- **Contrast:** the heading and the second line each reach at least 4.5:1 on the menu background. Separately, the header subtitle must drop either the `opacity:.7` or the 0.7 alpha so it reaches at least 4.5:1 over the brightest overlay pixel.
- **No meaning by colour or symbol alone:** the country is always shown as text, and the current resort has a check plus `aria-current`.
- **Escaping:** build rows with `textContent` or an escape helper. Never concatenate `name`, `region` or the heading into `innerHTML` (`header-actions.js:215-219`).
- **Reduced motion:** keep the existing `prefers-reduced-motion` guard on the sheet (`_site-header.scss:272-274`).

## 8. Implementation plan

**Order:** start only after the fix wave is committed, which it now is (`122a963`). Run it as its own slice on its own branch, with the exact build checked on localhost (curl, Chrome and logs) before the owner deploys. Prod output must be byte-identical in effect, meaning no headings while Whistler is unlaunched.

1. **Data (types):** in `src/core/resorts/types/index.ts`, add the following to `ResortConfig`:
   - `export type CountryCode = "US" | "CA";`
   - `country: CountryCode;`
   - `region: { code: string; name: string };`. The code is the ISO 3166-2 suffix, e.g. `{code:"WA",name:"Washington"}`, `{code:"BC",name:"British Columbia"}`.

   Fill in all 6 `src/resorts/*/config/resort-config.ts`. These fields are required, so the compiler forces each new resort to set them.
2. **Country names:** add `COUNTRY_NAMES: Record<CountryCode,string>` = `{US:"United States", CA:"Canada"}` next to the types. Do not use `Intl.DisplayNames`, because the copy is English-only.
3. **Picker payload:** in `src/core/host-policy.ts:40-96`, add `country`, `countryName` and `regionName` to `ResortPickerEntry`. Keep `region` (the subtitle) for the second line. Keep the allowlist filtering exactly as it is.
4. **Pure grouping function:** create `src/helpers/ui-page/resort-picker-groups.ts`, with `groupResortPickerEntries(entries, localeRegion?) → {showHeadings, groups:[{country, label, entries}]}`.
   - Also extract `getLocaleRegion(locales)` from `unit-preference.ts:19-34` and reuse it there.
   - Export both through `src/helpers/ui-helper.ts` (as `window.UIHelper`).
5. **Menu markup:** in `public/header-actions.js:197-280`, switch to the disclosure markup from section 7 and use the grouping function. Add `aria-expanded`, set focus on open, fix Escape, and use `<dialog>` on mobile. Keep the cookie and `localStorage` write on click, but render real `href`s.
6. **Styles:** in `src/styles/components/_site-header.scss:415-470`, add the heading style, the check, 48px rows and sticky headings in the sheet. Header subtitle contrast fix in `_header.scss:110-119` (a separate commit, its own screenshot check).
7. **Tests:**
   - New file `tests/resort-picker-groups.test.ts`:
     - Positive: US plus CA entries give 2 groups. Locale `en-CA` puts Canada first, `en-US` puts United States first, and no region gives United States first. Entries inside a group are sorted by name.
     - Negative: a single country (prod's 5 WA resorts) gives `showHeadings:false` and one group. Whistler filtered out gives no "Canada" group. An unknown country code fails type-check, and the runtime assert throws.
     - Edge: an empty list gives no groups. One resort gives no heading. An invalid locale tag is skipped, as in `unit-preference`. A name containing `<` renders escaped.
   - Extend `tests/resort-context-resolver.test.ts:125` to check that every entry has `country` and `regionName`, and that `ALLOWED_RESORT_KEYS=...,whistler-blackcomb` yields 2 countries.
   - Add one test that every `ALL_RESORT_KEYS` config has a valid `country` and `region.code`.
   - Extend the `unit-preference-locale` tests so they still pass after the extraction.
8. **Verify:** `npm test`, a build, then localhost on these four views, saving screenshots under `.superpowers/sdd/…`:
   - `?resortKey=stevens-pass` (one country: there must be no headings);
   - the dev 6-resort list;
   - mobile at 390px;
   - a keyboard-only pass with VoiceOver.

**Risks:**
- Per-resort upkeep is 2 typed fields, enforced by the compiler.
- Flags are political symbols (Taiwan, Kosovo, disputed regions, ski areas in occupied territory). Text names avoid most of this, and choosing no flags avoids picking sides.
- Caching: the HTML is not cached and the list is per request, so ordering by locale on the client adds no cache variance.
- Gating leak: if headings were derived from all configs rather than the filtered entries, a "Canada" heading would appear in prod. Task 7 tests for this.
- Throwaway: the Expo web build replaces this page later. Keep the web change small, and port `groupResortPickerEntries` as-is.

## 9. Open questions for the owner

1. Do you agree: no flags anywhere, and the country shown as a text heading in the menu only?
2. Group order: the visitor's locale country first, or always United States first?
3. Heading wording: "United States" or "USA"?
4. Keep the menu's second line as the current subtitle, or shorten it once grouped (drop "of Washington")?
5. Should the picker keyboard and focus fixes ship in this same slice, or as a separate one?
6. Fix the header subtitle contrast (49% white at 10.4px) now as a polish task, or leave it for the Expo redesign?
