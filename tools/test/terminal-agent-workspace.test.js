'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const script = fs.readFileSync(path.join(__dirname, '..', 'terminal-agent-workspace.sh'), 'utf8');
assert(script.includes('git -C "$WORKSPACE" worktree add -b "$branch" "$path" "$base"'));
assert(script.includes('git -C "$path" config nino.candidateBaseSha "$base"'));
assert(script.includes('git -C "$path" merge-base "$base" "$head"'));
assert(script.includes('[[ "$merge_base" == "$base" ]]'));
assert(script.includes('trusted_root="$CANDIDATES/.trusted-main-$base"'));
assert(script.includes('trusted_filter="$trusted_root/tools/script-filter.js"'));
assert(script.includes('[[ -e "$path/.git" ]] || die "candidate worktree not found: $path"'));
assert(script.includes('[[ -z "$(git -C "$trusted_root" status --porcelain)" ]] || die "trusted base worktree is modified; refusing to execute its filter"'));
assert(script.includes('--trusted-workflow-root="$trusted_root"'));
assert(script.includes('candidate scripts are not executed'));
assert(script.includes('fetch --depth=1 --no-tags origin'));
assert(!script.includes('git reset --hard'));
assert(!script.includes('git push --force'));
assert(!script.includes('git branch -D'));
assert(!script.includes('git worktree remove'));

console.log('terminal-agent-workspace: static safety contract assertions passed');

// The trusted main-branch admission workflow already executes this harness.
// Keep the scheduler regression suite under that same trusted entrypoint.
require('./admission-scheduler.test.js').run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
