# Universal Status Command Policy

**Canonical Thai commands:** `รายงานความคืบหน้า` and `สเตตัส`.

These exact phrases are global NINO repository commands. They are equivalent aliases for one operation: **read-only, evidence-first current-status inspection and reporting**. Every AI provider, repository agent, skill, bot, operator handoff, and connected NINO chat surface that can read repository instructions MUST recognize both exact phrases. Matching is case-insensitive where the transport supports it; preserve the exact Thai spelling.

## Required routing

1. Route either phrase to [GIDEON Visual Situational Intelligence (GVSI)](GIDEON_VISUAL_SITUATIONAL_INTELLIGENCE.md) and the [shared GVSI skill](../skills/system/repo-self/visual-situational-intelligence/Skill.md).
2. For NINO repository status, read live GitHub state: current `main` SHA, complete open-PR inventory, each PR's base/head SHA and ancestry, exact-head checks/workflow runs, relevant reviews, and current build/task evidence. Refresh volatile refs before reporting.
3. Use evidence labels `Verified`, `Partial`, `Unknown`, `Stale`, and `Failed` distinctly. Missing or inaccessible evidence is never zero, success, or proof of absence.
4. Report facts, inferences, limitations, and next safe action separately. Never invent a status, timestamp, test, artifact, or percentage.
5. Keep the command read-only. A status request MUST NOT create or modify Issues, PRs, branches, commits, task cards, releases, settings, deployments, or the inspected system. It MUST NOT merge, deploy, restart, repair, or change configuration.
6. The command does not grant permissions, credentials, tools, runtime availability, or transport connectivity. Use only authenticated tools actually available in the current session. If no adapter/transport exists, state `NOT_AVAILABLE`; do not pretend the message reached another runtime.
7. Do not expose secrets, private keys, tokens, raw private data, or private chain-of-thought. Follow the GVSI evidence, SVG security, workspace, and cleanup contracts.

## Cross-AI report retrieval (required)

The shared report is produced by the existing **NINO Repository Intelligence** GitHub Actions workflow; do not start a second Runtime or ask the user to relay a bot message.

1. Read the live default-branch SHA first. List recent Actions runs for branch `main` and select the newest successful run of `.github/workflows/repo-intelligence.yml` whose `head_branch` is `main` and whose `head_sha` equals that live SHA. Ignore PR-branch runs for canonical current status.
2. List artifacts for that run and select the unexpired artifact named `nino-repository-intelligence-{run_id}-{run_attempt}`. It contains `repo-intelligence.md` (human report) and `repo-intelligence.json` (machine-readable evidence).
3. Download and read the artifact using the AI's authenticated GitHub connector/API with Actions read access. Show the report's `observed_at` and `snapshot_main_sha` (displayed as Main SHA in Markdown) in the chat; corroborate volatile PR/check data against live GitHub before making a current claim.
4. The workflow retains artifacts for 14 days. If the run, artifact, permission, or download is unavailable—or its SHA does not match live `main`—label the report `Unknown` or `Stale` and say why. Never substitute a PR artifact or an older snapshot as current.
5. This retrieval is read-only. Scheduled/manual workflow execution produces the report independently; typing either Thai command only reads it and must not trigger writes, builds, deployments, or Runtime commands.

This contract is provider-neutral: ChatGPT, Claude, Gemini, or another AI can perform the same read when it has authenticated read access to this repository and its Actions artifacts. Repository instructions alone do not grant that access.

## Universal entrypoint requirement

- Repository root: `AGENTS.md`, `SKILLS.md`, `Skill.md`, `llms.txt`, and `README.md`.
- Agent handoff and session entry: `HANDOFF.md` and `docs/NINO_OPERATOR_START_HERE.md`.
- Provider lanes: `docs/CHATGPT_TOOLS_LANE.md` and `docs/CLAUDE_HOUSE_LANE.md`.
- Skill routing: `skills/system/repo-self/visual-situational-intelligence/Skill.md` and the universal skill index.
- Any new bot-facing policy, prompt, skill index, agent instruction, or provider lane MUST link to this policy and preserve both exact trigger phrases. Do not duplicate divergent definitions; this document is canonical.

## Important distinction

These repository instructions make the commands durable for agents that read this repository. They do **not** by themselves create automatic message delivery from ChatGPT to NINO Runtime, MiM, Claude, Gemini, or any other external session. Such transport exists only when a verified ingress/adapter and its authorization/tests are implemented.

## Acceptance tests

A compliant agent must:
- Recognize either exact Thai phrase as the same status command.
- Route both phrases to the same GVSI protocol.
- Perform no mutation during status reporting.
- Re-fetch live evidence and bind checks to exact revisions.
- State unavailable transport or tools honestly.
- Produce equivalent status behavior for both aliases.
