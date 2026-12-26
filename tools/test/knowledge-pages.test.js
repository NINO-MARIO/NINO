// ทดสอบตรรกะคลังความรู้ของเล่ม (js/knowledge-pages.js) โดยจำลอง ninoLib.fs ด้วย Map
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');

let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('  FAIL: ' + m); } }

function makeFs() {
  const m = new Map();
  const F = {
    m,
    dropWrites: false, // จำลองพื้นที่เก็บเต็ม: เขียนแล้วไม่ติด แบบเดียวกับ save() ที่ดัก error เงียบ
    read: k => (m.has(k) ? m.get(k) : undefined),
    write: (k, v) => { if (!F.dropWrites) m.set(k, String(v)); },
    rm: k => { let n = 0; for (const x of [...m.keys()]) if (x === k || x.startsWith(k + '/')) { m.delete(x); n++; } return n; },
    keys: () => [...m.keys()]
  };
  return F;
}

function load(F) {
  const ctx = { console, window: {}, document: undefined, Math, Number, String, Object, Array, isFinite };
  ctx.window.ninoLib = { fs: F };
  ctx.window.ninoPages = undefined;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/knowledge-pages.js'), 'utf8'), ctx, { filename: 'js/knowledge-pages.js' });
  return ctx.window.ninoPages;
}

const BOOK = 'skills/code/debug/debug-loop/';
function fresh() {
  const F = makeFs();
  F.write(BOOK + 'Skill.md', '# debug-loop\nเนื้อหา');
  F.write(BOOK + 'notebook.md', '# สมุดจด');
  return { F, P: load(F) };
}

// 1) ตำแหน่งไฟล์และการตรวจเล่ม
{
  const { F, P } = fresh();
  const S = P.store();
  ok(S.pathOf(BOOK, 1) === BOOK + 'pages/001.md', 'ชื่อไฟล์หน้าแรกต้องเป็น pages/001.md');
  ok(S.pathOf(BOOK, 100) === BOOK + 'pages/100.md', 'ชื่อไฟล์หน้า 100 ต้องเป็น pages/100.md');
  ok(S.bookOk(BOOK) === BOOK, 'เล่มที่มี Skill.md ต้องผ่าน');
  ok(S.bookOk('skills/code/debug/debug-loop') === BOOK, 'ต้องเติมเครื่องหมาย / ท้ายให้เอง');
  ok(S.bookOk('skills/code/debug/no-such/') === null, 'เล่มที่ไม่มี Skill.md ต้องไม่ผ่าน');
  ok(S.bookOk('../etc/') === null && S.bookOk('skills/a/b/c/../d/') === null, 'เส้นทางแปลกต้องไม่ผ่าน');
  ok(S.count(BOOK) === 0, 'เริ่มต้นต้องมี 0 หน้า');
  ok(S.count('skills/none/none/none/') === 0, 'เล่มที่ไม่มีต้องนับ 0');
  ok(F.read(BOOK + 'Skill.md') === '# debug-loop\nเนื้อหา', 'การตรวจไม่ควรแก้ Skill.md');
}

// 2) สร้างหน้าและเขียน
{
  const { F, P } = fresh();
  const S = P.store();
  let r = S.add(BOOK);
  ok(r.ok && r.n === 1 && r.count === 1, 'สร้างหน้าแรกต้องได้หน้า 1');
  ok(F.read(BOOK + 'pages/001.md') === '', 'หน้าที่สร้างใหม่ต้องว่าง');
  r = S.write(BOOK, 1, 'บันทึกแรก');
  ok(r.ok && F.read(BOOK + 'pages/001.md') === 'บันทึกแรก', 'เขียนหน้า 1 ต้องถูกเก็บ');
  r = S.write(BOOK, 3, 'ข้าม');
  ok(!r.ok, 'ห้ามเขียนข้ามช่องว่าง (หน้า 3 ทั้งที่มีแค่ 1)');
  r = S.write(BOOK, 2, 'ถัดไป');
  ok(r.ok && r.count === 2, 'เขียนหน้าถัดจากหน้าสุดท้ายได้');
  ok(S.count(BOOK) === 2, 'ต้องนับได้ 2 หน้า');
  const rd = S.read(BOOK, 2);
  ok(rd.ok && rd.exists && rd.text === 'ถัดไป', 'อ่านหน้า 2 ต้องได้ข้อความเดิม');
  const rn = S.read(BOOK, 5);
  ok(rn.ok && !rn.exists && rn.text === '', 'อ่านหน้าที่ยังไม่มีต้องได้ exists=false');
}

