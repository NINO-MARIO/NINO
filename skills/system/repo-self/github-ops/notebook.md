# ประสบการณ์ของ github-ops

## 2026-12-21 — exact-head evidence and safe consolidation
- Before continuing work across sessions, re-fetch the current branch, PR head, base SHA, changed files, and workflow runs; an earlier status message is not current evidence.
- A passing check on an older commit does not validate a later head. Record the exact SHA associated with every result.
- Distinguish source integration from live runtime behavior, and distinguish skipped/action-required checks from successful checks.
- When consolidating old PRs, preserve the unique capability and its regression test; do not copy stale generated metadata or blindly merge an old branch.
- Keep PR #205's immutable merge ancestor and do not rewrite remote history to reduce the visible commit count.
