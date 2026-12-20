/* มิ้ม | เทสต์การอ้างอิงและขั้นตอนคิดต่อคำตอบ (ระยะที่ 1)
 * ตรวจว่า: คำตอบจากความรู้มีรายการอ้างอิงจริง มีขั้นตอนคิดที่เอนจินบันทึก
 * คำถามที่ไม่มีความรู้ไม่ส่งต่อโมเดลภายนอก (ไม่มีข้อความ "โหมด 1")
 * รัน: node mim/tests/brain-refs-test.js  (ไม่ใช้เครือข่าย)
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
  'engine/39-learn.js', 'engine/47-compose.js', 'engine/48-selfstudy.js', 'engine/49-sources.js', 'engine/54-webcand.js', 'engine/52-coin.js', 'engine/53-skills.js', 'engine/50-chat.js', 'engine/34-aliases.js', 'data/aliases-th.js', 'data/sources-th.js', 'data/pack-th.js'
];

function memStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); } };
}

const ls = memStorage();
const sb = { console, localStorage: ls, setTimeout, clearTimeout, Date };
sb.window = sb; sb.globalThis = sb;
vm.createContext(sb);
for (const f of FILES) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), sb, { filename: f });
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
bus.on('chat.out', (m) => outs.push(m));

let passed = 0;
function check(name, fn) { fn(); passed++; console.log('ok  ' + name); }

const seedQ = N.SEED_KNOWLEDGE[0].q;
const seedA = N.SEED_KNOWLEDGE[0].a;

check('คำตอบจากความรู้มีรายการอ้างอิงที่ชี้ไปยังรายการจริง', () => {
  outs.length = 0;
  chat.handle(seedQ);
  const m = outs[outs.length - 1];
  assert.ok(m, 'มีคำตอบ');
  assert.ok(m.text, 'มีข้อความคำตอบ');
  assert.ok(Array.isArray(m.refs) && m.refs.length >= 1, 'มีรายการอ้างอิงอย่างน้อยหนึ่งรายการ');
  assert.strictEqual(m.refs[0].role, 'หลัก');
  assert.ok(store.entries.some(e => e.q === m.refs[0].q), 'รายการอ้างอิงมีอยู่จริงในคลัง');
});

check('คำตอบมีขั้นตอนคิดที่เอนจินบันทึกไว้ (ไม่ใช่ข้อความที่แต่งขึ้น)', () => {
  outs.length = 0;
  chat.handle(seedQ);
  const m = outs[outs.length - 1];
  assert.ok(Array.isArray(m.steps) && m.steps.length >= 1, 'มีขั้นตอนอย่างน้อยหนึ่งขั้น');
  for (const s of m.steps) assert.ok(typeof s.text === 'string' && s.text.length > 0 && typeof s.kind === 'string', 'ทุกขั้นมีข้อความและประเภท');
});

check('คำถามที่ไม่มีความรู้ไม่ส่งต่อโมเดลภายนอก และไม่มีรายการอ้างอิงปลอม', () => {
  outs.length = 0;
  chat.handle('ขอคำแนะนำเรื่องหุ่นยนต์ดาวพลูโตมาก');
  const m = outs[outs.length - 1];
  assert.ok(m && m.text, 'ยังตอบอยู่');
  assert.ok(!/โหมด 1|โมเดลในเครื่อง/.test(m.text + ' ' + (m.meta || '')), 'ไม่มีข้อความการส่งต่อโมเดล');
  assert.ok(!m.refs || m.refs.every(r => store.entries.some(e => e.q === r.q)), 'รายการอ้างอิงทั้งหมดเป็นของจริง');
});

check('ไม่มีการเรียกโมเดลภายนอกในเส้นทางตอบ (ไม่มี NINOMimLLM ในโค้ดแชต)', () => {
  const mim = fs.readFileSync(path.join(ROOT, 'mim.js'), 'utf8');
  const chatSrc = fs.readFileSync(path.join(ROOT, 'engine/50-chat.js'), 'utf8');
  assert.ok(!/NINOMimLLM/.test(mim), 'mim.js ไม่อ้าง NINOMimLLM');
  assert.ok(!/NINOMimLLM/.test(chatSrc), '50-chat.js ไม่อ้าง NINOMimLLM');
});

check('คำตอบที่ไม่มีคำเนื้อหาร่วมถูกทำเครื่องหมายไม่มั่นใจ โดยไม่แก้คำตอบหรือแหล่งอ้างอิง', () => {
  const originalThink = thinker.think;
  const originalContent = thinker._content;
  store.teach('หัวข้อบันทึกเฉพาะ', 'คำตอบเดิมจากคลัง');
  const entry = store.find('หัวข้อบันทึกเฉพาะ');
  thinker._content = (text) => text === 'ถามคนละเรื่อง' ? ['คำถามเฉพาะ'] : ['หัวข้อเฉพาะ'];
  thinker.think = function* () {
    yield { kind: 'start', text: 'เริ่มคิด' };
    return { kind: 'answer', text: entry.a, entry };
  };
  try {
    outs.length = 0;
    chat.handle('ถามคนละเรื่อง');
    const m = outs[outs.length - 1];
    assert.strictEqual(m.unsure, true, 'คำถามและหัวข้อความรู้ไม่มีคำเนื้อหาร่วม');
    assert.strictEqual(m.text, entry.a, 'ป้ายไม่มั่นใจไม่เปลี่ยนข้อความคำตอบ');
    assert.ok(Array.isArray(m.refs) && m.refs.some(r => r.q === entry.q && r.role === 'หลัก'),
      'ยังอ้างอิงรายการความรู้ที่ใช้จริง');
  } finally {
    thinker.think = originalThink;
    thinker._content = originalContent;
  }
});

check('เมื่อยังไม่มีผลตอบรับ โมเดลเลือกจากกลุ่มที่ผ่านเกณฑ์ และถอยกลับเป็นผู้ชนะเดิมถ้าโมเดลไม่พร้อม', () => {
  const pick = { entry: { q: 'ก', a: 'A-answer' }, score: 0.9 };
  const other = { entry: { q: 'ข', a: 'B-answer' }, score: 0.85 };
  sb.MimMixLM = { ready: () => true, score: (c, a) => (a.indexOf('B') === 0 ? 1 : 0) };
  assert.strictEqual(thinker._lmPick('คำถาม', [pick, other], pick), other, 'เลือกคำตอบที่โมเดลให้คะแนนสูงกว่า');
  sb.MimMixLM = { ready: () => false, score: () => 1 };
  assert.strictEqual(thinker._lmPick('คำถาม', [pick, other], pick), pick, 'โมเดลไม่พร้อม คืนผู้ชนะเดิม');
  sb.MimMixLM = { ready: () => true, score: () => null };
  assert.strictEqual(thinker._lmPick('คำถาม', [pick, other], pick), pick, 'คะแนนว่างคืนผู้ชนะเดิม');
  delete sb.MimMixLM;
});

// คิดทีละขั้นบนหน้าจอ: ขั้นถูกส่งออกระหว่างคิด (ก่อน chat.out) และผลเหมือนเส้นทางซิงโครนัส
check('เส้นทางทีละขั้นให้ผลเท่ากับเส้นทางซิงโครนัส และส่งขั้นออกก่อนคำตอบ', () => {
  const q = 'มิ้มคืออะไร';
  const before = outs.length;
  // ทำงานทีละ next() แล้วตรวจว่ายังไม่มี chat.out ระหว่างทาง
  const g = chat._handleFlow(q);
  let stepsSeen = 0, sawOutEarly = false, r = g.next();
  while (!r.done) { stepsSeen++; if (outs.length > before) sawOutEarly = true; r = g.next(); }
  assert.ok(stepsSeen >= 2, 'มีขั้นคิดให้เห็นทีละขั้น: ' + stepsSeen);
  assert.strictEqual(sawOutEarly, false, 'ยังไม่มีคำตอบออกระหว่างขั้นคิด');
  const live = outs[outs.length - 1];
  assert.ok(live && live.text, 'มีคำตอบสุดท้ายออกมา');
  // เทียบกับเส้นทางซิงโครนัสบนคำถามเดียวกัน
  const syncBefore = outs.length;
  chat.handle(q);
  const sync = outs[outs.length - 1];
  assert.strictEqual(sync.text, live.text, 'ข้อความเท่ากับเส้นทางซิงโครนัส');
  assert.strictEqual(sync.kind, live.kind, 'ชนิดคำตอบเท่ากัน');
  assert.ok(outs.length > syncBefore, 'เส้นทางซิงโครนัสยังทำงาน');
});

check('ร่างจากโมเดลตัวอักษร: รับเมื่อคำส่วนใหญ่รู้จัก ปฏิเสธเมื่อคำส่วนใหญ่ไม่รู้จัก สั้นเกิน หรือโมเดลไม่พร้อม', () => {
  const mk = (s) => ({ ready: () => true, sample: function* () { for (const c of s) yield c; } });
  sb.MimTransformerLM = mk('ความรู้ที่สอนไว้ค่ะ');
  assert.strictEqual(N.draftWithCharModel(thinker.lexicon, 'คำถาม'), 'ความรู้ที่สอนไว้ค่ะ', 'คำที่รู้จักทั้งหมดผ่าน');
  sb.MimTransformerLM = mk('ทบของโค้ด 16 มีของเดิม');
  assert.strictEqual(N.draftWithCharModel(thinker.lexicon, 'คำถาม'), null, 'คำที่ไม่รู้จักมากเกินไปถูกปฏิเสธ');
  sb.MimTransformerLM = mk('สั้น');
  assert.strictEqual(N.draftWithCharModel(thinker.lexicon, 'คำถาม'), null, 'สั้นเกินไปถูกปฏิเสธ');
  sb.MimTransformerLM = { ready: () => false, sample: mk('ความรู้ที่สอนไว้ค่ะ').sample };
  assert.strictEqual(N.draftWithCharModel(thinker.lexicon, 'คำถาม'), null, 'โมเดลไม่พร้อมไม่ร่าง');
  delete sb.MimTransformerLM;
});

check('โมเดลสุ่มร่างทีละตัวอักษรเป็น token ระหว่างคิด และร่างที่ผ่านการตรวจกลายเป็นคำตอบ generated', () => {
  const text = 'ความรู้ที่สอนไว้ค่ะ';
  sb.MimTransformerLM = { ready: () => true, sample: function* (p, o) { for (const c of text) { if (o && o.stats) { o.stats.conf.push(0.5); } yield c; } } };
  const g = thinker.think('ฝนตกที่ไหน');
  let r = g.next(), tokens = [], steps = [];
  while (!r.done) {
    if (r.value.kind === 'token') tokens.push(r.value.text); else steps.push(r.value.kind);
    r = g.next();
  }
  assert.strictEqual(tokens.join(''), text, 'ทุกตัวอักษรที่สุ่มถูกส่งออกเป็น token');
  assert.strictEqual(r.value.kind, 'generated', 'ร่างที่ผ่านการตรวจเป็นคำตอบ');
  assert.strictEqual(r.value.text, text, 'ข้อความคำตอบเท่ากับร่าง');
  assert.ok(steps.indexOf('generate') >= 0, 'มีขั้นคิดบันทึกการใช้ร่าง');
  // ร่างที่โมเดลต้องถูกตัวตรวจสับเปลี่ยนเกินเกณฑ์: ไม่ใช้ แม้คำจะรู้จักทั้งหมด
  sb.MimTransformerLM = { ready: () => true, sample: function* (p, o) { for (const c of text) { if (o && o.stats) { o.stats.conf.push(0.5); o.stats.swaps += 1; } yield c; } } };
  assert.strictEqual(N.draftWithCharModel(thinker.lexicon, 'คำถาม'), null, 'สับเปลี่ยนเกินเกณฑ์ถูกปฏิเสธ');
  // ร่างที่คำไม่รู้จักมาก: ยังส่ง token ออกมาให้เห็น แต่ไม่ใช้ และบันทึกขั้นตรวจไว้
  sb.MimTransformerLM = { ready: () => true, sample: function* () { for (const c of 'ทบของโค้ด 16 มีของเดิม') yield c; } };
  const g2 = thinker.think('ฝนตกที่ไหน');
  let r2 = g2.next(), tokens2 = 0, checks = 0;
  while (!r2.done) { if (r2.value.kind === 'token') tokens2++; if (r2.value.kind === 'check') checks++; r2 = g2.next(); }
  assert.ok(tokens2 > 0, 'ร่างที่ไม่ผ่านก็ถูกส่งออกให้เห็นระหว่างคิด');
  assert.strictEqual(checks, 3, 'ร่างไม่ผ่านทุกความพยายาม (3 ครั้ง) และมีขั้นตรวจครบทุกครั้ง');
  assert.notStrictEqual(r2.value.kind, 'generated', 'ร่างที่ไม่ผ่านไม่ถูกใช้เป็นคำตอบ');
  delete sb.MimTransformerLM;
});

check('คำสั่ง "ประวัติร่าง" ตอบรายการความพยายามร่าง (จำกัดไว้ในหน่วยความจำ)', () => {
  outs.length = 0;
  chat.handle('ฝนตกที่ไหน');
  const before = outs.length;
  chat.handle('ประวัติร่าง');
  const last = outs[outs.length - 1];
  assert.strictEqual(last.kind, 'draftlog', 'ตอบด้วยชนิดประวัติร่าง');
  assert.ok(typeof last.text === 'string' && last.text.length > 0, 'มีข้อความประวัติ');
  assert.ok(before >= 1, 'คำถามก่อนหน้าถูกคิด');
});

// หยุดการคิดกลางคันได้: ปิดรอบคิดครั้งเดียว ไม่ปล่อยคำตอบค้าง และรอบถัดไปยังทำงาน
const cancelCheck = (async () => {
  sb.MimTransformerLM = { ready: () => true, sample: function* () { for (let i = 0; i < 60; i++) yield 'ก'; } };
  const seen = [];
  const events = [];
  const onOut = (m) => seen.push(m.kind);
  bus.on('chat.out', onOut);
  bus.on('think.begin', () => events.push('begin'));
  bus.on('think.step', () => events.push('step'));
  bus.on('think.end', () => events.push('end'));

  const p = chat.handleLive('ฝนตกที่ไหน');
  setTimeout(() => bus.emit('chat.cancel'), 0);
  await p;

  const cancelledKinds = seen.slice();
  assert.strictEqual(cancelledKinds[cancelledKinds.length - 1], 'cancelled', 'คำตอบสุดท้ายหลังหยุดคือ cancelled');
  assert.strictEqual(cancelledKinds.includes('answer'), false, 'รอบที่ถูกยกเลิกต้องไม่ปล่อยคำตอบ');
  assert.strictEqual(events.filter(e => e === 'begin').length, 1, 'เริ่มรอบคิดหนึ่งครั้ง');
  assert.strictEqual(events.filter(e => e === 'end').length, 1, 'ปิดรอบคิดหนึ่งครั้งเท่านั้น');
  assert.ok(events.includes('step'), 'มีขั้นคิดเกิดขึ้นก่อนยกเลิก');
  assert.ok(events.indexOf('begin') < events.indexOf('step') && events.indexOf('step') < events.indexOf('end'),
    'ลำดับ begin → step → end ถูกต้อง');

  delete sb.MimTransformerLM;
  chat.handle(seedQ);
  assert.strictEqual(seen[seen.length - 1], 'answer', 'รอบถัดไปกลับมาตอบได้ตามปกติ');
  assert.strictEqual(events.filter(e => e === 'begin').length, 2, 'รอบถัดไปเริ่มได้');
  assert.strictEqual(events.filter(e => e === 'end').length, 2, 'รอบถัดไปปิดได้ครบ');

  passed++;
  console.log('ok  หยุดการคิดกลางคันได้ ปิดรอบครั้งเดียว และรอบถัดไปทำงาน');
})();

cancelCheck.then(() => {
console.log('');
console.log('ผ่าน ' + passed + ' ข้อ');
});
