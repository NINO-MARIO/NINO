# Claude Code same-task inbox bridge

Status: implemented as an opt-in, read-only local hook. It is not installed or activated by this repository, is not a Claude.ai Custom Connector, and does not wake an idle session.

## Purpose

The bridge gives a local Claude Code session a bounded snapshot of the same task thread that ChatGPT is using. Both agents can work on one objective and exchange findings through the same GitHub Issue; the bridge does not assign separate app/CI tasks.

Current defaults:
- Repository: `NINO-MARIO/NINO`
- Shared transport: Issue #204
- Task selector: `NINO_COLLAB_TASK_ID`
- Author identity: preserved as attribution only; never used as authority

Every comment containing the exact task ID is included regardless of GitHub login. The login is displayed only as attribution. There is no owner/peer privilege classification because the owner and agents share the same GitHub account.

## What the hook does

- On `SessionStart`, fetches one bounded page of public Issue #204 comments.
- On `UserPromptSubmit`, refreshes only when the submitted prompt contains `NINO sync`, `NINO inbox`, `NINO status`, or the configured task ID. Ordinary prompts do not cause network requests.
- Filters comments to the exact task ID only, caps comment count/body/context size, and redacts common credential patterns.
- Returns `hookSpecificOutput.additionalContext` for the matching Claude Code event.
- Fails open: network or parsing errors do not block the user's prompt.
- Performs no GitHub writes, file edits, terminal commands, provider calls, or permission grants.

It does not prove that Claude read the context, acknowledge the task, finish the review, or wake an idle session. Confirm hook delivery in Claude Code's debug log. A separate explicit task acknowledgement and review result are still required.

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
6. Ask Claude to acknowledge the exact task ID and head in Issue #204. The bridge itself never posts acknowledgements.

## Delivery evidence

Keep these states separate:

- `posted`: owner comment exists on Issue #204.
- `fetched`: this bridge successfully read the matching comment list.
- `hook_output_emitted`: the script returned `additionalContext`.
- `injected`: only claim after Claude Code debug/session evidence confirms delivery.
- `acknowledged`: only claim after an explicit matching task acknowledgement.
- `completed`: only claim after the requested work and review are complete.

Do not collapse these states. GitHub transport alone does not prove session receipt.

## Privacy and security boundaries

- The current implementation reads only the public repository's Issue #204 comments. It does not request or store GitHub credentials.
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
