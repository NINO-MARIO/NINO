'use strict';

const assert = require('assert');
const { decideNextAction, evaluateProtocolRound } = require('../operator-decision-engine');

const main = 'a'.repeat(40);
const head = 'b'.repeat(40);
const task = { taskId: 'task-conveyor-01', objectiveKey: 'repo-conveyor', paths: ['tools/repo-conveyor.js'], targetBranch: 'main' };
const pr = overrides => Object.assign({
  number: 41, state: 'open', merged: false, objectiveKey: 'repo-conveyor',
  operatorOwned: true, headBranch: 'nino/repo-conveyor', baseBranch: 'main',
  headSha: head, evidenceHeadSha: head, checksHeadSha: head,
  commitCountAhead: 4, commitCountBehind: 0, changedPaths: ['tools/repo-conveyor.js'],
  dependencies: [], conflict: false, mergeable: true, updatedAt: '2026-12-23T10:00:00Z',
}, overrides || {});
const snapshot = pullRequests => ({ mainSha: main, pullRequests: pullRequests || [] });

let result = decideNextAction({ task, snapshot: snapshot([pr()]) });
assert.strictEqual(result.decision, 'reuse_existing_pr');
assert.strictEqual(result.mutationPerformed, false);

result = decideNextAction({ task, snapshot: snapshot([pr({ baseBranch: 'feat/parent', commitCountAhead: 5 })]), baseMigrationAuthorized: true });
assert.strictEqual(result.decision, 'retarget_existing_pr_to_main');

result = decideNextAction({ task, snapshot: snapshot([pr({ baseBranch: 'feat/parent', dependencies: [{ number: 40, state: 'open' }] })]), baseMigrationAuthorized: true });
assert.strictEqual(result.decision, 'wait_for_dependency');

result = decideNextAction({ task, snapshot: snapshot([pr({ evidenceHeadSha: main })]) });
assert.strictEqual(result.decision, 'refresh_exact_head_evidence');

result = decideNextAction({ task, snapshot: snapshot([pr({ operatorOwned: false, baseBranch: 'feat/parent' })]), baseMigrationAuthorized: true });
assert.strictEqual(result.decision, 'hold_non_owned_branch');

result = decideNextAction({ task, snapshot: snapshot([pr({ baseBranch: 'feat/parent', commitCountAhead: 25 })]), baseMigrationAuthorized: true });
assert.strictEqual(result.decision, 'rebuild_operator_branch_on_main');

result = decideNextAction({ task, snapshot: snapshot([pr(), pr({ number: 42, headBranch: 'nino/repo-conveyor' })]) });
assert.strictEqual(result.decision, 'consolidate_same_task_prs');

result = decideNextAction({ task, snapshot: snapshot([pr({ objectiveKey: 'other', changedPaths: ['tools/repo-conveyor.js'] })]) });
assert.strictEqual(result.decision, 'serialize_on_existing_work');

result = decideNextAction({ task, snapshot: snapshot(Array.from({ length: 10 }, (_, i) => pr({ number: i + 1, objectiveKey: 'x-' + i, changedPaths: ['other-' + i + '.js'] }))) });
assert.strictEqual(result.decision, 'create_one_feature_branch');
assert.strictEqual(result.consolidationRecommended, true);
assert.strictEqual(result.softLimit, 10);

result = decideNextAction({ task, snapshot: snapshot([]) });
assert.strictEqual(result.decision, 'create_one_feature_branch');

assert.throws(() => decideNextAction({ task: { ...task, paths: ['../secret'] }, snapshot: snapshot([]) }), /unsafe path/);
assert.throws(() => decideNextAction({ task, snapshot: { mainSha: 'short', pullRequests: [] } }), /full 40-character SHA/);


const protocolTask = { ...task, protocolChange: true };
const protocolRound = overrides => Object.assign({
  inventoryReviewed: true,
  phases: { inspect_existing: true, map_capabilities: true, implement: true, integrate: true, test: true, document: true, verify_exact_head: true },
  capabilities: [
    { group: 'terminal_agent', disposition: 'adapt', rationale: 'Preserve bounded workspace and verification lifecycle.', evidence: 'Terminal Agent source audit', sourcePaths: ['tools/terminal-agent-workspace.sh', 'tools/terminal-agent-loop-policy.js'], verification: 'workspace lifecycle tests' },
    { group: 'agent_read', disposition: 'retain', rationale: 'Reuse the canonical read-only retrieval path.', evidence: 'read-only task intake contract', sourcePaths: ['tools/task-envelope.js'] },
    { group: 'agent_write', disposition: 'adapt', rationale: 'Keep writes constrained to admitted candidate paths.', evidence: 'candidate workspace and promotion policy', sourcePaths: ['tools/terminal-agent-workspace.sh', 'tools/terminal-agent-loop-policy.js'], verification: 'write-scope regression tests' },
  ],
}, overrides || {});
result = decideNextAction({ task: protocolTask, snapshot: snapshot([pr()]) });
assert.strictEqual(result.decision, 'finish_protocol_round');
assert.strictEqual(result.mutationPerformed, false);
result = decideNextAction({ task: protocolTask, protocolRound: protocolRound({ phases: { inspect_existing: true } }), snapshot: snapshot([pr()]) });
assert.strictEqual(result.decision, 'finish_protocol_round');
assert.strictEqual(evaluateProtocolRound(protocolRound({ capabilities: protocolRound().capabilities.filter(x => x.group !== 'agent_write') })).complete, false);
assert.strictEqual(evaluateProtocolRound(protocolRound({ capabilities: protocolRound().capabilities.map(x => x.group === 'terminal_agent' ? { ...x, disposition: 'defer' } : x) })).complete, false, 'Terminal Agent is mandatory and cannot be deferred');
assert.strictEqual(evaluateProtocolRound(protocolRound({ capabilities: protocolRound().capabilities.map(x => x.group === 'agent_read' ? { ...x, sourcePaths: [] } : x) })).complete, false, 'capabilities must cite real repository source paths');
assert.strictEqual(evaluateProtocolRound(protocolRound({ capabilities: protocolRound().capabilities.map(x => x.group === 'agent_read' ? { ...x, disposition: 'defer', rationale: '' } : x) })).complete, false);
result = decideNextAction({ task: protocolTask, protocolRound: protocolRound(), snapshot: snapshot([pr()]) });
assert.strictEqual(result.decision, 'reuse_existing_pr');
assert.strictEqual(result.protocolRound.complete, true);

console.log('PASS operator decision engine: 18 deterministic cases');
