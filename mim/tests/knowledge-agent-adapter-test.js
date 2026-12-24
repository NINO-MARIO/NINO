// MiM | Knowledge Agent adapter + owner-reviewed Wiki inbox tests (offline, isolated VM)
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
function makeStorage() {
  const data = new Map();
  return {
    getItem: key => data.has(key) ? data.get(key) : null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: key => data.delete(key)
  };
}
async function main() {
  const storage = makeStorage();
  const runtime = ctx.NINO.MiMAgentBridge.attach(store, retrieval, { storage });
  const found = await runtime.runKnowledgeTask('มิ้มคืออะไร');
  assert.strictEqual(found.status, ctx.NINO.MiMAgent.status.OK);
  assert.strictEqual(found.steps[0].output.entry.answer, 'ระบบความรู้ส่วนตัว');
  assert.strictEqual(found.steps[0].evidence[0].sourceId, 'owner-notes');

  const missing = await runtime.runKnowledgeTask('หัวข้อที่ไม่มี');
  assert.strictEqual(missing.status, ctx.NINO.MiMAgent.status.OK);
  assert.strictEqual(missing.steps[0].output.found, false);
  assert.strictEqual(missing.steps[0].evidence[0].type, 'local-no-match-rechecked');

  const inbox = runtime.wikiInbox;
  const imported = inbox.ingest({
    sourceId: 'local-manual-v1',
    sourceTitle: 'Local MIM Manual',
    sourceUrl: 'https://example.org/manual',
    license: 'CC-BY-4.0',
    text: 'NINO local wiki knowledge is private and stored on this device.'
  });
  assert.strictEqual(imported.ok, true);
  assert.strictEqual(imported.item.status, 'pending');
  assert.strictEqual(inbox.searchApproved('NINO local wiki').length, 0, 'pending records must never enter retrieval');
  assert.strictEqual(inbox.ingest({
    sourceId: 'local-manual-v1',
    sourceTitle: 'Local MIM Manual',
    text: 'NINO local wiki knowledge is private and stored on this device.'
  }).code, 'WIKI_DUPLICATE');
  assert.strictEqual(inbox.ingest({
    sourceId: 'bad-url',
    sourceTitle: 'Bad URL',
    sourceUrl: 'http://example.org/source',
    text: 'This must not be accepted.'
  }).code, 'WIKI_SOURCE_URL_MUST_BE_HTTPS');

  const approved = inbox.review(imported.item.id, 'approved', 'Reviewed locally by owner');
  assert.strictEqual(approved.ok, true);
  assert.strictEqual(approved.item.status, 'approved');
  assert.strictEqual(inbox.review(imported.item.id, 'rejected').code, 'WIKI_ITEM_ALREADY_REVIEWED');

  const wikiResult = await runtime.runWikiTask('NINO local wiki');
  assert.strictEqual(wikiResult.status, ctx.NINO.MiMAgent.status.OK);
  assert.strictEqual(wikiResult.steps[0].output.found, true);
  assert.strictEqual(wikiResult.steps[0].output.results[0].id, imported.item.id);
  assert.strictEqual(wikiResult.steps[0].evidence[0].type, 'owner-approved-wiki-record');

  const rejected = inbox.ingest({
    sourceId: 'untrusted-note',
    sourceTitle: 'Unreviewed note',
    text: 'A separate unreviewed record about local wiki data.'
  });
  assert.strictEqual(rejected.ok, true);
  assert.strictEqual(inbox.review(rejected.item.id, 'rejected').ok, true);
  assert.strictEqual(inbox.searchApproved('unreviewed record').length, 0);

  const reloaded = ctx.NINO.MiMWikiInbox.create({ storage });
  assert.strictEqual(reloaded.stats().approved, 1, 'approved records persist in local storage');
  assert.strictEqual(reloaded.stats().rejected, 1, 'review decisions persist in local storage');
  assert.strictEqual(reloaded.stats().privacy, 'local-only');
  assert.strictEqual(entries.length, 2, 'Wiki review must not mutate the legacy KnowledgeStore');
  assert.strictEqual(runtime.privacy, 'local-only');
  assert.throws(() => ctx.NINO.MiMAgentBridge.attach({}, retrieval), /MIM_KNOWLEDGE_ADAPTER_DEPENDENCIES_REQUIRED/);
  console.log('MiM Knowledge Agent adapter: local retrieval, owner-reviewed Wiki intake, persistence and independent verification passed.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
