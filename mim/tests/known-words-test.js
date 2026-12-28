// มิ้ม | เทสต์ตัวกรองคำที่รู้จัก (Bloom จาก words_th, node, ไม่ใช้เครือข่าย)
// ตรวจ: ไม่มีผลลบลวง (คำจริงทุกคำถูกพบ), ผลบวกลวงบนสตริงสุ่มไม่เกิน 4 เปอร์เซ็นต์,
//       คำจริงที่ตัวสะกดคำเคยแก้ผิดไม่ถูกแก้แล้ว, คำผิดยังถูกมองว่าไม่รู้จัก
// ค่าที่วัดได้ (ห้ามแย่ลง): ผลบวกลวงสุ่ม 3.03 เปอร์เซ็นต์, ผลลบลวง 0
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..', '..');
const WORDS = process.env.NINO_WORDS_TH || path.join(ROOT, 'third_party', 'pythainlp-words', 'words_th.txt');

let pass = 0, fail = 0;
function ok(cond, name) {
  if (cond) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name); }
}

const sb = { console, atob: globalThis.atob };
sb.globalThis = sb;
vm.createContext(sb);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'mim/data/known-words-th.js'), 'utf8'), sb);
const K = sb.NINO_KNOWN_WORDS;

console.log('== มิ้ม: ตัวกรองคำที่รู้จัก');
ok(K && typeof K.has === 'function', 'ตัวกรองโหลดได้');

const FIXED = ['ประเทศ', 'ภาษา', 'คน', 'น้ำ', 'ทะเล', 'ความรู้', 'โรงเรียน', 'มหาวิทยาลัย', 'คอมพิวเตอร์', 'อินเทอร์เน็ต', 'ผู้ใหญ่', 'นอน', 'ชั่วโมง', 'ดวงจันทร์', 'ดาวเคราะห์', 'ตอบ', 'คำถาม', 'สวัสดี', 'ขอบคุณ', 'ยินดี'];
let fixedMiss = FIXED.filter(w => !K.has(w));
ok(fixedMiss.length === 0, 'คำจริง 20 คำที่กำหนดไว้ตายตัวถูกพบทั้งหมด (พลาด: ' + fixedMiss.join(' ') + ')');

if (fs.existsSync(WORDS)) {
  const words = fs.readFileSync(WORDS, 'utf8').split('\n').map(x => x.trim().split('\t')[0]).filter(Boolean);
  let miss = 0;
  for (const w of words) if (!K.has(w)) miss++;
  ok(miss === 0, 'ไม่มีผลลบลวง: คำจริงทั้ง ' + words.length + ' คำถูกพบ (พลาด ' + miss + ')');
} else {
  console.log('  skip ไม่พบ words_th.txt (ตั้ง NINO_WORDS_TH เพื่อรันการตรวจผลลบลวงเต็มชุด)');
}

ok(['เปิด', 'ปัญหา', 'ปรับ', 'อะไร', 'ครับ'].every(w => K.has(w)), 'คำจริงที่ตัวสะกดคำเคยแก้ผิด (เปิด ปัญหา ปรับ) อยู่ในตัวกรอง');
ok(['อะรไร', 'ทีกี่', 'องษา', 'คืออะรไร'].every(w => !K.has(w)), 'คำผิดไม่อยู่ในตัวกรอง (อะรไร ทีกี่ องษา คืออะรไร)');

let fp = 0, tested = 0, seed = 9;
const R = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const pool = [...'กขคงจชซดตถทนบปพฟมยรลวสหอฮะาิีึืุูเแโใไ่้๊๋็์ั'];
for (let i = 0; i < 20000; i++) {
  const L = 4 + Math.floor(R() * 4);
  let w = '';
  for (let j = 0; j < L; j++) w += pool[Math.floor(R() * pool.length)];
  tested++;
  if (K.has(w)) fp++;
}
const rate = fp / tested * 100;
ok(rate <= 4, 'ผลบวกลวงบนสตริงสุ่ม ' + rate.toFixed(2) + ' เปอร์เซ็นต์ (เกณฑ์ไม่เกิน 4)');

console.log('');
console.log('ผ่าน ' + pass + ' ไม่ผ่าน ' + fail);
process.exit(fail ? 1 : 0);
