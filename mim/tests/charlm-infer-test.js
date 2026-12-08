// มิ้ม | เทสต์โมเดลตัวอักษรฝั่ง JS (node, ไม่ใช้เครือข่าย)
// เทียบผลกับ Python ที่บันทึกไว้ใน fixtures/charlm-expected.json ทุกตำแหน่ง
// ตรวจ: bits/char เท่ากับ Python, ความน่าจะเป็นตรงทุกตัว, ไม่เสนออิโมจิ, ผลซ้ำได้, ไม่มีน้ำหนักแล้วไม่พัง, ความเร็ว
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const TESTS = path.join(__dirname);
const WEIGHTS = path.join(TESTS, '..', 'charlm-weights.js');
const INFER = path.join(TESTS, '..', 'charlm-infer.js');
const EXPECTED = path.join(TESTS, 'fixtures', 'charlm-expected.json');

let pass = 0, fail = 0;
function ok(cond, name) {
  if (cond) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name); }
}

function sandbox(withWeights) {
  const sb = { atob: globalThis.atob, console };
  sb.window = sb;
  vm.createContext(sb);
  if (withWeights) vm.runInContext(fs.readFileSync(WEIGHTS, 'utf8'), sb);
  vm.runInContext(fs.readFileSync(INFER, 'utf8'), sb);
  return sb;
}

console.log('== มิ้ม: โมเดลตัวอักษร (JS เทียบ Python)');
const fx = JSON.parse(fs.readFileSync(EXPECTED, 'utf8'));
const sb = sandbox(true);
const L = sb.MimCharLM;

ok(L.ready() === true, 'น้ำหนักโหลดได้');

// 1) ความน่าจะเป็นของตัวถัดไปตรงกับ Python ทุกตำแหน่ง
let maxDiff = 0;
let bits = 0;
for (const r of fx.rows) {
  const p = L.probOf(r.ctx, r.next);
  if (p === null) { maxDiff = Infinity; break; }
  maxDiff = Math.max(maxDiff, Math.abs(p - r.p_next));
  bits += -Math.log2(p);
}
ok(maxDiff < 1e-9, 'ความน่าจะเป็นตรงกับ Python ทุกตำแหน่ง (ต่างสูงสุด ' + maxDiff.toExponential(2) + ')');

// 2) bits/char รวมตรงกับค่าที่ Python บันทึก
const jsBits = bits / fx.rows.length;
ok(Math.abs(jsBits - fx.bits_per_char) < 1e-6, 'bits/char ตรงกับ Python (' + jsBits.toFixed(6) + ' เทียบ ' + fx.bits_per_char.toFixed(6) + ')');

// 3) ตัวกรองตัวอักษร: ไทยและ ASCII ผ่าน อิโมจิและสัญลักษณ์ถูกกัน
ok(L.allowed('ก') && L.allowed('a') && L.allowed(' '), 'อักษรไทยและ ASCII ผ่านตัวกรอง');
ok(!L.allowed('😀') && !L.allowed('★') && !L.allowed('⚠') && !L.allowed('天') && !L.allowed('\n'), 'อิโมจิ สัญลักษณ์ CJK และขึ้นบรรทัดใหม่ถูกกัน');

// 4) การเติมคำ: ผลว่างหรือสั้นกว่าเพดาน ไม่มีอักษรต้องห้าม และซ้ำได้เหมือนเดิม
const samples = ['มิ้มตอบจาก', 'ความรู้ที่', 'ทดสอบ', 'NINO มิ้ม ', 'สวัสดี'];
let allowedOk = true, lenOk = true, detOk = true;
for (const s of samples) {
  const a = L.complete(s, 8, 0.2);
  const b = L.complete(s, 8, 0.2);
  if (a !== b) detOk = false;
  if (Array.from(a).length > 8) lenOk = false;
  for (const ch of Array.from(a)) if (!L.allowed(ch)) allowedOk = false;
}
ok(allowedOk, 'คำที่เติมมีแต่อักษรที่อนุญาต');
ok(lenOk, 'คำที่เติมไม่เกิน 8 ตัวอักษร');
ok(detOk, 'ผลเหมือนเดิมทุกครั้งกับข้อความเดิม');
ok(L.complete('', 8, 0.2) === '', 'ข้อความว่างไม่เติมอะไร');
ok(L.complete('ก', 8, 1.01) === '', 'เกณฑ์ความมั่นใจสูงเกินไปจะไม่เติม (ไม่เดา)');

// 5) ไม่มีน้ำหนัก (เช่น ไฟล์หาย) ต้องไม่พัง และตอบว่าไม่พร้อม
const none = sandbox(false);
ok(none.MimCharLM.ready() === false, 'ไม่มีน้ำหนัก: ready เป็น false');
ok(none.MimCharLM.complete('มิ้ม', 8, 0.2) === '', 'ไม่มีน้ำหนัก: ไม่เติมและไม่พัง');

// 6) โค้ดต้องไม่เรียกเครือข่าย
const src = fs.readFileSync(INFER, 'utf8');
ok(!/fetch\(|XMLHttpRequest|WebSocket|sendBeacon|importScripts|import\(/.test(src), 'โค้ดไม่มีการเรียกเครือข่าย');

// 7) ความเร็ว: 200 ครั้งต้องเสร็จภายในเวลาที่กำหนด (ตรวจแบบหยาบ บนเครื่องทดสอบ)
const t0 = Date.now();
for (let i = 0; i < 200; i++) L.complete(samples[i % samples.length], 8, 0.2);
const ms = Date.now() - t0;
ok(ms < 3000, 'เติมคำ 200 ครั้งใช้เวลา ' + ms + ' ms (งบ 3000 ms)');

console.log('\nผ่าน ' + pass + ' ไม่ผ่าน ' + fail);
process.exit(fail ? 1 : 0);
