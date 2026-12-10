// มิ้ม | เทสต์สมองเข็ม LIF (61-spiking): กำหนดได้ เรียนจากรางวัลและลงโทษ ย้อนกลับได้ จำถาวร
const vm = require('vm'), fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..', '..');
const SRC = fs.readFileSync(path.join(root, 'mim/engine/61-spiking.js'), 'utf8');
function memStorage() { const d = new Map(); return { getItem: k => (d.has(k) ? d.get(k) : null), setItem: (k, v) => d.set(k, String(v)), _d: d }; }
function load(storage) {
  const ctx = { console, Date }; ctx.globalThis = ctx;
  if (storage) ctx.localStorage = storage;
  vm.createContext(ctx); vm.runInContext(SRC, ctx, { filename: '61-spiking.js' });
  return ctx.NINO.Spiking;
}
let ok = 0, bad = 0;
function check(name, fn) { try { fn(); ok++; console.log('  ok  ' + name); } catch (e) { bad++; console.log('  FAIL ' + name + ' :: ' + e.message); } }
console.log('== มิ้ม สมองเข็ม LIF');

check('ไม่มีเอาต์พุตตอนเริ่มต้น จึงไม่เดาคำตอบ', () => {
  const S = load(memStorage());
  const r = S.present(['ก', 'ไก่'], 'กไก่');
  assert.strictEqual(r.top, null);
});

check('รางวัลให้คู่โทเคน-คำตอบแล้วตัดสินตามนั้น', () => {
  const S = load(memStorage());
  S.present(['ดอย', 'สูง'], 'q1'); S.feedback('ดอยอินทนนท์', true);
  S.present(['ปลา', 'หายใจ'], 'q2'); S.feedback('เหงือก', true);
  const r = S.present(['ดอย', 'สูง'], 'q3');
  assert.strictEqual(r.top, 'ดอยอินทนนท์');
});

check('ผลเป็นกำหนดได้: อินพุตและสถานะเดิมให้ผลเดิมเสมอ', () => {
  const st = memStorage(); const S = load(st);
  S.present(['ดอย'], 'a'); S.feedback('ดอยอินทนนท์', true);
  const a = JSON.stringify(S.present(['ดอย'], 'x').ranked);
  const b = JSON.stringify(S.present(['ดอย'], 'x').ranked);
  assert.strictEqual(a, b);
});

check('การลงโทษย้อนกลับได้: รางวัลแล้วลงโทษแล้วรางวัลใหม่ กลับมาตอบเดิมได้', () => {
  const S = load(memStorage());
  S.present(['ทะเล'], 'a'); S.feedback('น้ำเค็ม', true);
  S.present(['ทะเล'], 'b'); S.feedback('น้ำเค็ม', false);
  S.present(['ทะเล'], 'c'); S.feedback('น้ำเค็ม', false);
  S.present(['ทะเล'], 'd'); S.feedback('น้ำเค็ม', true);
  S.present(['ทะเล'], 'e'); S.feedback('น้ำเค็ม', true);
  assert.strictEqual(S.present(['ทะเล'], 'f').top, 'น้ำเค็ม');
});

check('น้ำหนักถูกจำกัดช่วง 0 ถึง WMAX', () => {
  const st = memStorage(); const S = load(st);
  for (let i = 0; i < 30; i++) { S.present(['ท'], 'r' + i); S.feedback('ก', true); }
  const w = S.state().w;
  for (const k in w) assert.ok(w[k] >= 0 && w[k] <= S.WMAX + 1e-9, k + '=' + w[k]);
});

check('ลงโทษจนเส้นหมดแล้วเส้นนั้นหายไป (ไม่เก็บค่าติดลบ)', () => {
  const S = load(memStorage());
  S.present(['ห'], 'a'); S.feedback('ฮ', true);
  for (let i = 0; i < 10; i++) { S.present(['ห'], 'b' + i); S.feedback('ฮ', false); }
  assert.strictEqual(S.state().w['ห>ฮ'], undefined);
});

check('ความรู้จำถาวรหลังโหลดใหม่', () => {
  const st = memStorage(); const S1 = load(st);
  S1.present(['ฝน'], 'a'); S1.feedback('ร่ม', true);
  const S2 = load(st);
  assert.strictEqual(S2.present(['ฝน'], 'b').top, 'ร่ม');
});

check('จำนวนเส้นไม่เกินเพดาน', () => {
  const S = load(memStorage());
  const toks = []; for (let i = 0; i < 30; i++) toks.push('t' + i);
  for (let i = 0; i < 200; i++) { S.present(toks.slice(0, 20), 'x' + i); S.feedback('ans' + (i % 60), true); }
  assert.ok(Object.keys(S.state().w).length <= 4000);
});

check('สมองตอบเรื่องความคิดจากการตัดสินล่าสุดเท่านั้น', () => {
  const S = load(memStorage());
  assert.ok(S.thoughtReply('สมองคิดอะไรอยู่').text.includes('ยังไม่ได้คิด'));
  S.present(['ดอย'], 'ดอยสูงสุด');
  const r = S.thoughtReply('สมองคิดถึงอะไรล่าสุด');
  assert.ok(r && r.text.includes('ดอยสูงสุด'), r && r.text);
  assert.strictEqual(S.thoughtReply('กินข้าวหรือยัง'), null);
});

check('ถ้าพื้นที่เก็บใช้ไม่ได้ ยังทำงานได้และไม่โยนข้อผิดพลาด', () => {
  const broken = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } };
  const S = load(broken);
  S.present(['ก'], 'a'); assert.ok(S.feedback('ข', true) === true);
});

check('จัดลำดับ: ยังไม่เคยเรียน คงลำดับเดิมทุกครั้ง', () => {
  const S = load(memStorage());
  assert.deepStrictEqual(S.rerank(['ดอย', 'สูง'], ['ก', 'ข', 'ค']), ['ก', 'ข', 'ค']);
  S.present(['ดอย', 'สูง'], 'q'); S.feedback('ค', true);
  assert.deepStrictEqual(S.rerank(['ดอย', 'สูง'], ['ก', 'ข', 'ค']), ['ค', 'ก', 'ข']);
});

check('จัดลำดับ: ไม่มีโทเคนที่รู้จัก คงลำดับเดิม', () => {
  const S = load(memStorage());
  S.present(['ดอย'], 'q'); S.feedback('ค', true);
  assert.deepStrictEqual(S.rerank(['ฟ้า'], ['ก', 'ค']), ['ก', 'ค']);
});

check('ผูกคำตอบ: อ่านค่าที่ผูกไว้ และเคลียร์ได้', () => {
  const S = load(memStorage());
  assert.strictEqual(S.boundTo(), null);
  S.bind('ดอยอินทนนท์'); assert.strictEqual(S.boundTo(), 'ดอยอินทนนท์');
  S.bind(null); assert.strictEqual(S.boundTo(), null);
});

console.log('\nผ่าน ' + ok + ' ไม่ผ่าน ' + bad);
process.exit(bad ? 1 : 0);
