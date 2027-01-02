# NINO Codex Plugin

This is a **skill-only Codex plugin** for work inside the NINO repository.

## What it adds

- A Codex-discoverable entry point to NINO's canonical repository policies.
- Routing into the existing skills/ library instead of creating a second skill registry.
- Guidance for exact-main ancestry, candidate branches, evidence, privacy, and external-service boundaries.

## What it does not add

- No MCP server, .mcp.json, ChatGPT App, .app.json, API endpoint, API key, shell permission, background worker, or external service.
- No automatic installation of third-party skills or plugins.
- No authority to bypass NINO policies, GitHub permissions, branch protection, exact-head checks, or platform safety requirements.

The plugin is listed in .agents/plugins/marketplace.json as an available local plugin. Listing it does not install it automatically. Codex must support the local marketplace and the user must choose to install it.

## Source of truth

The plugin skill is a routing adapter only. The authoritative instructions remain in:

- AGENTS.md
- docs/HUMAN_FOUNDATION_AND_EMPLOYEE_ID_POLICY.md
- docs/EMPLOYEE_OPERATING_POLICY.md
- docs/AGENT_AND_SKILL_ARCHITECTURE_POLICY.md
- docs/MAIN_ANCHORED_CHECKPOINT_POLICY.md
- docs/EXTERNAL_INFRASTRUCTURE_BOUNDARY_POLICY.md
- skills/_gates.md and the selected NINO skill's own files

NINO does not declare a repository-wide open-source license at the root. Do not redistribute this plugin or its contents under an assumed license.
