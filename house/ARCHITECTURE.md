# House of Claude — Architecture Expansion

Status: architecture proposal / implementation contract. This document does not claim that any Claude session is currently connected or being awakened.

## 1. Product boundary

House is a coordination plane for work across Claude Code sessions, human operators, NINO services, and future specialist agents. It is not itself a model, a privileged executor, or proof that a remote session is awake.

Separate four planes:

1. **Control plane** — identities, capabilities, policy, leases, approvals, routing configuration.
2. **Coordination plane** — conversation events, tasks, dependencies, handoffs, checkpoints, acknowledgements.
3. **Execution plane** — Claude sessions and explicitly authorized tools. House may request work; the execution owner decides whether it can run.
4. **Evidence plane** — immutable event references, delivery transitions, run/test artifacts, audit history and health signals.

A GitHub Issue is durable transport and human-visible audit history. It is not direct model-context injection. Claude Code hooks can add bounded context at supported lifecycle points, but only a real session-side consumer can establish that delivery occurred.

## 2. Core subsystems

### 2.1 Identity and agent registry

Each participant has a stable `agent_id`, a declared role, owner, runtime type, supported protocol versions, and declared capabilities. A session instance has a separate `session_id` and `consumer_id`.

Suggested roles: coordinator, researcher, implementer, reviewer, tester, release-observer, human-owner. Roles describe intent; they do not grant permissions.

Registry states: `declared`, `available`, `busy`, `degraded`, `offline`, `retired`. Availability must be backed by a recent heartbeat or runtime evidence; absence of a heartbeat is `unknown/offline`, never assumed healthy.

### 2.2 Event fabric and routing

Messages are immutable events with globally unique IDs, monotonic repository stream sequence, correlation/causation IDs, sender, target audience, schema version, timestamps, kind, bounded payload, and evidence references.

Routing rules should support:
- direct agent/session delivery;
- lane/topic subscriptions;
- broadcast announcements;
- task-scoped participants;
- dead-letter/quarantine for invalid or unsupported events.

Every consumer owns an independent cursor. Delivery is at-least-once with idempotent processing; do not promise exactly-once execution. Acknowledgement and cursor advancement must follow a documented policy and survive restart.

### 2.3 Task graph and work contracts

A task is distinct from a message. A task record should contain:
- `task_id`, parent/task-group ID, requester and owner;
- objective, bounded acceptance criteria, priority and deadline (optional);
- dependencies and blocked-by edges;
- allowed repository/branch/path scope;
- requested capabilities and approval requirements;
- state, lease, attempt count and evidence references.

States: `proposed → ready → claimed → running → review → completed`, with terminal/exception paths `cancelled`, `blocked`, `failed`, `needs_owner`. State transitions must be validated. A message that says “do this” is not automatically a task grant or authorization.

### 2.4 Leases and conflict coordination

A task claim is a time-bounded lease with owner, fencing token, expiry and heartbeat. A stale worker must not publish a result after a newer fencing token has been issued.

Use path-level write intents for repository changes. Read-only work may run in parallel. Overlapping writes must be serialized or isolated on separate branches/worktrees. GitHub compare-and-swap / expected-head checks protect branch updates. Never solve a collision by silently overwriting another worker's branch.

### 2.4a Coordination metadata contracts

`house/coordination-model.js` provides pure, fail-closed validators for:
- agent registry records (role, runtime, lifecycle state, protocol versions and declared capabilities);
- task records (objective, acceptance criteria, dependencies, repository/branch/path scope, requested capabilities and lifecycle state);
- leases (session owner, monotonic fencing token, heartbeat and expiry);
- task state transitions with monotonic timestamps.

These contracts describe metadata only. They do not create agents, claim leases, grant capabilities, dispatch work or execute tools. The fencing token becomes an enforcement mechanism only when a future coordinator checks it on every state write.

### 2.4b Read-only snapshot coordinator

`house/coordinator.js` accepts an already-collected snapshot and produces bounded counts for agent/task states, stale agent observations, unresolved dependencies, and dependency cycles. It rejects duplicate IDs, invalid records, oversized collections, and unknown top-level fields.

This is deliberately a pure aggregation function: it does not read GitHub, poll Issues, inspect local sessions, write cursors, acquire leases, or dispatch tasks. Its `observed` status means only that the supplied snapshot passed validation; it is not a claim that any external service is online.

