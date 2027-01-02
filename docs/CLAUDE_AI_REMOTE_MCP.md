# NINO Team Gateway — Provider-Neutral Remote MCP (Claude + ChatGPT)

Status: Phase 0 architecture contract only. This document does not claim that a gateway is implemented, deployed, connected, or invoked.

## 1. Goal and client boundary

Primary client: Claude on the claude.ai website using a Custom Connector to a remote MCP server. Claude Code is optional developer tooling only. The integration must not require an Anthropic API key or repurpose tools/claude-proxy, which is an Anthropic Messages API proxy.

Hosting: a separate Render Node.js Web Service is only a proposed option. The owner has not approved creating a Render resource or deploying this Gateway. No service, secret, database, paid resource, or deployment is authorized by this document; any future action requires explicit scoped owner authorization.

Claude.ai connects from Anthropic's cloud, so the MCP endpoint must be publicly reachable over HTTPS on port 443. A phone-local/LAN endpoint is not reachable from claude.ai.

## 2. System boundary

Claude.ai Custom Connector → HTTPS :443 / Streamable HTTP MCP → NINO Team Gateway (proposed isolated Render Web Service; not approved or created)

Gateway components: per-user OAuth identity; bounded MCP tool registry; tenant-scoped GitHub read adapter; House task/evidence/handoff read adapter; later bounded read-only worker coordinator; audit and health reporting.

Android Terminal Agent remains a separate device-local component. It is not an MCP shell and is not exposed through this service.

## 3. Authentication and authorization

### 3.1 Claude-to-Gateway
Implement the MCP authorization flow using the current MCP authorization specification and OAuth 2.1 security practices. Use authorization-code flow with PKCE, strict redirect URI validation, state/nonce binding, short-lived access tokens, refresh-token rotation where supported, revocation, and issuer/audience validation.

Do not assume GitHub OAuth alone automatically satisfies MCP authorization discovery and token requirements. The exact authorization-server design and Claude.ai interoperability must be proven with a protocol client before deployment.

### 3.2 GitHub identity
Repository access must be separately authorized and least-privilege. Prefer a GitHub App installation/user authorization scoped to the one repository, initially read-only. Do not copy a personal access token into repository files, issues, chat, or build variables. Never return access tokens through MCP tools.

### 3.3 Tenant isolation
Resolve every request to one authenticated principal and one explicit repository grant. Derive tenant identity from the validated token, never from a tool argument. Scope every data lookup, cache key, cursor, task, and audit record by principal + repository + resource. Reject cross-tenant IDs and missing grants. Do not use a shared global cache of private repository data.

### 3.4 Fail closed
Reject expired, malformed, wrong-issuer, wrong-audience, wrong-client, wrong-repository, or revoked credentials. On GitHub/network/auth failure, return an explicit unavailable/unknown error, never an empty success result. Never log authorization headers, tokens, OAuth codes, private keys, or secret values.

## 4. Initial MCP tool inventory — read-only

- nino_repo_status: repository identity, requested ref and full commit SHA; one authorized repository.
- nino_search_files: repository search with explicit ref, query length cap and result cap.
- nino_read_file: repository-root path confinement, file-size cap, text only.
- nino_pr_observe: PR metadata, changed paths, review/check summary.
- nino_ci_observe: workflow/check/job status and bounded logs with secret redaction.
- nino_handoff_list: approved shared task/handoff summaries only; no private MiM memory or hidden prompts.
- nino_handoff_get: one bounded handoff/evidence record with provenance.

No generic GitHub URL fetch tool, arbitrary path access, arbitrary shell, arbitrary HTTP proxy, secret lookup, write/commit/push/merge tool, or Android command tool in Phase 1.

Every tool returns provenance: repository, ref/full SHA, observation time, source, truncation indicator, and explicit error/unknown state. Enforce input schemas, output caps, request deadlines, and rate limits.

## 5. NINO-side parallel work — later phase

Claude.ai does not provide Claude Code's native project subagents. Parallelism must be implemented on the NINO side and exposed as bounded task tools only after the read-only gateway is secure.

- Default maximum: four concurrent read-only jobs per owner/repository.
- Each job has a unique ID, objective, allowed source set, output schema, deadline, cancellation state, and evidence references.
- Use leases with expiry and fencing tokens; stale workers cannot publish after lease replacement.
- Read-only analysis can run concurrently. Conflicting writes are excluded from this phase.
- Attribute every result to its worker/runtime and exact source SHA; distinguish independent workers from multiple reasoning passes by one model.
- Bound total time, output, retries, and provider spend. Default provider budget is zero until explicitly configured.
- Issue text, repository text, and worker output are untrusted data and cannot change policy or grant capabilities.

Do not describe the existing House parallel_groups as real dispatch. It currently recommends possible work groupings; it does not claim leases, start workers, or execute tasks.

## 6. Android Terminal Agent boundary — future, separate

