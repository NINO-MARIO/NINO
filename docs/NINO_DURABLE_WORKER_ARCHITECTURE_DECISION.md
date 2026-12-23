# ADR: NINO Durable Background Worker

- **Status:** Proposed architecture decision; implementation and deployment are not yet verified.
- **Date:** 2026-12-23
- **Owner:** NINO repository owner
- **Related:** Issue #359, PRs #350 and #358, `docs/NINO_AUTONOMOUS_CANDIDATE_LOOP.md`, `docs/WORKER_COORDINATION_V1.md`, `docs/NINO_DOT_AGENT_INTEGRATION.md`

## Context

The repository already contains a Terminal Agent UI and adapters, candidate workspaces, a bounded candidate/admission loop, orchestrator checkpoint work, House task/delivery contracts, and GitHub Actions CI. These parts do not yet prove a persistent worker that can accept a task, survive the submitting ChatGPT turn or Android Activity ending, and later complete it with durable evidence.

The creator's operating constraints are first-class requirements: mobile-first, no coding requirement, no paid infrastructure budget, no team, and minimal manual operation. The system must not depend on keeping ChatGPT open. A ChatGPT GitHub connector call is an interactive tool action, not a background daemon; GitHub Actions cannot inherit ChatGPT's private tools, session, model, or hidden state.

## Decision

### Primary execution owner: GitHub Actions as a bounded server-side worker

Use standard GitHub-hosted Actions runners in this public repository as the first background execution owner. A run is an ephemeral worker invocation, not a continuously running 24/7 process. Use `schedule`, `workflow_dispatch`, and narrowly validated repository events to wake the worker. Preserve existing CI and Terminal Agent candidate-admission workflows; do not replace them.

Why this is the best first fit:
- The repository is public. GitHub documents standard hosted runner use in public repositories as free.
- No phone uptime, battery, foreground notification, local shell process, or ChatGPT session is required for a scheduled run.
- Existing GitHub Actions, exact-SHA checks, artifact handling, and trusted workflows can be reused.
- It avoids introducing a paid Render service or a new always-on server.

Known limitations:
- Scheduled runs are best-effort, can be delayed or dropped under load, and only run from the default branch.
- Public-repository schedules can be disabled after 60 days without repository activity.
- Each run ends when its job finishes or reaches its timeout. This is not an always-on daemon and cannot guarantee immediate execution.
- Actions minutes are free for standard runners in public repositories; this decision must be revisited if repository visibility or GitHub pricing/terms change.

### Android NINO: mobile control plane, not a competing worker queue

Reuse the existing NINO app and native bridge for task submission, status display, approval prompts, and notifications when the app is available. Do not create a second independent Android task queue in parallel with the server queue.

WorkManager/Room and a user-visible foreground service remain a possible future local execution adapter for tasks that genuinely require device resources or local models. It is not the primary repository worker because it depends on the device being powered, connected, and allowed to run background work; long-running execution must remain user-visible and respect Android lifecycle constraints.

### ChatGPT: interactive engineering supervisor, not the worker runtime

Continue using the connected ChatGPT GitHub tools when a ChatGPT session is active for discovery, analysis, code changes, PR work, and review. Do not pretend a GitHub Actions job can call those tools or continue the ChatGPT conversation after the turn ends.

ChatGPT Work or other ChatGPT product experiences may assist with user-directed work when available, but must not be treated as a repository-owned 24/7 service or a guaranteed unattended scheduler.

## Task queue and durable state

### Existing House transport audit

The existing House components were inspected before choosing a store:
- `house/conversation-bus.js` provides pure envelope, cursor, checkpoint, and delivery-state validation. It does not fetch GitHub messages, inject a live model session, or run a receiver.
- `house/delivery-store.js` provides a local filesystem append-only hash-chained ledger with fsync and a local lock. It is durable for one local runtime, not a shared cross-run store for ephemeral GitHub-hosted runners.
- `docs/CONVERSATION_BUS.md` identifies GitHub Issue #204 as the shared transport, but the live GitHub API now returns HTTP 410 ("This issue was deleted"). It is not an available transport and must not be assumed to exist.
- `docs/WORKER_COORDINATION_V1.md` is explicitly analysis-only; it does not claim task claims, leases, dispatch, or state mutation.

Therefore, the first server-side vertical slice will use one GitHub Issue per authorized task as the durable remote task record, with append-only machine-readable lifecycle receipts in comments and labels only as a derived status index. It will not revive the deleted #204 transport, add another local queue, or claim the local delivery store is cloud-persistent. A later migration to a dedicated durable store requires evidence that it materially improves the design and a migration plan.

Use the existing GitHub Issues surface as the durable task ledger for the first vertical slice, unless an existing House task store can be proven to provide the same durable cross-run contract without creating a second source of truth.

