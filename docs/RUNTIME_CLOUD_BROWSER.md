# NINO Cloud Browser Runtime (optional)

## Purpose

This adds an opt-in self-hosted headless Chromium service beside the existing persistent Runtime. Browserless runs in a separate container, so browser processes do not consume the Runtime Node process's memory or event loop.

The selected backend is the open-source Browserless Chromium image, pinned to `v2.67.0`. Its documented agent WebSocket supports browser navigation, snapshots, clicks, typing, screenshots and tab operations. NINO does not copy Claude's private implementation.

## What is implemented in this PR

- A separate Compose override, `compose.cloud-browser.yaml`, for the optional `nino-browserless` service. The default Runtime Compose file does not parse or start Browserless; when the override is enabled, Runtime waits for Browserless health before starting.
- A required operator-supplied `NINO_BROWSERLESS_TOKEN`; the browser service is not published on a host port.
- Conservative resource profile: 2 CPU, 4 GiB memory cap, 2 GiB memory reservation, 2 GiB shared memory, and a 256-process limit.
- One concurrent browser session, two queued requests and a five-minute session timeout by default. Operators can tune the three `NINO_BROWSERLESS_*` settings only alongside corresponding host capacity.
- Browserless overload protection: reject new sessions when CPU or memory reaches 80%.
- A health check against the authenticated `/pressure` endpoint, bounded container log rotation, disabled CORS, URL-encoded GET API mode and file-protocol navigation. `ALLOW_GET=false` is explicit even though it is Browserless’ secure default; it disables the alternate GET-with-JSON-body API form, not ordinary GET health probes.
- Optional Runtime handlers for liveness, capabilities and a bounded Browserless Agent WebSocket session broker, registered only when both `NINO_RUNTIME_BROWSERLESS_URL` and `NINO_RUNTIME_BROWSERLESS_TOKEN` are configured.
- The broker supports owner-bound open, command, close and status tasks; enforces one session by default, a bounded session lifetime, command timeouts, response-size limits and shutdown cleanup.
- The broker currently permits only read-only `version`, `browser`, `capabilities`, `snapshot` and `getTabs` commands. Navigation, clicks, typing, uploads and downloads remain unavailable until a separately reviewed URL/SSRF and action-approval layer is implemented.
- Bounded, read-only Runtime probes for the fixed `/active` liveness endpoint and `/chromium/agent/capabilities` contract. The capability probe validates the v1 route, limits the response to 16 KiB, reports only known available capability groups, and never returns or logs the token.

## Native Runtime LOGS

The Runtime now includes its own Node.js audit journal at `NINO_RUNTIME_LOG_PATH` (default: the state file path plus `.logs.jsonl`). It does not require an external logging SaaS, database or npm package.

- Records lifecycle events as JSON Lines with a monotonically increasing sequence and a SHA-256 hash chain.
- Verifies the existing chain before accepting new events after restart; malformed or modified history causes startup to fail rather than silently continuing.
- Applies a strict field allowlist and bounded string/array sizes. Tokens, credentials, task payloads, prompts, page content and arbitrary URLs are not copied into audit records.
- Provides authenticated read-only Runtime task handlers `runtime.logs.status` and `runtime.logs.query`; query responses are limited to the latest 1–100 records.
- Bounds the journal to 16 MiB and 50,000 records by default. It does not silently rotate or discard evidence; reaching capacity requires an explicit operator maintenance procedure.
- Uses the existing single-process Runtime storage ownership model. It is tamper-evident, not a cryptographic proof against an administrator who can rewrite the whole file and recompute the chain; protect the host filesystem and back up the log separately when stronger assurance is required.

The hash chain detects accidental edits and partial corruption, but it is not a replacement for remote immutable storage, signed checkpoints or a security operations platform. Those can be added later as optional export adapters while keeping the native journal authoritative.

## Enable on an operator-controlled Docker host

1. Copy `.env.example` to `.env`. Replace the Runtime API placeholder with a unique secret of at least 32 random bytes.
2. For Browserless, set `NINO_BROWSERLESS_TOKEN` to a separate unique secret and set `NINO_RUNTIME_BROWSERLESS_URL=http://nino-browserless:3000`. Keep both secrets private; never commit them or put them in task payloads.
3. Start the Runtime and Browserless together with `docker compose -f compose.yaml -f compose.cloud-browser.yaml --profile cloud-browser up -d --build`. The override makes Runtime wait until Browserless passes its authenticated pressure health check.
4. Verify readiness with `docker compose -f compose.yaml -f compose.cloud-browser.yaml --profile cloud-browser ps` and the Runtime task handlers `runtime.cloud-browser.health` and `runtime.cloud-browser.capabilities`.
5. Check both containers with `docker compose -f compose.yaml -f compose.cloud-browser.yaml ps` and inspect `docker compose -f compose.yaml -f compose.cloud-browser.yaml logs -f nino-browserless`.

