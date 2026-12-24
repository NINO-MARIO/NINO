# NINO Task State

> Operational snapshot, not the authority for live GitHub state. At the start of every session, fetch main, open PRs, exact PR heads, checks and workflow runs again. Update this file after meaningful transitions and every feature PR merge.

## Snapshot

- Updated: 2026-12-22, after PR #338 merge and workflow #952 completion.
- Repository: NINO-MARIO/NINO
- Last verified main SHA: 38b97d659c695eb2542a71b0b06a9e747c896d28
- Last verified merge: PR #338, merge commit 38b97d659c695eb2542a71b0b06a9e747c896d28.
- Feature PR #338: merged. See https://github.com/NINO-MARIO/NINO/pull/338
- State-refresh branch: docs/cip-runtime-status-2026-12-22 (PR #339; open)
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
| Remote main branch + SHA | `main` · `38b97d659c695eb2542a71b0b06a9e747c896d28` |
| Host terminal available? | NO — NOT_AVAILABLE (GitHub API only) |
| Host terminal cwd | NOT_AVAILABLE |
| Git checkout root | NOT_AVAILABLE |
| Current local branch | NOT_AVAILABLE |
| Worktree status | NOT_AVAILABLE |
| Worktree list | NOT_AVAILABLE |
| Terminal Agent workspace | NOT_AVAILABLE; documented default `~/.cache/nino-terminal-agent` is unverified |
| Candidate branch/PR | `docs/cip-runtime-status-2026-12-22` · [PR #339](https://github.com/NINO-MARIO/NINO/pull/339) · base `38b97d659c695eb2542a71b0b06a9e747c896d28` · fetch the live PR head before use |
| Current task | Record PR #338 integration and document the two merged ChatGPT product-routing guards; broader CIP authorization remains planned. |
| Next safe action | Wait for PR #335 exact-head checks, then verify and merge only if every required gate passes. |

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

- PR #332 (Claude House lane), PR #334 (ChatGPT Tools lane), PR #335 (Project Intelligence/CIP foundation), PR #336 (auto-route guard), PR #337 (state refresh) and PR #338 (orchestrator ingress guard) are merged.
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
- PR #339 is the current runtime-status/state refresh PR. Always fetch live main before treating the recorded SHA as current.


## Live checkpoint — 2026-12-24 after PR #444

- Verified live `main` SHA: `da97aef497845f1738ee808820af90bdf2a20616`; GitHub compare reports `main` identical to the PR #444 squash merge commit.
- PR [#444](https://github.com/NINO-MARIO/NINO/pull/444) is merged (squash); merge commit `da97aef497845f1738ee808820af90bdf2a20616`.
- The merged change includes the bounded Runtime worker pool, self-repair supervisor, optional self-hosted Browserless adapter/session broker, native append-only hash-chained Runtime LOGS, resource stewardship policy, and capability-preservation policy.
- Post-merge evidence on this exact SHA:
  - Runtime Container run #21: success.
  - NINO Android APK workflow run #1571: static checks, NDS WASM build/probe, and OTA web bundle publication succeeded; Android APK job was skipped by the build planner, and PR-only Android unit tests were skipped on push.
  - Claude House notifier run #2520: House and Terminal Agent browser integration jobs succeeded.
- Latest host shell/local checkout remains NOT_AVAILABLE in this ChatGPT session. GitHub API activity is not local terminal execution or proof of host deployment.
- The current live PR search returned 29 open PRs. They are not 29 independent merge candidates: several are stacked, based on older feature branches, or overlap shared paths. Preserve them while mapping dependencies and unique capability.
- High-priority open PR evidence reviewed:
  - PR #441 (Council/conveyor omnibus; head `47432e52a039f3c7c1b6dae0485f875cfa3c88dc`, base SHA `48998391d65787a9ea1f614736cd1dc6b0a66e70)): exact-head Browser/WebKit suite and Flux-Sim API 35 failed; API 34 and other listed jobs passed. Do not merge until failures and base freshness are reconciled.
  - PR #442 (Math Brain adapter; head `5e1ab55c588f7103af25f3e66672995f97090a36`): adapter regression returned `abstain` where test expected `ok`; House legacy adapter test failed on the same contract. Investigate actual adapter contract before changing expected behavior.
  - PR #443 (documentation-impact/workflow reporting; head `5ded9f928a0294372c03a69a67f161590be58561`): knowledge-drift test expected `update-required` but received `no-mapped-impact`; Flux-Sim Native Vault host-policy check and Terminal Agent static gate also failed. Fix against current main before considering merge.
- Other open PRs include stacked Council, continuity, topology, execution-fencing, trust-boundary, cache, orchestrator recovery, Vaelthir, and YES/NO specialist work. Do not close or discard them merely because they are stale or overlapping; inventory and port their distinct benefits onto current main in focused, testable increments.
- Next action: prioritize reconciling the #441 Council/conveyor integration with current main, then repair the concrete Math Brain and documentation-impact failures on their own lanes. Re-fetch exact PR heads and checks before every mutation. Update this snapshot again after the next meaningful merge.
