# 06 - 7-day snow forecast spec (the preserved asset)

Purpose: specify the website's 7-day elevation forecast so the new Expo app (iOS, Android, web) can rebuild it. The temperature heat scale and its blended column transitions are LOCKED by owner decision D9 and must render identically on every surface; everything else here is documented as-is and is open for redesign.
Source of truth: `is-stevens-open` (paths below are relative to it). Machine-readable extraction: [assets/forecast-heat-reference.json](assets/forecast-heat-reference.json). Related: [05-ui-inventory.md](05-ui-inventory.md), [07-copy-and-tone.md](07-copy-and-tone.md), [08-ux-debt-dont-carry.md](08-ux-debt-dont-carry.md).

## Status at a glance

| Part | Status | Section |
|---|---|---|
| Temperature heat scale (14 bins, Celsius, integer-rounded input) | **LOCKED (D9)** | 3.1 |
| 50% neighbor blend rendered as a 90deg left-mid / color / right-mid gradient, edge-to-edge, rows touching | **LOCKED (D9)** | 3.2-3.4 |
| Text-on-heat color rule (`#f4f4f4` at <= -9 / >= 9, else luminance rule) | Kept with D9 for parity; contrast flaw listed as OPEN in 5 | 3.5 |
| Snow bar, rain bar | Candidate to keep, owner to confirm | 3.6 |
| Layout, selector, day expansion, typography, modal shell, legend, interaction | OPEN for redesign | 2, 5 |
| Data model and sources | Carry, with flagged data gaps | 1 |

---

## 1. Data

### 1.1 Pipeline

| Step | What happens | Source |
|---|---|---|
| Entry point | `fetchElevationForecast7Day(resortKey, pointsByElevation, options)` fetches NWS and Open-Meteo in parallel. Returns `null` if NWS fails (Open-Meteo alone never produces a forecast). | `src/services/elevation-forecast/service.ts:80-99` |
| Primary: NOAA/NWS | `api.weather.gov/points/{lat},{lon}` then the gridpoint `forecastGridData` layers `temperature`, `windChill`, `quantitativePrecipitation`, `snowfallAmount`, one gridpoint per elevation (base / mid / upper). | `src/fetchers/forecast/noaa/noaa-elevation-forecast.ts:95-97,389-409,906` |
| Condition text | NWS hourly forecast (`forecastHourly`) of the **mid** point only, reused for all three elevations. Representative hour per bucket: AM 10:00, PM 13:00, Night 19:00; expanded buckets use their start hour. | `noaa-elevation-forecast.ts:951-980,1133-1137` |
| Gap-fill: Open-Meteo | Hourly `temperature_2m, snowfall, precipitation, apparent_temperature, weathercode`, `forecast_days=7`, `timezone=auto`. Fills only null cells (default) or overwrites all numeric cells when `preferOpenMeteo: true`. WMO codes become short-forecast strings. | `src/fetchers/forecast/meteo/open-meteo-elevation.ts:64,75-81`; `service.ts:115-151,223-299` |
| `preferOpenMeteo` | Only Mt. Baker (NWS grid elevation does not match terrain). | `src/resorts/mt-baker/providers/index.ts:83` |
| Per-cell provenance | `meta.sourceName` = `"NOAA"`, `"NOAA+Open-Meteo"` or `"Open-Meteo"`. **Never shown in the UI.** | `src/core/types.ts:256-259`; `service.ts:292-295` |
| Caching | NWS gridpoints: `max(getForecastCacheTTL(), 6 h)`. Open-Meteo: 30 min per `resort:elevation`. On NWS failure a stale copy is returned with `isStaleFallback: true`. | `noaa-elevation-forecast.ts:47,134,1053,1088,1126`; `service.ts:36` |
| Gridpoint coordinates | Per resort, e.g. `STEVENS_GRIDPOINTS` from `src/resorts/stevens/coordinates/coordinates.ts`. | `src/resorts/stevens/providers/index.ts:46-50` (same pattern for summit, white-pass, mt-baker) |

### 1.2 Payload shape (`ElevationForecast7Day`, `src/core/types.ts:207-283`)

| Field | Type / units | Notes |
|---|---|---|
| `fetchedAt`, `lastChecked` | ISO strings | `fetchedAt` drives the stale message. |
| `isFresh`, `isStaleFallback` | boolean | Stale shows "Using cached data from {time}" under the grid. |
| `source` | `"NOAA_NWS_GRIDPOINTS"` | Constant even when Open-Meteo filled values. |
| `points.{base,mid,upper}` | `{lat, lon}` | |
| `days[]` | 7 entries, `datePt` = `YYYY-MM-DD` in Pacific time, starting today PT | `FORECAST_DAYS = 7` (`noaa-elevation-forecast.ts:45,1025`) |
| `days[].{base,mid,upper}` | `ElevationDay`: `snowIn`, `liquidPrecipIn`, `tempMaxF`, `tempMinF`, `chillMinF` | **Imperial** daily totals. Used only by the entry tile (section 6). |
| `detailsByDateAndElevation[datePt][elevationKey]` | `ElevationDetails` | **Metric**. Drives the grid. |
| `ElevationDetails.summary` / `.expanded` | `{columns[], rows[]}` | `modeDefault: "summary"` |
| `columns[]` | `{key, label, weatherCode?, isDaytime?}` | `weatherCode` is an NWS `shortForecast` string, not a numeric code. |
| `rows[]` | `{key: "snow"\|"liquid"\|"max"\|"min"\|"chill", values: (number\|null)[]}` | One value per column. |

### 1.3 Periods (columns)

| Mode | Key | Label | Hours PT (as defined) | Hours actually aggregated | Source |
|---|---|---|---|---|---|
| Summary (collapsed) | `am` | AM | 07-13 | 07-13 | `noaa-elevation-forecast.ts:337`; `service.ts:47-51` |
| | `pm` | PM | 13-19 | 13-19 | `:338` |
| | `night` | Night | 19-07 | **19-24** (clamped to the calendar day) | `:339,422-440` |
| Expanded | `t0700` | 7 AM | 07-10 | 07-10 | `:343` |
| | `t1000` | 10 AM | 10-13 | 10-13 | `:344` |
| | `t1300` | 1 PM | 13-16 | 13-16 | `:345` |
| | `t1600` | 4 PM | 16-19 | 16-19 | `:346` |
| | `t1900` | 7 PM | 19-22 | 19-22 | `:347` |
| | `t2200` | 10 PM | 22-07 | **22-24** | `:348` |

Data gap to resolve in the data phase (not a UI decision): `buildBucketRange` clamps any bucket that wraps past midnight to the end of the day (`noaa-elevation-forecast.ts:422-440`; Open-Meteo twin at `service.ts:451-476`). So **00:00-07:00 PT is in no column**, while the daily totals (`days[]`) do include it (`splitIntervalByPtDay`, `noaa-elevation-forecast.ts:222-237`). Overnight snow before the lifts open is the most decision-relevant number for a morning-of app. One more wrinkle: when gap-fill runs, `recomputeDailyTotals` replaces the daily totals with the sum of the three summary buckets (`service.ts:333-365`), so gap-filled days lose 00-07 from their totals too, and the two kinds of day disagree.

### 1.4 Metrics per period

