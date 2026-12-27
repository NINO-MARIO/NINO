# NINO Agent Sentinel — identity, heartbeat and capability evidence

This document describes the opt-in per-instance registry served by the existing NINO Claude/Gemini proxy. It is a visibility and admission signal, not proof that an agent's process or model is trustworthy.

## Endpoints

- `POST /v1/agents/heartbeat`: accepts an HMAC-SHA256 signed heartbeat using a unique secret for one configured instance. The heartbeat contains a stable agent ID, provider/model labels, runtime version, self-reported capabilities, context classes and egress hosts.
- `GET /v1/agents/status`: requires a dedicated operator-only `Authorization: Bearer <NINO_AGENT_STATUS_TOKEN>` and returns configured identities, fresh heartbeat state and allowlist status. It never accepts the ordinary model `PROXY_TOKEN` for inventory access and never returns secrets, signatures, nonces, request bodies or IP addresses.

Heartbeat headers are `x-nino-agent-id`, `x-nino-agent-time` (Unix milliseconds), `x-nino-agent-nonce` (random hex), and `x-nino-agent-signature` (hex HMAC-SHA256 of `timestamp + newline + nonce + newline + raw JSON body`). The server enforces a 60-second clock window, rejects replayed nonces for five minutes, and expires heartbeat freshness after 90 seconds. Provider labels and model names must match the instance's configured provider/model allowlists; capabilities, context classes and egress hosts must also remain within that identity's allowlists.

## Server configuration

Set `NINO_AGENT_REGISTRY_JSON` and a separate high-entropy `NINO_AGENT_STATUS_TOKEN` only in the proxy's protected environment settings (for example, Render service `nino-proxy-oregon`). Never reuse `PROXY_TOKEN` as the status token. Do not commit this value, place it in app/browser storage, print it in logs, or paste it into a repository file.

Shape (placeholder only; replace every secret with a separate random value of at least 32 bytes):

```json
{
  "nino-runtime-worker-01": {
    "secret": "REPLACE_WITH_A_UNIQUE_RANDOM_SECRET_AT_LEAST_32_BYTES",
    "provider": "nino-runtime",
    "allowed_models": ["node-task-worker"],
    "allowed_capabilities": ["runtime.health-check", "runtime.logs.status"],
    "allowed_context_classes": ["task-metadata", "untrusted-task-content"],
    "allowed_egress_hosts": []
  }
}
```

Each running instance must have a distinct key. The proxy reloads the registry at process startup; changing the environment value requires the hosting platform's normal redeploy/restart process. Never use the shared `PROXY_TOKEN` as an instance key: that token cannot distinguish agents.

## Runtime worker configuration

The Node runtime worker sends a heartbeat only when all three protected environment variables are present:

- `NINO_AGENT_REGISTRY_URL`: HTTPS origin of the proxy, e.g. `https://nino-proxy-oregon.onrender.com`.
- `NINO_RUNTIME_AGENT_ID`: exact per-instance ID present in the server registry.
- `NINO_AGENT_REGISTRY_KEY`: the matching per-instance secret.

The reporter always declares `api.github.com` (the existing read-only GitHub handler) and the configured heartbeat-registry host as egress destinations; when Browserless is configured, its hostname is also included. Optional `NINO_AGENT_EGRESS_HOSTS` adds further hostnames. The resulting set must match the server-side allowlist; do not omit a destination merely to make the heartbeat pass. `NINO_AGENT_HEARTBEAT_INTERVAL_MS` defaults to 30000 (allowed 10000–300000). If the three required variables are only partly set, the worker fails startup rather than silently pretending to be registered. With none configured, it records `runtime.agent_registry: unconfigured` and continues without claiming visibility.

The reporter sends only metadata. It does not send task text, conversation contents, credentials, provider API keys, memory, or user data.

## Repository-side capability audit

Run `node tools/agent-capability-audit.js` to validate that every registered agent component has existing source paths, matching entries in the evidence source index, at least one targeted regression case, and real test files. The validator also rejects a `passed` case without `tested_sha` plus `evidence_ref`, and rejects a `confirmed` rat label without reproduced evidence and a matching passed case on the same SHA. It does not connect to Render, inspect a device, or discover unconfigured runtime processes.

The full negative-fixture test is `node tools/agent-capability-audit.test.js`; House CI runs it through `house/test.js`.

## Interpretation and limits

- `key_authenticated` means the sender possessed the unique configured key at heartbeat time. It does **not** attest the host process, binary, source revision, provider session, or honesty of reported fields.
- `within_configured_allowlist_self_report` means the reported capabilities/egress are a subset of the configured allowlist. It is not a successful live capability probe.
- Registry scope is `configured_per_instance_keys_only`; `inventory_complete` is always false. Unknown/unconfigured instances are invisible. No heartbeat is not proof of safety or malice.
- The in-memory registry resets after proxy restart and becomes unknown until fresh signed heartbeats arrive.
- A suspected boundary violation requires a reproducible denied/unauthorized action plus independently verified runtime identity, impact and revision-bound evidence before it may be labelled confirmed.
- User-configured browser LLM providers, local models, external Claude sessions and delegate instances are not automatically enrolled by this server-side worker reporter. Each must be provisioned with its own protected per-instance key and an appropriate reporter/adapter before it can appear in the registry.
- No per-instance registry keys have been provisioned by this code change. Until protected server/runtime configuration is supplied, the production status endpoint will honestly report `unknown / unconfigured`.

## Spam and gambling content

`js/spam-guard.js` runs before external/local search results are formatted into model context, and the research pipeline rechecks merged sources. Quarantined records retain only provider label, category, score and indicator families, not the target URL. A single keyword is never enough; anti-gambling prevention, treatment, legal, news and research material is preserved unless independent commercial-funnel signals are also present.
