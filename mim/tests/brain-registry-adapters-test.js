// NINO | compatibility adapter contract tests
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const runMathBrainAdapterTest = require('./math-brain-adapter-test.js');
require('./yes-no-brain-test.js');
require('./multi-brain-specialist-integration-test.js');
require('./task-classifier-test.js');
require('./specialist-dispatcher-test.js');
require('./specialist-chat-bridge-test.js');
require('./experimental-body.test.js');
const ROOT = path.resolve(__dirname, '..', '..');
const ctx = { console, Date, setTimeout, clearTimeout, Promise, Map, Set, Object, Array, Number, String, TypeError, Error };
ctx.globalThis = ctx;
vm.createContext(ctx);
for (const file of [
  'mim/engine/00-core.js',
  'mim/engine/02-brain-registry.js',
  'mim/engine/10-text.js',
  'mim/data/thai-primary.js',
  'mim/engine/57-primary.js'
]) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), ctx, { filename: file });
}

// Load the real suggestion module with deterministic local fallback components.
// No character model is installed in this VM: availability must still be true because
// the lexicon/speller/next-word path is usable.
ctx.NINO.BASE_WORDS = [];
ctx.NINO.Lexicon = function () {
  this.segment = function () { return [{ w: 'สวัสดี' }]; };
};
ctx.NINO.NextWord = function () {
  this.trainLines = function () {};
  this.predict = function () { return ['ครับ']; };
};
ctx.NINO.Speller = function () {
  this.suggest = function () { return []; };
};
const suggestFile = 'mim/engine/58-suggest.js';
vm.runInContext(fs.readFileSync(path.join(ROOT, suggestFile), 'utf8'), ctx, { filename: suggestFile });
assert.strictEqual(ctx.NINO.Suggest.available(), true,
  'keyboard is available when local lexicon fallback exists without character models');
const fallbackSuggestion = ctx.NINO.Suggest.decide('สวัสดี ');
assert.ok(fallbackSuggestion && fallbackSuggestion.label === 'ต่อด้วย: ครับ',
  'lexicon next-word fallback can produce a suggestion without character models');
ctx.NINO.Suggest.decide = function (text) {
  if (text === 'known keyboard input') {
    return { label: 'แนะนำ: ค่าทดสอบ', action: { type: 'append', text: 'ค่าทดสอบ' } };
  }
  return null;
};
const adapterFile = 'mim/engine/63-adapters.js';
vm.runInContext(fs.readFileSync(path.join(ROOT, adapterFile), 'utf8'), ctx, { filename: adapterFile });

const R = ctx.NINO.BrainRegistry;
async function main() {
  const meta = R.get('thai.primary');
  assert.ok(meta, 'Thai Primary adapter registered');
  assert.strictEqual(meta.kind, 'deterministic');
  assert.strictEqual(meta.privacy, 'local-only');
  assert.ok(Array.from(meta.capabilities).includes('thai.primary.answer'));
  assert.strictEqual(meta.run, undefined, 'public registry view does not expose adapter implementation');

  const answer = await R.invoke('thai.primary', {
    requestId: 'thai-1',
    task: 'thai.primary.answer',
    input: { text: 'ก คืออะไร' },
    policy: { network: 'local-only' }
  });
  assert.strictEqual(answer.status, 'ok');
  assert.strictEqual(answer.value.id, 'primary');
  assert.ok(answer.value.text.includes('พยัญชนะไทย'));
  assert.strictEqual(answer.confidence, 1);
  assert.strictEqual(answer.evidence[0].sourceId, 'mim/data/thai-primary.js');

  const unknown = await R.invoke('thai.primary', {
    requestId: 'thai-2',
    task: 'thai.primary.answer',
    input: { text: 'กินคืออะไร' },
    policy: { network: 'local-only' }
  });
  assert.strictEqual(unknown.status, 'abstain', 'unsupported knowledge must abstain instead of guessing');
  assert.strictEqual(unknown.value, null);

  const keyboardMeta = R.get('keyboard.suggest');
  assert.ok(keyboardMeta, 'Keyboard suggestion adapter registered');
  assert.strictEqual(keyboardMeta.kind, 'decision');
  assert.strictEqual(keyboardMeta.privacy, 'local-only');
  assert.ok(Array.from(keyboardMeta.capabilities).includes('keyboard.suggest'));
  assert.strictEqual(keyboardMeta.run, undefined, 'keyboard implementation is not exposed publicly');

  const suggestion = await R.invoke('keyboard.suggest', {
    requestId: 'keyboard-1',
    task: 'keyboard.suggest',
    input: { text: 'known keyboard input' },
    policy: { network: 'local-only' }
  });
  assert.strictEqual(suggestion.status, 'ok');
  assert.strictEqual(suggestion.value.label, 'แนะนำ: ค่าทดสอบ');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(suggestion.value.action)), {
    type: 'append',
    text: 'ค่าทดสอบ'
  });

  const noSuggestion = await R.invoke('keyboard.suggest', {
    requestId: 'keyboard-2',
    task: 'keyboard.suggest',
    input: { text: 'unsupported input' },
    policy: { network: 'local-only' }
  });
  assert.strictEqual(noSuggestion.status, 'abstain', 'no prediction must abstain without inventing a completion');
  assert.strictEqual(noSuggestion.value, null);

  await runMathBrainAdapterTest();
  console.log('Brain Registry adapters: Thai Primary, offline Keyboard, and deterministic Math contracts passed.');
}
main().catch(e => { console.error(e); process.exit(1); });
