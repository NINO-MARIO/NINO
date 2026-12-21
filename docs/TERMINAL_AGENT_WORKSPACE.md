# Terminal Agent Workspace and Candidate Admission

## Purpose

Use a bounded local checkout for routine repository work while keeping GitHub's complete remote history authoritative. The default local clone/fetch window is 100 commits; this is a workspace optimization, not a request to rewrite or delete remote history.

## Immutable history

PR #205 remains the permanent ancestor at merge commit `f562900cbbc67c802f9220d23c72e933d97a62ba`. The helper can fetch that object and verify the remote `archive/pr205-ancestor` ref points to the exact same SHA. Never force-push, reset a user's working tree, delete remote refs, or prune GitHub history as part of workspace maintenance.

## Workspace commands

```sh
bash tools/terminal-agent-workspace.sh init
bash tools/terminal-agent-workspace.sh refresh
bash tools/terminal-agent-workspace.sh status
bash tools/terminal-agent-workspace.sh fetch-commit <40-character-sha>
bash tools/terminal-agent-workspace.sh fetch-pr205
```

The default workspace is `~/.cache/nino-terminal-agent`; `NINO_WORKSPACE` can select another path. Initialization clones `main` at depth 100. Refresh updates the remote-tracking ref without resetting or overwriting uncommitted files. Older commit objects are fetched only on explicit request; the helper does not automatically unshallow the checkout.

## Candidate worktrees

The current helper also supports isolated candidate worktrees:

```sh
bash tools/terminal-agent-workspace.sh candidate-create <safe-name>
bash tools/terminal-agent-workspace.sh candidate-status <safe-name>
bash tools/terminal-agent-workspace.sh candidate-check <safe-name> [base-sha]
```

Candidate worktrees are separate working directories, **not OS security sandboxes**. Candidate checks require an exact recorded base, verify fast-forward ancestry, use a clean trusted-base worktree, verify the trusted Script Water Treatment implementation against the base commit, and inspect candidate files as data. The candidate's own scripts are not executed by the trusted filter.

The helper refuses to overwrite existing workspace/candidate paths and does not silently reset or remove worktrees. It does not configure an external hosted Terminal Agent service; the host must explicitly invoke it.

## Security limits

- A local trusted worktree is not a substitute for the hosted default-branch admission controller.
- Candidate-controlled workflows, scripts, tests, and artifacts are untrusted until independently verified.
- A passing local check does not authorize merge, deployment, or release.
- Keep secrets and write credentials out of candidate execution.
- Use exact commit SHAs and independently verify the source of gate code.

