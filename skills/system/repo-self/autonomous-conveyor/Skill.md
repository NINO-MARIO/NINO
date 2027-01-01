# autonomous-conveyor
When continuing repository work through PR checks, dependency resolution, merge, and post-merge verification, activate this skill.

**Purpose:** Drive authorized NINO repository work through implementation, verification, PR integration, merge, post-merge verification, and the next independent task. Do
not stop at “PR created” when all merge conditions are already satisfied.

## Activation
Use this skill when the owner asks to continue development autonomously, process a PR queue, integrate completed work, or keep the repository engineering pipeline moving.
Compose with:
- `session-continuity` for resumed work and durable handoffs;
- `github-commander` for multiple PRs, dependency order, and shared-path coordination;
- `github-ops` for individual GitHub operations;
- `verify-loop`, `security-review`, and structural skills as the changed scope requires.

## Owner authority and skill conflict rule

The shared authority hierarchy is defined by `docs/HUMAN_FOUNDATION_AND_EMPLOYEE_ID_POLICY.md`. This skill is subordinate to verified direct owner instructions and owner-approved NINO policies. It must not create a broader prohibition or an extra approval gate that those higher-level sources do not require.

A direct owner instruction can set or narrow the current task scope and can authorize a policy change through the protected repository path. It cannot bypass platform safety, law, active GitHub permissions/rulesets, required checks, or other real action-specific gates. If a requested operation is outside this skill's intended workflow, select the appropriate workflow rather than treating this skill's scope as a global denial.

When a conflict appears, cite the exact clauses, classify the conflict, follow the higher-authority rule, preserve unaffected work, and report only a genuine technical/safety/evidence blocker. Do not ask for repeated approval where the verified owner instruction already supplies it.

## Standing operating delegation
The repository owner has explicitly delegated routine engineering decisions and merging of eligible, low-risk repository PRs within the current task scope. Treat this as
permission to complete the normal PR conveyor, not as permission to:
- bypass required checks, reviews, Merge Guard, branch rules, or GitHub permissions;
- merge Draft PRs, untrusted external contributions, unresolved material review threads, or PRs with requested changes;
- modify protected paths, security/authorization/CI permissions, secrets, signing, release/deployment settings, production data, or destructive operations without the
  separate required authorization;
- merge a dependent PR before its prerequisite;
- rewrite main history, force-push, or overwrite another contributor's branch.

The owner delegation does not turn a failed, skipped, stale, or missing gate into a pass. If repository rules require a human review or another approval that is not
present, leave that PR queued and continue with independent eligible work.

## Conveyor lifecycle
```text
RECONCILE
  -> classify tasks / PRs and risk
  -> inspect scope, ownership, dependencies and collisions
  -> implement smallest bounded change
  -> run focused tests and trusted admission
  -> open/update non-draft PR when ready
  -> inspect exact-head CI, reviews, Merge Guard and branch rules
  -> merge eligible PR with expected_head_sha
  -> verify merged state, merge SHA and new main
  -> re-evaluate dependent PRs and rerun stale checks
  -> update durable state / handoff
  -> select next independent eligible task
```

## Confidence and dependency engine — mandatory pre-merge decision
Use the existing pure policy module `tools/terminal-agent-loop-policy.js` via `resolveDependencyGraph(nodes, targetId)` and `evaluateConveyorConfidence(evidence,
dependencyResolution)`. Do not create a parallel confidence engine.

- Build the dependency DAG from live PR base/head refs, explicit PR dependencies, shared-path ownership and merge history. Include every referenced parent; a missing node
  is UNKNOWN, a cycle is BLOCKED.
- A child is WAITING until each prerequisite is `merged_and_verified` with a real merge SHA, current-main SHA and live evidence reference. A parent merely being open,
  green, mergeable or merged-but-unverified is not enough.
- Evaluate these ten dimensions: identity, freshness, checks, trustedAdmission, mergeGuard, reviews, dependencies, branchPolicy, diffReview and pathScope. Every `pass`
  requires a non-empty evidence reference fetched from the live source.
