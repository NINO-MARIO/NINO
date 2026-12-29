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

## Cross-AI live report retrieval (required)

The canonical producer is **NINO Realtime Status Bot** at .github/workflows/realtime-status-bot.yml. It collects current GitHub evidence on Main pushes, trusted PR lifecycle events, workflow/check/status/deployment events, issue activity, and a five-minute safety refresh. It publishes the latest verified snapshot to the dedicated public branch nino-live-status as repo-intelligence.json and repo-intelligence.md. The branch is a machine-readable status feed, not a development branch; do not open PRs from it or execute code from it.

1. Read live main SHA from GitHub, then read https://raw.githubusercontent.com/NINO-MARIO/NINO/nino-live-status/repo-intelligence.json (or the same file through the authenticated GitHub connector).
2. Require main_consistency.stable === true, main_consistency.confirmed_main_sha === snapshot_main_sha, and snapshot_main_sha to equal the freshly read live main SHA before treating the snapshot as current.
3. Show observed_at, snapshot_main_sha, and the age of the snapshot. Re-fetch volatile PR/check/run state when it matters to the specific claim. If the snapshot is older than five minutes, label it Stale even if its SHA still matches.
4. If the live branch feed is unavailable or stale, use the newest successful canonical artifact from .github/workflows/repo-intelligence.yml only as a clearly labelled fallback. Select a run on branch main whose head_sha equals live main, then its unexpired nino-repository-intelligence-{run_id}-{run_attempt} artifact. Never substitute a PR artifact or an older snapshot as current.
5. If neither feed nor a matching artifact is accessible, report Unknown and explain the missing permission, run, or feed. Never infer zero from unavailable evidence.

The collector paginates the large run, artifact, and release histories up to five pages by default (100 records per page); operators can set `NINO_STATUS_HISTORY_PAGE_CAP` from 3 through 20 to widen or narrow this bounded scan. The exact cap and domains are recorded in each snapshot's `pagination_policy`, and capped inventories remain `Partial` rather than being presented as complete.

The dashboard polls the live branch feed every 15 seconds and independently fetches the current `refs/heads/main` SHA on first load, when a feed SHA changes, and at most once every five minutes while it remains unchanged. This avoids spending GitHub's unauthenticated API quota on every 15-second feed poll. It may label a snapshot `LIVE` only when the Bot's internal start/end SHA is stable, `snapshot_main_sha` equals the latest independently fetched live Main SHA, and `observed_at` is no more than five minutes old (allowing at most 60 seconds of clock skew). A SHA mismatch is `OUT OF SYNC`; an over-age snapshot is `STALE`; invalid/missing timestamps or unavailable live Main verification are `UNKNOWN`. These states must not be rendered as current success. This is event-driven near-real-time reporting with a five-minute fallback refresh, not a continuous socket stream; GitHub Actions scheduling, queueing, API latency, and public API rate limits can delay updates.

This retrieval is read-only. The bot's scheduled/event-triggered producer independently writes only the dedicated status branch and audit artifact; typing either Thai command only reads status and MUST NOT trigger a workflow, commit, deployment, or Runtime command.

This contract is provider-neutral: ChatGPT, Claude, Gemini, or another AI can read the same live JSON feed when it has GitHub/raw-content access. Repository instructions alone do not grant that access.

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
