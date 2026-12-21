/* MiM | focused regressions added after the PR205 ancestor.
 * Verifies uncertainty signaling and live cancellation recovery without editing ancestor tests.
 * Run: node mim/tests/brain-refs-regression-test.js (offline).
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const FILES = [
  'engine/00-core.js', 'engine/10-text.js', 'engine/12-romanize.js', 'engine/05-seed.js',
  'engine/38-profile.js', 'engine/35-lexicon.js', 'engine/36-graph.js', 'engine/20-store.js',
  'engine/31-calibrate.js', 'engine/30-retrieval.js', 'engine/40-language.js', 'engine/32-intent.js',
  'engine/33-links.js', 'engine/37-thinker.js', 'engine/45-manners.js', 'engine/46-textpipe.js',
  'engine/39-learn.js', 'engine/47-compose.js', 'engine/48-selfstudy.js', 'engine/49-sources.js',
  'engine/54-webcand.js', 'engine/52-coin.js', 'engine/53-skills.js', 'engine/50-chat.js',
  'engine/34-aliases.js', 'data/aliases-th.js', 'data/sources-th.js', 'data/pack-th.js'
];

function memStorage() {
  const m = new Map();
  return {
    getItem: k => m.has(k) ? m.get(k) : null,
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: k => m.delete(k)
  };
}

const ls = memStorage();
const sb = { console, localStorage: ls, setTimeout, clearTimeout, Date };
sb.window = sb;
sb.globalThis = sb;
vm.createContext(sb);
for (const file of FILES) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), sb, { filename: file });
}

const N = sb.NINO;
const store = new N.KnowledgeStore(ls).load();
if (store.ensureSeed(N.SEED_KNOWLEDGE)) store.save();
N.Learn.ensurePack(store, sb.NINO_PACK_TH);
store.settings.enabled = true;
const bus = new N.Bus();
const graph = new N.Graph();
const retrieval = graph.add(new N.RetrievalNode('retrieval', bus, store));
const language = graph.add(new N.LanguageNode('language', bus, store));
const thinker = new N.ThinkNode('thinker', bus, store, retrieval, language);
thinker.getGraph();
const chat = new N.ChatNode('chat', bus, store, thinker);
const outs = [];
bus.on('chat.out', m => outs.push(m));

function check(name, fn) {
  fn();
  console.log('ok  ' + name);
}

check('คำตอบที่ไม่มีคำเนื้อหาร่วมถูกทำเครื่องหมายไม่มั่นใจ โดยไม่แก้คำตอบหรือแหล่งอ้างอิง', () => {
  const originalThink = thinker.think;
  const originalContent = thinker._content;
  store.teach('หัวข้อบันทึกเฉพาะ', 'คำตอบเดิมจากคลัง');
  const entry = store.find('หัวข้อบันทึกเฉพาะ');
  thinker._content = text => text === 'ถามคนละเรื่อง' ? ['คำถามเฉพาะ'] : ['หัวข้อเฉพาะ'];
  thinker.think = function* () {
    yield { kind: 'start', text: 'เริ่มคิด' };
    return { kind: 'answer', text: entry.a, entry };
  };
  try {
    outs.length = 0;
    chat.handle('ถามคนละเรื่อง');
    const message = outs[outs.length - 1];
    assert.strictEqual(message.unsure, true, 'คำถามและหัวข้อความรู้ไม่มีคำเนื้อหาร่วม');
    assert.strictEqual(message.text, entry.a, 'ป้ายไม่มั่นใจไม่เปลี่ยนข้อความคำตอบ');
    assert.ok(Array.isArray(message.refs) && message.refs.some(ref => ref.q === entry.q && ref.role === 'หลัก'),
      'ยังอ้างอิงรายการความรู้ที่ใช้จริง');
  } finally {
    thinker.think = originalThink;
    thinker._content = originalContent;
  }
});

async function verifyCancellationAndRecovery() {
  const seen = [];
  const events = [];
  bus.on('chat.out', message => seen.push(message.kind));
  bus.on('think.begin', () => events.push('begin'));
  bus.on('think.step', () => events.push('step'));
  bus.on('think.end', () => events.push('end'));

  sb.MimTransformerLM = {
    ready: () => true,
    sample: function* () { for (let i = 0; i < 60; i++) yield 'ก'; }
  };
  const pending = chat.handleLive('ฝนตกที่ไหน');
  setTimeout(() => bus.emit('chat.cancel'), 0);
  await pending;

  assert.strictEqual(seen[seen.length - 1], 'cancelled', 'รอบที่หยุดต้องจบด้วย cancelled');
  assert.strictEqual(seen.includes('answer'), false, 'รอบที่ถูกยกเลิกต้องไม่ปล่อยคำตอบ');
  assert.strictEqual(events.filter(event => event === 'begin').length, 1, 'เริ่มรอบคิดหนึ่งครั้ง');
  assert.strictEqual(events.filter(event => event === 'end').length, 1, 'ปิดรอบคิดหนึ่งครั้งเท่านั้น');
  assert.ok(events.includes('step'), 'มีขั้นคิดเกิดขึ้นก่อนยกเลิก');
  assert.ok(events.indexOf('begin') < events.indexOf('step') && events.indexOf('step') < events.indexOf('end'),
    'ลำดับ begin → step → end ถูกต้อง');

  delete sb.MimTransformerLM;
  chat.handle(N.SEED_KNOWLEDGE[0].q);
  assert.strictEqual(seen[seen.length - 1], 'answer', 'รอบถัดไปกลับมาตอบได้ตามปกติ');
  assert.strictEqual(events.filter(event => event === 'begin').length, 2, 'รอบถัดไปเริ่มได้');
  assert.strictEqual(events.filter(event => event === 'end').length, 2, 'รอบถัดไปปิดได้ครบ');
  console.log('ok  ยกเลิกการคิดแล้วปิดรอบครั้งเดียว และรอบถัดไปทำงาน');
}

verifyCancellationAndRecovery().then(() => {
  console.log('ผ่าน MiM focused regressions');
}).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
