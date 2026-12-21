# Admission Gate Trust Boundary

Status: Security architecture requirement. The current candidate-push admission workflow and generated-metadata writer are not an independent trust boundary. Do not activate scheduler-based admission or use candidate-workflow success as an acceptance certificate until the requirements below are implemented and tested.

## 1. Threat model

A candidate branch is untrusted input, including:
- source files, tests, package/build scripts, configuration, and generated files;
- `.github/workflows/**` and any workflow invoked by the candidate;
- admission policy, scheduler, checkers, test harnesses, and their dependencies;
- artifacts and logs produced by candidate-controlled workflows.

A candidate must not be able to modify the code that decides whether that same candidate passes. A Git worktree, checkout path, branch name, green check, workflow display name, artifact name, or successful exit code does not establish trust.

## 2. Findings verified on main at 5589016b67736941d8f6d701c627733812bb960b

1. `.github/workflows/terminal-agent-candidate-admission.yml` is triggered by `push: candidate/**`. The workflow definition for a push-triggered run is associated with the pushed ref; therefore candidate changes to the workflow cannot be treated as trusted policy.
2. The workflow checks out both `candidate` and `trusted`, but its final strict step runs `node tools/check.js --strict`, `bash tools/ci-gate.sh`, and `bash android/core-tests/run.sh` with `working-directory: candidate`. Those are candidate-controlled implementations.
3. The workflow runs candidate-provided focused tests. Such tests can be useful diagnostics, but cannot independently certify the code or gate behavior introduced by the same candidate.
4. `.github/workflows/terminal-agent-generated-metadata.yml` is a default-branch `workflow_run` listener with `contents: write`. It currently trusts a successful run named `Terminal Agent Candidate Admission`, downloads an artifact named from the candidate SHA, and copies allowlisted paths back to the candidate branch. A candidate-controlled source workflow can potentially influence the artifact content. A path allowlist constrains destinations, not the truth or provenance of bytes.

These findings invalidate candidate-workflow success as a sufficient admission certificate. Previously green CI on an earlier candidate head does not close this threat.

## 3. Required root of trust

The authoritative controller must execute from a workflow definition on the trusted default branch. A candidate-push workflow may be retained only as a non-authoritative notification/trigger; its conclusion, steps, artifacts, and claims are untrusted.

A trusted controller (for example, a default-branch `workflow_run` listener or explicitly dispatched default-branch workflow) must:

1. Verify the triggering repository is exactly `NINO-MARIO/NINO`, the source event is expected, the source branch matches the strict candidate naming policy, and the candidate commit exists in that same repository.
2. Resolve the exact candidate HEAD SHA and exact trusted base SHA from GitHub/Git objects; never trust a user-supplied short SHA or a mutable branch name as the evidence identity.
3. Verify ancestry from the expected base to the candidate head and calculate the complete base-to-head changed-path set and diff digest from Git objects.
4. Read gate-authority policy and every gate implementation from the trusted default-branch checkout. Record the trusted controller commit SHA, policy digest, and gate implementation digests.
5. Reject gate-authority changes before executing any candidate-controlled code. This includes workflow definitions, reusable workflows, composite actions, scripts, policies, schedulers, checker code, test harnesses, dependency manifests/lockfiles, package lifecycle hooks, runner configuration, and executable dependencies. The list must be derived from the actual gate dependency closure and reviewed when that closure changes; a short hand-maintained denylist is insufficient.
6. Run trusted checker implementations from the trusted checkout against candidate files as data wherever possible. Do not run candidate copies of checkers, policy, schedulers, or gate tests as the authority.
7. Bind every result to the exact candidate SHA, base SHA, diff digest, trusted controller SHA, policy digest, gate version, and run ID. Any mismatch, skipped gate, missing result, or changed candidate ref means QUARANTINE and rerun.

A `workflow_run` listener must not simply accept the triggering workflow's `conclusion == success`. It must independently perform the checks above. It must also validate the source run's repository, event, branch, workflow identity/path, and exact SHA using GitHub metadata; a workflow display name alone is not an identity check.

## 4. Candidate execution boundary

Before admission:
- Candidate content is data only. Do not execute candidate tests, scripts, package hooks, build logic, or workflows.
- Use trusted programs to inspect candidate files, Git metadata, manifests, and diffs.
- Treat candidate-produced test output, logs, artifacts, and summaries as untrusted claims.

