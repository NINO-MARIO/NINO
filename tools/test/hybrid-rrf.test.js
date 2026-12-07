// ทดสอบ Hybrid RRF (js/hybrid-rrf.js): สูตร RRF, ตัดคำ/trigram, การค้นบนคลังทดสอบ, สวิตช์ flag
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');

let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('  FAIL: ' + m); } }
function near(a, b) { return Math.abs(a - b) < 1e-12; }

function load(lsImpl) {
  const store = {};
  const ls = lsImpl || {
    getItem: k => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); }
  };
  const ctx = { console: { log() {}, error() {}, warn() {} }, localStorage: ls, Intl, Map, Set, Math };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/hybrid-rrf.js'), 'utf8'), ctx, { filename: 'js/hybrid-rrf.js' });
  return { R: ctx.ninoRRF, store };
}

const { R, store } = load();

// 1) สูตร RRF แบบตัวเลข: k = 60, อันดับเริ่มที่ 1
ok(R.RRF_K === 60, 'RRF_K ต้องเป็น 60');
{
  const out = R.rrf([['a', 'b'], ['b', 'c']], 60);
  ok(out.map(x => x.id).join() === 'b,a,c', 'ลำดับ RRF ต้องเป็น b,a,c แต่ได้ ' + out.map(x => x.id).join());
  const s = Object.fromEntries(out.map(x => [x.id, x.score]));
  ok(near(s.a, 1 / 61), 'คะแนน a ต้องเป็น 1/61');
  ok(near(s.b, 1 / 62 + 1 / 61), 'คะแนน b ต้องเป็น 1/62 + 1/61');
  ok(near(s.c, 1 / 62), 'คะแนน c ต้องเป็น 1/62');
}
// 2) id ซ้ำในรายการเดียวนับเพียงอันดับแรก
{
  const out = R.rrf([['a', 'a', 'b']], 60);
  const s = Object.fromEntries(out.map(x => [x.id, x.score]));
  ok(near(s.a, 1 / 61), 'id ซ้ำในรายการเดียวต้องนับอันดับแรกเท่านั้น');
  ok(near(s.b, 1 / 63), 'b อยู่อันดับ 3 ในรายการ (a ซ้ำนับตำแหน่ง 2 ด้วย) ต้องได้ 1/63');
}
// 3) เสมอกันต้องกำหนดผลได้แน่นอน (id น้อยกว่าขึ้นก่อน)
{
  const out = R.rrf([['x', 'y'], ['y', 'x']], 60);
  ok(out.map(x => x.id).join() === 'x,y', 'กรณีเสมอต้องเรียงตาม id แต่ได้ ' + out.map(x => x.id).join());
}
// 4) รายการว่าง
ok(R.rrf([], 60).length === 0 && R.rrf([[], []], 60).length === 0, 'รายการว่างต้องได้ผลว่าง');

// 5) tokens: ตัดคำไทย, ตัดคำหยุด
{
  const t = R.tokens('debug วนซ้ำ');
  ok(t.includes('debug') && t.includes('วน'), 'tokens ต้องมี debug และ วน (ICU ตัดเป็น วน|ซ้ำ) แต่ได้ ' + t.join('|'));
  ok(R.tokens('ที่และ').length === 0, 'คำหยุดล้วนต้องไม่เหลือ token');
}
// 6) trigram ของตัวอักษร: ตัดช่องว่างและเครื่องหมาย, ข้อความสั้นกว่า 3 ตัวเป็นชิ้นเดียว
{
  const tr = R.trigrams('วนซ้ำ');
  ok(tr.join('|') === 'วนซ|นซ้|ซ้ำ', 'trigram ของ วนซ้ำ ไม่ถูกต้อง: ' + tr.join('|'));
  ok(R.trigrams('a b-c').join() === 'abc', 'trigram ต้องตัดช่องว่างและเครื่องหมาย');
  ok(R.trigrams('ab').join() === 'ab', 'ข้อความสั้นกว่า 3 ตัวต้องเป็นชิ้นเดียว');
  ok(R.trigrams('').length === 0, 'ข้อความว่างต้องไม่มี trigram');
}

