# ChatGPT Decision Rules (proposed, v2)

**Status:** Proposed. Documentation only. Grants no permissions, does not bypass branch protection, CI, Merge Guard, or any denied path.
**Applies to:** Gideon (ChatGPT operator) in NINO repository sessions.
**Relationship:** Fills gaps in `docs/PR_LANE_GOVERNANCE.md`, `docs/GITHUB_WORKFLOW_DELIVERY_POLICY.md`, `docs/CHATGPT_STRUCTURAL_OPERATOR_CONTRACT.md`, and `docs/NINO_OPERATOR_START_HERE.md`. Where this file and those files conflict, the conflict is listed in section 2 and must be resolved by the owner.

## 1. Session start (required)

1. Record live `main` SHA and timestamp.
2. List open PRs with base ref, base SHA, head ref, head SHA, draft state, and changed paths.
3. Record available tools. If no host shell exists, write `HOST_TERMINAL=NOT_AVAILABLE`. Do not infer it.
4. Write the result to `TASK_STATE.md` before any implementation, PR mutation, merge, or other write action.

**Bootstrap exception:** fetching the live state and reading `TASK_STATE.md` are necessary read operations. If a new branch is needed to update the file, creating that branch from the just-recorded live `main` SHA is the only permitted write prerequisite. Record the exception and then write `TASK_STATE.md` before any other repository mutation. If the task-state update cannot be made, stop before implementation.

## 2. Known conflicts (owner decision required)

|ID|Conflict|Sources|Interim rule|
|---|---|---|---|
|C1|PR base must be `main`, but several open PRs stack on unmerged feature branches|Lane governance §3; delivery §3; open PRs #391, #392, #396, #397, #398 (revalidate live)|Do not create new stacked PRs. Use section 3.|
|C2|Completed work must be non-draft, but drafts are used as a holding area|Delivery §2, §6; drafts #391, #392, #396, #397, #398 (revalidate live)|Drafts are not a queue. See section 5.|
|C3|Default merge is a merge commit, but recent merges to `main` were squashes|Delivery §7; merge history|Do not change the method unilaterally. Owner decides.|
|C4|No background work between sessions, but the owner wants autonomous operation|Structural contract §10; owner request|Autonomy needs a real trigger and runtime. Documents do not grant it.|

These examples are a dated proposal, not a live queue. Re-fetch them at each session.

## 3. Base-drift decision procedure

Gather every fact in 3.1 from live GitHub state, then apply the decision table in 3.2 from top to bottom. The first matching row wins. A missing fact is `UNKNOWN`, never an assumed false value; if a decision depends on an unknown fact, HOLD and gather evidence.

### 3.1 Facts to collect

|Fact|How to get it|
|---|---|
|`base_state`|open / merged / closed-unmerged, from the PR of the base branch|
|`base_behind`|commits on current `main` not contained in the PR's base SHA|
|`main_touched`|paths changed on `main` since the PR's base SHA, intersected with this PR's paths|
|`conflict`|whether a clean merge of this PR into current `main` is possible; test on a temporary ref, never on the contributor's PR branch|
|`superseded`|whether the intended change already exists on `main` (identical tree for its paths, or a merged PR with the same purpose)|
|`dup_head`|another open PR has the same head branch / commit set|
|`depends_on`|a PR named in the body as a prerequisite, and its live state|
|`denied_touch`|any path in the denied list of section 7|
|`rebase_count`|rebases already performed on this task, recorded in `TASK_STATE.md`|
|`checks_head`|exact-head check conclusions for the PR's current head SHA|
|`age_days`|days since the PR was last updated|
|`operator_owner`|whether this PR is actually owned by this operator, based on attributable author/lane evidence; do not count every repository PR against one operator's limit|

### 3.2 Decision table (first match wins)

