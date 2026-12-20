# Worker Coordination v1 — Design Contract

Status: design proposal; not an execution feature.

## Purpose

Add a deterministic coordination layer that converts the existing House task, dependency, conflict, and resource observations into a bounded worker dispatch plan. The first version is advisory and read-only. It must not start sessions, claim tasks, create leases, reserve resources, invoke tools, or change task state.

## Reuse existing contracts

The implementation must compose existing modules rather than create parallel registries:

- `house/coordination-model.js`: task and agent validation, task states, transitions, and (after PR #227 is accepted) dependency graph analysis.
- `house/coordinator.js`: snapshot validation, readiness reasons, dependency status, path-scope conflicts, and parallel groups.
- `house/agent-resource-model.js`: resource snapshot validation, stale-heartbeat checks, capacity accounting, and advisory allocation primitives.
- Existing House bus and delivery contracts remain the source of truth for communication and delivery evidence.

PR #227 is currently a Draft dependency for graph-aware planning. This document does not assume its code is present on `main`.

## Inputs

A planner invocation receives immutable snapshots and explicit policy:

1. A House coordination snapshot: schema version, observation time, agents, and tasks.
2. A resource snapshot: schema version, observation time, agent resource records, pools, and active assignments.
3. A policy object with `max_workers` (hard-capped at 4), supported capability tags, and an explicit repository/branch scope.
4. A planner version and deterministic planning timestamp.

Reject malformed snapshots, unknown fields, duplicate IDs, stale/future observations, owner mismatches, and over-limit collections. Never repair invalid input silently.

## Candidate eligibility

A task may enter the candidate set only when all conditions hold. The current Task v1 schema has no `assigned_agent_id`; do not add one or infer a pre-assignment. The planner derives candidate agents from the validated coordination snapshot and reports them as proposed candidates only:

- It is in `ready` state and the existing coordinator marks it eligible.
- Every dependency exists and is `completed`; unresolved references and cycle members or cycle-blocked tasks are excluded.
- It appears in the valid topological output when graph analysis is available.
- At least one candidate agent exists in the snapshot, is `available`, has a fresh heartbeat, and has every requested capability in `task.requested_capabilities`.
- The candidate agent's `owner_id` matches the task's `owner_id`, and any resource owner identity is consistent. A mismatch excludes that candidate; it does not rewrite either owner.
- Its repository and branch are within the invocation's explicit scope.
- It does not conflict with active work or another task selected for the same plan.

A task that fails any condition is reported with stable machine-readable blocker codes. Do not infer capability from agent names, runtime labels, prior conversations, or model identity.

## Deterministic selection

Selection order:

1. Higher task priority first: `urgent`, `high`, `normal`, `low`.
2. Earlier dependency-layer index first.
3. Original snapshot order as a stable tie-breaker.
4. `task_id` as the final deterministic tie-breaker.

Select at most four workers. Within one plan, tasks with overlapping repository/branch path scopes cannot be assigned concurrently. Preserve the coordinator's active-conflict decisions; the planner must not override them.

The output records proposed task-to-candidate-agent pairings (not persisted assignments), candidate agent IDs, ordering rationale, dependency layer, path scopes, and excluded-task reasons. The planner must not add assignment fields to Task v1 or mutate the input snapshot. If multiple agents are equally eligible, choose deterministically by stable agent ID unless a later, explicitly approved policy introduces weighted scheduling.

## Resource accounting

Validate resource snapshots before using them. Treat stale or future heartbeats, stale pools, unavailable pools, owner mismatches, expired assignments, and over-capacity conditions as blockers or warnings according to the existing resource model.

Resource observations are not reservations. The planner must not create assignment records or fencing tokens. The existing `planAllocations` helper requires a session identity; do not fabricate a session ID merely to make planning pass. Integrate advisory allocation only when a real, validated session/request context exists.

## Idempotency and provenance

Every plan includes:

- `plan_schema_version`
- `planner_version`
- `generated_at`
- `input_snapshot_refs` (stable caller-supplied identifiers and observed timestamps; never secrets)
- `input_digest` for canonicalized inputs
- `policy_digest`
- `plan_idempotency_key` derived from planner version, input digest, policy digest, and scope
- `selected_work`, `excluded_work`, and `warnings`

The same canonical inputs and policy must produce the same plan content and idempotency key. A changed input or policy must produce a different key. Do not include credentials, tokens, private prompt content, or environment secrets in the plan.

## Safety and authority boundaries

Version 1 is analysis only:

- No task claim or state transition.
- No lease creation, heartbeat, renewal, fencing-token issuance, or resource reservation.
- No branch creation, file editing, commit, PR creation, or merge.
- No shell, browser, API, or provider invocation.
- No autonomous retries or background loops.
- No authority inferred from a task's requested capability.

A future execution version requires separate, explicit contracts for owner-approved dispatch, capability authorization, real session creation, lease acquisition with fencing, idempotent delivery, cancellation, expiry/recovery, audit receipts, and bounded retry policy. It must be implemented as a separately reviewed capability, not silently enabled by this planner.

## Required tests before implementation is accepted

- Stable output for identical inputs and policy.
- Input immutability.
- Invalid, duplicate, unknown-field, stale, future, and over-limit snapshots rejected.
- Missing dependencies, cycles, and downstream-blocked tasks excluded.
- Non-ready and coordinator-ineligible tasks excluded with blocker codes.
- Missing/stale/unavailable agents and missing capabilities excluded.
- Owner mismatch and resource-capacity failures handled safely.
- Same-branch overlapping path scopes never selected together.
- Maximum worker count cannot exceed four, even if policy requests a larger value.
- Priority and dependency ordering are deterministic.
- Idempotency key changes when inputs, policy, scope, or planner version changes.
- No test observes task mutation, lease creation, assignment writes, or tool dispatch.

## Dependency and implementation sequence

1. Accept and merge the existing Task Graph change (PR #227) through the repository's normal gates.
2. Implement the planner as a pure module with no filesystem/network/session dependencies.
3. Add focused tests and expose a read-only plan through an existing diagnostic surface only after compatibility review.
4. Run exact-head House, static, and applicable CI checks; report skipped jobs accurately.
5. Keep real dispatch, leases, and execution out of v1.

This document is a design checkpoint, not evidence that Worker Coordination or autonomous execution has been implemented.
