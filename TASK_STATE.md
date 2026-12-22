# NINO Task State

> Operational snapshot, not the authority for live GitHub state. At the start of every session, fetch main, open PRs, exact PR heads, checks and workflow runs again. Update this file after meaningful transitions and every feature PR merge.

## Snapshot

## Latest repository checkpoint — PR #351

- PR: https://github.com/NINO-MARIO/NINO/pull/351 — merged by squash.
- PR head: `50249048a31a8ca6cd0f73d7f119d84f00065f82`; base: `5a519079a8903a77f2ffff386dd3b0ea1f9feaca`.
- Merge commit and verified main: `7c6d312055a858e10e52ad969205a3cc7f8883d4`.
- Exact-head PR checks: House, Terminal Agent browser integration, static checks, Android local unit tests, NDS WASM/probe, Script Filter regression, and Trusted-base PR admission all succeeded. APK and OTA jobs were skipped by PR policy.
- Post-merge NINO Android APK workflow #1038 succeeded; OTA web bundle was signed and published as [web-7c6d312](https://github.com/NINO-MARIO/NINO/releases/tag/web-7c6d312). No APK was built from this SHA.
- Post-merge House/browser workflow #1820 succeeded.
- Persistent signal work is on branch `nino/repo-work-signal-20261223`; before opening its PR, move it to `candidate/**` and use the trusted candidate-admission workflow to regenerate `NOW.md` and House metadata.
- This ChatGPT session has GitHub API access only. Host terminal, local checkout, cwd, branch and worktree remain `NOT_AVAILABLE`.


