# NINO Project Map

> Entry point for a new ChatGPT, Terminal Agent, or authorized collaborator. This map points to existing sources of truth; it does not replace them.

## Start here

0. [NINO Project Intelligence](docs/NINO_PROJECT_INTELLIGENCE.md) — creator intent, lane routing, evidence and orchestration boundaries.
1. [Operator Start Here](docs/NINO_OPERATOR_START_HERE.md) — mandatory per-session bootstrap and evidence rules.
2. [NOW.md](NOW.md) — generated snapshot of current files, tools, guards, and skills. Never edit it manually.
3. [Skill.md](Skill.md) — stable repository rules.
4. [Architecture & Integration Map](docs/NINO_ARCHITECTURE_INTEGRATION_MAP.md) — repository history, boundaries, and PR admission.
5. [TASK_STATE.md](TASK_STATE.md) — current task, active branch/PR, and exact GitHub state.
6. [BUILD_STATE.md](BUILD_STATE.md) — latest workflow and APK artifact evidence.
7. [DECISIONS.md](DECISIONS.md) — durable decisions and their rationale.
8. [SKILLS.md](SKILLS.md) — skill discovery and routing.
9. [MIM Agent Evolution Architecture](docs/MIM_AGENT_EVOLUTION_ARCHITECTURE_TH.md) — additive roadmap for MiM Agent, private memory, LLM Wiki, model routing and runtime integration.

## Repository landmarks

| Area | Location | What belongs there |
|---|---|---|
| Android app shell | **android/** | Kotlin/native Android implementation, build and platform integration |
| Web app entry | **index.html**, **app.js**, **style.css**, **js/** | WebView UI and browser-side application logic |
| LLM / agent coordination | **ai/**, **nino-agent.js**, **github-agent.js**, **code-brain.js** | Agent routing, model access and code-task coordination; verify actual callers before claiming runtime behavior |
| MiM Agent / private memory | **mim/**, **js/memory.js**, **js/knowledge.js** | MiM Agent, knowledge retrieval and private-memory boundaries; user data must never be copied into repository notes. See [MIM Agent Evolution Architecture](docs/MIM_AGENT_EVOLUTION_ARCHITECTURE_TH.md) |
| House / coordination | **house/** | Registries, task/context coordination and governance contracts |
| Skills library | **skills/** | Skill gates, category indexes, Skill.md and notebooks |
| Engineering docs | **docs/** | Architecture, operator contracts, delivery policy, research and subsystem guides |
| Build / CI | **.github/workflows/**, **android/**, **tools/** | Workflow definitions, build scripts, static checks and regression tests |
| Generated map | **NOW.md**, **house/CODEMAP.md** | Generated navigation snapshots; regenerate from authoritative inputs |

## Three locations that must never be conflated

- **GitHub repository:** remote source of truth. Record repository, branch, commit SHA, PR number/URL, and merge commit.
- **Host Terminal Agent workspace:** a local checkout/worktree, normally **~/.cache/nino-terminal-agent** unless **NINO_WORKSPACE** overrides it. Verify its real path and Git state in the active host shell. The helper is **tools/terminal-agent-workspace.sh**; it is not an OS sandbox.
- **In-app Console Terminal:** the terminal exposed inside the Android app. It is a separate runtime and must not be assumed to be the host Terminal Agent shell.

A GitHub API connection can inspect and modify remote GitHub resources, but it is not a local terminal. If the current session has no host shell, report **HOST_TERMINAL=NOT_AVAILABLE**; do not invent a cwd, worktree, branch checkout, or local test result.

## Authority order

Live GitHub branch/PR/check data and current source outrank snapshots. Tests outrank design-only claims for the behavior they exercise. Generated maps are navigation aids, not proof of runtime integration. See the operator guide for the full evidence taxonomy.
