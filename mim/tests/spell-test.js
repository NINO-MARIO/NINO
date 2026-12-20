// มิ้ม | เทสต์ตัวสะกดคำ (node, ไม่ใช้เครือข่าย, สุ่มด้วย seed คงที่)
// ตรวจ: ระยะการแก้ไขหนึ่งครั้ง, คำที่รู้จักไม่ถูกแก้, ไม่เดาเมื่อผู้สมัครเสมอ,
//       การแก้คำพิมพ์ผิดสังเคราะห์ (recall), และการแก้ผิดต้องเป็นศูนย์ (precision)
// หมายเหตุ: ชุดผิดนี้สังเคราะห์จากคำในคลัง ไม่ใช่คำผิดจริงของผู้ใช้
//   ค่าพื้นฐานที่วัดได้ (ห้ามลดลง): recall >= 0.85, ตอบผิด = 0, คำที่รู้จักถูกแก้ = 0
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..', '..');
const FILES = [
  'mim/engine/00-core.js',
  'mim/engine/10-text.js',
  'mim/engine/12-romanize.js',
  'mim/engine/35-lexicon.js',
  'mim/engine/55-spell.js',
];

let pass = 0, fail = 0;
function ok(cond, name) {
  if (cond) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name); }
}

const sb = { console };
sb.globalThis = sb;
vm.createContext(sb);
for (const f of FILES) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), sb, { filename: f });
const N = sb.NINO;

console.log('== มิ้ม: ตัวสะกดคำ');
const words = [...new Set(Array.isArray(N.BASE_WORDS) ? N.BASE_WORDS : String(N.BASE_WORDS).split(/\s+/).filter(Boolean))];
const lex = new N.Lexicon(words);
const sp = new N.Speller(lex);
const within = N.spellWithin1;

// 1) ระยะการแก้ไขหนึ่งครั้ง
ok(within(Array.from('ความรู้'), Array.from('ความรู้')), 'เท่ากันถือว่าอยู่ในระยะ 1');
ok(within(Array.from('ความรู'), Array.from('ความรู้')), 'ขาดหนึ่งตัวอยู่ในระยะ 1');
ok(within(Array.from('ความรู้ที'), Array.from('ความรู้ที่')), 'ต่างกันหนึ่งตัวอักษรอยู่ในระยะ 1');
ok(within(Array.from('กขคง'), Array.from('กขงค')), 'สลับตัวติดกันอยู่ในระยะ 1');
ok(!within(Array.from('กขคง'), Array.from('งคขก')), 'ห่างมากเกินหนึ่งการแก้ไขถูกปฏิเสธ');
ok(!within(Array.from('กข'), Array.from('กขคง')), 'ต่างความยาวเกินหนึ่งถูกปฏิเสธ');

// 1.1) ระยะสะกดต้องนับเป็น grapheme ไม่ใช่ code point
ok(N.spellGraphemes('ก่้').length === 1, 'พยัญชนะและเครื่องหมายกำกับรวมเป็นหนึ่ง grapheme');
ok(within('ก่้', 'ก'), 'หลาย combining marks ใน grapheme เดียวไม่ถูกนับเป็นหลายการแก้ไข');
ok(within('ก่า', 'กา'), 'ความต่างของเครื่องหมายใน grapheme เดียวเป็นหนึ่งการแก้ไข');
ok(N.spellGraphemes('ภาษาไทย').join('|') === 'ภ|า|ษ|า|ไ|ท|ย',
  'การแบ่ง grapheme รักษาขอบเขต Unicode ของข้อความไทย');


// 2) คำที่รู้จักแล้วไม่ถูกแก้ และคำสั้นไม่แก้
let knownFalse = 0;
for (const w of words) if (sp.correct(w)) knownFalse++;
ok(knownFalse === 0, 'คำที่รู้จักแล้วไม่ถูกแก้ (ผิด ' + knownFalse + ')');
ok(sp.correct('กิน') === null, 'คำสั้นกว่า 4 ตัวอักษรไม่ถูกแก้');

// 3) ไม่เดาเมื่อผู้สมัครเสมอกัน
const tieLex = new N.Lexicon(['กลาง', 'กลาย']);
const tieSp = new N.Speller(tieLex);
ok(tieSp.correct('กลางย') === null, 'ผู้สมัครที่เสมอกันไม่ถูกเดา');
const tieA = new N.Lexicon(['ตาวัน', 'ตาวัก']);
ok(new N.Speller(tieA).correct('ตาวัา') === null, 'ผู้สมัครสองคำที่ห่างเท่ากันไม่ถูกเดา');

