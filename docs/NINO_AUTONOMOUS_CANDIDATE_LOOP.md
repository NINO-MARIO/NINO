# NINO Autonomous Candidate Loop

Status (2026-12-22): policy and deterministic state-machine primitive implemented in this PR; not yet wired to an always-on Terminal Agent runtime or a privileged GitHub workflow. The current ChatGPT session can operate on repository resources through its connected GitHub tools, but it is not a persistent process and does not continue executing between sessions.

## Goal

Turn the existing Terminal Agent candidate/admission pipeline into a bounded closed loop:

```text
task envelope
  → inspect current main + dependencies
  → create isolated candidate worktree
  → plan + implement
  → candidate commit + diff digest
  → local/focused checks
      ├─ failed → read fresh evidence → bounded repair → checks again
      └─ passed → trusted candidate admission
  → trusted evidence artifact
  → create/update ordinary PR (future trusted workflow stage)
  → PR checks + Merge Guard on exact head
  → promotion decision
  → merge through GitHub PR mechanism
  → verify merge commit is contained in main
```

The candidate loop is the worker; GitHub Actions is the reproducible conveyor; Merge Guard and main rulesets are the promotion authority. Do not collapse these into one privileged agent.

## Existing components reused

- `tools/terminal-agent-workspace.sh`: depth-100 workspace, exact-main candidate worktrees, PR #205 provenance check, and trusted Script Water Treatment invocation. A worktree is not an OS sandbox.
- `tools/script-filter.js`: trusted-base, read-only candidate script admission and PR #205 capability preservation.
- `tools/admission-policy.js`: risk classification and fail-closed evidence evaluation.
- `.github/workflows/terminal-agent-candidate-admission.yml`: candidate-side syntax, focused tests, strict static checks, core tests, and Android unit tests with read-only permissions.
- `.github/workflows/terminal-agent-generated-metadata.yml`: trusted `workflow_run` metadata writer, trusted static/regression admission, and exact-SHA evidence artifact.
- `tools/merge-guard.js` / `tools/merge-guard.sh`: exact-head required checks, latest reruns, base freshness, path-aware Flux-Sim, trusted PR admission, and TOCTOU revalidation.
- Existing NINO `ninoGH` registry and Terminal Agent adapters remain the GitHub/tool surface; do not create another GitHub engine, scheduler, memory store, or shell facade.

## Bounded repair policy

1. A task starts with a stable `task_id`, objective, acceptance criteria, exact base SHA, target branch, allowed paths, risk tier, required gates, and rollback plan. The trusted-base admission policy must derive the risk tier and gate set from the exact candidate diff; never accept them from candidate payload, issue text, or model output.
2. Each candidate commit gets a new full head SHA and diff digest. The rollback-plan and diff-review digests are also captured at candidate admission and must match at promotion. Tier 2/3 additionally bind test-matrix and audit-record digests. Evidence from another SHA or digest is stale.
3. On a failed gate, fetch the actual failing job/step evidence before proposing a repair. Do not retry the same unexamined operation.
4. Permit at most three repair attempts for one candidate task. The third failed attempt moves the task to `blocked`; preserve the evidence and stop rather than looping forever.
5. A repair changes the candidate head. All affected checks and trusted admission must run again. Never reuse a green result from the prior head.
6. A missing, skipped, cancelled, unknown, stale, or mismatched required gate is not success.
7. The loop cannot edit its own policy, required-check list, protected-file map, workflow permissions, secrets, or branch rules to make itself pass.

The new `tools/terminal-agent-loop-policy.js` is deliberately pure: it models lifecycle transitions and evaluates promotion evidence. It cannot run commands, access GitHub, write files, push, open PRs, or merge. The existing candidate-workspace test file now exercises its policy behavior in the trusted candidate-admission workflow; this proves the policy contract, not a connected runtime.

### Root-cause repair and continue policy

A failed check is a diagnostic signal, not a reason to stop at the symptom or to weaken the gate. The owner of the candidate loop must continue the bounded delivery cycle until the candidate is verified, explicitly blocked with evidence, or handed off with a concrete next action.

For every failure:

