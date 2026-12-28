// MiM | Agent Core contract tests (offline, isolated VM)
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.resolve(__dirname, '..', '..');
const chatHtml = fs.readFileSync(path.join(ROOT, 'chat.html'), 'utf8');
const chatScripts = [...chatHtml.matchAll(/<script[^>]+src=[\"']([^\"']+)[\"']/gi)]
  .map(match => match[1].replace(/^\.\//, ''));
const agentCoreAt = chatScripts.indexOf('mim/engine/70-agent-core.js');
const wikiAdapterAt = chatScripts.indexOf('mim/engine/71-knowledge-agent-adapter.js');
const workspaceAt = chatScripts.indexOf('mim/engine/72-workspace.js');
const atomicAt = chatScripts.indexOf('mim/engine/73-atomic.js');
const mimUiAt = chatScripts.indexOf('mim/mim.js');
assert.ok(agentCoreAt >= 0 && wikiAdapterAt > agentCoreAt && workspaceAt > wikiAdapterAt && atomicAt > workspaceAt && mimUiAt > atomicAt,
  'Agent, Wiki, Workspace and Atomic modules must load in dependency order before the MIM UI');
const ctx = { console, Date, setTimeout, clearTimeout, Promise, Map, Set, Object, Array, Number, String, TypeError, Error, JSON, Math };
ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'mim/engine/70-agent-core.js'), 'utf8'), ctx, { filename: 'mim/engine/70-agent-core.js' });
vm.runInContext(fs.readFileSync(path.join(ROOT, 'mim/engine/72-workspace.js'), 'utf8'), ctx, { filename: 'mim/engine/72-workspace.js' });
vm.runInContext(fs.readFileSync(path.join(ROOT, 'mim/engine/73-atomic.js'), 'utf8'), ctx, { filename: 'mim/engine/73-atomic.js' });
const Agent = ctx.NINO.MiMAgent;

async function main() {
  assert.ok(Agent && typeof Agent.create === 'function');
  const events = [];
  const agent = Agent.create({
    planner: async ({ goal, tools }) => {
      assert.strictEqual(goal, 'inspect local note');
      assert.ok(tools.some(t => t.id === 'note.read'));
      return { steps: [{ toolId: 'note.read', input: { key: 'alpha' } }] };
    },
    contextProvider: () => ({ refs: ['local-only'] }),
    journal: { append: event => events.push(event) }
  });
  let executed = 0;
  agent.registerTool({
    id: 'note.read', riskTier: 'T0',
    inputSchema: { type: 'object', required: ['key'], properties: { key: { type: 'string', maxLength: 40 } }, additionalProperties: false },
    execute: input => { executed++; return { value: 'found:' + input.key }; },
    verify: output => ({ ok: output.value === 'found:alpha', evidence: [{ source: 'fixture' }] })
  });
  const result = await agent.run({ taskId: 'agent-test-1', goal: 'inspect local note' });
  assert.strictEqual(result.status, Agent.status.OK);
  assert.strictEqual(executed, 1);
  assert.strictEqual(result.steps[0].evidence[0].source, 'fixture');
  assert.ok(events.some(e => e.type === 'step.verified'));
  assert.ok(events.some(e => e.type === 'task.completed'));

  const blocked = Agent.create({ planner: () => ({ steps: [{ toolId: 'unknown.tool', input: {} }] }) });
  const rejected = await blocked.run({ goal: 'try arbitrary tool' });
  assert.strictEqual(rejected.status, Agent.status.FAILED);
  assert.strictEqual(rejected.errorCode, 'TOOL_NOT_ALLOWLISTED:unknown.tool');

  let writes = 0;
  const guarded = Agent.create({ planner: () => ({ steps: [{ toolId: 'note.write', input: { text: 'x' } }] }) });
  guarded.registerTool({
    id: 'note.write', riskTier: 'T2',
    inputSchema: { type: 'object', required: ['text'], properties: { text: { type: 'string' } }, additionalProperties: false },
    execute: () => { writes++; return { saved: true }; },
    verify: output => output.saved === true
  });
  const noAuthority = await guarded.run({ goal: 'write a note' });
  assert.strictEqual(noAuthority.status, Agent.status.REJECTED);
  assert.strictEqual(writes, 0, 'write tool must not execute without authority');

  const authorized = Agent.create({
    planner: () => ({ steps: [{ toolId: 'note.write', input: { text: 'x' } }] }),
    authorize: request => request.riskTier === 'T2' && request.toolId === 'note.write'
  });
  authorized.registerTool({
    id: 'note.write', riskTier: 'T2',
    inputSchema: { type: 'object', required: ['text'], properties: { text: { type: 'string' } }, additionalProperties: false },
    execute: () => ({ saved: true }), verify: output => output.saved === true
  });
  assert.strictEqual((await authorized.run({ goal: 'write with permission' })).status, Agent.status.OK);

  const invalidInput = Agent.create({ planner: () => ({ steps: [{ toolId: 'note.read', input: { key: 'x', extra: 'no' } }] }) });
  invalidInput.registerTool({
    id: 'note.read', riskTier: 'T0',
    inputSchema: { type: 'object', required: ['key'], properties: { key: { type: 'string' } }, additionalProperties: false },
    execute: () => { throw new Error('must not execute'); }, verify: () => true
  });
  assert.strictEqual((await invalidInput.run({ goal: 'schema check' })).status, Agent.status.FAILED);

  const unverified = Agent.create({ planner: () => ({ steps: [{ toolId: 'note.read', input: {} }] }) });
  unverified.registerTool({ id: 'note.read', riskTier: 'T0', inputSchema: { type: 'object' }, execute: () => 'data', verify: () => false });
  assert.strictEqual((await unverified.run({ goal: 'verify output' })).status, Agent.status.UNVERIFIED);

  const cancelled = Agent.create({ planner: ({ cancelToken }) => { cancelToken.cancel('owner-stop'); return { steps: [{ toolId: 'never.run', input: {} }] }; } });
  cancelled.registerTool({ id: 'never.run', riskTier: 'T0', inputSchema: { type: 'object' }, execute: () => true, verify: () => true });
  assert.strictEqual((await cancelled.run({ goal: 'cancel task' })).status, Agent.status.CANCELLED);

  assert.throws(() => agent.registerTool({ id: 'bad id', riskTier: 'T0', execute: () => true, verify: () => true }), /TOOL_ID_INVALID/);
  assert.throws(() => agent.registerTool({ id: 'missing.verify', riskTier: 'T0', execute: () => true }), /TOOL_EXECUTOR_AND_VERIFIER_REQUIRED/);
  // Workspace + Atomic contracts: isolated local storage, revision checks and all-or-nothing batches.
  const storeData = new Map();
  let storageWrites = 0;
  const storage = {
    getItem: key => storeData.has(key) ? storeData.get(key) : null,
    setItem: (key, value) => { storageWrites++; storeData.set(key, String(value)); },
    removeItem: key => storeData.delete(key)
  };
  const Workspace = ctx.NINO.MiMWorkspace;
  const Atomic = ctx.NINO.MiMAtomic;
  assert.ok(Workspace && Atomic, 'Workspace and Atomic modules must be available');
  const workspace = Workspace.create({ storage });
  assert.strictEqual(workspace.create({ id: 'project-alpha', name: 'Project Alpha' }).ok, true);
  const atomic = Atomic.create({ workspace });
  assert.strictEqual(atomic.begin({ workspaceId: 'project-alpha', operationId: 'task-atomic-1' }).ok, true);
  assert.strictEqual(atomic.stage('task-atomic-1', { type: 'put', key: 'notes/plan', value: { title: 'Plan', steps: [1, 2] } }).ok, true);
  assert.strictEqual(atomic.stage('task-atomic-1', { type: 'put', key: 'notes/status', value: { state: 'draft' } }).ok, true);
  assert.strictEqual(atomic.preview('task-atomic-1').mutations.length, 2);
  const beforeCommitWrites = storageWrites;
  const committed = atomic.commit('task-atomic-1');
  assert.strictEqual(committed.ok, true);
  assert.strictEqual(committed.receipt.revision, 1);
  assert.strictEqual(storageWrites, beforeCommitWrites + 1, 'a multi-item transaction must persist through one storage write');
  assert.strictEqual(workspace.read('project-alpha', 'notes/plan').value.title, 'Plan');
  assert.strictEqual(workspace.read('project-alpha', 'notes/status').value.state, 'draft');
  assert.strictEqual(atomic.commit('task-atomic-1').replayed, true, 'repeated commit must be idempotent');

  const stale = atomic.begin({ workspaceId: 'project-alpha', operationId: 'task-stale' });
  assert.strictEqual(stale.transaction.baseRevision, 1);
  assert.strictEqual(atomic.begin({ workspaceId: 'project-alpha', operationId: 'task-atomic-2' }).ok, true);
  atomic.stage('task-atomic-2', { type: 'put', key: 'notes/next', value: 'second' });
  assert.strictEqual(atomic.commit('task-atomic-2').ok, true);
  atomic.stage('task-stale', { type: 'put', key: 'notes/stale', value: 'must not land' });
  assert.strictEqual(atomic.commit('task-stale').code, 'WORKSPACE_REVISION_CONFLICT');
  assert.strictEqual(workspace.read('project-alpha', 'notes/stale').ok, false, 'stale transaction must not partially write');

  const revisionBeforeInvalid = workspace.get('project-alpha').revision;
  const invalidBatch = workspace.applyAtomic('project-alpha', {
    operationId: 'invalid-batch', expectedRevision: revisionBeforeInvalid,
    mutations: [{ type: 'put', key: 'notes/would-leak', value: 'x' }, { type: 'delete', key: '../escape' }]
  });
  assert.strictEqual(invalidBatch.ok, false);
  assert.strictEqual(workspace.get('project-alpha').revision, revisionBeforeInvalid);
  assert.strictEqual(workspace.read('project-alpha', 'notes/would-leak').ok, false, 'invalid batch must apply zero mutations');

  const replay = workspace.applyAtomic('project-alpha', {
    operationId: 'task-atomic-1', expectedRevision: 0,
    mutations: [
      { type: 'put', key: 'notes/plan', value: { title: 'Plan', steps: [1, 2] } },
      { type: 'put', key: 'notes/status', value: { state: 'draft' } }
    ]
  });
  assert.strictEqual(replay.ok, true);
  assert.strictEqual(replay.replayed, true);
  const conflictReplay = workspace.applyAtomic('project-alpha', {
    operationId: 'task-atomic-1', expectedRevision: 0,
    mutations: [{ type: 'put', key: 'notes/plan', value: 'different payload' }]
  });
  assert.strictEqual(conflictReplay.code, 'WORKSPACE_IDEMPOTENCY_CONFLICT');

  atomic.begin({ workspaceId: 'project-alpha', operationId: 'task-abort' });
  atomic.stage('task-abort', { type: 'put', key: 'notes/aborted', value: true });
  assert.strictEqual(atomic.abort('task-abort', 'owner cancelled').ok, true);
  assert.strictEqual(atomic.commit('task-abort').code, 'ATOMIC_TRANSACTION_NOT_COMMITTABLE');
  assert.strictEqual(workspace.read('project-alpha', 'notes/aborted').ok, false);

  const reloadedWorkspace = Workspace.create({ storage });
  assert.strictEqual(reloadedWorkspace.get('project-alpha').revision, revisionBeforeInvalid);
  assert.strictEqual(reloadedWorkspace.read('project-alpha', 'notes/plan').value.title, 'Plan');
  assert.strictEqual(reloadedWorkspace.create({ id: '../escape', name: 'Bad' }).ok, false);
  console.log('MiM Agent Core + Workspace + Atomic: bounded planning, local isolation, revision control, idempotency, abort and all-or-nothing commits passed.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
