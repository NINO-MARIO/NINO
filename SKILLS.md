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

- Ambiguous creator intent, project entities, or authorization scope: [Creator Intent Protocol](docs/CREATOR_INTENT_PROTOCOL.md).
- Parallel PRs, file ownership, dependencies, and exact-head integration: [PR Lane Governance](docs/PR_LANE_GOVERNANCE.md) + github-commander.
- Claude House and ChatGPT tool orchestration: [Claude House Lane](docs/CLAUDE_HOUSE_LANE.md) and [ChatGPT Tools Lane](docs/CHATGPT_TOOLS_LANE.md).
- Lane registry is routing only; it does not prove a provider/runtime is active.

## Universal status trigger

The exact Thai commands **"รายงานความคืบหน้า"** and **"สเตตัส"** are equivalent read-only status triggers. Every agent MUST follow the [Universal Status Command Policy](docs/UNIVERSAL_STATUS_COMMAND_POLICY.md), [GVSI protocol](docs/GIDEON_VISUAL_SITUATIONAL_INTELLIGENCE.md), and [GVSI skill](skills/system/repo-self/visual-situational-intelligence/Skill.md). The workflow is evidence-first and SVG/XML-code based; it does not grant tools or permissions.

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
| Library maintenance | **skills/library/** | Skill writing/evolution, notebooks, audits, pointers, and [conditional complexity guardrails](skills/library/keep/over-engineering/Skill.md) |
| Android | **skills/system/android/** | Native Android work |
| Repository operations | **skills/system/repo-self/** | GitHub operations, PR coordination, repository exploration and self-maintenance |
| Work/comms | **skills/work/comms/** | Technical reports and stakeholder communication |

## Automatic skill evolution

After meaningful work, NINO reviews what it learned without waiting for a separate owner prompt. It records the observation in the relevant notebook, checks for duplicates, and turns repeated or independently verified lessons into a candidate skill improvement. Existing skills are improved additively before creating a new skill. Promotion requires reproducible evidence, library/route validation, and the normal repository PR/CI process. Learning never grants new tool permissions, bypasses owner approval, or installs third-party code automatically. Operating procedure: [skill-evolution](skills/library/keep/skill-evolution/Skill.md).

## Repository-operation routing

- GitHub operations: **github-ops** for one action; **github-commander** for multiple PRs, branches, dependencies, or release coordination.
- Cross-session handoff: **session-continuity**; tree/source exploration: **reposcout-engine**.
- Cross-module structural investigation: **structural-understanding**; completion evidence: **verify-loop**.

## Session and PR continuity rule

For cross-session work, activate [session-continuity](skills/system/repo-self/session-continuity/Skill.md), then revalidate GitHub live; compose with github-commander. For authorized continuous work through eligible merges, also activate [Autonomous Engineering Conveyor](docs/AUTONOMOUS_ENGINEERING_CONVEYOR.md). See [Repository Session Continuity Protocol](docs/REPOSITORY_SESSION_CONTINUITY_PROTOCOL.md).


At session start, discover available tools and whether a host Terminal Agent shell exists. Before PR actions, pin live main, base/head SHAs, changed files, and exact-head checks. After merge, verify the merge SHA on main and update TASK_STATE.md/BUILD_STATE.md when affected. GitHub API access does not prove local shell availability.

The full skill catalog and generated inventory remain in NOW.md and skills/manifest.json. Do not duplicate every skill description here.

- GitHub Actions workflow authoring, review, and security triage: **[workflow-quality](skills/system/repo-self/workflow-quality/Skill.md)**. Compose with github-ops/github-commander and verify-loop; see [NINO GitHub Workflow Quality Playbook](docs/GITHUB_WORKFLOW_QUALITY_PLAYBOOK.md).


## Full tool capability routing

- Discover current integrations, repository agents, CI tools, and runner utilities: **[tool-intelligence](skills/system/repo-self/tool-intelligence/Skill.md)**.
- [NINO Tool Capability Catalog](docs/NINO_TOOL_CAPABILITY_CATALOG.md) distinguishes configured, available, executed, passed, and persistent states.


## Autonomous command authority and recovery
For PR consolidation, base migration, conflict recovery, or reconciliation, compose `github-commander` and `autonomous-conveyor` with `tools/autonomous-command-authority.js` and `docs/AUTONOMOUS_COMMAND_AUTHORITY.md`. Keep policy, adapters, ledger, and verification separate; report unavailable runtime capabilities honestly.
