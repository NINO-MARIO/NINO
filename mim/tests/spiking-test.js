// มิ้ม | เทสต์สมองเข็ม LIF (61-spiking): กำหนดได้ เรียนจากรางวัลและลงโทษ ย้อนกลับได้ จำถาวร
const vm = require('vm'), fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..', '..');
const SRC = fs.readFileSync(path.join(root, 'mim/engine/61-spiking.js'), 'utf8');
function memStorage() { const d = new Map(); return { getItem: k => (d.has(k) ? d.get(k) : null), setItem: (k, v) => d.set(k, String(v)), _d: d }; }
function load(storage, disableSegmenter = false) {
  const ctx = { console, Date, Intl: disableSegmenter ? {} : Intl }; ctx.globalThis = ctx;
  if (storage) ctx.localStorage = storage;
  vm.createContext(ctx); vm.runInContext(SRC, ctx, { filename: '61-spiking.js' });
  return ctx.NINO.Spiking;
}
function teach(S, tokens, question, answer, reward) {
  const observation = S.present(tokens, question);
  S.bind(answer, observation.observationId);
  return S.feedback(answer, reward, observation.observationId);
}
let ok = 0, bad = 0;
function check(name, fn) { try { fn(); ok++; console.log('  ok  ' + name); } catch (e) { bad++; console.log('  FAIL ' + name + ' :: ' + e.message); } }
console.log('== มิ้ม สมองเข็ม LIF');

check('ไม่มีเอาต์พุตตอนเริ่มต้น จึงไม่เดาคำตอบ', () => {
  const S = load(memStorage());
  const r = S.present(['ก', 'ไก่'], 'กไก่');
  assert.strictEqual(r.top, null);
});

check('โทเคนภาษาไทยไม่แยกสระและวรรณยุกต์ออกจากอักษรฐาน', () => {
  const S = load(memStorage());
  assert.deepStrictEqual(JSON.parse(JSON.stringify(S.tokensOf('ก่ข'))), ['ก่ข']);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(S.tokensOf('กิข'))), ['กิข']);
});

check('โทเคนไม่แยก Unicode surrogate pair', () => {
  const S = load(memStorage());
  assert.deepStrictEqual(JSON.parse(JSON.stringify(S.tokensOf('😀a'))), ['😀a']);
});

check('fallback แบ่ง grapheme ได้แม้ไม่มี Intl.Segmenter', () => {
  const S = load(memStorage(), true);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(S.tokensOf('ก่ข'))), ['ก่ข']);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(S.tokensOf('😀a'))), ['😀a']);
});

check('รางวัลให้คู่โทเคน-คำตอบแล้วตัดสินตามนั้น', () => {
  const S = load(memStorage());
  teach(S, ['ดอย', 'สูง'], 'q1', 'ดอยอินทนนท์', true);
  teach(S, ['ปลา', 'หายใจ'], 'q2', 'เหงือก', true);
  const r = S.present(['ดอย', 'สูง'], 'q3');
  assert.strictEqual(r.top, 'ดอยอินทนนท์');
});

check('ผลเป็นกำหนดได้: อินพุตและสถานะเดิมให้ผลเดิมเสมอ', () => {
  const st = memStorage(); const S = load(st);
  teach(S, ['ดอย'], 'a', 'ดอยอินทนนท์', true);
  const a = JSON.stringify(S.present(['ดอย'], 'x').ranked);
  const b = JSON.stringify(S.present(['ดอย'], 'x').ranked);
  assert.strictEqual(a, b);
});

check('การลงโทษย้อนกลับได้: รางวัลแล้วลงโทษแล้วรางวัลใหม่ กลับมาตอบเดิมได้', () => {
  const S = load(memStorage());
  teach(S, ['ทะเล'], 'a', 'น้ำเค็ม', true);
  teach(S, ['ทะเล'], 'b', 'น้ำเค็ม', false);
  teach(S, ['ทะเล'], 'c', 'น้ำเค็ม', false);
  teach(S, ['ทะเล'], 'd', 'น้ำเค็ม', true);
  teach(S, ['ทะเล'], 'e', 'น้ำเค็ม', true);
  assert.strictEqual(S.present(['ทะเล'], 'f').top, 'น้ำเค็ม');
});