- The 0–100 score is weighted evidence completeness, **not a probability** and not authority. A high partial score never overrides a missing, pending, stale or failed
  hard gate. Only `decision=ready`, `score=100` and `mergeEligible=true` permit the confidence layer to say READY; the ordinary repository gates still apply.
- SHA/base changes invalidate affected evidence and require recomputation. Unknown evidence remains UNKNOWN; never convert absence into a pass.
- A blocked dependency lane must not freeze independent lanes. Rebuild the DAG and recompute after every prerequisite merge.

This algorithm validates supplied evidence labels and references; it does not authenticate the referenced GitHub facts by itself. The operator must fetch and verify each
reference against GitHub and the exact current SHA.

## Merge eligibility — all conditions required
Before merging, fetch live state again and prove every item:
1. PR is open, non-draft, has a non-empty diff, targets the intended base (normally `main`), and GitHub reports `mergeable=true`.
2. Head SHA has not changed since the evidence was collected; base/head refs and changed files are current.
3. The PR is not behind its base where the repository's merge policy requires an up-to-date branch. For NINO's trusted candidate admission and Merge Guard, require exact
   current-main ancestry / `behind_by=0`.
4. Every required check is completed with conclusion `success` on the exact current head. Check required names against the current trusted workflow and
   `tools/merge-guard.js`; do not hardcode a partial list. Optional APK/OTA checks may be skipped only when the trusted planner marks them optional for that PR. Unknown
   checks must not be silently ignored.
5. The trusted-base PR script admission / candidate admission gate passes where applicable. Never execute untrusted PR code in a privileged writer context.
6. Required reviews and CODEOWNERS approvals (if configured) are satisfied. No unresolved review conversations, active `CHANGES_REQUESTED` review, or material
   security/semantic blocker remains.
7. Shared-path reservations and dependency graph are clear. Merge prerequisites first; rebase/retarget or recreate stacked PRs only through an explicit, reviewed
   integration plan, then rerun checks.
8. Diff review confirms scope, no secrets/private MiM data, no unrelated changes, no generated-file hand edits, no capability regressions, and no policy/permission weakening.
9. The repository's active rulesets/branch protection and allowed merge methods permit the action. If inaccessible or ambiguous, record UNKNOWN and do not bypass.

A PR being mergeable, a green summary badge, or owner enthusiasm alone is not enough. Conversely, do not invent an extra human approval requirement when the owner has
delegated routine merges and repository policy does not require one.

## Merge execution
- Re-fetch PR metadata, base/head SHAs, changed files, reviews, review threads, required check runs/jobs and repository rules immediately before the merge.
- Run the trusted Merge Guard using its current interface and exact-head check evidence when available; inspect its source/tests before interpreting the result.
- Execute `bash tools/merge-guard.sh <PR>` from a trusted checkout immediately before merge. Running its unit tests or reading a green badge is not the same as executing the CLI. If shell/GitHub CLI access is unavailable, record `mergeGuard=UNKNOWN` and do not claim the CLI passed.
- The trusted ancestor shell wrapper is intentionally kept stable until its source-path capability receives a trusted-main capability-map entry. NDS check completeness is inferred by the shared judge when any check from the existing path-filtered NDS workflow is observed; Chromium, Firefox, WebKit, real-Rust integration, Java/Kotlin CodeQL and Trivy must then pass. Docker service connectivity remains an independent CI diagnostic, not a gameplay/merge prerequisite.
- The CLI is an operator-side preflight, not a GitHub server-side rule. Server enforcement exists only when matching status contexts are configured in an active ruleset/branch protection; report those controls separately and never assume the CLI is automatically invoked.
- The existing shell wrapper does not fetch GitHub's `mergeable` field. Fetch the live PR resource separately immediately before merge and require `mergeable === true`; never infer that missing mergeability evidence means true.
- Derive review requirements from the active target-branch ruleset and live review threads. Do not invent a reviewer approval gate when the configured approving-review count is zero; do not skip approvals when the actual rule requires them.
- In the autonomous PR merge executor, do not require a caller-provided `reviewApproved` flag independently of repository policy. Keep owner-scoped delegation, exact-head CI, dependency evidence, mergeability, idempotency and post-merge verification; let GitHub's merge endpoint enforce the actual active review rule. A rejected/unconfirmed server merge is never a success and must not complete the durable ledger.
- Prefer squash for one coherent deliverable when allowed; otherwise use the repository's configured method that preserves intended history.
- Call the GitHub merge operation with `expected_head_sha` equal to the just-verified head. A head race must reject the merge; reconcile and restart the gate.
- Never call a merge tool before eligibility is proven. Never use merge API to bypass the repository's trusted admission or branch rules.
- Confirm GitHub returns `merged=true` and a merge SHA. Then fetch the PR and `main`; verify the merge commit is reachable from the new main SHA. A successful request
  alone is not proof.

