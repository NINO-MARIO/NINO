# NINO CI Resilience and PR Freshness

## Purpose
Prevent confusing or stale CI outcomes when `main` advances while a PR workflow is queued or running. This monitor complements and does not weaken the trusted-base Script Water Treatment admission gate.

## Installed controls
### PR Freshness Watchdog
`.github/workflows/pr-freshness-watchdog.yml` runs on PR open/synchronize/reopen/ready-for-review/edit events targeting `main`, pushes to `main`, a daily schedule, and manual dispatch.
- On a PR event, compares the event-captured base SHA with the live base branch SHA and checks GitHub's base-to-head comparison.
- If the event base moved or the PR head is behind/diverged, fails with an explicit reason and recovery instructions.
- On main pushes, schedule, and manual scans, inspects up to 100 open PRs and writes a drift table to the Actions summary. This scan is advisory; it does not make main fail because another PR is stale.
- Uses `pull_request_target` only to run trusted code from the base branch. It reads PR metadata through the API and never checks out or executes PR-head code.
- Uses read-only token permissions: `contents: read`, `pull-requests: read`.

### Exact-head regression tests
`tools/test/ci-freshness.test.js` tests freshness decisions without network access. The Android static test workflow runs this suite on every PR validation.

### Safe concurrency
The watchdog uses a workflow-specific concurrency group keyed by PR number (or ref), so a newer update replaces an obsolete watchdog run without canceling unrelated Android, House, or trusted-script workflows.

### No unsafe automatic branch repair
The monitor does not rebase, merge, force-push, or rewrite branches. Shared branches may contain collaborator work. A stale PR is reported and must be refreshed by its owning work lane, with conflicts reviewed and checks rerun on the new exact head.

## CI interpretation
- An empty classic Commit Status response does not prove there are no checks. Inspect GitHub Check Runs and Actions runs for the exact head SHA.
- A green older run does not validate a newer commit. Only the latest attempt on the exact current PR head is evidence.
- `queued` and `in_progress` are pending, not pass.
- `cancelled`, `skipped`, `neutral`, missing, or stale checks are not a successful required-check result unless a documented dependency marks that job as not applicable. A skipped downstream job must never be reported as pass.
- Documentation-only PRs may skip APK/OTA publication jobs, but static, policy, and regression checks still need to run.
- The trusted-base gate intentionally fails closed when its event base SHA is no longer the live main SHA. Do not remove or relax its equality check.

## Recovery runbook
1. Open the watchdog summary; identify PR number, event base SHA, live base SHA, and behind count.
2. Re-read the owning PR's current base/head SHAs and changed files.
3. Refresh the PR branch from its current base using the owning lane. Preserve shared/unpushed work; resolve conflicts explicitly; never force-push a shared branch.
4. Push a new head SHA and wait for watchdog plus relevant CI workflows.
5. Inspect Check Runs and workflow runs for that exact head. Rerun only transient failed jobs when appropriate; rerunning a stale event payload does not make it fresh.
6. Keep the PR unmerged until all required checks are green on the exact head and review requirements are satisfied.

## Repository settings caveat
At implementation time GitHub reported `main` as unprotected (`protected: false`, required status checks disabled). This workflow detects and reports drift, but cannot enforce merge blocking by itself. Enabling branch protection/rulesets and selecting stable required checks is a separate repository setting. Do not claim merge blocking is installed until GitHub confirms those settings.

## Maintenance
When adding or renaming CI workflows, verify intentional triggers, least-privilege permissions, unique concurrency groups, no PR-head code execution in privileged workflows, pinned action SHAs, and exact-head merge-gate semantics for pending/failed/cancelled/skipped/missing states.
