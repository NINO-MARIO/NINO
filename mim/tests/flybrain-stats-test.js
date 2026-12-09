// มิ้ม | เทสต์สถิติ neuropil จากข้อมูลวิจัย: ค่าตรงกับการคำนวณอิสระจากไฟล์ต้นทาง
const vm = require('vm'), fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..', '..');
const ctx = { console }; ctx.globalThis = ctx; vm.createContext(ctx);
for (const f of ['mim/data/flybrain-neuropil.js', 'mim/engine/59-brain-stats.js']) {
  vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
}
const D = ctx.NINO_FLYBRAIN, S = ctx.NINO.BrainStats;
let ok = 0, bad = 0;
function check(name, fn) {
  try { fn(); ok++; console.log('  ok  ' + name); }
  catch (e) { bad++; console.log('  FAIL ' + name + ' :: ' + e.message); }
}
const near = (a, b, t) => assert.ok(Math.abs(a - b) <= t, a + ' ≠ ' + b);
console.log('== มิ้ม สถิติ neuropil (ข้อมูลวิจัย)');
check('ข้อมูลครบ 78 รายการ และ id ไม่ซ้ำ', () => {
  assert.strictEqual(D.records.length, 78);
  assert.strictEqual(D.count, 78);
  assert.strictEqual(new Set(D.records.map(r => r.id)).size, 78);
});
check('ค่า pre และ post อยู่ในช่วง 0 ถึง 1', () => {
  for (const r of D.records) { assert.ok(r.pre >= 0 && r.pre <= 1, r.id); assert.ok(r.post >= 0 && r.post <= 1, r.id); }
});
check('สถิติรวมตรงกับการคำนวณอิสระจากไฟล์ต้นทาง', () => {
  const s = S.compute(D.records);
  assert.strictEqual(s.count, 78);
  near(s.pre.avg, 0.942555, 1e-6);
  near(s.post.avg, 0.416915, 1e-6);
  near(s.pre.min, 0.7287, 1e-9); assert.strictEqual(s.pre.minId, 'OCG');
  near(s.pre.max, 0.9876, 1e-9); assert.strictEqual(s.pre.maxId, 'MB_CA_R');
  near(s.post.min, 0.2208, 1e-9); assert.strictEqual(s.post.minId, 'SLP_L');
  near(s.post.max, 0.7726, 1e-9); assert.strictEqual(s.post.maxId, 'NO');
});
check('ข้อมูลที่ส่งเข้ามาเพิ่มไม่กระทบจำนวนข้อมูลวิจัย (ไม่นับซ้ำ)', () => {
  const extra = [{ id: 'AME_L', pre: 0.5, post: 0.5 }];
  const s = S.compute(D.records.concat(extra));
  assert.strictEqual(s.count, 79);
  assert.strictEqual(S.compute(D.records).count, 78);
});
check('สรุปแยกภูมิภาคเมื่อส่งแผนที่ภูมิภาคเข้ามา', () => {
  const regions = {};
  for (const r of D.records) regions[r.id] = r.id.startsWith('MB_') ? 'MB' : 'OTHER';
  const s = S.compute(D.records, regions);
  assert.strictEqual(s.regions.MB.count, 8);
  assert.strictEqual(s.regions.OTHER.count, 70);
});
check('ไม่มีข้อมูลให้คืนค่าศูนย์ ไม่ใช่ Infinity', () => {
  const s = S.compute([]);
  assert.strictEqual(s.count, 0);
  assert.strictEqual(s.pre.min, 0);
  assert.strictEqual(s.post.max, 0);
});
console.log('\nผ่าน ' + ok + ' ไม่ผ่าน ' + bad);
process.exit(bad ? 1 : 0);