| Row key | Aggregation over the bucket | Stored unit | Displayed as | Formatter |
|---|---|---|---|---|
| `snow` | Time-weighted sum of overlapping intervals (NWS `snowfallAmount`; Open-Meteo `snowfall` cm x10) | mm | imperial: in, metric: cm; 1 decimal; `—` if <= 0 or rounds to 0.0 | `elevation-forecast.ts:117-126` |
| `liquid` | Weighted sum (NWS `quantitativePrecipitation`; Open-Meteo `precipitation`) | mm | in or mm; 1 decimal; `—` if <= 0 | `:131-140` |
| `max` | Max overlapping `temperature` | °C | integer °F or °C with `°` | `:145-151` |
| `min` | Min overlapping `temperature` | °C | same | same |
| `chill` | Min overlapping NWS `windChill`; Open-Meteo gap-fill uses `apparent_temperature` (not the same quantity) | °C | same | same |

Aggregation rules cited from `service.ts:301-327` ("same aggregation strategy as the NOAA fetcher"). Missing value (`null`/non-finite) renders `—` in muted gray with no heat color (`elevation-forecast.ts:337-342`, `_elevation-forecast.scss:835-838`).

---

## 2. Layout today

Rendered by `buildElevationForecastGrid` (`src/helpers/ui-tiles/elevation-forecast.ts:462-542`) inside the shell from `renderElevationForecastForModal` (`:548-608`), wired by `initNoaaElevationForecastModal` (`public/app.js:808-992`). Opened from the "Today's Forecast" tile (section 6). Modal title "7-Day Elevation Forecast", or "Elevation Forecast" when only the station fallback exists (`public/app.js:592-650`).

### 2.1 Structure (top to bottom)

1. Elevation selector: segmented control, `role="tablist"` `aria-label="Select elevation"`, width `min(100%, 360px)` (`elevation-forecast.ts:577-595`; `_elevation-forecast.scss:224-302`).
2. Hidden message "Elevation data unavailable" (`aria-live="polite"`) (`elevation-forecast.ts:596-598`).
3. Grid: fixed metrics column + horizontal scroller of 7 day cards.
4. Stale line "Using cached data from {formatTimestamp(fetchedAt)}" (no CSS rule exists for `.elevation-forecast-stale`, so it is unstyled) (`:573-575`).
5. Disclaimer: "**Note:** Before traveling, check the full official NOAA forecast and current conditions for the {noaaAreaLabel}." with a link to the resort's NOAA MapClick URL (`:604-606`).

### 2.2 Elevation selector

| Behavior | Detail | Source |
|---|---|---|
| Segments | Base (`base`, altitude icon LOW), Mid (`mid`, MEDIUM), Peak (`upper`, HIGH) | `elevation-forecast.ts:439-447` |
| Default | Mid. If Mid has no data on any day, the first enabled segment; if none, the first segment | `public/app.js:874-890` |
| Disabled | A segment is disabled when no day has details for that key: class `is-disabled` (opacity .5, `not-allowed`), `aria-disabled="true"`. It is still focusable and clickable; activating it shows the "Elevation data unavailable" message and does nothing else | `app.js:857-872,966-976`; `_elevation-forecast.scss:262-265` |
| Switching | Enter/Space/click. Resets the expanded day to none and scroll to 0. Hides the message | `app.js:976-991` |
| Selected style | `--color-gray-100` fill, inset 1px ring `rgba(74,85,104,.35)`, `aria-selected="true"` | `_elevation-forecast.scss:256-260` |
| Gaps | `role="tab"` without `tabpanel`, roving tabindex or arrow keys | `elevation-forecast.ts:580,593` |

### 2.3 Grid skeleton

