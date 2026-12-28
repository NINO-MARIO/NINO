// NINO | Thinker -> Fly Brain Registry synchronous integration test
// Run: node mim/tests/thinker-fly-registry-test.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..', '..');

let storedState = {
  w: { 'ra>rareterm second option': 2 },
  out: [],
  observations: [],
  thoughts: []
};
let writes = 0;
const ctx = {
  console, Date, Promise, Map, Set, Object, Array, Number, String, TypeError, Error,
  localStorage: {
    getItem(key) { return key === 'nino_mim_spiking_v1' ? JSON.stringify(storedState) : null; },
    setItem() { writes++; throw new Error('ranking must not persist or train'); }
  }
};
ctx.globalThis = ctx;
vm.createContext(ctx);
ctx.NINO = {
  Text: { normalize: value => String(value || '') },
  STOP_WORDS: new Set(),
  profiler: { span: (_name, fn) => fn() },
  Intent: { match: () => null },
  Brain: { decideWithContext: () => ({ action: 'alt', decisionId: 'test-alt' }) }
};
for (const file of [
  'mim/engine/00-core.js',
  'mim/engine/02-brain-registry.js',
  'mim/engine/37-thinker.js',
  'mim/engine/61-spiking.js',
  'mim/engine/63-adapters.js'
]) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), ctx, { filename: file });
}

const N = ctx.NINO;
const realRegistry = N.BrainRegistry;
let registryCalls = 0;
N.BrainRegistry = {
  invokeSync(id, request) {
    registryCalls++;
    return realRegistry.invokeSync(id, request);
  }
};
const realRerank = N.Spiking.rerank;
let rerankCalls = 0;
N.Spiking.rerank = function (tokens, candidates) {
  rerankCalls++;
  return realRerank(tokens, candidates);
};

const entryA = { q: 'rareterm first option', a: 'answer one' };
const entryB = { q: 'rareterm second option', a: 'answer two' };
const ranked = [
  { entry: entryA, score: 0.50, cover: 0.80, rare: true, qcov: 0.80 },
  { entry: entryB, score: 0.35, cover: 0.80, rare: true, qcov: 0.80 }
];
const store = { settings: { generator: false }, entries: [], noteGap() {} };
const thinker = new N.ThinkNode('thinker-test', null, store,
  { exact: () => null, match: () => null },
  { generate: () => null });
const graph = {
  has: word => word === 'rareterm',
  neighbors: () => [],
  activate: () => new Map([['rareterm', 1]])
};
thinker.getGraph = () => graph;
thinker._seg = () => [{ w: 'rareterm', known: true }];
thinker._content = () => ['rareterm'];
thinker._wordDocs = new Map([['rareterm', [0]]]);
thinker._rank = () => ranked;
thinker._propose = () => null;
thinker._compose = () => null;

function drain(gen) {
  let step = gen.next();
  while (!step.done) step = gen.next();
  return step.value;
}

const result = drain(thinker._think('rareterm'));
assert.strictEqual(result.kind, 'fallback');
assert.strictEqual(registryCalls, 1, 'Thinker must call BrainRegistry.invokeSync');
assert.strictEqual(rerankCalls, 1, 'valid Registry result must avoid a second direct Spiking call');
assert.ok(result.text.indexOf(entryB.q) < result.text.indexOf(entryA.q),
  'Registry-ranked candidate order must be reflected in the emitted choices');

// If the Registry produces an invalid permutation, Thinker must retain the legacy direct path.
N.BrainRegistry = {
  invokeSync() {
    registryCalls++;
    return { status: 'ok', value: { candidates: ['not-a-candidate', entryB.q] } };
  }
};
registryCalls = 0;
rerankCalls = 0;
const fallbackResult = drain(thinker._think('rareterm'));
assert.strictEqual(fallbackResult.kind, 'fallback');
assert.strictEqual(registryCalls, 1, 'invalid Registry response was checked');
assert.strictEqual(rerankCalls, 1, 'invalid Registry response falls back to direct Spiking exactly once');
assert.ok(fallbackResult.text.indexOf(entryB.q) < fallbackResult.text.indexOf(entryA.q),
  'legacy fallback preserves the Fly ordering result');
assert.strictEqual(writes, 0, 'ranking must not write learned state or MiM memory');

console.log('Thinker -> BrainRegistry -> Fly adapter: synchronous routing, validated ordering, legacy fallback, and read-only state passed.');