|#|Condition|Decision|Required action|
|---|---|---|---|
|D1|`denied_touch` is true|ESCALATE_OWNER|Stop. Do not change the PR. Report the exact path.|
|D2|`superseded` is true|CLOSE_SUPERSEDED|Close with a link to the merged PR or commit that holds the change.|
|D3|`dup_head` is true and this PR is the newer duplicate|CLOSE_DUPLICATE|Close with a link to the older PR; preserve the older PR and its history.|
|D4|`depends_on` names an open PR|HOLD|Record the dependency and owner/next action. Do not create a new PR on top.|
|D5|`base_state` = merged|RETARGET|Create a new branch from current `main`; re-apply only the still-needed change. Do not force-push the old branch. Re-check supersession first.|
|D6|`base_state` = closed-unmerged|RESTART|Create a new branch from current `main`; close this PR with a link and reason.|
|D7|`conflict` is true and `main_touched` overlaps a shared file (section 4)|SPLIT_OR_RESTART|Split out independent paths or restart from `main` with a smaller scope.|
|D8|`base_behind` > 20 commits|RESTART|Rebuild from current `main`; preserve the old branch and PR history.|
|D9|`conflict` is true, there is no shared-file overlap, and `base_behind` <= 20|REBASE if `rebase_count` < 3, otherwise RESTART|Rebase onto `main` only on an isolated operator-owned branch, then rerun exact-head checks. Never rewrite another contributor's branch.|
|D10|`age_days` > 7 and there is no progress|HOLD_WITH_OWNER|Name the blocker, owner and next action in `TASK_STATE.md`, or close with a reason.|
|D11|`base_state` = open, no dependency, `main_touched` is empty, `conflict` is false, and no earlier rule matched|KEEP|Keep the base. Do not rebase for no reason.|

If any required fact is unknown, use HOLD rather than skipping the relevant row. `checks_head` must be considered before any merge; a failed, skipped, cancelled, pending or stale required check blocks merge.

### 3.3 Anti-thrash rules

- A decision is stable for 24 hours unless a new fact in 3.1 changes. Do not flip RESTART to REBASE and back without new evidence.
- After any REBASE or RESTART, previous exact-head check results are stale. Re-run and report them against the new head SHA.
- Write a decision record before the action: facts and values, evidence references, decision, reason, action, and expected verification.
- A branch update is not a merge authorization. Merge Guard, branch protection, exact-head CI and owner permissions remain authoritative.

## 4. Shared files (never rebase onto these alone)

Treat these as shared/collision-sensitive. If `main_touched` contains one of them, use D7 rather than a routine rebase:

- `README.md`, `PROJECT_MAP.md`, `ARCHITECTURE.md`, `SKILLS.md`, `DECISIONS.md`, `TASK_STATE.md`, `BUILD_STATE.md`
- generated files such as `NOW.md` and `house/CODEMAP.md`
- `.github/**`, `house/**` registries, and common schemas

Generated files must be changed only through their canonical generator. A shared-file overlap does not automatically mean the task is impossible; it means the change must be split or deliberately rebuilt and reviewed against the current shared contract.

## 5. PR and draft limits

- Open PRs owned by this operator: soft target 10. Count only PRs attributable to this operator/lane, not every open PR in the repository. Exceeding the target recommends consolidation but does not block independent, non-overlapping work or strand an existing task.
- New PRs per decision: at most 1.
- A draft older than 24 hours must be converted to non-draft when implementation is ready for CI, or closed with a reason. Do not mark incomplete work ready merely to satisfy an age limit.
- Stale PRs with no update for 7 days: close with a reason, or name the blocker, owner and next action.
- Never close or retarget another operator's PR solely to satisfy these limits.

## 6. Stop and park rules

- Park a task only when the blocker is written in `TASK_STATE.md` with owner, evidence and next action.
- Stop immediately when:
  - the same CI check fails twice for the same root cause;
  - a change touches a denied path;
  - a required check is skipped and the skip is not explained by policy;
  - the exact head SHA changes after a check result was recorded;
  - the required live facts are contradictory or cannot be obtained;
  - an action would rewrite another contributor's branch or shared history.
- A stop on one task does not prohibit unrelated, independently authorized read-only investigation or work on a separate safe path. Record the stop boundary.

## 7. Denied paths and owner-only controls

The following paths are protected. A scoped owner authorization may permit a PR change after exact-diff review and exact-head CI; protected changes must never be pushed directly to main:

- `tools/ci-gate.sh`, `tools/verify-all.sh`, `tools/merge-guard.sh`, `tools/check.js`, `house/build.js`: changes require explicit owner authorization and focused verification.
- `.github/**`, including `unpack-zip.yml` and `android-rekey.yml`: workflow changes may be prepared in a PR after owner authorization, must pass workflow/security validation, and must not be pushed directly to main.
- `android/signing/**`, repository secrets, signing keys, branch-protection/ruleset settings: remain direct-owner operations and are not changed by repository automation.

Changes to these require the owner to make them directly in GitHub. This is a hard boundary, not a normal PR lane.

## 8. Direct pushes to main

Direct commits to `main` are not allowed. Five commits were written straight to `main` in one day (for example `88cf5e6`, `0990b3b`, `5809b3b`, `1e699a8`, `339f86e`). Record them as a process incident, not as precedent. Verify the cited commit IDs and dates before treating this list as a complete incident record.

## 9. Evidence language

