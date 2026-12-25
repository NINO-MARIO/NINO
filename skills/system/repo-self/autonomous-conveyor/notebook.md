# Autonomous Engineering Conveyor — Notebook

## Durable lessons
- A PR queue is a dependency graph, not a flat list. Merge prerequisites first and revalidate stacked descendants afterward.
- “Mergeable” is metadata, not an authorization or quality verdict.
- Bind every check to the exact current head SHA; skipped, cancelled, queued, in-progress, missing and stale checks are not passes.
- NINO's `tools/merge-guard.js` defines required check semantics and base/PR metadata constraints. Read its current source and tests before relying on it.
- Trusted-base admission is separate from candidate code execution. Never run untrusted PR scripts in a privileged writer context.
- The owner delegated routine low-risk PR merges; that delegation does not bypass repository rules, required reviews, protected paths, or security/production
  gates.
- A blocked PR should not freeze independent safe lanes.
- After a merge, verify GitHub's merged state and merge SHA, then verify the new main contains it and re-evaluate dependent PRs.
- Do not equate merge with release, OTA publication, device validation, or runtime correctness.

## Improve this skill only from observed evidence
Record a lesson only when it is reusable and supported by a concrete PR, exact SHA, test, workflow run, or failure mode. Do not store private user memory,
credentials, or MiM data.
