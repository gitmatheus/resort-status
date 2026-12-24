# AI advisor: cost model (D7: ≤ $25/month, hard cap)

- Status: proposed. Every number is **[ESTIMATE]** unless marked otherwise. Per-call token counts must be replaced with measured `usage` from the first pilot ([03-eval-plan.md](03-eval-plan.md)). The claude-api reference warns that token guesses are "routinely off by 3-10×" (`shared/evals/build-eval.md` §Failure modes).
- Prices are per 1M tokens, from the claude-api reference (cached 2026-11-03). Confirm on the pricing page before committing a budget.

| Model | ID | Input | Output | Cache read | 5-min cache write | Source |
|---|---|---|---|---|---|---|
| Claude Haiku 5.5 | `claude-haiku-5-5` | $0.10 | $0.50 | 0.1× ($0.01) | 1.25× ($0.125) | `shared/models.md`; `shared/model-migration.md` §Migrating to Claude Haiku 5.5 (rate for prompts ≤ 100K tokens) |
| Claude Sonnet 5.5 | `claude-sonnet-5-5` | $2 | $10 | $0.10 | $2.50 | `shared/model-migration.md` §Migrating to Claude Sonnet 5.5 |
| Claude Opus 5.5 | `claude-opus-5-5` | $4 | $20 | $0.20 | $5.00 | `shared/model-migration.md` §Migrating to Claude Opus 5.5 → What carries over |
| Claude Haiku 4.5 (current) | `claude-haiku-4-5-20251001` | $1 | $5 | 0.1× | 1.25× | `shared/model-migration.md` §Migrating to Claude Haiku 5.5 |

The Batch API is 50% off every token, including cache reads and writes (`shared/cost-optimization.md` §2.5; `typescript/claude-api/batches.md`).

## 1. The invariant

AI cost = resorts × runs per resort per day × cost per run. **It doesn't depend on users, installs, page views or push subscribers.**
- Runs happen on the server per resort × target day ([01](01-target-architecture.md) L5).
- The app, the web build and push read stored verdicts.
- Hard stops and unchanged fact hashes make no call.

A 100× growth in users changes AI cost by $0. Only adding resorts or slots changes it (§6).

## 2. Volume

Assumptions (PROPOSED schedule from [01](01-target-architecture.md)): 5 resorts; 6 slots per resort per day (today 05:30, 07:00, 09:00, 12:30; tomorrow 16:30, 20:00).

| Term | Value | Basis |
|---|---|---|
| Slot runs that actually call | 6 × 0.75 = 4.5 per resort per day | About 25% skipped: unchanged fact hash, or a hard stop (pass or resort closed, rain-dominant, extreme alert, missing data) [ESTIMATE] |
| Event-driven reruns | ~1 per resort per day | Material fact change between slots [ESTIMATE] |
| Verifier retries | +15% | Before tuning [ESTIMATE]; tracked in the eval as `retry_rate` |
| **Typical** | (4.5 + 1) × 1.15 × 5 × 30 ≈ **950 calls/month** (~32/day) | |
| **Hard cap** | 12 calls per resort per day including retries → **1,800 calls/month** | Enforced in code (§5) |

For comparison, the current website makes up to 90 calls/day, 60-90 realistic, about 1,800-2,700/month [DERIVED: code + ESTIMATE] ([00](00-current-pipeline.md) §4). The new design calls less often because of hash dedup, hard-stop skips and persistence (no cold-start calls).

## 3. Tokens per call

Shape of one call ([01](01-target-architecture.md) L3):
- **Static prefix S:** system prompt plus output schema, ≈ 2,500 tokens on the 5.5-generation tokenizer. Haiku 5.5's tokenizer counts about 30% more tokens than Haiku 4.5's for the same text (`shared/model-migration.md` §Migrating to Claude Haiku 5.5 → The same text counts as about 30% more tokens). Identical across resorts, so it caches.
- **Variable input U:** fact sheet plus resort text plus task line, ≈ 1,500 tokens.
- **Output O:** JSON (~250) plus adaptive thinking at `low` effort, ≈ 800 tokens. The plausible range is 300-2,000. Thinking is billed as output. Haiku 5.5, Sonnet 5.5 and Opus 5.5 all think by default (`shared/models.md` model descriptions).

**Caching.** The minimum cacheable prefix is 512 tokens on all three 5.5 models and 4,096 on Haiku 4.5 (`shared/prompt-caching.md` §API reference), so S caches on 5.5 models only.

Slots fire as bursts (5 resorts × 1 scenario within a minute or two), so the 5-minute TTL fits (`shared/prompt-caching.md` §Choosing the TTL). The 1-hour TTL wouldn't bridge 1.5-4 h gaps between slots, and it doubles the write price.

Each per-request verdict-enum schema variant ([01](01-target-architecture.md) L3) is its own cache entry (`shared/cost-optimization.md` §2.1). The blended estimate below assumes **40% of calls write S at 1.25× and 60% read it**.

