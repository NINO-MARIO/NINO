// มิ้ม | เทสต์ Transformer ตัวอักษรและส่วนผสม (node, ไม่ใช้เครือข่าย)
// เทียบกับ Python ที่บันทึกไว้ใน fixtures/transformer-expected.json (น้ำหนัก int8 ที่ส่งจริง):
//   1) ความน่าจะเป็นตัวถัดไปตรงกับ Python ทุกแถวที่บันทึก
//   2) การเติมคำต่อจากส่วนผสมตรงกับ Python ทุกกรณี
//   3) ดัชนีอักษรของ Transformer กับ n-gram ตรงกันทุกตัว (ไม่งั้นการผสมผิดความหมาย)
//   4) ไม่เสนออิโมจิ, ข้อความว่างไม่มีคำแนะนำ, ไม่มีน้ำหนักแล้วไม่พัง
//   5) เวลาทำงานพอสำหรับพิมพ์สด
// ค่าที่วัดได้ใน Python (ห้ามแย่ลง): bits/char ของ int8 = 3.502, ของส่วนผสม (MIX_A=0.4) บนชุดตรวจ = 3.057
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const MIM = path.join(__dirname, '..');
const FIXTURE = path.join(__dirname, 'fixtures', 'transformer-expected.json');

let pass = 0, fail = 0;
function ok(cond, name) {
  if (cond) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name); }
}

const FILES = [
  'ngramlm-weights.js', 'ngramlm-infer.js',
  'transformer-weights.js', 'transformer-infer.js',
  'mixlm-infer.js',
];

function sandbox(files) {
  const sb = { console, atob };
  sb.window = sb;
  vm.createContext(sb);
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(MIM, f), 'utf8'), sb, { filename: f });
  return sb;
}

const fx = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));
const S = sandbox(FILES);
const T = S.MimTransformerLM, N = S.MimNgramLM, X = S.MimMixLM;

console.log('== มิ้ม: Transformer ตัวอักษรและส่วนผสม (JS เทียบ Python)');
ok(T.ready() === true, 'น้ำหนัก Transformer โหลดได้');
ok(N.ready() === true, 'น้ำหนัก n-gram โหลดได้');
ok(X.ready() === true, 'ส่วนผสมพร้อมใช้ (ดัชนีอักษรของสองโมเดลตรงกัน)');
ok(X.weight === fx.mix_a, 'น้ำหนักส่วนผสมตรงกับ Python (' + fx.mix_a + ')');

// 1) ความน่าจะเป็นทีละตำแหน่ง
let maxErr = 0;
for (const r of fx.tr_rows) {
  const p = T.probs(r.hist);
  maxErr = Math.max(maxErr, Math.abs(p[r.next] - r.p));
}
ok(maxErr < 1e-9, 'ความน่าจะเป็นตัวถัดไปตรงกับ Python ทุกแถว (ผิดพลาดสูงสุด ' + maxErr.toExponential(2) + ')');

// ความน่าจะเป็นรวมเป็น 1 และไม่ติดลบ (ตรวจว่า softmax ถูกต้อง)
const p0 = T.probs(T.encode('ความรู้'));
let s0 = 0, neg = false;
for (const v of p0) { s0 += v; if (v < 0) neg = true; }
ok(Math.abs(s0 - 1) < 1e-9 && !neg, 'การกระจายตัวอักษรรวมเป็น 1 และไม่ติดลบ');

// 2) การเติมคำต่อจากส่วนผสมตรงกับ Python
const outs = fx.mix_completions.map(c => ({ want: c.out, got: X.complete(c.text, 8, fx.mix_th) }));
ok(outs.every(o => o.want === o.got), 'การเติมคำต่อจากส่วนผสมตรงกับ Python ทุกกรณี: ' + outs.map(o => JSON.stringify(o.got)).join(', '));

