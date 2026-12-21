# github-ops
เมื่อประสาน PR/branch หรือใช้ gh_* ให้ตรวจ base SHA, head SHA และผล CI ก่อนแก้หรือปิดงาน

## Scope
This skill governs repository work through the NINO in-app `gh_*` workflow. It is not a claim that an external GitHub connector, shell, checkout, browser, or workflow-dispatch tool exists in every runtime. Use only tools actually available in the current session.

## 1. Discover before acting
1. Read `NOW.md` and the relevant handoff/skill notes before changing repository files.
2. Inspect current `main` SHA, existing branches, open PRs, and the exact target PR head. Never assume an earlier chat's status is still current.
3. Identify the concrete source files, callers, tests, generated outputs, and protected paths affected by the task.
4. Separate capability discovery from execution: a tool description or repository document does not prove that a tool is available or that an action succeeded.

## 2. Keep the two GitHub workflows distinct
- Inside the NINO app, use `gh_*` only when those tools are present and permitted by the app's allowlist.
- Outside the app, use the current session's connected GitHub tools only within their documented schemas and permissions.
- Do not pretend one workflow was used when the other was used. Do not use shell or another route to bypass repo-scoped permissions.

## 3. Branch and change discipline
1. Start from the latest `main` or continue an existing branch only after verifying its purpose, base, and current head.
2. Use a separate branch and PR for changes; preserve the existing code and tests.
3. Read the full target file before editing. Prefer a narrow patch over replacing a large file.
4. Treat `NOW.md`, `ai/manifest.json`, `house/state.json`, `home.json`, `tools/file-roles.json`, `skills/manifest.json`, and `skills/_gates.md` according to their ownership and generator rules. Never hand-edit generated snapshots to make checks appear green.
5. Never put tokens, API keys, passwords, or private user data in source, logs, prompts, fixtures, commits, or PR descriptions.

## 4. Verify honestly
1. Inspect the exact diff against the recorded base SHA.
2. Run the smallest relevant focused tests, then the repository-required checks where the environment permits.
3. Check GitHub Actions for the exact current PR head SHA. A green run on an older SHA does not validate a newer head.
4. Distinguish success, failure, skipped, queued, in-progress, and action-required. Do not summarize skipped or missing checks as passing.
5. If the session lacks a checkout, terminal, device, or workflow-dispatch capability, state that limitation. Creating a GitHub commit through an API is not evidence that tests ran.
6. Do not edit tests, workflows, or checkers merely to hide a failure. A change to a trust gate requires independent review of the trust boundary.

## 5. PR and history safety
- A PR is a review and transport mechanism, not proof that its content is safe.
- Keep candidate code and candidate-controlled workflow output untrusted until an independent trusted-base process verifies it.
- Do not merge, deploy, publish, delete remote refs, or rewrite history unless the owner explicitly authorizes that specific action and all required checks pass on the exact head.
- Never force-push over `main` or rewrite the immutable PR #205 ancestor.
- When consolidating PRs, map every capability to current source and tests first. Close or delete a source branch only after its unique capability is proven integrated or explicitly rejected with a reason.

## 6. Session handoff
Record the goal, branch, base SHA, latest head SHA, PR link, changed paths, tests and exact results, unresolved gaps, and one next action. On a new session, re-read GitHub state and verify the SHA before continuing; do not rely solely on conversation history.

## 7. Completion report
Separate:
- **Discovered:** what exists in source.
- **Verified:** what exact tests/checks ran and passed.
- **Partial:** what is implemented but not wired to a live runtime.
- **Gaps:** what remains untested or blocked.
- **Next:** the smallest evidence-backed step.

Never claim a feature is live because a file, document, test, or green badge exists.