- **Passed:** completed successfully on the stated exact head SHA.
- **Skipped:** not passed. Report as skipped; do not silently count it as success.
- **Not run:** no execution evidence exists. Say so.
- **Pending:** still running on the stated SHA.
- **Cancelled / timed out / failure:** report the actual terminal conclusion; none is a pass.

Every success claim names the repository, PR, exact SHA, workflow run ID, check/job name and conclusion. If the connector does not expose a run ID or a local check was not executed, say which evidence field is unavailable; never invent it.

## 10. Owner actions that cannot be delegated

1. Turn on branch protection or a ruleset for `main`.
2. Resolve C1 to C4.
3. Choose the merge method (C3).
4. Grant the operator's GitHub credential the write scope it needs. The operator cannot change its own scope; this must be done in GitHub App or connector settings.
5. Decide whether the proposed PR/draft/age limits are appropriate for the repository's current queue.

## 11. Open questions

- Who decides C3 and C4? The repository owner decides; until then, preserve existing policy and do not change merge method or claim background autonomy.
- Which runtime will provide the trigger for autonomous work, and where does it run? This requires an explicit owner-selected runtime, trigger, credentials, budget, observability and stop controls. A document, scheduled promise, or open PR is not a runtime.
- Should C1 be resolved by converting each dependency chain into parent-first mainline PRs, or by an explicitly governed stacked-PR exception? Until decided, do not create new stacked PRs.

## 12. Review notes and compatibility safeguards

This v2 remains **proposed**. The following edits make the decision table deterministic and avoid unintended effects:

1. Added a bootstrap exception for reading and updating `TASK_STATE.md`; otherwise the rule would be circular when a branch must first be created to write the record.
2. Moved dependency HOLD ahead of base-retarget decisions, and moved the >20-commit restart threshold ahead of ordinary rebase.
3. Moved the 7-day no-progress hold ahead of KEEP so an old unchanged PR cannot bypass stale-PR handling.
4. Added `conflict=false` to KEEP. Unknown facts now fail closed to HOLD.
5. Clarified that the three-PR limit applies only to PRs attributable to this operator, not all 25 open repository PRs.
6. Clarified that only operator-owned isolated branches may be rebased; other contributors' branches and shared history are not rewritten.
7. Corrected an apparent example typo in the fifth direct-main commit short SHA only if verified against GitHub history; otherwise preserve the supplied value as an unverified reference. The source proposal's `5809c9e` is retained verbatim pending verification.

### Relationship to existing repository policy

- `docs/PR_LANE_GOVERNANCE.md` already requires fresh `main` starts, exact path ownership, collision checks, non-draft PR delivery and parent-first dependency merges.
- `docs/GITHUB_WORKFLOW_DELIVERY_POLICY.md` currently says merge commits are preferred when preserving integration history is required, and says squash/rebase need documented policy and owner acceptance. C3 therefore remains an owner decision.
- `docs/CHATGPT_STRUCTURAL_OPERATOR_CONTRACT.md` and `docs/NINO_OPERATOR_START_HERE.md` already require live-state reconciliation, explicit host-terminal availability, exact-SHA evidence and a TASK_STATE handoff.
- This proposal does not override any existing protected path, workflow, Merge Guard, branch rule, credential scope, or owner-only setting.

**No runtime or permission changes are included.**

## 13. Executable decision support

The proposed rules now have a deterministic, side-effect-free implementation in
`tools/operator-decision-engine.js`, with regression coverage in
`tools/test/operator-decision-engine.test.js` and inclusion in the trusted
`house/test.js` suite.

The engine chooses among reusing an existing task PR, consolidating duplicate
same-task PRs, waiting for an unmerged dependency, refreshing stale exact-head
evidence, retargeting an eligible operator-owned PR to main, rebuilding an
overgrown operator-owned stack, serializing on a path collision, or creating
one feature branch when the operator-owned PR budget permits.

It deliberately does not call GitHub or mutate refs. A trusted adapter must
fetch live PR metadata, verify branch ownership and exact SHAs, obtain the
owner-authorized base-migration flag, and then perform only the selected action
through the existing GitHub permission boundary. Unknown ownership, stale
evidence, unresolved dependencies, conflicts, or missing authorization fail
closed. This is executable decision support, not a background worker or a
change to GPT model weights.



## 14. Gideon protocol completion and capability consolidation

When a task adds or changes a Gideon/operator protocol, mark it as a protocol-change task and finish the entire round before promotion:

