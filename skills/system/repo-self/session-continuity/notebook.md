# session-continuity — Notebook

## 2026-12-23 — Initial operating lessons

- Recover intent from prior context, but never use a chat summary as proof of current GitHub state.
- Re-fetch main, open PRs, exact base/head SHAs, reviews, workflow runs and job conclusions before resuming a repository task.
- Inspect workflow jobs individually: an overall run or earlier SHA can conceal pending, skipped or failed jobs.
- Keep GitHub remote access, host shell/checkout, Terminal Agent workspace and Android in-app Console Terminal distinct.
- A follow-on PR may be stacked on an unmerged base PR when it genuinely depends on that work; declare the dependency and preserve both PRs.
- Record skipped APK/OTA jobs as skipped, not built.
- Use the five Council perspectives as structured review roles in one session unless independently verified provider participation exists.
- Preserve exact SHAs, run IDs, changed paths, unresolved dissent and one next safe action in a durable PR/Issue handoff.
- Never write private chat memory, credentials, personal data or MiM private knowledge into repository artifacts.
