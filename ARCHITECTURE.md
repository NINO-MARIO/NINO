# NINO Architecture Entry Point

This file is the short architecture landing page. The detailed, maintained architecture is in [NINO Architecture & Integration Map](docs/NINO_ARCHITECTURE_INTEGRATION_MAP.md); subsystem-specific documents are linked below.

## System planes

0. **Project intelligence/control plane** — Creator Intent Protocol, context ledger, lane registry, task orchestration and evidence validation. This is a governance/control design; do not claim runtime enforcement until callers and tests prove it.
1. **Product/runtime plane** — Android shell, WebView UI, Kotlin/native bridge, web application modules, model adapters, and user-facing behavior. A file existing does not prove it is connected to a live caller.
2. **Cognition and personal-context plane** — LLM routing, specialist brains, validation, retrieval, and MiM. MiM is the user's private, user-taught personal memory system; do not merge it with model weights, other users' data, or repository artifacts.
3. **Coordination/agent plane** — task/context packaging, Agent routing, GitHub operations, Terminal Agent workspace helpers, and House coordination. Protocols and registries are not proof that a provider or agent is currently running.
4. **Repository governance plane** — source provenance, protected paths, PR admission, exact-head CI, regression evidence, release workflows, and post-merge verification.

## Core invariants

- Preserve the creator's raw instruction; distinguish questions, proposals, tasks, authorization and approvals.
- Resolve product/project entities before routing. A ChatGPT product question must not become a NINO repository task by keyword similarity.
- One PR has one primary lane and explicit path scope; shared-file collisions require coordination.
- An orchestrator may route and validate work but cannot create or widen creator authorization.
- Preserve the PR #205 immutable ancestry and all useful existing capabilities.
- **main** is the remote source of truth; implementation work happens on an isolated branch/worktree and enters main through a normal, non-draft PR.
- Bind every PR check to the exact current head SHA and current base. A stale green check is not evidence for a newer head.
- Keep runtime behavior, coordination contracts, and repository governance distinct in reports.
- Keep MiM data, credentials, API keys, and private conversation content out of GitHub artifacts, logs, issues, PRs, and documentation.
- Do not call a generated file authoritative input. Regenerate it from its source.

## Canonical subsystem documents

- [Architecture & Integration Map](docs/NINO_ARCHITECTURE_INTEGRATION_MAP.md)
- [Multi-Brain Architecture](docs/MULTI_BRAIN_ARCHITECTURE.md)
- [Multi-Brain Audit](docs/MULTI_BRAIN_AUDIT.md)
- [Multi-Brain Streaming Protocol](docs/MULTI_BRAIN_STREAMING_PROTOCOL.md)
- [Terminal Agent Workspace](docs/TERMINAL_AGENT_WORKSPACE.md)
- [Terminal Agent Admission Pipeline](docs/TERMINAL_AGENT_ADMISSION_PIPELINE.md)
- [Agent-Native Game Foundry](docs/NINO_AGENT_NATIVE_GAME_ENGINE.md)
- [GitHub Workflow Delivery Policy](docs/GITHUB_WORKFLOW_DELIVERY_POLICY.md)
- [File Guardrails](docs/FILE_GUARDRAILS.md)

## Operator continuity

Use [PROJECT_MAP.md](PROJECT_MAP.md), [SKILLS.md](SKILLS.md), [TASK_STATE.md](TASK_STATE.md), and [BUILD_STATE.md](BUILD_STATE.md) with the mandatory [Operator Start Here](docs/NINO_OPERATOR_START_HERE.md). These files answer different questions and should not be collapsed into one oversized prompt.
