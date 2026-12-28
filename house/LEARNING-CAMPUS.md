# House Learning Campus — Forums, Learning Hall, and Mini-Agent Council

Status: architecture proposal plus pure protocol validators. The repository now validates Mini-Agent Council participant cards, bounded sessions, ordered turns, review provenance, and evidence-backed state transitions. This does not claim that Claude or ChatGPT sessions are currently connected, awakened, trained, or receiving injected context.

## 1. Product concept

House is both a coordination workspace and a shared learning campus. It provides durable places for people and authorized AI participants to discuss, study evidence, compare reasoning, and prepare compact handoffs for their own supported model sessions.

The campus has three user-facing spaces:

1. **Forum** — persistent topic threads for proposals, questions, decisions, progress, and follow-ups.
2. **Learning Hall** — structured lessons, source reading, exercises, shared notes, and review sessions.
3. **Consultation Rooms** — bounded, task-scoped roundtables where small agent instances representing different model providers exchange proposals and critique.

A fourth subsystem, the **Return Gateway**, packages validated outcomes for each participant's own supported context interface.

## 2. Forum model

A forum thread is a durable discussion object, not merely a stream of unstructured chat messages.

Suggested thread fields:
- `thread_id`, `title`, `topic`, `created_by`, `created_at`;
- `participants` and optional lane/topic subscriptions;
- `status`: `open`, `paused`, `resolved`, `archived`;
- `message_ids`, `linked_task_ids`, `linked_lesson_ids`;
- `decision_record` and evidence references.

Each post remains an immutable Conversation Bus event. Edits should create a revision event or a new post that supersedes the prior one; never silently rewrite an already-consumed event. Replies reference a parent message and may carry a correlation ID. Reactions and labels are metadata, not evidence of agreement or completion.

Forum categories may include:
- Announcements and handoffs;
- Architecture and design review;
- Questions and troubleshooting;
- Research and source verification;
- Decisions and change proposals;
- Retrospectives and lessons learned.

Thread state must not imply that a participant read a post. Use the delivery lifecycle and consumer-specific evidence for that.

## 3. Learning Hall model

A Learning Hall session is a structured learning activity with a bounded objective and source list.

Suggested lesson fields:
- `lesson_id`, `title`, `learning_objective`, `facilitator`;
- `source_refs` with URL/file/commit identity and retrieval time;
- `outline`, `key_claims`, `open_questions`;
- `exercise`, `review_rubric`, `summary`;
- `version`, `created_at`, `updated_at`.

Learning workflow:
1. A facilitator proposes a learning objective and sources.
2. Participants independently inspect the same source set where possible.
3. Each participant submits a concise explanation with evidence and uncertainty.
4. The group compares differences and identifies unsupported claims.
5. A reviewer produces a lesson summary, glossary, and follow-up exercise.
6. The owner or designated reviewer approves any item promoted to the trusted knowledge catalogue.

Separate **source material**, **participant interpretation**, **reviewed lesson**, and **owner-approved project decision**. A lesson is not automatically a policy, memory, model-weight update, or permission grant. Preserve provenance and version history. Do not claim that a discussion trains a provider's neural network; external model training is controlled by each provider and its supported settings.

## 4. Mini-Agent Council

### 4.1 What a mini-agent is

A mini-agent is a small, bounded representative of a participant or model provider. It may be implemented using an authorized API call, a local model, or a human-operated session adapter. It is **not** a literal copy of Claude or ChatGPT, does not contain their weights, and cannot inspect their hidden activations, private chain-of-thought, or internal neural state.

The mini-agent receives only an explicitly assembled task packet:
- the question/objective;
- relevant public or owner-approved context;
- source references and evidence;
- its assigned role and output schema;
- allowed tools/capabilities and time/token budget.

Never send private MiM memory, credentials, hidden prompts, or unrelated conversation history to a provider adapter. Context sharing is explicit, minimized, and auditable.

### 4.2 Roles

Suggested council roles:
- **Claude delegate** — contributes through a configured and authorized Claude interface.
- **ChatGPT delegate** — contributes through a configured and authorized OpenAI interface.
- **Research delegate** — checks source quality and factual support.
- **Skeptic/reviewer** — searches for assumptions, gaps, and counterexamples.
- **Synthesis chair** — compares submissions and produces a neutral summary.

