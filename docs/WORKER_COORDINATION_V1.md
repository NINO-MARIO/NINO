# Worker Coordination v1 — Design Contract

Status: design proposal; not an execution feature. The Task Graph implementation is proposed for integration in PR #291; this contract remains advisory until its dependency and all required checks are accepted.

## Purpose

Compose existing House task, dependency, conflict, and resource observations into a bounded worker-dispatch *plan*. Version 1 is analysis-only. It must not start sessions, claim tasks, create leases, reserve resources, invoke tools, or change task state.

## Reuse existing contracts

- `house/coordination-model.js`: task/agent validation, states, transitions, and the proposed deterministic dependency graph.
- `house/coordinator.js`: snapshot validation, readiness reasons, dependency status, path-scope conflicts, and parallel groups.
- `house/agent-resource-model.js`: resource validation, stale-heartbeat checks, capacity accounting, and advisory allocation primitives.
- Existing House bus and delivery contracts remain the source of truth for communication and delivery evidence.

Do not create parallel registries or duplicate existing contracts.

## Inputs

A planner receives immutable coordination and resource snapshots, explicit policy, repository/branch scope, planner version, and deterministic planning timestamp. Policy may request a worker count but the hard maximum is four. Reject malformed snapshots, unknown fields, duplicate IDs, stale/future observations, owner mismatches, and over-limit collections; never repair invalid input silently.

## Candidate eligibility

A task is eligible only when it is ready, coordinator-eligible, all dependencies exist and are completed, it appears in valid topological output, and at least one available agent has a fresh heartbeat and all requested capabilities. Agent and task owner identities must match. Repository and branch must be inside the explicit invocation scope. Active conflicts and overlapping path scopes exclude work.

The current Task v1 schema has no `assigned_agent_id`; do not add one or infer a pre-assignment. Report proposed candidate agents only. Never infer capability from agent names, runtime labels, model identity, or prior conversations.

## Deterministic selection

Order by task priority (urgent, high, normal, low), dependency layer, original snapshot order, then `task_id`. Select at most four workers. Tasks with overlapping repository/branch path scopes cannot be selected concurrently. Preserve coordinator conflict decisions.

Output proposed task-to-agent pairings, ordering rationale, dependency layer, path scopes, excluded-task reasons, and warnings. Do not mutate input snapshots or persist assignments. Resolve equally eligible agents by stable agent ID unless a separately approved policy says otherwise.

## Resource accounting

Validate resource snapshots first. Stale/future heartbeats, stale pools, unavailable pools, owner mismatches, expired assignments, and over-capacity conditions are blockers or warnings according to the existing resource model.

Resource observations are not reservations. Do not create assignments or fencing tokens. The existing `planAllocations` helper requires a session identity; do not fabricate one to make planning pass.

## Idempotency and provenance

Every plan should include schema/planner versions, generation time, stable non-secret input references, canonical input digest, policy digest, scope, idempotency key, selected work, excluded work, and warnings. Identical canonical inputs and policy must produce identical output and key. Never include credentials, tokens, private prompts, or environment secrets.

## Safety and authority boundaries

Version 1 is analysis only:
- No task claim/state transition, lease, heartbeat, fencing token, or resource reservation.
- No branch creation, file edit, commit, PR, or merge.
- No shell, browser, API, provider invocation, autonomous retry, or background loop.
- No authority inferred from requested capability.

A future execution version requires separately reviewed contracts for owner-approved dispatch, capability authorization, real session creation, lease/fencing, idempotent delivery, cancellation, expiry/recovery, audit receipts, and bounded retries.

## Required tests

Test deterministic output and input immutability; malformed/duplicate/unknown-field/stale/future/over-limit inputs; missing dependencies, cycles, and blocked descendants; non-ready tasks; unavailable or under-capable agents; owner/resource mismatches; path conflicts; the hard four-worker cap; priority/dependency order; idempotency changes; and absence of task mutation, lease creation, assignment writes, or dispatch.

This document is a design checkpoint, not evidence that Worker Coordination or autonomous execution is implemented.