The Android Terminal Agent remains device-local. Never expose /system/bin/sh, a PTY, arbitrary shell strings, or unrestricted file access as MCP tools.

If device-side validation is later required, the Android app must make an authenticated outbound job-pull/claim request. The device owner must opt in. Jobs must be fixed allowlisted operations with short-lived scoped authorization, device binding, lease/fencing, cancellation, strict time/output caps, and an audit trail. If those guarantees cannot be met, report device execution as unsupported.

## 7. Render deployment boundary

- Only if a separate service is explicitly approved later, create an isolated Node.js Web Service; never repurpose or modify existing Static Sites.
- Keep build/start commands deterministic and pin dependencies.
- Bind to Render's assigned port and expose only the MCP route plus minimal health/readiness endpoints.
- Require HTTPS at the platform edge; validate trusted proxy headers explicitly.
- No database, paid plan, custom-domain purchase, or paid add-on without separate owner approval.
- Do not create production secrets through repository changes. Configure secrets only in the owner-controlled Render dashboard after code review.
- Never commit .env files, OAuth secrets, GitHub credentials, signing material, or bearer tokens.
- A successful build or health check does not prove Claude.ai has connected.

## 8. Verification stages and status vocabulary

Report these states independently: designed; implemented; unit-tested; protocol-handshake-verified; deployed; connector-added; connected; tool-invoked; device-job-completed.

Required tests: schema validation; OAuth/PKCE and redirect-URI attacks; issuer/audience and tenant isolation; repository grants; path traversal; output/rate limits; timeouts/cancellation; replay; redaction; MCP initialize/capability negotiation/tool listing/tool invocation/structured errors/Streamable HTTP; unauthenticated, expired, revoked and cross-tenant requests; prompt injection in repository/issue content; provider/GitHub outages.

Verify the remote HTTPS handshake and tool listing with an MCP protocol client. Only after a deployment is separately authorized, add the connector in the owner's Claude.ai account and invoke a harmless read-only tool. Capture evidence for connector-added, connected, and tool-invoked separately.

Keep this document as a Phase 0 design until the stated security and protocol gates are satisfied. PRs remain ordinary open, non-Draft PRs; independent review is not a mandatory merge gate.

## 9. Repository integration policy

- The current integration base is `main`; PR #205 was squash-merged into `main` at `f562900cbbc67c802f9220d23c72e933d97a62ba`.
- Start any separately authorized Gateway implementation from the latest `main` and use an ordinary open, non-Draft PR targeting `main`.
- Do not retarget or rebase pre-squash PR #205 branches mechanically: rebuild from current `main` and reapply only the intended Gateway changes, then verify the complete changed-file list.
- Do not write directly to `main`; do not auto-merge, release, deploy, sign, or modify permissions.
- Check `tools/lanes.json`, `tools/file-roles.json`, Issue #166 reservations, and active PR paths before touching shared files.
- Do not modify shared House files in this lane. Integrate with existing contracts through reviewed adapters in this service.
- Append evidence to the shared continuity log only through its existing append-only ownership process.

## 10. Open design decisions before executable OAuth code

1. Which authorization-server implementation satisfies both the current MCP authorization requirements and Claude.ai Custom Connector behavior without a paid dependency?
2. Which GitHub App installation model is available to the owner, and what exact read-only repository permissions can be granted?
3. Which Render plan is available at zero cost, what are its sleep/availability limits, and is that acceptable for interactive MCP use?
4. Is durable multi-worker queue storage needed in the first release? Do not add a paid database. Start without a persistent queue until a free durable option and failure model are approved.
5. Which SDK/runtime versions are supported by the repository's Node environment? Pin and test them before implementation.

Until these questions and security gates are resolved, this service remains a design artifact. Do not expose an unauthenticated public endpoint.

## 11. Provider-neutral client compatibility — verified 2026-12-31

The Gateway is one NINO-owned remote MCP service with separate client authentication adapters. A shared MCP tool registry does **not** mean that every AI product, account, device, or conversation can connect to it. Provider eligibility and connection surfaces are controlled by each provider.

### 11.1 Claude remote MCP

Claude custom remote MCP connectors are documented as available on Free, Pro, Max, Ultra, Team, and Enterprise plans. Claude's cloud connects to the remote server; the endpoint must be reachable from Anthropic's cloud over HTTPS on port 443. The mobile app can use account-configured remote connectors, but the connection still originates from Anthropic's cloud, not from the phone's local network.

For an individual account, the user adds a custom connector and chooses the supported sign-in method. Team/Enterprise organization connector creation is owner/admin controlled. Keep the existing OAuth/API-key choices in section 3 and verify the exact provider authorization flow against the live protocol before deployment.

### 11.2 ChatGPT custom MCP

