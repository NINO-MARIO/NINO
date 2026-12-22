# Trusted PR Admission Bootstrap and Capability Preservation Plan

**Status:** Historical bootstrap decision record. The one-time workflow correction was implemented by PR #295 and the restored trusted-admission path was verified on a fresh exact-head PR by PR #296. This is not a pending bootstrap proposal or a standing merge exception. This file does not activate a workflow, grant permissions, waive a required check, or authorize a merge.
**Repository baseline reviewed:** `main` at `c5280851687e0015b12294595bd1b3b52f8233a0`.
**Related change:** PR #294, head `5cd14ebb832b1623401070ec9f230f0dd0e98c8e`.
**Scope:** Trusted PR Script Water Treatment bootstrap and preservation of existing Terminal Agent capability.

## Current implementation status (2026-12-22)

- PR #295 merged as `259aa8c9e69b19c748ba12dcc988f7fdeaaef8c1`. It added the missing step-scoped `PR_BASE_SHA` environment value to the trusted workflow's PR-head fetch step. The documented one-time bootstrap was used only for that exact correction; its original failed trusted check remains recorded transparently in the PR history.
- PR #296 merged as `baddde6b2eac422820281c44a64b74c35e6d688e`. It recorded post-bootstrap boundary corrections and reported a successful fresh `Trusted-base PR script admission` check on exact head `662f80b781e478eaf99e7591d967166aa2214edd` (run `50891171094`, check-run `157087521622`).
- The normal trusted admission check remains required. Every later PR must obtain fresh evidence for its own exact head and current base; historical success is not reusable evidence.
- Do not repeat the bootstrap procedure, expand the PR #291 exception, or treat this document's historical alternatives/checklist as active authorization. Inspect the live workflow, Merge Guard, and exact-head checks before acting.

## 1. Verified repository facts

- `.github/workflows/pr-script-water-treatment.yml` is a `pull_request_target` workflow. It checks out the event base SHA as trusted code, fetches the PR head as Git data, verifies the fetched head and ancestry, then invokes the trusted-base `tools/script-filter.js` against a detached PR worktree.
- The workflow has read-only `contents` and `pull-requests` permissions. It does not execute PR-authored scripts as part of this admission step.
- Historical pre-bootstrap finding: the then-current `main` snapshot did not define the step-scoped `PR_BASE_SHA` value used by **Fetch PR head as data without executing it**. PR #294 was the initial correction attempt; the successful owner-authorized bootstrap correction was merged in PR #295, as recorded in the current implementation status above. This is resolved, not a current defect.
- GitHub loads the `pull_request_target` workflow from the base repository's default branch, not the PR head. Consequently, a PR cannot activate its own revised workflow definition before that definition is present on the default branch. The one-time sequencing problem was resolved by PR #295; do not repeat or generalize that bootstrap.
- `tools/merge-guard.js` currently requires the exact check name **Trusted-base PR script admission** by default. `tools/merge-guard.sh` contains a specific bootstrap exception for PR #291 only. This plan does not extend that exception.
- `.github/workflows/terminal-agent-candidate-admission.yml` is a separate trusted candidate controller. It runs candidate checks on `candidate/**` pushes and has a `workflow_dispatch` trigger, but its current job/check identity and evidence contract are not the PR-bound **Trusted-base PR script admission** check. Its success must not be relabeled or treated as a substitute for that required check.
- `tools/terminal-agent-workspace.sh` and `tools/test/terminal-agent-workspace.test.js` encode existing workspace safety behavior, including exact-base trusted filtering, candidate/base ancestry checks, and protections against destructive workspace/history operations. Preserve and regression-test these contracts.

## 2. Bootstrap objective

Restore the normal automated PR validation loop without permanently requiring a person to manually review every PR and without weakening Merge Guard.

The steady state must be:
1. A trusted workflow sourced from the default branch handles the PR event.
2. It validates the exact PR number, repository identity, base SHA, head SHA, ancestry, and changed-content identity.
3. It treats PR content as data during admission; it does not execute PR-controlled workflow, checker, scheduler, package hook, or script code with privileged credentials.
4. It runs the trusted-base admission logic.
5. GitHub records the result against the exact PR head commit under the established check identity.
6. A head, base, or relevant diff change invalidates prior evidence and causes a fresh run.
7. Merge Guard accepts only complete, current, exact-head evidence and remains fail-closed on missing, stale, ambiguous, skipped, or mismatched checks.

## 3. Original one-time bootstrap decision path (resolved by PR #295)

PR #294 had a bootstrap dependency: the corrected `pull_request_target` workflow was in the PR, while GitHub loaded the currently active workflow from the default branch. This historical dependency was resolved by the owner-authorized, narrowly scoped PR #295 workflow correction described above. The alternatives below record the decision analysis; they are not open options or instructions to repeat the bootstrap.

Before choosing a mechanism, inspect whether a trusted default-branch workflow already exists that can safely perform the complete PR-bound admission and produce the required check identity. The current Terminal Agent candidate controller does not meet that contract and is supplemental evidence only.

If no existing controller can meet the contract, evaluate these alternatives in a separate, narrowly scoped security review:

- **Preferred long-term option:** a trusted default-branch controller that uses GitHub's native Actions job-check reporting where possible, with exact PR/head binding and a final metadata recheck.
- **External Check Runs option:** if an independently created Check Run is genuinely required, verify the actual credential type and repository permission required by GitHub's Checks API. GitHub documents Checks write access and GitHub App authorization constraints. Do not assume the ordinary Actions `GITHUB_TOKEN` or the connected GitHub user token can create arbitrary Check Runs. Any GitHub App introduces a new trust root, installation scope, secret lifecycle, and audit obligation.
- **One-time merge bootstrap option:** if the workflow cannot otherwise be activated, consider a narrowly scoped, owner-authorized bootstrap procedure for the single workflow-fix PR. It must have independent review of the exact diff and workflow semantics, exact base/head SHA binding, complete passing evidence for every other required check, a recorded rationale, and an immediate post-merge rerun of the now-active trusted admission check. This is a proposal for review, not an active exception or permission to merge. Do not generalize it to later PRs.

Do not create a dead-end workflow or PR merely to claim progress. Do not use candidate workflow success as a substitute for the required PR check. Do not rename, remove, downgrade, or make the required check optional to escape the bootstrap dependency.

## 4. Required security properties

- Keep the trusted workflow sourced from the default branch.
- Keep permissions least-privilege; read-only admission remains the default.
- Keep PR head content as data during the privileged admission phase.
- Pin and compare exact base/head SHAs; verify ancestry and current refs.
- Recheck PR metadata and relevant refs immediately before publishing/accepting evidence to reduce time-of-check/time-of-use races.
- Bind evidence to PR number, repository, base SHA, head SHA, diff identity, trusted workflow/controller revision, and run identity.
- A new head SHA, changed base, or changed diff requires fresh evidence.
- Fail closed on missing, stale, ambiguous, incomplete, or mismatched evidence.
- Do not alter Actions event policy, permissions, concurrency, secrets, or unrelated workflows as a shortcut.
- Do not modify Merge Guard requirements or add an exception as part of this documentation-only plan.

## 5. Terminal Agent capability-preservation contract

**Terminal Agent must not be degraded. Proven capabilities are assets to preserve, not optional features to trade away for simpler CI.**

Every change touching Terminal Agent, its adapters, tools, workspace, browser integration, workflows, permissions, schedulers, or tests must:

1. **Preserve existing behavior and useful features.** Do not silently remove, stub, disable, hide, rename away, narrow, or make existing capabilities unavailable. Do not replace a working capability with a weaker manual-only, slower, less reliable, or less capable path merely to simplify implementation.
2. **Preserve operational quality.** Do not casually reduce responsiveness, throughput, reliability, concurrency, context handling, tool access, browser integration, workspace safety, or successful task completion. Any proposed trade-off requires measured evidence, a documented reason, and explicit owner approval.
3. **Map before changing.** Identify affected capability IDs, source paths, callers, adapters, permission boundaries, workflows, and regression tests before editing. Search for existing implementations before creating replacements or duplicates.
4. **Prove non-regression.** Run relevant existing tests plus new tests on the exact proposed head SHA. Compare behavior with the known baseline. Where performance or reliability could change, record reproducible before/after measurements; do not invent thresholds or claim equivalence without data.
5. **Require replacement parity for removals.** A removal or redesign is admissible only with an explicit owner-approved migration plan, a capability-by-capability replacement map, parity evidence, regression coverage, rollback path, and documentation of any accepted limitation.
6. **Protect the verification system.** A candidate must not weaken or remove the tests, workflows, permissions, or evidence needed to verify its own Terminal Agent changes. Candidate-authored tests are not the sole authority for admission.
7. **Keep Terminal Agent first-class.** Do not downgrade it to a secondary or decorative participant, and do not remove a useful integration merely because another agent or workflow can perform a similar task. Shared identity or overlapping functionality is not proof of redundancy.

If preservation cannot be demonstrated, quarantine the proposed change rather than deleting or weakening the existing capability.

## 6. Original verification and acceptance checklist (historical)

- [ ] Confirm the active default-branch workflow revision and its source SHA.
- [ ] Reproduce the original missing-`PR_BASE_SHA` failure from recorded logs.
- [ ] Verify PR #294's exact one-line correction and ensure no unrelated changes.
- [ ] Verify no PR-authored code executes in the privileged admission job.
- [ ] Verify exact PR/base/head/diff binding and ref rechecks.
- [ ] Verify the resulting required check is attached to the exact PR head SHA.
- [ ] Verify all other required checks and Merge Guard inputs on the same exact head.
- [ ] Verify a changed head/base invalidates old evidence.
- [ ] Run Terminal Agent browser integration and applicable workspace/capability regressions on the same exact head.
- [ ] Confirm Terminal Agent workflow permissions, concurrency, and existing features are unchanged unless a separately approved change proves necessity and parity.
- [ ] Record run IDs, workflow SHA, commit SHA, test outputs, and known limitations.
- [ ] Keep merge/deployment blocked until the repository's owner-approval rule and all required gates are satisfied.

## 7. Explicit non-goals

This plan does not authorize direct writes to `main`, force pushes, history rewriting, weakening Merge Guard, disabling required checks, broadening Actions policy, granting new credentials, automatic merging, or reducing Terminal Agent capability. Documentation is not enforcement; implementation and exact-SHA evidence are still required.

## 8. Research references

- GitHub Actions: [Securely using `pull_request_target`](https://docs.github.com/en/actions/reference/security/securely-using-pull_request_target)
- GitHub Actions: [Events that trigger workflows](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows)
- GitHub REST API: [Check runs](https://docs.github.com/en/rest/checks/runs)
- Repository implementation reviewed: `.github/workflows/pr-script-water-treatment.yml`, `.github/workflows/terminal-agent-candidate-admission.yml`, `tools/merge-guard.js`, `tools/merge-guard.sh`, `tools/terminal-agent-workspace.sh`, and `tools/test/terminal-agent-workspace.test.js`.