| Element | Spec | Source |
|---|---|---|
| Metrics column (fixed, outside the scroller) | Icon + uppercase label per row: "Snow (in\|cm)", "Rain (in\|mm)", "Max (°F\|°C)" with up-arrow glyph, "Min (...)" with down-arrow, "Chill (...)" with thermometer icon. Labels 0.5rem (8px). Two spacers align it with day header and weather row. | `elevation-forecast.ts:255-323`; `_elevation-forecast.scss:667-677,746-801` |
| Scrolled state | When `scrollLeft > 0` the grid gets `is-scrolled`; metric labels collapse (opacity 0, max-width 0, `scaleX(.6)`) leaving icons only. State survives re-render on expand | `app.js:915-947`; `_elevation-forecast.scss:804-816` |
| Scroller | `overflow-x: auto`, `scrollbar-gutter: stable`, `role="region"` `aria-label="NOAA elevation forecast grid"` `tabindex="0"` | `elevation-forecast.ts:534`; `_elevation-forecast.scss:625-632` |
| Day group | Seven groups side by side, `gap: 0`. Each is a card: `--color-gray-50` fill, 1px `--color-border-light` (#e2e8f0) border, radius 8px, padding 8px. Non-last cards drop their right border | `_elevation-forecast.scss:369-383,635-651` |
| Day header | 28px tall: calendar icon + "Mon - Dec 8" (weekday, " - ", month day, PT) + expand/collapse icon button (`aria-expanded`, `aria-label="Expand Mon - Dec 8"`) | `elevation-forecast.ts:90-112,454-457,509-521`; `_elevation-forecast.scss:354,385-472` |
| Period columns | CSS grid, `repeat(3 or 6, var(--elev-col-width))`, `--elev-col-width: 58px`. Collapsed day 174px wide, expanded 348px. White inner panel, radius 6px, `overflow: hidden`. Each column has a 1px left border, transparent on the first and #e2e8f0 on the others | `_elevation-forecast.scss:474-504,635-641` |
| Expansion | One expanded day at a time. Toggling the open day collapses it; toggling another moves the expansion. Full re-render with scroll position preserved | `app.js:891,949-960` |
| Column padding | `--elev-forecast-col-padding: var(--space-3)` = 8px. Row height 32px. Row gap `--space-2` = 6px. Column header 15px | `_elevation-forecast.scss:614-623`; `src/styles/abstracts/_variables.scss:111-112` |

### 2.4 Rows inside each period column (top to bottom)

| Row | Height | Content | Source |
|---|---|---|---|
| Header | 15px | "AM" / "PM" / "Night" or "7 AM" ... "10 PM", 0.7rem/600, centered | `elevation-forecast.ts:393`; `_elevation-forecast.scss:695-702` |
| Condition | 62px | 40px weather icon (clear-night moon 30px) + normalized label, 0.5rem (8px), max 2 lines, 18px slot. `aria-label` is the raw NWS string | `elevation-forecast.ts:388-391`; `_elevation-forecast.scss:705-744` |
| Snow | 32px | Bar + value (3.6) | `elevation-forecast.ts:376-379` |
| Rain | 32px, touches Snow | Bar + value (3.6) | `:380-383`; `_elevation-forecast.scss:892-894` |
| Max | 32px | Heat cell (3) | `:345-362,385` |
| Min | 32px, touches Max | Heat cell | `_elevation-forecast.scss:860-862` |
| Chill | 32px, touches Min | Heat cell | same |

Each data cell carries `aria-label="{Elevation} · {Day} · {Period} · {Metric label}: {value}"` (`elevation-forecast.ts:364-372`).

Condition label normalization (`normalizeWeatherLabel`, `elevation-forecast.ts:36-81`): it strips hedges ("Slight Chance", "Chance of", "Likely", "Areas Of", "Patchy", "Scattered", "Isolated", "Periods Of", "Occasional", "Intermittent", "Widespread") and keeps only the part before " then ". Mixed precipitation becomes "Wintry Mix" or "Wet Snow", rain or snow with thunderstorms becomes "Storms", and "Snow Showers" / "Rain Showers" become "Snow" / "Rain". The result is title-cased. Carry this function as-is. Probability is deliberately dropped from the label; whether to show it some other way is an open design question.

---

## 3. LOCKED (D9) - temperature heat scale and blend

Everything in 3.1-3.4 is extracted by script from source and must be reproduced exactly. Applies to the Max, Min and Chill rows. The same Celsius bins are used whatever the unit setting.

### 3.1 Heat table

Extraction command (read-only; transpiles the source functions with the repo's own TypeScript 5.9.3, executes them, and cross-checks a static parse of the `if` ladder for every integer -60..60):

```sh
node scripts/extract-forecast-heat.cjs ../is-stevens-open > docs/website/assets/forecast-heat-reference.json
# full script: Appendix A. It slices tempColorCelsius / getReadableTextColor / blendHexColors /
# getSnowFill / getLiquidFill out of the .ts files by name, runs ts.transpileModule() and evaluates them,
# then reads the SCSS blocks by selector. Result: tempColorCelsiusCheck.mismatchesVsExecutedSource = []
```

Output (input = `Math.round(°C)`; text color and WCAG contrast computed from the executed rule):

| °C (rounded) | Approx °F range | Hex | RGB | Text | Contrast | Source |
|---|---|---|---|---|---|---|
| <= -17 | < 2.3 | `#b5179b` | 181, 23, 155 | `#f4f4f4` | 5.36:1 | `src/helpers/unit-converter.ts:82` |
| -16 | 2.3 .. < 4.1 | `#b5179f` | 181, 23, 159 | `#f4f4f4` | 5.32:1 | `src/helpers/unit-converter.ts:80` |
| -15 .. -9 | 4.1 .. < 16.7 | `#7109b6` | 113, 9, 182 | `#f4f4f4` | 7.9:1 | `src/helpers/unit-converter.ts:78` |
| -8 .. -6 | 16.7 .. < 22.1 | `#0078b7` | 0, 120, 183 | `#ffffff` | 4.81:1 | `src/helpers/unit-converter.ts:76` |
| -5 .. 0 | 22.1 .. < 32.9 | `#59d2fd` | 89, 210, 253 | `#2d3748` | 6.89:1 | `src/helpers/unit-converter.ts:74` |
| 1 .. 3 | 32.9 .. < 38.3 | `#c1fdfb` | 193, 253, 251 | `#2d3748` | 10.68:1 | `src/helpers/unit-converter.ts:72` |
| 4 | 38.3 .. < 40.1 | `#fff4df` | 255, 244, 223 | `#2d3748` | 10.99:1 | `src/helpers/unit-converter.ts:70` |
| 5 | 40.1 .. < 41.9 | `#ffcd90` | 255, 205, 144 | `#2d3748` | 8.21:1 | `src/helpers/unit-converter.ts:68` |
| 6 | 41.9 .. < 43.7 | `#ffb76b` | 255, 183, 107 | `#2d3748` | 6.99:1 | `src/helpers/unit-converter.ts:66` |
| 7 | 43.7 .. < 45.5 | `#ffa652` | 255, 166, 82 | `#2d3748` | 6.18:1 | `src/helpers/unit-converter.ts:64` |
| 8 | 45.5 .. < 47.3 | `#ff8d21` | 255, 141, 33 | `#2d3748` | 5.19:1 | `src/helpers/unit-converter.ts:62` |
| 9 | 47.3 .. < 49.1 | `#ff7b00` | 255, 123, 0 | `#f4f4f4` | 2.36:1 | `src/helpers/unit-converter.ts:60` |
| 10 | 49.1 .. < 50.9 | `#ff6f00` | 255, 111, 0 | `#f4f4f4` | 2.54:1 | `src/helpers/unit-converter.ts:58` |
| >= 11 | >= 50.9 | `#ff6a00` | 255, 106, 0 | `#f4f4f4` | 2.61:1 | `src/helpers/unit-converter.ts:56` |

Notes:
- Input is clamped to -50..50 before lookup (`unit-converter.ts:47-51`); irrelevant at real-world values.
- Every inline hex comment in the source matches its `rgb` array (`commentMatchesRgb: true` for all 14).
- -16 (#b5179f) and <= -17 (#b5179b) differ by 4 in the blue channel: visually identical, but locked, so reproduce both.
- The function also accepts `{alpha}` and returns `rgba()`; the forecast never passes it.

### 3.2 Source: `tempColorCelsius`

`src/helpers/unit-converter.ts:39-86` (verbatim)

```ts
/**
 * Temperature color scale (Celsius)
 * Centralized palette used by the NOAA 7-day elevation forecast.
 */
export function tempColorCelsius(
  tempC: number,
  opts: TempColorOptions = {}
): string {
  const minC = opts.minC ?? -50;
  const maxC = opts.maxC ?? 50;
  const alpha = opts.alpha;

  const t = clamp(tempC, minC, maxC);

  let rgb: [number, number, number];

  if (t >= 11) {
    rgb = [255, 106, 0]; // #ff6a00 (above 10)
  } else if (t >= 10) {
    rgb = [255, 111, 0]; // #ff6f00
  } else if (t >= 9) {
    rgb = [255, 123, 0]; // #ff7b00
  } else if (t >= 8) {
    rgb = [255, 141, 33]; // #ff8d21
  } else if (t >= 7) {
    rgb = [255, 166, 82]; // #ffa652
  } else if (t >= 6) {
    rgb = [255, 183, 107]; // #ffb76b
  } else if (t >= 5) {
    rgb = [255, 205, 144]; // #ffcd90
  } else if (t >= 4) {
    rgb = [255, 244, 223]; // #fff4df
  } else if (t >= 1) {
    rgb = [193, 253, 251]; // #c1fdfb
  } else if (t >= -5) {
    rgb = [89, 210, 253]; // #59d2fd
  } else if (t >= -8) {
    rgb = [0, 120, 183]; // #0078b7
  } else if (t >= -15) {
    rgb = [113, 9, 182]; // #7109b6
  } else if (t >= -16) {
    rgb = [181, 23, 159]; // #b5179f
  } else {
    rgb = [181, 23, 155]; // #b5179b
  }

  return typeof alpha === "number" ? rgbToRgba(rgb, alpha) : rgbToHex(rgb);
}
```

### 3.3 Source: blend, contrast, and per-cell style

`src/helpers/ui-tiles/elevation-forecast.ts:153-197` (verbatim)

```ts
/**
 * Get readable text color for temperature background
 */
function getReadableTextColor(hex: string): string {
  if (!hex || hex[0] !== "#" || hex.length !== 7) return "#2d3748";
  const r = Number.parseInt(hex.slice(1, 3), 16);
  const g = Number.parseInt(hex.slice(3, 5), 16);
  const b = Number.parseInt(hex.slice(5, 7), 16);
  if ([r, g, b].some((v) => Number.isNaN(v))) return "#2d3748";
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance < 140 ? "#ffffff" : "#2d3748";
}

function hexToRgb(hex: string): [number, number, number] | null {
  const normalized = hex.trim().toLowerCase();
  if (!normalized.startsWith("#")) return null;
  const raw = normalized.slice(1);
  const hexValue = raw.length === 3
    ? raw.split("").map((c) => c + c).join("")
    : raw;
  if (hexValue.length !== 6) return null;
  const r = Number.parseInt(hexValue.slice(0, 2), 16);
  const g = Number.parseInt(hexValue.slice(2, 4), 16);
  const b = Number.parseInt(hexValue.slice(4, 6), 16);
  if ([r, g, b].some((v) => Number.isNaN(v))) return null;
  return [r, g, b];
}

function rgbToHex([r, g, b]: [number, number, number]): string {
  const to2 = (x: number) => x.toString(16).padStart(2, "0");
  return `#${to2(r)}${to2(g)}${to2(b)}`;
}

function blendHexColors(a: string, b: string, weight = 0.5): string {
  const rgbA = hexToRgb(a);
  const rgbB = hexToRgb(b);
  if (!rgbA || !rgbB) return a;
  const w = Math.max(0, Math.min(1, weight));
  const mix: [number, number, number] = [
    Math.round(rgbA[0] + (rgbB[0] - rgbA[0]) * w),
    Math.round(rgbA[1] + (rgbB[1] - rgbA[1]) * w),
    Math.round(rgbA[2] + (rgbB[2] - rgbA[2]) * w),
  ];
  return rgbToHex(mix);
}
```

Per-cell computation (inside `buildElevationColumn`):

`src/helpers/ui-tiles/elevation-forecast.ts:345-362` (verbatim)

```ts
    const tempStyle = m.isTemp && value != null && !isUnavailable
      ? (() => {
          const rounded = Math.round(value);
          const bg = tempColorCelsius(rounded);
          const leftValue = values[columnIndex - 1];
          const rightValue = values[columnIndex + 1];
          const leftColor = typeof leftValue === "number" && isFinite(leftValue)
            ? tempColorCelsius(Math.round(leftValue))
            : bg;
          const rightColor = typeof rightValue === "number" && isFinite(rightValue)
            ? tempColorCelsius(Math.round(rightValue))
            : bg;
          const leftMid = blendHexColors(leftColor, bg, 0.5);
          const rightMid = blendHexColors(bg, rightColor, 0.5);
          const text = rounded <= -9 || rounded >= 9 ? "#f4f4f4" : getReadableTextColor(bg);
          return ` style="--noaa-temp-color: ${bg}; --noaa-temp-left-mid: ${leftMid}; --noaa-temp-right-mid: ${rightMid}; --noaa-temp-text: ${text};"`;
        })()
      : "";
```

SCSS that paints it:

`src/styles/components/_elevation-forecast.scss:841-862` (verbatim)

```scss
.elev-forecast-details-cell-temp {
  background-color: var(--noaa-temp-color, transparent);
  background-image: linear-gradient(
    90deg,
    var(--noaa-temp-left-mid, var(--noaa-temp-color, transparent)) 0%,
    var(--noaa-temp-color, transparent) 50%,
    var(--noaa-temp-right-mid, var(--noaa-temp-color, transparent)) 100%
  );
  align-self: stretch;
  border-radius: 0;
  padding: 0;
  margin-left: calc(-1 * var(--elev-forecast-col-padding));
  margin-right: calc(-1 * var(--elev-forecast-col-padding));

  .elev-forecast-details-value {
    color: var(--noaa-temp-text, inherit);
  }
}

.elev-forecast-details-cell-temp + .elev-forecast-details-cell-temp {
  margin-top: calc(-1 * var(--elev-forecast-row-gap));
}
```

### 3.4 Behavior rules (normative)

| # | Rule | Evidence |
|---|---|---|
| H1 | Bin lookup uses the **Celsius** value rounded to the nearest integer with `Math.round` (so -2.5 becomes -2 and 2.5 becomes 3). Neighbors are rounded the same way before lookup. | `elevation-forecast.ts:347-355` |
| H2 | Imperial users see the same bins. The printed number is °F (`Math.round(F)`), but the color comes from rounded °C. So 34°F (1.1°C) and 37°F (2.8°C) share #c1fdfb, while 32°F (0°C) is #59d2fd. | `:145-151,347-348` |
| H3 | `leftMid = blend(leftNeighborColor, cellColor, 0.5)` and `rightMid = blend(cellColor, rightNeighborColor, 0.5)`. Each RGB channel is `Math.round(a + (b - a) * 0.5)`. The mix is in gamma-encoded sRGB with no linearization. | `:186-197,357-358` |
| H4 | Paint: `background-color: cellColor` plus `linear-gradient(90deg, leftMid 0%, cellColor 50%, rightMid 100%)`. Two adjacent cells meet at the same mid color, so the row reads as one continuous blended strip. | `_elevation-forecast.scss:841-848` |
| H5 | Edge-to-edge: the heat cell has `margin-left/right: calc(-1 * var(--elev-forecast-col-padding))` (8px), so it fills the column's full inner width. It also has `border-radius: 0` and `padding: 0`. | `:849-853` |
| H6 | Rows stack with no gap. Each heat row after the first gets `margin-top: calc(-1 * var(--elev-forecast-row-gap))` (6px), so Max, Min and Chill form one solid 96px block. Rows blend horizontally only; there is no vertical blending. | `:860-862` |
| H7 | Neighbors come only from the same row of the same day: each day builds its own `rowMap`, and `values[columnIndex ± 1]` goes out of range at the day's edges. | `elevation-forecast.ts:349-350,488-507` |
| H8 | First column of a day: `leftColor = cellColor`, so the left half is flat. Last column: `rightMid = cellColor`, so the right half is flat. The same applies when a neighbor is `null` or non-finite. This gives a **hard edge at every day boundary**. The day cards are also physically apart (8px card padding on each side plus borders), so the strip visibly breaks between days. | `:351-356`; `_elevation-forecast.scss:375-383` |
| H9 | Expanding a day changes its columns from 3 to 6. Blends are recomputed within the new column set, and the other days are unchanged. | `elevation-forecast.ts:481-488` |
| H10 | Cells with no value get no heat color: muted `—`, transparent background. A missing neighbor falls back to flat (H8). | `:338-345`; `_elevation-forecast.scss:835-838` |
| H11 | Inside the day's white panel, every column after the first has a 1px `#e2e8f0` left border. The heat cell sits inside it, so a 1px light hairline crosses the strip at each column boundary, exactly where the two mid colors meet. Whether this hairline is part of the locked look is an **owner question**. The colors and the blend are locked; the hairline comes from the column chrome. | `_elevation-forecast.scss:493-499` |

### 3.5 Text on heat (parity rule, contrast flaw open)

- `text = rounded <= -9 || rounded >= 9 ? "#f4f4f4" : getReadableTextColor(cellColor)` (`elevation-forecast.ts:359`). `getReadableTextColor` uses `0.2126R + 0.7152G + 0.0722B` on 0-255 channels: below 140 gives `#ffffff`, otherwise `#2d3748` (`:156-164`).
- Text color is chosen from the **cell center** color only. Near the edges the blended background can be lighter or darker than the center.
- Value text: 0.7rem (11.2px), weight 600, centered (`_elevation-forecast.scss:822-833,901-904`).
- Measured contrast (table above): the forced `#f4f4f4` on the warm bins (9, 10, >= 11 °C) gives **2.36-2.61:1**, which fails WCAG AA. A luminance rule alone would have chosen dark text for #ff7b00 (luminance about 142). Changing this is an OPEN item (5.10). Until the owner decides, reproduce the current rule for parity.

### 3.6 Snow and rain bars (candidate to keep, owner to confirm; NOT locked)

| Property | Snow | Rain (liquid) | Source |
|---|---|---|---|
| Fill fraction | `clamp(mm / 100, 0, 1)`; full at 100 mm (about 3.9 in of snow) | `clamp(mm / 10, 0, 1)`; full at 10 mm | `elevation-forecast.ts:202-215` |
| Minimum visible fill | 2% when 0 < fraction < 0.02 | same | same |
| Zero / missing | 0 fill, text `—` | same | `:376-383,117-140` |
| Cell background | `#dfe3ea` | `var(--color-gray-50, #f9fafb)`, which resolves to **#f8fafc** | `_elevation-forecast.scss:878-884`; `_variables.scss:55` |
| Divider | `border-bottom: 1px solid #c0c7d1` on the snow cell; rain sits directly under it, forming one band | | `_elevation-forecast.scss:887-894` |
| Fill paint | `linear-gradient(to top, #ffffff, #ffffffe0)` | `linear-gradient(to top, #c2deed, #c2deed55)` | `:1006-1019` |
| Fill geometry | Grows from the bottom. Height `calc((100% - 2px) * fill)`, inset 2px left and right, radius 3px 3px 0 0. Track radius 5px 5px 0 0. Cell padding-top 4px | same | `:864-875,972-1003` |
| Value | Centered over the bar, 0.7rem/600, `--color-text-primary` | same | `:995-1002` |

Design-spec discrepancy: `design/features/ui-add-vertical-bars-for-forecast-values.md:23` specifies the liquid fill as `#90d8ff`, but the shipped code uses `#c2deed`. The code is what users see.

---

## 4. Platform translation for the locked part

### 4.1 Shared pure-TS module `forecast-heat`

One platform-neutral module, imported by native and web alike. No React, no CSS, no DOM.

```ts
// packages/forecast-heat (name indicative)
export const HEAT_BINS: ReadonlyArray<{ minC: number | null; maxC: number | null; hex: string }>; // from assets/forecast-heat-reference.json
export function heatColor(tempC: number): string;            // Math.round, clamp -50..50, bin lookup
export function blendHex(a: string, b: string, w = 0.5): string; // per-channel Math.round, sRGB
export function heatText(tempC: number): string;             // current parity rule (3.5)
export type HeatCellPaint = { color: string; leftMid: string; rightMid: string; text: string };
export function heatRow(valuesC: ReadonlyArray<number | null>): Array<HeatCellPaint | null>; // H7, H8, H10 inside one day
```

- Generate `HEAT_BINS` from `assets/forecast-heat-reference.json`, or hand-write it and add a test asserting equality with that file. Add a unit test that walks every integer -60..60 against `perDegreeExecuted`, and another that pins H2 (°F input converts to °C first).
- `heatRow` takes one day's row and returns paints. Callers never compute neighbors themselves. That is how the day-boundary rule (H7/H8) stays identical across platforms.

### 4.2 Native (iOS, Android)

```tsx
<LinearGradient
  colors={[p.leftMid, p.color, p.rightMid]}
  locations={[0, 0.5, 1]}
  start={{ x: 0, y: 0.5 }}
  end={{ x: 1, y: 0.5 }}
  style={{ height: 32, marginHorizontal: -colPadding }}
>
  <Text style={{ color: p.text }}>{label}</Text>
</LinearGradient>
```

- Use `expo-linear-gradient`. Horizontal is `start {x:0}` to `end {x:1}`, the same as CSS `90deg` for a rectangle. Set `y` equal on both ends.
- Put a solid `backgroundColor: p.color` under the gradient to match `background-color` (it guards against sub-pixel seams).
- Rows sit flush with no gap (H6). Use `borderRadius: 0`.
- Interpolation: CSS gradients and expo-linear-gradient both interpolate in gamma-encoded sRGB by default. Do not opt into OKLab, `in oklch` or any other color-space interpolation on web.

### 4.3 Web (react-native-web or DOM)

- With react-native-web, `expo-linear-gradient` renders a CSS `linear-gradient` with the same stops. Emit `linear-gradient(90deg, leftMid 0%, color 50%, rightMid 100%)` plus `background-color: color`, exactly as in `_elevation-forecast.scss:841-848`.
- If a DOM-only web build ever exists, it must use the same `forecast-heat` module and CSS.

### 4.4 Parity test

1. Fixture: one day with 3 summary columns and one expanded day with 6 columns. Values chosen to cross bin edges, e.g. Max `[-9.4, -8.6, 0.4, 0.6, 3.5, 9.2]`, Min with a `null`, Chill spanning -17..-15.
2. Render the grid on the iOS simulator, the Android emulator and web (Playwright) at a fixed width and 1x/2x/3x scale.
3. Sample pixels at each cell's center and at the left and right column edges just inside the boundary, then compare to `heatRow` output. Tolerance: ΔE2000 <= 1 (or per-channel ±2) for centers. Edges must equal the blend midpoint within the same tolerance. Assert flat halves at day boundaries and next to `null`.
4. Unit-level: snapshot `heatRow` output for the fixture on all platforms (pure TS, so it must be byte-identical).
5. Run in CI. Per project rule, also run on the emulator before any phone build.

---

## 5. Known flaws: OPEN for redesign

The owner decides these in the design phase. Do not silently change them in the port. The D9 colors and blend stay locked whatever is decided here.

| # | Flaw | Evidence | Direction to evaluate |
|---|---|---|---|
| 5.1 | No legend or key for the heat colors | No legend markup in `elevation-forecast.ts:462-608` | Compact scale strip with °C/°F ticks generated from `HEAT_BINS` |
| 5.2 | Color-only temperature cue: the number is printed, but bins have no non-color signal and no textual "freezing / thaw" marker | `:345-362` | Mark the 0°C crossing, e.g. a freezing-line marker, label or pattern |
| 5.3 | Uneven bins: 1-3°C is one color (#c1fdfb), -15..-9 is one color, while 4..10 has a new color every degree | 3.1 table | Keep the colors (locked); explain the bands in the legend |
| 5.4 | °F users see Celsius bins: bin edges fall at odd °F values (with rounding, edges sit at half-degrees Celsius: 32.9°F, 38.3°F, 40.1°F, ...) | H2 | Legend in the user's unit with honest edges |
| 5.5 | Hard edge and physical gap at day boundaries (H8), and a 1px hairline at column boundaries (H11) | `_elevation-forecast.scss:375-383,493-499` | Owner decides whether to blend across days. That would change H7, so it needs explicit D9 sign-off |
| 5.6 | 8px text: metric labels and condition labels at 0.5rem; values and headers at 0.7rem (11.2px) | `_elevation-forecast.scss:734,760,696,828` | Minimum 12-13px on mobile; Dynamic Type / font scaling |
| 5.7 | No hover or tap detail on a cell: values are fixed and there is no per-period breakdown, provenance (`sourceName`) or probability | `elevation-forecast.ts:334-393` | Tap a cell or column for a detail sheet |
| 5.8 | Modal is not full-screen on mobile: `min-width: min(860px, 100vw - 24px)`, `max-width: min(92vw, 1800px)`, a centered dialog with 12px gutters | `src/styles/components/_modal.scss:77-83` | Full-screen route or sheet on phones |
| 5.9 | Legacy dead classes `.temp-cold-1..5`, `.temp-neutral`, `.temp-warm-1..5` are not referenced by any TS/JS (this is an older palette, not D9): cold-1 `#cfe2ff`/text `#1e3a8a`, cold-2 `#a7c7ff`/`#1e3a8a`, cold-3 `#6fa8ff`/`#102a5f`, cold-4 `#3f78e0`/white, cold-5 `#1f4fbf`/white, neutral `--color-gray-200`/text-primary, warm-1 `#fed7aa`/`#7c2d12`, warm-2 `#fdba74`/`#7c2d12`, warm-3 `#fb923c`/`#7c2d12`, warm-4 `#f97316`/`#7c2d12`, warm-5 `#dc2626`/white | `_elevation-forecast.scss:910-965` | Do not port |
| 5.10 | Warm-end text contrast 2.36-2.61:1 (`#f4f4f4` on orange) | 3.5 | Owner decides whether the text rule is part of D9. Recommendation: lock the backgrounds, fix the text |
| 5.11 | A second temperature color system: `_temperature-bands.scss` text colors on temperatures outside the grid (used by the entry tile, section 6). T0 (< -10°C) `#4651ff`; T1 (-10..< -6) `#3a7bc8`; T2 (-6..< -3) `#3a7bc8`; T3 (-3..< 0) `#3a7bc8`; T4 (0..< 5) `var(--color-text-primary)` = #2d3748; T5 (>= 5) `#c2410c`. Bands use unrounded °C | `src/styles/components/_temperature-bands.scss:9-36`; `src/helpers/unit-converter.ts:100-124,283-309` | Not locked. Decide whether the app needs it at all, or derive any temperature tint from `forecast-heat` |
| 5.12 | Selector a11y: `role="tab"` with no arrow keys or tabpanel. Disabled segments stay focusable and their only feedback is a status message | 2.2 | Proper segmented control semantics |
| 5.13 | Data: 00:00-07:00 missing from all columns and "Night" mislabeled (1.3); chill semantics differ between NWS and Open-Meteo (1.4); provenance hidden | 1.3, 1.4 | Fix in the data layer before design locks the column set |
| 5.14 | Stale message is unstyled and sits below the grid | `elevation-forecast.ts:573-575` (no `.elevation-forecast-stale` rule in SCSS) | Global freshness indicator (see 08) |
| 5.15 | Station-forecast fallback is a different visual language ("Station Forecast" details tile, "Full NOAA Forecast" link) with no heat colors | `elevation-forecast.ts:615-676` | Degrade within the same grid instead |

---

## 6. Entry tile: "Today's Forecast"

| Aspect | Behavior | Source |
|---|---|---|
| Position | 2nd At-a-Glance tile (after Weather) | `src/helpers/ui-helper.ts:765` (see 05) |
| Title | `forecastUi.todayForecastTitle` = "Today's Forecast" (all resorts) | `src/resorts/*/forecast/forecast-ui.ts:8` |
| Data | `elevationForecast7Day.days[0].mid`: `tempMaxF`, `tempMinF`, `snowIn`, `liquidPrecipIn` (imperial daily totals, 00-24 PT) | `src/helpers/ui-weather/index.ts:166-183` |
| Rows | "↑{high} ↓{low}" (either may be absent), snowflake icon + snow, raindrop icon + liquid. Snow and liquid show `—` when <= 0 | `:187-218,146-159` |
| Temperature color | **Not** the D9 heat scale: temperatures go through `formatTemperature(..., true)`, which wraps them in `temp-band-T0..T5` text colors (5.11) | `:137-141`; `src/helpers/ui-formatting/formatting-helpers.ts:155-163` |
| CTA | Button "7-Day Forecast" (`sevenDayCta`), `data-modal-trigger="forecast"`, `aria-label="View NOAA forecast"` (does not match the visible text) | `ui-weather/index.ts:228-230` |
| Fallback 1 (no 7-day data, station periods exist) | Label = first NWS period name (else "Upcoming"), icon, short forecast, temp; CTA "Forecast" opens the station-forecast modal | `:235-267`; `app.js:610-615` |
| Fallback 2 (nothing) | Label "Forecast", value "Unavailable", CTA "Forecast"; modal body "Forecast data unavailable." | `:270-281`; `app.js:616` |
| Modal | Opens section 2 with Mid preselected; the mid default matches the tile's mid numbers | `app.js:592-650` |

---

## Appendix A. Extraction script (verbatim, read-only against the source repo)

The script is committed at `scripts/extract-forecast-heat.cjs`. Run with Node 24 from the repo root: `node scripts/extract-forecast-heat.cjs ../is-stevens-open`. The script needs the source repo's `node_modules/typescript`. It writes nothing; redirect stdout to regenerate `assets/forecast-heat-reference.json`. Re-run it if the source ever changes. The asset must not be hand-edited.

```js
#!/usr/bin/env node
// Extracts the 7-day forecast heat scale (D9) from is-stevens-open source.
// Read-only: reads source files, transpiles the pure functions in memory with the
// repo's own TypeScript, executes them, and prints JSON to stdout.
// Usage: node extract-forecast-heat.cjs <path-to-is-stevens-open>
"use strict";
const fs = require("fs");
const path = require("path");

const root = path.resolve(process.argv[2] || ".");
const ts = require(path.join(root, "node_modules/typescript"));

const UC = "src/helpers/unit-converter.ts";
const EF = "src/helpers/ui-tiles/elevation-forecast.ts";
const SCSS = "src/styles/components/_elevation-forecast.scss";

const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8").split("\n");
const ucLines = read(UC);
const efLines = read(EF);
const scssLines = read(SCSS);

// Return {start,end,text} (1-based lines) of a top-level function by name.
function fnSpan(lines, name) {
  const re = new RegExp(`^(export\\s+)?function\\s+${name}\\s*\\(`);
  const start = lines.findIndex((l) => re.test(l));
  if (start < 0) throw new Error(`function ${name} not found`);
  let end = start;
  while (end < lines.length && lines[end] !== "}") end++;
  return { start: start + 1, end: end + 1, text: lines.slice(start, end + 1).join("\n") };
}
function lineOf(lines, re) {
  const i = lines.findIndex((l) => re.test(l));
  if (i < 0) throw new Error(`pattern ${re} not found`);
  return { line: i + 1, text: lines[i].trim() };
}
function scssBlock(lines, selector, last = false) {
  const start = last ? lines.findLastIndex((l) => l.trim() === `${selector} {`) : lines.findIndex((l) => l.trim() === `${selector} {`);
  if (start < 0) throw new Error(`selector ${selector} not found`);
  let depth = 0, end = start;
  for (let i = start; i < lines.length; i++) {
    depth += (lines[i].match(/{/g) || []).length - (lines[i].match(/}/g) || []).length;
    if (depth === 0) { end = i; break; }
  }
  return { start: start + 1, end: end + 1, text: lines.slice(start, end + 1).join("\n") };
}
function load(code, exportNames) {
  const js = ts.transpileModule(code, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const fn = new Function("exports", `${js}\nreturn { ${exportNames.join(", ")} };`);
  return fn({});
}

// ---- 1. Heat scale: execute tempColorCelsius from source ----
const ucSpans = ["clamp", "rgbToHex", "rgbToRgba", "tempColorCelsius"].map((n) => fnSpan(ucLines, n));
const ucTypes = ucLines.slice(ucLines.findIndex((l) => /^export type TempColorOptions/.test(l)), ucLines.findIndex((l) => /^function clamp/.test(l))).join("\n");
const { tempColorCelsius } = load(ucTypes + "\n" + ucSpans.map((s) => s.text).join("\n\n"), ["tempColorCelsius"]);
const tcc = ucSpans[3];

// Static parse of branches (for line numbers and cross-check).
const branches = [];
for (let i = tcc.start - 1; i < tcc.end; i++) {
  const m = ucLines[i].match(/t >= (-?\d+)\)/);
  const r = (ucLines[i + 1] || "").match(/rgb = \[(\d+), (\d+), (\d+)\];\s*\/\/\s*(#[0-9a-f]{6})/i);
  if (m && r) branches.push({ threshold: Number(m[1]), rgb: [+r[1], +r[2], +r[3]], commentHex: r[4].toLowerCase(), line: i + 2 });
  if (/^\s*\} else \{/.test(ucLines[i])) {
    const r2 = (ucLines[i + 1] || "").match(/rgb = \[(\d+), (\d+), (\d+)\];\s*\/\/\s*(#[0-9a-f]{6})/i);
    if (r2) branches.push({ threshold: null, rgb: [+r2[1], +r2[2], +r2[3]], commentHex: r2[4].toLowerCase(), line: i + 2 });
  }
}
const toHex = (rgb) => "#" + rgb.map((x) => x.toString(16).padStart(2, "0")).join("");

// Bins over integer Celsius (the renderer always passes Math.round(value)).
const bins = branches.map((b, idx) => {
  const prev = branches[idx - 1];
  const minC = b.threshold; // null => open-ended low (clamped at -50)
  const maxC = idx === 0 ? null : prev.threshold - 1; // null => open-ended high (clamped at 50)
  const hex = toHex(b.rgb);
  return { minC, maxC, hex, rgb: b.rgb, sourceLine: `${UC}:${b.line}`, commentMatchesRgb: b.commentHex === hex };
}).reverse(); // coldest first

// Cross-check every integer -60..60 against executed source.
const mismatches = [];
for (let c = -60; c <= 60; c++) {
  const bin = bins.find((b) => (b.minC === null || c >= b.minC) && (b.maxC === null || c <= b.maxC));
  if (!bin || bin.hex !== tempColorCelsius(c)) mismatches.push(c);
}

// ---- 2. Text rule + blend: execute from elevation-forecast.ts ----
const efSpans = ["getReadableTextColor", "hexToRgb", "rgbToHex", "blendHexColors", "getSnowFill", "getLiquidFill"].map((n) => fnSpan(efLines, n));
const ef = load(efSpans.map((s) => s.text).join("\n\n"), ["getReadableTextColor", "blendHexColors", "getSnowFill", "getLiquidFill"]);
const textLine = lineOf(efLines, /const text = rounded <= .* \? "#[0-9a-f]+" : getReadableTextColor\(bg\)/i);
const tm = textLine.text.match(/rounded <= (-?\d+) \|\| rounded >= (-?\d+) \? "(#[0-9a-f]+)"/i);
const lumLine = lineOf(efLines, /const luminance = /);
const lm = lumLine.text.match(/([\d.]+) \* r \+ ([\d.]+) \* g \+ ([\d.]+) \* b/);
const thrLine = lineOf(efLines, /return luminance < \d+ \?/);
const thm = thrLine.text.match(/luminance < (\d+) \? "(#[0-9a-f]+)" : "(#[0-9a-f]+)"/i);
const textFor = (rounded) => (rounded <= +tm[1] || rounded >= +tm[2] ? tm[3] : ef.getReadableTextColor(tempColorCelsius(rounded)));

const leftMidLine = lineOf(efLines, /const leftMid = blendHexColors\(/);
const rightMidLine = lineOf(efLines, /const rightMid = blendHexColors\(/);
const ratio = Number(leftMidLine.text.match(/, ([\d.]+)\)/)[1]);
const styleLine = lineOf(efLines, /--noaa-temp-color: \$\{bg\}/);

// ---- 3. Bars ----
const snowFill = fnSpan(efLines, "getSnowFill");
const liquidFill = fnSpan(efLines, "getLiquidFill");
const divisor = (span) => Number(span.text.match(/valueMm \/ (\d+)/)[1]);
const minFill = (span) => Number(span.text.match(/fill < ([\d.]+) \? ([\d.]+)/)[2]);
const decl = (block, prop) => { const m = block.text.match(new RegExp(`\\n\\s*${prop}:\\s*([^;]+);`)); return m ? m[1].trim() : null; };

const cellTemp = scssBlock(scssLines, ".elev-forecast-details-cell-temp");
const cellTempStack = scssBlock(scssLines, ".elev-forecast-details-cell-temp + .elev-forecast-details-cell-temp");
// Two separate .elev-forecast-details-cell-snow blocks exist; collect both.
const snowBlocks = [];
scssLines.forEach((l, i) => { if (l.trim() === ".elev-forecast-details-cell-snow {") { let j = i; while (scssLines[j].trim() !== "}") j++; snowBlocks.push({ start: i + 1, end: j + 1, text: scssLines.slice(i, j + 1).join("\n") }); } });
const liquidCell = scssBlock(scssLines, ".elev-forecast-details-cell-liquid", true);
const snowBar = scssBlock(scssLines, ".elev-forecast-details-snow-bar");
const liquidBar = scssBlock(scssLines, ".elev-forecast-details-liquid-bar", true);
const barShellStart = scssLines.findIndex((l) => l.trim() === ".elev-forecast-details-snow-bar,");
let barShellEnd = barShellStart; { let d = 0; for (let i = barShellStart + 1; i < scssLines.length; i++) { d += (scssLines[i].match(/{/g) || []).length - (scssLines[i].match(/}/g) || []).length; if (d === 0 && /}/.test(scssLines[i])) { barShellEnd = i; break; } } }
const barShell = { start: barShellStart + 1, end: barShellEnd + 1, text: scssLines.slice(barShellStart, barShellEnd + 1).join("\n") };

const snowBg = snowBlocks.map((b) => decl(b, "background")).find(Boolean);
const snowDivider = snowBlocks.map((b) => decl(b, "border-bottom")).find(Boolean);
const snowFillBg = snowBar.text.match(/background: (linear-gradient\([^;]+\));/)[1];
const snowFillH = snowBar.text.match(/height: ([^;]+);/)[1];
const liquidFillBg = liquidBar.text.match(/background: (linear-gradient\([^;]+\));/)[1];
const liquidFillH = liquidBar.text.match(/height: ([^;]+);/)[1];
const liquidCellBg = decl(liquidCell, "background");

// WCAG 2.x contrast (informational; not part of the source).
const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const relL = (hex) => { const n = parseInt(hex.slice(1, 7), 16); return 0.2126 * lin(n >> 16) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255); };
const contrast = (a, b) => { const [x, y] = [relL(a), relL(b)].sort((p, q) => q - p); return Math.round(((x + 0.05) / (y + 0.05)) * 100) / 100; };
const varsLines = read("src/styles/abstracts/_variables.scss");
const gray50 = lineOf(varsLines, /--color-gray-50:/);
// Per-degree convenience table, executed from source.
const perDegree = [];
for (let c = -25; c <= 15; c++) perDegree.push({ c, hex: tempColorCelsius(c), text: textFor(c) });

const out = {
  source: `${UC}:${tcc.start}-${tcc.end}; ${EF}:${efSpans[0].start}-${efSpans[0].end},${efSpans[3].start}-${efSpans[3].end},${styleLine.line - 13}-${styleLine.line}; ${SCSS}:${cellTemp.start}-${cellTempStack.end},${snowBlocks[0].start}-${barShell.end},${snowBar.start}-${liquidBar.end}`,
  extractedAt: "2026-12-08",
  extractedBy: "node extract-forecast-heat.cjs <is-stevens-open> (transpiles and executes the source functions; static parse cross-checked)",
  locked: "D9: heat scale + neighbor blend must render identically on web, iOS, Android",
  inputRule: {
    description: "Renderer passes Math.round(valueCelsius) into tempColorCelsius for the cell and for each neighbor. Imperial users see the same Celsius bins; only the printed number is converted.",
    roundingSource: `${EF}:${lineOf(efLines, /const rounded = Math.round\(value\);/).line}`,
    clampC: { min: -50, max: 50, source: `${UC}:${tcc.start + 4}-${tcc.start + 5}` },
  },
  tempColorCelsius: bins.map(({ minC, maxC, hex, rgb, sourceLine, commentMatchesRgb }) => {
    const probe = minC ?? maxC; const text = textFor(probe);
    return { minC, maxC, hex, rgb, text, wcagContrastTextOnHex: contrast(text, hex), sourceLine, commentMatchesRgb };
  }),
  tempColorCelsiusCheck: { integersTested: "-60..60", mismatchesVsExecutedSource: mismatches },
  textRule: {
    source: `${EF}:${textLine.line}`,
    code: textLine.text,
    forcedLight: { whenRoundedCAtMost: +tm[1], whenRoundedCAtLeast: +tm[2], color: tm[3] },
    otherwise: {
      function: `getReadableTextColor (${EF}:${efSpans[0].start}-${efSpans[0].end})`,
      luminance: { r: +lm[1], g: +lm[2], b: +lm[3], channelScale: "0-255 sRGB, no linearization", source: `${EF}:${lumLine.line}` },
      threshold: +thm[1], below: thm[2], atOrAbove: thm[3], invalidHexFallback: thm[3],
    },
  },
  blend: {
    ratio,
    channelRounding: "Math.round per RGB channel",
    leftMid: { code: leftMidLine.text, source: `${EF}:${leftMidLine.line}` },
    rightMid: { code: rightMidLine.text, source: `${EF}:${rightMidLine.line}` },
    neighborRule: "Neighbors are values[columnIndex-1] and values[columnIndex+1] of the same metric row of the same day (one rowMap per day). Missing/non-finite neighbor, first column (left) and last column (right) use the cell's own color, i.e. no blend on that side.",
    neighborSource: `${EF}:${lineOf(efLines, /const leftValue = values\[columnIndex - 1\]/).line}-${rightMidLine.line}`,
    gradient: {
      cssSource: `${SCSS}:${cellTemp.start}-${cellTemp.end}`,
      angle: "90deg",
      stops: [{ color: "leftMid", at: 0 }, { color: "cellColor", at: 0.5 }, { color: "rightMid", at: 1 }],
      background: "background-color = cellColor underneath the gradient",
      edgeToEdge: decl(cellTemp, "margin-left") + " / " + decl(cellTemp, "margin-right") + " (column padding --elev-forecast-col-padding = var(--space-3) = 8px)",
      rowStacking: `${SCSS}:${cellTempStack.start}-${cellTempStack.end} margin-top: calc(-1 * var(--elev-forecast-row-gap)) so Max/Min/Chill rows touch`,
      rowHeight: "var(--elev-forecast-row-height) = 32px",
    },
  },
  perDegreeExecuted: perDegree,
  snowBar: {
    status: "candidate to keep, owner to confirm (not locked)",
    fill: { formula: `clamp(mm / ${divisor(snowFill)}, 0, 1); if 0 < fill < ${minFill(snowFill)} then ${minFill(snowFill)}`, fullAtMm: divisor(snowFill), minFill: minFill(snowFill), source: `${EF}:${snowFill.start}-${snowFill.end}` },
    cellBackground: snowBg, divider: snowDivider,
    fillBackground: snowFillBg, fillHeight: snowFillH,
    cellSource: `${SCSS}:${snowBlocks.map((b) => `${b.start}-${b.end}`).join(",")}`,
    barSource: `${SCSS}:${barShell.start}-${barShell.end},${snowBar.start}-${snowBar.end}`,
    track: { radius: decl(barShell, "border-radius"), fillInsetPx: 2, fillRadius: "3px 3px 0 0" },
    valueText: "number printed centered over the bar, 0.7rem/600, color var(--color-text-primary)",
    zeroValueText: "— (em dash) when mm <= 0 or rounds to 0.0",
  },
  rainBar: {
    status: "candidate to keep, owner to confirm (not locked)",
    fill: { formula: `clamp(mm / ${divisor(liquidFill)}, 0, 1); if 0 < fill < ${minFill(liquidFill)} then ${minFill(liquidFill)}`, fullAtMm: divisor(liquidFill), minFill: minFill(liquidFill), source: `${EF}:${liquidFill.start}-${liquidFill.end}` },
    cellBackground: liquidCellBg,
    cellBackgroundResolved: `${gray50.text.match(/#[0-9a-f]{6}/i)[0]} (--color-gray-50 is defined at src/styles/abstracts/_variables.scss:${gray50.line}, so the #f9fafb fallback never applies)`,
    fillBackground: liquidFillBg, fillHeight: liquidFillH,
    barSource: `${SCSS}:${liquidBar.start}-${liquidBar.end}`,
    designSpecDiscrepancy: "design/features/ui-add-vertical-bars-for-forecast-values.md:23 says fill #90d8ff; shipped code uses #c2deed",
  },
};
process.stdout.write(JSON.stringify(out, null, 2) + "\n");
```

---

## Carry into the app

- **Lock (D9):** the 14-bin `tempColorCelsius` table, integer rounding in °C, the 50% sRGB neighbor blend, and the 90deg `leftMid / color / rightMid` paint with a solid `color` underneath. Cells run edge-to-edge and Max/Min/Chill stack flush. Neighbors come only from within the same day, with flat halves at day edges and next to missing values. All of it comes from one shared pure-TS `forecast-heat` module that is tested against `assets/forecast-heat-reference.json`, and it has a pixel parity test on iOS, Android and web.
- **Keep for parity until the owner rules otherwise:** the text-on-heat rule (with its warm-end contrast flaw flagged), and the snow and rain bars (100 mm / 10 mm full scale, 2% minimum, `#dfe3ea` / `#c0c7d1` / white fill, `#c2deed` fill).
- **Carry as logic:** the period definitions, Mid as the default elevation, disabled-elevation detection, `normalizeWeatherLabel`, the unit formatting (1 decimal for precipitation, integer temperatures, `—` for zero or missing), and the per-cell accessible label pattern.
- **Fix before or while porting (data, not design):** cover 00:00-07:00 or label Night honestly; keep daily totals consistent with the buckets; expose `sourceName` and `fetchedAt`; settle what "chill" means for the Open-Meteo gap-fill.
- **Redesign freely:** modal versus full screen, selector, day expansion, typography (no 8px text), legend, tap detail, freshness display, fallback states. Decide the hairline (H11), cross-day blending (5.5) and the text rule (5.10) explicitly with the owner, because each one touches D9.
- **Do not port:** `.temp-cold-*`, `.temp-warm-*`, `.temp-neutral`, the unstyled stale line, or the separate station-forecast visual language. Do not port the `temp-band` system without a decision.
