# Claude Code instructions

Follow [AGENTS.md](AGENTS.md) in full.

Session start: if `docs/progress/checkpoint.md` exists, read it first and resume from its "Next steps". Verify its claims with the listed commands before relying on them.

Project skills (`.claude/skills/`):
- `checkpoint`: save progress.
- `android-emulator-verify`: Android builds; enforces emulator-before-phone.
- `snow-conditions-specialist`, `road-travel-specialist`, `resort-operations-specialist`: domain knowledge for advisor prompts, eval labeling and push-alert wording.

Use Impeccable for any UI work, and the `claude-api` skill before touching anything Claude/Anthropic-related.
