# GitHub Stack Evidence Reconciler

**Status:** Normative evidence-classification contract.
**Implementation:** `tools/github-stack-evidence.js`.
**Regression tests:** `tools/test/github-stack-evidence.test.js`.

## Purpose

A pull request targeting another PR's branch is a manually stacked base relationship. It is not, by itself, proof that GitHub has registered the PR in its native stacked-PR model. Conflating these states can lead to incorrect dependency, merge, and reporting decisions.

GitHub's current documentation describes a `stack` object on pull-request REST resources and dedicated stack-management endpoints. This reconciler consumes already-fetched PR resources and distinguishes:

- `native_stack`: the PR resource contains a well-formed object-valued `stack` field;
- `manual_base_chain`: native metadata is absent, but the supplied parent PR's head repository, ref, and SHA exactly match the child PR's base repository, ref, and SHA;
- `not_stacked`: native metadata is absent and the PR targets the supplied default branch;
- `unknown`: evidence is missing, malformed, contradictory, or insufficient.

## Safety rules

- Missing `stack` metadata is not proof that no parent PR exists.
- A non-default base branch is not proof of a parent PR; verify the parent PR resource.
- A manual base chain must match repository identity, branch ref, and full head/base SHA.
- Never infer native membership from branch naming, PR title, or a base branch alone.
- Unknown remains unknown. Do not promote it to native or manual stack membership.
- This module is read-only policy logic. It does not create, extend, dissolve, retarget, rebase, merge, or otherwise mutate stacks or pull requests.

## Live observation: PR #393

The GitHub REST pull-request resource for PR #393 was fetched during the 2026-12-23 engineering session. Its head SHA was `cd755a82d345da3e04d551baa0030c28ed92870c`, its base was `feat/repo-conveyor-topology-engine-2026-12-23`, and the response did not contain a `stack` field. Therefore this observation does not establish native stack membership. The known base relationship remains a manually configured PR chain unless a separate parent-PR resource proves the exact repository/ref/SHA relationship.

## Integration contract

Call `inspectStackEvidence({ pullRequest, basePullRequest, defaultBranch })` only with fresh GitHub REST snapshots. Persist the source URL, fetch time, PR number, base/head SHAs, and response digest in the caller's evidence record. Re-fetch before any integration decision; this pure helper does not authenticate snapshots or provide freshness guarantees.

GitHub's native stack write endpoints are not exposed by the current connected GitHub tool surface used in this workflow. Do not simulate those operations by retargeting ordinary PRs and then claim native stack registration. Until a verified native-stack adapter exists, manual base chains remain supported as a distinct topology.
