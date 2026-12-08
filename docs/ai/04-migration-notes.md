# AI advisor: API migration notes (off Claude Haiku 4.5)

- Status: reference for whoever implements the AI rebuild in `is-stevens-open`. No code has been changed yet.
- Every API claim cites the claude-api skill reference bundled with Claude Code 2.1.334 (`shared/…`, `typescript/…`). If an item matters for a deploy decision, re-check it against live docs at implementation time.
- Code being migrated:
  - `src/services/ai-summary/ai-summary-provider.ts:43-109`: the only SDK call site;
  - `src/core/config.ts:1178-1207`: AI config vars;
  - `package.json:36`: `"@anthropic-ai/sdk": "^0.78.0"`; no `zod` dependency today.

## Today's request (what changes)

```ts
// ai-summary-provider.ts:59-73 (current)
anthropic.messages.create({
  model,                                   // "claude-haiku-4-5-20251001" (config.ts:1194)
  max_tokens: maxTokens,                   // 500 (config.ts:1201)
  temperature: 0.3,                        // removed (item 2)
  system: [{ type: "text", text: systemPrompt, cache_control: { type: "ephemeral", ttl: "1h" } }], // item 7
  tools: [toolDefinition],                 // replaced by output_config.format (item 3)
  tool_choice: { type: "tool", name: toolDefinition.name }, // 400 on Sonnet 5.5 / Opus 5.5 (item 3)
  messages: [{ role: "user", content: userMessage }],
}, { timeout: timeoutMs });                // 10 s (config.ts:1206), too short with thinking (item 5)
```

## Checklist

### 1. Model IDs [BLOCKS]

| Target | ID | Note |
|---|---|---|
| Haiku 5.5 | `claude-haiku-5-5` | No date suffix (`shared/model-migration.md` §Migrating to Claude Haiku 5.5) |
| Sonnet 5.5 | `claude-sonnet-5-5` | No date suffix (§Migrating to Claude Sonnet 5.5) |
| Opus 5.5 | `claude-opus-5-5` | (§Migrating to Claude Opus 5.5) |

- Keep the model in the `AI_SUMMARY_MODEL` config var, with defaults chosen by the eval ([03](03-eval-plan.md) §7).
- Add `AI_SUMMARY_EFFORT` (item 4) and `AI_RETRY_MODEL` for the hybrid option ([02](02-cost-model.md) §4).
- Read the serving model from the response's `model` field in logs and evals (`shared/evals/eval-hillclimb.md` §Step 0.5).

### 2. Sampling parameters: remove `temperature` [BLOCKS]

- Haiku 5.5 rejects non-default sampling parameters. On API version `2023-06-01`, `temperature` must be `1`; on `2026-10-21`, any value of `temperature`, `top_p` or `top_k` returns a 400 (`shared/model-migration.md` §Migrating to Claude Haiku 5.5 → Breaking change 2).
- API version `2026-10-21` removes them on every model, including in Batch `params` (`shared/api-version-migration.md` §Migrating to API version 2026-10-21 → 1. Sampling parameters are removed).
- Determinism now comes from structured outputs plus the verifier, not from temperature. The reference recommends exactly this for classification routes: "remove it, and constrain the output with structured outputs or an enum-valued tool" (Haiku 5.5 Breaking change 2).
- The `temperature: 0.3` call is a non-default value, so removing it is a **[DECIDE]** in the API-version guide. The owner's D8 design already replaces it, so recommend deletion.

### 3. Forced `tool_choice` → structured outputs [BLOCKS on Sonnet 5.5 / Opus 5.5]

