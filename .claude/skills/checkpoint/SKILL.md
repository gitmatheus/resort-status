---
name: checkpoint
description: Save ResortStatus work progress to docs/progress/checkpoint.md so a future session can resume from exactly this point. Use when the user types /checkpoint, says "save progress", "checkpoint", "hand off", or before ending a long session.
disable-model-invocation: false
---

# Checkpoint ResortStatus progress

Write a resumable snapshot of the current work to `docs/progress/checkpoint.md` (overwrite) and append one line to `docs/progress/history.md`. Future sessions read the checkpoint first (CLAUDE.md says so).

Work spans two repos: this app repo (`resort-status`) and the server/website repo (`/Users/matheusgoncalves/CODE/GIT/is-stevens-open`). Report both.

## Gather facts (do not guess; mark unknowns as unknown)

1. For **each** repo: `git status --porcelain`, `git log --oneline -10`, `git diff --stat`.
2. Any background tasks or workflows still running: name, what they do, how to resume (run IDs and script paths). Also running emulators and dev servers (`adb devices -l`, Metro/Expo ports).
3. The active plan file under `~/.claude/plans/`, if one is in use, and which steps are done.
4. The latest **measured** gate results (tests, lint, typecheck, emulator verification JSON, eval scores). Run the check command if it's quick and the tree is stable. Otherwise report the last observed output and its time. Never claim a pass you didn't observe.
5. Decisions: `docs/adr/`, the decision table in the design spec under `docs/superpowers/specs/`, `docs/app/feature-map.md`.
6. Owner-blocked items and pending questions to the owner.

## Write `docs/progress/checkpoint.md` with exactly these sections

```
# ResortStatus checkpoint — <YYYY-MM-DD HH:MM local>

## Where we are
<2–4 sentences: current slice/goal and its state>

## Done (with evidence)
- <item> — <evidence: test/gate output, file, ADR>

## In progress
- <item> — <state, next concrete step, files involved, which repo>

## Next steps (ordered)
1. <exact next action, including the command or file to start with>

## Waiting on the owner
- <decision or manual task> — <exact step-by-step instructions already given or needed>

## Open risks / unknowns
- <item>

## Resume instructions
- Read: <files to read first, in order>
- Verify: <commands to confirm the state>
- Background work to resume or inspect: <run IDs/paths or "none">
```

## Rules

- **No secrets, tokens or private data.** Never copy `.env` values, API keys, bearer tokens, device serials of the owner's phone or push tokens into the checkpoint (it is committed). Refer to such things by env var name or path only.
- Be concrete: file paths, commands, slice IDs (S0, S0.5, S1…), ADR numbers, decision IDs (D1…).
- Keep it under ~120 lines; link to docs instead of duplicating them.
- Append to `docs/progress/history.md` one line: `- <date> — <one-line summary> (see checkpoint)`. Create the file if it's missing.
- Don't commit unless the user asks. Tell the user the checkpoint path and give a 3-line summary, with any owner action items at the bottom of the reply.
