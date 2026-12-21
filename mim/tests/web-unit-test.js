// NINO | Web Unit read-only snapshot regression test
// Run: node mim/tests/web-unit-test.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const source = fs.readFileSync(path.join(__dirname, '..', 'engine', '69-web-unit.js'), 'utf8');

const calls = { list: 0, invoke: 0, invokeSync: 0, router: 0, pipeline: 0, fallback: 0 };
const context = {
  NINO: {
    BrainRegistry: {
      list() {
        calls.list++;
        return [
          { id: 'fly.ranker', version: '1.0.0', kind: 'ranker', privacy: 'local-only', capabilities: ['fly.rank'] },
          { id: 'thai.primary', version: '1.0.0', kind: 'deterministic', privacy: 'local-only', capabilities: ['thai.primary.answer'] },
          { id: 'keyboard.suggest', version: '1.0.0', kind: 'decision', privacy: 'local-only', capabilities: ['keyboard.suggest'] }
        ];
      },
      invoke() { calls.invoke++; throw new Error('Web Unit must not invoke brains'); },
      invokeSync() { calls.invokeSync++; throw new Error('Web Unit must not invoke brains'); }
    },
    Spiking: { tokensOf() {}, rerank() {}, RERANK_CANDIDATE_MAX: 16, RERANK_OUTPUT_MAX: 64 },
    BrainRouter: { maxBrains: 4, route() { calls.router++; throw new Error('must not route'); } },
    ModelRoom: { maxBrains: 4, analyze() { throw new Error('must not analyze'); } },
    MultiBrain: { run() { calls.pipeline++; throw new Error('must not run pipeline'); } },
    MultiBrainFallback: { mode: 'local-only', resolve() { calls.fallback++; throw new Error('must not resolve fallback'); } }
  }
};
context.globalThis = context;
vm.createContext(context);
vm.runInContext(source, context, { filename: '69-web-unit.js' });

const result = context.NINO.WebUnit.snapshot();
assert.strictEqual(result.mode, 'read-only');
assert.strictEqual(result.registry.loaded, true);
assert.strictEqual(result.registry.brainCount, 3);
assert.deepStrictEqual(Array.from(result.registry.brains, x => x.id), [
  'fly.ranker', 'keyboard.suggest', 'thai.primary'
]);
assert.strictEqual(result.runtime.flyRegistryConnected, true);
assert.strictEqual(result.runtime.brainRouterLoaded, true);
assert.strictEqual(result.runtime.modelRoomLoaded, true);
assert.strictEqual(result.runtime.multiBrainPipelineLoaded, true);
assert.strictEqual(result.runtime.thaiPrimaryFallbackMode, 'local-only');
assert.strictEqual(result.limits.maxBrains, 4);
assert.strictEqual(result.limits.flyMaxCandidates, 16);
assert.strictEqual(result.limits.flyMaxLearnedOutputs, 64);
assert.strictEqual(result.guarantees.readOnly, true);
assert.strictEqual(result.guarantees.networkAccessed, false);
assert.strictEqual(result.guarantees.personalMemoryRead, false);
assert.strictEqual(result.guarantees.personalMemoryWritten, false);
assert.strictEqual(result.guarantees.toolsExecuted, false);
assert.strictEqual(calls.list, 1);
assert.strictEqual(calls.invoke + calls.invokeSync + calls.router + calls.pipeline + calls.fallback, 0,
  'snapshot must inspect metadata only and must not run any brain');
assert.ok(Object.isFrozen(result));
assert.ok(Object.isFrozen(result.registry.brains));
assert.ok(Object.isFrozen(result.registry.brains[0].capabilities));

console.log('Web Unit: read-only registry inventory, runtime flags, bounded metadata, and zero brain invocations passed.');
