// MiM | Agent Core contract tests (offline, isolated VM)
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.resolve(__dirname, '..', '..');
const chatHtml = fs.readFileSync(path.join(ROOT, 'chat.html'), 'utf8');
const chatScripts = [...chatHtml.matchAll(/<script[^>]+src=[\"']([^\"']+)[\"']/gi)]
  .map(match => match[1].replace(/^\\.\\//, ''));
const agentCoreAt = chatScripts.indexOf('mim/engine/70-agent-core.js');
const wikiAdapterAt = chatScripts.indexOf('mim/engine/71-knowledge-agent-adapter.js');
const mimUiAt = chatScripts.indexOf('mim/mim.js');
assert.ok(agentCoreAt >= 0 && wikiAdapterAt > agentCoreAt && mimUiAt > wikiAdapterAt,
  'Agent Core and Wiki adapter must load after their dependencies and before the MIM UI');
const ctx = { console, Date, setTimeout, clearTimeout, Promise, Map, Set, Object, Array, Number, String, TypeError, Error, JSON, Math };
ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'mim/engine/70-agent-core.js'), 'utf8'), ctx, { filename: 'mim/engine/70-agent-core.js' });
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
  console.log('MiM Agent Core: bounded planning, allowlist, schema, authorization, verification, journal and cancellation passed.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
