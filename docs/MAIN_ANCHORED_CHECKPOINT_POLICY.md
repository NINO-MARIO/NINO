# Main-Anchored Checkpoint Synchronization Policy

**Status:** Normative repository-wide operating policy for every AI/agent and engineering lane.
**Authority:** Live GitHub `main` and exact-revision provider evidence. This document defines how snapshots are captured; it is not itself a live status feed.

## 1. Authority and non-self-referential SHA semantics

- Live `main` is the only canonical integration base. At session start, fetch `refs/heads/main` from GitHub and record the full 40-character commit SHA and observation time.
- Never select a base from a stale checkpoint, chat summary, remembered PR, release tag, branch name, or prior workflow run.
- A checkpoint's `snapshot_main_sha` means the exact `main` commit whose repository state was inspected when the snapshot was assembled. It is not required to equal the commit that later contains the checkpoint file. This avoids an impossible self-referential SHA requirement.
- Record any checkpoint-only PR/commit as a separate documentation delta. Do not claim that the snapshot describes commits that landed after `snapshot_main_sha`.
- After merge, re-fetch live `main`, verify that it contains the checkpoint PR's merge commit, and record the merge result in the delivery report. The next session always re-reads live `main`; it does not infer the new SHA from the checkpoint.
- If `main` moves while the checkpoint is being prepared, discard the stale capture and rebuild it against the new SHA, or label it superseded/partial. Never silently combine evidence from different base revisions.

## 1.1 Branch ancestry and exact-main-base invariant

For ordinary NINO engineering work, the full SHA observed at the live `refs/heads/main` HEAD is the only valid ancestral starting point and PR integration base.

- Before creating a work branch, fetch live `refs/heads/main` and create the branch from that exact 40-character HEAD SHA. A commit that is merely an ancestor of current `main`, a historical merge commit, an old checkpoint SHA, or a remembered branch tip is not an acceptable substitute.
- Every ordinary PR must target `main`. At the time of validation, its live base SHA must equal the freshly fetched `main` HEAD SHA, and Git ancestry must prove that the PR head descends from that exact SHA (the merge-base of current `main` and PR head must equal current `main`). A matching branch name or a green check is not ancestry proof.
- If `main` advances after branch creation or during review, the branch/PR is stale for integration. Reconcile it onto the new live `main` without rewriting shared history, then recompute the diff and rerun every affected exact-head check, admission gate, review inspection, and Merge Guard. Do not merge using the former SHA.
- Temporary dependency/integration workspaces may consume an unmerged prerequisite only as a short-lived staging mechanism. They are not a lasting PR base. Once prerequisites merge, rebuild/reconcile the work against the newest live `main` and verify ancestry again.
- Before every base migration and merge decision, re-fetch live `main`; require exact SHA equality and both ancestry proofs. If the evidence is missing, stale, contradictory, or cannot prove the current HEAD as the base, mark the lane `UNKNOWN`/blocked and continue only unrelated safe work.
- A historical ancestor may remain in Git history and may be cited for provenance, but it must never be described or used as the current `main` HEAD.

## 1.2 Work identity is SHA/task-based, never PR-number-based

- A work item is identified by its stable repository task/work ID and immutable Git evidence (full commit SHAs). Dependency edges reference stable work IDs, never a PR number, URL, title, branch label, or mutable display field.
- A pull request is a delivery/transport record, not the work item's identity or prerequisite identity. Its number and URL are optional GitHub lookup/display metadata only; replacing a PR must not change the work ID or dependency graph.
- Bind delivery records to exact base SHA, head SHA, merge SHA (when merged), and evidence. Never infer work identity from a PR number, branch name, or title.
- PR numbers may appear in human-readable reports as convenient links, but no scheduler, topology decision, base selector, checkpoint identity, or merge proof may depend on them.


## 2. Required checkpoint envelope

Every current operational checkpoint at the top of `TASK_STATE.md` must state:
- repository and branch;
- `snapshot_main_sha` (full SHA) and `observed_at` (UTC ISO-8601);
- open-PR inventory count and each open PR's number, base/head SHA, state, draft flag, ancestry/freshness result, and exact-head check state—or a clear statement that the inventory was unavailable;
- most recent relevant merged PRs and merge commit SHAs;
- active blockers and next action, ordered by impact;
- capabilities unavailable in this session, explicitly marked `NOT_AVAILABLE`;
- the checkpoint update PR/commit separately when this snapshot is delivered by a documentation-only change.

Every current build checkpoint at the top of `BUILD_STATE.md` must state:
- exact application/source SHA (not merely the current docs-only main SHA);
- workflow name, run ID, event, head SHA, and URL;
- per-deliverable outcome for static tests, native/WASM, browser/emulator, OTA, APK, signing, publication, and physical-device checks;
- artifact/release identifiers and cryptographic digests only when actually observed;
- skipped, queued, in-progress, failed, cancelled, and not-run states separately;
- explicit physical-device validation status.

## 3. Refresh triggers and ordering

Refresh the relevant checkpoint in the same authorized delivery loop after:
1. a PR merge or main-branch movement;
2. a build, OTA publication, APK build/signing, artifact upload, or release transition;
3. a PR opening, closing, retargeting, head update, or base drift that changes the active inventory;
4. a required check failure, recovery, rerun, cancellation, or skipped deliverable;
5. a material task handoff, blocker change, or user-requested status correction.

After each merge: verify PR merged state and merge SHA; verify live main contains that SHA; inspect merge-triggered workflows; refresh TASK_STATE and BUILD_STATE when their recorded facts changed. Keep both files in one focused checkpoint update rather than opening separate PRs for each file.

## 4. Freshness and consistency gate

Immediately before publishing a checkpoint:
- re-fetch live main and compare it with `snapshot_main_sha`;
- re-fetch the complete open-PR inventory (including pagination);
- verify each material PR's exact current head and base and compare ancestry;
- verify every claimed green check belongs to the exact current head;
- re-fetch volatile workflow/run state and artifact/release metadata;
- ensure TASK_STATE and BUILD_STATE do not contradict one another.

If any source changes during capture, retry the affected capture. If retry is unavailable, preserve the last verified value with its timestamp and mark it Stale or Partial; do not replace it with a guess. A missing or skipped check is not success. A warning is not a failure unless the policy says it is blocking; explain its actual effect.

## 5. Role separation and anti-bottleneck rules

- `TASK_STATE.md` is operational continuity and work state; `BUILD_STATE.md` is artifact/build evidence. Do not duplicate full logs between them.
- `NOW.md`, manifests, CODEMAPs, and other generated files must be refreshed only through their documented generators. Never hand-edit generated output to make a checkpoint look current.
- The status trigger is read-only. It may report stale checkpoints but must not mutate the inspected repository.
- Routine checkpoint refresh is part of the already authorized delivery loop; do not create extra Issues, task cards, approval queues, or independent-review gates.
- Independent Review remains retired as a routine merge gate. Preserve automated security, provenance, exact-head CI, ancestry/freshness, and Merge Guard checks.
- If a required source is unavailable, record `NOT_AVAILABLE`/Unknown and continue with unaffected evidence. Stop only a risky action whose required evidence is genuinely missing.

## 6. Status vocabulary

Use distinct values: `Verified`, `Stale`, `Partial`, `Unknown`, `In progress`, `Queued`, `Skipped`, `Failed`, `Cancelled`, and `Not run`. Never collapse these into a single green/red summary or completion percentage.
