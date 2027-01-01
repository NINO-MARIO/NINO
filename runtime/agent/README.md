# NINO Persistent Runtime Agent (v1)

## What this adds

A portable Node.js worker core with a durable task store, idempotent enqueue, leases with fencing tokens, heartbeat renewal, restart recovery, bounded retries, task timeouts, and graceful shutdown. The default file store is single-process; an optional PostgreSQL store uses atomic `FOR UPDATE SKIP LOCKED` claims for multiple Runtime processes/hosts. A bounded in-process worker pool and authenticated HTTP adapter share the same store contract.

This is an executable runtime core, not a claim that a cloud worker has already been deployed or that the NINO Android app is connected to it.

## Start locally

Requires Node.js 20 or newer. From the repository root:

```sh
NINO_RUNTIME_API_TOKEN='[at least 32 random bytes]' node runtime/agent/worker.js
```

The default state file is `.nino/runtime/state.json`. Set `NINO_RUNTIME_STATE_PATH` to place it on a persistent disk. The worker listens on `127.0.0.1:8787` by default and requires `NINO_RUNTIME_API_TOKEN` (at least 32 bytes). `GET /health` is a limited health probe; `POST /v1/tasks`, `GET /v1/tasks/:id`, and `GET /v1/status` and `GET /v1/metrics` require a Bearer token. Metrics expose queue counts and oldest queued timestamp without returning task payloads. The worker registers `runtime.health-check` plus read-only `runtime.github.pr-status`, `runtime.github.commit-checks`, and `runtime.github.main-branch` handlers. It also includes the `runtime.command.execute` provider adapter; enable it explicitly with `NINO_RUNTIME_ENABLE_COMMANDS=true` on a native host where Docker CLI/daemon and the locally cached allowlisted image are available. The worker probes Docker and the image before registering the capability, uses the Policy Engine, and gives each task a dedicated workspace. The Compose container intentionally has no Docker socket or Docker CLI, so command execution remains unavailable in that deployment profile; use the native systemd/host process profile after reviewing host isolation. The GitHub observer is scoped to `NINO_RUNTIME_GITHUB_REPOSITORY` (default `NINO-MARIO/NINO`) and uses GET requests only; an optional `NINO_RUNTIME_GITHUB_TOKEN` improves private-repository access and API quota. If configured, use a fine-grained token with only the read permissions needed for pull requests, commit checks/statuses, and repository contents. Do not use a write-capable token. GitHub write/merge and online-provider handlers are not registered. Command tasks support structured executable/argv requests and explicitly requested shell mode only inside the Docker guest; no host-shell interpolation is used. Command capability is opt-in and never receives host-wide mounts, Docker socket access, or ambient credentials.

## Optional PostgreSQL store for horizontal scaling

The default remains `NINO_RUNTIME_STORE=file`; it is appropriate for one process on one host with a persistent volume. To run multiple Runtime processes/hosts against one shared queue, use the optional PostgreSQL adapter:

1. Install the pinned driver on a native host with `npm install --prefix runtime/agent --no-save --package-lock=false pg@8.16.3` (the Docker image includes it).
2. Apply `runtime/agent/migrations/001_runtime_tasks.sql` once with a direct, migration-capable PostgreSQL connection (for Neon: `psql "$DATABASE_URL_UNPOOLED" -v ON_ERROR_STOP=1 -f runtime/agent/migrations/001_runtime_tasks.sql`). For Neon, use the **direct/unpooled** connection for this migration.
3. Set `NINO_RUNTIME_STORE=postgres`, `NINO_RUNTIME_DATABASE_URL` to the application's PostgreSQL URL (use Neon’s pooled URL for normal application traffic), and `NINO_RUNTIME_DB_POOL_MAX` to a value from 1–20.
4. Set a distinct `NINO_RUNTIME_AGENT_ID` for each concurrently running Runtime instance. Keep the API token and database URL in the host secret store or private `.env`, never in task payloads or browser storage.

The PostgreSQL store validates schema version 1 at startup and **never runs migrations automatically**. It uses database time for leases, a single atomic `FOR UPDATE SKIP LOCKED` claim/update, monotonically increasing fencing tokens, conditional heartbeat/complete/fail writes, idempotency uniqueness, bounded payload/result sizes, and a queue-stats query that does not load task payloads. The pool stays open across the in-process repair supervisor’s stop/start cycle and is closed only during process shutdown.

The PostgreSQL adapter is opt-in and has mock-pool unit tests plus a real PostgreSQL integration test that runs against an ephemeral GitHub Actions service database; it centralizes the task queue only. Task checkpoints and append-only audit LOGS remain per-instance and are not yet stored in PostgreSQL. No external database schema is applied and no cloud Runtime is deployed by this repository change; CI applies the migration only to its disposable local PostgreSQL service. The HTTP API still uses one bearer token for the service, not per-user or multi-tenant authorization. Keep it on loopback/private networking or behind a separately reviewed TLS/authenticated gateway; do not expose the raw port publicly. PostgreSQL mode does not grant new task handlers, GitHub write access, shell capability, or permission to use external providers.

