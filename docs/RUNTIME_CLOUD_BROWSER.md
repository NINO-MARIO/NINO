# NINO Cloud Browser Runtime (optional)

## Purpose

This adds an opt-in self-hosted headless Chromium service beside the existing persistent Runtime. A browser can run in its own container instead of consuming resources in the Runtime process.

The selected backend is the open-source Browserless Chromium image, pinned to `v2.67.0`. Its documented agent WebSocket supports browser navigation, snapshots, clicks, typing, screenshots and tab operations. Browserless also provides a built-in debugger surface. NINO does not copy Claude's private implementation.

## What is implemented in this PR

- An optional Compose service named `nino-browserless`, activated only by the `cloud-browser` profile.
- A required operator-supplied `NINO_BROWSERLESS_TOKEN`; the browser service is not published on a host port.
- Bounded service configuration: two concurrent sessions, four queued requests and a 15-minute session timeout.
- An optional Runtime handler, `runtime.cloud-browser.health`, registered only when both `NINO_RUNTIME_BROWSERLESS_URL` and `NINO_RUNTIME_BROWSERLESS_TOKEN` are configured.
- A bounded health adapter that calls only the fixed `/active` endpoint, requires HTTP 204, and never returns or logs the token.
- Offline tests for URL validation, authentication, timeout bounds, response handling and secret redaction.

## Enable on an operator-controlled Docker host

1. Set a unique secret of at least 24 characters as `NINO_BROWSERLESS_TOKEN` in the host's protected environment. Do not commit it to Git, paste it into task payloads, or put it in browser storage.
2. Set `NINO_RUNTIME_BROWSERLESS_URL=http://nino-browserless:3000`.
3. Enable the optional profile with `docker compose -f runtime/agent/compose.yaml --profile cloud-browser up -d`.
4. Check container status and Runtime logs. The Runtime health task is available only when both endpoint and token are configured.

The existing default Runtime profile is unchanged. The optional browser container has no published host port; it is reachable by services on the same Compose network. Do not expose it through a public reverse proxy without a separate authentication, TLS, network-egress and authorization review.

## Important scope boundary

This is a self-hosted headless Chromium service, not yet a complete interactive Linux desktop, not a deployed hosted cloud computer, and not an Android app feature. The PR wires health evidence into Runtime but does not yet expose the Browserless agent WebSocket as a general task capability or build a streamed viewport in NINO's UI. That next stage needs a dedicated session broker with per-session ownership, explicit approvals for navigation and downloads, URL/SSRF protections, isolated browser contexts, artifact limits, cleanup, audit events and a reviewed WebSocket protocol adapter.

The browser container can access external websites when enabled. Treat pages and downloaded files as untrusted input. Do not use it to submit credentials or perform irreversible actions without an explicit owner-approved workflow. The Browserless token is a service credential and must remain in the host environment.

## Resource and cost posture

The service is disabled by default and adds no hosted account, paid cloud runtime, npm dependency, or default resource use. Enabling it requires a Docker host and enough memory for Chromium; the Compose profile reserves 2 GiB shared memory for browser stability. It cannot run persistently on the user's phone merely because the files are in the repository.

## Verification

Run:

```sh
node runtime/agent/cloud-browser-provider.test.js
node runtime/agent/deployment.test.js
node house/test.js
```

The offline tests validate the adapter and deployment contract. They do not pull the image, start a browser, prove real website interaction, or prove 24/7 hosting.