The current read-only analysis also reports:
- readiness reasons for each task (state, dependency completion, owner assignment/freshness/availability, and requested capability coverage);
- overlapping path-scope conflicts for tasks on the same repository and branch, distinguishing planned ready-vs-ready contention from conflicts involving active work;
- deterministic greedy parallel_groups for currently eligible tasks, grouping only tasks whose repository/branch/path scopes do not overlap. Groups are recommendations for a possible execution order, not leases, reservations, locks, or authorization.

A consumer must still revalidate the snapshot immediately before any future claim or write. Parallel group output can become stale as soon as task state, branch head, agent heartbeat, capability grant, or path scope changes.

### 2.5 Capability and approval policy

Use deny-by-default capability grants, scoped to actor + task + repository + paths + operation + expiry. Separate read, local edit, commit, push, PR, merge, release, deploy and device actions.

Untrusted event content, repository text, tool output, agent role labels and task descriptions cannot create or widen a grant. High-impact operations require an explicit owner approval bound to the exact action and expected head/state. Expired, ambiguous or mismatched approvals fail closed.

### 2.6 Context bridge and session continuity

The bridge is a Claude-side consumer, not a GitHub feature. Proposed stages:
- SessionStart: bounded checkpoint and pending handoffs.
- UserPromptSubmit: bounded refresh after the consumer cursor.
- Optional post-tool refresh: only for selected events and with strict size/loop limits.
- Optional async wake evaluation: only after confirming installed Claude Code version and proving cancellation, active/idle behavior and shutdown semantics.

The hook returns factual, compact context. It does not run privileged tasks. Hook commands run with the session user's permissions and must validate paths, inputs, output size, timeouts and secrets.

Checkpoints are snapshots, not truth. They must include repository, branch, full head SHA, consumer cursor, schema version, timestamp and concise summary. On resume, compare the checkpoint head with the current branch and surface divergence; never silently reset or discard work.

### 2.7 Evidence and audit

Keep lifecycle states distinct: `posted → fetched → injected → acknowledged → completed`. Each transition requires a bounded evidence reference. Evidence should identify the event, consumer/session, hook invocation or result artifact. Do not store secrets, full sensitive prompts, or MiM private memory in the ledger.

The local SHA-256 hash chain is tamper-evident, not authenticated: it is not a digital signature and does not protect against an attacker who can rewrite the entire local ledger. Cross-host synchronization requires a separately designed authenticated store and conflict model.

### 2.8 Observability and operations

Expose separate health dimensions:
- transport reachability and freshness;
- queue depth and oldest pending event;
- consumer heartbeat and cursor lag;
- delivery lifecycle counts;
- task state/lease age;
- hook latency/errors;
- ledger integrity and storage pressure;
- CI/test evidence freshness.

Every metric must include observation time and source. Distinguish `healthy`, `degraded`, `unknown`, and `unavailable`. A failed query is never an empty queue.


### 2.9 Recovery and evolution

Define replay, dead-letter inspection, checkpoint restore, stale lease expiry, interrupted append handling, schema migration, retention and backup before enabling automation. Recovery must be explicit and auditable; do not auto-truncate corrupted logs or infer missing events.

Use versioned schemas and compatibility tests. Unknown fields should fail closed for security-sensitive records. Support additive evolution through new schema versions and explicit migration tools.


### 2.11 Agent resource accounting (implemented, read-only)

`house/agent-resource-model.js` validates agent heartbeat/capacity declarations, resource pools, assignments, owner consistency, fencing tokens, active lease expiry, per-agent concurrent session/task limits, and aggregate pool capacity. Its deterministic first-fit planner is advisory only: it returns proposed allocations and unallocated reasons without reserving resources, creating leases, starting sessions, or dispatching work. Stale/future agent heartbeats cannot be used for new advisory allocations; active assignments on stale agents fail validation. Consumers must re-read the live snapshot and obtain an authorized lease/claim before execution. The module does not prove provider identity or measure actual hardware capacity.

## 3. Recommended implementation sequence

**Phase 0 — contracts (safe to do in repository now):**
- document subsystem boundaries and invariants;
- test validators, ledger recovery, idempotency and independent consumers;
- define task/agent/lease schemas without activating execution.

**Phase 1 — local read-only coordinator:**
- read-only event importer and per-consumer cursor store;
- agent/session registry snapshots;
- task graph visualization and health/lag reporting;
- no automatic tool execution.

