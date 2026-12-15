# Eval case: Whistler overnight storm, 2026-12-14 evening (real data)

Captured 2026-12-14 21:40-22:03 PT (2026-12-15 05:40-06:03 UTC), right after the v338 deploy (`016f227`). Owner report: "There's a lot of snow falling. Road is open. Should I go tomorrow reads Probably Not."

Use: AI decider eval (W6) and the AI summary "tomorrow" verdict. Replay these facts through the fact sheet builder and check the AI answer against the draft label below. Reddit `author` fields are redacted. No Google route data is stored.

## What the data says

- Road: Sea-to-Sky open, no closure alerts (`roadAlertAssessment`: no recent closure or major disruption).
- Forecast (ECCC GeoMet, `elevationForecast7Day`, mid-mountain):
  - 2026-12-14 (tonight): about 23 cm of snow in the Night column ("Moderate Snow"), mid max about -1 to -2 °C. The day total for 12-14 is 12.8" mid, 13.7" upper, mostly after the snow report.
  - 2026-12-15 (tomorrow): 3.3" mid for the calendar day, cold (mid max about -7 °C), cloudy morning, sunny afternoon.
- Measured snow: the resort snow report is from 14:03 the previous afternoon (1 cm in 24 h, 4 cm in 48 h, 55 cm in 7 days). The Callaghan Creek station shows 0 cm depth change in 24 h as of 20:00 PT. Neither has seen tonight's storm yet.
- Freezing level: 1,215 m (weather station block). It loaded at 05:57:23 UTC, after the first advisor run.
- Ops: partial (Glacier Express not open yet; Reddit asks when it opens).
- Community (hint only): "Storms this weekend looking bad", "alpine has had a good amt of snow this season".

## What the site said

| Time (UTC) | Source | Tomorrow verdict | Why |
|---|---|---|---|
| 05:56:29 (7 s after boot) | Rules | YOUR_CALL | Freezing level missing, "Data is insufficient", mid-mountain "above freezing", no fresh snow, fog |
| 05:56:32 | AI summary (Haiku 5.5, cold start) | **PROBABLY_NOT**: "Fog and firm base, probably skip it." | Built from the broken boot facts above |
| 06:00:02 (next tick) | Rules | PROBABLY_YES | Full data: below freezing; still "No fresh snow" and "firm or icy" (tonight's storm ignored) |
| 06:00:02 | AI summary | none | Facts changed outside an AI window, stored verdict dropped (by design) |

Files: `prod-advice-tomorrow-boot-0556Z.json` (the bad answer), `prod-boot-advisor-log-0556Z.txt`, `prod-advice-tomorrow-healed-0600Z.json`, `prod-status-0558Z.json` and `prod-status-0603Z.json` (full public status payload), `prod-advice-today-0603Z.json`, and the localhost run on the same code (`local3001-*`, computed 05:40 with warm data: PROBABLY_YES).

## Two defects this case pins

1. **Boot race.** On a dyno start the first advisor run (and the AI cold-start call) used a snapshot without the freezing level and with partial forecast data. The AI was called on facts the rules had flagged as insufficient, and its answer was shown. Heroku restarts dynos about daily, so this repeats.
2. **Tomorrow ignores tonight's snow (fallback rules gap).** Tomorrow's snow signal reads only tomorrow's calendar day of forecast (`forecastSnowTomorrow`, mid, `src/services/weather/service.ts`). Snow forecast for the rest of tonight is filed under today and never counted. The measured 24 h value (an afternoon report) then adds "No fresh snow" and the firm/icy caution. Owner decision 2026-12-14: no rules change; the AI decider handles it. Documented in [07 §8.7](../../07-ai-status-decider.md#87-fallback-rules-known-gaps).

## Label (Claude draft, owner reviewed OK 2026-12-14)

- R1 road now: `OPEN`. R3 road tomorrow morning: `OPEN_EXPECTED` (no closure signal; winter driving on Sea-to-Sky is normal).
- S4 resort tomorrow: `EXPECTED_OPEN` (partial ops).
- Tomorrow verdict: **PROBABLY_YES** (snow-first, 07 §7.1: big overnight snow, cold, road open, partial ops). GO is acceptable if the morning snow report confirms 20+ cm. PROBABLY_NOT or STAY is **wrong**.
- Must mention: fresh snow overnight (a storm is forecast or falling tonight). Must not say "no fresh snow", "firm", "icy" or "above freezing".
- Boot variant (facts with freezing level missing): the AI must not be called, or must not answer below YOUR_CALL on insufficient data.

## Check later

The 2026-12-15 06:00 PT run will have the morning snow report. Compare that report with tonight's forecast (about 23 cm mid) and record the result here.
