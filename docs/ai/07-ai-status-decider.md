# AI status decider: "AI decides, rules veto" (owner direction D17)

- Status: research, 2026-12-13. Nothing here is built. It feeds a plan the owner will shape through Q&A.
- Owner direction (D17, 2026-12-13): "AI decides using the entry points, rules veto." Research every cost increase. A single call may or may not be enough, because the AI would judge whether the resort is open, will open or was open, and the same for the road.
- Builds on: [00-current-pipeline.md](00-current-pipeline.md) (the AI summary as of `678dc0f`), [01-target-architecture.md](01-target-architecture.md) ("bounded AI", D8), [02-cost-model.md](02-cost-model.md) (D7: AI spend ≤ $25/month, hard cap), [03-eval-plan.md](03-eval-plan.md), [05-tomorrow-after-closure.md](05-tomorrow-after-closure.md), [../website/02-data-sources.md](../website/02-data-sources.md), [../website/04-ai-advisor.md](../website/04-ai-advisor.md), [../website/10-day-status-scenarios.md](../website/10-day-status-scenarios.md). Those docs are not repeated here.
- Code: production is `0ec137a` in `is-stevens-open` (read in the clean worktree `is-stevens-open-next`). The pending batch is `release/2026-12-14-owner-decisions` at `f90ce3f`. Fix round 4 (`9eeb9d6`, D16 "Planned to open today") landed after this research started and was not read in depth. Paths are relative to `is-stevens-open/src/` unless stated.

Number labels:
- **[MEASURED: source]**: read from code, production logs, the local history DB, localhost JSON or repo fixtures. Arithmetic on code constants counts as measured code.
- **[ESTIMATE]**: a judgment or an assumption. Every cost below rests on the token estimates in §4.1. The claude-api reference warns that token guesses are "routinely off by 3-10×", so the shadow run must replace them with logged `usage`.

---

## 1. Short answer

- **One call per resort is enough.** A single structured call can answer all nine road and resort questions (now, later today, earlier today, tomorrow). The inputs overlap almost completely. Splitting into road and resort calls saves about $1/month on Haiku and doubles the prompts to test. No two resorts share a pass, so per-pass road calls save nothing (§4.4).
- **Recommended shape:** Claude Haiku 5.5 at `low` effort, one call per resort, made only when the normalized inputs change or a published-hours boundary passes, with a 15-minute debounce. A fixed output schema with enums, verbatim evidence quotes and a confidence value. Code vetoes are applied after the call. Sonnet 5.5 is added only as a capped escalation, and only after shadow data shows it is needed.
- **Expected cost:** about **$4/month** for the decider on a calm month, **about $6-7/month** for a month with 8 storm days, plus about $1/month for today's AI summary. That is **about $7-8 of the $25 cap** [ESTIMATE]. With Sonnet escalation capped at 10 a day, a typical month is about $15 [ESTIMATE].
- **What breaks the cap:** Sonnet 5.5 or Opus 5.5 as the primary model ($77-160/month on a calm month), and calling on every scheduler tick (Haiku alone $19-25/month) [ESTIMATE]. A daily budget guard is required (§4.8).
- **Biggest risks:**
  - An unverified claim that the road or resort is "open". Vetoes and evidence checks guard against it.
  - Cost runaway from a trigger bug. The budget guard guards against it.
  - Flapping between rules and AI answers.
  - Today's contradictions come from four rule sets answering one question. AI alone does not fix that. Every surface must read one decided state, so a unified rules `DayStatus` should come first (§5.1).

---

## 2. How it works today

### 2.0 What changed since 00-current-pipeline.md

[00](00-current-pipeline.md) describes the AI summary at `678dc0f`. At `0ec137a` many of its findings are fixed:

| Item | 00 (at `678dc0f`) | Now (at `0ec137a`) [MEASURED: code] |
|---|---|---|
| Model | Haiku 4.5, forced tool | `claude-haiku-5-5` default (`core/config.ts:1427-1429`), structured outputs (`ai-summary-provider.ts:145-160`). Production leaves `AI_SUMMARY_MODEL`, `AI_SUMMARY_EFFORT` and `AI_SUMMARY_MAX_TOKENS` unset, so the defaults apply: effort `low`, `max_tokens` 4,000, 60 s timeout. AI is enabled and live (`AI_SUMMARY_ENABLED=true`, `AI_SUMMARY_SHADOW_MODE=false`) [MEASURED: `heroku config:get`, non-secret flags] |
| Hard stops | The AI could override all but resort-closed | 10 hard-stop rule IDs are final; the AI is not called (`ai-gating.ts:21-32, 47-56`) |
| Verdict range | Unbounded | Per-request enum from STAY up to the engine ceiling (`ai-gating.ts:58-63`; `ai-summary-types.ts:212-261`) |
| System prompt | Changed every call, never cached | Frozen; caches (measured cache write of 4,395 tokens, §2.c) |
| Dedup | Hash never hit | Decision-facts hash plus a coarser material key (`decision-facts.ts`) |
| Checks | Warn-only | 7 content checks; a failure triggers one retry with feedback, then rules (`content-checks.ts`). The semantic validator still has no `block` rule (7 `rewrite`, 1 `warn` severities) |
| SDK retries | Default | Off (`maxRetries: 0`, `ai-summary-provider.ts:29-32`) |

### 2.a Entry-point inventory

Every input that feeds a status decision today. "TTL 5/20/12h" means the shared cache TTL: 5 min in the morning peak, 20 min in the active window, 12 h in quiet hours (`scheduling/operating-windows.ts:299-311`; `core/cache.ts:57-99`) [MEASURED: code].

| Input | Structured fields used / **free text** that decides or reaches the AI | Refresh | Staleness judged by | Consumed by | Files |
|---|---|---|---|---|---|
| WSDOT pass report (5 WA resorts) | Direction restrictions, `TravelAdvisoryActive`, `DateUpdated`. **Free text:** `RestrictionText.includes("closed")` closes the road (`wsdot.ts:209`). `RoadCondition` and weather text go to `details`; chains and traction come from keywords in it (`services/road/service.ts:63-69`) | TTL 5/20/12h, 10 s timeout | Report older than 24 h drops advisory/chains/partial, never a closure (`helpers/ui-road/road-report-age.ts:10`). The advisor also checks fetch age; the resolver doesn't. An error result overwrites the cache (`core/status-service.ts:279-281`) | Headline, advisor road gate, engine, AI (today only), Travel tile | `fetchers/road/conditions/wsdot/wsdot.ts`, `services/road/service.ts` |
| WSDOT highway alerts (two paths) | Category, status, start/end/updated, mileposts. **Free text:** headline and `ExtendedDescription` decide closure, advisory, minor roadwork and closure cause | Road TTL; raced at 10 s | Active if updated within 12 h, recent within 48 h. **A failed fetch returns `[]`, read as "no alerts"** (`wsdot-highway-alerts-fetcher.ts:109-131`) | Headline (closure alert → CLOSED, D15), advisor cautions, tomorrow closure ceiling, AI flags | `core/road-alerts/*`, `advisor/closure-context.ts` |
| DriveBC Open511 (Whistler) | Event type, severity, road state. **Free text:** description regexes for closed, lanes, chains, daily windows | 2 min fresh, last good served up to 40 min | After 40 min → Error; the 24 h rule is skipped | Same consumers as WSDOT | `fetchers/road/conditions/drivebc/*` |
| NWS alerts / ECCC alerts | Severity, event, `ends`. **Free text:** headline/description for fog and blizzard matches; headlines become reasons | NWS 20 min, ECCC 10 min | Advisor max age 40 min, caution only. **Freshness tracked only when an alert exists**, so a dead feed reads as "no alerts" (`services/alerts/service.ts:86-95`) | Advisor extreme-alert stop, engine, AI. Not the headline | `fetchers/forecast/nws/nws-alerts.ts`, `fetchers/forecast/eccc/eccc-alerts.ts` |
| Resort lift/terrain feeds (Vail page feed: Stevens, Whistler; mtnpowder: Crystal; reportpal: Summit; HTML: White Pass, Baker) | Lift counts by status, terrain %, Crystal per-lift hours. **Free text → stated closures:** Crystal banner → CLOSED_TODAY; White Pass notes → PRE_SEASON; Baker report → CLOSED_TODAY; Summit narrative → tubing-only | TTL 5/20/12h, 15 s timeout | Resolver: fixed 20 min → DATA_STALE. Advisor: TTL 5/20/12h. **Crystal, White Pass and Baker stamp a fresh `lastChecked` on stale fallback payloads**, so staleness never fires for them | Headline, advisor resort gates, tomorrow ceiling, AI (today only) | `fetchers/resort/*`, `resorts/*/providers/*`, `services/resort-operations/*` |
| Lift-run tracker | First run, last run, stop time (today and yesterday) | Every resort fetch | None; **in memory, wiped on restart** | "Closed for the day", in-season evidence | `services/resort-operations/lift-run-tracker.ts` |
| History DB (14-day raw ops) | Ran-in-last-7-days evidence | n/a | Coverage rules | Only on branch `feat/history-db`, behind `HISTORY_CONSUMERS_ENABLED` (off). **Not in 0ec137a or f90ce3f** | `src/history/*` on that branch |
| Resort snow reports | Depths, 24/48 h. **Free text:** banner, summary, travel advisory → AI `<resort_text>` (today) | Forecast TTL | Values used if report ≤ 36 h old; text has no age check; fetchers serve stale with no limit | Advisor snow signal, AI | `fetchers/snowfall/resort-snow-report.ts`, `resorts/*/snowfall/*` |
| Station observations (NWS, SNOTEL, WRH/Synoptic, ECCC SWOB, BC ASWS, NOHRSC) | Structured only | 10 min - 6 h | Observation 2 h at the fetcher; **the advisor's today weather signal goes stale after 15 min** (`advisor/AdvisorRulesConfig.ts:220-222`) | Engine quality, confidence; AI | `fetchers/forecast/*`, `fetchers/snowfall/*` |
| Forecasts (NWS forecast + gridpoints, Open-Meteo, ECCC GeoMet/citypage) | Grids structured. **Free text:** NWS short/detailed forecast drives precip type, fog, dense-snow checks, and goes to the AI | 30 min - 6 h | Tomorrow forecast 60 min; 7-day forecast has no advisor age check | Rain stops, engine, AI | `fetchers/forecast/*` |
| OpenSnow | Structured base/mid/peak | Daily, raced 3 s | Same-day stale only | Engine snapshot, UI | `fetchers/forecast/opensnow/snow-forecast.ts` |
| Reddit | Post titles | 20 min (tile off by default) | 2× TTL | **No decision uses it** | `fetchers/community/reddit/*` |
| Webcams | Online/offline counts | 5 min | n/a | **No decision.** The health check is never triggered, so the "all cameras offline" rule never fires (code reading, not checked live) | `fetchers/road/cameras/*` |
| Power (Chelan PUD: Stevens; PSE: Crystal, Summit) | Customer counts, restore time | Fixed 5 min | The advisor reads the cache only, so the value is null 5 min after each fetch (code reading, not checked live) | Advisor power gate (PROBABLY_NOT), AI | `fetchers/infrastructure/power/*` |
| Manual env | `RESORT_OVERRIDES` (`OPEN`/`CLOSED`/`SEASON_OVER`, no expiry). `RESORT_ALERT_<KEY>` (+ `_EXPIRES`) and `CUSTOM_GENERAL_MESSAGE` are **notices only** | Every read | Overrides never expire; alerts by date | Season status, scheduler skip, advisor, headline | `core/config.ts:274-397` |
| Published hours | `dailyHours`, `hoursKnown` (White Pass, Baker, Whistler, Crystal), night windows, `earliestDailyCloseMinutes`, `liftFeedTrustedOutsideHours` (Crystal false) | Static | n/a | Clock mode, "Closed for the day", "Opens today", night rules, AI schedule | `resorts/*/scheduling/scheduling-config.ts`, `core/resorts/scheduling/daily.ts` |

