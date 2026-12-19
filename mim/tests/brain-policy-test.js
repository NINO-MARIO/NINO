// มิ้ม | เทสต์สมองตัดสินใจ (60-brain-policy): ค่าเริ่มต้นไม่เปลี่ยนพฤติกรรม เรียนจากผลตอบรับ จำถาวร
const vm = require('vm'), fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..', '..');
const SRC = ['mim/data/flybrain-neuropil.js', 'mim/engine/59-brain-stats.js', 'mim/engine/60-brain-policy.js']
  .map(f => fs.readFileSync(path.join(root, f), 'utf8'));

function makeStore() {
  const d = new Map();
  return { getItem: k => (d.has(k) ? d.get(k) : null), setItem: (k, v) => d.set(k, String(v)), _d: d };
}
function load(storage) {
  const ctx = { console, Date }; ctx.globalThis = ctx;
  if (storage) ctx.localStorage = storage;
  vm.createContext(ctx);
  SRC.forEach((code, i) => vm.runInContext(code, ctx, { filename: ['data', 'stats', 'brain'][i] }));
  return ctx.NINO.Brain;
}

let ok = 0, bad = 0;
function check(name, fn) {
  try { fn(); ok++; console.log('  ok  ' + name); }
  catch (e) { bad++; console.log('  FAIL ' + name + ' :: ' + e.message); }
}
console.log('== มิ้ม สมองตัดสินใจ');

check('ค่าเริ่มต้นไม่มีรายการไหนที่ alt ชนะ related (พฤติกรรมเดิมไม่เปลี่ยน)', () => {
  const B = load(makeStore());
  const recs = vm.runInContext('NINO_FLYBRAIN.records', (() => { const c = { console }; c.globalThis = c; vm.createContext(c); vm.runInContext(SRC[0], c); return c; })());
  for (const r of recs) { const p = B.priors(r); assert.ok(p.related > p.alt, r.id + ' related ' + p.related + ' alt ' + p.alt); }
});

check('เริ่มต้นตัดสินใจ related ทุกครั้ง', () => {
  const B = load(makeStore());
  for (let i = 0; i < 200; i++) assert.strictEqual(B.decide('ทดสอบ ' + i), 'related');
});

check('ผลตอบรับ "ไม่ถูก" ซ้ำ ทำให้วันหนึ่งเลือก alt ได้', () => {
  const B = load(makeStore());
  let flipped = false;
  for (let i = 0; i < 60 && !flipped; i++) {
    const q = 'คำถาม ' + i;
    if (B.decide(q) === 'alt') { flipped = true; break; }
    B.onFeedback(q, false);
  }
  assert.ok(flipped, 'ไม่เคยเลือก alt');
});

check('น้ำหนักถูกจำกัดช่วง 0.05 ถึง 2.0 เสมอ', () => {
  const st = makeStore(); const B = load(st);
  for (let i = 0; i < 80; i++) { const q = 'ก' + i; B.decide(q); B.onFeedback(q, true); }
  const s = B.state();
  for (const a of ['related', 'alt']) { const w = B.weights(s, null); assert.ok(w[a] >= 0.05 && w[a] <= 2.0, a + ' ' + w[a]); }
});

check('ความรู้จากการเรียนยังอยู่หลังโหลดใหม่ (จำถาวร)', () => {
  const st = makeStore(); const B1 = load(st);
  for (let i = 0; i < 6; i++) { const q = 'จำ' + i; B1.decide(q); B1.onFeedback(q, false); }
  const before = JSON.stringify(B1.state().learned);
  const B2 = load(st);
  assert.strictEqual(JSON.stringify(B2.state().learned), before);
});

check('ผลตอบรับของคำถามที่ไม่ตรงกับการตัดสินล่าสุด ไม่เปลี่ยนค่า', () => {
  const B = load(makeStore());
  B.decide('เรื่องนี้');
  const before = JSON.stringify(B.state().learned);
  assert.strictEqual(B.onFeedback('เรื่องอื่น', false), false);
  assert.strictEqual(JSON.stringify(B.state().learned), before);
});

check('ผลตอบรับแบบ turn-scoped ใช้ decisionId ไม่สับสนเมื่อคำถามซ้ำ', () => {
  const st = makeStore(); const B = load(st);
  const first = B.decideWithContext('คำถามเดิม');
  const second = B.decideWithContext('คำถามเดิม');
  assert.notStrictEqual(first.decisionId, second.decisionId, 'decision IDs must be unique');
  const before = Object.assign({}, B.state().learned);
  assert.strictEqual(B.onDecisionFeedback(first.decisionId, false), true);
  const afterFirst = B.state();
  assert.strictEqual(afterFirst.last.id, second.decisionId, 'rating the older turn must not clear the newer turn');
  assert.ok(afterFirst.pending.some(d => d.id === second.decisionId), 'newer decision remains pending');
  assert.strictEqual(afterFirst.learned[first.action], Math.max(-2, Math.min(2, before[first.action] - 0.15)));
  assert.strictEqual(B.onDecisionFeedback(first.decisionId, true), false, 'a decision can only be rated once');
  assert.strictEqual(B.onDecisionFeedback(second.decisionId, true), true);
  assert.strictEqual(B.state().pending.length, 0, 'both decisions are consumed independently');
});

check('decisionId ที่ยังรออยู่คงอยู่หลังโหลดใหม่', () => {
  const st = makeStore(); const B1 = load(st);
  const d = B1.decideWithContext('คำถามที่ยังไม่ให้คะแนน');
  const B2 = load(st);
  assert.strictEqual(B2.onDecisionFeedback(d.decisionId, true), true);
  assert.strictEqual(B2.state().pending.length, 0);
});

check('บันทึกความคิดจำกัด 20 รายการ', () => {
  const B = load(makeStore());
  for (let i = 0; i < 35; i++) B.decide('q' + i);
  assert.strictEqual(B.state().thoughts.length, 20);
});

check('Oracle ตอบจากความคิดล่าสุด และไม่ตอบเรื่องอื่น', () => {
  const B = load(makeStore());
  const empty = B.oracleReply('ออราเคิลคิดอะไรอยู่');
  assert.ok(empty && empty.text.includes('ยังไม่มีความคิด'));
  B.decide('ดอยสูงสุด');
  const r = B.oracleReply('ออราเคิลคิดอะไรอยู่ล่าสุด');
  assert.ok(r && /สังเกต \S+ pre /.test(r.text), r && r.text);
  assert.strictEqual(B.oracleReply('กินข้าวหรือยัง'), null);
});

check('สถิติและแผนที่ neuropil ตอบเป็นข้อความ และไม่ตอบคำถามอื่น', () => {
  const B = load(makeStore());
  const s = B.statsReply('สถิติสมอง');
  assert.ok(s && s.text.includes('78 รายการ'), s && s.text);
  const m = B.statsReply('แผนที่สมอง');
  assert.ok(m && m.text.split('·').length === 8, m && m.text);
  assert.strictEqual(B.statsReply('วันนี้วันอะไร'), null);
});

check('ถ้าพื้นที่เก็บใช้ไม่ได้ ยังตัดสินใจและบันทึกชั่วคราวได้', () => {
  const broken = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } };
  const B = load(broken);
  assert.strictEqual(B.decide('ทดสอบ'), 'related');
});

console.log('\nผ่าน ' + ok + ' ไม่ผ่าน ' + bad);
process.exit(bad ? 1 : 0);
