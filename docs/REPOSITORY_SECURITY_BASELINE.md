# Repository Security Baseline

**Snapshot date:** 2026-12-23 (UTC+7)
**Repository:** `NINO-MARIO/NINO`
**Default branch:** `main`
**Purpose:** Record observed GitHub controls separately from proposed policy. This file is a dated snapshot, not a live monitor.

## 1. Live observations

The GitHub repository API reports the repository is public and `main` is the default branch.

The GitHub branch resource for `main` reported:
- `protected: false`
- `protection.enabled: false`
- required status checks enforcement: `off`
- required status check contexts: empty

The repository rulesets API returned two active branch rulesets:
- **Claude** — targets only `refs/heads/Claude-NINO`. It includes a required `house` status check, required signatures, linear history, CodeQL code scanning, Copilot code review, and PR conversation/review rules. Its required approving review count is `0`, and its bypass list contains one Integration actor with `always` bypass.
- **trial-protected** — targets only `refs/heads/trial/protected`. It includes a required `house` status check, required signatures, linear history, and PR/review rules. Its bypass actor list is empty and its required approving review count is `0`.

Neither active ruleset targets `refs/heads/main`. The ruleset names do not imply protection of other branches.

The branch-protection detail endpoint returned HTTP 403 to the connected integration, but the branch resource itself explicitly reports `protected: false` and `protection.enabled: false`.

No `CODEOWNERS` file was found at:
- `CODEOWNERS`
- `.github/CODEOWNERS`
- `docs/CODEOWNERS`

The repository API did not return a `security_and_analysis` object in the accessible response. Therefore the state of secret scanning, push protection, and other repository-level security toggles is **unknown**, not disabled and not enabled.

The current main commit `3b029da10828c8c5aa73d2cbc626adfeede6efea` has GitHub commit verification `verified: true`. This verifies the commit signature under GitHub's verification result; it does not prove the source is safe or that every change was independently reviewed.

## 2. Existing controls found

- `.github/workflows/pr-script-water-treatment.yml` uses `pull_request_target` with read-only contents/PR permissions, checks out the trusted base SHA, fetches the PR head as data, verifies the exact head SHA and ancestry, then runs the trusted-base script filter. It does not intentionally execute the PR's scripts.
- `.github/workflows/terminal-agent-candidate-admission.yml` uses `contents: read`, checks out the exact candidate and trusted `main` separately with `persist-credentials: false`, runs candidate tests in a read-only-token workflow, and invokes the trusted-base filter.
- `.github/workflows/terminal-agent-generated-metadata.yml` separates a privileged `workflow_run` metadata writer from read-only static/regression jobs and revalidates the source run, candidate branch, main SHA, and branch head.
- The repository's House suite includes Honey Room admission tests that distinguish provider identity, GitHub authorization, owner approval, and read-only guest access. These are useful defenses for that subsystem, not proof that every issue/comment or tool-dispatch path is protected.
- Active rulesets exist for `Claude-NINO` and `trial/protected`; they do not protect `main`.

## 3. High-priority gaps

1. **Default branch protection is absent.** A direct write to `main` is not blocked by the observed branch protection/ruleset state. Do not rely on agent policy alone to prevent it.
2. **No CODEOWNERS file was found.** Sensitive workflow/security changes do not currently have a file-based owner-routing declaration.
3. **Privileged metadata writer credential persistence.** The `workflow_run` writer checks out candidate content with `persist-credentials: true` while the job has `contents: write`. The inspected path runs trusted generators, but credentials should not remain configured in the candidate worktree.
4. **Agent input policy is not yet enforced by every runtime dispatcher.** The new helper and tests are policy primitives; actual tool dispatch must call them with authenticated source metadata before side effects.
5. **Repository security toggles are not verified.** Secret scanning, push protection, Actions default token permissions, and private vulnerability reporting remain unknown from the available API response.
6. **In-app GitHub Agent default target.** The previously inspected `workTarget()` returned the configured branch when no branch was supplied. PR #396 proposes requiring an explicit `nino/*` branch and rejecting the configured default branch; this is not active until merged and app cache refresh is verified.

## 4. Proposed main ruleset

A future main ruleset should be configured in GitHub settings, not simulated by repository files. Suggested baseline:
- target exactly `refs/heads/main`;
- require changes through pull requests;
- require exact-current required checks from the expected GitHub App (confirm the current House and browser check identities before selecting them);
- require branches to be up to date with the base;
- block force pushes and deletion;
- require signed commits if the full contribution workflow can satisfy it;
- do not add broad or always-on bypass actors;
- keep approval count at zero only if no independent reviewer is available; do not claim independent human review in that configuration;
- enable code-owner approval only after a real `CODEOWNERS` file and an eligible reviewer other than the PR author exist;
- add CodeQL/code scanning and secret scanning/push protection where available, and verify each setting after configuration.

Before applying a ruleset, check every active automation path that writes to `main`, all required status check names and sources, the owner’s ability to recover from a misconfiguration, and whether the selected rules would block legitimate maintenance. The connected GitHub tools available in this session can read rulesets but cannot create or update them; no settings mutation was attempted.

## 5. Operational interpretation

A commit SHA is an identifier, not a complete trust decision. GitHub also provides signed-commit verification, rulesets, protected branches, review requirements, status checks, CodeQL, secret scanning, push protection, and artifact attestations. Those controls must be independently enabled and verified.

The correct security model is layered:
- identity and permission checks;
- source provenance and content integrity;
- exact-revision review and CI;
- isolated execution with least privilege;
- GitHub-side branch and repository enforcement;
- auditability and recovery.

Unknown settings remain unknown. A passing CI run proves only the checks that actually ran on the exact revision.
