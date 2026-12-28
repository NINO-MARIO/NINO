// NINO | Multi-Brain Pipeline contract tests (offline, isolated VM)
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
  'mim/engine/02-brain-registry.js',
  'mim/engine/10-text.js',
  'mim/data/thai-primary.js',
  'mim/engine/57-primary.js',
  'mim/engine/63-adapters.js',
  'mim/engine/64-brain-router.js',
  'mim/engine/65-model-room.js',
  'mim/engine/66-multi-brain-pipeline.js'
]) vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), ctx, { filename: file });

const Registry = ctx.NINO.BrainRegistry;
const Pipeline = ctx.NINO.MultiBrain;
function addBrain(id, capability, value) {
  Registry.register({
    id, version: '1.0.0', kind: 'deterministic', privacy: 'local-only',
    capabilities: [capability],
    availability: () => true,
    run: (request, emit) => {
      if (typeof emit === 'function') emit('pipeline.test.started', { capability });
      return { status: 'ok', value };
    }
  });
}
async function main() {
  assert.ok(Pipeline, 'pipeline is exposed after Model Room');
  assert.strictEqual(Pipeline.maxBrains, 4);
  assert.strictEqual(Pipeline.version, '1.0.0');

  addBrain('pipeline.alpha', 'pipeline.same', { answer: '42', nested: { a: 1, b: 2 } });
  addBrain('pipeline.beta', 'pipeline.same', { nested: { b: 2, a: 1 }, answer: '42' });
  const sameRequest = {
    requestId: 'pipeline-same-1', task: 'pipeline.same',
    input: { prompt: 'test' }, policy: { network: 'local-only' }
  };
  const before = JSON.stringify(sameRequest);
  const observedEvents = [];
  const unanimous = await Pipeline.run(sameRequest, { onEvent: event => observedEvents.push(event) });
  assert.strictEqual(unanimous.status, 'unanimous');
  assert.strictEqual(unanimous.modelRoom.consensus.agreementCount, 2);
  assert.strictEqual(observedEvents.length, 2, 'pipeline forwards Router specialist events');
  assert.ok(observedEvents.every(event => event.type === 'pipeline.test.started'));
  assert.deepStrictEqual(Array.from(unanimous.provenance.invokedBrainIds), ['pipeline.alpha', 'pipeline.beta']);
  assert.strictEqual(JSON.stringify(sameRequest), before, 'pipeline must not mutate caller input');
  assert.ok(Object.isFrozen(unanimous) && Object.isFrozen(unanimous.provenance));

  addBrain('pipeline.gamma', 'pipeline.disagree', 'left');
  addBrain('pipeline.delta', 'pipeline.disagree', 'right');
  const disagreement = await Pipeline.run({
    requestId: 'pipeline-disagree-1', task: 'pipeline.disagree', input: {}
  });
  assert.strictEqual(disagreement.status, 'disagreement');
  assert.strictEqual(disagreement.modelRoom.consensus, null);

  const single = await Pipeline.run({
    requestId: 'pipeline-thai-1', task: 'thai.primary.answer',
    input: { text: 'ก คืออะไร' }, policy: { network: 'local-only' }
  });
  assert.strictEqual(single.status, 'single_result');
  assert.strictEqual(single.router.results[0].value.id, 'primary');
  assert.strictEqual(single.modelRoom.results[0].evidence[0].sourceId, 'mim/data/thai-primary.js');

  const token = Registry.createCancelToken();
  token.cancel('pipeline-test-stop');
  const cancelled = await Pipeline.run({
    requestId: 'pipeline-cancel-1', task: 'pipeline.same', input: {}
  }, { cancelToken: token });
  assert.strictEqual(cancelled.status, 'cancelled');
  assert.ok(cancelled.router.results.every(x => x.status === 'cancelled'));

  const bounded = await Pipeline.run({
    requestId: 'pipeline-bound-1', task: 'pipeline.same', input: {}
  }, { maxBrains: 99 });
  assert.strictEqual(bounded.router.results.length, 2, 'router keeps its own hard fan-out bound');

  const invalid = await Pipeline.run({ requestId: '', task: 'bad task', input: {} });
  assert.strictEqual(invalid.status, 'error');
  assert.strictEqual(invalid.errorCode, 'INVALID_REQUEST');
  assert.strictEqual(invalid.modelRoom, null);

  console.log('Multi-Brain Pipeline: Router -> Model Room, Thai adapter path, agreement, disagreement, cancellation, bounds, provenance, and immutability passed.');
}
main().catch(error => { console.error(error); process.exit(1); });
