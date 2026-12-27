# PR Freshness Watchdog — operating and validation policy

## Purpose and boundary
The watchdog is a read-only drift detector. It answers whether open pull requests still descend from the current `main`; it is not a branch migration tool, merge guard, or merge executor. It must never rebase, retarget, force-push, close, approve, or merge a pull request.

## Evidence protocol
1. Read the live `main` branch and validate its full 40-character commit SHA.
2. Enumerate every open PR using bounded pagination. Hitting the page limit, receiving malformed data, or seeing an incomplete page is a failed scan.
3. For each PR, call the Compare endpoint with the exact observed head SHA in the URL. Validate compare status, non-negative integer `behind_by`, compare base SHA, and merge-base SHA. Bind the requested URL head SHA to the PR snapshot; GitHub's Compare REST response has no top-level `head_commit` field, so do not invent or require one. Use the shared repository-topology reconciliation rules; do not infer ancestry from PR numbers, historical base branches, or event payloads.
4. Re-read live `main` and the complete open-PR inventory after comparisons. If either changed, discard the entire scan and fail; never publish a partial result as current.
5. For `pull_request_target`, validate the event PR number/base/head, compare that exact head, then re-fetch the same PR and `main`. Any identity movement invalidates the result. For `push`, `schedule`, and `workflow_dispatch`, scan the complete open-PR inventory.
6. Keep the report explicit about current, stale, skipped, unknown, and failed states. API errors, malformed SHA values, missing compare fields, and unknown ancestry fail closed with an actionable diagnostic.

## Regression requirements
- Test the pure ancestry assessor for exact-main ancestry, behind/diverged histories, stale compare bases, wrong merge bases, retired base refs, and malformed evidence.
- Test the executable `run()` entrypoint for `pull_request_target` and non-PR event paths (`push`, `schedule`, and `workflow_dispatch`). This catches environment wiring and dispatch errors that helper-only tests cannot see.
- Mock GitHub API responses using the actual Compare REST response shape (`base_commit`, `merge_base_commit`, `status`, `behind_by`, `commits`; no `head_commit`); tests must not require network access, repository credentials, or mutate refs.
- Include a non-PR inventory test with at least one open PR so the post-merge push path exercises the Compare endpoint and complete-inventory recheck.
- Run the watchdog regression suite in the required Static checks and tests workflow before merge.

## Merge and recovery contract
- A green watchdog check does not grant merge permission. Merge readiness is separately determined by the active `protect-main` ruleset, all required checks on the exact current PR head, review-thread policy, clean ancestry, and expected-head merge precondition.
- A stale PR is reported, not rewritten. The owning work lane must reconcile it to live `main`, resolve conflicts, push a new head, and rerun checks.
- If `main`, the PR inventory, or a PR head moves during evidence collection, restart the scan from a fresh snapshot. Never reuse an earlier green result.
- After a merge, verify the PR's merged state, merge commit, live `main` ancestry, and push-triggered workflow results. A post-merge watchdog failure is a delivery defect and must be fixed through the protected-branch workflow.
- Do not create an Issue or duplicate PR merely to describe work already authorized. Keep one root-cause repair consolidated in one focused PR and update the operational state files after the final merge/build evidence is available.
