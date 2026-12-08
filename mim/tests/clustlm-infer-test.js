// มิ้ม | เทสต์โมเดลระดับกลุ่มอักขระใน JS (node, ไม่ใช้เครือข่าย)
// เทียบกับ Python ที่บันทึกไว้ใน fixtures/clustlm-expected.json: กฎการแบ่งกลุ่ม ความน่าจะเป็นทีละกลุ่ม และ bits/char
// ค่าพื้นฐานที่วัดได้ (ห้ามแย่ลง): bits/char บนชุดตรวจของ Python = 3.190 (ชุดเดียวกับโมเดลตัวอักษร 3.694)
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const TESTS = path.join(__dirname);
const WEIGHTS = path.join(TESTS, '..', 'clustlm-weights.js');
const INFER = path.join(TESTS, '..', 'clustlm-infer.js');
const EXPECTED = path.join(TESTS, 'fixtures', 'clustlm-expected.json');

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

console.log('== มิ้ม: โมเดลระดับกลุ่มอักขระ (JS เทียบ Python)');
const fx = JSON.parse(fs.readFileSync(EXPECTED, 'utf8'));
const sb = sandbox(true);
const L = sb.MimClustLM;

ok(L.ready() === true, 'น้ำหนักโหลดได้');

// 1) กฎการแบ่งกลุ่มตรงกับ Python ทุกกลุ่ม
const jsUnits = L.clusters(fx.sample);
ok(jsUnits.length === fx.clusters.length && jsUnits.every((u, i) => u === fx.clusters[i]),
   'การแบ่งกลุ่มตรงกับ Python (' + jsUnits.length + ' กลุ่ม)');

// 2) ความน่าจะเป็นทีละกลุ่มตรงกับ Python
let maxDiff = 0;
for (const r of fx.rows) {
  const p = L.probOf(r.ctx, r.next);
  if (p === null) { maxDiff = Infinity; break; }
  maxDiff = Math.max(maxDiff, Math.abs(p - r.p_next));
}
ok(maxDiff < 1e-9, 'ความน่าจะเป็นตรงกับ Python ทุกกลุ่ม (ต่างสูงสุด ' + maxDiff.toExponential(2) + ')');

// 3) bits/char ของประโยคตัวอย่างตรงกับ Python
const chars = Array.from(fx.sample).length;
const jsBits = L.bitsOf(fx.sample) / chars;
ok(Math.abs(jsBits - fx.bits_per_char) < 1e-6, 'bits/char ตรงกับ Python (' + jsBits.toFixed(6) + ' เทียบ ' + fx.bits_per_char.toFixed(6) + ')');

// 4) ตัวกรองอักษร
ok(L.allowedText('ก่ 2 abc') && !L.allowedText('😀') && !L.allowedText('★'), 'ตัวกรองกันอิโมจิและสัญลักษณ์');

// 5) การเติมคำ: ไม่เกินเพดาน มีแต่อักษรที่อนุญาต และซ้ำได้
const samples = ['มิ้มตอบจาก', 'ความรู้ที่', 'ทดสอบ', 'สวัสดี', 'NINO มิ้ม '];
let lenOk = true, allowedOk = true, detOk = true;
for (const s of samples) {
  const a = L.complete(s, 8, 0.1);
  const b = L.complete(s, 8, 0.1);
  if (a !== b) detOk = false;
  if (Array.from(a).length > 8) lenOk = false;
  if (!L.allowedText(a)) allowedOk = false;
}
ok(lenOk, 'คำที่เติมไม่เกิน 8 ตัวอักษร');
ok(allowedOk, 'คำที่เติมมีแต่อักษรที่อนุญาต');
ok(detOk, 'ผลเหมือนเดิมทุกครั้งกับข้อความเดิม');
ok(L.complete('', 8, 0.1) === '', 'ข้อความว่างไม่เติมอะไร');
ok(L.complete('ก', 8, 1.01) === '', 'เกณฑ์ความมั่นใจสูงเกินไปจะไม่เติม (ไม่เดา)');

// 6) ไม่มีน้ำหนักแล้วไม่พัง
const none = sandbox(false);
ok(none.MimClustLM.ready() === false, 'ไม่มีน้ำหนัก: ready เป็น false');
ok(none.MimClustLM.complete('มิ้ม', 8, 0.1) === '', 'ไม่มีน้ำหนัก: ไม่เติมและไม่พัง');

// 7) โค้ดต้องไม่เรียกเครือข่าย
const src = fs.readFileSync(INFER, 'utf8');
ok(!/fetch\(|XMLHttpRequest|WebSocket|sendBeacon|importScripts|import\(/.test(src), 'โค้ดไม่มีการเรียกเครือข่าย');

// 8) ความเร็ว: 200 ครั้งต้องเสร็จภายในงบ (ตรวจแบบหยาบ)
const t0 = Date.now();
for (let i = 0; i < 200; i++) L.complete(samples[i % samples.length], 8, 0.1);
const ms = Date.now() - t0;
ok(ms < 5000, 'เติมคำ 200 ครั้งใช้เวลา ' + ms + ' ms (งบ 5000 ms)');

console.log('\nผ่าน ' + pass + ' ไม่ผ่าน ' + fail);
process.exit(fail ? 1 : 0);