## Queue scheduling and non-blocking behavior
- Build a dependency DAG from PR bases, task dependencies, changed paths and shared ownership.
- Process independent read-only inspections in parallel. Serialize writes to shared paths and branch refs.
- If one PR is pending CI, blocked by a review, or requires owner action, mark only that lane BLOCKED/WAITING and move to another independent task within scope.
- Do not repeatedly poll without value. After one exact poll, continue other work; return to the pending PR when a new event or useful interval justifies it.
- After a prerequisite merges, re-fetch dependent PRs, reconcile their base, recompute diff against current main, and rerun exact-head checks. Never assume stacked PRs
  are ready because their parent merged.
- Stop only the affected lane when a real gate is unmet; do not stop the entire conveyor if safe independent work remains.

## Post-merge closeout
For every merge, record:
- PR URL/number/title, branch, base SHA, exact head SHA, changed paths;
- required check names, run IDs, job conclusions and source SHA;
- review/approval state and Merge Guard result;
- merge method, merge commit SHA, timestamp and new main SHA;
- post-merge workflow runs, artifacts/releases if any, skipped jobs and unverified runtime/device paths;
- dependent PRs re-evaluated and next safe task.

Update existing task/build state and the continuity ledger through normal repository workflow; do not create a duplicate queue, shadow ledger, or generated-file edits.
Reconcile live state before every subsequent mutation.

## Council checkpoint
Use Raven → Lumen → Vesper → Kiro → NINO at meaningful transitions: before material changes, after implementation, when a merge decision changes, after dependency
integration, and at handoff. Later perspectives respond to earlier ones. Record concise conclusions, evidence and dissent, not hidden chain-of-thought or fictitious
independent agents. The Council assesses the decision; it does not grant permissions or override repository gates.

## Terminal outcomes
- `MERGED_AND_VERIFIED`: GitHub merged=true, merge SHA verified on main, post-merge state checked.
- `READY_NOT_MERGED`: eligible but an actual repository approval/permission gate prevents merge.
- `WAITING`: checks/review/dependency are pending; continue other independent work.
- `BLOCKED`: technical, policy, security, or evidence gate failed.
- `NEEDS_OWNER`: only when a new scoped authorization is genuinely required.
- `UNKNOWN`: tool/API evidence unavailable or contradictory.

Never label a PR complete when only its branch or PR was created. Never claim release/deployment from merge evidence alone.

