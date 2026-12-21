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