// 3) ขอบเขตตัวเลข
{
  const { P } = fresh();
  const S = P.store();
  S.add(BOOK);
  ok(!S.read(BOOK, 0).ok, 'หน้า 0 ต้องถูกปฏิเสธ');
  ok(!S.read(BOOK, 101).ok, 'หน้า 101 ต้องถูกปฏิเสธ');
  ok(!S.read(BOOK, 1.5).ok, 'เลขทศนิยมต้องถูกปฏิเสธ');
  ok(!S.read(BOOK, '1').ok, 'สตริงแทนตัวเลขต้องถูกปฏิเสธ');
  ok(!S.write(BOOK, 1, 123).ok, 'เนื้อหาที่ไม่ใช่ข้อความต้องถูกปฏิเสธ');
  ok(!S.write(BOOK, 1, 'ก'.repeat(S.PAGE_MAX + 1)).ok, 'หน้าที่ยาวเกินเพดานต้องถูกปฏิเสธ');
  ok(S.write(BOOK, 1, 'ก'.repeat(S.PAGE_MAX)).ok, 'หน้าที่ยาวเท่าเพดานต้องรับได้');
}

// 4) เพดาน 100 หน้า
{
  const { P } = fresh();
  const S = P.store();
  let last = null;
  for (let i = 0; i < 100; i++) last = S.add(BOOK);
  ok(last.ok && last.count === 100, 'สร้างได้ครบ 100 หน้า');
  const over = S.add(BOOK);
  ok(!over.ok && /100/.test(over.error), 'หน้าที่ 101 ต้องถูกปฏิเสธพร้อมข้อความ');
  ok(S.count(BOOK) === 100, 'เมื่อเต็มต้องยังนับ 100');
  ok(S.read(BOOK, 100).ok, 'อ่านหน้า 100 ได้');
}

// 5) พื้นที่เก็บเต็ม: ต้องแจ้งผิดพลาด ไม่บอกว่าสำเร็จ
{
  const { F, P } = fresh();
  const S = P.store();
  F.dropWrites = true;
  const r = S.add(BOOK);
  ok(!r.ok && /พื้นที่/.test(r.error), 'เมื่อเขียนไม่ติดต้องรายงานว่าไม่สำเร็จ');
  ok(S.count(BOOK) === 0, 'เมื่อเขียนไม่ติดต้องไม่นับเป็นหน้า');
}

// 6) ความต่อเนื่อง: หน้าที่มีช่องว่างนับเฉพาะส่วนต่อเนื่อง
{
  const { F, P } = fresh();
  const S = P.store();
  F.write(BOOK + 'pages/001.md', 'a');
  F.write(BOOK + 'pages/003.md', 'c');
  ok(S.count(BOOK) === 1, 'ช่องว่างหยุดการนับ (ต่อเนื่องจาก 1)');
}

// 7) ไฟล์เดิมของเล่มต้องไม่ถูกแตะ
{
  const { F, P } = fresh();
  const S = P.store();
  S.add(BOOK); S.write(BOOK, 1, 'x'); S.add(BOOK);
  ok(F.read(BOOK + 'Skill.md') === '# debug-loop\nเนื้อหา', 'Skill.md ต้องไม่เปลี่ยน');
  ok(F.read(BOOK + 'notebook.md') === '# สมุดจด', 'notebook.md ต้องไม่เปลี่ยน');
}

// 8) Reader progress is a separate, validated per-book file.
{
  const { F, P } = fresh();
  const S = P.store();
  const saved = S.writeState(BOOK, { page: 7, mode: 'continuous', remember: true });
  ok(saved.ok && F.read(BOOK + 'reader-state.json') === '{"schema":1,"page":1,"mode":"continuous","remember":true}', 'progress is stored in reader-state.json and clamps to available pages');
  ok(S.readState(BOOK).page === 1 && S.readState(BOOK).mode === 'continuous', 'saved mode and progress can be restored');
  S.writeState(BOOK, { page: 9, mode: 'single', remember: false });
  ok(S.readState(BOOK).page === 1 && !S.readState(BOOK).remember, 'disabled progress does not retain a page number');
  S.writeState(BOOK, { page: 2, mode: 'remote', remember: true });
  ok(S.readState(BOOK).mode === 'grid', 'unknown reading modes fall back to Grid');
  F.dropWrites = true;
  ok(!S.writeState(BOOK, { page: 1, mode: 'single', remember: true }).ok, 'failed progress writes are reported');
}

console.log('knowledge-pages: ' + pass + ' ผ่าน, ' + fail + ' ไม่ผ่าน');
if (fail) process.exit(1);
