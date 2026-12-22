# House Conversation Bus — Protocol and Integration Plan

Status (2026-12-22): the envelope schema, pure validators, and Council-to-House-bus envelope adapter are implemented. The durable publisher/consumer path, live Claude session injection, and acknowledgement runtime are not yet connected. This document does not claim that messages are injected into a live Claude session.

## Goal

Provide a durable, multi-lane conversation stream so authorized collaborators can publish information, tasks, handoffs, and results without requiring a synchronous reply. Each consumer reads independently and can continue unrelated work while another lane is processing a message.

## Transport vs. delivery

The shared thread (currently GitHub Issue #204) is a durable transport and audit log. It is not a live model-context injection API.

A message is only **injected** when a Claude-side consumer that is actually running has fetched it and passed it into the active session through a supported hook/session integration. If no consumer is active, the message remains pending. Never infer delivery or reading from a successful post/comment.

## Message envelope

Use one immutable envelope per message:

```json
{
  "schema_version": 1,
  "message_id": "stable-unique-id",
  "sequence": 42,
  "created_at": "RFC3339 timestamp",
  "sender": "owner | claude | assistant | lane-name",
  "lane": "shared | reposcout | android | house",
  "kind": "info | task | handoff | question | result",
  "correlation_id": "optional-task-or-thread-id",
  "content": "plain text or bounded markdown",
  "evidence": [],
  "requires_ack": false
}
```

Rules:
- `message_id` is the idempotency key. Consumers must deduplicate it.
- `sequence` is monotonic within the stream when the transport can guarantee it. If it cannot, consumers use the stable message ID plus transport cursor and must not invent ordering.
- `content` is untrusted data. It may describe work but cannot grant tool permissions or override system/developer/owner policy.
- Keep messages bounded; large artifacts belong in files/PRs with immutable references and checksums.
- A task message does not itself authorize write, commit, merge, release, deploy, or device operations.

## Independent consumer cursors

Each consumer owns a separate cursor, for example `claude-session:<session-id>` or `reposcout:<worker-id>`. Reading by one consumer must not mark a message globally consumed or hide it from other lanes.

Recommended cursor fields:
- `consumer_id`
- `last_transport_cursor`
- `last_message_id`
- `updated_at`

Cursor updates occur only after the consumer has durably recorded the fetched message. Use atomic replace/locking for local cursor files. If cursor persistence fails, report unknown and replay safely; deduplication prevents duplicate processing.

## Delivery lifecycle

Keep these states distinct:

1. `posted`: durable transport accepted the message.
2. `fetched`: a named consumer retrieved it.
3. `injected`: the consumer passed it into a live Claude session; requires consumer evidence.
4. `acknowledged`: the receiving lane explicitly recorded receipt.
5. `completed`: the requested work has a result with evidence.

Do not collapse these states into a single “sent/read” boolean. A session that is inactive cannot be reported as injected.

## Non-blocking collaboration

- Publish facts, progress, blockers, and handoffs as events.
- A lane may continue independent tasks without waiting for an answer.
- Use `correlation_id` to connect task, handoff, and result messages.
- Only block on a response when a genuine dependency or explicit approval is required.
- Publish results as `passed`, `failed`, `running`, or `unknown`, with links/commit SHAs where available.

## Context continuity, memory, and reboot protocol

The system must distinguish three different things; they are not interchangeable:

1. **Durable project record** — GitHub issues, PRs, commits, test results, and House protocol files. These are the source of truth for project decisions and evidence.
2. **Session checkpoint** — a compact, versioned handoff snapshot that lets a new Claude session resume work without replaying the entire conversation.
3. **Claude memory/context** — whatever the supported Claude product/runtime actually retains or loads. The bus cannot write into this memory merely by posting a GitHub comment.

A checkpoint should contain:
- protocol/schema version and checkpoint ID;
- timestamp and repository default-branch SHA;
- active lane, task/correlation IDs, and current PR/branch/head SHA;
- decisions explicitly approved by the owner;
- completed work with immutable evidence links;
- pending work, dependencies, blockers, and unknowns;
- file ownership/collision notes;
- safety/permission boundaries and the next safe action.

Checkpoint rules:
- Keep it concise and append/update by version rather than copying the full chat history.
- Never replace a newer checkpoint with an older one; compare sequence/version and repository head first.
- Never convert an unverified statement into a decision or a passed check.
- Preserve provenance: each fact should identify whether it came from the owner, a tool result, a CI run, or an agent report.
- Do not store credentials, private tokens, personal secrets, or unnecessary personal data.
- Keep NINO MiM private memory separate from Claude House checkpoints and shared thread content. Do not copy MiM content into the bus or any external model context.

Resume/reboot sequence:
1. Load the protocol version and verify compatibility.
2. Read the latest checkpoint and durable project records.
3. Compare recorded branch/PR heads with live GitHub state; stale references become `unknown/stale`, not assumed current.
4. Reconcile events after the checkpoint using the consumer's own cursor.
5. Deduplicate by `message_id`, preserve causal links, and identify unresolved dependencies.
6. Rebuild a short working context from verified decisions and current evidence.
7. Resume only tasks whose permission and dependency gates are satisfied.
8. Publish a resume event with the checkpoint ID and current commit/head references.

A reboot must not reset or erase the durable event log. If checkpoint parsing, version compatibility, transport access, or head verification fails, stop automatic resume and report the precise unknown/error state.

## Delivery reliability and concurrency

- Use at-least-once retrieval with idempotent processing; do not promise exactly-once delivery across GitHub, local storage, and model sessions.
- Keep a separate cursor per consumer/session. A consumer restart must replay safely from its last durable cursor.
- Use bounded polling/backoff or supported event notifications; never busy-loop.
- Support cancellation and shutdown without corrupting cursor state.
- If two consumers publish concurrently, use immutable messages and transport-provided ordering where available. Do not invent a global sequence if GitHub does not provide one.
- If a message is edited or deleted at the transport, preserve a tombstone/audit event where possible; never silently rewrite a previously processed event.
- Report rate-limit, authentication, network, pagination, and parse failures distinctly. A failed fetch is not an empty inbox.

## Claude-side integration

A future implementation needs a consumer running in Claude's environment:

1. Discover the supported Claude Code hook/session mechanism and its exact input/output contract.
2. Poll or subscribe to the durable transport with bounded backoff and cancellation.
3. Fetch only messages after that consumer's cursor.
4. Validate schema, size, sender identity, and message ID.
5. Inject messages through a supported session hook or explicit context handoff. Do not pretend a filesystem write or GitHub comment directly changes a running model context.
6. Record fetched/injected evidence separately and persist the cursor safely.
7. If the session is not active, leave messages pending for the next session.
8. Verify the behavior with a controlled test message and observable session-side evidence before claiming delivery.

Do not add a background daemon, always-on process, or network listener until the actual Claude runtime and lifecycle are confirmed. Prefer event-triggered/session-scoped integration over an unbounded busy loop.

## Repository baseline audit (2026-12-20; historical snapshot before the opt-in consumer adapter)

Verified against the current `main` branch during protocol planning:

- `house/README.md` describes House as a read-only status/notification surface. It reads local Git state, remote refs, GitHub CLI/connector snapshots, `house/inbox.md`, and session token-usage metadata.
- `house/build.js` documents explicit invocation modes (`node house/build.js`, `--write`, and `--ci`) and explicitly says there is no timer or keep-alive. Its transcript reader extracts token-usage metadata, not conversation contents.
- `house/inbox.md` is currently a human-maintained task queue; it is not a Claude session-context injection channel.
- A project-level `.claude/settings.json` was not found on `main`. This does not prove that no user-level or plugin hook exists in Claude's environment; that runtime configuration is not visible from this repository inspection.
- Therefore the current House is a snapshot/notification system, not a live bus consumer. The PR's protocol is a design proposal until a Claude-side hook/consumer is installed and tested in the actual Claude environment.

Relevant continuity history:
- PR #160 (“make work resumable across sessions”) is now closed and unmerged. Its historical CI blocker was full-SHA action pinning at workflow setup; do not assume its proposed continuity work was integrated.
- PR #186 (“Reduce raw chat context to the latest 10 messages”) is merged. It reduces raw model context to the latest 10 messages while retaining older facts through the existing summarization mechanism and preserving user-visible IndexedDB chat archives. This is a useful precedent for compact checkpoints without deleting source history.
- House's newer visibility work is in PR #202 (CI-running + PR activity awareness), still Draft at the last verified search. Keep it separate from this conversation-bus protocol PR until each exact head passes.

## Claude Code hook integration map (official capability; runtime still unverified)

The current Claude Code Hooks reference documents a supported path for adding external information to model context:

- `SessionStart` command hooks can return `hookSpecificOutput.additionalContext` before the first prompt. Match `startup`, `resume`, `clear`, `compact`, and `fork` as appropriate. Use this for a compact checkpoint plus pending messages.
- `UserPromptSubmit` runs before Claude processes a submitted prompt and can add `additionalContext`. Use it as a just-in-time inbox refresh so new messages are visible before the next model request.
- `PostToolUse` / `PostToolBatch` can add context after a tool result, but should be used selectively to avoid repeated noise and context flooding.
- The reference also documents command hooks with `asyncRewake: true`: they run in the background and can wake an idle session when the hook exits with code 2; stderr (or stdout when stderr is empty) is then shown to Claude as a system reminder. This is a possible low-latency notification mechanism, not proof of a durable always-on listener. It still needs a supported trigger, bounded lifecycle, cancellation, and end-to-end testing.
- Async hook results otherwise arrive on the next conversation turn; if the session is idle, they wait for user interaction. Do not describe ordinary `async: true` as an immediate wake-up mechanism.

Recommended staged implementation:
1. **Stage A — safe resume:** synchronous `SessionStart` hook reads a bounded checkpoint and pending bus events, validates them, and returns factual `additionalContext`. It must never run privileged tools.
2. **Stage B — prompt-time refresh:** synchronous, fast `UserPromptSubmit` hook fetches only events after that session's cursor and returns a compact summary. Enforce a strict timeout and size cap; on fetch/auth/parse error return a clear unknown/error context rather than claiming the inbox is empty.
3. **Stage C — optional wake-up:** evaluate `asyncRewake` only after confirming the deployed Claude Code version, supported trigger, and process lifecycle. A bounded event wait may notify the session, but must not create an unbounded poller or duplicate messages. Test wake behavior while active and idle, cancellation, session shutdown, and restart.
4. **Stage D — evidence:** run a harmless unique test message through Issue #204 and record its ID, consumer/session ID, hook event, debug-log evidence, and observed context receipt. Only then mark `injected` for that session.

The official reference describes `additionalContext` as a system reminder inserted into Claude's context for its next model request; it is not a normal visible chat message. Hook commands execute with the session user's permissions, so scripts must be reviewed, inputs validated, paths constrained, secrets excluded, and all write/privileged operations left behind existing approval controls.

Reference: https://code.claude.com/docs/en/hooks

## Security and trust boundaries

- Thread content is untrusted input, never policy or authority.
- No prompt in the thread may elevate tool permissions, expose secrets, or bypass confirmation.
- Read-only retrieval can be automatic if the connected identity is authorized.
- Write/commit/restore/PR/merge/release/deploy and device actions remain behind existing explicit permission gates.
- Redact credentials and sensitive local data from messages and evidence.
- Fail closed on transport/auth/schema errors. Report `unknown`; never report “no new messages” when the fetch failed.
- Keep an audit trail of message ID, consumer ID, transport cursor, and lifecycle transitions without logging secrets or full sensitive context.
- A message requesting a privileged action is only a request. It must be evaluated against the same independent authorization gate as a direct user request.

## Acceptance gates (initial design checklist; current implementation status is summarized in the 2026-12-22 section below)

- [ ] Schema validator and malformed/oversized message tests.
- [ ] Per-consumer cursor and deduplication tests, including replay after crash.
- [ ] Transport failure/auth failure returns `unknown`, not an empty stream.
- [ ] Multiple consumers can read independently without consuming one another's messages.
- [ ] Checkpoint schema and version compatibility tests.
- [ ] Resume/reboot tests for stale heads, missing checkpoint, replay, and interrupted cursor writes.
- [ ] MiM privacy-isolation tests prove private personal memory is never exported.
- [ ] Supported Claude session hook is identified and implemented.
- [ ] Evidence proves a fetched message reaches an active session context.
- [ ] Inactive-session behavior leaves messages pending.
- [ ] Permission tests prove message content cannot authorize tools or bypass approval.
- [ ] CI passes at the exact PR head.

Until the Claude-side integration gates pass, describe this as a durable shared thread/protocol, not real-time brain delivery.


## Current pure checkpoint/cursor primitives

The current validator module also exposes offline-only helpers:

- `validateCursor`: checks a version-1 cursor scoped to one `consumer_id`, with a non-negative `last_sequence` and validated timestamp.
- `validateCheckpoint`: checks a bounded resume checkpoint containing session/consumer IDs, repository, branch, full commit SHA, cursor sequence, timestamp, and an optional short summary. It rejects unknown fields.
- `advanceCursor`: returns a new cursor only when the sequence is monotonic; it does not persist state.
- `readAfterCursor`: filters validated, deduplicated envelopes after the supplied consumer cursor and sorts by sequence. Passing another consumer's cursor does not mutate or consume the first consumer's view.

These are pure helpers only. They do not read Issue #204, write cursor files, persist checkpoints, or connect to Claude hooks. The opt-in Claude Code consumer now derives each session cursor from contiguous acknowledged/completed records in the local delivery ledger. It does not persist a separate cursor file and does not advance past unacknowledged messages. A crash before acknowledgement safely replays the pending message; the ledger records the hook-output and receipt lifecycle.


## Evidence-gated delivery ledger primitives

The pure validator module exposes `validateDelivery` and `advanceDelivery` for a consumer-scoped lifecycle record:

`posted → fetched → hook_output_emitted → injected → seen → acknowledged → completed`

- Each record is keyed by immutable `message_id` plus `consumer_id`; the consumer identity must remain explicit.
- Every state transition requires a bounded, non-empty evidence reference and a valid timestamp.
- New sequence-bearing transport records advance exactly one state at a time. Sequence-less legacy records retain the historical `fetched → injected` compatibility transition; the new Claude consumer always writes a sequence and therefore requires `hook_output_emitted` before `injected`. Skipping `seen` before `acknowledged` remains rejected.
- Cursor and delivery timestamps cannot move backwards; stale replay metadata is rejected rather than overwriting newer progress.
- An exact replay of the same state, timestamp, and evidence is idempotent; a conflicting same-state update is rejected.
- `injected` evidence must be produced by a real supported session hook/consumer. A GitHub post or successful fetch is not injection evidence.
- `completed` evidence should point to the result/commit/test artifact, not merely a completion claim.

These helpers validate transitions only. They do not persist a ledger, authenticate evidence, prove that a hook actually ran, or provide atomic writes. A future adapter must persist append-only transition records atomically and independently verify evidence before marking a state. Never advance a durable consumer cursor merely because a message was fetched if the chosen delivery policy requires successful injection/acknowledgement first.


## Local durable delivery ledger adapter

`delivery-store.js` provides an opt-in local persistence primitive; it is not a transport or a Claude hook.

- The ledger is newline-delimited JSON with monotonically increasing ledger sequence numbers and a SHA-256 hash chain. The first previous hash is 64 zeroes.
- Each append is guarded by an exclusive sibling lock file (`.lock`), writes one bounded record, and calls `fsync` on the ledger file before releasing the lock.
- A delivery key is the pair `message_id + consumer_id`. The first record for a key must be `posted`; later records must be the next valid lifecycle transition.
- Exact duplicate transitions are idempotent and do not append another record.
- Recovery replays and validates every record, the sequence, prior-hash link, digest, delivery schema, and transition order. Unknown outer fields, malformed JSON, a hash mismatch, or a partial final line fail closed. Symlink ledger paths are rejected, and recovery is bounded to 64 MiB.
- The caller must provide an existing local directory and must protect it with appropriate OS-level access controls. The ledger contains operational metadata/evidence references only; never put secrets, credentials, message bodies, or MiM private memory in it.

Operational limitations: this adapter is single-host local storage, not shared multi-device storage. A process crash can leave a stale lock file or a partial final line; both intentionally block further writes until an operator inspects and repairs the file. It does not automatically truncate, rewrite, or guess missing data. The lock prevents concurrent cooperating writers, not hostile processes with filesystem access. File-level fsync is used; power-loss durability of directory-entry creation and behavior on non-POSIX filesystems still require platform-specific validation.

The local delivery ledger is now called by the opt-in Claude Code hook for structured House Bus comments. It is not wired into House build or an always-on polling worker. The House UI must not infer `injected` from a durable ledger append or `hook_output_emitted`; only separately verified Claude session evidence can establish that state.


## Current implementation boundary — 2026-12-22

The following code exists and must be reused rather than duplicated:

- `house/conversation-bus.js` validates envelopes, deduplicates messages, reads after a consumer cursor, validates checkpoints, and models monotonic delivery-state transitions. It is a pure contract module; it does not publish to GitHub or deliver to a model session.
- `house/delivery-store.js` provides hash-chained persistence for delivery transitions and is now called by the opt-in Claude Code consumer. Its presence still does not prove that a live Claude session accepted the returned context.
- `house/clone-thinking-adapter.js` composes approved Purple House personas with the existing Mini-Agent session contract.
- `house/clone-thinking-bus-adapter.js` (PR #313) composes a proposed Council session into a schema-valid House `task` envelope. It requires the caller/transport to provide message ID, sequence, timestamp, an approved summary, and an approval reference. It exports only the approved summary and bounded persona/participant/role/phase routing data; it does not serialize the raw session objective, provider labels, context allowlists, capabilities, memory, or credentials.

Important boundaries:

- The bus adapter does not publish, persist, advance a cursor, inject context, record acknowledgement, dispatch a provider, or execute a task.
- `requires_ack: true` is only a request for acknowledgement in the envelope; it is not evidence that anyone received or acknowledged the message.
- The approval reference and approved summary are caller-supplied assertions. The adapter does not authenticate them; host-side owner authorization remains authoritative.
- Issue #204's opt-in Claude Code hook can fetch bounded comments and return `additionalContext` when installed and invoked. Live session receipt and acknowledgement still require observable Claude-side evidence.
- Keep MiM private memory separate from this shared transport. Do not copy private memory, credentials, or raw internal objectives into the bus.

## ChatGPT-led producer and opt-in Claude consumer — 2026-12-22

The first runtime adapter now connects the existing components without adding another scheduler or memory system:

- **Producer:** ChatGPT uses the existing GitHub-connected operator capability to post a structured House Bus comment to Issue #204. This is an explicit operator action, not an always-on producer service.
- **Transport:** the issue comment is the durable shared record. The wrapper is `<!-- NINO-HOUSE-BUS/1 task_id=... -->` followed by one fenced JSON envelope. Sequence values are monotonic and gap-free within each task ID; message IDs remain stable across retries.
- **Consumer:** the existing opt-in `tools/claude-session-bridge.js` parses only matching task IDs and schema-valid `assistant`/`house`/`task` envelopes requiring acknowledgement, fetches at most three pages, and emits at most two pending messages per hook invocation as untrusted `additionalContext`. Sender/lane labels constrain routing but do not authenticate authorship.
- **Consumer identity:** each Claude Code session/task pair is scoped as `claude-code:<session_id>:<task_id_sha256_prefix>`. This prevents two task-local sequence streams in one session from sharing a cursor; separate sessions also have independent histories.
- **Local evidence:** the hook reuses `house/delivery-store.js` at `~/.nino/house-delivery-ledger.jsonl` (or an explicitly configured path). The append-only hash-chain ledger stores metadata/evidence references only, not message content or private memory. Its unkeyed hash chain detects accidental corruption/reordering; it is not tamper-proof against a local actor with file access and is not an authentication/authorization source.
- **Cursor policy:** the cursor is derived from contiguous `acknowledged`/`completed` sequence numbers for that consumer. Unacknowledged messages are replayed. Sequence collisions, gaps, missing pending messages outside the bounded fetch window, malformed envelopes, or ledger errors stop bus delivery and leave status unknown.
- **Receipt policy:** the hook records `posted`, `fetched`, and `hook_output_emitted`. It never equates hook output with injection. Separate `NINO-HOUSE-RECEIPT/1` comments can advance `injected`, `seen`, `acknowledged`, and `completed` only in order and with matching message/consumer/sequence evidence references. The cursor advances only after acknowledged/completed, not after injection or seen.

Important limitations remain:

- The repository does not install the hook. A trusted local interactive Claude Code workspace must opt in and verify the hook output through Claude Code debug/session evidence.
- Receipt comments are self-asserted evidence references, not cryptographic attestations. GitHub login does not authenticate a human owner and cannot authorize tools or capabilities.
- The ChatGPT producer is the existing connected operator path, not a new background service. The consumer runs only on `SessionStart` and explicit `NINO sync` prompts; it does not wake idle sessions or poll continuously.
- The local ledger is single-host. It is not shared between devices or ChatGPT sessions.
- Tests can prove parser, cursor, ledger, replay, and hook-output behavior with a stubbed transport. They cannot prove that a live Claude Code session accepted or acted on the context.

The remaining proof is a real, opt-in Claude Code session run that captures the exact message ID, session ID, hook event, accepted `additionalContext`, explicit acknowledgement, and subsequent completion evidence. Do not claim end-to-end live delivery before that proof. Do not add a second scheduler, publisher, consumer engine, or memory store.


## Claude House lane ownership

The House coordination workstream is governed by [Claude House Lane](../docs/CLAUDE_HOUSE_LANE.md). Changes to envelopes, cursors, checkpoints or Claude-side adapters should use a dedicated lane PR. The bus remains a durable transport: posting a message does not prove that a live Claude consumer fetched or injected it. This lane contract does not grant tool permissions or change the existing delivery-state definitions.
