// MiM | Knowledge Agent adapter contract tests (offline, isolated VM)
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.resolve(__dirname, '..', '..');
const ctx = { console, Date, setTimeout, clearTimeout, Promise, Map, Set, Object, Array, Number, String, TypeError, Error, JSON, Math };
ctx.globalThis = ctx;
vm.createContext(ctx);
for (const file of ['mim/engine/70-agent-core.js', 'mim/engine/71-knowledge-agent-adapter.js']) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), ctx, { filename: file });
}
const entries = [
  { q: 'มิ้มคืออะไร', a: 'ระบบความรู้ส่วนตัว', src: 'owner-notes', trust: 'owner' },
  { q: 'NINO คืออะไร', a: 'แอปส่วนตัว', src: 'owner-notes', trust: 'owner' }
];
const store = { entries, revision: 4 };
const retrieval = {
  match(query) {
    const q = String(query || '').trim();
    const entry = entries.find(x => x.q === q);
    return entry ? { entry, score: 1 } : null;
  }
};
async function main() {
  const runtime = ctx.NINO.MiMAgentBridge.attach(store, retrieval);
  const found = await runtime.runKnowledgeTask('มิ้มคืออะไร');
  assert.strictEqual(found.status, ctx.NINO.MiMAgent.status.OK);
  assert.strictEqual(found.steps[0].output.entry.answer, 'ระบบความรู้ส่วนตัว');
  assert.strictEqual(found.steps[0].evidence[0].sourceId, 'owner-notes');

  const missing = await runtime.runKnowledgeTask('หัวข้อที่ไม่มี');
  assert.strictEqual(missing.status, ctx.NINO.MiMAgent.status.OK);
  assert.strictEqual(missing.steps[0].output.found, false);
  assert.strictEqual(missing.steps[0].evidence[0].type, 'local-no-match-rechecked');

  assert.strictEqual(runtime.privacy, 'local-only');
  assert.throws(() => ctx.NINO.MiMAgentBridge.attach({}, retrieval), /MIM_KNOWLEDGE_ADAPTER_DEPENDENCIES_REQUIRED/);
  console.log('MiM Knowledge Agent adapter: local read-only retrieval and independent verification passed.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