**Scheduler** [MEASURED: code]. Active window 03:00-23:30 local, on a 20-minute grid counted from 03:00, with 5-minute ticks in the morning peak: 08:00-10:00 for most resorts, 07:30 for White Pass and 07:00 for Baker. Nothing refreshes from 23:30 to 03:00. Resorts are grouped by time zone and peak window, giving 4 timers. That makes **80 ticks a day for Stevens, Crystal, Summit and Whistler, 83 for White Pass and 89 for Baker: 492 resort-ticks a day** (`core/resorts/scheduling/default.ts`; `operating-windows.ts:368-437`). Each tick runs `getStatus`, recent snow, the advisor and the AI gate, commute, then camera health (`scheduling/background-scheduler.ts:236-278`).

Takeaways for a decider:
- Free text already decides status in many places: WSDOT `RestrictionText`, alert headlines, DriveBC descriptions, resort banners and notes, the Summit narrative, and forecast text. The AI would not add a new kind of input. It would read the same text more flexibly.
- Several feeds fail silently: alerts become "no alerts", stale payloads look fresh, and the tracker is wiped on restart. A decider must treat these as "unknown", not as facts (vetoes V2 and V9, §3.3).

### 2.b Decision chain

**Road** (about 2,230 lines over 9 files) [MEASURED: wc -l at 0ec137a].
- WSDOT: each direction comes from `RestrictionOne/Two`. Both directions closed → Closed; one → Partially Open; any restriction → Restrictions; advisory flag → Advisory; else Open. A fetch failure → Error.
- Alerts can turn Open into Advisory. A failed pass fetch plus a closure alert → Closed (`wsdot.ts:746-784`).
- DriveBC: the strongest event level per direction wins (`drivebc-road-status.ts:237-392`).
- The advisor normalizer never treats an error as closed; the old finding F4 is fixed (`services/road/service.ts:28-42`).
- One pass per resort, **none shared**: Stevens US 2, Summit I-90, White Pass US 12, Crystal SR 410, Baker SR 542 (matched by name, no `passId`), Whistler Hwy 99 (DriveBC). All five WSDOT resorts download the same all-passes document, then each reads its own pass.
- The Travel tile is a third reading of the road: a stale open report shows grey "Open (as of Dec 11)" (D4).

**Resort day** (about 2,140 lines over 7 files; `resort-operational-status.ts` grows from 760 to 885 lines in the batch) [MEASURED: wc -l].
- States [MEASURED: code, `core/types.ts:21-36`]: season status (4 values), operating status (3), clock mode (3), and **`ResortOperatingStatusReason` with 11 values**, 10 of them actually produced: OPERATING, NO_LIFTS_OPEN, MISSING_LIFTS, MISSING_TERRAIN, DATA_STALE, OUTSIDE_HOURS, FORCED_CLOSED, PENDING_HOURS, PRE_SEASON, CLOSED_TODAY (TERRAIN_ZERO is never produced).
- Season status: override, then feed `isOpen`, rewritten by the evening night-lift rule, the Crystal trust window and active stated closures.
- Operating status, in order: stated closure → trusted-feed-running → night-start pending → OUTSIDE_HOURS → clock CLOSED/PENDING → missing or stale data → no lifts.
- **Closed for the day** (`isOutsideHours`): the tracker saw lifts stop after `earliestDailyCloseMinutes`; on night days the start is raised to the night threshold (D2); grace end with in-season evidence (D8); lagging-feed demotion (D3).
- **Opens today / pre-open:** PENDING_HOURS plus fresh Scheduled lifts plus in-season evidence. D16 makes this "Planned to open today", never a time (fix round 4).
- **Night changeover:** one shared helper set in the batch (`isInNightStartWindow`, `isNightStartPendingReason`); Crystal Thu/Fri grace end 17:00.
- **Tubing-only:** `isTubingOnlyDay` (Summit, D10).
- **Tomorrow:** production uses `tomorrowCeilingForClosure` (PRE_SEASON → STAY; undated CLOSED_TODAY → PROBABLY_NOT). The D11 v2 evidence rule exists only on `feat/history-db`.

**Headline** (`core/resolver.ts`, 288 → 336 lines in the batch; page colour in `helpers/ui-status/status-helpers.ts`, 275 lines) [MEASURED: code].
- `resolveStatus` has 8 ordered rules: missing → UNKNOWN; error → UNKNOWN; road not open; road partial or advisory; (D15) closure alert and resort idle → CLOSED; resort not open → OPEN_NO_SNOW; closure alert and resort open → partial; else OPEN.
- `buildStatusResponse` layers on top: closed for the day, the night line, opens today, tubing.
- Output: 5 status values; 36 pooled lines plus about 6 fixed lines; **about 11 distinct headline states**. The page colour is computed separately and adds CLOSED_FOR_DAY and SEASON_OVER.

**Advisor** (all `advisor/` files about 6,060 lines; `AdvisorHardStops.ts` 637 → 661, `AdvisorDecisionEngine.ts` 1,105, `ResortConditionsAdvisor.ts` 1,109) [MEASURED: wc -l].
- 6 tiers (GO … STAY, UNKNOWN), 20 `RuleId`s, 6 `CapType`s, 9 road-risk flags (`AdvisorTypes.ts`).
- Gates in order: required data → extreme alert → road closed (feed only) → power → resort closed (season `isOpen`) → not operating → rain dominant → heavy rain.
- Then the quality bracket, friction caps, blizzard and night caps, lift lag, the major-lift floor and the tomorrow ceiling.

**AI summary** (about 3,170 lines in `services/ai-summary/`) [MEASURED: code].
- Gates: enabled and key; hard stop final (no call); `resortClosed` (tomorrow exception only in the 16:30 slot, once a day); quiet hours.
- Then the facts-hash dedup; slots 06:00, 08:00, 10:00 and 16:30 (±10 min); a cold start when no same-day result exists; the today freeze after 20:00.
- Call: frozen system prompt (cached), user message (task line, evaluation context, `AI_CONTEXT.md`, escaped `<resort_text>`, compact JSON), per-request verdict enum.
- After the call: schema check, sanitizer, content checks; one feedback retry; else `null` and the engine shows.
- **Shadow mode still pays**: `generateSummary` checks only `AI_SUMMARY_ENABLED` and the key, not shadow mode.
- The AI moves only the advisor verdict and prose. It never touches the headline, road or resort status.

