/* เทสต์ข้อมูลแคตตาล็อกโมเดลในเครื่อง (js/native-catalog.js) โดยไม่ใช้เครือข่าย
   ตรวจรูปแบบ sha256 ขนาด ชื่อไฟล์ ความไม่ซ้ำ และว่าโมเดลที่ NINO pin ไว้ใน NinoLlm.kt มีอยู่ในแคตตาล็อกด้วยค่าเดียวกัน
   Run: node tools/test/native-catalog-test.js */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..', '..');
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('  FAIL: ' + n); } }

const ctx = { self: {} }; ctx.self = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/native-catalog.js'), 'utf8'), ctx);
const C = ctx.NINO_NATIVE_CATALOG;
const kt = fs.readFileSync(path.join(ROOT, 'android/app/src/main/java/app/nino/NinoLlm.kt'), 'utf8');
const pin = (name) => { const m = kt.match(new RegExp('const val ' + name + ' = "?([^"\\n]+)"?')); return m ? m[1].trim().replace(/L$/, '') : null; };

console.log('== แคตตาล็อกโมเดลในเครื่อง');
ok(C && Array.isArray(C.models) && C.models.length === 24, 'มี 24 รายการ: ' + (C && C.models.length));
const ids = C.models.map(m => m.id);
ok(new Set(ids).size === ids.length, 'id ไม่ซ้ำ');
ok(C.models.every(m => /^[0-9a-f]{64}$/.test(m.sha256)), 'sha256 ทุกรายการเป็น hex 64 ตัว');
ok(C.models.every(m => Number.isInteger(m.bytes) && m.bytes > 0), 'ขนาดไบต์เป็นจำนวนเต็มบวกทุกรายการ');
ok(C.models.every(m => /\.gguf$/.test(m.file) && m.repo && /^[0-9a-f]{40}$/.test(m.revision)), 'ชื่อไฟล์ .gguf, repo และ revision (40 hex) ครบ');
ok(C.models.every(m => m.license && Number.isInteger(m.fileType)), 'ใบอนุญาตและ fileType ครบทุกรายการ');
ok(C.models.every(m => m.supportedArch === true), 'สถาปัตยกรรมทุกรายการอยู่ในรายการที่ไลบรารีรองรับ');

console.log('== โมเดลที่ NINO pin ไว้ต้องตรงกับแคตตาล็อก');
const sha = pin('SHA256'), bytes = pin('BYTES'), file = pin('FILE');
const row = C.models.find(m => m.sha256 === sha);
ok(!!sha && !!row, 'ค่า SHA256 ใน NinoLlm.kt มีอยู่ในแคตตาล็อก');
ok(row && row.file === file, 'ชื่อไฟล์ตรงกับ NinoLlm.kt: ' + file);
ok(row && String(row.bytes) === String(bytes), 'ขนาดไบต์ตรงกับ NinoLlm.kt: ' + bytes);
ok(row && row.arch === 'qwen2' && row.fileType === 15, 'สถาปัตยกรรม qwen2 และ fileType 15 ตรงกับ NinoLlm.kt');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
