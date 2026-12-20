'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const script = fs.readFileSync(path.join(__dirname, '..', 'terminal-agent-workspace.sh'), 'utf8');
assert(script.includes('git -C "$WORKSPACE" worktree add -b "$branch" "$path" "$base"'));
assert(script.includes('git -C "$path" config nino.candidateBaseSha "$base"'));
assert(script.includes('git -C "$path" merge-base "$base" "$head"'));
assert(script.includes('[[ "$merge_base" == "$base" ]]'));
assert(script.includes('trusted_filter="$WORKSPACE/tools/script-filter.js"'));
assert(script.includes('--trusted-workflow-root="$WORKSPACE"'));
assert(script.includes('candidate scripts are not executed'));
assert(script.includes('fetch --depth=1 --no-tags origin'));
assert(!script.includes('git reset --hard'));
assert(!script.includes('git push --force'));
assert(!script.includes('git branch -D'));
assert(!script.includes('git worktree remove'));

console.log('terminal-agent-workspace: 12 static safety assertions passed');
