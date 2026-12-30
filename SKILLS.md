# NINO Skills Index

> Skills are reusable operating instructions and knowledge notes. They improve consistency and reduce repeated discovery; they do not change the underlying model weights or prove that an external agent/service is running.

## Mandatory entry sequence

1. Read [docs/NINO_OPERATOR_START_HERE.md](docs/NINO_OPERATOR_START_HERE.md).
2. Read [NOW.md](NOW.md) for the generated current file/tool/skill map.
3. Read [Skill.md](Skill.md) for stable repository rules.
4. Select the task skill using [skills/_gates.md](skills/_gates.md).
5. Read the selected Skill.md and relevant notebook.md before acting.
6. At every meaningful task boundary, run the skill-evolution review: record useful lessons, detect repeats, and promote only verified reusable improvements.

## Project intelligence routing

- For creator-intent ambiguity, product/project entity confusion, or authorization scope: read [Creator Intent Protocol](docs/CREATOR_INTENT_PROTOCOL.md).
- For parallel PRs, file ownership, dependencies and exact-head integration: read [PR Lane Governance](docs/PR_LANE_GOVERNANCE.md) and use github-commander.
- Claude House work: [Claude House Lane](docs/CLAUDE_HOUSE_LANE.md).
- ChatGPT GitHub/tool orchestration: [ChatGPT Tools Lane](docs/CHATGPT_TOOLS_LANE.md).
- The lane registry is a routing contract, not proof that a provider or runtime is active.

## Universal status trigger

When the user says **"รายงานความคืบหน้า"** or **"สเตตัส"** (equivalent aliases for the same command), or requests a current status dashboard, every agent MUST read and follow [GIDEON Visual Situational Intelligence](skills/system/repo-self/visual-situational-intelligence/Skill.md) and [its protocol](docs/GIDEON_VISUAL_SITUATIONAL_INTELLIGENCE.md). This shared trigger is evidence-first, read-only, SVG/XML-code based, and uses the exact `status-session/` workspace defined in `AGENTS.md`. It does not grant tools or permissions.

## Main skill families

| Family | Path | Use |
|---|---|---|
| Code analysis | **skills/code/analysis/** | Understand existing code, record decisions, reuse before creating |
| Debugging | **skills/code/debug/** | Reproduce, find root cause, preserve regression evidence |
| Editing | **skills/code/editing/** | Make scoped changes and avoid loops |
| Review/security | **skills/code/review/** | Independent diff inspection, security review, silent-failure hunting and verification |
| Testing | **skills/code/testing/** | Test-first and regression workflows |
| Web/mobile UI | **skills/code/web-files/** | HTML workbench and mobile UI repair |
| Language | **skills/lang/** | Thai text and language handling |
| Library maintenance | **skills/library/** | Skill writing, notebook continuity, automatic skill evolution, library and pointer audits |
- Complexity guardrails and conditional pathways: **[skills/library/keep/over-engineering/Skill.md](skills/library/keep/over-engineering/Skill.md)**; read its cross-discipline [over-engineering.md](skills/library/keep/over-engineering/over-engineering.md) before material design or scope expansion.
| Android | **skills/system/android/** | Native Android work |
| Repository operations | **skills/system/repo-self/** | GitHub operations, PR coordination, repository exploration and self-maintenance |
| Work/comms | **skills/work/comms/** | Technical reports and stakeholder communication |

## Automatic skill evolution

After meaningful work, NINO reviews what it learned without waiting for a separate owner prompt. It records the observation in the relevant notebook, checks for duplicates, and turns repeated or independently verified lessons into a candidate skill improvement. Existing skills are improved additively before creating a new skill. Promotion requires reproducible evidence, library/route validation, and the normal repository PR/CI process. Learning never grants new tool permissions, bypasses owner approval, or installs third-party code automatically. Operating procedure: [skill-evolution](skills/library/keep/skill-evolution/Skill.md).

## Repository-operation routing

- One repository/PR operation: **skills/system/repo-self/github-ops/**
- Cross-session continuation and handoff: **skills/system/repo-self/session-continuity/**
- Multiple PRs, branches, dependencies, exact-head checks and release coordination: **skills/system/repo-self/github-commander/**
- Tree/source exploration and delegated repository inspection: **skills/system/repo-self/reposcout-engine/**
- Structural investigation across modules: **skills/code/analysis/structural-understanding/**
- Before declaring work complete: **skills/code/review/verify-loop/**

## Session and PR continuity rule

For a request to continue work from another chat/session, activate [session-continuity](skills/system/repo-self/session-continuity/Skill.md) before acting. It reconstructs intent from available context, then requires live GitHub revalidation; it composes with github-commander rather than replacing it. See [Repository Session Continuity Protocol](docs/REPOSITORY_SESSION_CONTINUITY_PROTOCOL.md). For authorized work that should continue through eligible PR merges, also activate [Autonomous Engineering Conveyor](docs/AUTONOMOUS_ENGINEERING_CONVEYOR.md).


At session start, discover the tools actually available and record whether a host Terminal Agent shell exists. Before each PR action, capture current main, PR base/head SHA, changed files and exact-head checks. After a PR merges, verify the merge commit and new main SHA, record the host terminal/worktree location (or NOT_AVAILABLE), and update TASK_STATE.md and BUILD_STATE.md. Never infer local terminal state from GitHub API access.

The full skill catalog and generated inventory remain in NOW.md and skills/manifest.json. Do not duplicate every skill description here.

- GitHub Actions workflow authoring, review, and security triage: **[workflow-quality](skills/system/repo-self/workflow-quality/Skill.md)**. Compose with github-ops/github-commander and verify-loop; see [NINO GitHub Workflow Quality Playbook](docs/GITHUB_WORKFLOW_QUALITY_PLAYBOOK.md).


## Full tool capability routing

- Discover all current session integrations, repository agents, CI tools, runner utilities and ephemeral services: **[tool-intelligence](skills/system/repo-self/tool-intelligence/Skill.md)**.
- Complete capability matrix and workflow inventory: [NINO Tool Capability Catalog](docs/NINO_TOOL_CAPABILITY_CATALOG.md). The catalog distinguishes configured, provisioned, available, executed, passed and persistent states.


## Autonomous command authority and recovery
For autonomous PR consolidation, base migration, conflict routing, idempotent recovery, or post-action reconciliation, compose `github-commander` and `autonomous-conveyor` with `tools/autonomous-command-authority.js` and `docs/AUTONOMOUS_COMMAND_AUTHORITY.md`. Keep policy resolution, mutation adapters, durable ledger and post-action verification separate. Never claim a durable or live execution capability when its required adapter is unavailable.


## Universal NINO status command (mandatory)
The exact Thai commands **`รายงานความคืบหน้า`** and **`สเตตัส`** are equivalent global NINO commands. Either MUST route to the same read-only, evidence-first GVSI status inspection; neither is an instruction to implement work or mutate the repository. Follow the canonical [Universal Status Command Policy](docs/UNIVERSAL_STATUS_COMMAND_POLICY.md), [GVSI protocol](docs/GIDEON_VISUAL_SITUATIONAL_INTELLIGENCE.md), and [GVSI skill](skills/system/repo-self/visual-situational-intelligence/Skill.md). This repository rule does not imply automatic ChatGPT-to-NINO/MiM/provider message transport or grant tools, credentials, or permissions.