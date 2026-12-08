// มิ้ม | เทสต์คู่คำผิด-คำถูกของตัวสะกดคำ (node, ไม่ใช้เครือข่าย)
// ตรวจ: ไฟล์ข้อมูลโหลดได้และมีคู่, คู่ที่ใช้แก้ได้โดยไม่ต้องผ่านเกณฑ์ความถี่,
//       คำที่รู้จักแล้วไม่ถูกแก้ด้วยคู่, คู่กำกวมที่กรองออกแล้วไม่ถูกแก้ (ก้อ -> ก็),
//       และไม่มีคู่ที่แก้เป็นตัวเองหรือว่างเปล่า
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
  'mim/data/spell-pairs-th.js',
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
const P = sb.NINO_SPELL_PAIRS;

console.log('== มิ้ม: คู่คำผิด-คำถูกของตัวสะกดคำ');
ok(P && typeof P === 'object', 'ไฟล์ข้อมูลโหลดได้เป็นอ็อบเจกต์');
const keys = Object.keys(P || {});
ok(keys.length >= 700, 'มีคู่อย่างน้อย 700 คู่ (ได้ ' + keys.length + ')');
ok(keys.every(k => k && P[k] && k !== P[k]), 'ทุกคู่มีคำผิดและคำถูกต่างกันและไม่ว่าง');
ok(!Object.prototype.hasOwnProperty.call(P, 'ก้อ'), 'คู่กำกวม ก้อ -> ก็ ถูกกรองออก');

const lex = new N.Lexicon(['ความรู้', 'แอปพลิเคชัน']);
const sp = new N.Speller(lex);
const fix = sp.correct('กระทั้ง');
ok(fix && fix.to === 'กระทั่ง' && fix.conf === 1, 'คู่ที่รู้จักแน่นอนถูกแก้ด้วยความมั่นใจ 1: ' + JSON.stringify(fix));
ok(sp.correct('ก้อ') === null, 'คำกำกวม ก้อ ไม่ถูกแก้');

const lex2 = new N.Lexicon(['กระทั้ง']);
ok(new N.Speller(lex2).correct('กระทั้ง') === null, 'คำที่รู้จักในคลังแล้วไม่ถูกแก้ด้วยคู่');

ok(keys.every(k => sp.correct(k) && sp.correct(k).to === P[k]), 'ทุกคู่แก้ได้ตรงกับคำถูกที่กำหนด');

console.log('');
console.log('ผ่าน ' + pass + ' ไม่ผ่าน ' + fail);
process.exit(fail ? 1 : 0);
