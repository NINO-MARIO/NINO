// มิ้ม | เทสต์สมองของแถบคำแนะนำ (NINO.Suggest, node, ไม่ใช้เครือข่าย)
// ตรวจ: สะกดผิดชัดเจนเสนอแก้ (ไม่แก้คำที่ถูก), คู่คำถัดไป, ตัวอักษรต่อจากโมเดล,
//       ข้อความว่างไม่เสนอ, และตัวกรองคำที่รู้จักไม่ให้แก้คำจริง
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..', '..');
const FILES = [
  'mim/engine/00-core.js', 'mim/engine/10-text.js', 'mim/engine/12-romanize.js',
  'mim/engine/35-lexicon.js', 'mim/engine/55-spell.js', 'mim/engine/56-nextword.js',
  'mim/engine/58-suggest.js', 'mim/data/spell-pairs-th.js', 'mim/data/known-words-th.js',
  'mim/data/pack-th.js', 'mim/charlm-weights.js', 'mim/charlm-infer.js',
  'mim/clustlm-weights.js', 'mim/clustlm-infer.js', 'mim/ngramlm-weights.js', 'mim/ngramlm-infer.js',
];

let pass = 0, fail = 0;
function ok(cond, name) {
  if (cond) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name); }
}

const sb = { console, atob: globalThis.atob };
sb.window = sb; sb.globalThis = sb;
vm.createContext(sb);
for (const f of FILES) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), sb, { filename: f });
const S = sb.NINO.Suggest;

console.log('== มิ้ม: สมองของแถบคำแนะนำ');
ok(S && S.available() === true, 'โมเดลพร้อมใช้งาน');
ok(S.decide('') === null, 'ข้อความว่างไม่เสนอ');

const fix = S.decide('กระทั้ง ');
ok(fix && fix.label === 'สะกดเป็น: กระทั่ง' && fix.action.type === 'replace', 'สะกดผิดที่รู้จักแน่นอนถูกเสนอแก้: ' + JSON.stringify(fix));

const realWord = S.decide('เปิด ');
ok(!realWord || realWord.action.type !== 'replace', 'คำจริง เปิด ไม่ถูกเสนอให้แก้');

const dict = S.decide('ความรู้ ');
ok(dict === null || dict.label.startsWith('ต่อด้วย: '), 'หลังเว้นวรรคเสนอได้เฉพาะคำถัดไป');

for (const punctuation of ['ภาษาไทย , ', 'ภาษาไทย ! ', 'ภาษาไทย … ', 'ภาษาไทย 🙂 ']) {
  ok(S.decide(punctuation) === null,
    'ไม่เสนอคำถัดไปเมื่อโทเค็นท้ายเป็นเครื่องหมาย/สัญลักษณ์: ' + JSON.stringify(punctuation));
}

const chars = S.decide('ความรู้');
ok(chars && chars.label.startsWith('แนะนำ: ') && chars.action.type === 'append', 'ยังไม่เว้นวรรคเสนอตัวอักษรต่อ: ' + (chars && chars.label));

const emoji = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/u;
ok(['สวัส', 'ประเทศ', 'ค'].every(t => { const d = S.decide(t); return !d || !emoji.test(d.label); }), 'คำแนะนำไม่มีอิโมจิ');

console.log('');
console.log('ผ่าน ' + pass + ' ไม่ผ่าน ' + fail);
process.exit(fail ? 1 : 0);
