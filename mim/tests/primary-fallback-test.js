// NINO | Multi-Brain deterministic Thai Primary fallback tests (offline)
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
  'mim/engine/66-multi-brain-pipeline.js',
  'mim/engine/67-tool-brain.js',
  'mim/engine/68-primary-fallback.js'
]) vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), ctx, { filename: file });

const N = ctx.NINO;
async function main() {
  assert.ok(N.MultiBrainFallback, 'primary fallback is registered after the multi-brain pipeline');
  assert.strictEqual(N.MultiBrainFallback.mode, 'local-only');
  assert.strictEqual(N.MultiBrainFallback.writesMemory, false);

  // An online specialist with the same capability must never be selected.
  N.BrainRegistry.register({
    id: 'online.primary',
    version: '1.0.0',
    kind: 'language',
    privacy: 'user-opted-online',
    capabilities: ['thai.primary.answer'],
    availability: () => true,
    run: () => ({ status: 'ok', value: { text: 'online result must not run' }, confidence: 1 })
  });

  const consonant = await N.MultiBrainFallback.resolve('ก คืออะไร');
  assert.strictEqual(consonant.status, 'ok');
  assert.ok(consonant.text.includes('ก เป็นพยัญชนะไทยตัวที่ 1'));
  assert.strictEqual(consonant.sourceId, 'mim/data/thai-primary.js');
  assert.deepStrictEqual(Array.from(consonant.candidateBrainIds), ['thai.primary']);
  assert.deepStrictEqual(Array.from(consonant.invokedBrainIds), ['thai.primary']);

  const sound = await N.MultiBrainFallback.resolve('ก ออกเสียงอย่างไร');
  assert.strictEqual(sound.status, 'ok');
  assert.ok(sound.text.includes('ออกเสียง'));

  const unknown = await N.MultiBrainFallback.resolve('ปลาทูคืออะไร');
  assert.strictEqual(unknown.status, 'abstain', 'unknown content must not be guessed');
  assert.strictEqual(unknown.candidateBrainIds[0], 'thai.primary');
  assert.strictEqual(unknown.invokedBrainIds[0], 'thai.primary');

  const empty = await N.MultiBrainFallback.resolve('');
  assert.strictEqual(empty.status, 'abstain');
  assert.strictEqual(empty.errorCode, 'INVALID_QUESTION');
  const oversized = await N.MultiBrainFallback.resolve('ก'.repeat(513));
  assert.strictEqual(oversized.status, 'abstain');
  assert.strictEqual(oversized.errorCode, 'INVALID_QUESTION');

  assert.strictEqual(N.ToolBrain.executionAuthority, false);
  assert.strictEqual(typeof N.ToolBrain.execute, 'undefined');

  // Verify the real MiM chat event path calls the helper only for an unknown answer.
  const uiSource = fs.readFileSync(path.join(ROOT, 'mim/mim.js'), 'utf8');
  const chatSource = fs.readFileSync(path.join(ROOT, 'mim/engine/50-chat.js'), 'utf8');
  assert.ok(uiSource.includes("m.kind === 'fallback'"), 'UI integration is restricted to the existing fallback result');
  assert.ok(uiSource.includes('F.resolve(question)'), 'the real MiM chat listener calls the helper');
  assert.ok(uiSource.includes('requestSeq !== state.chatRequestSeq'), 'stale async results are guarded by turn sequence');
  assert.ok(chatSource.includes('payload.question = this._asked'), 'chat events carry the originating question');

  console.log('Multi-Brain Primary Fallback: local-only routing, source evidence, abstention, real chat wiring, and no memory/tool authority passed.');
}
main().catch(error => { console.error(error); process.exit(1); });
