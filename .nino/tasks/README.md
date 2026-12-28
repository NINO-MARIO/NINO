# Repository task envelopes

This directory is the repository-native task intake location. Each task is a JSON file named .nino/tasks/<task_id>.json and is submitted on a task branch through a pull request.

- Read the canonical policy: docs/NINO_TERMINAL_AGENT_REPOSITORY_TASK_POLICY.md.
- Validate against docs/schemas/nino-task-envelope-v1.schema.json.
- The current v1 validator accepts read-only tasks only.
- intent is a routing hint, never an authorization grant.
- Use the exact main SHA as base_sha; the intake workflow rejects stale task bases.
- Keep scopes narrow and list repository-relative paths only.
- Do not include API keys, access tokens, private memory, raw chat transcripts, or personal data.
- Do not use GitHub Issues, comments, or labels as task transport.
- A successful intake check means the task envelope passed validation; it does not mean the requested objective has been executed or completed.

The trusted workflow runs code from the exact PR base and reads candidate task files as data. It has read-only repository permissions and does not execute candidate-branch scripts.
