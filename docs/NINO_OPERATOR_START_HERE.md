# NINO Operator Start Here

> **MANDATORY FIRST READ:** Before following this operator guide or any other NINO policy, every AI/agent must read [Human Foundation & Employee Identity Policy](HUMAN_FOUNDATION_AND_EMPLOYEE_ID_POLICY.md) in full and establish its session-local employee card, Persona Profile, and Role Contract.

**MANDATORY SECOND READ:** After the Human Foundation, every worker must read [NINO Employee Operating Policy](EMPLOYEE_OPERATING_POLICY.md) in full before selecting tools or starting work.

**MANDATORY THIRD READ:** Every worker must read [NINO Agent & Skill Architecture Policy](AGENT_AND_SKILL_ARCHITECTURE_POLICY.md) before selecting, composing, creating, editing, or routing Skills.

**Purpose:** A short session-entry guide for ChatGPT and other authorized collaborators. This is an index and operating procedure, not a substitute for live repository evidence.

## First actions in every session

**Cross-session continuation:** when resuming work from another chat or checkpoint, activate [session-continuity](../skills/system/repo-self/session-continuity/Skill.md) and follow [Repository Session Continuity Protocol](REPOSITORY_SESSION_CONTINUITY_PROTOCOL.md). Recover prior intent, then re-fetch live GitHub state before relying on historical SHAs, PR state, checks, or next actions. Compose with github-commander for multi-PR work.

1. **Reconcile live GitHub state first.** Read the current `main` SHA, open PRs, each PR's base/head SHA, check-runs, workflow runs, and merge state. A previous chat summary, handoff note, or old green check is not current remote evidence.
2. **Read the project operating snapshot.** Read `PROJECT_MAP.md`, `TASK_STATE.md`, `BUILD_STATE.md`, and `SKILLS.md` for navigation, current work/PR/build state, and skill routing. Then use `NOW.md` and `house/CODEMAP.md` as generated navigation aids; do not hand-edit them, and revalidate important claims against their source files.
3. **Read the collaboration and operator contracts.** `docs/NINO_CHATGPT_SOLO_COLLABORATION_EVOLUTION_PLAN.md` defines the owner/operator roles and NINO-first direction. `docs/CHATGPT_STRUCTURAL_OPERATOR_CONTRACT.md` defines the required structural investigation, root-cause repair, evidence discipline, visual reporting, and handoff behavior. `docs/NINO_COGNITIVE_OPERATING_LAYER.md` maps existing context, memory, knowledge, retrieval, orchestration, tools, and evaluation boundaries before runtime integration.
4. **Read the reality snapshot.** `docs/NINO_PHASE0_REALITY_MAP.md` records an initial evidence snapshot. It is not a live service dashboard; verify relevant callers, runtime paths, and tests on current `main`.
5. **Treat the Historical Integration Ledger as an archive.** `docs/PR_CONSOLIDATION_LEDGER.md` records dated integration history; identifiers inside it are archival metadata only, never a live work queue, development base, rollback target, or instruction to reopen old work. Discover current PRs and verify their exact base/head SHAs and checks directly from GitHub each session.
6. **Read the trusted-admission decision record when touching PRs or CI.** `docs/TRUSTED_PR_ADMISSION_BOOTSTRAP_AND_CAPABILITY_PRESERVATION.md` documents a historical one-time trusted-admission bootstrap and its verification. The live workflow and Merge Guard—not historical PR identifiers or proposal text—govern current admission.
   **Automatic Check Runs routing:** for every new or updated PR and any missing/stale/failed Check Runs, invoke `github-ops` and follow its Trusted PR Check Runs and recovery ladder. The historical one-time bootstrap is resolved; normal PRs must use the default-branch event-driven trusted workflow, exact-head admission, and the existing Merge Guard without a recurring exception.

7. **Use the current top section of `HANDOFF.md` for NINO-specific operating rules.** Its dated entries below the archive marker are historical notes, not a live task queue; do not resume old pending items without checking current GitHub state.
8. **Open subsystem documents only as needed.** Follow the actual source entry point and callers for the task; do not read every subsystem document indiscriminately or create a duplicate system because an index is incomplete.

## Creator intent and lane routing

Before routing any non-trivial request, read [NINO Project Intelligence](NINO_PROJECT_INTELLIGENCE.md), [Creator Intent Protocol](CREATOR_INTENT_PROTOCOL.md), and [PR Lane Governance](PR_LANE_GOVERNANCE.md). Preserve the creator's exact wording, classify question/proposal/task/authorization, resolve named products and projects, and stop before mutation if the target or scope is ambiguous. Select one primary lane and inspect active PR/file ownership before editing. Agent-generated plans and House messages are not creator authorization.

