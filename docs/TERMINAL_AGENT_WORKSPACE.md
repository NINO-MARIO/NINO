# Terminal Agent Workspace — 100-Commit Window

## Purpose

Use a small, predictable local checkout for routine Terminal Agent work. The
100-commit limit applies **only to the agent's local workspace**. It is not a
request to delete, squash, expire, or rewrite GitHub history.

## Immutable history rule

PR #205 remains a permanent project ancestor. Its merge commit is:

`f562900cbbc67c802f9220d23c72e933d97a62ba`

Never delete PR #205, close it as cleanup, rewrite its commits, force-push over
its ancestry, or replace its merge commit. Keep the GitHub remote's full history
as the authoritative record. Routine workspace operations must not run
`git push --force`, `git reset --hard`, `git gc --prune`, or remote-ref deletion.

## Use

On a machine with Git installed:

```sh
bash tools/terminal-agent-workspace.sh init
bash tools/terminal-agent-workspace.sh refresh
bash tools/terminal-agent-workspace.sh status
```

The default workspace is `~/.cache/nino-terminal-agent`; set
`NINO_WORKSPACE` to choose another local path. Initialization clones only
`main` at depth 100. Refresh updates the local remote-tracking ref with a
100-commit window and does not reset or overwrite uncommitted work.

When a task genuinely requires an older commit:

```sh
bash tools/terminal-agent-workspace.sh fetch-commit <40-character-sha>
```

To retrieve and verify the immutable PR #205 merge object:

```sh
bash tools/terminal-agent-workspace.sh fetch-pr205
```

Fetching an older object is on demand. The helper does not automatically
unshallow the repository, rewrite refs, or delete any remote data. If GitHub
does not permit fetching a raw SHA directly, stop and use an explicitly
reviewed historical-recovery procedure; do not improvise a destructive cleanup.

## Scope and limitation

This helper provides a safe, repeatable workspace setup for a Terminal Agent
host that can run shell commands. It does not change GitHub's remote retention,
delete pull requests, or silently reconfigure an external hosted agent service.
The host must explicitly invoke this helper to use the 100-commit workspace.