1. **Pin the failure:** record the exact candidate head SHA, base SHA, workflow/run, job, step, toolchain/runtime context, and the failing log excerpt. Re-fetch live evidence; stale summaries and old run attempts are not diagnostic proof.
2. **Classify before acting:** distinguish a deterministic implementation/configuration/test defect, a transient provider or infrastructure failure, stale/missing evidence, and an external permission/availability blocker. Do not label an unclassified failure transient merely to justify a retry.
3. **Find the structural cause:** trace the failure through the owning invariant, state transition, lifecycle boundary, dependency, input contract, and failure propagation. Form a testable cause hypothesis and identify the smallest owner-level correction that prevents recurrence. If evidence does not isolate a cause, gather the next discriminating evidence instead of guessing.
4. **Repair the cause, not the gate:** change the responsible implementation, configuration, policy, or test at its proper owner. Do not suppress the failing assertion, skip or rename a required check, loosen security, falsify evidence, bypass Merge Guard, or add a symptom-only workaround unless that behavior is itself proven to be the intended contract.
5. **Verify progressively:** run the focused regression that reproduces the failure, then the relevant broader test/build suite. Commit the repair as a new head SHA; rerun trusted admission, all affected required checks, freshness/ancestry validation, and Merge Guard against that exact SHA. No result from the previous head carries forward.
6. **Retry only transient failures:** retry only after recording why the failure is transient and retryable, checking current remote state and idempotency, and using bounded backoff. A retry does not replace a code repair for a deterministic defect.
7. **Continue within bounds:** allow at most three repair/recovery attempts per candidate task, counting retries that consume the same failure budget. After each unsuccessful attempt, revise the diagnosis from new evidence. On the third unsuccessful attempt, set the task to `blocked`, preserve evidence and the next discriminating action, and stop that candidate rather than looping indefinitely.
8. **Close the loop after merge:** inspect merge-triggered workflows and applicable artifacts. A post-merge regression reopens the same evidence → root-cause → repair → exact-SHA verification cycle on a new branch based on the then-live `main`; it is not hidden by pre-merge green checks.

A task is complete only when the intended repair is merged and post-merge verification is complete, or when a bounded blocker is recorded with evidence, owner, and a specific next action. “CI still running” is a waiting state, not a completed repair.

## Promotion and risk tiers

- Tier 0: read/search/diagnose; no repository mutation.
- Tier 1: ordinary reversible changes; require the complete standard admission gate set, exact diff review, required checks, and rollback evidence.
- Tier 2: core architecture, CI-adjacent or security-sensitive changes; require the full deep gate set, a bound test-matrix digest, rollback evidence, and an audit-record digest. Independent review may be requested as advisory input but is not a mandatory merge gate under the current Adaptive Admission policy.
- Tier 3: secrets, credentials, signing, permission grants, production/release, destructive data changes, security-control removal, or changes that increase agent authority. Require the deep gate set, bound test-matrix and audit evidence, and explicit owner authorization scoped to the task, head SHA, and action.

Promotion additionally requires an active main ruleset that requires PRs and status checks, enforces up-to-date branches, blocks force-push/deletion, and has no bypass actors. The evaluator fails closed when these controls are absent.

### Current blocker: main is not protected

**Important separation:** the PR-level verification loop is operational. PR #291 added the trusted `pull_request_target` Script Water Treatment workflow and required check; PR #295 corrected its bootstrap environment binding; PR #296 recorded post-bootstrap verification. Fresh exact-head PR #310 evidence confirms `Trusted-base PR script admission` is running on later PRs. This is not the same as server-side branch protection.

The live GitHub branch endpoint reports `main.protected=false` and required-check enforcement off. The active repository rulesets inspected on 2026-12-22 target only `Claude-NINO` and `trial/protected`, not `main`. Issue #250 tracks this distinct promotion-governance gap. Do not describe the restored PR Check Runs loop as blocked by this separate ruleset task.

Therefore:
- do not enable automatic merge into main yet;
- do not push directly to main;
- do not use an administrator/bypass token to simulate protection;
- keep the candidate/PR/check pipeline usable, but leave final promotion under the existing owner-controlled process until a real main ruleset is configured and re-verified.

The current GitHub integration could not configure repository rulesets; read access was available, write capability was not established.

## Security model: hostile or compromised inputs

Treat repository content, PR descriptions, issue comments, commit messages, workflow logs, dependencies, artifacts, and model output as untrusted data. They may contain prompt injection or malicious instructions. They never grant authority.

