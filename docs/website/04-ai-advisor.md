# 04 - AI advisor (current website behavior)

Purpose: a short, factual description of the AI advisor as it works today in `is-stevens-open`. Paths are relative to that repo (read-only); line numbers were checked at commit `678dc0f`. The full analysis covers the guardrail inventory, the root causes of the four mistake types, call volume and evidence from history. It is in [../ai/00-current-pipeline.md](../ai/00-current-pipeline.md). The replacement design is in [../ai/01-target-architecture.md](../ai/01-target-architecture.md).

Labels: **[MEASURED: code]** is read from source; **[ESTIMATE]** is an approximation. No production logs were available.

## What it does

The rules engine produces a verdict for each resort, for today and for tomorrow. The AI step then asks Claude for its own verdict and prose for that same resort and day. In live mode the AI's verdict and text replace the engine's on the tile.

| Stage | Where | Behavior [MEASURED: code] |
|---|---|---|
| Rules engine | `src/advisor/ResortConditionsAdvisor.ts:358-856` | Hard stops, quality bracket, friction caps, blizzard and night caps, major-lift floor. The result is served at once from an in-memory cache. |
| Gates | `src/services/ai-summary/ai-summary-service.ts:129-170` | The AI is skipped when it is disabled, the key is missing, `resortClosed` is true, during quiet hours (23:30-03:00), or outside a schedule window. **Only resort-closed skips the AI.** A closed road, extreme alert, rain, missing data, power outage or not-operating state still calls the model, and the model may override them. |
| Schedule | `ai-summary-service.ts:33-44` | Windows at 06:00, 08:00, 10:00 and 16:30, ±10 min. Outside a window the last same-day AI result is reused. There is also a cold-start call after each restart, because the cache is in memory. Today's verdict is frozen after 20:00. The code comment says "3 calls per resort per scenario per day" and "exactly one cycle" per window (`:31, :40-41`). That is stale: there are 4 windows, and the 5-minute peak cadence lands up to 3 cycles in the 08:00 and 10:00 windows. |
| Input | `src/services/ai-summary/ai-summary-prompt.ts:170-324` | About 100 fields of engine output plus raw data. **Tomorrow's input is built from today's live data**: ops are null and some fields are today-only. |
| Prompt | `ai-summary-prompt.ts:22-166` | A base prompt, three "skills", the resort's `AI_CONTEXT.md`, and a policy section that includes the local time with seconds. |
| Model call | `src/services/ai-summary/ai-summary-provider.ts:59-73`; `src/core/config.ts:1178-1207` | `claude-haiku-4-5-20251001`, `temperature` 0.3, `max_tokens` 500, 10 s timeout, forced tool `generate_summary`, 1 h cache marker on the system prompt. **The prompt never caches**: it is below Haiku 4.5's 4,096-token minimum and changes every call. |
| Output | `src/services/ai-summary/ai-summary-types.ts:193-259` | `aiDecision` (6 values), `aiConfidence`, agree flag, support text, summary, reasons, cautions, four notes. There is no limit on which verdict the AI may pick. |
| After the model | `ai-summary-service.ts:223-279` | Schema check with one same-prompt retry, a regex sanitizer, and a semantic validator (10 rules). **Nothing blocks**: the content rules only warn or log, and the `block` path is unreachable. |
| Display | `ResortConditionsAdvisor.ts:858-864`; `src/helpers/ui-advisor/advisor-tile-renderer.ts:110-114`; `src/helpers/ui-tiles/at-glance-sisosig.ts:56, 80, 84` | The AI verdict, support text and narrative replace the engine's. Confidence, reasons, chips and signal icons stay the engine's, so the tile can mix two sources that disagree. `aiConfidence` is never shown. |

## Switches (env var names only)

| Var | Default in code | Effect |
|---|---|---|
| `AI_SUMMARY_ENABLED` | false (`config.ts:1183-1184`) | Master switch |
| `AI_SUMMARY_SHADOW_MODE` | true (`:1188-1189`) | Calls are made and paid for, but results are not shown |
| `AI_SUMMARY_MODEL` | `claude-haiku-4-5-20251001` (`:1193-1194`) | Model ID |
| `AI_SUMMARY_MAX_TOKENS` / `AI_SUMMARY_TIMEOUT_MS` | 500 / 10,000 (`:1200-1206`) | Output cap and timeout |
| `ANTHROPIC_API_KEY` | none (`:1178-1179`) | Missing key → no AI |

The production values are Heroku config vars and were not read.

## Volume and cost

- Up to 9 calls per resort per scenario per day, so **≤ 90/day** for 5 resorts × 2 days, plus cold starts [DERIVED: code].
- Realistic: 60-90/day at ~4.3k input and ~250 output tokens, about **$10-18/month** on Haiku 4.5 [ESTIMATE].
- The in-code cost estimator uses Haiku 3.5 prices (`ai-summary-service.ts:92-111`), so logged cost figures are low.

## Known problems (owner-reported mistake types)

| Type | Main cause | Detail |
|---|---|---|
| (a) Wrong verdict | The AI can override any hard stop except resort-closed, and no check limits its verdict | [00 §3a](../ai/00-current-pipeline.md) |
| (b) Prose contradicts data | No check of text against data. Regex scrubs leave broken or wrong sentences (for example, "0.5 in of snow" becomes "fresh snow") | [00 §3b](../ai/00-current-pipeline.md) |
| (c) Today/tomorrow mixups | Tomorrow is built from today's live inputs. Sky quality prefers tomorrow's forecast even for today (`AdvisorDecisionEngine.ts:512-517`) | [00 §3c](../ai/00-current-pipeline.md) |
| (d) Hedging / too many YOUR_CALL | The prompt pushes toward caution, and engine caps (major-lift floor, night-ski cap, blizzard cap) push toward YOUR_CALL | [00 §3d](../ai/00-current-pipeline.md) |

## Do not carry into the app

- Letting the model choose an unbounded verdict.
- Warn-only validators.
- A timestamp inside the system prompt.
- A forced tool for JSON.
- `temperature`.
- Shadow mode that pays without recording inputs.
- Two sources for one tile.

The app will consume stored, server-side verdicts through `/api/v3` instead (see [../ai/01-target-architecture.md](../ai/01-target-architecture.md) and [../ai/04-migration-notes.md](../ai/04-migration-notes.md)).
