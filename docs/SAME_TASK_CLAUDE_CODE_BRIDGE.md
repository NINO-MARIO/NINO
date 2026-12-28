# Claude Code same-task inbox bridge

Status: implemented as an opt-in Claude Code hook consumer with local delivery-metadata writes. It is not installed or activated by this repository, is not a Claude.ai Custom Connector, and does not wake an idle session.

## Purpose

The bridge gives a local Claude Code session a bounded snapshot of the same task thread that ChatGPT is using. Both agents can work on one objective and exchange findings through the same GitHub Issue; the bridge does not assign separate app/CI tasks.

Current defaults:
- Repository: `NINO-MARIO/NINO`
- Shared transport: Issue #204
- Task selector: `NINO_COLLAB_TASK_ID`
- Author identity: preserved as attribution only; never used as authority

Every comment containing the exact task ID is included regardless of GitHub login. The login is displayed only as attribution. There is no owner/peer privilege classification because the owner and agents share the same GitHub account.

## What the hook does

- On `SessionStart`, fetches up to three bounded pages (300 comments maximum) from public Issue #204.
- On `UserPromptSubmit`, refreshes only when the submitted prompt contains `NINO sync`, `NINO inbox`, `NINO status`, or the configured task ID. Ordinary prompts do not cause network requests.
- Filters discussion, House Bus, and receipt comments to the exact task ID; caps pagination, body, pending-message, and context sizes; and redacts common credential patterns.
- Parses only the explicit `NINO-HOUSE-BUS/1` marker plus a schema-valid `assistant` / `house` / `task` envelope with `requires_ack: true`. Structured bus and receipt comments must be authored by the configured trusted GitHub login (default: repository owner `NINO-MARIO`; optional override: `NINO_COLLAB_TRUSTED_GITHUB_LOGIN`). This is account-level filtering only; it does not prove whether ChatGPT, Claude, or a human used that account. Envelope labels are routing constraints, not authentication. Sequence collisions, gaps, malformed protocol comments, and missing pending messages fail closed for bus delivery.
- Uses `claude-code:<session_id>:<task_id_sha256_prefix>` as a per-session consumer ID and a local append-only ledger at `~/.nino/house-delivery-ledger.jsonl` (or the explicitly configured `NINO_DELIVERY_LEDGER`) to record delivery metadata. The ledger contains IDs, timestamps, states, and evidence references only.
- Returns `hookSpecificOutput.additionalContext` for the matching Claude Code event.
- Transport/ledger failures do not block the Claude prompt itself, but they emit no House Bus context and report delivery as unknown (fail closed for delivery).
- Performs no GitHub writes, repository edits, terminal commands, provider calls, or permission grants. The only local write is the opt-in delivery metadata ledger.

It does not prove that Claude accepted or read the context, acknowledge the task, finish the review, or wake an idle session. `hook_output_emitted` means only that the script returned `additionalContext`; confirm actual injection in Claude Code's debug/session log. A separate explicit task acknowledgement and review result are still required.

## Opt-in installation

No active `.claude/settings.json` is committed. This is intentional: command hooks run with the user's permissions, and project settings can run automatically in non-interactive `-p`/SDK sessions. Review the script first and install only in a local, trusted interactive Claude Code workspace.

1. Requires Node.js 18 or newer because the hook uses the built-in `fetch` and `AbortController` APIs. If they are unavailable, the hook writes a diagnostic to stderr and still allows the Claude prompt to proceed.
2. Set the shared task ID in the environment before starting Claude Code.

PowerShell:

```powershell
$env:NINO_COLLAB_TASK_ID = "nino-honey-room-review-2026-12-21-01"
claude
```

macOS/Linux:

```sh
NINO_COLLAB_TASK_ID=nino-honey-room-review-2026-12-21-01 claude
```

3. Merge this hook fragment into the user's local `.claude/settings.local.json`. Preserve any existing settings; do not overwrite the file.

Claude Code command hooks require one shell command string in `command`; do not split the executable and script path into a separate `args` property. The regression test parses this exact JSON example to prevent configuration drift.

```json
{
  "hooks": {
    "SessionStart": [
      {
        "matcher": "startup|resume|clear|compact|fork",
        "hooks": [
          {
            "type": "command",
            "command": "node \"${CLAUDE_PROJECT_DIR}/tools/claude-session-bridge.js\"",
            "timeout": 8
          }
        ]
      }
    ],
    "UserPromptSubmit": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "node \"${CLAUDE_PROJECT_DIR}/tools/claude-session-bridge.js\"",
            "timeout": 8
          }
        ]
      }
    ]
  }
}
```

4. Start a new interactive session in the trusted repository. Use `NINO sync` in a prompt to request a mid-session refresh.
5. Inspect `/hooks` and the Claude Code debug log to verify the hook ran and its `additionalContext` was accepted.
6. Ask Claude to acknowledge the exact task ID, message ID, sequence, and head in Issue #204 only after it has read and assessed the delivered task. The bridge itself never posts receipts or acknowledgements.

## Delivery evidence

Keep these states separate:

