# Autonomous Engineering Conveyor — Notebook

## Durable lessons
- A PR queue is a dependency graph, not a flat list. Merge prerequisites first and revalidate stacked descendants afterward.
- “Mergeable” is metadata, not an authorization or quality verdict.
- Bind every check to the exact current head SHA; skipped, cancelled, queued, in-progress, missing and stale checks are not passes.
- NINO's `tools/merge-guard.js` defines required check semantics and base/PR metadata constraints. Read its current source and tests before relying on it.
- Trusted-base admission is separate from candidate code execution. Never run untrusted PR scripts in a privileged writer context.
- The owner delegated routine low-risk PR merges; that delegation does not bypass repository rules, required reviews, protected paths, or security/production gates.
- A blocked PR should not freeze independent safe lanes.
- After a merge, verify GitHub's merged state and merge SHA, then verify the new main contains it and re-evaluate dependent PRs.
- Do not equate merge with release, OTA publication, device validation, or runtime correctness.

## Improve this skill only from observed evidence
Record a lesson only when it is reusable and supported by a concrete PR, exact SHA, test, workflow run, or failure mode. Do not store private user memory, credentials, or MiM data.

## 2026-12-27 — Merge Guard execution boundary
- A Merge Guard unit test proves the judge's behavior, not that `tools/merge-guard.sh <PR>` ran. Before merge, distinguish CLI execution, GitHub branch/ruleset enforcement, and assistant-side evidence reconciliation.
- A path-sensitive guard must mirror the existing workflow's actual `pull_request.paths` filters for every required matrix; a new workflow check can otherwise be ignored as an unknown diagnostic.
- Approval requirements come from the active ruleset for the actual target branch. A ruleset with zero required approving reviews must not be turned into a universal human-review queue.

## 2026-12-27 — Approval gates must follow the actual target ruleset
- Do not add an unconditional `reviewApproved` precondition to an autonomous merge primitive when the target branch may require zero approvals.
- Preserve scoped owner delegation, exact-head CI, dependencies, explicit GitHub mergeability, expected-head mutation, idempotency, and post-merge verification.
- GitHub's merge endpoint remains the final authority for configured branch rules. A rejected or unconfirmed merge must not complete the durable ledger; never trust a caller-supplied flag to waive server-required review.
