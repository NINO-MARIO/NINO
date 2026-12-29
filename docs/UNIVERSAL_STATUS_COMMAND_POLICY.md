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

The canonical human-readable report surface is the existing **บ้านของ Claude: แจ้งเตือนสถานะรีโป** workflow at [house-notify.yml](../.github/workflows/house-notify.yml). Its Job Summary is the single shared report that ChatGPT, Claude, Gemini, and other agents should use; its existing PR comment is updated in place and must not be duplicated. The former `repo-intelligence.yml` producer is now tests-only and is not a report or artifact fallback. Do not create another status-notification workflow or a competing House report.

**โดราเอมอน (NINO Realtime Status Bot)** is the evidence producer, not a second report surface. It observes pushes on development branches (excluding its own nino-live-status feed branch), trusted PR lifecycle events, PR reviews and review comments, check-run creation/completion, commit statuses, all 20 non-House/non-Doraemon repository workflows, branch-protection changes, issue activity, deployments, releases, branch creation/deletion, and a five-minute safety refresh. It accepts check-run events from external GitHub Apps only; GitHub Actions-owned workflow lifecycles are captured by workflow_run, avoiding duplicate scans and the House → Doraemon → House feedback loop. A redacted repository-event ledger stores stable event IDs, type, state, revision time and actor metadata from GitHub's Events API without comment bodies or raw issue text; the last trigger event is retained across scheduled no-change scans. The Events API exposes only a bounded recent window (maximum 300 records), so its event-history domain is always Partial; inaccessible history is Unknown, never an empty-clean claim. It publishes the machine-readable snapshot to the dedicated public branch nino-live-status as repo-intelligence.json and repo-intelligence.md. The branch is a data feed, not a development branch; do not open PRs from it or execute code from it.

The existing House workflow consumes that feed and appends a **โดราเอมอน · Repository Intelligence** section to the same Job Summary and the same updatable PR comment. It independently checks live refs/heads/main, the Bot's internal Main consistency, and the five-minute freshness window. Feed/API failure is displayed as UNKNOWN; it must not fail closed by hiding the rest of the House report or silently reuse stale data as current. This is a read-only consumer integration, not a new notification bot.
After every completed Doraemon inspection (whether it publishes a changed feed or confirms no meaningful change), House listens to that exact `workflow_run` completion event and refreshes the shared Job Summary plus every existing marked comment on open PRs. This is event-driven fan-out from the existing producer, not a second schedule or polling loop. PR lifecycle events, including close/merge, create or refresh that PR's single marked entrypoint; feed-refresh events only update existing comments and never create duplicates.
Doraemon's repository-wide snapshot workflow uses one concurrency group with `cancel-in-progress: false`: one evidence collection runs at a time, GitHub retains at most one pending run, and a newer event replaces the older pending run. An active collection is not canceled midway through publication, and the workflow does not accumulate an unbounded API-request backlog. The producer aims to publish the newest consistent Main/PR-head snapshot, not every obsolete intermediate event.

Every House report must begin with the exact visible line **รายงานจาก โดราเอมอน:**. The raw PR comment may contain the stable `<!-- house-notify -->` marker before that visible line; the marker is only for idempotent update-in-place behavior. Print the full verified Main SHA in the report. PR number is a display/navigation identifier, never the identity of a repository snapshot: bind status and checks to the observed Main SHA and each exact PR head SHA.

**Workflow trust boundary:** the `pull_request` House test job runs the PR merge ref with `contents: read` only. Privileged PR-comment publication runs from the existing workflow's `pull_request_target` event, whose workflow definition comes from the base branch; it checks out the latest trusted `main` (never the PR head), builds the canonical House report from that trusted checkout, independently verifies both Main SHA and the live PR head SHA before collection and again before publication, and alone receives `pull-requests: write` to update the one marked comment. The two event paths are intentionally separate; the comment is a status/agent entrypoint, not a substitute for PR CI approval or proof of model-session receipt. Do not combine privileged comment publication with checkout or execution of PR-controlled code. Keep this in the existing House workflow; do not create another bot, scheduler, or notification workflow.

1. For a user-facing NINO status request, open the latest [House Summary workflow run](https://github.com/NINO-MARIO/NINO/actions/workflows/house-notify.yml) and use its Job Summary as the primary human-readable report.
2. Read the live Main SHA from GitHub and the Bot feed at https://raw.githubusercontent.com/NINO-MARIO/NINO/nino-live-status/repo-intelligence.json when validating or expanding evidence.
3. Require main_consistency.stable === true, main_consistency.confirmed_main_sha === snapshot_main_sha, and snapshot_main_sha to equal the freshly read live Main SHA before treating the feed as current.
4. Show observed_at, snapshot_main_sha, and snapshot age. Re-fetch volatile PR/check/run state when it matters to the specific claim. If the snapshot is older than five minutes, label it STALE even if its SHA still matches.
5. If the live branch feed is unavailable, stale, or SHA-mismatched, report Unknown/Stale. The former six-hour Repository Intelligence artifact workflow is now tests-only and must never be used as a fallback or as current evidence.
6. If neither the House Summary nor a matching feed/artifact is accessible, report Unknown and explain the missing permission, run, or feed. Never infer zero from unavailable evidence.

The collector paginates the large run, artifact, and release histories up to the configured history page cap (100 records per page); operators can set NINO_STATUS_HISTORY_PAGE_CAP from 3 through 20 to widen or narrow this bounded scan. The Events API history is separately capped at 300 records and always Partial. The exact caps and domains are recorded in each snapshot's pagination_policy, and capped inventories remain Partial rather than being presented as complete.

The standalone dashboard polls the live branch feed every 15 seconds and independently fetches the current refs/heads/main SHA on first load, when a feed SHA changes, and at most once every five minutes while it remains unchanged. This avoids spending GitHub's unauthenticated API quota on every 15-second feed poll. It may label a snapshot LIVE only when the Bot's internal start/end SHA is stable, snapshot_main_sha equals the latest independently fetched live Main SHA, and observed_at is no more than five minutes old (allowing at most 60 seconds of clock skew). A SHA mismatch is OUT OF SYNC; an over-age snapshot is STALE; invalid/missing timestamps or unavailable live Main verification are UNKNOWN. These states must not be rendered as current success.

The House workflow remains the report/presentation layer; the Realtime Status Bot remains the feed producer. Typing either Thai command only reads the latest House Summary and corroborating evidence. It MUST NOT trigger a workflow, commit, deployment, or Runtime command.

This contract is provider-neutral: ChatGPT, Claude, Gemini, or another AI should consume the same House Summary and underlying feed when it has GitHub/raw-content access. Repository instructions alone do not grant that access.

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


## External infrastructure boundary

Status reporting and dashboard delivery remain repository-first. Follow [External Infrastructure Boundary Policy](EXTERNAL_INFRASTRUCTURE_BOUNDARY_POLICY.md): connected provider plugins are capabilities, not authorization; default execution surface is `GITHUB_REPOSITORY_ONLY`; status requests never provision or deploy; and no external resource may be created or changed without explicit, action-specific user authorization.