- Updated: 2026-12-22, after PR #351 merge and post-merge workflows #1038 / #1820 completion.
- Repository: NINO-MARIO/NINO
- Last verified main SHA: 7c6d312055a858e10e52ad969205a3cc7f8883d4
- Last verified merge: PR #351, merge commit 7c6d312055a858e10e52ad969205a3cc7f8883d4.
- Feature PR #338: merged. See https://github.com/NINO-MARIO/NINO/pull/338
- Current work branch: nino/repo-work-signal-20261223 (persistent startup marker + read-only event-driven signal; preparing candidate/** admission)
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
| [#332](https://github.com/NINO-MARIO/NINO/pull/332) | Merged; Claude House lane contract and bus ownership | 92086f40df55339f69fd9c5d96625622995f8e84 | becfb4e9c3b3d86e563d5e29cc8d53e1a0e0b9a1 | 9937cf59875f1867a67a1160754f1e26c107e272 |
| [#334](https://github.com/NINO-MARIO/NINO/pull/334) | Merged; ChatGPT Tools lane contract | 9937cf59875f1867a67a1160754f1e26c107e272 | 37824377669027b844356721f40f914dd16a9fef | 1f60968e245a42340aeae0fde2e3d0409fa8434c |
| [#335](https://github.com/NINO-MARIO/NINO/pull/335) | Merged; NINO Project Intelligence, CIP and six-lane governance | 1f60968e245a42340aeae0fde2e3d0409fa8434c | acb44e9aed59ae6917b08284169816f27359ba49 | 102668114c3fe614b7fbe68cfb3566e0f6d244ea |
| [#336](https://github.com/NINO-MARIO/NINO/pull/336) | Merged; ChatGPT product routing guard and Thai/English regression tests | 102668114c3fe614b7fbe68cfb3566e0f6d244ea | 59deb4f559867e8138b53efe23b84f4fbde93c7d | bcc7fa29cdf75d522fdb9ae4c94bfe28afab4116 |
| [#337](https://github.com/NINO-MARIO/NINO/pull/337) | Merged; post-route-guard task/build state refresh | bcc7fa29cdf75d522fdb9ae4c94bfe28afab4116 | 94f639209b4d4ed9af432c15e4cd31f66571777d | 773b5a4df7bc7ff4bf4d78977dec01293426c120 |
| [#338](https://github.com/NINO-MARIO/NINO/pull/338) | Merged; orchestrator ingress guard before GitHub routing | 773b5a4df7bc7ff4bf4d78977dec01293426c120 | e9e3f71c50f0e236b0c5f158787a3ea88ddb0a0f | 38b97d659c695eb2542a71b0b06a9e747c896d28 |

PR #329 used a merge commit. GitHub confirmed merged=true and main advanced to the merge SHA above. Its exact-head checks passed: Static checks, House, NDS WASM probe/build, Android local unit tests (PR only), Terminal Agent browser integration, and Trusted-base PR script admission. APK and OTA jobs were skipped in the PR workflow; post-merge OTA is recorded in BUILD_STATE.md.

## Required location marker — verified for this session

Do not infer a local terminal from a remote branch or previous chat.

| Field | Required value |
|---|---|
| GitHub repo | NINO-MARIO/NINO |
| Remote main branch + SHA | `main` · `7c6d312055a858e10e52ad969205a3cc7f8883d4` |
| Host terminal available? | NO — NOT_AVAILABLE (GitHub API only) |
| Host terminal cwd | NOT_AVAILABLE |
| Git checkout root | NOT_AVAILABLE |
| Current local branch | NOT_AVAILABLE |
| Worktree status | NOT_AVAILABLE |
| Worktree list | NOT_AVAILABLE |
| Terminal Agent workspace | NOT_AVAILABLE; documented default `~/.cache/nino-terminal-agent` is unverified |
| Candidate branch/PR | `nino/repo-work-signal-20261223` · base `7c6d312055a858e10e52ad969205a3cc7f8883d4` · fetch exact branch head before creating the candidate/** admission branch |
| Current task | Move repository operation to the five-character Council; add a persistent activation marker and read-only event-driven Repository Work Signal. |
| Next safe action | Push the signal branch under `candidate/**`, let trusted Candidate Admission regenerate NOW/House metadata and emit exact-SHA evidence, then open a normal PR and merge only after all exact-head checks pass. |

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

- PR #332 (Claude House lane), PR #334 (ChatGPT Tools lane), PR #335 (Project Intelligence/CIP foundation), PR #336 (auto-route guard), PR #337 (state refresh), PR #338 (orchestrator ingress guard), and PR #351 (repository-level five-character Council) are merged.
- Root project entry files now include PROJECT_MAP.md, ARCHITECTURE.md, SKILLS.md, TASK_STATE.md and BUILD_STATE.md; DECISIONS.md remains the durable decision ledger.
- README contains the owner-requested “ตัวแบกหลักของโปรเจกต์ NINO” overview, five supplied image references, and the new NINO Project Intelligence section.
- Operator Start Here now routes non-trivial work through Creator Intent Protocol and PR Lane Governance; GitHub remote, host Terminal Agent workspace and Android in-app Console Terminal remain distinct.
- Runtime enforcement now includes a deterministic ChatGPT product-only guard in `js/auto-route.js` and a second guard in `js/orchestrator-tools.js` before GitHub routing. Full typed entity resolution and authorization checks at every privileged mutation boundary remain outstanding.
- Physical ARM64 install/upgrade, existing-app data preservation, MiM persistence, app handoff, memory-pressure and WebView renderer recovery remain device-validation items; no physical-device pass is claimed.

## Evidence and handoff

- Live main SHA `38b97d659c695eb2542a71b0b06a9e747c896d28` was fetched after PR #338 merged.
- Main workflow #952 and House/Browser workflow #1733 completed successfully on that exact SHA; Flux-Sim post-merge run #707 was still in progress at this checkpoint. Details and artifact/release evidence are in BUILD_STATE.md.
- Terminal Agent browser integration workflow #1708 completed successfully.
- No host shell or local checkout was exposed in this ChatGPT session. GitHub API operations must not be described as local terminal execution.
- PR #351 is merged and active on main. Issue #352 tracks the owner-only main-ruleset / trusted PR-delivery gap; Issue #250 was deleted, so do not treat its old reference in PR #307 as an active issue.
- PRs #341, #349 and #350 remain open on the older `5a519079...` base and need live conflict/admission review before continuation. PR #350 appears to subsume #349 but must be compared on exact current diffs before #349 is closed.
- Closed PRs #255–#262 are superseded by the current GitHub Actions job graph (documented in merged PR #296); do not restore the abandoned parallel Node scheduler.
- Always fetch live main before treating the recorded SHA as current.