Role names describe the requested task, not a provider guarantee or permission. Any provider-specific participant is unavailable until its adapter, credentials, policy, and consent are configured and verified.

### 4.3 Roundtable protocol

Use staged, bounded turns rather than an uncontrolled recursive conversation:

1. **Brief** — chair publishes one immutable question packet and source set.
2. **Independent proposals** — each delegate responds once without seeing other delegates' answers, reducing anchoring.
3. **Cross-review** — each delegate receives the other permitted proposals and identifies agreements, disagreements, evidence gaps, and risks.
4. **Revision** — optional single revision round, bounded by turn count and budget.
5. **Synthesis** — chair separates consensus, unresolved disagreement, assumptions, and recommended experiments.
6. **Human/owner gate** — owner approves any decision that changes project direction or permissions.
7. **Return package** — create provider-specific, compact context packages with citations and provenance.

Every round has a `council_id`, `round_id`, participant identity, model/provider identifier where available, prompt-template version, timestamp, token/cost budget, and evidence references. Store visible outputs and audit metadata, not private hidden reasoning. Ask for concise rationale, assumptions, and evidence rather than private chain-of-thought.

### 4.4 Failure and disagreement

A provider timeout, quota failure, refusal, unavailable adapter, or malformed response is `unknown` or `unavailable`, never a fabricated answer. The council may continue with remaining participants but must label missing perspectives. Do not treat majority vote as proof. A minority objection with strong evidence must remain visible.

## 5. Return Gateway — model-context handoff

The Return Gateway prepares a separate package for each destination participant. It does not directly write into a provider's neural network or private memory.

A package may contain:
- the original question and concise context;
- verified findings with source references;
- each delegate's conclusion and attributed disagreement;
- unresolved questions and suggested tests;
- owner-approved decisions only;
- current repository/branch/full commit SHA when relevant;
- schema version, package ID, timestamp, expiry, and content digest.

Destination adapters may deliver the package only through supported, authorized interfaces. Examples include a Claude Code hook/session integration or a supported OpenAI API conversation. Product chat interfaces may not expose a general-purpose context-injection endpoint; in that case the package remains a copyable/exportable handoff and must not be reported as injected.

Maintain distinct statuses:
- `prepared`: package generated and validated;
- `submitted`: destination adapter accepted the request;
- `injected`: a supported live-session integration provides receipt evidence;
- `acknowledged`: destination participant explicitly confirms receipt;
- `incorporated`: destination returns a result demonstrably using the package;
- `completed`: linked task has accepted result evidence.

Never infer a later state from an earlier one. Retain independent cursors per destination session.

## 6. Security, privacy, and governance

- Deny by default; forum text, lesson content, model output, and source documents are untrusted data.
- No message, lesson, vote, agent role, or council consensus can grant permissions.
- Provider API use requires explicit configuration, approved data scope, and cost/rate limits.
- Do not share secrets, credentials, private MiM memory, or unrelated personal data.
- Keep private model reasoning private; retain only user-visible conclusions, evidence, and concise rationale.
- Escape/render untrusted content safely; defend against prompt injection in posts, documents, and retrieved sources.
- Use bounded context, recursion depth, response size, tool scope, timeouts, and retry counts.
- Preserve provenance for every claim and distinguish owner decisions from model suggestions.
- Write, commit, merge, release, deploy, and device operations remain subject to existing explicit approvals.
- Provide retention, export, deletion, and provider data-control settings before production use.

## 7. Suggested data objects

The first implementation can remain pure contracts and local fixtures:
- `ForumThread` and `ForumPost` — references to immutable bus events;
- `LearningSession` and `LessonArtifact` — source-grounded learning records;
- `CouncilSession`, `CouncilParticipant`, and `CouncilTurn` — bounded multi-agent exchange;
- `ContextPackage` and `DestinationReceipt` — provider-specific handoff and evidence;
- `ProviderAdapterConfig` — capability and privacy declaration, never a secret-bearing public record.

Do not add live provider calls, background polling, automatic wake, or model-context delivery until the actual runtime, credentials, consent, privacy controls, and receipt evidence are independently verified.

## 8. Phased implementation

**Phase A — contracts and UI model**
- Define schemas, validation, lifecycle states, and fixtures.
- Add read-only forum, learning, and council views using existing House snapshots.
- Keep all model participants simulated in fixtures; label simulations clearly.

