// NINO | Tool Capability Gateway contract tests
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..', '..');
const prompts = [];
let approval = true;
const ctx = {
  console, Date, setTimeout, clearTimeout, Promise, Map, Set, Object, Array,
  Number, String, TypeError, Error,
  confirm(message) { prompts.push(String(message)); return approval; }
};
ctx.globalThis = ctx;
ctx.window = ctx;
vm.createContext(ctx);
for (const file of [
  'mim/engine/00-core.js',
  'mim/engine/02-brain-registry.js',
  'mim/engine/67-tool-brain.js',
  'mim/engine/75-tool-capability-gateway.js'
]) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), ctx, { filename: file });
}

async function main() {
  const gateway = ctx.NINO.ToolCapabilityGateway;
  assert.ok(gateway, 'gateway is exposed');
  assert.strictEqual(gateway.executionAuthority, false, 'gateway is not an executor');

  const read = await gateway.authorize({ name: 'gh_tree', args: {} });
  assert.strictEqual(read.ok, true, 'catalogued read-only tool is allowed');
  assert.strictEqual(read.approvalRequired, false);
  assert.strictEqual(prompts.length, 0, 'read-only tool does not prompt');

  const write = await gateway.authorize({ name: 'gh_edit', args: { secret: 'MUST_NOT_APPEAR' } });
  assert.strictEqual(write.ok, true, 'catalogued write tool is allowed after approval');
  assert.strictEqual(write.approvalRequired, true);
  assert.strictEqual(prompts.length, 1, 'write tool requires one approval');
  assert.ok(!prompts[0].includes('MUST_NOT_APPEAR'), 'tool arguments and secrets are not copied into approval UI');

  approval = false;
  const declined = await gateway.authorize({ name: 'gh_delete', args: {} });
  assert.strictEqual(declined.ok, false);
  assert.strictEqual(declined.errorCode, 'OWNER_APPROVAL_DECLINED');

  approval = true;
  const unknown = await gateway.authorize({ name: 'unlisted_tool', args: {} });
  assert.strictEqual(unknown.ok, false);
  assert.strictEqual(unknown.errorCode, 'TOOL_NOT_CATALOGUED');

  const blocked = await gateway.authorize({ name: 'self_upgrade', args: {} });
  assert.strictEqual(blocked.ok, false);
  assert.strictEqual(blocked.errorCode, 'TOOL_POLICY_DENIED');

  ctx.confirm = undefined;
  const noUi = await gateway.authorize({ name: 'web_fetch', args: { url: 'https://example.invalid' } });
  assert.strictEqual(noUi.ok, false);
  assert.strictEqual(noUi.errorCode, 'OWNER_APPROVAL_UI_UNAVAILABLE');

  const invalid = await gateway.authorize({ name: '', args: {} });
  assert.strictEqual(invalid.ok, false);
  assert.strictEqual(invalid.errorCode, 'TOOL_NAME_INVALID');

  const orchestrator = fs.readFileSync(path.join(ROOT, 'js/orchestrator-tools.js'), 'utf8');
  const dispatchStart = orchestrator.indexOf('async function dispatchTool(call)');
  assert.ok(dispatchStart >= 0, 'legacy dispatcher exists');
  const dispatchBlock = orchestrator.slice(dispatchStart, dispatchStart + 1800);
  const gateAt = dispatchBlock.indexOf('ToolCapabilityGateway.authorize');
  const commonAt = dispatchBlock.indexOf('dispatchCommon(call)');
  const githubAt = dispatchBlock.indexOf('dispatchGH(call)');
  assert.ok(gateAt >= 0 && gateAt < commonAt && gateAt < githubAt,
    'all legacy tool routes pass the policy gate before dispatch');

  const html = fs.readFileSync(path.join(ROOT, 'chat.html'), 'utf8');
  const brainAt = html.indexOf('./mim/engine/67-tool-brain.js');
  const gatewayAt = html.indexOf('./mim/engine/75-tool-capability-gateway.js');
  const mimAt = html.indexOf('./mim/mim.js');
  assert.ok(brainAt >= 0 && gatewayAt > brainAt && gatewayAt < mimAt,
    'chat page loads Tool Brain before the gateway and before MiM boot');

  console.log('Tool Capability Gateway: risk catalog, approval, fail-closed dispatch, and load order passed.');
}
main().catch(error => { console.error(error); process.exit(1); });