| Model (effort) | Uncached per call | Blended per call (40% write / 60% read) | Notes |
|---|---|---|---|
| Haiku 5.5 (`low`) | $0.00080 | **$0.00069** | Caching saves little in dollars at this price |
| Sonnet 5.5 (`low`) | $0.0160 | **$0.0137** | Output is ~60% of cost; effort is the lever |
| Opus 5.5 (`low`) | $0.0320 | **$0.0273** | |
| Haiku 4.5 (new design, no thinking, ~3,050 in / 250 out) | $0.0043 | $0.0043 (can't cache: below 4,096) | Migration stepping stone only |
| Haiku 4.5 (current website design, ~4,300 in / 250 out) | $0.0056 | n/a | From [00](00-current-pipeline.md) §4 |

Formula: blended = S × input price × (0.4 × 1.25 + 0.6 × read multiplier) + U × input price + O × output price.

## 4. Monthly cost

| Model | Typical (950 calls) | At hard cap (1,800 calls), uncached worst case | Fits $25? |
|---|---|---|---|
| Haiku 5.5 low | **$0.66** | $1.44 | Yes, with ~20× headroom |
| Sonnet 5.5 low | **$13.0** | $28.8 | Typical yes. At the hard cap it can exceed $25, so the breaker (§5) must engage |
| Opus 5.5 low | **$25.9** | $57.6 | **No** as the primary model. Only as a rare escalation tier |
| Haiku 4.5 (new design) | $4.1 | $7.7 | Yes. It supports structured outputs, but it has no `effort` parameter and is a generation behind; quality is unknown until measured |
| Haiku 4.5 (today's website) | $10-18 (60-90 calls/day) | n/a | Current baseline, from code arithmetic |

**Sensitivity to output tokens** (the dominant term above Haiku). If thinking pushes O from 800 to 2,000 tokens:
- Sonnet 5.5 rises by $0.012 per call (+$11/month typical).
- Opus 5.5 rises by $0.024 per call (+$23/month).

Effort is the control: lower effort before prompting for brevity (`shared/model-migration.md` §Migrating to Claude Opus 5.5 → Choosing an effort level; §Migrating to Claude Sonnet 5.5 → Choosing an effort level).

### Hybrid options

The pattern is to re-run only verifier failures on a stronger model (`shared/cost-optimization.md` §2.6: "Re-run failures at higher effort").

| Primary | Retry / escalation (15% of calls) | Typical monthly |
|---|---|---|
| Haiku 5.5 low | Sonnet 5.5 low | $0.66 + 140 × $0.0137 ≈ **$2.6** |
| Haiku 5.5 low | Opus 5.5 low | $0.66 + 140 × $0.0273 ≈ **$4.5** |
| Sonnet 5.5 low | Opus 5.5 low | $13.0 + 140 × $0.0273 ≈ **$16.8** |

The eval decides which cell wins on quality ([03](03-eval-plan.md) §7). Pick the cheapest cell that meets every acceptance threshold, with projected typical spend ≤ $15, leaving 40% headroom under the cap.

### Batch for "tomorrow"

Tomorrow-slot calls are about 1/3 of volume (~320/month). Batch saves 50% on them:
- Haiku 5.5: ~$0.10/month
- Sonnet 5.5: ~$2.2/month
- Opus 5.5: ~$4.4/month

Constraints from the reference:
- Results can take up to 24 h, though most finish within 1 h (`typescript/claude-api/batches.md` §Key Facts).
- Batch requests can't set `fallbacks` (same section).
- Cache hits inside a concurrent batch are best-effort (`shared/cost-optimization.md` §2.5).

**Recommendation:** don't batch production verdicts unless Opus 5.5 is the primary model. If used, batch only the 16:30 tomorrow slot, and run a synchronous call if the batch hasn't ended by 19:00. Do use Batch for evals ([03](03-eval-plan.md) §9).

### Verifier and judge cost

- The production verifier is code: **$0**. Its retries are already in the volume (+15%).
- There is no LLM judge in production.
- The eval-only Haiku 5.5 tone judge costs about $0.0008 per graded case [ESTIMATE] ([03](03-eval-plan.md) §9).

## 5. Guards (cap enforcement)

| Guard | Mechanism | Default (PROPOSED) |
|---|---|---|
| Per-resort daily cap | Count calls (including retries) per `(resortKey, local date)`. Over the cap → `rules_fallback` | 12 |
| Global daily cap | Same, across resorts | 70 |
| `max_tokens` backstop | Per call; truncation fails V1 → fallback | 4,000 (sized for thinking plus JSON; `shared/cost-optimization.md` §2.4 calls `max_tokens` a backstop, not a tuning knob) |
| Spend ledger | After every call, cost = `input_tokens` × input + `cache_creation_input_tokens` × write + `cache_read_input_tokens` × read + `output_tokens` × output. `input_tokens` is the uncached remainder (`shared/prompt-caching.md` §Verifying cache hits). The price table is keyed by model ID, and the ledger row lives in `ai_runs` | Replaces the wrong estimator at `ai-summary-service.ts:92-111` |
| Pre-call projection | Refuse the call if month-to-date + worst-case cost of this call (full `max_tokens` of output) > budget | n/a |
| Monthly breaker | Config vars `AI_MONTHLY_BUDGET_USD=25`, `AI_BUDGET_DEGRADE_PCT=80`. At 60%: warning log. At 80%: no event reruns, slots only, the cheapest approved model. At 100%: **rules-only** (engine verdict + template prose, `source: rules_fallback`) until the month rolls over (Pacific time) | $25 |
| Console spend limit | Workspace spend limit in the Claude Console, the final backstop on the whole workspace (`shared/cost-optimization.md` §2.6, "Backstops") | **Owner action**, e.g. $30 |
| Separate eval workspace | Eval runs use a different workspace and API key with their own limit, so evals never eat the production cap. Prompt caches are per workspace (`shared/prompt-caching.md` §API reference) | **Owner action** |
| Reconcile | Weekly: ledger total vs Console usage. A gap above 10% is a bug | n/a |

Failure behavior is always "show the rules verdict". The breaker can never leave a tile empty.

## 6. Growth scenarios

Monthly calls ≈ resorts × (slots × 0.75 + 1 event) × 1.15 × 30 [ESTIMATE]

| Scenario | Calls/month | Haiku 5.5 | Sonnet 5.5 | Haiku + Sonnet retry | Opus 5.5 |
|---|---|---|---|---|---|
| Today's plan: 5 resorts, 6 slots | ~950 | $0.66 | $13.0 | $2.6 | $25.9 |
| 5 resorts, 8 slots | ~1,200 | $0.83 | $16.5 | $3.3 | $33 |
| 10 resorts, 6 slots | ~1,900 | $1.3 | **$26** (over) | $5.2 | $52 |
| 10 resorts, 8 slots | ~2,400 | $1.7 | **$33** (over) | $6.6 | $66 |
| 100× app users | unchanged | unchanged | unchanged | unchanged | unchanged |

Takeaway: Sonnet 5.5 as the primary model fits the cap only at today's scope. A Haiku-primary hybrid scales to 10 resorts with room to spare, if the eval shows it meets the quality bar.

## 7. Community lift area reports (measured 2026-12-23, real data)

The status decider reads community posts and replies and may report that a named lift area opens or stays closed. This section is the measured baseline for what that adds. Unlike §2 to §6, the numbers here are measured, not estimates.

### 7.1 Decider baseline (`status_decisions`, last 4 days, 596 calls)

| Term | Value |
|---|---|
| Calls | About 150 a day across 6 resorts |
| Cost per call | $0.00285 on average, about $0.42 a day |
| Daily cap | `DECIDER_DAILY_CAP_USD = 0.5` |
| Input per call | 4,941 new tokens plus 4,202 cache reads |
| Output per call | 3,501 tokens |
| Community excerpt | 0 to 1,081 characters of a fact sheet of about 10,000 characters |
| Stevens calls a day | About 26 (the 15 minute debounce) |

Of 579 hash triggered calls, about 5 changed only the community block. Other blocks drive nearly every call.

### 7.2 Size of the added text

1. Tokens per character: a regression over the stored sheets gives 0.379 tokens per JSON character. Plain comment text runs lower, so 0.38 is the upper bound used here.
2. Real replies (one off script, OAuth, top 5 per displayed post, 240 character cap per line):

| Resort | Posts | Replies | Replies in the last 24 h | Reply characters, top 5 |
|---|---|---|---|---|
| Stevens | 5 | 22 | 18 | 2,180 |
| Crystal | 5 | 27 | 22 | 3,295 |
| Whistler | 5 | 31 | 31 | 3,977 |
| Summit | 1 | 4 | 4 | 699 |
| White Pass, Baker | 0 | 0 | 0 | 0 |

### 7.3 Reddit rate limit

`x-ratelimit-remaining` went from 993 to 977 over our calls, about 1,000 per 10 minute window. The feature adds at most 30 calls per 20 minutes, about 1.5 a minute.

### 7.4 Added cost

1. Tokens: Stevens about +830 input tokens a call, Whistler about +1,500. At Haiku 5.5's $0.10 per million input tokens, about +$0.02 a day for all resorts.
2. Triggers: 75 new replies arrived in 24 h. If each one caused a call, that would be about +$0.21 a day, which crosses the cap. Owner decision 2026-12-23 (item 13): a new post or reply never triggers a call, so the added cost is the token cost only.
3. The report instructions are sent only to a resort with the community switch on, with community lines and named lift areas. Report lines ride inside the existing required `reasons` string, so every call sends the base output schema. A resort with the switch off sends the same call as before.
4. The decider eval for the new cases (3 cases, 3 repetitions) is projected at $0.0572 worst case, about $0.03 expected, against the $20 eval cap. Measured on Haiku 5.5: the curveball-community-* cases 15 calls $0.0314, the injection case 3 calls $0.0089, the recorded Stevens cases 18 calls $0.0331 (measured before their community lines were removed), 0 fallbacks.

### 7.5 Checks after deploy

1. Decider calls a day and cost stay under $0.50, and the call count does not rise above the baseline in 7.1.
2. The `[reddit] rate limit` remaining stays above 900.
3. `lift_area_reports` holds claims and outcomes, never post or reply text.
