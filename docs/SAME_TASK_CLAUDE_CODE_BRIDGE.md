# Claude Code same-task inbox bridge

Status: implemented as an opt-in, read-only local hook. It is not installed or activated by this repository, is not a Claude.ai Custom Connector, and does not wake an idle session.

## Purpose

The bridge gives a local Claude Code session a bounded snapshot of the same owner-authorized task thread that ChatGPT is using. Both agents can work on one objective and exchange findings through the same GitHub Issue; the bridge does not assign separate app/CI tasks.

Current defaults:
- Repository: \`NINO-MARIO/NINO\`
- Shared transport: Issue #204
- Task selector: \`NINO_COLLAB_TASK_ID\`
- Owner author: \`NINO-MARIO\`

Only comments that contain the exact task ID and are authored by the repository owner are included by default. Additional peer GitHub logins may be allowlisted explicitly with \`NINO_COLLAB_PEER_LOGINS\`; peer comments are labeled as review data, not owner instructions. Do not add a login until its ownership is independently verified.

## What the hook does

- On \`SessionStart\`, fetches one bounded page of public Issue #204 comments.
- On \`UserPromptSubmit\`, refreshes only when the submitted prompt contains \`NINO sync\`, \`NINO inbox\`, \`NINO status\`, or the configured task ID. Ordinary prompts do not cause network requests.
- Filters comments to the exact task ID and allowed authors, caps comment count/body/context size, and redacts common credential patterns.
- Returns \`hookSpecificOutput.additionalContext\` for the matching Claude Code event.
- Fails open: network or parsing errors do not block the user's prompt.
- Performs no GitHub writes, file edits, terminal commands, provider calls, or permission grants.

It does not prove that Claude read the context, acknowledge the task, finish the review, or wake an idle session. Confirm hook delivery in Claude Code's debug log. A separate explicit task acknowledgement and review result are still required.

## Opt-in installation

No active \`.claude/settings.json\` is committed. This is intentional: command hooks run with the user's permissions, and project settings can run automatically in non-interactive \`-p\`/SDK sessions. Review the script first and install only in a local, trusted interactive Claude Code workspace.

1. Set the shared task ID in the environment before starting Claude Code.

PowerShell:

\`\`\`powershell
$env:NINO_COLLAB_TASK_ID = "nino-honey-room-review-2026-12-21-01"
claude
\`\`\`

macOS/Linux:

\`\`\`sh
NINO_COLLAB_TASK_ID=nino-honey-room-review-2026-12-21-01 claude
\`\`\`

Optional peer allowlist (only after verifying the GitHub login):

\`\`\`sh
NINO_COLLAB_PEER_LOGINS=verified-reviewer-login
\`\`\`

2. Merge this hook fragment into the user's local \`.claude/settings.local.json\`. Preserve any existing settings; do not overwrite the file.

\`\`\`json
{
  "hooks": {
    "SessionStart": [
      {
        "matcher": "startup|resume|clear|compact|fork",
        "hooks": [
          {
            "type": "command",
            "command": "node",
            "args": ["\${CLAUDE_PROJECT_DIR}/tools/claude-session-bridge.js"],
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
            "command": "node",
            "args": ["\${CLAUDE_PROJECT_DIR}/tools/claude-session-bridge.js"],
            "timeout": 8
          }
        ]
      }
    ]
  }
}
\`\`\`

3. Start a new interactive session in the trusted repository. Use \`NINO sync\` in a prompt to request a mid-session refresh.
4. Inspect \`/hooks\` and the Claude Code debug log to verify the hook ran and its \`additionalContext\` was accepted.
5. Ask Claude to acknowledge the exact task ID and head in Issue #204. The bridge itself never posts acknowledgements.

## Delivery evidence

Keep these states separate:

- \`posted\`: owner comment exists on Issue #204.
- \`fetched\`: this bridge successfully read the matching comment list.
- \`hook_output_emitted\`: the script returned \`additionalContext\`.
- \`injected\`: only claim after Claude Code debug/session evidence confirms delivery.
- \`acknowledged\`: only claim after an explicit matching task acknowledgement.
- \`completed\`: only claim after the requested work and review are complete.

Do not collapse these states. GitHub transport alone does not prove session receipt.

## Privacy and security boundaries

- The current implementation reads only the public repository's Issue #204 comments. It does not request or store GitHub credentials.
- Do not put secrets, access tokens, private MiM memory, hidden prompts, or private chain-of-thought in Issue comments.
- Owner comments define the task context; peer comments are review data only. All issue content remains untrusted with respect to security policy and capabilities.
- The hook cannot grant repository read/write privileges. Existing File Guardrails, PROT, owner approval, and protected-path rules remain authoritative.
- It does not change or patch PR #205, and it does not replace the existing Mini-Agent Council or Conversation Bus.
- This is a local Claude Code bridge only. Claude.ai website sessions require a separately designed and authorized remote MCP connector; this script does not support them.

## Validation

Run:

\`\`\`sh
node tools/test/claude-session-bridge.test.js
node tools/test/web.test.js
\`\`\`

Tests use a stubbed fetch function; they do not contact GitHub or a live Claude session.

## Official Claude Code hook reference

- [Hooks reference](https://code.claude.com/docs/en/hooks)
- [Hooks guide](https://code.claude.com/docs/en/hooks-guide)