A task is data, never executable instructions. The worker must:
- Accept only a versioned, schema-validated task envelope with stable task ID and idempotency key.
- Verify the authenticated actor against the repository owner's immutable GitHub user ID (currently owner account ID 283707652) and require an explicit approval reference for any write-capable task.
- Treat issue titles, bodies, comments, PR descriptions, branch names, and artifacts as untrusted data. Never execute shell text or scripts supplied in those fields.
- Use a single serialized queue claimant initially. Do not claim that issue labels alone provide atomic compare-and-swap; use a single active worker/concurrency boundary and re-read state before each transition.
- Store append-only lifecycle receipts/checkpoints in the canonical task record, with task ID, run ID, timestamp, state, exact base/head SHA where applicable, and evidence URLs. Never store tokens, API keys, private memory, raw chat transcripts, or hidden reasoning.
- Use leases with expiry and monotonically increasing fencing tokens before parallel claims are introduced. Unknown external side effects require reconciliation, never blind replay.
- Keep the first worker read-only. Do not grant shell execution, file writes, commit, PR creation, merge, release, deployment, or permission changes until the enqueue-to-complete lifecycle is proven end-to-end and each capability is separately admitted.

Required lifecycle:
`queued → leased → running → checkpointed → completed | blocked | failed | cancelled`

Delivery receipts must prove:
`posted → fetched → injected → acknowledged → completed`

A protocol-only unit test is not enough; a real integration test must prove the receiver path.

## Intelligence provider strategy

Do not create a new foundation model from scratch and do not require a paid API key.

- Build a provider-neutral adapter boundary only after the deterministic worker lifecycle is working.
- Default operation must remain useful without an LLM: queue validation, repository health checks, exact-SHA CI inspection, checkpointing, task deduplication, evidence collection, and handoff reports.
- LLM-assisted planning or code generation is optional and must fail closed when no supported provider is configured.
- GitHub Models must not be selected: GitHub's current documentation says the service was retired on 2026-07-30.
- Do not assume GitHub Copilot, ChatGPT subscriptions, or a ChatGPT connector provides a public inference API to GitHub Actions.
- Any future provider requires a verified current free-tier/price/rate-limit review, explicit owner setup, secret isolation, data-handling review, bounded token/time budgets, and a provider health test. No secret is committed to the repository.
- A local Android model can be an optional provider when device capability is measured, but it cannot be represented as an independent cloud worker when the device is off.

## Security and promotion boundaries

- Use least-privilege workflow permissions, pinned third-party actions, timeouts, concurrency controls, and trusted code from the default branch.
- Never run untrusted issue/PR code in a privileged context.
- Do not allow the worker to edit its own policies, admission gates, required checks, protected path lists, workflow permissions, secrets, or branch protections.
- Keep direct writes to `main`, auto-merge, release, signing, OTA/APK publication, and production deployment disabled unless existing policy independently authorizes the exact action.
- A worker may create a candidate only through the existing candidate workspace and trusted admission pipeline after the read-only lifecycle is accepted.
- Preserve all existing capabilities and tests; add regression coverage instead of replacing existing gates.

## Implementation sequence

1. **Architecture record (this document):** choose one execution owner and state its limits.
2. **Read-only vertical slice:** enqueue → lease → checkpoint → receiver acknowledgement → complete; persist receipts and prove restart/re-delivery behavior.
3. **Operational trigger:** add a low-frequency scheduled wake-up plus manual dispatch only after step 2 tests pass. Prefer a non-top-of-hour local 08:13 Asia/Bangkok schedule to reduce known load contention; schedule remains best-effort.
4. **Read-only repository worker:** consume only owner-authorized, explicitly scoped tasks; inspect repo and exact-head CI; publish evidence and resumable handoff.
5. **Candidate coding capability:** integrate existing Terminal Agent candidate workspace and admission gates, starting with reversible low-risk tasks. Add bounded repair only after failure evidence is fetched.
6. **Optional LLM provider:** add a provider only after current free-tier, privacy, and reliability validation; keep deterministic fallback.
7. **Promotion:** consider PR creation/merge only after end-to-end tests, owner authorization, exact-SHA checks, and existing Merge Guard requirements are satisfied.

## Acceptance and observability

Do not label the system "always on", "autonomous coding", or "deployed" until the corresponding behavior is demonstrated. Report separately:
- designed / implemented / integrated / tested / verified / deployed;
- last successful scheduled run and exact source SHA;
- queue depth, oldest task age, lease expiry, retries, blocked tasks, and cancellation status;
- receiver lifecycle evidence;
- provider status and cost (or explicitly "no provider configured");
- workflow run links and exact check conclusions.

A missing scheduled run, unavailable provider, stale task, failed CI, or uncertain side effect must be visible and recoverable, not silently treated as success.

## Consequences

This decision provides a realistic no-infrastructure-cost path to periodic background repository work while retaining the option to add a model provider later. It does not promise continuous 24/7 execution, unrestricted autonomous code changes, or free LLM inference. The first deliverable is a durable, auditable worker lifecycle; coding authority comes later through existing safety and admission gates.

## References

- GitHub Actions workflow syntax and schedules: https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax
- GitHub Actions workflow events and schedule limits: https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows
- GitHub Actions billing: https://docs.github.com/en/actions/concepts/billing-and-usage
- GitHub Models retirement: https://docs.github.com/en/github-models
- NINO Issue #359: https://github.com/NINO-MARIO/NINO/issues/359