**Data and migration boundary:** Switching from file mode to PostgreSQL does not import the existing JSON journal, task history, or local audit LOGS. Stop the old process, drain or explicitly export any queued/running tasks, preserve the original journal, and review any transfer before switching; there is no automatic upload. PostgreSQL `payload` and `result` are stored as JSONB and are **not application-level field-encrypted** by this adapter. Remote connections require TLS, but do not enqueue MiM personal memory, private notes, API keys, credentials, or other sensitive content. Use only operational task metadata and data explicitly approved for this backend. Tasks/results are retained indefinitely in v1; there is no automatic purge, so monitor database storage and define a reviewed retention policy before production use.

## Connect a command-base client

Use `client.js` from a trusted Node.js command-base process:

```js
const { createRuntimeClient } = require('./client');
const runtime = createRuntimeClient({
  baseUrl: 'http://127.0.0.1:8787',
  token: process.env.NINO_RUNTIME_API_TOKEN,
});
const health = await runtime.health();
const status = await runtime.status();
```

The client also exposes `enqueue(task)`, `getTask(taskId)`, `metrics()`, and `waitForTask(taskId, options)`. Submit `runtime.github.pr-status` with `{ pr_number: 415 }` to observe a PR, or `runtime.github.main-branch` with an empty object to read the current main SHA. Remote non-local endpoints must use HTTPS. The API token must remain in the trusted host process and must never be placed in a task payload, browser storage, logs or a WebView message.

## Embed and register a task producer

Use `createFileStore` or `createPostgresStore` with `createRuntimeAgent` from `runtime-agent.js` / `postgres-store.js` inside a trusted host process. Producers submit structured JSON payloads through `store.enqueue`. Register handlers explicitly in code; never derive a handler from task text or evaluate task payloads.

A task handler must be idempotent, respect its AbortSignal, avoid storing credentials in payloads/results, and use explicit host authorization for any external side effect. The Runtime supports bounded concurrent worker lanes inside one process (default command-base setting: two; configurable from one to eight). The file store remains single-process; PostgreSQL mode permits multiple processes/hosts to claim from one shared transactional queue. Do not point multiple processes at the same JSON state file.

## Persistence and 24/7 hosting

A process remains available only while its host keeps it running. The state file must live on durable storage; ephemeral container filesystems are not sufficient for production.

### Docker Compose

From this directory on a Linux host with Docker Engine and the Compose plugin:

1. Copy `.env.example` to `.env` and replace the placeholder with a unique secret of at least 32 random bytes. Keep `.env` private; it is excluded from the image build context.
2. Start with `docker compose -f compose.yaml up -d --build`.
3. Inspect with `docker compose -f compose.yaml ps` and `docker compose -f compose.yaml logs -f nino-runtime`.
4. Stop with `docker compose -f compose.yaml down`. The named `nino-runtime-data` volume is retained unless explicitly removed.

The container runs as the non-root Node user, drops Linux capabilities, uses a read-only root filesystem, stores its journal in a named volume, and publishes the port only on host loopback. Put a separately managed TLS/authenticated reverse proxy in front only after reviewing the network policy; do not expose the raw port to the public internet.

### systemd

For a Linux host with Node.js 20+, install the repository runtime files under `/opt/nino/runtime/agent`, create a dedicated `nino-runtime` system user, and install `nino-runtime.service` into `/etc/systemd/system/`. Create `/etc/nino-runtime.env` with `NINO_RUNTIME_API_TOKEN` and restrict it to root and the service group (for example mode 0640). Then run `systemctl daemon-reload`, `systemctl enable --now nino-runtime`, and inspect `systemctl status nino-runtime` / `journalctl -u nino-runtime`. The unit uses a private state directory and restarts after process failure.

### Hosting choices and limitations

- Render Background Workers are a possible managed always-on host, but the service requires a paid worker instance and durable storage for state.
- GitHub Actions schedules are useful for periodic maintenance, not a continuously running process.
- Android background execution is subject to OS lifecycle and battery restrictions; this Node worker is not yet embedded as an Android foreground service.
- Docker restart policy and systemd restart-on-failure recover process exits. A failed health check is an alert signal and must be monitored; it does not itself prove the worker is processing tasks or automatically repair every degraded state.
- No cloud service is deployed by this repository change. Actual 24/7 operation requires a host, secret provisioning, durable storage and operator-approved network exposure.

## Bounded in-process worker pool

