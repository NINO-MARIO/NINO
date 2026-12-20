// NINO | Model Room contract tests (offline, isolated VM)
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
  'mim/engine/65-model-room.js'
]) vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), ctx, { filename: file });

const Room = ctx.NINO.ModelRoom;
async function main() {
  assert.ok(Room, 'Model Room is exposed after Router');
  assert.strictEqual(Room.maxBrains, 4);

  const same = {
    requestId: 'room-1', task: 'test.aggregate', status: 'ok',
    candidateBrainIds: ['alpha.brain', 'beta.brain'],
    omittedBrainIds: [],
    results: [
      { brainId: 'alpha.brain', status: 'ok', value: { answer: '42', nested: { b: 2, a: 1 } }, confidence: 0.8, evidence: [{ sourceId: 'a' }] },
      { brainId: 'beta.brain', status: 'ok', value: { nested: { a: 1, b: 2 }, answer: '42' }, confidence: 0.9, evidence: [{ sourceId: 'b' }] }
    ]
  };
  const before = JSON.stringify(same);
  const unanimous = Room.analyze(same);
  assert.strictEqual(unanimous.status, 'unanimous', 'object key order does not change content agreement');
  assert.strictEqual(unanimous.consensus.agreementCount, 2);
  assert.strictEqual(unanimous.results.length, 2, 'individual specialist records are retained');
  assert.strictEqual(unanimous.results[0].evidence[0].sourceId, 'a');
  assert.strictEqual(JSON.stringify(same), before, 'analysis must not mutate router output');
  assert.ok(Object.isFrozen(unanimous) && Object.isFrozen(unanimous.results));

  const single = Room.analyze({
    requestId: 'room-single', task: 'test.aggregate',
    candidateBrainIds: ['one.brain'],
    results: [{ brainId: 'one.brain', status: 'ok', value: 'only' }]
  });
  assert.strictEqual(single.status, 'single_result');
  assert.strictEqual(single.consensus, null, 'one brain is not multi-brain consensus');

  const disagreement = Room.analyze({
    requestId: 'room-disagree', task: 'test.aggregate',
    candidateBrainIds: ['one.brain', 'two.brain'],
    results: [
      { brainId: 'one.brain', status: 'ok', value: 'A' },
      { brainId: 'two.brain', status: 'ok', value: 'B' }
    ]
  });
  assert.strictEqual(disagreement.status, 'disagreement');
  assert.strictEqual(disagreement.consensus, null);
  assert.deepStrictEqual(Array.from(disagreement.disagreementBrainIds), ['one.brain', 'two.brain']);

  const partial = Room.analyze({
    requestId: 'room-partial', task: 'test.aggregate',
    candidateBrainIds: ['one.brain', 'two.brain'],
    results: [
      { brainId: 'one.brain', status: 'ok', value: 'A' },
      { brainId: 'two.brain', status: 'abstain', value: null }
    ]
  });
  assert.strictEqual(partial.status, 'partial');
  assert.strictEqual(partial.counts.abstain, 1);
  assert.strictEqual(partial.consensus, null, 'abstention prevents false consensus');

  const empty = Room.analyze({
    requestId: 'room-empty', task: 'test.aggregate',
    candidateBrainIds: [], results: []
  });
  assert.strictEqual(empty.status, 'unavailable');

  const duplicate = Room.analyze({
    requestId: 'room-duplicate', task: 'test.aggregate',
    candidateBrainIds: ['one.brain', 'one.brain'],
    results: [{ brainId: 'one.brain', status: 'ok', value: 'A' }]
  });
  assert.strictEqual(duplicate.errorCode, 'BRAIN_SET_INVALID');

  const malformed = Room.analyze({ requestId: 'bad', task: 'bad task', results: [] });
  assert.strictEqual(malformed.errorCode, 'INVALID_ROUTER_RESULT');

  // Real end-to-end: existing Thai Primary -> Registry -> Router -> Model Room.
  const routed = await ctx.NINO.BrainRouter.route({
    requestId: 'thai-room-1', task: 'thai.primary.answer',
    input: { text: 'ก คืออะไร' }, policy: { network: 'local-only' }
  });
  const room = Room.analyze(routed);
  assert.strictEqual(room.status, 'single_result');
  assert.strictEqual(room.results[0].value.id, 'primary');
  assert.strictEqual(room.results[0].evidence[0].sourceId, 'mim/data/thai-primary.js');

  console.log('Model Room: immutable evidence collation, unanimous agreement, disagreement, abstention, validation, and real Thai adapter path passed.');
}
main().catch(error => { console.error(error); process.exit(1); });
