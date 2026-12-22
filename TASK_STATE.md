# NINO Task State

> Operational snapshot. Update at session start, after meaningful task transitions, after every PR head change, and immediately after every merge. This is not a historical decision log.

## Snapshot

- Updated: 2026-12-22
- Repository: **NINO-MARIO/NINO**
- Remote source of truth: **origin/main** on GitHub
- Last verified main SHA at snapshot: **95c6fa4cd0f0fee23efe82ad4bae2ed1cd3a53f6**
- Current documentation work branch: **docs/nino-project-operating-system-2026-12-22**
- Current PR: [#329](https://github.com/NINO-MARIO/NINO/pull/329), open, base main at 95c6fa4cd0f0fee23efe82ad4bae2ed1cd3a53f6; initial head at PR creation cb9725957c67e80deffc3174ee3a057511a5132e (fetch live PR metadata for the current head after any update)
- Host Terminal Agent shell in this ChatGPT session: **NOT_AVAILABLE** (GitHub API connector only; no local shell/checkout was exposed)
- In-app Console Terminal: separate Android runtime; not attached to this ChatGPT session
- Default host workspace from docs/TERMINAL_AGENT_WORKSPACE.md: **~/.cache/nino-terminal-agent** (may be overridden by NINO_WORKSPACE; verify on the host)

## Verified recent integration

| Change | Result | Exact commit |
|---|---|---|
| PR [#327](https://github.com/NINO-MARIO/NINO/pull/327) | Merged to main; Android UI/memory-resilience change | **3d4421646b4390ce3b7ba8aaa9b87bb7ed652697** |
| PR [#328](https://github.com/NINO-MARIO/NINO/pull/328) | Merged to main; documentation/operator continuity change | **95c6fa4cd0f0fee23efe82ad4bae2ed1cd3a53f6** |

## Required location marker — fill on every session

Do not leave this section implied. Record the actual state discovered in the current session.

| Field | Required value |
|---|---|
| GitHub repo | **NINO-MARIO/NINO** |
| Remote main branch + SHA | exact branch head SHA from GitHub |
| Host terminal available? | **YES / NO / UNKNOWN** |
| Host terminal cwd | exact pwd, or **NOT_AVAILABLE** |
| Git checkout root | exact git rev-parse --show-toplevel, or **NOT_AVAILABLE** |
| Current local branch | exact git branch --show-current, or **NOT_AVAILABLE** |
| Worktree status | clean/dirty plus git status --short, or **NOT_AVAILABLE** |
| Worktree list | output of git worktree list, or **NOT_AVAILABLE** |
| Candidate branch/PR | name, PR URL, base SHA and head SHA, or **NONE** |
| Current task | one sentence |
| Next safe action | one concrete action |

## PR lifecycle checklist

### Before opening or updating a PR
- Fetch live main and record its exact SHA.
- Record branch name, base SHA, head SHA, changed files and PR URL/number.
- Confirm the worktree is isolated; do not work directly on main.
- Re-check the current PR head after every push/update.
- Check workflow runs and required checks for that exact head SHA; stale green checks do not count.

### After every PR merge
- Re-fetch the PR and verify merged=true, merge commit SHA, base branch and merged timestamp.
- Re-fetch main; record the new main SHA and verify it contains the merge commit.
- Record the PR number, URL, merge method and commit SHA in this file.
- Record the actual terminal/worktree location. If no host terminal exists, explicitly write NOT_AVAILABLE; never guess.
- Inspect workflow runs triggered by the merge. Update [BUILD_STATE.md](BUILD_STATE.md) with run ID, exact SHA, job conclusions, artifact/release links and skipped jobs.
- Do not say APK is current unless the APK workflow built the current source SHA and published the expected artifact.

## Current task at snapshot time

PR #329 adds the NINO Project Operating System documentation set, preserves existing architecture/skill sources, adds the owner-requested “ตัวแบกหลักของโปรเจกต์ NINO” section to README, and teaches future agents how to report terminal/main locations after every PR merge. The PR is open and exact-head CI is running; do not mark it merged until GitHub confirms.

## Evidence and handoff

- Live main branch was fetched from GitHub during this session.
- PR #327 and #328 are verified merged; see the table above.
- Host terminal and local checkout were not available in this session; GitHub API operations must not be described as local terminal execution.
- This snapshot is pre-merge for PR #329. Replace it with the post-merge main SHA, merge commit, terminal location marker, and merge-triggered workflow evidence after PR #329 is merged.