// 7) การค้นบนคลังทดสอบ (ฟังก์ชันบริสุทธิ์ ไม่ต้องมีเบราว์เซอร์)
const units = [
  { src: 'ห้องสมุด', title: 'alpha', url: 'library://a', text: 'เรื่องแรก เกี่ยวกับ ตัวอย่าง', index: 'alpha เรื่องแรก เกี่ยวกับ ตัวอย่าง' },
  { src: 'ห้องสมุด', title: 'beta', url: 'library://b', text: 'ข้อความอื่น ไม่เกี่ยว', index: 'beta ข้อความอื่น ไม่เกี่ยว' },
  { src: 'ชั้นความรู้', title: 'gamma', url: 'knowledge://gamma', text: 'จดบันทึก การจดบันทึกที่ดี', index: 'gamma จดบันทึก การจดบันทึกที่ดี' },
  { src: 'ห้องสมุด', title: 'delta', url: 'library://d', text: 'ตัวอย่าง ตัวอย่าง ตัวอย่าง', index: 'delta ตัวอย่าง ตัวอย่าง ตัวอย่าง' }
];
const idx = R.buildIndex(units);
{
  const r = R.search('จดบันทึก', idx, 8);
  ok(r.length >= 1 && r[0].title === 'gamma', 'trigram ต้องพบ gamma สำหรับ "จดบันทึก" แต่ได้ ' + JSON.stringify(r.map(x => x.title)));
}
{
  const r = R.search('ตัวอย่าง', idx, 8);
  ok(r.length >= 2 && r[0].title === 'delta', 'คำที่ปรากฏบ่อยกว่าต้องอันดับต้น แต่ได้ ' + JSON.stringify(r.map(x => x.title)));
}
{
  const r = R.search('ตัวอย่าง', idx, 1);
  ok(r.length === 1, 'limit ต้องถูกเคารพ');
  ok(Object.keys(r[0]).sort().join() === 'src,text,title,url', 'ผลต้องมีเฉพาะ src,title,url,text (ไม่รั่ว score/index)');
}
ok(R.search('zzzไม่มีจริง', idx, 8).length === 0, 'คำที่ไม่มีในคลังต้องได้ผลว่าง (trigram "ไม่" เพียงตัวเดียวต้องไม่ดึงผล)');
ok(R.search('สวัสดี', R.buildIndex([{ src: 'x', title: 't', url: 'u', text: 'สวัสดี', index: 'สวัสดี' }]), 8).length === 0, 'คำทักทายล้วนต้องได้ผลว่าง เหมือนห้องสมุดเดิม');
ok(R.search('ตัวอย่าง', R.buildIndex([]), 8).length === 0, 'คลังว่างต้องได้ผลว่าง');
{
  const dup = R.buildIndex([units[0], units[0]]);
  ok(R.search('ตัวอย่าง', dup, 8).length === 1, 'รายการที่ url และข้อความซ้ำกันต้องไม่แสดงซ้ำ');
}
{
  const a = JSON.stringify(R.search('ตัวอย่าง', idx, 8)), b = JSON.stringify(R.search('ตัวอย่าง', idx, 8));
  ok(a === b, 'ผลการค้นต้องแน่นอนเมื่อเรียกซ้ำ');
}

// 8) สวิตช์ flag: ค่าเริ่มต้นปิด และเปิด/ปิดได้
ok(R.enabled() === false, 'flag ต้องปิดเป็นค่าเริ่มต้น');
ok(R.setEnabled(true) === true && store['nino.hybridRRF'] === '1', 'setEnabled(true) ต้องเปิดและบันทึก "1"');
ok(R.enabled() === true, 'เมื่อเปิดแล้ว enabled ต้องเป็น true');
ok(R.setEnabled(false) === false && store['nino.hybridRRF'] === '0', 'setEnabled(false) ต้องปิด');

// 9) localStorage ใช้งานไม่ได้ ต้องไม่โยน error และปิดฟีเจอร์
{
  const bad = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  const { R: R2 } = load(bad);
  let threw = false;
  try { R2.setEnabled(true); } catch (e) { threw = true; }
  ok(!threw, 'setEnabled ต้องไม่โยน error เมื่อเก็บค่าไม่ได้');
  ok(R2.enabled() === false, 'เมื่ออ่านค่าไม่ได้ ฟีเจอร์ต้องปิด');
}

// 10) localHits ไม่มีคลังสด (ไม่มี ninoLib) ต้องได้ผลว่างโดยไม่พัง
ok(Array.isArray(R.localHits('ตัวอย่าง')) && R.localHits('ตัวอย่าง').length === 0, 'ไม่มีคลังสดต้องได้ [] ไม่ใช่ error');

console.log('hybrid-rrf: ' + pass + ' ผ่าน, ' + fail + ' ไม่ผ่าน');
if (fail) process.exit(1);
