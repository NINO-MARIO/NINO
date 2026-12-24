# NINO Persistent Runtime Agent (v1)

## What this adds

A portable Node.js worker core with a durable local task journal, a single-process lock, idempotent enqueue, leases with fencing tokens, heartbeat renewal, restart recovery, bounded retries, task timeouts, and graceful shutdown.

This is an executable runtime core, not a claim that a cloud worker has already been deployed or that the NINO Android app is connected to it.

## Start locally

Requires Node.js 20 or newer. From the repository root:

```sh
node runtime/agent/worker.js
```

The default state file is `.nino/runtime/state.json`. Set `NINO_RUNTIME_STATE_PATH` to place it on a persistent disk. The worker intentionally registers only `runtime.health-check`; no shell, GitHub, provider, or arbitrary-code task handlers are enabled by default.

## Embed and register a task producer

Use `createFileStore` and `createRuntimeAgent` from `runtime-agent.js` inside a trusted host process. Producers must submit structured JSON payloads through `store.enqueue` while the same process owns the store lock. Register handlers explicitly in code; never derive a handler from task text or evaluate task payloads.

A task handler must be idempotent, respect its AbortSignal, avoid storing credentials in payloads/results, and use explicit host authorization for any external side effect. v1 serializes one task at a time per state file and does not support multi-host shared-file operation.

## Persistence and 24/7 hosting

- A process remains available only while its host keeps it running.
- The state file must live on durable storage; ephemeral container filesystems are not sufficient for production.
- Render Background Workers are a possible always-on host, but the service requires a paid worker instance and a persistent disk if the state must survive instance replacement.
- GitHub Actions schedules are useful for periodic maintenance, not a continuously running process.
- Android background execution is subject to OS lifecycle and battery restrictions.

## Recovery and operational boundaries

- A dead process leaves a lock that the next process may reclaim only after verifying the same host and that the recorded PID is no longer alive. A malformed or foreign-host lock requires operator inspection.
- Expired running leases return to the queue until the configured attempt limit; fencing tokens prevent an old worker from completing a task after a newer claim.
- Retries use bounded exponential backoff. Exhausted tasks enter `failed`; v1 does not silently discard them.
- The worker does not automatically promote code, merge PRs, rewrite branches, run shell commands, or access online providers.
- Before public network exposure, add an authenticated intake adapter, rate limits, request-size limits, audit retention, and a reviewed authorization model.

## Validation

Run:

```sh
node runtime/agent/runtime-agent.test.js
node house/test.js
```
