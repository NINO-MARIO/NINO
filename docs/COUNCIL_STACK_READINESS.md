# Council PR Stack Readiness

## Purpose

The five-character repository Council must distinguish a green CI run or GitHub's mergeability hint from proof that a pull request can safely change its base. This subsystem adds a read-only, evidence-backed stack review. It does not change PR bases, move refs, rebase, merge, or force-push.

## Five-role report

house/repo-work-council-stack.js produces five deterministic evidence projections:

1. Raven maps the actual PR base/head parent chain.
2. Lumen reports exact current-base, target-base, source-head, and merged-parent commit comparisons.
3. Vesper gives the smallest parent-first next action.
4. Kiro challenges stale parent heads, ambiguous branch-to-PR matches, open ancestors, missing merge inclusion, incomplete pagination, and shared-path review.
5. NINO synthesizes a fail-closed readiness decision and post-retarget requirements.

These are five role projections in one deterministic report, not five independent model sessions. The report never fabricates persona execution.

## Hard readiness gates

The GitHub adapter (house/repo-work-council-stack-github.js) reads the requested PR, bounded all-state PR listings, target branch, PR changed-file pages, and exact-SHA compare endpoints. It re-reads the complete PR listing as well as every selected ancestor and target ref before accepting the snapshot, so a new or changed branch-to-parent candidate during collection blocks the report. It verifies:

- the PR parent chain is complete and acyclic, terminating explicitly at the requested target-base ref;
- a non-target terminal branch without a unique, exact parent-PR match is marked unresolved and blocks readiness rather than being mistaken for the stack root;
- a child PR's base SHA equals the matched parent PR's exact head SHA;
- every ancestor PR is closed and merged;
- the target base contains each ancestor's recorded merge commit, including squash/rebase merge commits where GitHub reports the resulting commit;
- current base is an ancestor of the target base;
- target base is an ancestor of the source head;
- every compare response's exact base/head SHA, merge-base SHA, status, ahead count, and behind count agree; contradictory status/count metadata blocks even when one SHA field appears favorable;
- each merged-ancestor inclusion comparison independently confirms the merge commit is an ancestor of the target, with consistent status/count metadata;
- changed-path evidence and compare-file evidence are complete within documented API bounds.

A stale parent SHA, ambiguous parent branch, open ancestor, missing merge-commit inclusion, backwards move, non-ancestor target, or incomplete evidence blocks readiness.

Shared paths are reported as review flags, not mislabeled as merge conflicts. GitHub REST compare metadata is not a merge simulation; a candidate still requires full diff inspection and GitHub's own post-retarget mergeability/check evaluation.

## Decision meanings

- keep_base: current base already equals requested target.
- blocked: at least one hard ancestry, dependency, or evidence gate is missing.
- ready_for_retarget_review: graph evidence passes and a human may inspect the prospective diff. This is not permission to mutate the PR base.

Even after ready_for_retarget_review, all previous checks/reviews must be treated as stale after retargeting. Re-fetch exact base/head SHAs, inspect the full three-dot diff, re-run required CI, trusted admission, review inspection, and Merge Guard. Only a later exact-head gate can authorize merge under existing repository policy.

The API's mergeable field is recorded only as contextual metadata. It is never used as ancestry proof or as a substitute for the hard gates. CI on the old base is not carried forward as evidence for a new base.

## CLI

Input JSON: { "repository": "NINO-MARIO/NINO", "pull_request_number": 399, "target_base_ref": "main" }

Run: node house/repo-work-council-stack-cli.js < stack-request.json

Set GITHUB_TOKEN only when private repository read access is needed. Use least-privilege read-only repository/PR/commit access. The CLI emits a five-role report and exact evidence snapshot. Exit codes: 0 review candidate, 2 invalid request, 3 collection/evidence failure, 4 blocked. No token is printed.

## Integrated checkpoint CLI

The existing Council checkpoint CLI also accepts a two-part envelope, preserving its legacy raw-checkpoint input:

```json
{
  "checkpoint": { "...": "existing schema-v1 or schema-v2 checkpoint" },
  "stack_review": {
    "repository": "NINO-MARIO/NINO",
    "pull_request_number": 399,
    "target_base_ref": "main"
  }
}
```

Run the envelope through the existing entry point:

```sh
node house/repo-work-council-cli.js < council-checkpoint-with-stack.json
```

The combined output preserves the original checkpoint report and adds the five-role stack report plus the exact PR/ancestry snapshot. If the checkpoint itself is ready but the requested base move is blocked, the combined CLI exits with code 4. Collection failure exits with code 3. The separate stack-only CLI remains available for topology-only reviews.
## Boundaries and limitations

- This is a read-only advisory. It never calls a GitHub mutation endpoint.
- Branch names are used only to locate candidate parent PRs; the exact base/head SHA comparison must also match.
- The REST list and file endpoints are bounded; pagination exhaustion or the API file cap fails closed.
- Merge-base equality is a direct ancestry test only when exact commits are pinned. Criss-cross histories can have multiple best merge bases; the evaluator avoids guessing and requires exact comparisons and parent-merge inclusion.
- A passing stack review is not a merge approval, security attestation, conflict-free guarantee, or semantic review of source code.