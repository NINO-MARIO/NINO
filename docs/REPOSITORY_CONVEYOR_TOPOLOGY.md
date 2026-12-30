# Repository Conveyor Topology and Base Migration

**Status:** Normative design for dependency-aware branch placement and integration planning.
**Implementation:** \`tools/repo-conveyor-topology.js\`.
**Regression tests:** \`tools/test/repo-conveyor-topology.test.js\`.
**Composes with:** \`tools/terminal-agent-loop-policy.js\`, \`docs/AUTONOMOUS_ENGINEERING_CONVEYOR.md\`, and the autonomous-conveyor skill.

## 1. Purpose

The conveyor must understand repository topology, not merely score evidence. It must decide whether work belongs in one focused change, a dependent stack, an independent parallel lane, a serialized shared-path lane, or a candidate base migration.

The planner is deterministic and advisory. It does not create branches, move refs, rebase, merge, or rewrite history. GitHub remains the source of truth for branch ancestry, PR state, review state, and checks.

### Stable work identity — PR numbers are locators only

- Every planner node's `id` field carries its stable workId; `dependsOn` contains only other workId values. Numeric PR-number IDs and URL IDs are rejected. Never use a PR number as a node ID or dependency key.
- A PR number/URL is optional delivery metadata used only to retrieve the current GitHub object. It is not a work identity, dependency edge, ancestry proof, or permanent reference.
- Bind delivery objects to exact baseSha, headSha, mergeSha (when merged), and evidence. Replacing a PR preserves the same workId and dependency edges.
- Human reports may show PR numbers as convenient links, but algorithms must make the same decision from stable work IDs and SHA/evidence inputs if PR numbers change.

## 2. Separate cooperating mechanisms

1. **Task decomposition and concern grouping** — assign stable work IDs (never PR numbers), concern keys, expected paths, and explicit dependencies.
2. **Topology planner** — compute parent-first order, missing edges, cycles, shared-path collisions, and branch placement.
3. **Path reservation** — serialize writes to identical or ancestor/descendant paths; do not serialize unrelated paths.
4. **Dependency resolver** — use live PR base/head relationships and verified merge ancestry; missing or cyclic prerequisites stay unknown/blocked.
5. **Base migration gate** — propose retargeting only when both ancestry edges are proven: the current base is an ancestor of the target base, and the target base is an ancestor of the source head. Prerequisites must be verified and path conflicts absent.
6. **Confidence evaluator** — assess exact-SHA evidence after topology is known. It is not a substitute for ancestry, tests, review, or Merge Guard.
7. **Revalidation and recovery** — any base/head change invalidates affected evidence. Recompute the diff, checks, review state, and Merge Guard before integration.

No single score can override a failed hard gate. The layers are intentionally independent so a failure in one lane does not freeze unrelated work.

## 3. Placement semantics

| Strategy | Meaning |
|---|---|
| \`fold_candidate\` | Same declared concern, both tasks explicitly marked foldable, and no shared-path collision. Review the combined diff before consolidating. |
| \`stack\` | One explicit prerequisite; the child branch is based on the prerequisite branch. |
| \`integration_branch_candidate\` | Multiple prerequisites; first identify a real common base rather than guessing. |
| \`parallel\` | Independent concerns and no path collision; separate branches may progress concurrently. |
| \`serialize\` | Shared file or directory ownership; reserve paths and order writes. |
| \`blocked\` | Missing dependency, cycle, unsafe path, or unproven ancestry. |

A fold recommendation is not permission to squash unrelated history. A stack recommendation is not proof that GitHub's stack metadata exists. The operator must inspect the live PR graph.

## 4. Base migration rules

### Exact live-main ancestry is mandatory

For every ordinary NINO branch and PR, the full SHA at the freshly fetched `refs/heads/main` HEAD is the required ancestral base.

- Create new work branches from that exact live `main` HEAD SHA; an older commit that is merely an ancestor of `main` is historical provenance, not a valid current starting base.
- Keep ordinary PRs targeted at `main`. Before integration, require the PR's live base SHA to equal the freshly fetched `main` HEAD SHA and prove `merge-base(main, PR head) == main HEAD`. The head must therefore descend from the exact current main commit.
- If main advances, the previous base/head evidence is stale even when the old main commit remains an ancestor. Reconcile the branch against the new main without rewriting shared history, then recompute the diff and rerun all affected checks and gates on the new exact SHA pair.
- A prerequisite branch may be used only in a short-lived staging workspace. It must not become a long-lived PR base; after the prerequisite is merged and verified, move the work onto the newest main HEAD.
- Missing or stale main SHA, an ancestor-only match, a mismatched PR base, or an unproven merge-base is blocked/unknown—not parallel, ready, or mergeable. Re-fetch main immediately before every base migration and merge decision.

A base migration is a structural operation, not a cosmetic PR edit. Before proposing it:
- fetch source head, current base, target base, and compare merge-base from GitHub;
- prove the current base is an ancestor of the requested target base by comparing the current-base/target-base merge base and requiring it to equal the current base;
- prove the requested target base is an ancestor of the source head by comparing the target-base/source-head merge base and requiring it to equal the target base;
- prove every dependency on the target base is merged and verified;
- inspect changed paths and path reservations;
- preserve the source branch and never force-push or rewrite another contributor's history.

After an approved retarget/rebase, invalidate previous check evidence and repeat exact-head checks, review inspection, changed-path review, and Merge Guard. A stale green run on the old base is not valid evidence for the new topology.

The current implementation returns a proposal only. It intentionally does not call GitHub mutation APIs. Missing either ancestry proof returns `blocked`; it never assumes that a target is forward merely because it is an ancestor of the source head.

## 5. Non-blocking scheduling

Read-only inspections can run in parallel. Writes to the same path or branch ref are serialized. A waiting parent blocks only its descendants; unrelated lanes remain eligible for work. A child lane is runnable only when each prerequisite is explicitly `merged_and_verified`, includes a merge SHA and evidence reference, and records the exact current `main` SHA. A generic `merged` or `completed` label is insufficient. If a topology graph is incomplete or cyclic, mark the affected placements as blocked and block only that dependency closure.

## 6. Safety invariants

- Never infer dependency edges from branch names alone.
- Never fold changes without an explicit shared concern and a combined-diff review.
- Never retarget a branch based on a guessed merge base.
- Never use force push, destructive ref updates, or implicit rebases as recovery.
- Never preserve old CI/review evidence across a base/head change without revalidation.
- Never let a high confidence score bypass a missing dependency, path conflict, failed check, or repository rule.
- Never claim a proposed topology change has happened until GitHub confirms the new base/head state.

## 7. Verification

Run \`node tools/test/repo-conveyor-topology.test.js\` and the trusted House suite. Tests cover deterministic ordering, cycles, missing dependencies, fold candidates, stacks, shared-path serialization, independent lanes, and base migration preconditions.
