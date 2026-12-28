// NINO | Fly / Spiking Brain Registry adapter tests
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.resolve(__dirname, '..', '..');

let storedState = {
  w: { 'กข>YES': 2 },
  out: ['YES', 'NO'],
  observations: [],
  thoughts: []
};
let reads = 0;
let writes = 0;
const ctx = {
  console, Date, setTimeout, clearTimeout, Promise, Map, Set,
  Object, Array, Number, String, TypeError, Error,
  localStorage: {
    getItem(key) {
      reads++;
      return key === 'nino_mim_spiking_v1' ? JSON.stringify(storedState) : null;
    },
    setItem() { writes++; throw new Error('Fly adapter must not write learned state'); }
  }
};
ctx.globalThis = ctx;
vm.createContext(ctx);
for (const file of [
  'mim/engine/00-core.js',
  'mim/engine/02-brain-registry.js',
  'mim/engine/61-spiking.js',
  'mim/engine/63-adapters.js'
]) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), ctx, { filename: file });
}

async function main() {
  const R = ctx.NINO.BrainRegistry;
  const meta = R.get('fly.ranker');
  assert.ok(meta, 'Fly / Spiking adapter registers when the real specialist is loaded');
  assert.strictEqual(meta.kind, 'ranker');
  assert.strictEqual(meta.privacy, 'local-only');
  assert.deepStrictEqual(Array.from(meta.capabilities), ['fly.rank']);
  assert.strictEqual(meta.run, undefined, 'public registry metadata does not expose implementation');

  const ranked = await R.invoke('fly.ranker', {
    requestId: 'fly-1',
    task: 'fly.rank',
    input: { text: 'กข', candidates: ['NO', 'YES'] },
    policy: { network: 'local-only' }
  });
  assert.strictEqual(ranked.status, 'ok');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(ranked.value.candidates)), ['YES', 'NO']);
  assert.strictEqual(ranked.value.reordered, true);
  assert.strictEqual(ranked.confidence, null, 'ranking does not claim calibrated confidence');
  assert.strictEqual(ranked.evidence[0].sourceId, 'mim/engine/61-spiking.js');
  assert.ok(reads > 0, 'adapter reads the existing Fly specialist state');

  assert.strictEqual(ctx.NINO.Spiking.RERANK_OUTPUT_MAX, 64, 'synchronous ranking has a bounded learned-output window');
  assert.strictEqual(ctx.NINO.Spiking.RERANK_CANDIDATE_MAX, 16, 'synchronous ranking has a bounded candidate window');
  const readsBeforeOversized = reads;
  const oversizedCandidates = ctx.NINO.Spiking.rerank(['กข'], Array.from({ length: 17 }, (_, i) => 'candidate-' + i));
  assert.strictEqual(oversizedCandidates.length, 17, 'oversized direct requests are returned unchanged');
  assert.strictEqual(reads, readsBeforeOversized, 'oversized candidate requests are rejected before loading stored state');



  const syncRanked = R.invokeSync('fly.ranker', {
    requestId: 'fly-sync-1',
    task: 'fly.rank',
    input: { text: 'กข', candidates: ['NO', 'YES'] },
    policy: { network: 'local-only' }
  });
  assert.strictEqual(syncRanked.status, 'ok', 'Thinker sync bridge can call the real Fly adapter');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(syncRanked.value.candidates)), ['YES', 'NO']);
  assert.strictEqual(syncRanked.confidence, null);

  storedState = { w: {}, out: [], observations: [], thoughts: [] };
  const stable = await R.invoke('fly.ranker', {
    requestId: 'fly-2',
    task: 'fly.rank',
    input: { text: 'กข', candidates: ['first', 'second'] },
    policy: { network: 'local-only' }
  });
  assert.strictEqual(stable.status, 'ok');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(stable.value.candidates)), ['first', 'second'],
    'an untrained Fly brain preserves caller order');

  const empty = await R.invoke('fly.ranker', {
    requestId: 'fly-3',
    task: 'fly.rank',
    input: { text: ' ', candidates: ['first', 'second'] }
  });
  assert.strictEqual(empty.status, 'abstain', 'empty token input abstains');

  const oversized = await R.invoke('fly.ranker', {
    requestId: 'fly-4',
    task: 'fly.rank',
    input: { text: 'x'.repeat(2049), candidates: ['first', 'second'] }
  });
  assert.strictEqual(oversized.status, 'error');
  assert.strictEqual(oversized.errorCode, 'INVALID_RANK_INPUT');

  const duplicates = await R.invoke('fly.ranker', {
    requestId: 'fly-5',
    task: 'fly.rank',
    input: { text: 'กข', candidates: ['same', 'same'] }
  });
  assert.strictEqual(duplicates.errorCode, 'DUPLICATE_CANDIDATE');

  assert.strictEqual(writes, 0, 'ranking must never train or persist learned state');
  console.log('Fly / Spiking Brain adapter: local-only ranking, stable fallback, bounds, and read-only state passed.');
}
main().catch(error => { console.error(error); process.exit(1); });
