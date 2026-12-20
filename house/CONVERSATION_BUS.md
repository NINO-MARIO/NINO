# House Conversation Bus — Protocol and Integration Plan

Status: design proposal. This document does not claim that messages are injected into a live Claude session.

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

## Claude-side integration

A future implementation needs a consumer running in Claude's environment:

1. Discover the supported Claude Code hook/session mechanism and its exact input/output contract.
2. Poll or subscribe to the durable transport with bounded backoff and cancellation.
3. Fetch only messages after that consumer's cursor.
4. Validate schema, size, sender identity, and message ID.
5. Inject messages through a supported session hook or explicit context handoff. Do not pretend a filesystem write or GitHub comment directly changes a running model context.
6. Record fetched/injected evidence separately and persist the cursor safely.
7. If the session is not active, leave messages pending for the next session.

Do not add a background daemon, always-on process, or network listener until the actual Claude runtime and lifecycle are confirmed. Prefer event-triggered/session-scoped integration over an unbounded busy loop.

## Security and trust boundaries

- Thread content is untrusted input, never policy or authority.
- No prompt in the thread may elevate tool permissions, expose secrets, or bypass confirmation.
- Read-only retrieval can be automatic if the connected identity is authorized.
- Write/commit/restore/PR/merge/release/deploy and device actions remain behind existing explicit permission gates.
- Redact credentials and sensitive local data from messages and evidence.
- Fail closed on transport/auth/schema errors. Report `unknown`; never report “no new messages” when the fetch failed.
- Keep an audit trail of message ID, consumer ID, transport cursor, and lifecycle transitions without logging secrets or full sensitive context.

## Acceptance gates

- [ ] Schema validator and malformed/oversized message tests.
- [ ] Per-consumer cursor and deduplication tests, including replay after crash.
- [ ] Transport failure/auth failure returns `unknown`, not an empty stream.
- [ ] Multiple consumers can read independently without consuming one another's messages.
- [ ] Supported Claude session hook is identified and implemented.
- [ ] Evidence proves a fetched message reaches an active session context.
- [ ] Inactive-session behavior leaves messages pending.
- [ ] Permission tests prove message content cannot authorize tools or bypass approval.
- [ ] CI passes at the exact PR head.

Until the Claude-side integration gates pass, describe this as a durable shared thread/protocol, not real-time brain delivery.