The normal Runtime remains independently startable without Browserless credentials. The optional browser container has no published host port; it is reachable only by containers on the shared Compose network. Do not expose it through a public reverse proxy without a separate authentication, TLS, network-egress and authorization review.

Runtime container image now uses Node.js 22 LTS, which supplies the built-in WebSocket client used by the broker; no additional npm dependency is introduced. The image build context is the repository root so the trusted Runtime Policy Engine and Sandbox Provider modules are included alongside the worker code.

The session broker defaults to one active session and a four-minute TTL, shorter than the Browserless five-minute server cap. Session IDs are random, bound to the opening owner ID and never written to LOGS. Only the opening owner can issue read-only commands or close that session. The broker closes sessions on expiry and Runtime shutdown. Lifecycle audit events (open, read-only command request, close and expiry) flow to Runtime stdout/LOGS without session tokens, page content or session IDs. Runtime and Browserless Compose logs both use bounded 10 MiB × 3-file rotation.

## Performance and capacity

The defaults deliberately begin at one concurrent browser session because Chromium can consume substantial memory. Browserless documentation recommends matching concurrency to CPU/RAM, providing 2 GiB shared memory, and enabling pre-request health checks. NINO therefore caps the container at 2 CPU and 4 GiB RAM, reserves 2 GiB, sets `shm_size: 2gb`, and rejects new sessions at 80% CPU or memory pressure.

Increase `NINO_BROWSERLESS_CONCURRENT` only after raising the host/container resource allocation and observing pressure, queue depth and session duration. Increasing concurrency alone can cause memory pressure or OOM termination. The five-minute timeout bounds abandoned sessions; the two-slot queue absorbs small bursts without allowing unbounded backlog. Browserless pressure checks reject new sessions when thresholds are crossed; they do not stop already-running sessions, so an oversized active session can still hit the container memory ceiling. Browser data and downloads remain ephemeral; the metrics/pressure endpoint and bounded container logs are operational diagnostics, not durable user-file storage.

## Important scope boundary

This is a self-hosted headless Chromium service, not yet a complete interactive Linux desktop, not a deployed hosted cloud computer, and not an Android app feature. The PR now opens and manages owner-bound Browserless Agent WebSocket sessions and exposes a deliberately read-only command subset through Runtime. It does not yet provide navigation, interactive page controls or a streamed viewport in NINO's UI. That next stage needs a reviewed navigation/action layer with URL/SSRF protections, explicit approvals for clicks and downloads, isolated browser contexts, artifact limits and a streamed viewport. The current broker deliberately keeps navigation and page-changing actions out until those controls are implemented.

The open-source Browserless image is distributed under SSPL-1.0. Review license compatibility before bundling or using it as part of a proprietary/closed-source commercial product; free self-hosting does not mean every distribution model is automatically permitted.\n\nThe browser container can access external websites when enabled. Browserless `ALLOW_GET=false` disables the optional GET API form that places JSON request bodies in the URL; it does not disable GET health endpoints such as `/active` and `/pressure`. `ALLOW_FILE_PROTOCOL=false` remains explicit. These settings reduce the service API surface but do not restrict the destinations a Chromium page can navigate to. See the [Browserless configuration reference](https://docs.browserless.io/enterprise/docker/config) and [open-source Docker deployment guide](https://docs.browserless.io/enterprise/open-source). Treat pages and downloaded files as untrusted input. Do not use it to submit credentials or perform irreversible actions without an explicit owner-approved workflow. The Browserless token is a service credential and must remain in the host environment.

## Cost and deployment limits

The service is disabled by default and adds no hosted account, paid cloud runtime, npm dependency, or default resource use. Enabling it requires an operator-controlled Docker host with at least the allocated capacity; it cannot run persistently on the user's phone merely because the files are in the repository.

## Verification

Run:

```sh
node runtime/agent/cloud-browser-provider.test.js
node runtime/agent/browserless-session-broker.test.js
node runtime/agent/deployment.test.js
node house/test.js
```

The offline tests validate the adapter and deployment contract. They do not pull the image, start a browser, prove real website interaction, or prove 24/7 hosting.