1. Inspect the existing protocol, callers, registries, tests, permissions, and actual execution path before adding a parallel implementation.
2. Inventory useful capabilities and map their owners, boundaries, and dependencies.
3. Implement the chosen changes rather than leaving a proposal or placeholder.
4. Integrate with existing systems only where evidence shows a real compatible caller; avoid duplicate routers, queues, registries, or agent facades.
5. Run focused regression tests and relevant repository/PR checks.
6. Update canonical documentation and file-role metadata where required.
7. Re-fetch the exact PR head and verify every check and evidence item against that SHA.

### Capability inventory

Explicitly inspect Terminal Agent (workspace isolation, candidate worktrees, bounded repair, lifecycle/state machine, evidence admission, merge gates), read agents (repository/file discovery, retrieval, provenance, read-only boundaries), and write agents (allowed-path enforcement, candidate-only writes, diff review, rollback/recovery, promotion boundaries).

For every discovered capability, record one disposition: adopt, adapt, retain, or defer. Each requires a rationale and evidence reference. Adopted/adapted capabilities also require verification evidence. Deferred items must explain why they are unsafe, redundant, incompatible, or not useful now. Reuse canonical implementations and preserve their tests and security boundaries instead of copying a second implementation.

### Consolidate, then migrate the base

Only after the protocol round is complete:
- Fold verified useful changes into the existing operator-owned task branch/PR wherever scopes and ownership permit; do not open a duplicate PR.
- Preserve useful Terminal Agent and read/write-agent functionality, tests, provenance, and history. Resolve conflicts deliberately; never overwrite a capability merely because another branch is newer.
- Re-fetch live main, relevant PR bases/heads, dependencies, changed paths, and exact-head checks.
- Migrate an existing PR to main only when ownership is verified, dependencies are merged and verified, the candidate is conflict-free, drift is within policy, and owner-authorized migration is present. If the stack is too large, rebuild a clean candidate from current main and preserve the original branch until the replacement is verified.
- Re-run required checks after any head/base change. Skipped, cancelled, pending, stale, or missing checks are not passes.
- Moving a PR base is not permission to merge. Existing Merge Guard, branch protection, exact-head checks, and merge-method policy remain authoritative.

The deterministic guard in tools/operator-decision-engine.js blocks a protocol-change task until all seven phases and the core Terminal Agent/read-agent/write-agent inventory are complete. It remains advisory and side-effect-free; it does not perform GitHub mutations or create a background worker.


### Verified capability source map (2026-12-23)

The existing implementations were inspected before adding parallel code. Their useful contracts are to be preserved and reused:
- Terminal Agent workspace: tools/terminal-agent-workspace.sh creates candidate worktrees from an exact origin/main SHA without resetting the owner workspace; its candidate check runs the trusted base-commit Script Water Treatment against candidate data and does not execute candidate scripts.
- Terminal Agent lifecycle: tools/terminal-agent-loop-policy.js defines bounded repair, candidate admission, exact-SHA checks, required gates, promotion evidence, and scoped owner authorization. It is a pure state machine, not a worker.
- Read-only intake: tools/task-envelope.js validates repository task envelopes and explicitly rejects write_paths; v1 only permits repository.read and checks.read. This is not a general-purpose read-agent runtime.
- Agent coordination: house/mini-agent-protocol.js validates bounded participant roles, turns, context allowlists, and session states; it does not call providers or grant tools.
- Resource accounting: house/agent-resource-model.js provides advisory resource validation/allocation; it does not create leases or dispatch sessions.
- Council checkpoints: house/repo-work-council.js validates the five ordered Council perspectives and evidence-linked synthesis; it has no provider or execution authority.

The current repository therefore has candidate-workspace/write-governance primitives and read-only intake, but this inspection does not prove a separately deployed generic read-agent or write-agent runtime. Keep those statuses distinct. Reuse the source contracts above; do not copy them into a second agent framework. The protocol-round inventory now requires each capability record to cite safe repository source paths, rationale, evidence, and (for adopted/adapted items) verification.


### Non-deferrable Terminal Agent requirement

Terminal Agent is a mandatory core capability for GitHub repository engineering. It is not an optional enhancement and must never receive the **defer** disposition in a Gideon protocol round. Every protocol-change round must preserve and integrate its useful existing workspace, lifecycle, candidate validation, bounded repair, exact-head evidence, and promotion-gate contracts. If a capability cannot safely be enabled in the current environment, retain its implementation and tests, record the concrete execution blocker, and provide a safe integration path; do not remove it from the plan or replace it with a placeholder. Read/write-agent capabilities must be inventoried and integrated where their verified implementations and permissions permit, while maintaining read-only and candidate-write boundaries. The operator decision engine rejects a protocol inventory that defers Terminal Agent.