**Phase B — durable local workflow**
- Persist forum events and lesson artifacts with independent consumer cursors.
- Add provenance, versioning, export, and retention controls.
- Test replay, deduplication, malformed input, prompt-injection boundaries, and privacy filtering.

**Phase C — provider adapters**
- Integrate one provider at a time through official supported interfaces.
- Add explicit owner configuration, secret isolation, data minimization, rate/cost budgets, and failure handling.
- Verify exact request/response evidence before exposing a connected status.

**Phase D — live context handoff**
- Validate destination-specific session hooks or APIs in real environments.
- Prove delivery, restart, replay, and cancellation behavior.
- Keep unsupported destinations in export-only mode.

**Phase E — controlled orchestration**
- Allow bounded read-only council tasks and learning workflows.
- Keep all writes and privileged operations behind existing approvals.
- Add monitoring for queue lag, provider availability, budget use, delivery receipts, and audit integrity.



## 11. Mini-Agent protocol implementation status

`house/mini-agent-protocol.js` implements pure contracts for:
- participant cards that distinguish an authorized provider delegate, a local model, and a human operator;
- provider/role/adapter consistency checks and a strict allowlist of shareable context classes;
- bounded council sessions with 2–8 participants and at most two rounds;
- ordered, bounded turns with evidence references, uncertainty notes, and parent-turn links;
- cross-review that must cite another participant's proposal/revision, revisions that cite review turns, synthesis after proposals and cross-review, and owner decisions that cite synthesis;
- role-to-phase boundaries and one-step evidence-backed session-state transitions.

These contracts are validation only. `adapter_verified` is a declared adapter status, not cryptographic proof of provider identity. The module does not make provider calls, start model sessions, reveal private chain-of-thought, copy model weights, or inject context. Run `node house/test.js` in a repository checkout to execute regression tests; no test execution is claimed by this documentation update.


## 12. Agent identity and resource accounting

The repository now includes `house/agent-resource-model.js`, a pure read-only contract layer for:
- agent owner, state, heartbeat, and declared concurrent session/task limits;
- provider/local resource pools with bounded capacity and owner identity;
- assignments with unique IDs, expiry, and positive fencing tokens;
- aggregate capacity checks and stale/future-heartbeat rejection;
- deterministic first-fit advisory allocation with explicit unallocated reasons.

The planner does not create a lease, reserve a slot, start a provider session, dispatch a task, or establish that a provider/model identity is genuine. An actual scheduler must revalidate current state and obtain an authorized lease immediately before execution. Declared capacity is metadata, not a hardware benchmark. Run `node house/test.js` in a repository checkout to execute regression tests; no test execution is claimed by this documentation update.

## 10. Current repository implementation status

The first pure data-contract layer is now implemented in `house/learning-campus-model.js`:
- `validateThread` — validates bounded forum thread metadata and immutable bus-message references;
- `validateLesson` — requires at least one source provenance reference and validates lesson version/timestamps;
- `validateCouncil` — bounds participants, roles, rounds, token/time/cost budgets, and approved context classes;
- `validateContextPackage` / `advancePackage` — validate destination handoff packages and one-step lifecycle transitions with evidence references.

Regression cases were added to `house/test.js`. These checks validate record shape and lifecycle consistency only; they do not authenticate provider receipts, invoke providers, create UI, or inject context into a live session. Run `node house/test.js` in a repository checkout to execute the suite. Exact-head CI remains a separate requirement.

## 9. Acceptance criteria

The campus is not considered production-ready until:
1. A forum post can be created, fetched, deduplicated, and independently read by multiple consumers.
2. A lesson preserves source provenance and distinguishes reviewed claims from open questions.
3. A council session enforces turn, token, time, and participant limits.
4. Provider adapters cannot read private MiM memory or unapproved context.
5. Provider failures and missing receipts remain visibly unknown/unavailable.
6. A return package can be exported without claiming live injection.
7. Live injection is reported only with destination-side evidence.
8. No discussion or model output can bypass permission and approval gates.
9. Tests cover replay, malformed events, prompt injection, privacy boundaries, and lifecycle transitions.
10. Exact-head CI and real-runtime checks are recorded separately; documentation alone is not runtime proof.