- `tool_choice` `{type:"tool"}` / `{type:"any"}` returns a 400 on Sonnet 5.5 and Opus 5.5, including on `count_tokens` and Batches (`shared/model-migration.md` §Migrating to Claude Sonnet 5.5 → Breaking change 2; §Migrating to Claude Opus 5.5 → Breaking change 2; `typescript/claude-api/tool-use.md` §Tool Choice).
- Haiku 5.5 still accepts it, but a forced call **skips thinking** (`shared/model-migration.md` §Migrating to Claude Haiku 5.5 → "Forced tool calls skip thinking").
- The forced tool exists only to get JSON back, so replace it with **JSON outputs, `output_config.format`** (`shared/tool-use-concepts.md` §Structured Outputs; Opus 5.5 Breaking change 2: "if the forced call existed only to get JSON back, replace it with structured outputs").
- Supported on Haiku 5.5, Sonnet 5.5, Opus 5.5 **and Haiku 4.5** (`shared/tool-use-concepts.md` §Structured Outputs, "Supported models"). The format can therefore change first, while still on Haiku 4.5 (see Staging below).
- TypeScript: `client.messages.parse({ …, output_config: { format: zodOutputFormat(Schema) } })`, imported from `@anthropic-ai/sdk/helpers/zod`. `parsed_output` is null when parsing fails, so guard it (`typescript/claude-api/tool-use.md` §JSON Outputs). This adds `zod` as a server dependency, which `/api/v3` needs anyway (ADR-0002).
- Schema rules (`shared/tool-use-concepts.md` §JSON Schema Limitations):
  - `enum`, `const`, `anyOf`, `$ref` are supported;
  - `additionalProperties: false` is required on every object;
  - **not supported:** `minLength` / `maxLength`, numeric bounds, complex array constraints, recursion. The SDK strips these and validates client-side. Length and count limits therefore live in the verifier ([01](01-target-architecture.md) L4).
- Per-request verdict enum: a new schema pays a one-time compile cost, and compiled schemas are cached for 24 h (`shared/tool-use-concepts.md` §Important Notes). Use a small precomputed set (≤ 12 variants).
- Not compatible with Citations or prefill (same section). We use our own fact IDs, not the Citations feature.

### 4. Thinking and effort [BLOCKS for correctness; TUNE for values]

| | Haiku 5.5 | Sonnet 5.5 | Opus 5.5 |
|---|---|---|---|
| Thinking | Adaptive, on by default; `{type:"disabled"}` accepted at effort ≤ `high` | Adaptive by default; `{type:"disabled"}` → **400**; `{type:"between_tools"}` turns it off at effort ≤ `high` | **Always on**; `disabled` and `enabled`+budget both → 400 |
| Default effort | `medium` | `high` (recalibrated levels) | `medium` |
| Starting point for this route | `low` | `low` (classification and extraction) | `low` |
| Reference | `shared/model-migration.md` §Migrating to Claude Haiku 5.5 → Thinking is on by default; → Choosing an effort level | §Migrating to Claude Sonnet 5.5 → Breaking change 1; → Choosing an effort level | §Migrating to Claude Opus 5.5 → Breaking change 1; → Choosing an effort level |

- Set `output_config.effort` **explicitly** and pin it per route. A top-level effort change between requests invalidates the prompt cache (`shared/prompt-caching.md` §Invalidation hierarchy). Setting the model's default explicitly costs nothing (same section).
- Don't send `budget_tokens` (a 400 on all three) or `between_tools` (Sonnet 5.5 only; rejected by every other model, so a retry on another model must drop it; §Migrating to Claude Sonnet 5.5 → Breaking change 1).
- **Read content blocks by `type`, not position.** A response can begin with `thinking` blocks, and their text is empty by default (Haiku 5.5 → Thinking is on by default). `messages.parse` already exposes `parsed_output`.
- **`max_tokens` covers thinking plus the answer.** 500 (`config.ts:1201`) can be used up by thinking, leaving `stop_reason: "max_tokens"` before any JSON. Raise it to about 4,000 as a backstop ([02](02-cost-model.md) §5; `shared/cost-optimization.md` §2.4).
- To think less, lower effort; don't add prompt instructions. Remove any "don't think" wording (Opus 5.5 → Breaking change 1, "Prompts written for thinking disabled").

