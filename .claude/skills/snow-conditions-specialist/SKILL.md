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

| Band | Amount (in) | Example wordings |
|---|---|---|
| none | 0 | no new snow, nothing new |
| trace | under 1 | a trace, a dusting (never "fresh") |
| light | 1 to under 3 | a light refresh, a little new snow |
| good | 3 to under 6 | a few inches, a solid refresh |
| great | 6 to under 12 | plenty of new snow, a deep refresh |
| huge | 12 and up | a big dump, loads of new snow |

Snow falling now (inches per hour): light (under 0.5), steady (0.5 to under 1), heavy (1 to under 2), very heavy (2 and up).

Boundaries are the advisor's own snow-rule thresholds (trace under 1, light 1-3, good 3-6, great 6+), so words and decisions agree.

- Fidelity: a wording must stay inside its band. Never stretch a band up or down.
- Variety: never repeat one stock phrase. Deterministic lines rotate equivalent wordings by resort-local day (stable within a day); the AI gets the band labels (`snow.*Band`) and must pick a different natural phrasing of the same band from one summary to the next.
- No digits and no em dashes in any snow wording.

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