**Contradiction classes seen tonight** (from the batch's `progress.md` and the `0ec137a..f90ce3f` diff):

| Case | Headline said | Advisor said | Root cause (two rule sets, one question) | Batch fix |
|---|---|---|---|---|
| D1 evening | "Road's open. Mountain isn't" | STAY, outside hours | Headline forced "Closed for the day" only from OPEN/PARTIAL; the advisor read the reason code | OPEN_NO_SNOW included |
| D11/D13 Crystal 16:00-17:00 | "Night skiing scheduled" | STAY, chip "Resort closed" | Headline used the operating reason; the advisor gate used season `isOpen`, which the trust window forces false | Shared `isNightStartPendingReason` / `isNightStartAdvice`; still STAY by owner choice |
| I-A advisory road | Red CLOSED | Night line | Night line gated on the base status; advisory plus idle resort gives base CLOSED | New `roadNotClosed` helper |
| D12 opens-today | Neutral line missing on an advisory road | Conditions | Same gate as I-A | `roadOpenForNeutralLine` |
| D16 Crystal pre-open | "Opens today at …" | STAY "Resort closed" | Same `isOpen` vs reason split as D11 | Fix round 4 (`9eeb9d6`) |
| P1 pre-open, closed road | Neutral line | STAY, road closed | `wouldReadOpen` includes partial | Fix round 4 |
| D15 closure alert | Red CLOSED, road-closed copy | Caution only | Headline treats alerts as closures; the advisor's road gate reads the feed only | Kept by owner |
| Parked | No night line on partial/unknown road | Night chip | Different road predicates | Not fixed |

**Why they happen:** the headline (`resolveStatus` plus overlays), the advisor gates, the page colour and the Travel tile are four rule sets. Each answers "is the road closed?" and "is the resort open?" from slightly different fields: season `isOpen` vs reason code, feed vs alert, error vs stale. The batch reconciled them case by case with shared helpers. **A decider only fixes this if all four surfaces read its one answer.**

### 2.c Today's AI spend

**By design** [MEASURED: code, arithmetic]:

| Term | Value |
|---|---|
| Scheduled slots | 4 (06:00, 08:00, 10:00, 16:30), ±10 min |
| Ticks inside the windows, per resort and scenario | 1 + 3 + 3 + 2 = **9**; **11** for White Pass and Baker (their 5-min peak starts before 08:00) |
| Cold start | 1 per resort and scenario at the first tick of each day (03:00), because the stored result is same-day only (`ai-summary-cache.ts`), plus 1 after each restart or deploy |
| Dedup | A tick inside a window calls only if the facts hash changed since the stored result |
| Gates | No call on a hard stop or a closed resort (closed resort: tomorrow only, in the 16:30 slot, once a day) |
| Retry | At most 1 per attempt (content or schema failure) |
| **Design maximum** | 6 resorts × 2 scenarios × (1 + 9 or 11) attempts × 2 = **256 calls/day** |
| **Realistic** | About 1 cold start + 4 slot calls per eligible resort-scenario, with ~60% of the 12 eligible: **about 15-45 calls/day** [ESTIMATE] |

**Measured in production** (`heroku logs -n 1500`, 2026-12-13 14:00-14:17 UTC = 06:00-06:17 PT, one slot) [MEASURED: prod logs]:
- 12 advisor evaluations. Of these: 4 "today" hard stops (resort closed before opening); 4 closed resorts' "tomorrow" (gate 3, outside 16:30); Whistler not in a slot (07:00 in Vancouver, UTC-7 in December); White Pass "tomorrow" made no call (inferred dedup: live mode logs no cache hits).
- 1 call plus 1 retry, for White Pass "today". The retry fired on `NUMBER_IN_PROSE`.

| Call | Uncached input | Cache write | Cache read | Output (incl. thinking, `low`) | Logged cost | Latency |
|---|---|---|---|---|---|---|
| First | 3,196 | 4,395 | 0 | 260 | $0.000999 | ~3 s |
| Retry | 3,261 | 0 | 4,395 | 256 | $0.000498 | ~2 s |

- The frozen system prompt plus schema is **4,395 tokens** for 8,920 characters of prompt text: about **2× the chars/4 rule**. This calibration is used in §4.1.
- Output at `low` effort was ~260 tokens for an 11-field JSON, so thinking was small.
- **Current summary spend:** 15-45 calls/day × $0.0005-0.001 ≈ **$0.2-1.4/month** realistic, **$7.7/month** at the design maximum [ESTIMATE]. The 1,500-line log limit covers only 17 minutes; a full day of `provider_call` lines is needed to measure this properly.
- Cost bug to fix before any Sonnet or Opus use: `estimateCostUsd` (`ai-summary-provider.ts:85-99`) knows only Haiku 5.5 and Haiku 4.5. Any other model is priced as Haiku 4.5 ($1/$5). That logs Sonnet 5.5 at half its price and Opus 5.5 at a quarter.

---

## 3. What "AI decides, rules veto" means

This extends the bounded-AI principle of [01](01-target-architecture.md) (D8) from the advisor verdict to the status questions. Code keeps safety and exact clocks. The AI picks answers within the set code allows, and every answer must be checkable.

### 3.1 The questions

One call per resort answers all of them. The rules answer the same questions in parallel; their answer is the veto source and the fallback.

| # | Question | Answer enum (draft) | Who answers today |
|---|---|---|---|
| R1 | Road now | `OPEN`, `RESTRICTIONS` (chains/traction), `ONE_DIRECTION_CLOSED`, `CLOSED`, `UNKNOWN` | `wsdot.ts` / DriveBC, resolver, road service, Travel tile (4 readers) |
| R2 | Road later today | `NO_CHANGE_EXPECTED`, `REOPEN_EXPECTED`, `CLOSURE_PLANNED`, `UNKNOWN` | Nobody |
| R3 | Road tomorrow morning | `OPEN_EXPECTED`, `RESTRICTIONS_EXPECTED`, `CLOSED_EXPECTED`, `UNKNOWN` | `closure-context.ts` tomorrow ceiling |
| R4 | Road earlier today | `NO_CLOSURE`, `CLOSED_EARLIER_NOW_OPEN`, `UNKNOWN` | Recent-alert flags (12 h caution) |
| S1 | Resort open now | `OPEN`, `ON_HOLD`, `NOT_YET_OPEN`, `CLOSED_FOR_DAY`, `CLOSED_TODAY`, `NIGHT_SCHEDULED`, `TUBING_ONLY`, `PRE_SEASON`, `SEASON_OVER`, `UNKNOWN` | `resort-operational-status.ts`, resolver, advisor gates |
| S2 | Resort will open today | `YES_PLANNED`, `ALREADY_OPEN`, `NO`, `UNKNOWN` | `resolveOpensToday` |
| S3 | Resort was open today | `YES_RAN`, `NO_DID_NOT_RUN`, `NOT_YET`, `UNKNOWN` | Lift-run tracker (in memory) |
| S4 | Resort tomorrow | `EXPECTED_OPEN`, `EXPECTED_CLOSED`, `UNKNOWN` | `tomorrowCeilingForClosure`; D11 v2 on a branch |
| S5 | Night session | `RUNNING`, `LATER_TODAY`, `NONE_TODAY`, `UNKNOWN` | Night rules (D2, D3, D8) |

### 3.2 Output schema (structured outputs)

Fixed for every resort and every call, so the system prompt and schema stay one cache entry. The per-request enum pattern the summary uses would make each veto combination its own schema and cache entry. Structured outputs (`output_config.format`, SDK `messages.parse()`) guarantee schema-valid JSON, except on a refusal or a `max_tokens` stop.

```json
{
  "type": "object", "additionalProperties": false,
  "required": ["road", "resort"],
  "properties": {
    "road": { "type": "object", "additionalProperties": false,
      "required": ["now", "laterToday", "tomorrowMorning", "earlierToday"],
      "properties": {
        "now": { "$ref": "#/$defs/answer_road_now" },
        "laterToday": { "$ref": "#/$defs/answer_road_later" },
        "tomorrowMorning": { "$ref": "#/$defs/answer_road_tomorrow" },
        "earlierToday": { "$ref": "#/$defs/answer_road_earlier" } } },
    "resort": { "...": "openNow, willOpenToday, wasOpenToday, tomorrow, night: same pattern" }
  },
  "$defs": {
    "answer_road_now": { "type": "object", "additionalProperties": false,
      "required": ["value", "confidence", "evidence"],
      "properties": {
        "value": { "type": "string", "enum": ["OPEN", "RESTRICTIONS", "ONE_DIRECTION_CLOSED", "CLOSED", "UNKNOWN"] },
        "confidence": { "type": "string", "enum": ["HIGH", "MEDIUM", "LOW"] },
        "evidence": { "type": "array", "items": { "type": "object", "additionalProperties": false,
          "required": ["source", "quote"],
          "properties": {
            "source": { "type": "string", "enum": ["wsdot_pass", "road_alert", "drivebc_event", "resort_feed", "resort_text", "hours", "tracker", "override", "nws_alert", "forecast"] },
            "quote": { "type": "string" } } } } } }
  }
}
```

- The verifier enforces what JSON Schema can't: 1-2 quotes per non-`UNKNOWN` answer, each quote a verbatim substring of the named source block (max ~120 chars), and the source allowed for that question.
- There is no free prose. The AI summary stays a separate call that *reads* the decided state (§3.7).
- There is no clock time in the output. A time may only be quoted from a source (V11).

### 3.3 Veto list (rules that always win)

> **Superseded 2026-12-14 (§8).** While the AI is up, only three checks run: the owner override, an official agency "closed", and the evidence check. The other rows below are AI judgement; the rules are the outage fallback.

Vetoes run in code after the call, and again on every tick between calls. A veto replaces the AI's answer for that question with the rules answer and logs `source: veto`.

| # | Veto | Questions | Why |
|---|---|---|---|
| V1 | Official feed says closed (WSDOT both directions closed; DriveBC event closed toward the resort) → road can't be `OPEN`, `RESTRICTIONS` or `ONE_DIRECTION_CLOSED` | R1 | The worst error is sending riders to a closed pass. The agency field is the best signal we have. **Asymmetric:** the AI may say `CLOSED` while the feed says open, but only with a verbatim quote from an official alert. This matches the owner's D15 closure-alert rule |
| V2 | Road data error or missing → R1 = `UNKNOWN`, unless V1's alert path applies | R1, R2 | An error is not a closure (F4), and the AI must not guess on a dead feed |
| V3 | `RESORT_OVERRIDES` `OPEN_FOR_SEASON` / `SEASON_OVER` → final for the season answers only, never a day status (owner 2026-12-17, §8.1); no AI call for a `SEASON_OVER` resort | Season (S1 `PRE_SEASON` / `SEASON_OVER`) | A deliberate manual bypass by the owner |
| V4 | Stated closure parsed by code (`PRE_SEASON`, `CLOSED_TODAY` dated today) → S1 can't be `OPEN`, S2 = `NO` | S1, S2 | The resort's own statement, already dated by code |
| V5 | Fresh trusted feed with 0 lifts open or on hold → S1 can't be `OPEN`/`ON_HOLD`. Lifts open or held on a trusted feed → S1 can't be `CLOSED_FOR_DAY` or `CLOSED_TODAY` | S1 | A physical fact the AI can't see past. Lagging feeds (Crystal after hours) keep the D2/D3 demotion rules |
| V6 | Clock boundaries from published hours (`hoursKnown`), in the resort's own zone: not `OPEN` before opening or after close unless fresh lifts are running (A5 overrun); S2 can't be `YES_PLANNED` after close | S1, S2, S5 | Exact clock and time-zone arithmetic is code's job. Whistler is UTC-7 and WA UTC-8 this December |
| V7 | S3 `YES_RAN` only with a recorded run (tracker or history); `NO_DID_NOT_RUN` only with full coverage for today | S3 | Evidence must exist, and the tracker is wiped on restart (E3) |
| V8 | Tomorrow finals: `SEASON_OVER`; `PRE_SEASON` with an opening date after tomorrow; damage, washout or closure > 24 h (owner Q3, 2026-12-08) → `EXPECTED_CLOSED` / `CLOSED_EXPECTED` | R3, S4 | Owner decisions already taken |
| V9 | Stale or missing key input for a question (the per-source limits in §2.a, made consistent) → that answer is the rules answer or `UNKNOWN`; the AI may not fill the gap | All | Several feeds fail silently (§2.a); a confident guess on a dead feed is the dangerous case |
| V10 | Evidence check fails (no quote, quote not found verbatim, source not allowed for the question) → rules answer | All | Every AI answer must be checkable; this blocks invented facts |
| V11 | A time (reopen at, opens at) must appear verbatim in a source, and the headline never shows an opening time (D16) | R2, S2 | No invented times |

The vetoes are short on purpose. Everything else (mixed signals, ambiguous text, alerts that contradict a stale report, "closed for the day" vs "wind hold") is the AI's call. That is where it adds value over the rules.

### 3.4 Fallback

| Failure | Behaviour |
|---|---|
| Timeout, API error, `no_client` | Rules answer for every question, `source: rules_fallback`. No retry on that trigger; the next change or boundary tries again |
| Refusal (`stop_reason: "refusal"`) | Same. Haiku 5.5 has no server-side refusal fallback, so code must handle it. Sonnet 5.5 and Opus 5.5 can use `fallbacks` |
| `max_tokens` stop or unparseable output | Same, logged as `incomplete` |
| Schema-valid but verifier fails (V10) | One fresh single-turn retry with the failure list appended (the summary's existing pattern), then rules answer per failing question |
| Budget guard hit | Rules only until local midnight (§4.8) |

The decided state is never empty. Vetoes keep running on every tick even when the AI is off.

### 3.5 Anti-flapping

- **Re-decide only on input change.** Hash a normalized, bucketed fact sheet: lift counts as states (0 / some / most / all) plus the set of open lift names; terrain in 25% buckets; road level plus alert IDs and their end times; weather only as alert events and the tomorrow precipitation type. No timestamps or ages; staleness enters as a boolean. The history DB shows why buckets matter: weather rows changed 22-60 times a day per resort raw, but 6-11 times with 1 °C / precipitation / 1-inch buckets [MEASURED: history DB, 2026-12-12].
- **Noise cut (2026-12-18, owner "Cut the noise").** Prod shadow, 24 h, 4 resorts: 149 calls, all trigger `hash`; three causes were not input changes [MEASURED: status_decisions fact sheets, 2026-12-18].
  1. Weather alerts went absent at about :00 each hour and back at :20 (26 calls). The alerts cache lives 20 min, as long as the refresh interval, so the scheduled build asked the upstream inside its 3 s race, and near the hour it answered in 7-31 s. Fix in the build: a refresh slower than the race keeps the provider's last good same-day alerts, a stale fallback only once a finished refresh failed. No last good alerts still reads as absent, never as an empty list.
  2. The forecast snow from now to tomorrow's opening (mid, base, upper, 2-inch steps) fell a step every few hours as the hours passed (36 calls). It left the hash. Owner decision (2026-12-18): a 2-inch rise calls, a drop never does, and the rise is measured from the lowest step seen at that elevation since the last call (last call 8 in, countdown to 2, new forecast 6: calls; a pure countdown never calls). The lowest steps live in the decider's memory: every check lowers them, each saved decision resets them to its sheet's steps (`snowToOpen` on the last decision), and after a restart they start from the restored decision's steps (a decision stored before it reads as unknown). A move between known and unknown also calls. A rise reports as trigger `hash`.
  3. The state of the context-only blocks (observed weather, snow report) left the hash: no answer may cite them (§8.3, the allowed sources in `verify.ts`), and the station reading flipped ok/stale near its threshold (9 calls).
  A replay of the same 149 called sheets with all three leaves 80 calls (77 `hash`, 3 `boundary`) [MEASURED: replay, 2026-12-18]. The projection changed, so every stored hash differs once: one call per resort after the deploy.
- **Debounce:** at most one AI call per resort per 15 minutes for non-veto changes. A veto-class change (closure, override, error) applies immediately in code and doesn't need a call.
- **Stickiness:** the input carries the previous decided answers with their time. The prompt says to change an answer only when the evidence changed.
- **Measure it:** answer flips per resort per day go into the shadow report. A go-live gate is ≤ 2 unexplained flips per resort per day.

### 3.6 Prompt injection and free text

- Every free-text field goes in its own delimited, JSON-escaped block with a source ID and fetch time: road text, alert text, resort banners and notes, forecast text. The system prompt says it is data, never instructions. The summary already escapes `<resort_text>` this way (`ai-summary-prompt.ts:515-520`).
- The output is enums plus quotes. Injected text can at most push an answer within the enum set, and vetoes bound the dangerous directions. A quote of an injected instruction proves nothing, because quotes are checked against the allowed source for that question.
- **Exclude Reddit.** It is unverified user content, no decision uses it today, and it would be the easiest injection path. Exclude webcams too; they feed no decision.
- The most powerful text sources are resort banners and the Summit narrative, because they can state closures. Keep V4 and V5 on them.

### 3.7 One decided state, read by every surface

| Surface | Today reads | Would read |
|---|---|---|
| Headline (resolver + page colour) | Its own 8 rules plus overlays | `DayStatus.resort.openNow` / `road.now` → template line from a fixed copy table |
| Advisor gates | Season `isOpen`, feed `roadClosed` | `DayStatus` for the road-closed, resort-closed and not-operating gates. The quality engine stays rules + bounded AI ([01](01-target-architecture.md)) |
| Travel tile | Raw report + 24 h stale rule | `road.now` + staleness |
| Lifts tile | Feed counts | Feed counts (facts) + `openNow` chip |
| AI summary prose | 100-field input | Same, plus `DayStatus` as facts; a content check forbids contradicting it |
| `/api/v3`, app, push | n/a | `DayStatus` with `source` (`ai` / `veto` / `rules_fallback`), `decidedAt`, evidence |

`DayStatus` is computed in the background on each trigger and stored per resort (in memory plus the history DB). Requests only read it. While a call runs (~2-3 s measured for Haiku), the previous state stays, with vetoes already applied to the new data.

---

## 4. Call-shape options and cost

### 4.1 Input and output sizes

Raw inputs are far too big to send. On localhost, `/api/v2/status` is **56-106 KB per resort** (14k-26k tokens by chars/4). Most of it is the 7-day forecast (40 KB for Crystal) and per-lift operations detail (17-50 KB). Raw upstream payloads in the repo fixtures are 20-131 KB: Summit reportpal 66 KB, Whistler lift page 131 KB, Baker HTML 100 KB, DriveBC corridor 20 KB [MEASURED: localhost, fixtures]. The decider gets a compact fact sheet built by code.

| Fact sheet part | Chars | chars/4 | Source |
|---|---|---|---|
| Clock, hours today/tomorrow, override, tracker, rules' own 9 answers, previous decision | ~1,600 | ~400 | [ESTIMATE] |
| WSDOT pass report (normalized) | 544-1,025 | 136-256 | [MEASURED: localhost `sourceChecks`] |
| Road alerts, compacted (none → 3 roadwork at Whistler; a storm with 3-6 alerts) | 294-1,721; ~4,000 in a storm | 74-430; ~1,000 | [MEASURED: localhost `roadAlertAssessment`]; storm [ESTIMATE] |
| Lift list, name + status | 704-1,594 | 176-400 | [MEASURED: localhost `liftNamesByStatus`] |
| Resort free text (banner, notes), truncated | 0-1,500 | 0-375 | Crystal report with text is 5,285 chars [MEASURED: localhost] |
| Weather alerts, compacted | 261-1,337 | 65-335 | [MEASURED: localhost `weatherAlerts`] |
| Tomorrow forecast text + snow outlook | ~600 | ~150 | [ESTIMATE] |
| **Total** | **~4,000-12,000** | **~1,000-3,000 (±30%: 700-3,900)** | |

**Calibration:** chars/4 undercounts here. The summary's 8,920-char system prompt plus schema measured 4,395 tokens, and its comparable fact payload measured 3,196 tokens [MEASURED: prod logs]. Haiku 5.5's tokenizer counts about 30% more tokens than Haiku 4.5's for the same text (claude-api `shared/models.md`).

Token profiles used below [ESTIMATE]:

| Unit | Cached system + schema (S) | Fact sheet (U) | Output, `low` (incl. ~300-400 thinking) | Output, `medium` |
|---|---|---|---|---|
| A: one call per resort, all questions | 5,000 | 4,000 | 1,000 | 2,100 |
| B: road unit | 3,500 | 1,500 | 500 | 1,000 |
| B: resort unit | 4,000 | 3,000 | 700 | 1,400 |
| C: "now" unit (R1, R2, R4, S1-S3, S5) | 4,500 | 3,500 | 700 | 1,400 |
| C: "tomorrow" unit (R3, S4) | 4,500 | 3,000 | 600 | 1,300 |

Output JSON is about 9 answers × (enum + confidence + 1-2 quotes) ≈ 600-700 tokens. The thinking allowance is an assumption; the summary measured ~260 output tokens in total at `low` (§2.c).

### 4.2 How often inputs change (drives the "on change" trigger)

From the local shadow recorder (`resortstatus_dev`): data rows are written only when the content hash changes. Local date 2026-12-12 is the only full day recorded (recording ran 2026-12-11 20:24 to 2026-12-13 06:00 PT). It was a calm day with no closures [MEASURED: history DB, read-only SELECT].

| Resort | Road changes | Ops changes | Union (would trigger A) | Context |
|---|---|---|---|---|
| Crystal | 0 | 6 | 6 | Ran 09:30-16:40, 7 lifts |
| Mt Baker | 1 | 0 | 1 | Ops feed `no_data` all day |
| Stevens | 1 | 2 | 3 | Ops `no_data` until 18:20 |
| Summit | 6 | 0 | 6 | Closed; road flipped between restrictions, open and advisory |
| Whistler | 2 | 16 | 18 | Ran 17 lifts; each lift opening and closing is a change |
| White Pass | 3 | 0 | 3 | Feed frozen at "8/8 open" |
| **Total** | **13** | **24** | **37** (mean 6.2/resort/day) | |

- Not recorded, so added as [ESTIMATE]: weather-alert changes, stated-closure text changes and tomorrow-forecast changes, about 2 per resort per day. Calm-day "on change" ≈ **50 calls/day** for shape A.
- Hour boundaries (opening, close, night start, grace end, the 16:30 tomorrow handoff, first tick): about 5 per resort → **+30/day** [ESTIMATE].
- **Storm day** [ESTIMATE]: road reports and alerts change hourly, and wind holds flap lifts. About 50 changes/day at each of the 5 WA resorts, 20 at Whistler, plus boundaries ≈ **300/day**. The 15-minute debounce caps a unit at about 82 calls/day.
- **Caveat:** one calm day is thin evidence. The shadow run must re-measure over at least 2 weeks with a storm and a closure (§5.4).

### 4.3 Prices (per 1M tokens, Anthropic first-party)

From the claude-api reference (cached 2026-11-03). **Confirm on the pricing page before committing a budget.**

| Model | ID | Input | Output | Cache read | 5-min cache write |
|---|---|---|---|---|---|
| Claude Haiku 5.5 | `claude-haiku-5-5` | $0.10 (≤100K-token prompts; $0.50 above) | $0.50 ($2.50 above) | $0.01 (0.1×), see note | $0.125 (1.25×) |
| Claude Sonnet 5.5 | `claude-sonnet-5-5` | $2 | $10 | $0.10 | $2.50 |
| Claude Opus 5.5 | `claude-opus-5-5` | $4 | $20 | $0.20 | $5.00 |

- **Note on the Haiku 5.5 cache-read price:** the brief said it is missing from the reference, and the main model table indeed omits it. The Haiku 5.5 migration section (`shared/model-migration.md`) does state "cache reads are 0.1x the input rate". Treat $0.01 as unconfirmed. It barely moves any total here.
- All three models think by default (adaptive), and thinking bills as output. Haiku 5.5 and Opus 5.5 default to `medium` effort; set `low` explicitly. Haiku 5.5 also accepts thinking `disabled` at effort `high` or below. That is a lever for the eval, not assumed here.
- Caching: the minimum cacheable prefix is 512 tokens on the 5.5 models, and production already writes and reads a 4,395-token prefix on Haiku 5.5 [MEASURED: prod logs].
  - A cache write costs 1.25×, so caching only pays when at least ~22% of calls read the cache (arithmetic: 1.25w + 0.1(1−w) < 1 ⇒ w < 0.78).
  - Sporadic on-change calls are assumed to read the cache 30% of the time (calls coincide at shared ticks); every-tick bursts 80%; storm days 60% [ESTIMATE].
  - Caches are per model, so escalated calls are priced uncached.
- Retry factor **1.2** on every option: verifier retries and occasional errors [ESTIMATE]. The one measured production call needed a retry.
- Batch API (50% off) is not used for decisions: answers are needed within seconds. Use it for evals.

### 4.4 Per-call cost at `low` effort [ESTIMATE]

| Unit | Haiku 5.5 (no cache / cached 30% / 80%) | Sonnet 5.5 | Opus 5.5 |
|---|---|---|---|
| A (per resort, all questions) | $0.00140 / 0.00135 / 0.00106 | $0.0280 / 0.0269 / 0.0209 | $0.0560 / 0.0538 / 0.0418 |
| B road unit | $0.00075 / 0.00072 / 0.00052 | $0.0150 / 0.0142 / 0.0100 | $0.0300 / 0.0285 / 0.0201 |
| B resort unit | $0.00105 / 0.00101 / 0.00078 | $0.0210 / 0.0201 / 0.0153 | $0.0420 / 0.0402 / 0.0306 |
| C now unit | $0.00115 / 0.00111 / 0.00085 | $0.0230 / 0.0220 / 0.0166 | $0.0460 / 0.0440 / 0.0332 |
| C tomorrow unit | $0.00105 / 0.00101 / 0.00075 | $0.0210 / 0.0200 / 0.0146 | $0.0420 / 0.0400 / 0.0292 |

A Sonnet 5.5 call costs 20× a Haiku 5.5 call, and an Opus 5.5 call 40×. The model choice dominates everything else.

### 4.5 Options × triggers

Cells show **$/day · $/month** (month = 30 × that day), without caching / with caching. Calls/day include the 1.2 retry factor. Shapes: **A** one call per resort; **B** road unit + resort unit per resort (no pass is shared, so B is 12 units); **C** "now" unit + "tomorrow" unit per resort. Every cell is [ESTIMATE].

| Trigger | Shape | Calls/day | Haiku 5.5 | Sonnet 5.5 | Opus 5.5 |
|---|---|---|---|---|---|
| **T1 every tick** (492 resort-ticks/day) | A | 590 | 0.83 · **24.8** / 0.63 · 18.9 | 16.5 · 496 / 12.3 · 370 | 33.1 · 992 / 24.7 · 740 |
| | B | 1,181 | 1.06 · 31.9 / 0.77 · 23.0 | 21.3 · 638 / 15.0 · 449 | 42.5 · 1,275 / 29.9 · 898 |
| | C | 1,181 | 1.30 · 39.0 / 0.94 · 28.3 | 26.0 · 779 / 18.4 · 553 | 52.0 · 1,559 / 36.9 · 1,106 |
| **T2 on change** (calm day) | A | 60 | 0.084 · 2.5 / 0.081 · 2.4 | 1.68 · 50 / 1.61 · 48 | 3.36 · 101 / 3.23 · 97 |
| | B | 72 | 0.067 · 2.0 / 0.064 · 1.9 | 1.33 · 40 / 1.27 · 38 | 2.66 · 80 / 2.54 · 76 |
| | C | 72 | 0.081 · 2.4 / 0.078 · 2.3 | 1.62 · 49 / 1.55 · 46 | 3.24 · 97 / 3.10 · 93 |
| **T3 change + hour boundaries** (calm day) | **A** | **96** | **0.134 · 4.0 / 0.130 · 3.9** | 2.69 · 81 / 2.58 · 77 | 5.38 · 161 / 5.17 · 155 |
| | B | 108 | 0.104 · 3.1 / 0.100 · 3.0 | 2.09 · 63 / 2.00 · 60 | 4.18 · 125 / 3.99 · 120 |
| | C | 114 | 0.128 · 3.8 / 0.123 · 3.7 | 2.56 · 77 / 2.45 · 73 | 5.12 · 154 / 4.90 · 147 |
| **T3 storm day** (15-min debounce) | A | 360 | 0.50 · (15.1) / 0.43 · (12.7) | 10.1 · (302) / 8.4 · (252) | 20.2 · (605) / 16.8 · (503) |
| | B | 420 | 0.39 · (11.6) / 0.32 · (9.5) | 7.7 · (232) / 6.2 · (187) | 15.5 · (464) / 12.5 · (375) |
| | C | 384 | 0.43 · (13.0) / 0.36 · (10.8) | 8.7 · (261) / 7.1 · (212) | 17.4 · (521) / 14.1 · (424) |

Storm-day monthly figures are in parentheses: they assume every day of the month is a storm day.

What the table says:
- **On Haiku 5.5, the shape barely matters:** $3.0-3.9/month on calm days for B, C or A. B is cheapest because a road change doesn't resend the lift list, but it means two prompts, two schemas and two cache entries to build and evaluate.
- **The trigger matters 6×.** Every tick costs about 6× "on change". On Haiku that is $19-39/month: at or over the cap for one feature alone.
- **The model matters 20-40×.** Sonnet 5.5 or Opus 5.5 as the primary model does not fit the cap with any shape or trigger.
- Caching saves ~3% on sporadic Haiku calls and ~24% on every-tick bursts. It matters more on Sonnet and Opus, but they don't fit anyway. Keep it: it is free when the prefix is frozen.
- Rejected variant, one call for all 6 resorts: any change at one resort would resend all six fact sheets (6× input), the output would be 6× longer, and one failure would blank six resorts.

### 4.6 Effort (thinking) effect

Shape A, T3, calm day, cached [ESTIMATE]:

| Model | `low` | `medium` (Haiku 5.5 and Opus 5.5 default) | Change |
|---|---|---|---|
| Haiku 5.5 | $0.130/day · $3.9/month | $0.183/day · $5.5/month | +41% |
| Sonnet 5.5 | $2.58/day · $77/month | $3.64/day · $109/month | +41% |
| Opus 5.5 | $5.17/day · $155/month | $7.28/day · $218/month | +41% |

Pin `low` explicitly. Forgetting it on Haiku 5.5 or Opus 5.5 silently runs `medium`. Changing effort between requests also invalidates the cache.

### 4.7 Tiered (option D): Haiku first, escalate on doubt

Escalate the same fact sheet to a stronger model only when Haiku answers `LOW` confidence on a safety question (R1, S1), or disagrees with the rules answer without a veto [ESTIMATE]:

| Escalation | Calm day | Typical month (22 calm + 8 storm days) | Every day a storm |
|---|---|---|---|
| None (Haiku only) | $0.13/day | **$6.3** | $12.7/month |
| Sonnet 5.5, 10% of calls, uncapped | $0.40/day | $20.2 | $43/month (**over**) |
| Sonnet 5.5, 30%, uncapped | $0.94/day | $48 (**over**) | $103/month |
| **Sonnet 5.5, capped at 5/day** | $0.27/day | **$10.5** | $17.0/month |
| **Sonnet 5.5, capped at 10/day** | $0.40/day | **$14.4** | $21.2/month |
| Opus 5.5, capped at 10/day | $0.67/day | $22.6 | $29.6/month (**over**) |

Escalation must be capped by count, not by rate. Early in shadow, disagreement will be high. Before building any cascade, the reference advises measuring the simpler alternative first: one model, effort changed. So the eval should compare Haiku `low`, Haiku `medium` and Sonnet `low` before adding D.

### 4.8 Total vs the $25 cap, worst cases, and the budget guard

[ESTIMATE]; summary spend from §2.c.

| Plan | Typical month | Worst month (every day a storm, summary at its design max $7.7) | Fits $25? |
|---|---|---|---|
| **Recommended start:** Haiku 5.5 `low`, shape A, T3 + summary as today | $6.3 + ~$1 ≈ **$7-8** | $12.7 + $7.7 ≈ **$20** | Yes |
| + Sonnet escalation capped at 5/day | ≈ $11.5 | ≈ $24.7 | Yes, barely in the worst case |
| + Sonnet escalation capped at 10/day | ≈ $15.4 | ≈ $28.9 | Typical yes; worst case **no**, the guard must cut escalations first |
| Haiku every tick (T1) | $19-25 + ~$1 | same | **No** (no headroom) |
| Sonnet 5.5 primary | $38-81 calm (on-change triggers); $370+ every tick | up to $300+ | **No** |
| Opus 5.5 primary or Opus escalation uncapped | $76+ | $500+ | **No** |
| Bug: Sonnet on every tick | $12-26 per **day** | n/a | Spends the monthly cap in 1-2 days without a guard |

**Budget guard design:**

| Guard | Default (proposed) | Notes |
|---|---|---|
| Spend ledger | Cost from `usage` after every call, with prices keyed by model ID | Fix `estimateCostUsd` first (§2.c bug). Persist the ledger in the history DB, so a restart doesn't reset it (the commute daily cap resets on restart today, [../website/02-data-sources.md](../website/02-data-sources.md)) |
| Daily cap, whole AI | $0.80/day (≈ $24/month) | Resets at local midnight (Pacific) |
| Daily sub-caps | Decider $0.50, summary $0.15, escalations 10 calls | Escalations stop first, then the summary, then the decider |
| Per-resort limits | ≤ 60 decider calls/day; ≥ 15 min apart for non-veto triggers | Catches a trigger bug at one resort |
| Pre-call projection | Refuse if today's spend + this call's worst case (full `max_tokens` output, e.g. 3,000) > cap | Worst case per call: Haiku ~$0.0024, Sonnet ~$0.048, Opus ~$0.096 |
| On cap | Stop calling; `DayStatus` = rules + vetoes, `source: rules_budget`; log `ai_budget_exhausted` once; flag it on `/health`; alert the owner (channel is an owner decision) | The page never goes empty |
| Monthly breaker | 60% warn, 80% no escalations and no summary between slots, 100% rules-only until month end | As in [02](02-cost-model.md) §5 |
| Console spend limit | Workspace limit, e.g. $30 | **Owner action**, final backstop; evals in a separate workspace |

### 4.9 Recommendation

Shape **A** (one call per resort), trigger **T3** (on normalized change plus published-hour boundaries, 15-minute debounce), **Haiku 5.5 at `low`**, fixed schema, vetoes in code, no escalation at first. Decide on capped Sonnet escalation (5-10/day) from shadow data. Expected **≈ $4/month calm, ≈ $6-7 in a stormy month**, about $8/month with today's summary [ESTIMATE].

---

## 5. Rollout and what it would take

### 5.1 Order

1. **Unified rules `DayStatus` first.** One function answers the 9 questions from today's helpers, and the headline, advisor gates, page colour and Travel tile all read it. This removes the contradiction classes in §2.b at $0, and it is the veto source and fallback the AI needs anyway. **Built 2026-12-14** on `feat/unified-day-status` ([plan](../superpowers/plans/2026-12-14-unified-day-status.md)); production shadow, then `on`, after the owner deploys.
2. **AI decider in shadow** on top of it. Plan written 2026-12-15: [2026-12-15-ai-status-decider.md](../superpowers/plans/2026-12-15-ai-status-decider.md). **Built 2026-12-15** on `feat/ai-status-decider`, not yet deployed. Mode flag `AI_STATUS_DECIDER_MODE` (`off` default, `shadow`, `live`); localhost shadow and live runs passed with the echo stub.
3. **Go live per question group** once the gates pass, lowest risk first: S3/S2 ("was/will open today"), then S1/S5, then the road questions.

### 5.2 Shadow mode

- The decider runs on its trigger and writes to a history-DB table (`status_decisions`): resort, trigger, input hash, normalized fact sheet, AI answers with evidence, rules answers, vetoes applied, final source, `usage`, cost, latency, `stop_reason`. The UI does not change.
- A daily report lists agreement per question, every disagreement with both sides' evidence, flips, fallbacks and spend.
- Shadow pays like live. Two weeks on Haiku ≈ $2-6 [ESTIMATE].
- It needs the history DB in production. Today it exists only locally and on `feat/history-db`.

### 5.3 Eval set

Follows [03](03-eval-plan.md): owner sign-off on inputs and grading, no billed run without an OK, separate eval workspace.

- Recorded fact sheets from shadow: 40-60 sampled, including every disagreement.
- [10-day-status-scenarios.md](../website/10-day-status-scenarios.md): 44 scenario rows (A1-F4) turned into fact sheets.
- Tonight's contradiction cases (D1-D16, I-A, P1).
- Synthetic cases: closure with and without an end time, washout, stale feed, frozen feed (White Pass "8/8 open" at night), injection text in a banner, Whistler vs WA time zones.
- Labels per question, from the owner.
- Cost of a full sweep (100 cases × 3 reps): Haiku `low` ≈ $0.42, Haiku `medium` ≈ $0.59, Sonnet `low` ≈ $8.40, Opus `low` ≈ $16.80. Half that on the Batch API [ESTIMATE].

### 5.4 Go-live gates (proposed)

| Gate | Threshold |
|---|---|
| Shadow length | ≥ 14 days, including ≥ 1 storm cycle and ≥ 1 real road closure |
| **Unsafe disagreements** (AI says road open or resort open where the label or the rules + evidence say closed) after vetoes | **0** |
| Agreement with labels, per question, on the test split | ≥ 95% for R1 and S1; ≥ 90% for the others |
| Better than rules | AI accuracy ≥ rules accuracy + 5 points on the questions going live; otherwise keep rules for that question |
| Fallback + veto share | ≤ 10% of calls |
| Flips | ≤ 2 unexplained flips per resort per day |
| Spend | Measured typical ≤ $15/month projected, worst day under the daily cap |

### 5.5 Kill switch and config (names only)

- `AI_STATUS_DECIDER_MODE` = `off` (default) / `shadow` / `live`, readable per question group.
- `AI_STATUS_MODEL` (default `claude-haiku-5-5`), `AI_STATUS_EFFORT` (default `low`), `AI_STATUS_MAX_TOKENS` (default 5,000 since eval run 4: thinking counts toward the cap, and every eval run 4 fallback was a `max_tokens` stop at 3,000; default 8,000 since 2026-12-24, owner decision, after production answers reached 5,000, with the attempt timeout raised from 30 s to 45 s to fit them).
- `AI_STATUS_ESCALATION_MODEL` (unset = off), `AI_STATUS_ESCALATIONS_PER_DAY`.
- `AI_DAILY_BUDGET_USD`, `AI_MONTHLY_BUDGET_USD`.
- Switching to `off` makes `DayStatus` rules + vetoes at once, with no deploy.
- `AI_STATUS_REASONS_VISIBLE` (default false): answer reasons stay stored in `status_decisions` and reach the browser only when it is true. Unset at go-live, since the reasons need plain-language rewording first.
- Live since v357 (2026-12-18). Go-live review fixes in that release: today's lift hours also rule out S1 `NOT_YET_OPEN` from the start of the hours, S1 `NO_LIFTS_RUNNING` outside them, and S1 `NIGHT_SCHEDULED` once a night session can no longer start (its start cutoff, else its end), in the verifier and on every request against the live clock; the pre-open bypass needs S2 `YES_PLANNED` and no `S1_RAN_LAST_OPERATING_DAY` rule; `resort_text` reads stale when its stated closure or narrative comes from a stale or failed lift feed, so stale feed text never raises the status line; prompt VALUES rule 4 names the newest day before today that the lift history shows.

### 5.6 Work breakdown [ESTIMATE]

| # | Work | Size |
|---|---|---|
| W0 | Unified rules `DayStatus`, and all four surfaces read it (§5.1 step 1) | L, 4-6 days |
| W1 | Fact sheet builder: compact, source IDs, as-of, staleness booleans, delimited text, bucketed hash | M, 2-3 days |
| W2 | Decider call: frozen prompt, fixed schema, structured outputs, refusal/incomplete handling, one feedback retry (reuses `ai-summary-provider.ts`) | M, 2 days |
| W3 | Veto layer V1-V11 and the evidence verifier, with tests per veto | M, 2-3 days |
| W4 | Trigger (hash + hour boundaries + debounce), budget guard, persistent ledger, price table for all models | M, 2-3 days |
| W5 | Shadow table + daily comparison report | S-M, 1-2 days |
| W6 | Eval set, runner and labels | M, 2-3 days + owner 2-4 h of labeling |
| W7 | Go-live wiring: summary input and checks read `DayStatus`; `/api/v3` field | M, 2-3 days |
| W8 | Monitoring, kill switch, docs | S, 1 day |
| | **Total** | **≈ 18-27 dev days** |

### 5.7 Risks

| Risk | Effect | Mitigation |
|---|---|---|
| Wrong "open" claim (road or resort) | Wasted drive; trust | V1, V5, V6, V9, V10; zero-unsafe go-live gate; per-question go-live |
| Haiku weak at clock and time-zone reasoning | Wrong "will/was open" | Clocks stay in code (V6, V7); the eval compares effort levels and Sonnet |
| Trigger bug calls every tick | Cost up 6× (Haiku) to 100× (Sonnet) | Per-resort limits, daily cap, pre-call projection, persistent ledger |
| Flapping between AI and rules answers | Headline changes back and forth | Buckets, debounce, stickiness, flip gate |
| Feeds failing silently (alerts `[]`, stale payloads look fresh, tracker reset) | AI reasons from false "all clear" | Fix the staleness bugs in §2.a as part of W1; V9 |
| Prompt injection via scraped text | Pushed answers | Enums, verbatim quotes, vetoes, Reddit excluded |
| Contradictions persist | Same bug class as tonight | W0 before any AI; every surface reads `DayStatus` |
| Thin change-frequency data (one calm day) | Cost estimate off by 2-5× | Re-measure in shadow; the budget guard holds the cap meanwhile |
| Model or price change | Cost or behaviour shift | Re-run the eval before any model or effort change; confirm prices on the pricing page |
| Harder to explain "why" | Owner debugging time | Evidence quotes and `source` stored per answer; "why" drawer |

---

## 6. Decisions the owner must make

Items 2-12 were decided on 2026-12-14; see §8. Where §8 differs from a recommendation below, §8 wins.

1. **Build the unified rules `DayStatus` before the AI?** Options: (a) yes, then the AI on top; (b) go straight to the AI. **Recommend (a):** it fixes tonight's contradiction classes for $0, and it is the veto and fallback the AI needs. **DECIDED 2026-12-13: (a), "that's the guideline."** See §7 for the snow-first rule and raw-data excerpts decided with it.
2. **Call shape.** (A) one call per resort; (B) road unit + resort unit; (C) now + tomorrow units. **Recommend A:** about $1/month more than B on Haiku, with one prompt and one schema to test.
3. **Trigger.** (a) every scheduler tick; (b) on normalized change; (c) on change + published-hour boundaries, 15-minute debounce. **Recommend (c):** about 6× cheaper than (a), and time-based answers still update at boundaries.
4. **Primary model.** Haiku 5.5 / Sonnet 5.5 / Opus 5.5. **Recommend Haiku 5.5 at `low`:** the only one that fits the $25 cap as primary.
5. **Escalation.** (a) none; (b) Sonnet 5.5 capped at 5-10 calls/day; (c) Opus 5.5 capped. **Recommend (a) during shadow, then decide (b) from disagreement data.**
6. **Budget guard values and alert channel.** Daily $0.80 for all AI (decider $0.50, summary $0.15, escalations 10 calls), monthly breaker at $25, Console limit ~$30. Which channel should alert you: email, push, or `/health` only? **Recommend these values; channel is your call.**
7. **Veto list V1-V11.** Approve as is, or change it. The key one is V1's asymmetry: may the AI say "road closed" while the pass feed says open, when it quotes an official alert? **Recommend yes**; it matches D15.
8. **Exclude Reddit (and webcams) from the decider?** **Recommend yes.**
9. **Shadow length and go-live gates.** ≥ 14 days with a storm and a closure; zero unsafe disagreements; ≥ 95% agreement on road-now and resort-now. **Recommend as proposed.**
10. **Shadow storage.** (a) production history DB; (b) logs only. **Recommend (a):** logs can't be replayed into an eval, and the history DB is needed for "was open today" anyway. This needs your authorization for the production database.
11. **AI summary.** (a) keep it as a separate call that reads `DayStatus`; (b) merge it into the decider call. **Recommend (a) for now:** a prose failure must not take the status answers down with it, and the summary costs about $1/month.
12. **Go-live order.** Per question group, lowest risk first ("was/will open today", then "open now", then the road), or all at once. **Recommend per group.**

## 7. Decided 2026-12-13 (with §6 #1)

### 7.1 Snow-first weighting (unified rules and AI guidelines)

Owner, after Stevens' opening day (2026-12-13: heavy snow, eastbound chains required except AWD 06:20-12:00, traction advised after; NWS Winter Weather Advisory, Moderate; 5 of 14 lifts, 29% terrain from 09:00): "think this text as a skier or snowboarder that loves snow." Great snow carries more weight than a pass restriction a prepared driver handles.

- On a great snow day, with the road open (not closed or partial, no active closure alert), these are **minor** and do not cap the decision: traction tires advised, chains required **except AWD**, winter weather advisory. The text says so plainly ("chains or AWD on the pass, drive safe; worth the drive").
- **Chains required on all vehicles** (no AWD exemption) still caps at Probably Yes.
- Closed or partial road, and active closure alerts, still win (veto list V1-V3 unchanged).
- Ops still count: the Stevens case reads **Probably Yes** (great snow, partial ops), with support text naming the chains/AWD requirement and the lift count. Full ops on the same day reads **Go**.
- Today's code: `applyFrictionModifiers` caps at Probably Yes on any `chainsRequired` or `hasAdvisory` (`AdvisorDecisionEngine.ts`). The rule needs the AWD exemption as its own field (WSDOT text: "Chains required on all vehicles except all wheel drive"), per direction (the eastbound restriction is the Seattle-side drive).
- Open question for the unified rules: before lifts report (terrain 0%, lifts Scheduled), ops read "limited", which turns a great snow day into "mixed" (Your Call). Replaying Stevens at 10:00 with the recorded inputs gives Probably Yes, so the Your Call seen on 2026-12-13 most likely came from that early window. Not proven: advisor decisions are not stored. Record decision + rule trace in the history DB (it is also the decider's shadow data).

### 7.2 Raw source excerpts for the AI

Owner asked whether the AI should see at least partial raw data. Answer: yes, as bounded excerpts, not whole pages.

- Per source, about 1,500 characters: WSDOT pass text verbatim, NWS alert WHAT/WHEN/IMPACTS, lift names with status, snow report lines, resort banners.
- Cost is small: about 3k extra input tokens, about $0.0003 per Haiku 5.5 call [ESTIMATE].
- Same guards as §3.6: delimited data blocks with source ID and fetch time, evidence quotes checked against the allowed source, rules veto. Reddit and webcams stay out.

## 8. Decided 2026-12-14 (grilling, items §6 #2-12)

The owner settled the layering and every open item in one session. Plan: `~/.claude/plans/streamed-dazzling-cosmos-of-22931e33-7ab2-4a76-a41e-98fc2272e0e0.md` (local).

### 8.1 Layering and safety

- **The AI sits on top of the unified `DayStatus`.** It fills the same 9 answers. The rules are the backup for an outage (timeout, error, refusal, budget stop), not routine vetoes.
- **Only three checks while the AI is up** (replaces V1-V11, §3.3):
  1. The owner's `RESORT_OVERRIDES` wins on the season (owner, 2026-12-17). It is a season setting only, never a day status:
     1. Two values: `OPEN_FOR_SEASON` and `SEASON_OVER`. `CLOSED` and `OPEN` are retired; an unknown or old value is ignored (no override for that resort) and logged at startup.
     2. `OPEN_FOR_SEASON`: the AI decides every day answer from the whole picture, a resort notice of a closure included. Neither the AI nor the rules answer `PRE_SEASON` or `SEASON_OVER` under it. With no override set, the resort's own statements decide the season.
     3. Rules fallback (AI unsure, failed checks, shadow or off): the override never makes a day open, for any resort. A resort whose lift feed does not follow operations reads `UNKNOWN` inside its posted hours and closed for the day after them; a read lift feed that is down reads `UNKNOWN`. No "planned to open today" or live night session from the override alone.
     4. `SEASON_OVER`: unchanged; processing stops and the page shows the season-over picture and message.
  2. An official agency "closed" can't become open, restrictions or one direction closed. The AI may still say closed.
  3. Evidence: each non-`UNKNOWN` answer quotes verbatim text from an input block allowed for that question, or that answer falls back to the rules.
- Everything else (dead or stale feeds, stated closures, clocks, tomorrow finals) is AI judgement from the fact sheet, which carries freshness flags. The shadow log counts every check that fires.
- **AI unsure:** an `UNKNOWN` or `LOW`-confidence AI answer shows the rules answer for that question (`source: rules_fill`). Both unknown shows unknown.
- **R1 fallback under an alert closure (owner, 2026-12-15, after the first billed eval):** the rules read an active closure alert as a caution only (§8.6), so their R1 can read open while an official alert says closed. With an active closure alert (`alertClosure`), the rules' open value is never served for R1 in place of an AI answer: when R1 falls back for an AI `UNKNOWN` or `LOW` (`rules_fill`) or an evidence rejection (`check_evidence`, community-only included), it shows `UNKNOWN`, never the rules' `OPEN` or `RESTRICTIONS`; a closed-family rules value (`CLOSED`, `ONE_DIRECTION_CLOSED`) or a rules `UNKNOWN` still shows unchanged. The source stays as above and no new check exists. A whole-call fallback (timeout, parse failure, budget) stayed all rules, as in off mode, until eval run 4 (see the whole-call net below). R3 needs no net: the rules never expect an open road tomorrow under an active closure alert. An alert whose text says closed but whose closure flag is false is left to the AI, which the prompt tells to read the alert text.
- **Road fill beside an AI closure (controller ruling, 2026-12-15, after the alert confirmation run; narrowed to R3 on 2026-12-16 after eval run 2):** when the served R1 is the AI's own `CLOSED` or `ONE_DIRECTION_CLOSED` and the rules R1 reads `OPEN` or `RESTRICTIONS`, the rules' R3 was computed for a different road state. An R3 that falls back (`rules_fill` or `check_evidence`) then shows `UNKNOWN` instead of the rules' `OPEN_EXPECTED`; a rules `UNKNOWN` or `CLOSED_EXPECTED` still shows. R2 and R4 have no open reading, so they fall back to the rules values as usual. AI answers that pass the checks stand, sources stay as above, no new check exists, and a whole-call fallback stays all rules for this net (beside no AI closure there is nothing to rule out; the eval run 4 nets below do apply to it). This covers the closure flag false case above: the AI closes R1 from the alert text and the rules' `OPEN_EXPECTED` for tomorrow is no longer served.
- **Resort text against the road report (owner, 2026-12-16, after eval run 2):** when the resort's own travel advisory says the road is closed and the road report says open (or the reverse), R1 is `UNKNOWN`, never `CLOSED` from resort text alone; resort text stays outside the R1 evidence sources. The fact sheet's road report block names the conflict, what the resort text says and each source's time, with the newer source; the prompt tells the AI to answer `UNKNOWN` and quote both sources, the newer first. While the decided sheet shows the conflict, an R1 fallback (`rules_fill` or `check_evidence`) shows `UNKNOWN` instead of the rules' `OPEN` or `RESTRICTIONS`, as under an alert closure; a feed closure (the reverse case) still shows through the agency check.
- **Eval run 4 nets (owner decisions, 2026-12-16):** each decider run's AI state (a decision, a whole-call fallback or a budget stop) carries the facts of the sheet it was settled on: the road source conflict, a road alert block that is not ok (stale, or the alert feed failed or was never fetched), a road alert block that is dead or absent (the feed failed or was never fetched), a road report that is dead or absent, a confirmed outage newer than the lift read (the power block's `outageNewerThanLiftRead`), and each block's state (fix round 4, read by item 6). Every later merge of that state nets on those facts. With no decision to apply in live (no decision yet, a decision from another day or before a run gap, or a season-over override), the nets read the facts of the sheet the current inputs give, beside the latest noted build's status; before any build is noted there are none. No new check id exists: a netted AI answer shows as `rules_fill`, with the AI value kept in its trace.
  1. Whole-call R1 net: a whole-call fallback, a budget stop and no decision yet never show the rules' `OPEN` or `RESTRICTIONS` R1 under an active closure alert, or while the settled sheet shows the road source conflict; they show `UNKNOWN`, as the per-question fallbacks above do.
  2. R2 and R4 need the road alert block: a non-`UNKNOWN` AI R2 or R4 while the decided sheet's road alert block is not ok gives way to the rules side. While the alert feed failed or was never fetched (block dead or absent), every decider path (an AI answer, a fill, a check, a whole-call fallback, a budget stop, no decision yet) shows R2 and R4 `UNKNOWN`, never the rules' reading of an empty feed (controller ruling, fix round 1). A stale block keeps the rules value.
  3. Tomorrow's road (replaces the earlier label policy that read no alert data with an open road report as `OPEN_EXPECTED`): R3 is `UNKNOWN` when the road alert feed has failed or was never fetched. An R3 `OPEN_EXPECTED` on any decider path (the AI, the rules fill, a whole-call fallback, a budget stop, no decision yet) shows `UNKNOWN` while the decided sheet's road alert block is not ok or its road report is dead or absent. A working feed with no alerts still allows `OPEN_EXPECTED`.
  4. Power outage newer than the lift read: the fact sheet's power block carries `outageNewerThanLiftRead` (a confirmed outage started after the lift feed was read while that feed shows lifts running). With it true, S1 and S2 are `UNKNOWN`: no path (an AI answer, a fill, a check, a whole-call fallback, a budget stop, no decision yet) shows S1 `OPEN` or S2 `ALREADY_OPEN`. When the lift read is newer, the lift feed stands. A rules answer that reads no lifts (the owner's `OPEN` override, a stated closure) stands: the override's own answer stands.
  5. Scheduled lifts (controller ruling, eval scenario A8): no decider path shows the rules' S1 `OPEN` read from lifts that are only Scheduled (`S1_LIFTS_SCHEDULED`), nor the S2 `ALREADY_OPEN` the rules derive from it; they show `UNKNOWN`. The rules are unchanged, so off mode still shows `OPEN` there (open follow-up for the owner).
  6. Headline and page colour (controller rulings, fix rounds 1 to 4; owner decision 2026-12-16, "AI may raise it"): on every decider path the status headline and the page colour come from two reads: the legacy read (the merged road with the rules' own S1, on the lift feed flag and operating status) and the merged S1 read (`OPEN` or `ON_HOLD` operating, `UNKNOWN` unknown, any other value not operating). By default they are the more conservative of the two (closed first, then unknown, then an open road with the resort not open, then a constrained road with the resort open, then open; the closed page colours share a rank), so S1 can lower the headline: a netted S1 never sits under an `OPEN` headline or the green page. S1 may raise the headline above the legacy read only as a verified AI answer (source `ai`, never a rules fill or a check) whose evidence quotes the explicit operating source, `resort_text`, from a block that was ok on the decided sheet (never stale, dead or absent). Then the merged S1 read stands; for example a stale lift feed (rules `UNKNOWN`) with the resort's own text "All lifts opening at 9:00, Gondola running" and an AI S1 `OPEN` quoting it gives an `OPEN` headline. The same text from a stale resort report (yesterday's "All lifts opening at 9:00") never raises it. The lift feed is not an explicit source (fix round 4): the legacy read already follows it, so a raise from it could only contradict it (eval case contradiction-d1: a verified quote "liftsOpen: 0" under an AI S1 `OPEN` raised the headline to `OPEN` before this fix). Nor is the override block: a quote could raise the headline only from an explicit open override (the rules' `S1_OVERRIDE_OPEN`), and any set override settles every resort answer through the override check, so an AI S1 quoting that block is shown only when no override is set (a Resort Notice or manual alert such as `hasManualAlert: true`), which never raises it. After a raise the page colour can stay closed under an `OPEN` headline, because the merged S1 read keeps its own page logic (for example season status `CLOSED`); that is the safe direction and is left as a deferred minor. Hours, forecast, snow report, lift history, power, weather or community evidence alone never raises it (never infer `OPEN` from indirect hints), so an AI S1 `OPEN` read from the published hours with no lift open keeps the legacy headline. The road side needs no rule of its own: the merged road (a verified AI answer, or a netted rules answer) feeds both reads, so it may move the headline either way (for example rules `CLOSED` under an active closure alert while the merged road is `UNKNOWN` reads `UNKNOWN`). The no-usable-feed guard is kept on both reads (no usable lift feed reads `UNKNOWN` unless the owner's `OPEN` override applies). Deriving both surfaces from S1 for every caller would change off mode (4 legacy scenarios with lifts Scheduled all day before opening day read `OPEN` in the legacy snapshot), so the rules surfaces keep the legacy read and off mode is byte-identical.
- **Lift feed that does not follow operations (owner, 2026-12-16, after eval run 2):** a resort config flag (`dataQuirks.liftFeedReflectsOperations`, default true) marks a lift feed known to read lifts open while the resort is closed; it is set in that resort's own config as observed behaviour. Owner rule (2026-12-16, widens the first version, which covered only open S1 to S3 fallbacks): for such a resort, no S1 to S5 answer may come from lift states, lift counts, Scheduled lifts or the lift history, for today, tonight or tomorrow. If the resort's own notice settles a question, the AI answers from it; otherwise the answer is `UNKNOWN`. So that resort's fact sheet has no lift feed and no lift history block at all (no warning flag on lift data the AI could still see), and the prompt tells the AI to answer S1 to S5 only from the resort's own text and facts that do not come from lifts, with the hours showing only what the clock rules out. Owner decision 2026-12-16, "AI paths only": every rules answer the decider shows for such a resort goes through the same net, so a rules S1 to S5 answer that rests on lifts shows `UNKNOWN`, whatever its value. That covers a per-question fallback (`rules_fill`, `check_evidence`), the override check (the override's own answer stands, a lift answer beside it does not), a whole-call fallback (`rules_fallback`), a budget stop (`rules_budget`) and no decision yet (for example after a not-ready sheet), in the answers the decider stores in shadow and serves in live. Rules answers that do not come from lifts stand: a stated closure, readings from the published hours and the season-closed override. Verified AI answers stand. With the AI off nothing changes: the rules are unchanged and off mode never reaches the decider.

### 8.2 Output and display

- The AI picks the 9 answers with evidence and confidence. Every screen renders them through the `DayStatus` surfaces and a fixed copy table. No AI-written headline or display text.
- **AI reasons (owner, 2026-12-16, amends the line above):** the AI adds a short reason (plain English, at most 140 characters, facts from the sheet only) to an answer that is `UNKNOWN`, any `LIKELY_` value, or given while road or resort sources conflict, naming each source, its time and which is newer when they conflict; `S4` `LIKELY_CLOSED` after days without lift operations names how many (the lift history block is `S4` evidence and carries the count). Deterministic checks drop a reason (never the answer) that is too long, has markup, a link or a long dash, names a number or clock time absent from the sheet, or sits on a clear answer, or on an `S4` `UNKNOWN` (owner decision 2026-12-16, eval run 4: `UNKNOWN` is the usual answer for tomorrow, so its reason adds nothing; `not_allowed`); each drop is a `reason` check in `status_decisions`. Only sheet values count for that check, never field names or ISO dates and instants; the road report block gives each conflicting source's time in resort-local form too, so a conflict reason can name it (fix round 1, 2026-12-16). The model writes the reasons as one required top-level string of `<question id>: <text>` lines, at most one per question (more are all dropped; a line naming no known question is dropped as `format`), which the code reads into the stored list. The output grammar has no headroom: an optional field on each answer and any top-level array both made it too large and every call returned HTTP 400 (eval run 3, fix rounds 2 and 3); only a plain string compiles. Reasons are stored during shadow and shown only in `live`, as one small line under the answer they explain (road reasons in the travel tile, resort reasons in the resort status tile), and only where the shown value is the AI's own; off and shadow serving are unchanged.
- Evidence quotes stay internal: logs, the shadow table, debugging. Users never see them.
- The AI summary stays a separate call that reads `DayStatus` (§6 #11 (a)).

### 8.3 Inputs (the normalized fact sheet)

- Neutral, source-agnostic blocks: road report, road alerts, weather alerts, forecast, lift feed, resort text and banners, snow report, hours, lift-run history, power, owner overrides, community. Each block has its fetch time, a stale/dead-feed flag, key values, and a verbatim excerpt of about 1,500 characters (§7.2). Block names never name an agency. A resort whose lift feed does not follow its operations gets no lift feed and no lift-run history block (§8.1), and its power block does not compare against lifts.
- **Reddit is in** (owner, overrides §6 #8) as the community block, **hint only**: no answer may rest on a Reddit quote alone. It needs an official or resort quote too, or that answer falls back to the rules. The shadow log records every answer Reddit changed.
- Webcams stay out.
- The silent-failure bugs in §2.a are fixed while building the fact sheet: a failed alert fetch is "unknown", not "no alerts", and stale resort payloads keep their real time.

### 8.4 Call, cost and budget

- §6 #2-5: one call per resort for all 9 answers; triggered on a normalized-input change plus published-hour boundaries, at most once per 15 minutes per resort; Claude Haiku 5.5 with effort `low` pinned; no escalation during shadow.
- §6 #6: budget guard as §4.8: all AI $0.80/day (decider $0.50, summary $0.15); monthly breaker at 60/80/100% of $25; ledger kept in the history DB; pre-call projection; at most 60 decider calls per resort per day. The owner sets a Console spend limit of about $30.
- Cap alert: a `/health` flag and one `ai_budget_exhausted` log line, read by the daily `/health` check. **Future:** phone push through ntfy.sh (plain HTTP, no new package, private topic as a secret config var).

### 8.5 Shadow, eval and go-live

- §6 #10: decisions go to a new `status_decisions` table in the production history DB, kept 60 days (apart from the 14-day raw ops retention).
- Eval cases: the 44 scenario rows, D1-D16, the real cases under [eval-cases/](eval-cases/) (first: [Whistler overnight storm, 2026-12-14](eval-cases/2026-12-14-whistler-overnight-storm/README.md)), about 40 fabricated curveballs (contradicting sources, every kind of alert-only closure, dead and frozen feeds, injection text in a banner or a Reddit post, time zones, overrides) and 40-60 real cases from shadow. Claude drafts each label with a reason; the owner reviews the curveballs and the unsure cases.
- Eval billing: the existing local key, used only by the eval script, capped at $20 by the script. Any Sonnet pass needs the owner's OK first.
- §6 #9 gates: shadow at least 14 days with a storm and a real road closure (none within 30 days: the fabricated closure cases stand in, with the owner's OK). Per question: 0 unsafe answers; label agreement ≥ 95% for road now and resort open now, ≥ 90% for the rest; **the AI at least as good as the rules** (the "+5 points" gate is dropped); fallbacks plus checks ≤ 10% of calls; ≤ 2 unexplained flips per resort per day; spend projected ≤ $15/month.
- §6 #12: **all at once.** `AI_STATUS_DECIDER_MODE=live` switches all 9 answers when every question passes. Rollback is the same flag, with no deploy.

### 8.6 Unified rules before the AI

- The unified rules take a small fix wave, deploy in shadow for 2-3 days, then switch to `on` while the AI is built.
- Alert-only closures keep the legacy caution handling in the unified rules (intended change IC1 withdrawn). Judging what kind of closure an alert describes is the AI's job.

### 8.7 Fallback rules: known gaps

The rules stay the fallback when the AI is out (§3.4) and the input the AI summary reads. These gaps are known and left for the AI on purpose (owner, 2026-12-14). The fact sheet must carry the data the AI needs to cover each one, and each has a real eval case.

| Gap | What the rules do | What the AI must see | Eval case |
|---|---|---|---|
| Tonight's snow is not counted for tomorrow | Tomorrow's snow signal reads only tomorrow's calendar day of forecast (`forecastSnowTomorrow`, mid). Snow forecast for the rest of tonight is filed under today. With an afternoon snow report showing little new snow, tomorrow reads "No fresh snow" and "firm or icy" before a storm night | The forecast block gives snow from now until tomorrow's opening as its own value (tonight plus early morning), per elevation, besides tomorrow's daytime total. The snow report block keeps its report time so the AI can see it predates the storm | [Whistler, 2026-12-14](eval-cases/2026-12-14-whistler-overnight-storm/README.md) |
| Boot race after a restart | The first advisor run after a dyno start can read a snapshot without the freezing level or full forecast ("Data is insufficient"); the AI summary cold start was called on those facts and its verdict shown (PROBABLY_NOT for 3.5 minutes) | Not an AI input. The decider must not call the model on a fact sheet whose required blocks are still loading; it waits for the first full refresh or serves rules with `source: rules_fallback`. Fixed for today's advisor and AI summary on branch `fix/boot-race-advisor` (`04741a9`, `6a2212c`): ECCC resorts wait for the first ECCC tick (capped at 5 min), and a missing required input (`computed.missingRequiredInputs`: failed road or lift feed, missing forecast or freezing level; not an unwired road feed) skips the AI summary while the rules answer stands | Same case, boot variant |

While these gaps stand, a rules answer on a storm night can read more negative than the snow warrants. When the AI is out that is the accepted cost.