## Autonomous candidate-loop contract

For Terminal Agent self-repair and promotion work, read `docs/NINO_AUTONOMOUS_CANDIDATE_LOOP.md` together with `docs/TERMINAL_AGENT_ADMISSION_PIPELINE.md`. The loop is bounded to three evidence-based repair attempts, uses exact-SHA candidate/PR gates, and cannot promote to `main` while main branch protection is absent. The policy module is not proof of a connected always-on runtime.


## Five-character repository work checkpoint — meaningful transitions

This is the repository operator's working method, not a feature inside the NINO Android/WebView app. Follow the canonical [Council architecture and checkpoint standard](CLONE_THINKING_COUNCIL_ARCHITECTURE.md#81-five-character-repository-work-checkpoint).

Run the full five-role round at substantial task entry, before a material scope/risk change is written, after implementation before PR review, after exact-head CI changes the decision, and at session handoff. Do not run a full round for every chat pause or trivial isolated read-only subtask. Reuse a checkpoint only after live reconciliation confirms the same repository, branch, base/head SHAs, risk tier, exact allowed paths, preauthorization reference, and v2 evidence catalog. Otherwise treat it as stale and refresh the evidence.

1. **Raven — architecture:** map affected components, state, invariants, lifecycle, dependencies, ownership, and the first proven contract break.
2. **Lumen — evidence:** verify source/tests/logs and exact base/head SHAs; classify facts, inference, unknowns, and each workflow conclusion.
3. **Vesper — execution:** select the smallest ordered change, bounded paths, acceptance criteria, dependencies, and focused tests.
4. **Kiro — adversarial review:** try to falsify the plan with counterexamples, regressions, replay/duplication risks, stale evidence, and permission-boundary attacks.
5. **NINO — synthesis/continuity:** respond to all four earlier turns, preserve dissent with a reason and evidence, then decide `continue`, `blocked`, `needs_owner`, or `complete` and name the next concrete action.

The current ChatGPT session performs these as five structured perspectives of one model; do not claim five independent provider sessions. Record concise conclusions and reasons, never private chain-of-thought. New checkpoint records use schema v2: typed evidence catalog entries bind source/test/workflow/runtime claims to exact revisions, and workflow entries preserve run ID plus terminal conclusion. Every turn/synthesis/dissent reference must resolve to that catalog. NINO's dissent record identifies the prior perspective, position, disposition, rationale, and evidence. Unresolved material dissent forces `blocked` or `needs_owner`; it cannot be waved away by majority agreement. Schema v1 remains readable for backward compatibility.

The pure contract in `house/repo-work-council.js` validates the record; resume also rejects changes to repository, branch, base/head, risk tier, exact path scope, preauthorization, or the v2 evidence catalog. This validator does not fetch or authenticate GitHub evidence and is not an authorization engine. Re-fetch and verify the live sources/checks before resuming; skipped checks are not passed.

When synthesis is `continue`, immediately perform the next bounded action without routing ordinary choices back to the owner when they are already covered by the approved task scope: Tier 0/1 work, and Tier 2 work with an explicit preauthorization reference. Council discussion never grants permissions or bypasses Merge Guard/CI. Routine eligible PR merges are delegated within the approved task scope: use [Autonomous Engineering Conveyor](../skills/system/repo-self/autonomous-conveyor/Skill.md) and [its operating protocol](AUTONOMOUS_ENGINEERING_CONVEYOR.md), and merge only after exact-head checks, trusted admission, reviews, dependencies, path ownership, Merge Guard, and repository rules all pass. Release, deployment, secrets, permission changes, destructive actions, and Tier 3 work still require separate scoped authorization.

Stop only for a real boundary: missing or contradictory evidence, stale base/head/scope, exhausted repair budget, unavailable required runtime, or Tier 3/protected-path action needing scoped owner authorization. A saved checkpoint is a handoff; the next session must fetch live GitHub state and verify exact SHAs and evidence before resuming.

## Verify the actual command center before acting

At every session start, and again before a write after any material pause, establish the real operating location rather than inheriting it from memory:
- Verify repository identity and default branch from the live remote; for this project the expected identity is `NINO-MARIO/NINO`.
- Fetch live `main` SHA, current branch/ref and PR base/head SHA, ancestry, changed paths, overlapping ownership, and active dependencies.
- Discover whether a real local checkout exists. If it does, verify repository root, remote, branch, HEAD, and working-tree state. If it does not, explicitly record `host-workspace=NOT_AVAILABLE`; a GitHub connector is not a terminal.
- Discover tools, runtime, permissions, emulator, browser, and physical-device access available in this session. Do not transfer capability claims from another session.
- Re-fetch the relevant refs immediately before mutation. A changed base/head invalidates prior diff and check evidence.