## Topology, consolidation and base migration — mandatory before branch placement
Compose with \`tools/repo-conveyor-topology.js\` before creating or retargeting a branch. Do not use confidence scoring as a substitute for topology reasoning.

- Decompose work into stable task IDs with explicit concern keys, changed-path sets and dependency edges.
- **Identity rule:** use stable workId/task IDs for planner nodes and dependency edges; never use PR numbers, URLs, titles, or branch names as work identity. PR number/URL is optional GitHub lookup/display metadata only. Bind delivery to full base/head/merge SHAs and evidence. Replacing a PR preserves the work ID and dependency edges.
- Run \`planRepositoryTopology(items)\` to identify parent-first order, cycles, missing dependencies, shared-path collisions, fold candidates, stacks, parallel lanes and
  serialized lanes.
- **Fold** only when tasks share an explicit concern, both are marked foldable, and no shared-path collision exists; review the combined diff as one coherent unit.
- **Dependency staging is temporary, not a permanent PR base.** Record prerequisite edges in the DAG; the authoritative PR base remains live `main`. If a short-lived integration workspace must consume an unmerged prerequisite, do not leave a long-lived child PR pinned to that branch. Once the prerequisite lands, reconcile the child against the new live `main`, rebuild/rebase without force-push, and rerun all evidence. If safe migration cannot be proven, keep that lane waiting rather than preserving a retired ancestor.
- **Integration branch** when multiple prerequisites exist; identify and verify a real common base before creating it. Never guess.
- **Parallel** independent work when paths do not overlap. **Serialize** writes when paths are identical or one path is a directory ancestor of another.
- Run \`evaluateBaseMigration(input)\` before proposing a base move. Require full source/current/target base SHAs and both ancestry proofs: GitHub compare merge-base(current base, target base) must equal current base, and compare merge-base(target base, source head) must equal target base. Also require verified
  dependencies and an explicit empty path-conflict list. The result is advisory only; it does not move a ref.
- Any retarget/rebase invalidates prior checks and review assumptions. Re-fetch the PR, recompute its diff, rerun all required checks and Merge Guard on the new exact
  base/head, and inspect reviews again.
- Missing dependency or cycle blocks only the affected lane. Continue independent work, but never bypass a shared-path reservation.
- No automatic force-push, branch deletion, history rewrite, or merge is part of this topology planner.

The topology planner, dependency resolver, confidence evaluator, path reservation, migration gate and post-move revalidation are separate cooperating controls. A single
algorithm or score never authorizes integration.


## Execution fencing, leases and idempotent recovery
Before any authorized write or branch operation, compose with \`tools/repo-conveyor-execution-guard.js\`:
- Use \`evaluateExecutionFence(input)\` with exact observed/expected base and head SHAs, matching evidence SHAs, plan fingerprints, verified dependencies, path claims and
  hard gates. Any drift means stop and re-plan; the helper never authorizes a mutation by itself.
- Use \`acquirePathLeases(claims, existingLeases, now)\` to detect active path ownership and overlapping directory/file claims. Only the durable coordinator may persist
  leases. Expired leases may be reclaimed; do not assume a returned in-memory grant is a distributed lock.
- Use \`evaluateIdempotency(input)\` before retrying a remote operation. Reuse a recorded success only for the same operation key and request fingerprint; wait on running
  operations; reject key reuse with a different fingerprint.
- Record lifecycle checkpoints with \`appendCheckpointEvent\` and validate with \`validateCheckpointChain\`. Sequence, run identity, predecessor links and monotonic
  timestamps must remain intact.
- If the durable ledger, lock store, or live GitHub observation is unavailable, fail closed for writes and continue only safe read-only work.

These helpers are pure policy primitives. They do not provide persistence, distributed consensus, cryptographic tamper evidence, lease renewal service, or GitHub
mutation. A production adapter must supply durable atomic storage, authorization, compare-and-swap semantics, and audit retention before claiming those guarantees.

## Moving Ancestral Base — owner policy effective immediately

The live `main` ref is the only moving ancestral base for ordinary PR integration. A historical PR number, old parent branch, or remembered merge SHA is never a permanent base selector or a policy exception.

- **Exact HEAD, not merely an ancestor:** create every new work branch from the full SHA of the freshly fetched live `main` HEAD. Before a PR can be considered current, require its base ref to be `main`, its live base SHA to equal that same freshly fetched HEAD, and `merge-base(main, PR head)` to equal the current main SHA. An older main commit remaining in the ancestry does not satisfy this rule.
- If `main` moves, mark affected branches and all prior checks/reviews/admission/Merge Guard evidence stale. Reconcile the branch onto the new main without rewriting shared history, then repeat diff review and exact-head gates. Never integrate from the former SHA.
- Temporary prerequisite staging is not a permanent PR base. After a prerequisite is merged and verified, return the child work to the newest live main HEAD and prove ancestry again.

- Do not pin a base to a historical PR identity. Resolve the current `main` ref and full SHA from GitHub at session start and immediately before every integration decision.
- Every active PR must be reconciled against that live base after `main` moves. Use the pure `reconcileMovingAncestralBase({ previousMainSha, currentMainSha, pullRequests })` function in `tools/repo-conveyor-topology.js`; do not create a parallel classifier.
- The input inventory must cover all open delivery records and bind each to a stable workId, base ref/SHA, head SHA, GitHub compare merge-base SHA, and behind count. PR number/URL is lookup/display metadata only and never an identity or dependency key. Missing, truncated, or contradictory inventory is UNKNOWN and blocks only the affected integration lane.
- A PR targeting a historical feature base is `base_mismatch`; plan a verified move to live `main`. A PR whose base snapshot is stale is `stale_base_snapshot`. A PR whose head does not descend from the exact live main SHA is `ancestry_stale`. None is merge-ready.
- When `main` SHA changes, invalidate all prior PR check, review, diff, admission, and Merge Guard evidence for every active PR, even if a PR's ancestry still matches. Re-fetch and revalidate on the new exact base/head.
- Preserve useful work and source history. Never force-push, rewrite main, discard a branch, or silently leave a child attached to a retired parent. Recompute dependencies and shared-path collisions; if the GitHub base-update API lacks atomic expected-head protection, report the capability gap and do not pretend a read-then-write retarget is safe.
- After any approved integration/base transition, verify every remaining open PR's base ref/SHA, merge-base, behind count, dependency edges, and exact-head checks. No downstream lane may retain a dependency on a retired base.
- The classifier is read-only and never authorizes a merge or mutation. Normal branch rules, exact-head gates, review policy, topology, authority, and post-action verification remain mandatory.

## Native versus manual stacked PR evidence
Before describing or scheduling a PR as a GitHub-native stack, inspect its live pull-request REST resource with `tools/github-stack-evidence.js`:
- `native_stack` requires an object-valued GitHub `stack` field in the fetched PR resource.
- `manual_base_chain` requires a separately fetched parent PR whose head repository, ref and full SHA exactly match the child PR base repository, ref and SHA.
- `not_stacked` applies only when native metadata is absent and the PR targets the verified default branch.
- All incomplete, malformed or contradictory cases remain `unknown`; do not infer native stack membership from a non-default base branch or branch naming.
- The classifier is read-only and does not register or modify native stacks. Do not claim native stack creation until a supported, authorized GitHub stack API adapter has
  performed and verified it.



## Five-part autonomous command authority
Compose with `tools/autonomous-command-authority.js` and `docs/AUTONOMOUS_COMMAND_AUTHORITY.md`:
- Resolve the standing owner delegation into a scoped capability with provenance, version, expiry/revocation, repo/action/branch scope, tier, ownership and fresh
  evidence. The Council cannot grant authority.
- Route base migration through the executor only when durable idempotency storage and an adapter enforcing expected-head/base atomically are available. The currently
  exposed GitHub base-update connector does not provide that atomic contract; report capability gap rather than claiming a guarded live retarget.
- Use conflict recovery to choose bounded repair, same-owner integration candidate, verified replacement candidate, evidence refresh, or protected review. Preserve source
  branches and parallel lanes.
- Use a durable ledger with atomic claim/complete/fail/get, request fingerprints, revision CAS and crash reconciliation. In-memory records are not durable.
- After every mutation, fetch actual GitHub state, compare expected refs/SHA/merge identity and checks, then enqueue reconciliation when pending, failed, mismatched or unknown.
- Do not mark an operation succeeded until post-action verification and durable completion both succeed.


## Durable ledger adapter
Use `tools/autonomous-operation-ledger-postgres.js` with `tools/sql/autonomous-operation-ledger.sql` when a trusted runtime supplies a real PostgreSQL pool. Its
transactional claims, operation-key uniqueness, fingerprint checks, row locks, revision-CAS transitions and deduplicated recheck queue support crash reconciliation. The
adapter is not operationally durable until provisioned and connected; never claim persistence from pure policy helpers alone.