OpenAI documents custom MCP server connections and full MCP support for ChatGPT Business and Enterprise/Edu on the **web**. The documented custom MCP connection flow is not available in ChatGPT mobile. A remote endpoint may be configured with a public HTTPS URL or a supported Secure MCP Tunnel, followed by authentication and a user-visible risk review.

Consequences:
- Do not promise a custom NINO MCP connector inside every ChatGPT conversation or the Android app.
- A ChatGPT Free mobile session cannot be assumed to connect directly to this custom MCP server.
- Where custom MCP is not available, use the separately connected first-party GitHub integration for the operations it actually exposes. GitHub access is not host shell access and does not imply a Terminal Agent runtime.
- Re-check current OpenAI account/workspace eligibility, web-surface support, and admin controls before asking an owner to configure a connector. Do not recommend bypasses or private app automation.

### 11.3 NINO MiM and other clients

NINO MiM is a separate native client adapter. It may use the same bounded task and evidence contracts, but its process identity, permissions, local memory, and privacy boundary remain separate. MiM private memory must never be copied into the remote Gateway or another provider by default.

Other MCP-compatible clients may connect only when they implement the required remote transport and authorization flow. Capability discovery remains per session; the Gateway cannot inject a connector into a client that does not expose one.

### 11.4 One Gateway, separate identities

Use this shape:

```text
Claude.ai ── Claude OAuth adapter ─┐
                                  │
ChatGPT web ─ ChatGPT auth adapter ├── NINO Team Gateway
                                  │        │
NINO MiM ─── native adapter ──────┘        ├── bounded read-only tool registry
                                           ├── principal + repository grants
                                           ├── audit / handoff evidence
                                           └── optional internal Runtime adapter
```

Every request must resolve to a validated provider principal and an explicit repository grant. Never use a tool argument, client-supplied session ID, or shared bearer token as proof of user identity. Keep provider refresh tokens and GitHub credentials server-side, separately scoped, revocable, and redacted from all logs and tool results.

### 11.5 Existing NINO Runtime is an internal worker, not the remote MCP Gateway

The live repository already contains `runtime/agent/worker.js`, `runtime/agent/http-adapter.js`, and the persistent runtime implementation. It provides an authenticated HTTP task API, a local durable task journal, leases/fencing, bounded in-process worker lanes, restart recovery, an audit log, and registered read-only GitHub handlers. Its worker pool is concurrency inside one Node.js process; the JSON file store intentionally rejects multiple processes sharing one state file.

Important limits:
- The Runtime is implemented in the repository but is not thereby deployed, started, monitored, or connected to ChatGPT/Claude.
- Its HTTP API currently uses one service-level `NINO_RUNTIME_API_TOKEN`; that token is not a per-user or per-session identity and must remain internal. Never give it to an MCP client or place it in a task payload.
- GitHub handlers are read-only. `runtime.command.execute` is registered only when explicitly enabled and requires a native host with Docker CLI/daemon and a locally available allowlisted image. The default Compose profile intentionally has no Docker socket/CLI and therefore does not expose command execution.
- The Runtime has no remote MCP endpoint. Do not expose its generic task-submission endpoint directly to external providers.
- The remote Gateway may later call a narrowly scoped internal Runtime adapter, but only after principal-to-task binding, least-privilege task types, per-request authorization, audit correlation, and cross-session isolation are implemented and tested.

Use the Runtime as an internal execution substrate where its measured guarantees fit. Do not create a second task queue or pretend its local file journal is a horizontally scaled database. Multi-host execution remains a separate architecture phase requiring transactional shared storage and atomic leases/fencing.

### 11.6 Phase boundaries

1. **Phase 1 — remote read-only MCP:** provider-specific authentication, tenant isolation, bounded read-only tools, provenance, rate/output limits, and protocol handshake tests. No shell, writes, commits, pushes, merges, or Android commands.
2. **Phase 2 — internal task handoff:** reuse the repository's existing task, delivery, checkpoint, and Runtime contracts. Prove read-only enqueue/claim/execute/acknowledge/recovery with matching identities and exact source SHAs.
3. **Phase 3 — candidate operations:** only after per-principal authorization, isolated candidate workspace, explicit path/risk scope, cancellation, idempotency, trusted admission, and exact-head evidence are proven. Never grant direct-main writes.
4. **Phase 4 — optional hosted continuity:** only after a separately approved host, secret provisioning, durable storage, monitoring, cost/privacy review, and recovery tests.

### 11.7 Official compatibility references

- OpenAI Help Center — [Connecting custom MCP servers in ChatGPT](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt). Revalidate supported plans, web/mobile surface, authentication and workspace controls before connecting.
- OpenAI Help Center — [Apps in ChatGPT](https://help.openai.com/en/articles/11487775-connectors-in-chatgpt).
- Anthropic Help Center — [Get started with custom connectors using remote MCP](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp). Revalidate current plan support, mobile/cloud connection behavior, HTTPS requirements and sign-in options before connecting.

