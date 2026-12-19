// NINO | first legacy compatibility adapter: Thai Primary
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
  'mim/engine/63-adapters.js'
]) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), ctx, { filename: file });
}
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

  console.log('Thai Primary adapter: registration, local-only invocation, evidence, and abstain passed.');
}
main().catch(e => { console.error(e); process.exit(1); });