// 3) ดัชนีอักษรตรงกันทุกตัว
const ia = T.itos(), ib = S.MIM_NGRAM_WEIGHTS.itos;
ok(ia.length === ib.length && ia.every((c, i) => c === ib[i]), 'ดัชนีอักษรของ Transformer กับ n-gram ตรงกันทุกตัว');

// 4) ไม่เสนออิโมจิและสัญลักษณ์ต้องห้าม ข้อความว่างไม่มีคำแนะนำ
const bad = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/u;
const samples = ['ความรู้', 'สวัส', 'ประเทศ', 'ค', 'ที่', 'ม', 'ร', 'ก'].map(t => X.complete(t, 8, 0.0));
ok(samples.every(s => !bad.test(s)), 'ผลเติมคำจากส่วนผสมไม่มีอิโมจิ');
ok(X.complete('', 8, 0.1) === '' && X.complete(null, 8, 0.1) === '', 'ข้อความว่างไม่มีคำแนะนำ');

// ไม่มีน้ำหนัก Transformer ต้องคืนค่าว่างโดยไม่พัง
const S2 = sandbox(['ngramlm-weights.js', 'ngramlm-infer.js', 'transformer-infer.js', 'mixlm-infer.js']);
ok(S2.MimMixLM.ready() === false && S2.MimMixLM.complete('ความรู้', 8, 0.1) === '', 'ไม่มีน้ำหนัก Transformer ส่วนผสมคืนค่าว่างโดยไม่พัง');

// 5) เวลาทำงานพอสำหรับพิมพ์สด
const t0 = Date.now();
for (let i = 0; i < 200; i++) X.complete('ความรู้ของมิ้มคือ', 8, 0.1);
const ms = Date.now() - t0;
ok(ms < 3000, 'เติมคำจากส่วนผสม 200 ครั้งใช้เวลา ' + ms + ' ms (งบ 3000 ms)');

// บริบทยาวเต็มหน้าต่าง (ข้อความ 64 ตัวอักษร เหมือนการพิมพ์จริงในแถบคำแนะนำ) ต้องไม่ช้าเกินงบ
const longCtx = fx.mix_completions.length ? 'ความรู้ของมิ้มคือการเรียนรู้จากสิ่งที่ผู้ใช้สอนไว้ในห้องเรียนทุกวัน' : '';
const t1 = Date.now();
for (let i = 0; i < 100; i++) X.complete(longCtx, 8, 0.1);
const ms2 = Date.now() - t1;
ok(ms2 < 6000, 'เติมคำจากส่วนผสมบริบทยาว 100 ครั้งใช้เวลา ' + ms2 + ' ms (งบ 6000 ms, ประมาณ ' + (ms2 / 100).toFixed(1) + ' ms ต่อครั้ง)');

// การสุ่มทีละตัวอักษร: ผลซ้ำได้เมื่อตัวสุ่มเหมือนเดิม ทุกตัวอยู่ในคลัง และหยุดตามเงื่อนไข
(function () {
  const run = (seed) => { let s = seed; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; let out = ''; for (const c of T.sample('มิ้ม', { maxChars: 40, temp: 0.7, rand: rnd })) out += c; return out; };
  const a = run(11), b = run(11), c = run(12);
  ok(a === b, 'สุ่มด้วยตัวสุ่มเดิมได้ผลเดิม');
  ok(a.length <= 40, 'ไม่เกินจำนวนตัวอักษรที่กำหนด (' + a.length + ')');
  const vocab = new Set(T.itos());
  ok(Array.from(a).every(ch => vocab.has(ch)), 'ทุกตัวอักษรที่สุ่มอยู่ในคลังของโมเดล');
  ok(!/[\n]/.test(a) && a.indexOf('<') < 0, 'ไม่ปล่อยบรรทัดใหม่หรือโทเค็นพิเศษออกมา');
  ok(a !== c || a.length === 0, 'ตัวสุ่มต่างกันให้ผลต่างกันได้');
})();

console.log('');
console.log('ผ่าน ' + pass + ' ไม่ผ่าน ' + fail);
process.exit(fail ? 1 : 0);
