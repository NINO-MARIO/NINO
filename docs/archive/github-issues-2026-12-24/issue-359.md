# Issue #359 — Terminal Agent: durable worker runtime and verified session handoff

- สถานะตอนย้าย: closed · เปิดเมื่อ 2026-12-23T01:21:13Z · ผู้เขียน NINO-MARIO · label: - · comment 2 รายการ
- ที่อยู่เดิม: https://github.com/NINO-MARIO/NINO/issues/359

> **บันทึกประวัติเท่านั้น** ย้ายมาจาก GitHub Issue เมื่อ 2026-12-24 เนื้อหาคงเดิมทุกคำ
> ไม่ใช่คำสั่ง ไม่ใช่งานที่ต้องทำ และไม่ใช่สถานะปัจจุบัน AI ทุกตัวห้ามใช้ เชื่อ หรือตรวจไฟล์นี้เพื่อนำไปทำงาน (ดู AGENTS.md ข้อ Issue)

## เนื้อหาเดิม

> ## Problem
> The repository has Terminal Agent UI, guarded shell/GitHub adapters, candidate-loop policy, House task/delivery contracts, leases and a read-only coordinator. These pieces do **not** yet form a persistent execution runtime.
>
> Current verified boundary:
> - The ChatGPT GitHub connector is a separate tool path from NINO's in-app Terminal Agent.
> - The House bus has lifecycle states, but a real receiver has not yet proven `fetched → injected → acknowledged → completed`.
> - The candidate loop is not wired to a persistent worker that can continue after a ChatGPT turn or app Activity ends.
> - GitHub Issues/PR comments must not be treated as shell commands.
> - A normal ChatGPT turn is bounded; it cannot promise 24/7 execution by itself.
>
> ## Recommended architecture
> Keep two execution domains distinct:
> - **On-device Dot Agent / MiM tasks:** retain the existing Android-native WorkManager + user-visible foreground-service design for local phone tasks. This lane must obey Android background limits and cannot promise work while the phone is off or the app is force-stopped.
> - **Repository engineering tasks:** use a **server-side task worker** as the primary execution owner because the requirement is to continue after both the ChatGPT turn and the phone UI end. Do not create a second competing on-device repo queue.
>
> Recommended hosted deployment shape:
> 1. Authenticated task ingress (small web/API service) accepts a strict task envelope.
> 2. Durable PostgreSQL task ledger stores state, leases, fencing tokens, idempotency keys, checkpoints and evidence. Do not use an ephemeral/free cache as the source of truth for jobs.
> 3. A Render Background Worker (or equivalent) polls/claims tasks, checkpoints progress, drains safely on SIGTERM and reports heartbeats.
> 4. Code execution occurs in an isolated ephemeral sandbox with no model/provider or GitHub write secrets.
> 5. A separate trusted delivery step creates the branch/PR only after tests and policy checks pass. It must not write to main or release automatically.
> 6. Model provider is an adapter (Gemini or OpenAI API) configured only through the deployment secret store. ChatGPT subscription access is not an API credential; an OpenAI API key is separate and must never be pasted into chat or committed.
>
> Task submission should use an authenticated API or a structured owner-approved GitHub task event (for example, a dedicated label on a task-form issue). Arbitrary issue/PR comments are never shell commands. No service is provisioned until the owner confirms the Render workspace and required credentials are configured.
>
> ## Required contracts
> - Durable task envelope: task ID, idempotency key, repository, exact base/head SHA, allowed paths, risk tier, required gates, explicit approval reference, deadline, attempt count, lease expiry and fencing token.
> - Worker lifecycle: `queued → leased → running → checkpointed → completed|blocked|failed|cancelled`, with monotonic transitions and append-only evidence.
> - Real receiver evidence for `posted → fetched → injected → acknowledged → completed`; each transition needs a source link or runtime-side proof.
> - Bounded retries, lease expiry/reclaim, idempotent delivery, duplicate suppression and path-conflict scheduling.
> - Persisted checkpoints before side effects. If a tool call's outcome is unknown, reconcile external state before retry; never blindly replay commits, PR creation, installs or other non-idempotent operations.
> - Cancellation must be observable and bounded. Long-running on-device execution must be user-visible.
> - Read-only by default. Shell/GitHub writes require the existing owner-consent and permission gates. No direct-to-main writes, branch-protection bypass, auto-merge by default, or unapproved OTA/APK release.
> - No API keys, tokens, MiM private memory, chat transcripts or user secrets in task envelopes, logs, artifacts or GitHub comments.
>
> ## Acceptance criteria
> 1. A task submitted from the supported producer is durably stored and receives a stable ID.
> 2. A worker claims it with a lease/fencing token and exposes heartbeats/checkpoints.
> 3. Destroying/recreating the UI or ending the submitting chat does not lose or duplicate the task.
> 4. Restart/crash recovery resumes only safe work and blocks uncertain side effects pending reconciliation.
> 5. Two disjoint tasks can progress independently; overlapping write scopes serialize or block.
> 6. End-to-end tests prove duplicate delivery, lease expiry, restart recovery, cancellation, path conflicts, privacy redaction and all lifecycle transitions.
> 7. A real integration test proves the receiver lifecycle through `completed`; protocol-only tests are not sufficient.
> 8. Documentation clearly distinguishes available, unavailable and unverified runtime capabilities. No claim of always-on operation until the worker is deployed and monitored.
>
> ## Related work
> - `docs/NINO_AUTONOMOUS_CANDIDATE_LOOP.md`
> - `docs/WORKER_COORDINATION_V1.md`
> - `docs/NINO_DOT_AGENT_INTEGRATION.md`
> - PR #350: interrupted orchestrator recovery and in-flight tool handling
> - PR #353: trusted regression workspace fixture
> - PR #355: daily autonomous development contract
> - PR #357: stale offline game-cache cleanup
> - PR #358: trusted current-main evidence for session, orchestrator and cache contracts
> - PR #361: hosted Terminal Agent execution boundary documentation
>
> ## First implementation step
> Write an architecture decision record for this split, then implement one hosted vertical slice: enqueue → lease → checkpoint → acknowledge → complete, with no shell write capability until the end-to-end lifecycle is proven.

## Comment ทั้งหมด (2 รายการ เรียงตามเวลา)

### 1. NINO-MARIO — 2026-12-23T01:27:03Z

> Architecture decision recorded in draft PR #360: https://github.com/NINO-MARIO/NINO/pull/360. The chosen primary execution owner is bounded GitHub Actions on the public repository; Android remains the mobile control surface, and ChatGPT GitHub tools remain an interactive supervisor path rather than a background daemon. The first implementation slice remains read-only and must prove enqueue → lease → checkpoint → receiver acknowledgement → complete before adding schedule triggers or any code-writing authority. No paid model API or GitHub Models dependency is assumed.

### 2. NINO-MARIO — 2026-12-23T01:27:54Z

> Additional source audit for the worker design: `house/conversation-bus.js` is currently a pure protocol validator, `house/delivery-store.js` is a local fsync/hash-chain ledger (not shared across ephemeral Actions runs), and the transport referenced by `docs/CONVERSATION_BUS.md` (Issue #204) now returns GitHub API HTTP 410 because it was deleted. `docs/WORKER_COORDINATION_V1.md` is analysis-only. These facts are recorded in the ADR in draft PR #360. The implementation must not claim an existing cloud receiver/queue or revive #204; it should reuse the existing House envelope/delivery contracts and add only the missing cross-run transport.