### 5. Timeout and errors [TUNE]

- 10 s (`config.ts:1206`) is tight with thinking. These are background slot jobs, so raise to about 60 s [ESTIMATE]. Measure p95 latency in the pilot ([03](03-eval-plan.md) §5).
- Replace string-matched error detection (`ai-summary-provider.ts:95-99`) with the SDK's typed exceptions (`typescript/claude-api/tool-use.md` §Manual Agentic Loop note: "Use the SDK's typed exceptions … Don't check error messages with string matching").

### 6. `stop_reason` handling: refusals and fallbacks [BLOCKS]

Branch on `stop_reason` **before** reading content. A classifier decline is HTTP 200 with `stop_reason: "refusal"`. On a refusal, structured output may not match the schema (`shared/tool-use-concepts.md` §Important Notes; `shared/model-migration.md` §Migrating to Claude Fable 5.1 → `refusal` stop reason).

| Model | Refusal categories | Server-side fallback | Our handling |
|---|---|---|---|
| Haiku 5.5 | `cyber`, `bio`, `frontier_llm`, `general_harms` ("benign work can also trigger it") | **None.** Don't send `fallbacks`: a list returns 400 (§Migrating to Claude Haiku 5.5 → Safeguards) | Treat as a V1 failure → `rules_fallback`; log the category |
| Sonnet 5.5 | `cyber`, `bio`, `frontier_llm`, `reasoning_extraction`, `general_harms` | `fallbacks: "default"` (beta `server-side-fallback-2026-07-01`) retries only `cyber` and `frontier_llm` on Claude Sonnet 5 (§Migrating to Claude Sonnet 5.5 → Safeguards and fallback) | Same as Haiku. The categories our route could trip (`general_harms`) aren't retried by the fallback, so don't enable it |
| Opus 5.5 | `cyber`, `bio`, `reasoning_extraction` (`reasoning_extraction` is never retried on a fallback) | `fallbacks: "default"` → expect Claude Opus 5 / `claude-opus-4-8`. The reference says to **ship the opt-in from day one** (§Migrating to Claude Opus 5.5 → Safeguards) | If Opus 5.5 is used (escalation only), opt in. Any fallback answer still goes through the verifier. The serving model is read from the response |

- Also handle `max_tokens` (output may be incomplete; V1 fails, then retry or fallback).
- A refusal is its own failure class in evals, not an accuracy zero ([03](03-eval-plan.md) G16).
- `fallbacks` can't be set on Batch requests (`typescript/claude-api/batches.md` §Key Facts).

### 7. Prompt caching placement [TUNE; free win]

Current problems ([00](00-current-pipeline.md) §2.2):
- The system prompt holds `Local time` with seconds, the day phase, per-call policy and resort-specific text, so it differs on every call.
- At ~2.6k tokens it is below Haiku 4.5's **4,096-token** minimum (`shared/prompt-caching.md` §API reference table). It has never cached.

Fixes:
1. **Freeze the system prompt.** One text for all resorts and scenarios: no timestamps, no conditional sections, no resort text (`shared/prompt-caching.md` §Architectural guidance, §Silent invalidators). Everything variable goes in the user message.
2. **Order:** system (static rules + examples) → [breakpoint] → user message (fact sheet, resort text, task line). Our output schema replaces tools, so tools don't appear at position 0.
3. **TTL:** 5 minutes, not 1 hour. Slot bursts are seconds apart, and gaps between slots exceed an hour either way (`shared/prompt-caching.md` §Choosing the TTL).
4. **Minimum:** 512 tokens on Haiku 5.5, Sonnet 5.5 and Opus 5.5 (same table; "check the prompt caching docs before relying on their values"). The static prefix (~2,500 tokens [ESTIMATE]) qualifies.
5. **Schema variants:** changing `output_config.format` acts as a cache breaker (`shared/cost-optimization.md` §2.1), so each verdict-range variant warms its own entry. Send calls in a burst grouped by variant.
6. **No pre-warm:** `max_tokens: 0` is rejected with `output_config.format` (`shared/prompt-caching.md` §Pre-warming → Rejected combinations), and background jobs don't need it.
7. **Verify from `usage`.** Add an integration test that a second identical-prefix request shows `cache_read_input_tokens > 0` (`shared/prompt-caching.md` §Verifying cache hits). Caches are per workspace, so eval traffic in another workspace doesn't warm production (§API reference).