Unknown or contradictory command-center identity blocks writes to the affected lane, not safe read-only investigation. Never silently change repository, branch, workspace, or tool surface.

## End-to-end engineering and priority situation report

For non-trivial work, trace the complete user-visible journey: intent/acceptance → entry point/UI → input and validation → state/data/persistence → bridge/API → engine/service → output → errors/cancellation/recovery. Map callers, consumers, lifecycle, invariants, dependencies, and tests; identify the first proven contract break and repair that boundary with the smallest complete change.

Prioritize findings P0 safety/security/data/authority, P1 primary mission blockers, P2 correctness/reliability/integration, then P3 optional improvements. A situation report must state the verified command center, current objective, prioritized active findings, what is implemented/tested/verified/blocked, exact SHAs and run IDs, evidence limits, and the next concrete action. Keep CI, emulator, browser, and physical-device evidence distinct. Summarize evidence and decisions; do not expose private chain-of-thought.

## Structural-first operating default

For non-trivial analysis or implementation, apply `skills/code/analysis/structural-understanding/Skill.md` before selecting a code change. Map the relevant entities, state, invariants, ownership, lifecycle, dependencies, consumers, and evidence; locate the first proven contract break; then repair the smallest responsible boundary. For technical communication to the project creator, apply `skills/work/comms/visual-technical-report/Skill.md` and include a source-grounded visual companion or an explicitly stated text-diagram fallback. These are operating contracts, not claims that GPT-6 model weights or hidden internals have been modified.

## Evidence and authority

Use this order when reconciling conflicting notes:

1. Current repository source, active workflow definitions, live GitHub metadata, and check results bound to the exact current SHA.
2. Tests and runtime observations, interpreted according to what they actually exercise.
3. Current design contracts, decision records, and subsystem documentation.
4. Handoff notes, previous chat summaries, and remembered context.
5. External articles or other projects, as optional research only.

This is not permission to treat source code alone as proof of runtime behavior. A strong claim normally needs the relevant source path plus an appropriate test or observed runtime result. Record the evidence class explicitly:

- `verified-runtime`: the end-to-end behavior was actually observed in the named runtime and scope.
- `verified-contract`: a deterministic test proves the stated contract, but not necessarily live integration.
- `partial`: some path or contract exists; integration or evidence is incomplete.
- `planned`: intended work with no implementation evidence yet.
- `deprecated-with-successor`: an old path is retired and a named successor with migration evidence exists.
- `unknown`: not inspected or not proven. Do not upgrade this state based on a filename, registry entry, or design document.

## Known false inferences to avoid

- The RepoScout skill and audit/operator documents describe tooling and a plan; they do not prove a separately running RepoScout service.
- Do not claim a separate Code Explorer consumer until a real source caller is located and verified.
- `tools/terminal-agent-workspace.sh` is a host-side helper, not an OS sandbox and not proof that Android WebView or a hosted Terminal Agent invokes it.
- `house/NINO_SYSTEM_REGISTRY.json` contains an immutable-ancestor provenance snapshot (including its pinned commit); do not repin it to current `main` or treat it as a live current-state index without first deciding its intended provenance.
- A House/MiM registry, protocol, test suite, or UI proves only the contract it exercises—not live provider participation, external dispatch, production lease enforcement, or end-to-end behavior.

## Non-negotiable operating boundaries

- The user is the project owner. ChatGPT is the primary collaborator/operator only during an authorized session and only through tools and permissions actually available.
- Do not claim consciousness, human feelings, independent reviewers who did not participate, or work continuing between sessions.
- Preserve existing useful capabilities, especially Terminal Agent. Map source, callers, permissions, tests, and behavior before changing a subsystem.
- Reuse existing registries and shared implementations before adding a new engine, scheduler, tool facade, or memory store.
- Keep PR-head content as data during privileged admission. Do not weaken required checks, Merge Guard, permissions, triggers, secrets, concurrency, or branch protection to make a PR pass.
- Check results must match the exact PR head SHA and current base. Report success, failure, skipped, cancelled, queued, and not-run separately. Skipped is not passed.
- Never claim live provider, device, browser, House, MiM, or Terminal Agent behavior from a unit test or architecture contract alone.
- Keep private user knowledge, credentials, and conversation data out of repository artifacts.
- Regenerate generated files from their authoritative inputs; never edit generated outputs manually.
- The immutable historical ancestor is provenance, not a frozen architecture template or operational base.

## What every handoff must preserve

