# NINO Team Gateway — Claude.ai Remote MCP

Status: Phase 0 architecture contract only. This document does not claim that a gateway is implemented, deployed, connected, or invoked.

## 1. Goal and client boundary

Primary client: Claude on the claude.ai website using a Custom Connector to a remote MCP server. Claude Code is optional developer tooling only. The integration must not require an Anthropic API key or repurpose tools/claude-proxy, which is an Anthropic Messages API proxy.

Hosting: the owner approved a separate Render Node.js Web Service. This does not authorize production deployment, paid resources, databases, secret creation, or changes to the two existing Render Static Sites. Creating the Render resource and configuring dashboard secrets remain separate owner-controlled steps.

Claude.ai connects from Anthropic's cloud, so the MCP endpoint must be publicly reachable over HTTPS on port 443. A phone-local/LAN endpoint is not reachable from claude.ai.

## 2. System boundary

Claude.ai Custom Connector → HTTPS :443 / Streamable HTTP MCP → NINO Team Gateway (separate Render Web Service)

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

- Add a new isolated Node.js Web Service; do not repurpose or modify existing Static Sites.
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

Keep the PR Draft until exact-head CI, security review, and independent review pass.

## 9. Repository integration policy

- The current integration base is `main`; PR #205 was squash-merged into `main` at `f562900cbbc67c802f9220d23c72e933d97a62ba`.
- Start new Gateway feature branches from the latest `main` and keep this work in a Draft PR targeting `main`.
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