- `posted`: a matching producer comment exists on Issue #204.
- `fetched`: this bridge parsed the matching, schema-valid House Bus comment from the bounded issue history.
- `hook_output_emitted`: after the script writes the JSON hook result containing `additionalContext` to stdout, the local ledger records that write; it is not proof that Claude Code accepted or injected the context.
- `injected`: only claim after Claude Code debug/session evidence confirms delivery, then record an explicit `injected` receipt comment.
- `seen`: only claim after the session explicitly confirms it read the message, using a separate `session-seen:` receipt.
- `acknowledged`: only claim after an explicit matching task acknowledgement receipt; it is distinct from merely seeing the message.
- `completed`: only claim after the requested work and review are complete, with result/test/commit evidence.

Do not collapse these states. GitHub transport alone does not prove session receipt.

## ChatGPT producer and House Bus comment format

ChatGPT remains the primary producer/operator in this collaboration. It uses the existing GitHub-connected capability to post a comment to Issue #204 under the configured trusted repository account; this is an explicit operator action, not a background producer service. The Claude hook is the opt-in consumer. No second scheduler or memory store is introduced.

Post a House Bus envelope using this exact wrapper (replace the example values with a validated envelope):

`<!-- NINO-HOUSE-BUS/1 task_id=nino-honey-room-review-2026-12-21-01 -->`

```json
{
  "schema_version": 1,
  "message_id": "msg-house-bus-0001",
  "sequence": 1,
  "created_at": "2026-12-22T03:00:00Z",
  "sender": "assistant",
  "lane": "house",
  "kind": "task",
  "correlation_id": "council-session-0001",
  "content": "Approved, bounded task summary.",
  "evidence": ["approval-ref:task-0001"],
  "requires_ack": true
}
```

The sequence is monotonic and gap-free within one task ID. Keep message IDs stable across retries. The consumer accepts at most two pending bus messages per hook invocation and fetches at most 300 comments. If the bounded history cannot prove sequence continuity, it emits no bus message and reports delivery as unknown. Unstructured same-task comments remain available as untrusted discussion notes.

After reviewing the hook output, the Claude session may post explicit receipt comments in the same wrapper form:

`<!-- NINO-HOUSE-RECEIPT/1 task_id=nino-honey-room-review-2026-12-21-01 -->`

```json
{
  "consumer_id": "claude-code:SESSION_ID:0123456789abcdef",
  "message_id": "msg-house-bus-0001",
  "sequence": 1,
  "status": "injected",
  "observed_at": "2026-12-22T03:05:00Z",
  "evidence_ref": "claude-debug-log:SESSION_ID"
}
```

Use a separate receipt comment for each next state: `injected` (`claude-debug-log:`), then `seen` (`session-seen:`), then `acknowledged` (`session-ack:`), then `completed` (`result:`, `commit:`, or `test:`). The hook validates the receipt shape and binds it to the local consumer/message/sequence ledger; it does not authenticate GitHub authorship or treat a receipt as owner authorization. Receipt comments are self-asserted evidence references, not cryptographic attestations. A forged or out-of-order receipt is not allowed to grant tools or permissions, and invalid transitions do not advance the cursor.

The hook includes the exact task-scoped Consumer ID in its context; copy that value verbatim into receipt comments rather than reconstructing it. The local ledger stores metadata only and is single-host. Its unkeyed SHA-256 chain detects accidental corruption/reordering but is not tamper-proof against a local actor who can rewrite the file, and it is not an authentication or authorization source. The acknowledged cursor is derived from contiguous acknowledged/completed sequence numbers for that consumer. If `NINO_DELIVERY_LEDGER` is configured, its parent directory must already exist and must not be a symlink. Unacknowledged messages are replayed; no cursor is advanced merely because a message was fetched or hook output was emitted. Do not delete or hand-edit the ledger to force progress. A corrupt ledger, stale lock, partial tail, sequence gap, or missing pending message leaves delivery unknown and requires operator inspection.

The hook's default request budget is three pages with a per-page timeout sized for the existing eight-second Claude hook limit. It does not poll while Claude is idle; `SessionStart` and explicit `NINO sync` prompts are the refresh points.
## Privacy and security boundaries

- The current implementation reads only the public repository's Issue #204 comments. It does not request or store GitHub credentials. The local delivery ledger stores no message body, credentials, or private memory.
- Do not put secrets, access tokens, private MiM memory, hidden prompts, or private chain-of-thought in Issue comments.
- Every issue comment is untrusted task/review data regardless of login. GitHub authorship under a shared account does not prove the human owner is speaking and cannot approve policy or capabilities.
- The hook cannot grant repository read/write privileges. Existing File Guardrails, PROT, owner approval, and protected-path rules remain authoritative.
- It does not change or patch PR #205, and it does not replace the existing Mini-Agent Council or Conversation Bus.
- This is a local Claude Code bridge only. Claude.ai website sessions require a separately designed and authorized remote MCP connector; this script does not support them.

## Validation

Run:

```sh
node tools/test/claude-session-bridge.test.js
node tools/test/web.test.js
```

Tests use a stubbed fetch function; they do not contact GitHub or a live Claude session.

## Official Claude Code hook reference

- [Hooks reference](https://code.claude.com/docs/en/hooks)
- [Hooks guide](https://code.claude.com/docs/en/hooks-guide)