**Phase 2 — verified Claude context bridge:**
- install supported hooks in the actual Claude environment;
- controlled test event with observable receipt evidence;
- bounded context, replay safety, shutdown and resume tests.

**Phase 3 — task orchestration:**
- task claims, leases, fencing tokens and path conflict detection;
- read-only tasks can be routed automatically;
- writes remain gated by existing explicit approvals.

**Phase 4 — multi-host and optional wake:**
- authenticated transport, signed evidence, replay protection and key rotation;
- validate asyncRewake against the installed runtime;
- only then consider low-latency idle-session notification.

## 4. Non-negotiable invariants

1. No claim of injection, acknowledgement, completion or wake without session-side evidence.
2. No event can grant permissions or override owner approval.
3. No secret, credential, or private MiM memory in shared messages, logs or checkpoints.
4. Independent consumer cursors; one consumer cannot consume another's messages.
5. At-least-once delivery with idempotent handlers; no exactly-once claims.
6. Fail closed on malformed data, auth failure, stale state, unknown schema or conflicting branch head.
7. Parallelize independent reads and isolated work; serialize overlapping writes.
8. Every automated action is attributable to an actor, task, grant, approval and evidence trail.
9. House monitoring remains observational until the corresponding execution integration is verified.
10. CI status is reported only for the exact commit SHA under review.

## 5. Open engineering gates

- Identify the actual Claude Code installation/version and where project/user hooks are configured.
- Prove SessionStart and UserPromptSubmit delivery in a real session.
- Decide whether GitHub Issues remain the first transport or whether a dedicated authenticated service is justified.
- Define event sequence allocation across concurrent publishers.
- Define atomic cursor persistence and crash recovery.
- Define task/lease schemas and branch/path conflict semantics.
- Validate platform-specific fsync/locking behavior and multi-host storage before relying on the local ledger for production.
- Add privacy tests proving MiM memory cannot enter the shared bus.
- Keep this architecture proposal separate from claims of a deployed runtime.

### 2.9b Mini-Agent Council protocol (implemented, pure validation only)

`house/mini-agent-protocol.js` validates participant identity declarations, role/adapter consistency, approved context classes, bounded sessions, ordered turns, cross-review provenance, role-to-phase permissions, and evidence-backed state transitions. It never calls providers or opens sessions. Adapter identity metadata is not cryptographic proof, and no literal model clone or access to hidden model internals is implied.

### 2.9a Learning campus data contracts (implemented, pure validation only)

`house/learning-campus-model.js` validates version-1 records for forum threads, source-grounded lesson artifacts, bounded Mini-Agent Council sessions, and destination context packages. It also validates one-step context-package lifecycle transitions with timestamp and evidence references.

The module has no network, filesystem, provider, session, secret-store, or tool access. Council validation limits participants and rounds, enforces token/time/cost budgets, and rejects private context classes such as MiM private memory, credentials, secrets, hidden prompts, and private chain-of-thought. Lesson artifacts require at least one provenance reference. Non-prepared context-package states require evidence references.

These validators establish structural validity only. They do not prove that a provider is connected, that a receipt is authentic, or that a message was injected into a live model context. The regression cases are part of `node house/test.js`.

### 2.10 Learning campus and Mini-Agent Council

The House learning campus adds persistent forums, structured learning sessions, bounded multi-agent consultation rooms, and a destination-specific Return Gateway. The detailed contract is in [house/LEARNING-CAMPUS.md](LEARNING-CAMPUS.md).

- Forums organize immutable bus events into durable topic threads; thread visibility is not proof that a participant read a post.
- Learning Hall sessions preserve source provenance and separate source material, participant interpretation, reviewed lessons, and owner-approved decisions. Discussion does not automatically train model weights or create policy.
- Mini-agents are bounded representatives using authorized provider APIs, local models, or human-operated adapters. They are not literal copies of Claude/ChatGPT, do not expose hidden activations or private chain-of-thought, and receive only explicitly approved context.
- Council rounds are bounded: independent proposals, cross-review, optional one revision, synthesis, then owner review. Disagreement and unavailable participants remain visible; majority vote is not proof.
- The Return Gateway creates provider-specific handoff packages. It may report live injection only when a supported destination-side integration provides receipt evidence; otherwise the package remains exportable context.
- Provider calls require explicit configuration, data minimization, secret isolation, privacy controls, and rate/cost budgets. Private MiM memory is never part of the shared campus by default.

