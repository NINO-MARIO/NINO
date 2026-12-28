# NINO Runtime Worker Pool v1

## Purpose

A bounded pool of independent task loops runs inside the existing command-base Node.js process. It reuses the existing durable file store and handler registry.

## Current behavior

- The command-base worker defaults to two in-process worker lanes. NINO_RUNTIME_WORKER_COUNT accepts an integer from 1 through 8.
- Each lane has a distinct lease owner ID (<agent-id>-w1, etc.), claims from the shared durable queue, renews its own heartbeat, and completes/fails using its own fencing token.
- Task lifecycle events include worker_id; the authenticated status endpoint reports worker_count, active_workers, and worker_ids.
- All lanes use the same trusted handler registry and policy engine. Task payloads cannot register handlers or expand capabilities.
- The existing single-process file lock remains authoritative. This is concurrency within one Node.js process, not multiple processes or hosts.

## Reliability properties

- Queue claims use the existing in-process store and ordered atomic file replacement.
- Each claim receives a unique owner and fencing token. Stale workers cannot complete work after lease recovery.
- Heartbeat renewal, bounded retry/backoff, task timeout and AbortSignal behavior are preserved per lane.
- Graceful shutdown stops all loops, aborts in-flight handlers, waits for each lane to settle, then closes the store once.
- Self-repair supervises the whole Runtime agent; it does not create another queue or store.

## Resource and safety boundaries

- Pool size is capped at eight.
- Workers share process memory and the same host trust boundary; they are not security isolation boundaries between mutually untrusted agents.
- Do not launch multiple Runtime processes against the same JSON state file. The existing process lock intentionally rejects this.
- Command execution remains opt-in and routed through the existing policy-controlled sandbox provider. The worker pool grants no new command capabilities.
- LOGS contain task IDs, task types, worker IDs and bounded status details, not raw task payloads or credentials.

## Horizontal scaling roadmap

A future multi-process or multi-host pool requires a transactional shared queue backend with atomic claim, lease, heartbeat and fencing operations (for example, a PostgreSQL-backed queue using transactions and row locking). It must preserve idempotency, recovery, bounded retries, audit provenance and side-effect protection through stable idempotency keys. This version deliberately adds no paid broker, hosted workflow service, Redis or shared-file concurrency.

## Verification

Run node runtime/agent/worker-pool.test.js, node runtime/agent/runtime-agent.test.js, node runtime/agent/worker.test.js and node house/test.js.

The pool test proves concurrent execution up to the configured limit, distinct worker lease identities, durable completion and graceful shutdown. CI must pass at the exact PR head before merge.

## Deployment status

The code and command-base integration are committed to the feature branch and PR. This does not provision a host, start a persistent process on the user's phone, or establish 24/7 availability. A host, persistent storage, a protected API token and operator-controlled deployment are still required.
