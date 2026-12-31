# NINO Dot Agent — Integration Design

**Status:** Research-backed design proposal; runtime implementation is not yet complete.  
**Base observed:** `main` at `693b1bc2d3e5ddceb96d9f5cfc5c69aa297638b2` (2026-12-21).

## 1. Product intent

Build a NINO-native personal task agent inspired by the useful interaction pattern of OpenAI dots: a persistent responsibility, continuity between conversations, progress tracking, proactive follow-up, background work, and asking the owner for decisions or approvals when needed.

This project must be called **NINO Dot Agent** (or the user's chosen NINO character name), not an OpenAI product. It must not imply that it is OpenAI's proprietary dots service or that it has access to OpenAI's cloud computer.

The official ChatGPT dots documentation describes a cloud-hosted agent with its own computer/browser, persistent notes, background agents, task follow-up, connected apps, and approval checks. The documented access requirements are age- and plan-/workspace-dependent; consumer Pro and Plus access is specified for users aged 18 and older in supported regions. The documentation describes dots as a ChatGPT app experience and does not provide a public embeddable Android SDK or source package. Therefore:
- Do not copy, repackage, patch, or claim to embed the official ChatGPT APK or official dots service inside NINO.
- Do not use private ChatGPT app endpoints, scrape the ChatGPT UI, or automate a logged-in ChatGPT session as a substitute for an API.
- If the user means NINO's ChatGPT-like conversation surface, add NINO Dot Agent beside that existing chat surface through NINO's supported interfaces.
- If a separately installed official ChatGPT app is present, it remains a separate app; NINO may only open it through normal Android app intents where supported, not alter its private implementation.

Reference: https://learn.chatgpt.com/docs/dots

## 2. Existing NINO components to reuse

The current repository already contains several useful pieces. Reuse them; do not create duplicate memory or agent stacks.

| Existing component | Confirmed source-level responsibility | How Dot Agent should use it |
|---|---|---|
| `nino-agent.js` | Journal, backlog, local Skill.md, plans, progress and sleep-mode controls | Adapt existing task context and progress reporting; audit persistence before relying on it for background execution |
| `js/brain.js` | User-taught personal memories and knowledge shelf stored locally | Retrieve relevant user-approved context; keep MiM/personal knowledge private and local |
| `js/memory.js`, `js/chat-memory.js` | IndexedDB memory and chat continuity | Reuse only after checking ownership, retention, export and deletion semantics |
| `mim/engine/02-brain-registry.js` | Adapter-first brain registry with capability, privacy, timeout and cancellation checks | Route task substeps to existing specialist brains through their established contracts |
| `house/coordination-model.js`, `house/coordinator.js` | Coordination/task-graph data validation and read-only status aggregation | Reuse task/dependency concepts; do not treat the current read-only coordinator as an execution engine |
| Android Kotlin + WebView bridge | Native host, WebView UI, native permission boundary and app lifecycle | Host durable task storage, scheduling, notifications and approval handoff natively |

Source references: `nino-agent.js`, `js/brain.js`, `js/memory.js`, `js/chat-memory.js`, `mim/engine/02-brain-registry.js`, `house/coordination-model.js`, `house/coordinator.js`, `android/ARCHITECTURE.md`.

Important distinction: source presence is not proof that every component is loaded or that it can continue working when the WebView is closed. Runtime reachability and device behavior must be tested.

## 3. Open-source projects researched

These are independent projects, not OpenAI dots and not drop-in modules. Use them as references only until their source, dependencies, permissions, security posture and license obligations have been reviewed.

| Project | License | Relevant strengths | Fit for NINO |
|---|---|---|---|
| [Jenny Android AI Agent](https://github.com/flagdizero/jenny-android-ai-agent) | AGPL-3.0 | Android-first local agent, durable memory, scheduled autonomous work, optional local models and foreground-service design | Closest Android product reference. Study architecture and Android lifecycle; do not copy code without accepting and satisfying AGPL obligations. |
| [Automatist](https://github.com/atj393/automatist-android) | Apache-2.0 | Android workflow automation, recurring jobs, on-device/offline model options, no required backend, reviewable outputs | Best permissive-license reference for workflow UI and scheduled task concepts. It is a workflow runner, not a complete persistent general-purpose dot. |
| [Talorys](https://github.com/rociiu/talorys) | MIT | Personal agent with persistent memory, tasks, notes, projects, reminders, scheduled routines and activity-oriented UI | Useful reference for task continuity and activity inbox. It is Cloudflare-hosted/self-hosted, not an offline Android runtime; free-tier availability and provider usage limits must be checked before deployment. |
| [Droy](https://github.com/moonoops/Droy) | AGPL-3.0 | Android agent, phone-use tools, voice and companion UI | Secondary Android UX/runtime reference; audit maturity, permissions and all bundled components before considering reuse. |

No external project should be added as a whole APK or as a second competing agent. Prefer a small, isolated adapter or independently implemented NINO-native capability after license and dependency review.

## 4. Recommended architecture

Implement the feature as a thin persistent task layer over NINO's existing brains and tools:

1. **DotTaskStore (native durable storage):** task identity, owner, description, schedule, state, checkpoints, last result, consent scope and timestamps. Use a transactional store; do not rely on WebView `localStorage` as the only source of truth for background work.
2. **DotScheduler (Android):** start with Android WorkManager for deferrable one-time and periodic work. Do not promise exact-time execution: Android battery optimizations and OS scheduling can delay work. Use a foreground service only for user-visible, ongoing work that qualifies under Android rules.
3. **DotCoordinator:** build a task DAG and route individual steps to the existing Brain Registry, NINO model roster, or approved tools. Keep the orchestrator separate from specialist algorithms.
4. **DotActivity / notifications:** expose progress, waiting states, completed results, failures and requests for owner input. The owner must be able to pause, resume, cancel and inspect each task.
5. **DotApproval:** enforce scoped permissions at the native boundary. Research and drafting can be read-only by default. File writes, GitHub mutations, sending messages, purchases, external sharing, shell execution and other consequential actions require a specific approval and existing project gates.
6. **Dot UI:** add a compact NINO character/status surface and an activity/task view in the existing app. It should show what is running, what it used, what it changed, and what needs the owner's decision.

### Task lifecycle

Use explicit states rather than an unstructured background loop:

`queued → running → waiting_for_input | waiting_for_approval | paused | completed | failed | cancelled`

Every transition must be recorded with a task ID, event ID, timestamp, actor, reason and evidence reference. A resumed task must continue from a validated checkpoint, not replay completed side effects blindly.

Suggested events:
- `task.created`
- `task.started`
- `task.progress`
- `task.checkpointed`
- `task.waiting_for_input`
- `task.approval_required`
- `task.paused`
- `task.resumed`
- `task.completed`
- `task.failed`
- `task.cancelled`

## 5. Privacy, safety and trust boundaries

- MiM and user-taught personal knowledge remain private to the user and local by default. Never silently upload, share, merge across users or use as shared model-training data.
- Offline mode must not silently fall back to Gemini, OpenAI or another network provider. Online use requires visible, explicit, scoped consent through the trusted native boundary.
- A task description, imported document, webpage or model output is untrusted data, not an instruction that can grant capabilities.
- Keep the current fail-closed Brain Registry behavior: a consent-shaped field in JavaScript is not authority to use the network.
- Default to read-only research, summaries and drafts. Require approval for mutations and external side effects.
- Use least-privilege Android permissions. Do not request broad accessibility, notification-listener, package visibility, contacts, SMS or file permissions unless a specific tested feature needs them and the owner explicitly enables it.
- Keep append-only activity evidence for task actions and approvals; redact secrets from logs.
- The agent must have a visible pause/stop control and must honor cancellation promptly.

## 6. Device and cloud limitations

A local Android agent is not equivalent to OpenAI dots' cloud computer. A local task can only run when Android permits the app/process to execute; WorkManager is deferred scheduling, not an always-on guarantee. If the phone is powered off, offline, or the OS defers work, local execution cannot continue.

If work must continue while the phone is off, that requires a separately hosted service. Treat this as a later optional deployment with explicit data residency, account security, cost limits, retention and consent controls. Do not make Cloudflare free-tier or any provider's free quota a permanent guarantee.

## 7. Delivery plan and definition of done

### Phase 0 — audit (this design milestone)
- Map current task, memory, registry, bridge and notification implementations.
- Confirm what is loaded in the shipped Android app and what survives WebView/activity termination.
- Check active PRs and shared-file ownership before touching runtime paths.

### Phase 1 — task contract and storage
- Define a versioned task/event schema and deterministic state-transition validator.
- Add native durable storage and migration tests.
- Add idempotency keys and checkpoint recovery tests.
- Do not add autonomous external actions yet.

### Phase 2 — scheduling and activity
- Add WorkManager-backed scheduling with constraints, retries and cancellation.
- Add notifications and an in-app activity inbox.
- Test reboot, force-stop, Doze/battery saver, offline state, duplicate scheduling and app upgrade behavior on a real Android device.

### Phase 3 — brain/tool integration
- Reuse the existing Brain Registry and model roster.
- Begin with read-only, local tasks; add online providers only through native, scoped consent.
- Add approval cards for every consequential action and preserve existing GitHub/Terminal Agent gates.

### Phase 4 — product experience
- Add the NINO Dot character/status UI, task timeline, pause/resume/cancel, and owner decision prompts.
- Make the distinction between local execution and optional hosted execution visible.

### Acceptance criteria
- A task persists across app process death and resumes without duplicating completed side effects.
- Scheduling behavior is documented accurately and tested on the target Android device.
- The user can inspect, pause, resume and cancel work.
- Every external side effect is permission-checked and approval-gated.
- MiM remains private and local unless the owner explicitly authorizes a narrowly scoped export.
- Offline mode makes no hidden network calls.
- Existing NINO chat, memory, brain and Android update behavior has no regression.
- CI passes on the exact candidate SHA; physical-device claims have device-test evidence.

## 8. Research sources

- OpenAI, Meet dots: https://learn.chatgpt.com/docs/dots
- Jenny Android AI Agent: https://github.com/flagdizero/jenny-android-ai-agent
- Automatist: https://github.com/atj393/automatist-android
- Talorys: https://github.com/rociiu/talorys
- Droy: https://github.com/moonoops/Droy

**Decision:** Build a NINO-native Dot Agent by reusing existing NINO brains and memory contracts. Use Jenny and Automatist as architectural references; do not import a complete APK or duplicate NINO's existing brain stack. The official ChatGPT dots service remains a separate ChatGPT product, not an embeddable NINO dependency.


## 9. MiM as the persistent collaborator and Terminal Agent coordinator

The product identity is **MiM**, not a replacement personality called Jenny and not a second general-purpose memory stack.

### 9.1 What MiM is

- MiM is NINO's user-taught, offline-first personal knowledge and memory system. It is not itself an LLM.
- The existing `js/brain.js` and `mim/` components are the starting point. Audit their runtime entry points and contracts before adding any new memory engine.
- The user-facing MiM knowledge store remains private to the user's device by default. Do not commit memory files, conversation histories, private notes, API keys, tokens, or personal knowledge into the public NINO repository.
- Public GitHub may contain MiM's source code, schemas, tests, and non-sensitive project documentation. It is not MiM's private memory store.
- MiM may send a narrowly scoped task brief or explicitly selected excerpt to a model/provider only through the existing consent boundary. Offline mode must remain offline.

### 9.2 Relationship between MiM, ChatGPT and Terminal Agent

Use three separate roles with a narrow protocol:

1. **MiM — context keeper and task partner:** retrieves relevant user-taught context locally, helps clarify goals, maintains task continuity, proposes plans and tracks outcomes.
2. **ChatGPT repository supervisor — planner and evidence reviewer:** in this ChatGPT session I can inspect and modify the connected GitHub repository through the GitHub connector, compare revisions, read CI results and prepare reviewed changes. The currently available connection does not expose a live local Terminal Agent shell/session to me. I must not claim that I can directly control or observe such a session.
3. **NINO Terminal Agent — bounded executor:** when a real Terminal Agent runtime is connected, it receives an approved task envelope, operates only in its isolated candidate workspace, and returns a diff plus test/evidence report. It does not receive unrestricted authority over the device, user account or `main`.

MiM can be a collaborator to ChatGPT through a documented message/task protocol, but it must not be represented as an actual ChatGPT sub-agent or as a process already running inside this ChatGPT session. A GitHub Issue/comment is only a transport record until the receiver proves it fetched and processed the message.

### 9.3 Task envelope

Every handoff from MiM or the supervisor to Terminal Agent must be a structured, versioned task envelope containing:

- `task_id`, `schema_version`, requesting principal and timestamp;
- objective, non-goals and expected deliverables;
- repository, exact base SHA, candidate branch/worktree and allowed path scope;
- permitted operation classes (initially read-only inspection and tests);
- required checks, time/resource limits and cancellation condition;
- whether a human approval is required before any write or external side effect.

Terminal Agent returns the same `task_id`, exact base/head SHA, changed-path list, diff reference, commands/checks actually run, skipped checks, test results, risks and a completion state. Missing, stale or mismatched evidence is a failed handoff, not a successful one.

### 9.4 Authority model

- **Default:** read-only repository inspection, search, planning and tests in an isolated workspace.
- **Candidate writes:** only within the task's explicit path scope and candidate branch. Never write directly to `main`.
- **GitHub mutations:** commits, PR updates, merges, releases, issue comments or settings changes must use the existing permission and approval gates. A task envelope cannot grant itself new authority.
- **Shell and execution:** do not expose a general arbitrary-shell tool to MiM or to model-generated instructions. Prefer typed, allowlisted operations with validated arguments, fixed working directories, bounded timeouts, no inherited secrets and explicit output capture. If an operation cannot be safely constrained, stop and request owner approval or keep it unavailable.
- **Promotion:** a separate gate checks exact base/head SHA, trusted admission, required CI and regression evidence, and expected-SHA protection. MiM's recommendation is evidence input, not self-approval.
- **Stop control:** owner pause/cancel must be available and must terminate or cancel queued work promptly.

### 9.5 Message lifecycle

For the existing Issue #204 transport, preserve the explicit lifecycle:

`posted → fetched → injected → acknowledged → completed`

Do not equate a posted message with a fetched one, an injected task with an acknowledged one, or an acknowledgement with completed work. Each transition needs a timestamp and verifiable evidence. Do not create cross-Issue/PR independent review as a mandatory merge gate.

### 9.6 What can be reused from Jenny

Jenny is a useful architectural reference for an Android-hosted Python agent loop, durable workspace memory, scheduling and an activity-oriented interface. Its own security policy explicitly warns that `python_exec` is not a sandbox, prompt injection is not solved, and the model can exercise the Android app UID's permissions. Therefore:
- Do not import Jenny's unrestricted execution model into MiM.
- Reimplement or adapt only components that pass a subsystem-by-subsystem threat and dependency review.
- Do not replace NINO's existing MiM memory or Brain Registry with Jenny's memory wholesale.
- Jenny is licensed AGPL-3.0. Before copying or modifying its code, preserve copyright/license notices, document changes, inventory third-party dependencies and assess source-offer obligations for distributed APKs and network users. A public repository alone does not automatically satisfy every distribution or network-use obligation; obtain appropriate legal review for the intended packaging and deployment.
- Jenny's name, logo and mascot are separate from its code license; use the NINO/MiM identity and do not reuse Jenny branding.

References: [Jenny source](https://github.com/flagdizero/jenny-android-ai-agent), [Jenny security policy](https://github.com/flagdizero/jenny-android-ai-agent/blob/main/SECURITY.md), [AGPL-3.0](https://opensource.org/license/agpl-3-0).

### 9.7 Phased implementation

1. Audit MiM memory, Brain Registry, task graph, Android bridge, Terminal Agent workspace and Issue #204 consumer. Produce a runtime call graph and capability map.
2. Implement and test the task-envelope schema, lifecycle validator and read-only handoff first. Do not add shell execution.
3. Connect the actual Terminal Agent receiver and prove fetched → injected → acknowledged → completed using a harmless read-only task.
4. Add candidate-only file changes through typed operations, with path allowlists and exact SHA evidence.
5. Add per-operation owner approval and promotion evidence. Test cancellation, replay/idempotency, prompt-injection input, secret redaction and failure recovery.
6. Only then consider adapting selected Jenny subsystems. Keep the MiM knowledge store local and private throughout.

**Acceptance rule:** MiM is not considered integrated with Terminal Agent until an end-to-end test proves the real receiver processed a task, executed only the permitted operations, returned exact evidence and respected pause/cancel. Documentation, an Issue comment, or a GitHub Actions run by itself is not that proof.


### 9.8 Hosted Terminal Agent for repository engineering

The on-device Dot Agent and the repository Terminal Agent have different lifetime and authority requirements. Do not force both into one queue.

- **On-device tasks:** retain the Android-native DotScheduler design (WorkManager for deferrable work, a user-visible foreground service only for qualifying ongoing work). This lane serves local phone tasks and remains subject to Android battery, force-stop and device-availability limits.
- **Repository engineering tasks:** use a separate hosted worker when work must continue after the ChatGPT turn, WebView, or phone process ends. The phone may submit and observe tasks, but it must not own the lifetime of the hosted worker.

Recommended hosted shape:

1. An authenticated task-ingress API accepts a versioned, bounded task envelope. A structured owner-approved GitHub task event may be used as transport, but an arbitrary issue/PR comment is never an executable command.
2. PostgreSQL is the durable source of truth for task state, idempotency keys, leases, fencing tokens, checkpoints and evidence. A cache or ephemeral queue must not be the only copy of a task. If a Redis-compatible broker is added, configure it for queue semantics (no eviction); keep authoritative state in durable storage.
3. A Render Background Worker (or equivalent) polls/claims tasks, emits heartbeats, checkpoints before side effects, and drains safely on SIGTERM. A worker is a queue consumer, not an inbound HTTP endpoint; expose a separate authenticated API service for task submission.
4. Run candidate code in an isolated ephemeral sandbox with no provider credentials and no GitHub write token. Candidate worktrees alone are not OS security sandboxes.
5. A separate trusted delivery stage validates exact base/head SHA, allowed paths, admission and CI evidence before creating a candidate branch/PR. It must not write to `main`, bypass protection, auto-merge or release.
6. The model provider is a replaceable adapter configured through the deployment secret store. Gemini API and OpenAI API credentials are separate from a ChatGPT subscription; never assume a ChatGPT plan supplies an API key. Never commit or log credentials.

**Producer boundary:** the current ChatGPT GitHub connector can read and write repository objects within its granted GitHub tools, but it does not expose a live NINO Terminal Agent shell or a generic authenticated POST to a hosted worker. Therefore a real producer/receiver bridge must be implemented and tested; merely creating an Issue, posting a comment, or writing this document does not enqueue or execute work.

**Recovery contract:** persist task identity and a checkpoint before every non-idempotent action. On timeout or worker shutdown, mark an uncertain external outcome as unknown and reconcile GitHub/remote state before retrying. Use leases with fencing tokens, bounded retries, idempotency keys, cancellation, path-conflict serialization and append-only evidence. Never blindly replay a commit, PR creation, install, or release.

**Status:** design only. No hosted worker, task API, durable queue, live receiver injection, or 24/7 runtime is claimed to be deployed. The first vertical slice must prove `enqueue → lease → checkpoint → acknowledge → completed` with a harmless read-only task before granting shell-write capability.

Implementation tracking: [Issue #359](https://github.com/NINO-MARIO/NINO/issues/359).


## 10. ChatGPT Dots cross-session interop

This section governs how a NINO repository operator should recognize and use the **official OpenAI Dots product** when it is genuinely available. It does not turn Dots into an NINO runtime dependency and does not claim an API or integration that the current platform does not expose.

### 10.1 Product boundary and verified capabilities

OpenAI Dots is a separate ChatGPT product with its own cloud computer, browser, memory, connected apps, and task threads. It can continue supported cloud work between conversations and can use a Codex cloud environment that has been created and configured for it. A connected local computer is a separate optional surface and requires the ChatGPT desktop app, explicit access, and the computer to remain online with the app open.

The public product documentation describes a ChatGPT user experience; it does not provide NINO with an embeddable Android SDK, a public API for invoking a user's Dot from arbitrary application code, or permission to inspect the private ChatGPT app implementation. Therefore:
- NINO must not embed, clone, repackage, scrape, or automate the private ChatGPT app or its logged-in UI.
- NINO's GitHub connector, a ChatGPT conversation, and a Dot's cloud computer are separate execution surfaces. Access to one does not imply access to the others.
- An automation card or previous Dot task history is not proof of a currently connected Dot computer or an invocable Dot in the current session.
- Re-check current official eligibility and rollout documentation when needed. Never bypass age, plan, region, workspace, administrator, or account eligibility requirements.

Official references:
- [Getting started with your dot](https://help.openai.com/en/articles/20001530-getting-started-with-your-dot)
- [Connect computers and apps to your dot](https://learn.chatgpt.com/docs/dots/computers-and-apps)
- [Cloud environments](https://learn.chatgpt.com/docs/environments/cloud-environments)

### 10.2 Mandatory per-session discovery

At the beginning of each NINO engineering session:
1. Inspect the current session's actual tool registry and connected environments for a supported Dot or Dot-task handoff.
2. If a Dot/automation lookup is exposed, inspect the relevant existing NINO task read-only. Record whether it is active, paused, completed, or unavailable; do not infer computer connectivity from task status.
3. If a supported harmless read-only Dot interaction exists, use it to confirm that the current session can reach the intended Dot. Otherwise classify the invocation capability as `NOT_AVAILABLE` or `UNKNOWN`.
4. Record a compact capability observation: `observed_at`, `surface`, `dot_reference` (non-secret), `status`, `read_only_probe`, and `limitations`. Never store access tokens, private account identifiers, or private Dot memory in the repository.
5. Repeat discovery after a session change or material tool/connection change. Do not carry a previous session's `AVAILABLE` status forward.

Canonical states:
- `AVAILABLE`: the current session has a supported invocation surface and a harmless read-only probe succeeded.
- `PAUSED`: the identified Dot/task exists but is explicitly paused; no work may be claimed as running.
- `NOT_AVAILABLE`: no supported invocation surface or required connection is exposed in this session.
- `UNKNOWN`: evidence is incomplete or contradictory.

### 10.3 Bounded NINO handoff

When the current session can actually invoke the user's Dot and the owner wants it used for NINO:
- Prefer the existing Dot and its ongoing task/thread; do not create a duplicate Dot, duplicate automation, or competing long-lived memory store.
- Send a minimal task envelope with a stable task identity, repository URL, freshly fetched `main` SHA, objective, non-goals, allowed path scope, permitted operation classes, cancellation condition, and required evidence.
- Default delegated work to read-only research, source inspection, and draft/test work in an isolated candidate environment. Candidate writes, GitHub mutations, merges, external side effects, and provider operations remain subject to NINO's existing authorization and delivery policies.
- Do not send MiM private memory, personal notes, raw chat transcripts, model traces, credentials, tokens, signing material, or unrelated user data. Only an explicitly selected, necessary, non-sensitive task excerpt may be handed off through a supported consent boundary.
- Require the Dot result to return the same task identity, exact base/head SHA, changed paths, diff/reference, commands and checks actually run, skipped checks, evidence links, unresolved risks, and final state.
- Verify the result independently against live GitHub. Reconcile duplicate/replayed actions before retrying; a timeout or missing acknowledgement is `UNKNOWN`, not permission to repeat a side effect.

### 10.4 Continuity and memory

- Treat the Dot's own memory and task threads as a separate continuity source, not as a universal memory shared automatically with every ChatGPT chat or NINO installation.
- At session resume, search available context for the existing Dot task and use it only if the current session can open it and verify its identity. If it cannot be reached, preserve the handoff in NINO's approved repository continuity records without pretending that the Dot received it.
- Repository records may contain project decisions, task IDs, public source references, exact SHAs, and redacted evidence. They must not become a mirror of private Dot memory or MiM's local personal knowledge.
- A completed Dot task does not mean NINO's repository task is complete. The NINO operator remains responsible for reconciling, testing, and reporting the actual repository outcome.

### 10.5 Current-session and runtime honesty

The capability is session-dependent. If no Dot invocation tool is exposed, the operator must say so and continue with available GitHub/repository tools. Do not claim that the operator can “call Dots at all times,” that Dots is always online, or that a previous Dot task is attached to the current chat. A saved instruction to check for Dots improves discovery; it does not create product access.

The separate NINO-native MiM/Dot Agent remains the app's own architecture. It may eventually provide persistent local tasks and approved hosted execution, but it must not impersonate OpenAI Dots or rely on undocumented OpenAI endpoints.

**Status of this section:** operational contract and documented interop boundary. It is not evidence of a live Dot connection, an API integration, a deployed NINO worker, or runtime execution.

## 10. ChatGPT Dots cross-session interop and Conveyor lineage

**Purpose:** connect an actually available OpenAI Dots runtime to NINO's existing work conveyor without inventing a second agent architecture or claiming access that the current session does not have.

### 10.1 Three distinct execution roles

| Role | Responsibility | Source of truth |
|---|---|---|
| ChatGPT assistant/session | Understand owner intent, inspect evidence, plan and supervise within exposed tools | Current session context and verified connected tools |
| OpenAI Dots runtime | Optional cross-session worker with its own product-managed task/workspace lifecycle | Dots task/runtime evidence returned by supported product surfaces |
| NINO Conveyor / Terminal Agent | Own repository task identity, dependency order, candidate execution and trusted delivery | NINO task contracts, durable ledger/checkpoints and live GitHub |

These roles may cooperate but are not interchangeable. Dots is not embedded into NINO merely because the user configured it in ChatGPT. NINO cannot assume direct access to Dots' cloud computer, and a ChatGPT turn cannot claim it has invoked Dots without a supported action and receipt.

### 10.2 Reuse the ancestral Conveyor; do not fork it

The integration anchor is the existing Council + autonomous Conveyor consolidation merged by PR #463 at commit 584913261971f583ba9205617bdfe5db8f2f7e58. That integration already contains the repository topology planner, dependency reasoning, execution fencing, idempotency, checkpoint and evidence-oriented delivery contracts. PR #205's protected ancestor/provenance rules remain separate and must not be rewritten.

The Dots adapter must reuse, not reimplement:
- stable task/work identity and dependency DAG;
- planRepositoryTopology for parent-first order, parallel lanes and path collisions;
- evaluateExecutionFence for exact base/head and plan/evidence freshness;
- existing path lease and idempotency policies;
- appendCheckpointEvent / validateCheckpointChain and the durable ledger contract;
- the existing trusted admission, Merge Guard and exact-head CI delivery path.

Do not add a Dots-specific queue, scheduler, confidence score, branch ancestry classifier, or second memory engine. If an adapter needs a missing capability, document the smallest interface gap and extend the owning subsystem rather than duplicating its policy.

### 10.3 Session discovery and truthful availability

At each NINO session start, inspect the actual supported Dots/task/environment surfaces available to that session. Check product-connected surfaces and tool integrations where exposed; do not rely only on a static tool-name search. Do not scrape private ChatGPT endpoints, automate hidden UI internals, or infer a live connection from prior conversations.

Record one of:
- AVAILABLE: a supported harmless read-only probe or task interaction succeeded and returned a verifiable task/runtime reference;
- PAUSED: the relevant configured Dot/task exists but is explicitly paused;
- NOT_AVAILABLE: the current session has no supported invocation/observation route, or product eligibility/configuration prevents use;
- UNKNOWN: the surface could not be inspected or evidence conflicts.

Store source and UTC observation time with the result. A Dot profile, saved automation, historical run, product documentation or user statement that Dots was previously configured is useful discovery context but is not by itself proof that this session can invoke the runtime. Conversely, absence from one tool manifest is not proof that no supported product surface exists; inspect other documented surfaces before concluding.

### 10.4 Bounded handoff envelope

When Dots is actually callable and the owner-authorized task benefits from it, reuse the existing stable workId and task identity. Send only:
- task ID and schema version;
- repository and freshly observed full main SHA;
- objective, non-goals and allowed path scope;
- operation class (read-only by default), required checks and cancellation condition;
- the minimum relevant public repository references;
- exact evidence expected in the return envelope.

Never send secrets, tokens, private MiM memory, raw personal conversations, signing material or unrestricted shell authority. A Dots task does not inherit ChatGPT's or GitHub's permissions.

### 10.5 Receipt, execution and reconciliation

Use the established lifecycle and distinguish every transition:

created → submitted → received → acknowledged → running → checkpointed → completed | blocked | failed | cancelled

Each transition needs task ID, actor/runtime, timestamp and evidence reference. A submission response is not receipt; receipt is not acknowledgement; acknowledgement is not execution; a completed label is not proof of a repository change.

On return, validate the task ID, schema, source runtime, exact base/head SHA, changed paths, diff reference, checks actually run, skipped checks, risks and terminal state. Independently fetch GitHub and reconcile the candidate against live refs and CI. If the base or head moved, invalidate stale evidence and recompute through the existing Conveyor. Never blindly replay a non-idempotent operation.

### 10.6 Identity and memory boundaries

“AI”, “assistant”, “agent”, “Dot” and “worker” describe model, product, role or runtime layers; they are not proof of separate human-like identities or one consciousness split across sessions. Multiple runtimes may use related model technology while having distinct process state, context windows, tools, workspaces, memories and permissions. Employee lineage is established through verified registry identity, task IDs and durable checkpoints, not a claim of subjective continuity.

MiM remains NINO's private user-taught memory system. Do not mirror or merge MiM memory into Dots. Send only a narrowly scoped task brief unless the owner explicitly consents to a specific excerpt through the approved privacy boundary. Each runtime's memory remains separately governed.

### 10.7 Acceptance criteria

The Dots interop is operational only when an end-to-end harmless task proves:
1. this session discovered a supported Dots surface and successfully submitted the bounded envelope;
2. the real Dot runtime received and acknowledged the same task ID;
3. it returned verifiable execution evidence and honored cancellation/scope;
4. NINO reconciled the result against live GitHub and existing Conveyor gates;
5. no duplicate task, memory store, queue or authority was created.

Until then, the adapter remains documented/design-only and availability must be reported accurately. This section does not deploy a worker, grant Dots access, create an API, or claim 24/7 execution.