The command-base worker starts with two concurrent worker lanes by default. Set `NINO_RUNTIME_WORKER_COUNT` to an integer from 1 to 8 to tune concurrency. Each lane claims tasks using a distinct lease owner, renews its own heartbeat, and emits `worker_id` in task lifecycle LOGS. `/v1/status` reports `worker_count`, `active_workers`, and `worker_ids`. File mode still uses one process lock. PostgreSQL mode coordinates multiple Runtime processes/hosts through row locks and fencing tokens; use a unique `NINO_RUNTIME_AGENT_ID` per instance and keep the combined worker/pool count within the database connection budget.

## Runtime self-repair supervisor

The worker starts a local self-repair supervisor after the persistent agent is ready. Every 15 seconds by default it checks queue counts, invokes the existing expired-lease recovery, and restarts an unexpectedly offline in-process agent. Automatic agent restarts are capped at three per five-minute rolling window. Configure with `NINO_RUNTIME_REPAIR_INTERVAL_MS`, `NINO_RUNTIME_REPAIR_MAX_RESTARTS`, and `NINO_RUNTIME_REPAIR_WINDOW_MS`. Structured `runtime.repair.*` events are emitted to the existing runtime log stream. The supervisor never runs task-supplied commands, edits repository files, clears corrupt journals, deletes task history, merges, or deploys. A restart budget exhaustion or corrupt/persistence-failed journal requires operator inspection.

This is in-process recovery only: it cannot revive a host or Node process that has exited. systemd/Docker restart policies remain responsible for process-level restart. The supervisor is activated when the worker is actually deployed and started; repository integration alone does not provision or start a host.

## Recovery and operational boundaries

- File mode validates its state file and records on open; malformed or duplicate records fail closed. The journal has a 64 MiB hard size limit and never silently deletes task history.
- PostgreSQL mode requires the checked-in schema migration to be applied first; it validates the schema version and fails closed if the schema is missing or unsupported. It never applies schema changes at startup.
- A dead process leaves a lock that the next process may reclaim only after verifying the same host and that the recorded PID is no longer alive. A malformed or foreign-host lock requires operator inspection.
- Expired running leases return to the queue until the configured attempt limit; fencing tokens prevent an old worker from completing a task after a newer claim.
- If a durable write fails, the store stops accepting new work until restart rather than continuing with potentially uncommitted in-memory state.
- Retries use bounded exponential backoff. Exhausted tasks enter `failed`; v1 does not silently discard them.
- The worker does not automatically promote code, merge PRs, rewrite branches, or access online providers. When command capability is explicitly enabled, commands execute inside a disposable Docker guest with network disabled, read-only root, task-scoped workspace, non-root UID, dropped capabilities, no-new-privileges, default seccomp, and bounded resources. Docker shares the host kernel and is not a microVM; do not use this backend as a multi-tenant hostile-code boundary.
- Before public network exposure, configure a strong secret, explicit host binding, TLS termination, network restrictions, audit retention, and a reviewed authorization model. The adapter includes bearer authentication, a 32 KiB request limit, a per-IP request cap, no CORS, and loopback binding by default.

## Per-instance Agent Sentinel heartbeat (opt-in)

The worker can publish metadata-only heartbeats to the existing NINO proxy registry. It is disabled unless both trusted host variables are set: `NINO_AGENT_REGISTRY_URL` (HTTPS proxy origin) and `NINO_AGENT_REGISTRY_KEY` (unique secret of at least 32 bytes). The heartbeat uses the same identity as `NINO_RUNTIME_AGENT_ID` (default `nino-runtime-core`); the server registry must provision that exact ID. If only one heartbeat variable is set, startup fails; if neither is set, the worker logs `runtime.agent_registry: unconfigured` and does not claim to be visible.

The reporter automatically declares `api.github.com`, the heartbeat-registry host, and the Browserless host when configured. Optional `NINO_AGENT_EGRESS_HOSTS` adds further destinations; all must match the proxy's per-agent allowlist. Heartbeats are signed with HMAC-SHA256, contain only worker/provider/model labels, the actual registered handler names and declared context/egress classes, and repeat every 30 seconds by default. Never set these secrets in a browser or task payload. The server-side secret registry belongs only in the proxy host's protected environment as `NINO_AGENT_REGISTRY_JSON`.

See [Agent Sentinel policy and API semantics](../../docs/AGENT_SENTINEL.md). The status endpoint distinguishes key-authenticated presence from process attestation. It covers only IDs whose unique keys were explicitly provisioned; it does not automatically enroll app-local LLM providers or external sessions. The Render workspace inspected during this audit did not contain a deployed NINO Runtime Worker, so repository support must not be mistaken for an active heartbeat source.

## Validation

Run:

```sh
node runtime/agent/runtime-agent.test.js
node runtime/agent/postgres-store.test.js
# Optional: set NINO_RUNTIME_TEST_DATABASE_URL to a disposable local nino_runtime_test database first.
node runtime/agent/postgres-store.integration.test.js
node house/test.js
```
