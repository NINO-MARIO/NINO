// NINO | conservative Specialist Dispatcher contract tests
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
  'mim/engine/70-yes-no-brain.js',
  'mim/engine/71-task-classifier.js',
  'mim/engine/72-specialist-dispatcher.js'
]) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), ctx, { filename: file });
}

async function main() {
  const N = ctx.NINO;
  const D = N.SpecialistDispatcher;
  assert.ok(D, 'dispatcher loads after classifier and Multi-Brain pipeline');

  const math = await D.dispatch('ช่วยคำนวณ 12 × 3 เท่าไหร่', {
    requestId: 'dispatch-math-1', channelId: 'test-chat'
  });
  assert.strictEqual(math.status, 'completed');
  assert.strictEqual(math.result.task, 'math.calculate');
  assert.strictEqual(math.result.modelRoom.results[0].value.result, 36);

  const ordinary = await D.dispatch('คุณเป็น AI ใช่ไหม', {
    requestId: 'dispatch-chat-1', channelId: 'test-chat'
  });
  assert.strictEqual(ordinary.status, 'chat',
    'ordinary conversation must remain on the legacy chat path');

  const noEvidence = await D.dispatch('ข่าวนี้จริงไหม', {
    requestId: 'dispatch-evidence-empty', channelId: 'test-chat'
  });
  assert.strictEqual(noEvidence.status, 'evidence_required');
  assert.strictEqual(noEvidence.reasonCode, 'EVIDENCE_NOT_SUPPLIED');

  const evidence = await D.dispatch('ข่าวนี้จริงไหม', {
    requestId: 'dispatch-evidence-1',
    channelId: 'test-chat',
    evidence: [
      { sourceId: 'record-A', type: 'document', stance: 'YES', summary: 'First caller-supplied record.' },
      { sourceId: 'record-B', type: 'test', stance: 'YES', summary: 'Second caller-supplied record.' }
    ]
  });
  assert.strictEqual(evidence.status, 'completed');
  assert.strictEqual(evidence.result.task, 'decision.yes-no');
  assert.strictEqual(evidence.result.modelRoom.results[0].value.verdict, 'YES');
  assert.strictEqual(evidence.result.modelRoom.results[0].value.verification, 'not-performed');

  const tooMany = await D.dispatch('ข่าวนี้จริงไหม', {
    requestId: 'dispatch-evidence-overflow',
    evidence: Array.from({ length: 33 }, (_, i) => ({
      sourceId: 'source-' + i, type: 'document', stance: 'YES', summary: 'Record.'
    }))
  });
  assert.strictEqual(tooMany.status, 'error');
  assert.strictEqual(tooMany.errorCode, 'EVIDENCE_LIST_INVALID');

  // Exercise cancellation races in a separate minimal host. The production
  // MultiBrain facade is intentionally frozen and must never be monkey-patched.
  const raceNino = {
    TaskClassifier: N.TaskClassifier,
    BrainRegistry: N.BrainRegistry,
    MultiBrain: {
      run: function (request, options) {
        return new Promise(resolve => {
          options.cancelToken.onCancel(reason => resolve({ status: 'cancelled', reason }));
        });
      }
    }
  };
  const raceCtx = { NINO: raceNino };
  raceCtx.globalThis = raceCtx;
  vm.createContext(raceCtx);
  const dispatcherFile = 'mim/engine/72-specialist-dispatcher.js';
  vm.runInContext(fs.readFileSync(path.join(ROOT, dispatcherFile), 'utf8'), raceCtx, {
    filename: dispatcherFile
  });
  const RaceD = raceNino.SpecialistDispatcher;
  const older = RaceD.dispatch('1 + 2', { requestId: 'slow-one', channelId: 'same-turn' });
  const newer = RaceD.dispatch('2 + 2', { requestId: 'slow-two', channelId: 'same-turn' });
  const olderResult = await older;
  assert.strictEqual(olderResult.status, 'superseded',
    'a previous turn must not publish after a newer turn owns the channel');
  assert.strictEqual(RaceD.cancel('slow-two', 'test-cancel'), true);
  const newerResult = await newer;
  assert.strictEqual(newerResult.status, 'cancelled');
  assert.strictEqual(RaceD.activeCount, 0, 'settled and cancelled requests must release ownership');

  console.log('Specialist Dispatcher: Math routing, evidence gate, legacy chat preservation, bounded input, cancellation and stale-turn suppression passed.');
}
main().catch(error => { console.error(error); process.exit(1); });