### 8. Prefill, tokenizer, history [CHECK]

- **Prefill:** a 400 on Haiku 5.5 (§Migrating to Claude Haiku 5.5 → Breaking change 3). Current code uses none. Keep it that way.
- **Tokenizer:** Haiku 5.5 counts about 30% more tokens for the same text (§Migrating to Claude Haiku 5.5 → The same text counts as about 30% more tokens). Recount with `count_tokens` against the target model before trusting [02](02-cost-model.md).
- **Preserved thinking:** editing earlier turns invalidates thinking blocks on the 5.5 models (Haiku 5.5 → Breaking change 5; Sonnet 5.5 / Opus 5.5 → Breaking change 3). Our calls are single-turn, so the verifier retry is a **fresh single-turn request** with the failure list in the user message. Never replay or edit an assistant turn.

### 9. SDK and API version [BLOCKS for the version switch]

- The current TypeScript SDK is `^0.78.0` (`package.json:36`). TypeScript SDK **1.0.0** is the first release that sends `anthropic-version: 2026-10-21` by default (`shared/api-version-migration.md` §Set the version).
- That major release has its own breaking changes (`shared/api-version-migration.md` §5):
  - API keys are sent as `Authorization: Bearer` (check any proxy that reads `X-Api-Key`);
  - Text Completions are removed;
  - tool-runner client-side compaction is removed (TypeScript).

  Our code uses only `messages.create`, so the expected impact is small. Follow the per-SDK migration page named in that section at implementation time.
- Check that `messages.parse` and `@anthropic-ai/sdk/helpers/zod` exist in the pinned version before relying on them. The bare model-ID strings work in every SDK version (§Migrating to Claude Haiku 5.5 intro).
- `2026-10-21` also rejects a `document` block in an `assistant` message and a `text` block with `citations` in a `user` message (§2026-10-21 changes 2-3). We use neither.

### 10. Cost estimator [BLOCKS for the $25 breaker]

- Replace `estimateCostUsd` (`ai-summary-service.ts:92-111`). It uses Haiku 3.5 prices, and it subtracts cache reads from `input_tokens`, which already excludes them (`shared/prompt-caching.md` §Verifying cache hits: total prompt = `input_tokens` + `cache_creation_input_tokens` + `cache_read_input_tokens`).
- Use a per-model price table (the [02](02-cost-model.md) header) and price writes by TTL (`usage.cache_creation` splits 5-minute and 1-hour writes, same section).

## Staging (one lever per change, each eval-gated)

| Step | Change | Model | Gate |
|---|---|---|---|
| 1 | Freeze the system prompt, move variables to the user message, fix the estimator, delete `temperature` (API-version DECIDE), replace forced tool use with `output_config.format` | Haiku 4.5 (still supports structured outputs) | Unit tests; B1 eval baseline unchanged within the noise floor |
| 2 | Fact sheet, range, verifier, fallback ([01](01-target-architecture.md)) | Haiku 4.5 | Eval: G3, G4, G7 = 0 |
| 3 | Model swap plus effort sweep (C1-C5, H1) | 5.5 models | Acceptance thresholds ([03](03-eval-plan.md) §10) |
| 4 | SDK 1.0.0 / API version `2026-10-21` | chosen | Tests pass; no sampling params anywhere |
| 5 | Live behind `AI_SUMMARY_SHADOW_MODE`, then switch on | chosen | 1-2 weeks of shadow `ai_runs` reviewed by the owner |
