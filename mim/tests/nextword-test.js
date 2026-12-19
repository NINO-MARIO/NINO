// มิ้ม | เทสต์ตัวเดาคำถัดไป (node, ไม่ใช้เครือข่าย)
// แบ่งชุดความรู้เริ่มต้นเป็นฝึก 4 ส่วน ทดสอบ 1 ส่วน (i % 5 === 0) วัด top-3 ของคำถัดไป
// ค่าพื้นฐานของ next() (มี fallback unigram): top-3 >= 0.24 (วัดได้ 0.247)
// วัด predict() แยกด้วย เพราะ UI ใช้ bigram-only predict() ไม่ใช่ next() ที่มี fallback
// หมายเหตุ: ข้อมูลเล็ก (154 คู่คำ ทดสอบ) ค่าความคลาดเคลื่อนสูง ต้องวัดใหม่เมื่อมีข้อมูลมากขึ้น
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..', '..');
const FILES = ['mim/engine/00-core.js', 'mim/engine/10-text.js', 'mim/engine/12-romanize.js',
  'mim/engine/35-lexicon.js', 'mim/data/pack-th.js', 'mim/engine/56-nextword.js'];

let pass = 0, fail = 0;
function ok(cond, name) {
  if (cond) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name); }
}

const sb = { console };
sb.window = sb;
sb.globalThis = sb;
vm.createContext(sb);
for (const f of FILES) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), sb, { filename: f });
const N = sb.NINO;
const entries = (sb.NINO_PACK_TH || sb.window.NINO_PACK_TH).entries;

console.log('== มิ้ม: ตัวเดาคำถัดไป');
const words = [...new Set(Array.isArray(N.BASE_WORDS) ? N.BASE_WORDS : String(N.BASE_WORDS).split(/\s+/).filter(Boolean))];
const lex = new N.Lexicon(words);
const train = entries.filter((_, i) => i % 5 !== 0);
const test = entries.filter((_, i) => i % 5 === 0);
const nw = new N.NextWord();
nw.trainLines(lex, train.flat());

ok(nw.pairs > 500, 'ข้อมูลฝึกมีคู่คำมากพอ (' + nw.pairs + ')');
ok(nw.predict('ไม่มีคำนี้เลยในข้อมูลฝึก', 3).length === 0, 'คำที่ไม่เคยเห็นไม่มี bigram');
ok(nw.next('ไม่มีคำนี้เลยในข้อมูลฝึก', 3).length === 3, 'ไม่มี bigram ถอยไปใช้คำที่พบบ่อย 3 คำ');

let pairs = 0, hit = 0, predictCovered = 0, predictHit = 0;
for (const e of test) for (const line of e) {
  const toks = lex.segment(line).map(t => t.w);
  for (let i = 1; i < toks.length; i++) {
    pairs++;
    if (nw.next(toks[i - 1], 3).includes(toks[i])) hit++;
    const predicted = nw.predict(toks[i - 1], 3);
    if (predicted.length) {
      predictCovered++;
      if (predicted.includes(toks[i])) predictHit++;
    }
  }
}
const top3 = hit / pairs;
const predictTop3 = predictHit / pairs;
const predictCoverage = predictCovered / pairs;
ok(pairs >= 100, 'ชุดทดสอบมีคู่คำอย่างน้อย 100 (' + pairs + ')');
ok(top3 >= 0.24, 'top-3 แบบ next() >= 0.24 (' + top3.toFixed(3) + ' ถูก ' + hit + '/' + pairs + ')');
ok(predictCovered > 0, 'predict() มี bigram ครอบคลุมบางส่วน (' + predictCovered + '/' + pairs + ')');
ok(predictHit <= predictCovered, 'predict() hit ไม่เกินจำนวนคู่ที่มีคำแนะนำ');
console.log('  info predict() top-3 แบบไม่ใช้ fallback: ' + predictTop3.toFixed(3) +
  ' (' + predictHit + '/' + pairs + '), coverage: ' + predictCoverage.toFixed(3) +
  ' (' + predictCovered + '/' + pairs + ')');

console.log('\nผ่าน ' + pass + ' ไม่ผ่าน ' + fail);
process.exit(fail ? 1 : 0);