check('น้ำหนักถูกจำกัดช่วง 0 ถึง WMAX', () => {
  const st = memStorage(); const S = load(st);
  for (let i = 0; i < 30; i++) { teach(S, ['ท'], 'r' + i, 'ก', true); }
  const w = S.state().w;
  for (const k in w) assert.ok(w[k] >= 0 && w[k] <= S.WMAX + 1e-9, k + '=' + w[k]);
});

check('ลงโทษจนเส้นหมดแล้วเส้นนั้นหายไป (ไม่เก็บค่าติดลบ)', () => {
  const S = load(memStorage());
  teach(S, ['ห'], 'a', 'ฮ', true);
  for (let i = 0; i < 10; i++) { teach(S, ['ห'], 'b' + i, 'ฮ', false); }
  assert.strictEqual(S.state().w['ห>ฮ'], undefined);
});

check('ความรู้จำถาวรหลังโหลดใหม่', () => {
  const st = memStorage(); const S1 = load(st);
  teach(S1, ['ฝน'], 'a', 'ร่ม', true);
  const S2 = load(st);
  assert.strictEqual(S2.present(['ฝน'], 'b').top, 'ร่ม');
});

check('จำนวนเส้นไม่เกินเพดาน', () => {
  const S = load(memStorage());
  const toks = []; for (let i = 0; i < 30; i++) toks.push('t' + i);
  for (let i = 0; i < 200; i++) { teach(S, toks.slice(0, 20), 'x' + i, 'ans' + (i % 60), true); }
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
  assert.ok(teach(S, ['ก'], 'a', 'ข', true) === true);
});

check('จัดลำดับ: ยังไม่เคยเรียน คงลำดับเดิมทุกครั้ง', () => {
  const S = load(memStorage());
  assert.deepStrictEqual(S.rerank(['ดอย', 'สูง'], ['ก', 'ข', 'ค']), ['ก', 'ข', 'ค']);
  teach(S, ['ดอย', 'สูง'], 'q', 'ค', true);
  assert.deepStrictEqual(S.rerank(['ดอย', 'สูง'], ['ก', 'ข', 'ค']), ['ค', 'ก', 'ข']);
});

check('จัดลำดับ: ไม่มีโทเคนที่รู้จัก คงลำดับเดิม', () => {
  const S = load(memStorage());
  teach(S, ['ดอย'], 'q', 'ค', true);
  assert.deepStrictEqual(S.rerank(['ฟ้า'], ['ก', 'ค']), ['ก', 'ค']);
});

check('ผลตอบรับเก่าผูกกับ observation เดิม แม้คำตอบซ้ำกับรอบใหม่', () => {
  const S = load(memStorage());
  const old = S.present(['โทเคนเก่า'], 'คำถามเก่า').observationId;
  S.bind('คำตอบซ้ำ', old);
  const newer = S.present(['โทเคนใหม่'], 'คำถามใหม่').observationId;
  S.bind('คำตอบซ้ำ', newer);
  assert.strictEqual(S.feedback('คำตอบซ้ำ', true, old), true);
  assert.strictEqual(S.state().w['โทเคนเก่า>คำตอบซ้ำ'], S.ETA);
  assert.strictEqual(S.state().w['โทเคนใหม่>คำตอบซ้ำ'], undefined);
  assert.strictEqual(S.feedback('คำตอบซ้ำ', false, old), false, 'an observation can be consumed only once');
  assert.strictEqual(S.feedback('คำตอบซ้ำ', true, newer), true);
  assert.strictEqual(S.state().w['โทเคนใหม่>คำตอบซ้ำ'], S.ETA);
});

check('ไม่รับผลตอบรับที่ไม่มี observation ID หรือผูกกับคำตอบอื่น', () => {
  const S = load(memStorage());
  const id = S.present(['ก'], 'คำถาม').observationId;
  S.bind('คำตอบจริง', id);
  assert.strictEqual(S.feedback('คำตอบจริง', true), false);
  assert.strictEqual(S.feedback('คำตอบอื่น', true, id), false);
  assert.strictEqual(S.feedback('คำตอบจริง', true, id), true);
});

console.log('\nผ่าน ' + ok + ' ไม่ผ่าน ' + bad);
process.exit(bad ? 1 : 0);
