# NINO Runtime Self-Repair Supervisor (v1)

## Purpose

A bounded in-process supervisor for recovery of known runtime lifecycle failures. It complements—not replaces—the durable queue lease recovery, retry/backoff, process lock, and host systemd/Docker restart policy.

## Installed behavior

- Periodically checks the local task journal and queue-state counts.
- Calls the existing recoverExpired() store operation to return expired worker leases to the durable queue, respecting fencing tokens and the existing attempt limit.
- Detects an unexpectedly offline agent and performs a controlled stop/start using the already-registered trusted handlers.
- Limits automatic restarts to three attempts per rolling five-minute window by default; after that it emits a restart-budget-exhausted event and leaves the runtime for operator inspection.
- Emits structured runtime.repair.* events for LOGS/diagnostics without including task payloads, credentials, or raw user content.
- Stops its timer and drains an in-flight check during graceful shutdown.

## Trust and safety boundaries

- Repair actions are fixed in trusted source code. A task payload cannot name a module, shell command, executable, filesystem path, network destination, or arbitrary callback.
- This supervisor does not edit repository files, rewrite task history, clear a corrupt journal, delete workspaces, alter permissions, merge PRs, deploy releases, or call external services.
- A malformed journal and persistence failure remain fail-closed and require operator review; automatic destructive repair would risk destroying evidence.
- The restart budget prevents a crash loop. It is not a substitute for process-level systemd/Docker restart handling when the Node process itself exits.
- Health/queue counts are operational diagnostics, not proof that GitHub, Android, or every downstream provider is healthy.

## Configuration and verification

Defaults: 15-second check interval, at most three agent restarts per five minutes. The module is dependency-injected for deterministic offline tests and uses only Node.js built-ins.

Run `node runtime/agent/repair-supervisor.test.js` and `node house/test.js`.

## Deployment status

The implementation is wired into runtime/agent/worker.js. It activates when the Runtime worker is actually started on a host with a configured 32-byte API token and persistent writable state storage. A repository commit does not start a worker on the phone or provision a 24/7 host; deployment still requires an available host and operator-managed secret.
