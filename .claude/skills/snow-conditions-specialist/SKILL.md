---
name: snow-conditions-specialist
description: Domain knowledge for interpreting snowfall data, snow quality classification, accumulation patterns, dense snow detection, and cross-source verification. Use during AI advisor prompt engineering, eval case labeling and grading, push-alert wording, test fixture creation, and shadow mode output evaluation. Not a runtime component.
type: specialist
metadata:
  author: Matheus Goncalves
  version: 1.0.0
  category: domain-knowledge
  tags:
    - snow
    - snowfall
    - conditions
    - quality
    - accumulation
    - ai-summary
---

# Snow Conditions Specialist

Domain knowledge for evaluating snow signals in the AI summary pipeline. Use this skill when writing or reviewing AI prompts, building test fixtures, or evaluating shadow mode output quality for snow-related scenarios.

## Purpose

Provide structured reasoning about snow conditions so the AI analyst produces accurate, grounded text. This skill does not run at production runtime. It informs development decisions.

## Allowed Inputs

All inputs come from normalized domain contracts. Never reference provider-specific field names.

- `snow.recentSnowfall24hIn`, `snow.recentSnowfall6hIn`, `snow.recentSnowfall1hIn`: measured accumulation from interval timeseries
- `snow.forecastSnowIn`: forecast snow for the evaluation period
- `snow.lowRecentSnowfall`: boolean, true when recent accumulation is below the significant threshold
- `snow.recentSnowfallUnknown`: boolean, true when snowfall data is unavailable or stale
- `snow.denseSnowRisk`: boolean, true when snow-to-liquid ratio is below 8:1 with significant accumulation
- `weather.forecastPrecipType`: SNOW, RAIN, MIXED, NONE, UNKNOWN
- `weather.freezingLevelM`: current or forecast freezing level in meters
- `flags.nearFreezingVolatility`: boolean, temps near 0C with precipitation

## Snow Quality Classification

### Fresh/Powder
- Recent 24h snowfall >= 6 inches AND cold temps (below freezing across mountain)
- Snow-to-liquid ratio >= 10:1 indicates light, dry snow
- Best when freezing level is well below base elevation

### Dense/Heavy Snow
- `denseSnowRisk` is true: significant snow (>= 6 inches) with high liquid content (>= 0.75 inches), ratio < 8:1
- Produces cement-like, leg-burning snow
- Still rideable but significantly different experience than powder
- Often occurs during warm Pacific storms with snow levels near or oscillating around mid-mountain

### Packed Powder
- Light recent snow (1-5 inches) on a firm base
- Cold temps preserving surface quality
- Groomed runs will ride well, ungroomed may be thin

### Firm/Hardpack
- No recent snow, cold temps
- Groomed surfaces ride well early, can become icy late in the day
- Low recent snowfall flag will be true

### Variable
- Mixed signals across elevation zones
- Rain at base, snow at peak (freezing level between base and peak)
- Near-freezing volatility flag true

### Wet/Spring
- Warm temps (above freezing at mid-mountain)
- Rain mixing with snow, or previously frozen surface softening
- Best early in the day before solar warming

## Accumulation Windows

- 1-hour: active storm signal. If > 1 inch/hour, heavy snowfall in progress.
- 6-hour: recent storm signal. Good indicator of current surface conditions.
- 24-hour: daily accumulation. Primary metric for "how much snow fell."
- Forecast: forward-looking. Less reliable for today, primary signal for tomorrow.

## Cross-Source Verification

When interval timeseries shows light snowfall but forecast says heavy snow:
- Storm may be arriving but not yet captured in measurements
- AI should note the expected incoming snow but not overstate current surface conditions

When measurements show heavy snow but forecast says rain:
- Freezing level may be rising. Surface could transition from snow to rain.
- AI should flag the transition risk

## Snow Amounts in Words (owner decision 2026-12-14)

The advisor (deterministic lines and AI prose) never shows absolute snow numbers: the snow tiles own the numbers, and a second copy drifts from them. Text names the band instead. Single source of truth: `src/advisor/snow-words.ts` in the server repo.

Each amount is banded on its own scale, so the band agrees with the advisor's snow rules for that kind of amount:

| Band | Measured, last day or hours (in) | Forecast, today or tomorrow (in) | Upper elevation, past few days (in) |
|---|---|---|---|
| none | 0 | 0 | 0 |
| trace | under 1 | under 1 | under 1 |
| light | 1 to under 3 | 1 to under 4 | 1 to under 3 |
| good | 3 to under 6 | 4 to under 8 | 3 to under 8 |
| great | 6 to under 12 | 8 to under 12 | 8 to under 18 |
| huge | 12 and up | 12 and up | 18 and up |

Stock wordings per band (each size word lives in one band only):

| Band | Wordings |
|---|---|
| none | nothing measurable, none to speak of |
| trace | a trace, a dusting, just a skiff (never "fresh", "powder" or "new snow") |
| light | a light refresh, a light coating, a little snow |
| good | a solid refresh, a good refill, a decent coat |
| great | a deep refresh, plenty of snow, a generous refill |
| huge | a big dump, loads of snow, a huge refill |

Snow falling now (inches per hour): light (under 0.5), steady (0.5 to under 1), heavy (1 to under 2), very heavy (2 and up). Wordings: light snow, light flurries; steady snow, snow coming down steadily; heavy snow, snow coming down hard; very heavy snow, snow pouring down.

- Fidelity: a wording must stay inside its band. Never stretch a band up or down.
- Variety: never repeat one stock phrase. Deterministic lines rotate the wordings above by resort-local day (stable all day, so a page refresh does not flip words). The AI gets the band labels (`snow.recentSnow24hBand`, `recentSnow6hBand`, `snowingNowBand`, `forecastSnowBand`) and a daily `snow.wordingStyle` (plain, vivid or understated); it writes its own phrase for the band in that tone instead of copying the stock list.
- Never use "new snow", "fresh" or "powder" wording for a trace: the AI trace check rejects it.
- No digits and no em dashes in any snow wording.
- The model input carries bands only: the raw snow amounts (station and resort-reported) become bands in what the model reads, and the numeric check also rejects spelled-out amounts ("a foot of snow", "a few inches").

## Forbidden Assumptions

- Never reference provider names (NOHRSC, WRH, Synoptic, NOAA) in any output
- Never assume snowfall at one elevation applies uniformly across the mountain
- Never treat forecast snow as equivalent to measured snow for today's assessment
- Never state a specific snow-to-liquid ratio in user-facing text
- Never state a snow amount as a number in advisor text (name the band, see above)
- Never infer snow quality from temperature alone without precipitation data

## How to Use This Skill

- When writing prompts: ensure the system prompt accounts for the difference between measured and forecast snow
- When building test fixtures: create scenarios covering all quality classifications above
- When reviewing shadow output: check that the AI correctly distinguishes dense snow from powder, handles freezing level transitions, and does not overstate forecast-only signals for today
