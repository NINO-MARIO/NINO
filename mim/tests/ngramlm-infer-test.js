// มิ้ม | เทสต์โมเดลตัวอักษรแบบนับจำนวน (Witten-Bell) ใน JS (node, ไม่ใช้เครือข่าย)
// เทียบกับ Python ที่บันทึกไว้ใน fixtures/ngramlm-expected.json:
//   ความน่าจะเป็นทีละตำแหน่ง, ผลการเติมคำต่อ, ตัวกรองอักษร (ไม่เสนออิโมจิ), เวลาทำงาน
// ค่าพื้นฐานที่วัดได้ (ห้ามแย่ลง): bits/char บนชุดตรวจของ Python = 3.282
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const TESTS = path.join(__dirname);
const WEIGHTS = path.join(TESTS, '..', 'ngramlm-weights.js');
const INFER = path.join(TESTS, '..', 'ngramlm-infer.js');
const EXPECTED = path.join(TESTS, 'fixtures', 'ngramlm-expected.json');

let pass = 0, fail = 0;
function ok(cond, name) {
  if (cond) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name); }
}

function sandbox() {
  const sb = { console };
  sb.window = sb;
  vm.createContext(sb);
  vm.runInContext(fs.readFileSync(WEIGHTS, 'utf8'), sb);
  vm.runInContext(fs.readFileSync(INFER, 'utf8'), sb);
  return sb;
}

console.log('== มิ้ม: โมเดลตัวอักษรแบบนับจำนวน (JS เทียบ Python)');
const fx = JSON.parse(fs.readFileSync(EXPECTED, 'utf8'));
const L = sandbox().MimNgramLM;

ok(L.ready() === true, 'น้ำหนักโหลดได้');

// 1) ความน่าจะเป็นทีละตำแหน่งตรงกับ Python (ดัชนีของบริบทและตัวถัดไปเป็นตัวเลข)
let maxErr = 0;
for (const r of fx.rows) {
  const p = L.distIds(r.hist)[r.next];
  maxErr = Math.max(maxErr, Math.abs(p - r.p));
}
ok(maxErr < 1e-9, 'ความน่าจะเป็นทุกตำแหน่งตรงกับ Python (ผิดพลาดสูงสุด ' + maxErr.toExponential(2) + ')');

// 2) การเติมคำต่อตรงกับ Python ทุกกรณี
const outs = fx.completions.map(c => ({ want: c.out, got: L.complete(c.text, 8, 0.1) }));
ok(outs.every(o => o.want === o.got), 'การเติมคำต่อตรงกับ Python: ' + outs.map(o => JSON.stringify(o.got)).join(', '));

// 3) ไม่เสนออิโมจิหรืออักษรต้องห้าม
const bad = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/u;
const samples = ['ความรู้', 'สวัส', 'ประเทศ', 'ค', 'ที่', 'ม', 'ร', 'ก'].map(t => L.complete(t, 8, 0.0));
ok(samples.every(s => !bad.test(s)), 'ผลเติมคำไม่มีอิโมจิ');

// 4) ข้อความว่างหรือไม่ใช่ข้อความ คืนค่าว่าง
ok(L.complete('', 8, 0.1) === '' && L.complete(null, 8, 0.1) === '', 'ข้อความว่างไม่มีคำแนะนำ');

// 5) เวลาทำงานพอสำหรับพิมพ์สด
const t0 = Date.now();
for (let i = 0; i < 200; i++) L.complete('ความรู้ของมิ้มคือ', 8, 0.1);
const ms = Date.now() - t0;
ok(ms < 3000, 'เติมคำ 200 ครั้งใช้เวลา ' + ms + ' ms (งบ 3000 ms)');

console.log('');
console.log('ผ่าน ' + pass + ' ไม่ผ่าน ' + fail);
process.exit(fail ? 1 : 0);
