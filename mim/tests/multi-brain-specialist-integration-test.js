// NINO | Multi-Brain specialist integration contract (offline, isolated VM)
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.resolve(__dirname, '..', '..');
const ctx = {
  console, Date, setTimeout, clearTimeout, Promise, Map, Set,
  Object, Array, Number, String, TypeError, Error, Math, RegExp
};
ctx.globalThis = ctx;
vm.createContext(ctx);

for (const file of [
  'mim/engine/00-core.js',
  'mim/engine/02-brain-registry.js',
  'mim/engine/10-text.js',
  'mim/engine/53-skills.js',
  'mim/engine/63-adapters.js',
  'mim/engine/64-brain-router.js',
  'mim/engine/65-model-room.js',
  'mim/engine/66-multi-brain-pipeline.js',
  'mim/engine/70-yes-no-brain.js'
]) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), ctx, { filename: file });
}

async function main() {
  const N = ctx.NINO;
  assert.ok(N.MultiBrain && N.BrainRegistry, 'the actual Router -> Model Room pipeline must load');

  const math = await N.MultiBrain.run({
    requestId: 'integration-math-42',
    task: 'math.calculate',
    input: { expression: '6 × 7' },
    policy: { network: 'local-only' }
  });
  assert.strictEqual(math.status, 'single_result');
  assert.deepStrictEqual(Array.from(math.provenance.invokedBrainIds), ['math.calculate']);
  assert.strictEqual(math.modelRoom.results[0].status, 'ok');
  assert.strictEqual(math.modelRoom.results[0].value.result, 42);
  assert.strictEqual(math.modelRoom.results[0].evidence[0].sourceId, 'mim/engine/53-skills.js');

  const unsupportedMath = await N.MultiBrain.run({
    requestId: 'integration-math-unsupported',
    task: 'math.calculate',
    input: { expression: 'sqrt(9)' },
    policy: { network: 'local-only' }
  });
  assert.strictEqual(unsupportedMath.modelRoom.results[0].status, 'abstain',
    'unsupported expressions must remain abstentions through Model Room');

  const yes = await N.MultiBrain.run({
    requestId: 'integration-decision-yes',
    task: 'decision.yes-no',
    input: {
      proposition: 'The supplied records support the proposition.',
      evidence: [
        { sourceId: 'record-A', type: 'document', stance: 'YES', summary: 'First supplied record.' },
        { sourceId: 'record-B', type: 'test', stance: 'YES', summary: 'Second supplied record.' }
      ]
    },
    policy: { network: 'local-only' }
  });
  assert.strictEqual(yes.status, 'single_result');
  assert.deepStrictEqual(Array.from(yes.provenance.invokedBrainIds), ['decision.yes-no']);
  assert.strictEqual(yes.modelRoom.results[0].value.verdict, 'YES');
  assert.strictEqual(yes.modelRoom.results[0].value.verification, 'not-performed');
  assert.strictEqual(yes.modelRoom.results[0].confidence, null);

  const unknown = await N.MultiBrain.run({
    requestId: 'integration-decision-unknown',
    task: 'decision.yes-no',
    input: { proposition: 'No evidence is supplied.', evidence: [] },
    policy: { network: 'local-only' }
  });
  assert.strictEqual(unknown.modelRoom.results[0].status, 'abstain');
  assert.strictEqual(unknown.modelRoom.results[0].value.verdict, 'UNKNOWN');
  assert.strictEqual(unknown.modelRoom.results[0].value.reasonCode, 'NO_EVIDENCE');

  const conflict = await N.MultiBrain.run({
    requestId: 'integration-decision-conflict',
    task: 'decision.yes-no',
    input: {
      proposition: 'The supplied records disagree.',
      evidence: [
        { sourceId: 'record-yes', type: 'document', stance: 'YES', summary: 'One supplied record.' },
        { sourceId: 'record-no', type: 'observation', stance: 'NO', summary: 'A conflicting supplied record.' }
      ]
    },
    policy: { network: 'local-only' }
  });
  assert.strictEqual(conflict.modelRoom.results[0].status, 'abstain');
  assert.strictEqual(conflict.modelRoom.results[0].value.verdict, 'UNKNOWN');
  assert.strictEqual(conflict.modelRoom.results[0].value.reasonCode, 'CONFLICTING_EVIDENCE');

  console.log('Multi-Brain specialist integration: Math and YES/NO/UNKNOWN route through Router -> Model Room with provenance and abstention preserved.');
}

main().catch(error => { console.error(error); process.exit(1); });
