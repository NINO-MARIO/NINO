# NINO Repository Intelligence

## Purpose
A read-only GitHub evidence collector that supplements GVSI and the existing House status engine. It does not replace them.

## Architecture
- Collector: tools/repo-intelligence-collector.js
- Snapshot: repo-intelligence.json, bound to observed_at and the live main SHA
- Human report: repo-intelligence.md, published to GitHub Actions Step Summary and as an artifact
- Scheduler: .github/workflows/repo-intelligence.yml, triggered by main pushes, PR updates, manual dispatch, and every six hours

## Coverage
The collector reads repository metadata, branches, open PRs, open Issues (excluding PRs), workflow definitions/runs, artifacts, releases, rulesets, main branch protection, main status/check-runs, and security alert endpoints when permissions permit.

For up to 50 open PRs it separately reads:
- Current base/head refs and full SHAs.
- GitHub compare result for base...head (ahead/behind and merge base).
- Check-runs and commit statuses for the exact current head SHA.
- Review submissions and latest review state per reviewer.

It also reads the Bugs & Worms ledger and detects TASK_STATE.md / BUILD_STATE.md presence in the checked-out workspace.

## Evidence semantics
- Verified: retrieved successfully from the authoritative API.
- Unknown: permission denied, feature unavailable, endpoint not found, or no runtime proof. Unknown is not zero and is not success.
- Failed: an actual collection operation failed for a reason other than expected access or availability limits.
- Partial: collection completed with explicit caps or incomplete pagination.
- Stale: reserved for a future freshness policy; the collector does not label a fresh API response stale.

A missing check inventory remains Unknown. An exact-head report never substitutes an older run or a synthetic merge ref.

## Limits and blind spots
- Branch, PR, and Issue inventories paginate up to ten pages.
- Recent workflow runs, artifacts, releases, and security alert inventories are capped at three pages.
- PR enrichment is capped at 50 open PRs to bound API use.
- Ruleset, branch protection, and security APIs can be unavailable because of token permissions or product entitlements. The report shows Unknown rather than an invented zero.
- GitHub repository APIs cannot prove that external ChatGPT, Claude, Gemini, Render, or local agent processes are alive. Agent runtime remains Unknown until an authenticated heartbeat registry exists.
- Artifact presence does not prove that an APK is production-ready. Signing provenance, source SHA, release identity, and physical-device validation remain separate evidence gates.

## Run
Set GITHUB_REPOSITORY=owner/name and GITHUB_TOKEN with read access, then run:
node tools/repo-intelligence-collector.js

Run tests:
node tools/test/repo-intelligence-collector.test.js

## Security
The collector uses GET requests only. It never creates comments, Issues, PRs, branches, commits, releases, deployments, or settings changes. Tokens are read from the environment and are not written to snapshots. Keep workflow permissions read-only.