// 4) การแก้คำพิมพ์ผิดสังเคราะห์ (seed คงที่)
// วัด recall เฉพาะกรณีที่นโยบายอนุญาตให้แก้:
// - คำผิดยังยาวถึง MIN_LEN (คำสั้นกว่านี้ต้อง abstain ตามข้อ 2)
// - ไม่มีผู้สมัครอันดับหนึ่งที่ความถี่เสมอกัน (กรณีนี้ต้อง abstain ตามข้อ 3)
// กรณีที่ตัดออกนับแยก ไม่ถูกนับเป็นความล้มเหลวของการเสนอแก้
let seed = 7;
const rnd = n => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
const C = N.spellGraphemes('กขคงจชดตทนบปพมยรลวสหอฮ');
let generated = 0, tot = 0, hit = 0, none = 0, wrong = 0;
let shortSkipped = 0, ambiguousSkipped = 0;
let noCandidate = 0, lowConfidence = 0;
const missedExamples = [];
for (const w of words) {
  const a = N.spellGraphemes(w);
  if (Array.from(w).length < N.SPELL_MIN_LEN) continue;
  for (let k = 0; k < 3; k++) {
    const b = a.slice();
    const op = rnd(3), i = rnd(b.length);
    if (op === 0) b.splice(i, 1);
    else if (op === 1) b.splice(i, 0, C[rnd(C.length)]);
    else b[i] = C[rnd(C.length)];
    const typo = b.join('');
    if (lex.freq.has(typo)) continue;
    generated++;
    if (Array.from(typo).length < N.SPELL_MIN_LEN) {
      shortSkipped++;
      continue;
    }
    const candidates = [...lex.freq]
      .filter(([candidate]) => Array.from(candidate).length >= N.SPELL_MIN_LEN && within(typo, candidate))
      .sort((x, y) => y[1] - x[1]);
    if (candidates.length > 1 && candidates[0][1] === candidates[1][1]) {
      ambiguousSkipped++;
      continue;
    }
    tot++;
    const c = sp.correct(typo);
    if (!c) {
      none++;
      if (!candidates.length) noCandidate++;
      else {
        const sum = candidates.reduce((n, x) => n + x[1], 0);
        if (candidates[0][1] / sum < N.SPELL_MIN_CONF) lowConfidence++;
      }
      if (missedExamples.length < 12) missedExamples.push({
        typo, expected: w,
        candidates: candidates.slice(0, 4).map(x => x[0] + ':' + x[1])
      });
    } else if (c.to === w) hit++;
    else wrong++;
  }
}
const recall = tot ? hit / tot : 0;
const answered = hit + wrong;
console.log('  info synthetic cases: generated=' + generated + ', eligible=' + tot +
  ', skipped short=' + shortSkipped + ', skipped ambiguous=' + ambiguousSkipped);
console.log('  info eligible misses: no candidate=' + noCandidate + ', low confidence=' + lowConfidence);
console.log('  info eligible missed examples: ' + JSON.stringify(missedExamples));
ok(tot >= 200, 'มีกรณีทดสอบที่เข้าเกณฑ์อย่างน้อย 200 เคส (' + tot + ')');
ok(recall >= 0.85, 'recall ในกรณีที่ควรเสนอแก้ >= 0.85 (' + recall.toFixed(3) +
  ' ถูก ' + hit + '/' + tot + ' ไม่เสนอ ' + none + ')');
ok(wrong === 0, 'แก้ผิดต้องเป็นศูนย์ (ผิด ' + wrong + ' จาก ' + answered + ' ที่เสนอ)');

// 5) ตำแหน่งในข้อความ และข้อความว่าง
const sugg = sp.suggest('ความรูที่ดี');
ok(sugg.length === 1 && sugg[0].to === 'ความรู้' && sugg[0].start === 0, 'ข้อเสนอชี้ตำแหน่งถูกต้อง');
ok(sp.suggest('ประเทศไทยมีกี่จังหวัด').length === 0, 'ประโยคที่ถูกต้องไม่มีข้อเสนอ');
ok(sp.suggest('').length === 0, 'ข้อความว่างไม่มีข้อเสนอ');

console.log('\nผ่าน ' + pass + ' ไม่ผ่าน ' + fail);
process.exit(fail ? 1 : 0);
