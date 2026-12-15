# Lessons learned

Rules that came from real mistakes, for every new agent session in both repos (`resort-status` and `is-stevens-open`). Read before writing code, plans or reviews. Newest first. Topic lessons stay in their own docs and are linked here.

## 2026-12-15: Never use single-character names

**What happened.** The AI status decider plan (`docs/superpowers/plans/2026-12-15-ai-status-decider.md`) shipped test snippets such as `const a = await assessWithFetcher(failingFetcher)`, `const s = buildFactSheet(i, st, null)` and `blocks.map((b) => b.id)`. A scan of the server repo on `3c89c8c` found about 766 lines with single-character names in `src`, `public` and `scripts`, and about 2,238 in `tests`.

**Why it matters.** A single letter carries no context. The reader has to trace the assignment to learn what `a` is, and a later edit can reuse it for something else unnoticed. The old rules allowed it "in trivial local cases", and that exception is how they spread.

**The rule.** Never use a single-character name: not for variables, parameters, arrow parameters, loop counters, catch bindings, destructuring or type parameters, in source, tests, scripts, docs or plan snippets, however short the scope. No exceptions.

| Bad | Good |
|---|---|
| `const a = await assessWithFetcher(failingFetcher)` | `const failedFetchAssessment = await assessWithFetcher(failingFetcher)` |
| `const s = buildFactSheet(i, st, null)` | `const factSheet = buildFactSheet(dayStatusInputs, statusResponse, null)` |
| `blocks.map((b) => b.id)` | `blocks.map((block) => block.id)` |
| `for (let i = 0; i < lifts.length; i++)` | `for (const lift of lifts)` or `lifts.forEach((lift, liftIndex) => ...)` |
| `catch (e)` | `catch (fetchError)` |
| `function toObservation<P>(r: Record<string, unknown>)` | `function toObservation<Payload>(observationRow: Record<string, unknown>)` |
| `(_, v) => ...` | `(_key, fieldValue) => ...` |

**How it is enforced.**
1. Written into `CLAUDE.md` and `AGENTS.md` in both repos, and into the server's `.claude/rules/engineering-rules.md` and `writter-rules.md`.
2. AI status decider plan, Task 0c: renames every existing single-character name in the server repo, adds ESLint `id-length` (min 2) for `src`, and `scripts/check-single-char-names.ts` for `public`, `scripts` and `tests`, run as a gate on every later task.
3. Reviews reject any diff that adds one.

## Topic lessons elsewhere

- Before-open gap and off-hours status (2026-12-15): [docs/ai/08-before-open-gap-rules.md](ai/08-before-open-gap-rules.md), "Lessons learned (for new sessions)".
