// มิ้ม | เทสต์ชั้นบันทึกฟีดแบค: แยกจากความรู้เดิม ไม่เขียนทับ ทนข้อมูลเสีย
const vm = require('vm'), fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..', '..');

function makeStore() {
  const data = new Map();
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
    _data: data,
  };
}
function load(storage) {
  const ctx = { console, Date };
  ctx.globalThis = ctx;
  if (storage) ctx.localStorage = storage;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(root, 'mim/engine/58-feedback-log.js'), 'utf8'), ctx, { filename: '58-feedback-log.js' });
  return ctx.NINO.FeedbackLog;
}

let ok = 0, bad = 0;
function check(name, fn) {
  try { fn(); ok++; console.log('  ok  ' + name); }
  catch (e) { bad++; console.log('  FAIL ' + name + ' :: ' + e.message); }
}
console.log('== มิ้ม ชั้นบันทึกฟีดแบค');

check('บันทึกสัญญาณถูก ผิด และไม่แก้ต่อได้', () => {
  const st = makeStore(); const F = load(st);
  assert.ok(F.record({ kind: 'right', q: 'กคืออะไร', a: 'ไก่' }));
  assert.ok(F.record({ kind: 'wrong', q: 'กินคืออะไร', a: 'x' }));
  assert.ok(F.record({ kind: 'kept', q: 'ฮคืออะไร', a: 'นกฮูก' }));
  const s = F.stats();
  assert.deepStrictEqual([s.right, s.wrong, s.kept, s.total], [1, 1, 1, 3]);
});

check('ไม่รับชนิดสัญญาณที่ไม่รู้จัก หรือคำถามว่าง', () => {
  const F = load(makeStore());
  assert.strictEqual(F.record({ kind: 'bogus', q: 'ก' }), false);
  assert.strictEqual(F.record({ kind: 'right', q: '' }), false);
  assert.strictEqual(F.record(null), false);
  assert.strictEqual(F.stats().total, 0);
});

check('ไม่แตะคีย์ของความรู้เดิมหรือของนาเดียร์', () => {
  const st = makeStore();
  st.setItem('nino_local_ai_knowledge', '[{"q":"เดิม","a":"ห้ามเปลี่ยน"}]');
  st.setItem('nino_mim_nadia_v1', '{"x":1}');
  const before = [st.getItem('nino_local_ai_knowledge'), st.getItem('nino_mim_nadia_v1')];
  const F = load(st);
  F.record({ kind: 'wrong', q: 'ก', a: 'ข' });
  assert.deepStrictEqual([st.getItem('nino_local_ai_knowledge'), st.getItem('nino_mim_nadia_v1')], before);
  assert.ok(st.getItem('nino_mim_feedback_v1'));
});

check('เกินเพดานแล้วตัดรายการเก่าสุดออก', () => {
  const st = makeStore(); const F = load(st);
  const stored = [];
  for (let i = 0; i < F.MAX + 5; i++) stored.push({ kind: 'kept', q: 'q' + i, a: '', at: i });
  st.setItem(F.KEY, JSON.stringify(stored));
  F.record({ kind: 'right', q: 'ใหม่', a: '' });
  const rows = F.list();
  assert.strictEqual(rows.length, F.MAX);
  assert.strictEqual(rows[rows.length - 1].q, 'ใหม่');
});

check('ข้อมูลเสียในพื้นที่เก็บไม่ทำให้พัง และหลังจากนั้นบันทึกได้', () => {
  const st = makeStore(); st.setItem('nino_mim_feedback_v1', '{ไม่ใช่ json');
  const F = load(st);
  assert.strictEqual(JSON.stringify(F.list()), '[]');
  assert.ok(F.record({ kind: 'right', q: 'ก', a: 'ไก่' }));
  assert.strictEqual(F.stats().total, 1);
});

check('พื้นที่เก็บถูกบล็อกหรือไม่มี ใช้หน่วยความจำชั่วคราวแทนและไม่โยนข้อผิดพลาด', () => {
  const broken = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  const F = load(broken);
  assert.ok(F.record({ kind: 'kept', q: 'ก', a: '' }));
  assert.strictEqual(F.stats().kept, 1);
  const F2 = load(null);
  assert.ok(F2.record({ kind: 'right', q: 'ข', a: '' }));
  assert.strictEqual(F2.stats().right, 1);
});

check('ส่งออกเป็นรูปแบบ nino-feedback และไม่ปนความรู้', () => {
  const F = load(makeStore());
  F.record({ kind: 'wrong', q: 'ก', a: 'ข' });
  const obj = JSON.parse(F.exportData());
  assert.strictEqual(obj.format, 'nino-feedback');
  assert.strictEqual(obj.rows.length, 1);
  assert.strictEqual(obj.rows[0].kind, 'wrong');
});

console.log('\nผ่าน ' + ok + ' ไม่ผ่าน ' + bad);
process.exit(bad ? 1 : 0);