After the trusted policy has accepted the change for execution:
- Run required candidate tests/builds only in an ephemeral, constrained environment.
- Use least-privilege permissions; do not expose write tokens, signing secrets, deployment secrets, or unrelated credentials.
- Do not persist checkout credentials.
- Restrict network access and filesystem scope where feasible; enforce time, memory, and process limits.
- Keep candidate execution and any write-capable promotion/generation job in separate jobs/runs with no shared credentials.
- Candidate tests are evidence about candidate behavior, not evidence that the gate controller itself is trustworthy.

A separate worktree is not an OS sandbox. The current local Terminal Agent helper's trusted Script Water Treatment is useful for local repository checks but does not, by itself, establish the hosted GitHub Actions trust boundary.

## 5. Generated metadata and artifact provenance

The write-capable generated-metadata workflow must not trust artifacts produced by a candidate-controlled workflow.

Preferred sequence:
1. The trusted controller validates the candidate and runs trusted metadata generators from the trusted checkout against the candidate tree.
2. The trusted controller emits a fixed-schema artifact containing exact candidate SHA, base SHA, trusted controller SHA, policy digest, source run ID, file list, and per-file content digests.
3. The writer runs only from a trusted default-branch workflow, verifies the artifact belongs to the trusted controller run and matches all recorded identifiers/digests, and rechecks the candidate branch still points to the exact tested SHA.
4. The writer copies only the independently generated fixed allowlist and performs a normal non-force update with expected-SHA protection. Any moved branch or mismatch aborts.
5. Candidate-supplied artifacts are never elevated to trusted generated metadata merely because their names or paths match an allowlist.

Keep write permissions out of the candidate execution job. If a separate writer is retained, its source workflow and accepted artifact provenance must be independently verified.

## 6. Parallel scheduler constraints

Parallelism is allowed only after the trusted controller has:
- established exact repository/base/head/diff identity;
- loaded policy and scheduler code from trusted main;
- rejected gate-authority modifications;
- generated an immutable gate plan from trusted policy.

The scheduler must run trusted gate entrypoints, not candidate-provided replacements. It must preserve separate per-gate outcomes, exact input fingerprints, timeout/failure states, and skipped states. A failed or missing required gate cannot be converted to pass by aggregation.

## 7. Lane and ownership boundaries

The current `tools/lanes.json` assigns `.github/workflows/**` and CI tooling to Claude's CI lane. It identifies `tools/check.js` and House paths as shared paths requiring prior declaration in Issue #166.

This document does not modify those paths or authorize bypassing lane ownership. Implementation of the trusted workflow/controller and generated-metadata writer must be coordinated in Issue #166 with the CI-lane owner. Shared checker or House changes require their existing declaration/owner process. Do not modify `NOW.md`, `ai/manifest.json`, or `house/state.json` by hand; use trusted generators under the agreed process.

## 8. Required adversarial tests before activation

The trusted controller must fail closed for at least these cases:

- Candidate changes or removes its own admission workflow.
- Candidate changes the generated-metadata workflow or a reusable workflow/composite action.
- Candidate changes `tools/check.js`, `tools/ci-gate.sh`, `tools/verify-all.sh`, Android core gate scripts, scheduler, policy, or gate tests.
- Candidate changes a dependency manifest, lockfile, package hook, runner config, or imported executable dependency used by a gate.
- Candidate workflow exits successfully while omitting checks or uploading a forged generated-metadata artifact.
- Candidate changes its branch after the exact-head check or after artifact generation.
- Trigger comes from a fork, another repository, an unexpected event, an unexpected workflow ID/path, or an invalid branch.
- A required gate is missing, skipped, cancelled, stale, or reports a different candidate/base/diff digest.
- The trusted checkout, policy, gate source, artifact provenance, or GitHub API evidence cannot be verified.

For each adversarial test, record the exact candidate SHA, expected quarantine/reject outcome, observed result, and trusted controller SHA.

## 9. Promotion hold

Until this trust boundary is implemented and independently reviewed:
- Keep PR #261 and #262 Draft/unmerged; do not activate the scheduler.
- Do not treat prior candidate-workflow green checks as sufficient admission evidence.
- Keep generated-metadata writeback disabled or restricted to independently generated, trusted-controller artifacts.
- Do not promote candidates or update main automatically.
- Do not alter PR #205 or its immutable merge ancestor `f562900cbbc67c802f9220d23c72e933d97a62ba`.

This is a security prerequisite, not a blanket rejection of useful work in the older PR stack. Port compatible capabilities only after trusted-main review and exact-head validation.