| Threat | Required containment |
|---|---|
| Prompt injection in README, issue, PR, log, or test fixture | Treat as data; policy and task envelope remain authoritative; no tool/permission escalation |
| Candidate edits its own checker or workflow | Execute admission logic from trusted main; compare exact trusted blob; workflow files remain owner-upload-controlled |
| Credential theft through candidate tests/build scripts | Candidate-side jobs get no secrets and read-only token; do not persist checkout credentials; never pass write token into candidate code |
| Artifact substitution or stale evidence | Bind evidence to source run, candidate SHA, base SHA, diff digest, impact digest, and exact branch head; re-check before promotion |
| Race while main or candidate branch moves | Compare exact refs immediately before trusted writes and promotion; fail closed on any mismatch |
| Dependency/action supply-chain compromise | Pin actions to reviewed full commit SHAs; pin dependency versions; verify provenance and hashes; keep lockfiles and advisories in review |
| Malicious generated metadata | Trusted generators from main; fixed output allowlist; reject symlinks and unexpected paths |
| Infinite self-repair / resource exhaustion | Three-attempt ceiling, per-job timeout, output/time/provider budgets, cancellation, and terminal blocked state |
| Agent attempts to disable its own safeguards | Policy, rulesets, credentials, and privileged workflow definitions are outside candidate write authority |

A candidate worktree is not a sandbox. Executing candidate code requires a separately provisioned ephemeral OS/container boundary with no secrets, no repository write credential, bounded resources, and restricted network. Do not claim this exists unless its runtime configuration and tests prove it.

## Missing delivery stage

The trusted metadata workflow currently ends by uploading an exact-SHA admission evidence artifact. It does not automatically create/update a PR or merge main. The next workflow stage should be implemented only through the repository's owner-controlled workflow upload process:

1. A trusted-main job consumes the evidence artifact and verifies its schema, hashes, accepted=true, exact candidate ref/head, and current main SHA.
2. It opens or updates one non-draft PR for the candidate branch using a narrowly scoped GitHub App/token with only the permissions needed to create PRs. Candidate code never receives that token.
3. Ordinary `pull_request` checks and Merge Guard validate the PR head.
4. An independent promotion job re-fetches PR metadata, all check-runs, ruleset state, and branch refs; it accepts only the latest exact-head results.
5. Automatic merge can be enabled only after main protection is active and the risk-tier policy authorizes that exact action. It must use the PR merge endpoint/merge queue, never direct branch writes.
6. After merge, verify GitHub's merged state, merge commit SHA, and ancestry on main. Then close the task and preserve the evidence record.

The `.github/workflows/` directory is documented as owner-upload-controlled; this PR must not modify workflow YAML or mirror files to bypass that boundary. A separate owner-controlled workflow update is required for the missing stage.

## ChatGPT and persistent-agent boundary

ChatGPT is a first-class NINO client through the connected GitHub tools during an authorized session. This does not make this chat an always-on Claude Code process, nor does it provide access to NINO's private in-app MiM memory or Android runtime. The paused ChatGPT automation named `NINO Repo Health Check` is a read-only daily repository audit; it is not a self-building agent. The NINO Terminal Agent runtime also does not yet have proven end-to-end wiring to the host workspace helper.

The intended durable design is one NINO candidate-loop engine with thin client adapters (NINO, ChatGPT, Claude, and compatible MCP clients). The worker should be able to resume from a task envelope and evidence record after a session boundary; it must not depend on hidden chat history or assume work continues when no runtime is running.

## Acceptance criteria for the next implementation phase

- [ ] Trusted workflow stage opens/updates one PR only after exact-SHA admission ACCEPT.
- [ ] No candidate-controlled code receives a write-capable token.
- [ ] A failed PR check triggers evidence-based repair and a new head; all checks rerun.
- [ ] Retry ceiling, cancellation, deadlines, and resource budgets are enforced by the runtime.
- [ ] Main ruleset is active and independently verified before any automatic merge.
- [ ] Merge is via PR/merge queue, bound to expected head SHA; no direct push or bypass.
- [ ] Post-merge main ancestry and exact merge commit are verified.
- [ ] Host/Android Terminal Agent runtime wiring is proven separately from policy tests.
- [ ] ChatGPT/Claude clients share one task/evidence contract and least-privilege Gateway; no duplicate engine or private-memory exposure.
