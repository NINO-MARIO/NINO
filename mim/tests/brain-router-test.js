// NINO | Brain Router contract tests (offline, isolated VM)
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.resolve(__dirname, '..', '..');
const ctx = { console, Date, setTimeout, clearTimeout, Promise, Map, Set, Object, Array, Number, String, TypeError, Error };
ctx.globalThis = ctx;
vm.createContext(ctx);
for (const file of [
  'mim/engine/00-core.js',
  'mim/engine/02-brain-registry.js'
]) vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), ctx, { filename: file });

const R = ctx.NINO.BrainRegistry;
const descriptor = (id, status) => ({
  id, version: '1.0.0', kind: 'deterministic', privacy: 'local-only',
  capabilities: ['test.route'],
  availability: () => true,
  run: () => ({ status, value: status === 'ok' ? id : null, confidence: status === 'ok' ? 1 : null })
});
R.register(descriptor('zeta.brain', 'ok'));
R.register(descriptor('alpha.brain', 'abstain'));
R.register(descriptor('middle.brain', 'ok'));
R.register({
  id: 'online.brain', version: '1.0.0', kind: 'language',
  privacy: 'user-opted-online', capabilities: ['test.route'],
  availability: () => true, run: () => ({ status: 'ok', value: 'must-not-run' })
});
vm.runInContext(fs.readFileSync(path.join(ROOT, 'mim/engine/64-brain-router.js'), 'utf8'), ctx,
  { filename: 'mim/engine/64-brain-router.js' });

const Router = ctx.NINO.BrainRouter;
async function main() {
  assert.ok(Router, 'router is exposed after registry');
  assert.strictEqual(Router.maxBrains, 4);

  const input = { text: 'unchanged' };
  const request = { requestId: 'route-1', task: 'test.route', input, policy: { network: 'local-only' } };
  const before = JSON.stringify(request);
  const routed = await Router.route(request);
  assert.strictEqual(routed.status, 'partial', 'mixed ok/abstain results remain partial');
  assert.deepStrictEqual(Array.from(routed.candidateBrainIds), ['alpha.brain', 'middle.brain', 'zeta.brain']);
  assert.deepStrictEqual(Array.from(routed.results, x => x.brainId), ['alpha.brain', 'middle.brain', 'zeta.brain']);
  assert.strictEqual(routed.results[0].status, 'abstain', 'abstention is preserved');
  assert.strictEqual(routed.results[1].value, 'middle.brain');
  assert.strictEqual(JSON.stringify(request), before, 'router must not mutate caller input');
  assert.strictEqual(routed.metrics.invokedCount, 3, 'online-only adapter is excluded');

  const bounded = await Router.route(request, { maxBrains: 99 });
  assert.strictEqual(bounded.results.length, 3);
  assert.deepStrictEqual(Array.from(bounded.omittedBrainIds), []);

  const noMatch = await Router.route({
    requestId: 'route-none', task: 'missing.capability', input: {}
  });
  assert.strictEqual(noMatch.status, 'unavailable');
  assert.strictEqual(noMatch.results.length, 0);

  const invalid = await Router.route({ requestId: '', task: 'bad task', input: {} });
  assert.strictEqual(invalid.status, 'error');
  assert.strictEqual(invalid.errorCode, 'INVALID_REQUEST');

  const abstainRegistry = ctx.NINO.BrainRegistry;
  const abstainOnly = await Router.route({
    requestId: 'route-abstain', task: 'unused.capability', input: {}
  });
  assert.strictEqual(abstainOnly.status, 'unavailable');
  console.log('Brain Router: deterministic local fan-out, privacy, bounds, abstention, and immutability passed.');
}
main().catch(error => { console.error(error); process.exit(1); });