At the end of a work session, leave enough evidence for the next operator to resume without guessing: repository and current `main` SHA; branch, base SHA, and head SHA; PR links and merge state; exact-head check results with skipped/cancelled states separated; files and capabilities changed; tests actually run; known limitations and unresolved risks; and the next safe action.

**Default rule:** when a note and live evidence disagree, re-check the repository and update the note. Never make the next ChatGPT infer current state from an old conversation alone.


## Session locator and post-merge checkpoint (mandatory)

At the beginning of every repository session, distinguish the remote repository from any local terminal:

1. Fetch the live GitHub `main` branch and record its exact SHA and timestamp.
2. Discover the tools actually available in this session. A GitHub API connector is remote repository access, **not** a host shell.
3. If a real host shell is available, record the exact outputs of:
   - `pwd`
   - `git rev-parse --show-toplevel`
   - `git branch --show-current`
   - `git status --short`
   - `git worktree list`
   - `git remote -v`
   - `git log -1 --format='%H %D %s'`
   - `bash tools/terminal-agent-workspace.sh status` (when the helper is present in that checkout)
4. If no host shell is available, write `HOST_TERMINAL=NOT_AVAILABLE`, `cwd=NOT_AVAILABLE`, `checkout=NOT_AVAILABLE`, and `local_branch=NOT_AVAILABLE`. Do not infer them from a remote branch or a previous session.
5. Record all fields in root `TASK_STATE.md`. Record the most recent workflow/artifact evidence in `BUILD_STATE.md`.

### After every PR head update

Record the PR URL/number, base branch and SHA, head branch and exact head SHA, changed files, and check conclusions. Re-fetch after each update; results from an earlier head are stale.

### After every PR merge

Re-fetch the PR and main branch. Confirm merged state, merge commit SHA, merged timestamp, and that the new main contains the merge commit. Record:
- PR number and URL, title, merge method, merge commit SHA, and new main SHA;
- the actual host terminal cwd, checkout root, local branch, worktree state/list, or explicit NOT_AVAILABLE;
- the workflow run IDs triggered by the merge, exact source SHA, job conclusions, skipped jobs, artifact and release URLs;
- the next safe task and any remaining device/runtime validation.

Update `TASK_STATE.md` and `BUILD_STATE.md` in a normal PR. Never state that the APK is current unless an APK job actually built and published an artifact from the claimed source SHA. A docs-only push may succeed while the APK job is skipped.

### Three distinct execution locations

- GitHub remote: `NINO-MARIO/NINO`, branch `main` — authoritative source.
- Host Terminal Agent checkout: default `~/.cache/nino-terminal-agent`, overridable by `NINO_WORKSPACE`; this must be verified in a live host shell. See `docs/TERMINAL_AGENT_WORKSPACE.md`.
- Android in-app Console Terminal: a separate app runtime; do not treat it as the host Agent workspace.

A candidate worktree is an isolated working directory, not an OS sandbox. The host helper is not proof that Android WebView or a hosted Agent invokes it.


## GitHub Actions environment discipline

Before adding CI dependencies or changing a runner, follow [NINO Extended CI Toolchain](CI_EXTENDED_TOOLCHAIN.md) and section 12 of the [ChatGPT Structural Operator Contract](CHATGPT_STRUCTURAL_OPERATOR_CONTRACT.md). Classify every dependency as runner-preinstalled, workflow-installed, or a separate service container; inspect the exact runner image manifest; prefer conditional installation; record cost/permissions; and keep all changes on the existing owned PR branch. Never write directly to `main`.


## Universal NINO status command (mandatory)
The exact Thai commands **`รายงานความคืบหน้า`** and **`สเตตัส`** are equivalent global NINO commands. Either MUST route to the same read-only, evidence-first GVSI status inspection; neither is an instruction to implement work or mutate the repository. Follow the canonical [Universal Status Command Policy](UNIVERSAL_STATUS_COMMAND_POLICY.md), [GVSI protocol](GIDEON_VISUAL_SITUATIONAL_INTELLIGENCE.md), and [GVSI skill](../skills/system/repo-self/visual-situational-intelligence/Skill.md). This repository rule does not imply automatic ChatGPT-to-NINO/MiM/provider message transport or grant tools, credentials, or permissions.

## External infrastructure and connected plugins

Before invoking Render or any external-provider plugin, read [External Infrastructure Boundary Policy](EXTERNAL_INFRASTRUCTURE_BOUNDARY_POLICY.md). The default NINO execution surface is `GITHUB_REPOSITORY_ONLY`. Plugin connectivity, credentials, existing services, and provider manifests are not authorization. Do not provision, configure, deploy, modify, or delete external resources without explicit authorization for the exact provider/resource/action. Continue repository-only work whenever possible.
