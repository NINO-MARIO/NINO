// มิ้ม | เทสต์โมเดลใหญ่ (int8) และส่วนผสมกับโมเดลเดิม (node, ไม่ใช้เครือข่าย)
// เทียบกับ Python (research/llm/export_big.py) ที่บันทึกไว้ใน fixtures/transformer-big-fixture.json:
//   1) ความน่าจะเป็นตัวถัดไปของโมเดลใหญ่ตรงกับ Python ทุกบริบทที่บันทึก
//   2) ส่วนผสม = 0.5*ใหญ่ + 0.5*เดิม และรวมเป็น 1
//   3) bits/char บนชิ้นทดสอบ 40 ชิ้นตรงกับ Python (ตามบริบทไม่เกิน 48 ตัวอักษร)
//   4) โมเดลใหญ่ตอบภายในเวลาที่พิมพ์สดได้
// ค่าที่ Python วัดได้บน int8 (40 ชิ้นแรก) ถูกบันทึกเป็น chunks_bits ในไฟล์ fixture
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const MIM = path.join(__dirname, '..');
const FIXTURE = path.join(__dirname, 'fixtures', 'transformer-big-fixture.json');

let pass = 0, fail = 0;
function ok(cond, name) {
  if (cond) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name); }
}

const FILES = [
  'transformer-weights.js', 'transformer-big-weights.js', 'transformer-infer.js',
];

function sandbox(files) {
  const sb = { console, atob, Math, Float64Array, Int8Array, Uint8Array, Map, performance: { now: () => Date.now() } };
  sb.window = sb;
  vm.createContext(sb);
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(MIM, f), 'utf8'), sb, { filename: f });
  return sb;
}

const fx = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));
const S = sandbox(FILES);
const T = S.MimTransformerLM;

console.log('== มิ้ม: โมเดลใหญ่และส่วนผสม (JS เทียบ Python)');

ok(T.bigReady() === true, 'โมเดลใหญ่โหลดได้และคำศัพท์ตรงกับโมเดลเดิม');

let worst = 0;
for (const c of fx.context_probs) {
  const p = T.bigProbs(c.hist);
  if (!p || p.length !== c.p.length) { worst = Infinity; break; }
  for (let t = 0; t < p.length; t++) worst = Math.max(worst, Math.abs(p[t] - c.p[t]));
}
ok(worst < 1e-6, 'ความน่าจะเป็นโมเดลใหญ่ตรงกับ Python ทุกบริบท (ต่างสูงสุด ' + worst.toExponential(2) + ')');

const c0 = fx.context_probs[1].hist;
const big0 = T.bigProbs(c0), base0 = T.probs(c0), mix0 = T.mixProbs(c0, 0.5);
let mixErr = 0, sum = 0;
for (let t = 0; t < mix0.length; t++) {
  mixErr = Math.max(mixErr, Math.abs(mix0[t] - (0.5 * big0[t] + 0.5 * base0[t])));
  sum += mix0[t];
}
ok(mixErr < 1e-12, 'ส่วนผสม = 0.5*ใหญ่ + 0.5*เดิม');
ok(Math.abs(sum - 1) < 1e-9, 'ส่วนผสมรวมเป็น 1');

// bits/char บนชิ้นทดสอบ: ทุกตำแหน่งใช้บริบทเฉพาะในชิ้นนั้น (ไม่เกิน 48 ตัวอักษร) ตรงกับ Python
let bitsSum = 0, n = 0;
for (const chunk of fx.chunks) {
  for (let t = 0; t + 1 < chunk.length; t++) {
    const p = T.bigProbs(chunk.slice(0, t + 1));
    bitsSum += -Math.log2(p[chunk[t + 1]]);
    n++;
  }
}
const jsBits = bitsSum / n;
ok(Math.abs(jsBits - fx.chunks_bits) < 1e-3,
  'bits/char บนชิ้นทดสอบ 40 ชิ้นตรงกับ Python (JS ' + jsBits.toFixed(4) + ' | Python ' + fx.chunks_bits.toFixed(4) + ')');

const t0 = Date.now();
for (let i = 0; i < 20; i++) T.mixProbs(fx.context_probs[3].hist, 0.5);
const per = (Date.now() - t0) / 20;
ok(per < 100, 'ส่วนผสมหนึ่งตำแหน่งใช้เวลาไม่ถึง 100 มิลลิวินาที (' + per.toFixed(1) + ' ms)');

console.log('\nผ่าน ' + pass + ' ไม่ผ่าน ' + fail);
if (fail) process.exit(1);
