# NINO Team Gateway

This directory is reserved for the Claude.ai-first Remote MCP service.

Current status: design only. No executable server, OAuth provider, secrets, Render service, or public endpoint exists yet.

Primary client: Claude website Custom Connector (Remote MCP over HTTPS/443), not Claude Code. No Anthropic API key is required or permitted for this integration.

Read docs/CLAUDE_AI_REMOTE_MCP.md before adding code.

Implementation must remain fail-closed and read-only first. Do not add arbitrary shell, unrestricted GitHub URLs, write/merge/release/deploy tools, secret access, or remote Android Terminal Agent access.

The existing tools/claude-proxy is a different Anthropic Messages API proxy and must not be repurposed.

Render is the approved host for a separate Web Service, but actual service creation/deployment, paid resources, and dashboard secret configuration are not authorized by that hosting decision.