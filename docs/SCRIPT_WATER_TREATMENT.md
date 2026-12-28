# NINO Script Water Treatment

## Purpose
This is the first admission barrier before larger automation work. It is a read-only quarantine gate: it may reject a proposed script, but never deletes files, rewrites code, or automatically approves a change.

## Protected ancestor and second copy
- PR #205 is the architectural ancestor: merge commit `f562900cbbc67c802f9220d23c72e933d97a62ba`.
- `archive/pr205-ancestor` is a Git-level full-tree archival reference pinned to that exact commit.
- `tools/baselines/pr205-tree.json` is a second, independently inspectable snapshot: 2,349 tracked blob paths with Git modes and blob SHAs, plus the exact tree object identity.
- The filter verifies the snapshot against Git's object database and checks that the archive branch still points to the exact ancestor. A moved/missing archive ref or mismatched tree fails closed.
- This is integrity detection, not a claim that GitHub branch/tag rules are configured. Main currently has no server-side branch protection; administrators must protect the archive ref and require checks for an unbypassable control.
- The workflow also defines a future `pull_request_target` gate: once this workflow and filter are present on main, trusted base-branch code inspects the PR in a detached worktree without executing PR code. This target-side gate cannot protect the PR that first introduces it; it becomes effective for subsequent PRs after the workflow is on main.

## Treatment stages
1. **Provenance:** verify the PR #205 merge commit, tree SHA, complete file list, modes and blob SHAs against Git objects.
2. **Coarse screen:** inspect the exact `base...HEAD` diff. Every added, modified or deleted executable script needs exactly one admission record.
3. **Purpose and reuse check:** each record states purpose, rationale, and which existing capability was checked before proposing another script.
4. **Test proof:** every record references at least one existing regression-test file. A referenced test must exist and be named in a GitHub Actions workflow; file existence or workflow mention alone is not proof of a passing test.
5. **Duplicate screen:** compare changed scripts with tracked scripts. Token-equivalent copies and very high-confidence near-copies (>=0.99 token-set similarity with near-equal token counts) are rejected. This conservative detector is not semantic proof.
6. **Global declaration screen:** for changed JavaScript loaded by `index.html` or `chat.html`, reject duplicate top-level function/var/let/const/class names that collide with another script loaded by the same page. This is a conservative line-anchored declaration scan; unusual syntax and dynamically loaded scripts still need review.
7. **Quarantine:** missing metadata, duplicate/stale records, unavailable base history, invalid baseline, missing tests, or duplicate detection returns nonzero. Nothing is auto-deleted or silently accepted.

## Admission record contract
`tools/script-admission.json` is scoped to the current diff, not a permanent catalogue. It rejects duplicate paths and stale entries. Each changed script needs:
- path and exact change status (`A`, `M`, or `D`);
- concrete purpose;
- necessity rationale;
- reuse/duplicate search explanation;
- one or more existing regression-test paths.
- when changing a script present in the PR #205 snapshot, an explicit `preserves` list naming the ancestor capabilities retained; deleting one also requires a detailed `retirement_reason`.

## Limits
- Text similarity cannot prove semantic equivalence or quality.
- The filter does not judge usefulness from file length, age, language, or author.
- It does not replace static checks, domain tests, security review, or owner approval.
- PR #205 is not editable. Improvements must preserve its ancestor snapshot and be evaluated against current main.
- It does not split work into app/CI/agent lanes; it is one shared admission gate.

## Run locally
```sh
node tools/script-filter.test.js
node tools/script-filter.js --base=origin/main
```
The Git history must include PR #205 and `origin/archive/pr205-ancestor`. House CI uses `fetch-depth: 0`.


## Capability preservation is evidence-bound
- Every changed/deleted executable script inherited from PR #205 must declare the exact stable capability IDs mapped to that source path in `house/pr205-capability-test-map.json`.
- The filter rejects unknown IDs, missing mappings, duplicate IDs, and any mapped capability not marked `direct`.
- Every mapped test file and literal evidence anchor must exist; all mapped test paths must also be listed in the script admission record and wired into workflow YAML.
- In trusted-base mode, the capability map, evidence test contents, and workflow wiring are read from the trusted base checkout. A PR cannot replace its own evidence by editing the map, test anchors, or workflow.
- This is a fail-closed admission contract, not semantic proof that every production behavior is correct. Exact-head CI must execute the tests; entries marked `partial` or `gap` remain unqualified for ancestor-script changes until their coverage is improved and reviewed.


## Historical admission ledger behavior

The ledger is candidate-diff aware. Every script changed in the current
candidate must have an exact matching record. Records for unchanged scripts
that were admitted in earlier candidates may remain for audit continuity, but
their paths must still exist. A previously accepted deletion may remain as a
historical record only when it carries a detailed retirement reason. A missing
historical script without an accepted retirement record fails closed.
