# NINO Task State

> Operational snapshot, not the authority for live GitHub state. At the start of every session, fetch main, open PRs, exact PR heads, checks and workflow runs again. Update this file after meaningful transitions and every feature PR merge.

## Snapshot

- Updated: 2026-12-22, after PR #329 merge and workflow #927 completion.
- Repository: NINO-MARIO/NINO
- Last verified main SHA before this state-refresh PR: 2896670e67977b5e8e8c3fffd2161249ee026b5d
- Last verified merge: PR #329, merge commit 2896670e67977b5e8e8c3fffd2161249ee026b5d.
- Feature PR #329: merged. See https://github.com/NINO-MARIO/NINO/pull/329
- State-refresh branch: docs/update-project-state-after-pr329-2026-12-22
- Host Terminal Agent shell in this ChatGPT session: NOT_AVAILABLE (GitHub API connector only; no local shell/checkout exposed).
- Host terminal cwd / checkout root / local branch / worktree list: NOT_AVAILABLE.
- Android in-app Console Terminal: separate app runtime; not attached to this ChatGPT session.
- Documented default host workspace: ~/.cache/nino-terminal-agent, overridable by NINO_WORKSPACE; not verified to exist in this session.

## Verified recent integration

| PR | Result | Base SHA | Head SHA | Merge commit |
|---|---|---|---|---|
| [#327](https://github.com/NINO-MARIO/NINO/pull/327) | Merged; Android UI/memory resilience | pre-merge main | fd9a81576c7fb71e9afb950e50a367ec8f1ae270 | 3d4421646b4390ce3b7ba8aaa9b87bb7ed652697 |
| [#328](https://github.com/NINO-MARIO/NINO/pull/328) | Merged; docs/operator continuity | 3d4421646b4390ce3b7ba8aaa9b87bb7ed652697 | see live PR | 95c6fa4cd0f0fee23efe82ad4bae2ed1cd3a53f6 |
| [#329](https://github.com/NINO-MARIO/NINO/pull/329) | Merged; Project Operating System, README and location tracking | 95c6fa4cd0f0fee23efe82ad4bae2ed1cd3a53f6 | d445959ef3238724426bd4235e51cefec0d0f634 | 2896670e67977b5e8e8c3fffd2161249ee026b5d |

PR #329 used a merge commit. GitHub confirmed merged=true and main advanced to the merge SHA above. Its exact-head checks passed: Static checks, House, NDS WASM probe/build, Android local unit tests (PR only), Terminal Agent browser integration, and Trusted-base PR script admission. APK and OTA jobs were skipped in the PR workflow; post-merge OTA is recorded in BUILD_STATE.md.

## Required location marker — fill on every session

Do not infer a local terminal from a remote branch or previous chat.

| Field | Required value |
|---|---|
| GitHub repo | NINO-MARIO/NINO |
| Remote main branch + SHA | fetch live from GitHub |
| Host terminal available? | YES / NO / UNKNOWN |
| Host terminal cwd | exact pwd, or NOT_AVAILABLE |
| Git checkout root | exact git rev-parse --show-toplevel, or NOT_AVAILABLE |
| Current local branch | exact git branch --show-current, or NOT_AVAILABLE |
| Worktree status | clean/dirty plus git status --short, or NOT_AVAILABLE |
| Worktree list | output of git worktree list, or NOT_AVAILABLE |
| Terminal Agent workspace | actual path from live host shell, or NOT_AVAILABLE |
| Candidate branch/PR | name, URL, base SHA, head SHA, or NONE |
| Current task | one sentence |
| Next safe action | one concrete action |

## PR lifecycle checklist

### Before opening or updating a PR
- Fetch live main and record its exact SHA.
- Record branch name, base SHA, head SHA, changed files and PR URL/number.
- Confirm work is isolated from main.
- Re-fetch the PR head after every push/update.
- Check all required workflows on that exact head; stale green checks do not count.

### After every PR merge
- Re-fetch the PR and verify merged=true, merge commit SHA, base branch and merged timestamp.
- Re-fetch main; record the new main SHA and verify it contains the merge commit.
- Record PR number, URL, merge method and commit SHA.
- Record the actual terminal/worktree location, or explicit NOT_AVAILABLE.
- Inspect all merge-triggered workflow runs, job conclusions, skipped jobs, artifacts and releases.
- Update TASK_STATE.md and BUILD_STATE.md in a normal PR. A state snapshot is a checkpoint; live GitHub state always takes precedence on the next session.
- Do not say APK is current unless an APK job built and published an artifact from the claimed source SHA.

## Current project status

- PR #329's requested documentation work is merged.
- Root project entry files now include PROJECT_MAP.md, ARCHITECTURE.md, SKILLS.md, TASK_STATE.md and BUILD_STATE.md; DECISIONS.md remains the durable decision ledger.
- README contains the owner-requested “ตัวแบกหลักของโปรเจกต์ NINO” overview and five supplied image references.
- Operator Start Here distinguishes GitHub remote, host Terminal Agent workspace and Android in-app Console Terminal.
- Physical ARM64 install/upgrade, existing-app data preservation, MiM persistence, app handoff, memory-pressure and WebView renderer recovery remain device-validation items; no physical-device pass is claimed.

## Evidence and handoff

- Live main SHA 2896670e67977b5e8e8c3fffd2161249ee026b5d was fetched after PR #329 merged.
- Main workflow #927 completed successfully on that exact SHA; details and artifact/release evidence are in BUILD_STATE.md.
- Terminal Agent browser integration workflow #1708 completed successfully.
- No host shell or local checkout was exposed in this ChatGPT session. GitHub API operations must not be described as local terminal execution.
- This state refresh is itself maintained through a PR. Always fetch live main before treating the recorded SHA as current.
