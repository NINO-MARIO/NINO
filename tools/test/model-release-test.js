/* เทสต์รายการปล่อยโมเดล (tools/model-release.json) โดยไม่ใช้เครือข่าย
   ตรวจว่า sha256 และขนาดตรงกับแคตตาล็อก js/native-catalog.js และ NinoLlm.kt
   Run: node tools/test/model-release-test.js */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..', '..');
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('  FAIL: ' + n); } }
const rel = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/model-release.json'), 'utf8'));
const ctx = { self: {} }; ctx.self = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/native-catalog.js'), 'utf8'), ctx);
const cat = ctx.NINO_NATIVE_CATALOG.models;
const kt = fs.readFileSync(path.join(ROOT, 'android/app/src/main/java/app/nino/NinoLlm.kt'), 'utf8');

console.log('== รายการปล่อยโมเดล');
ok(rel.models.length >= 1, 'มีรายการอย่างน้อย 1');
ok(new Set(rel.models.map(m => m.tag)).size === rel.models.length, 'tag ไม่ซ้ำ');
for (const m of rel.models) {
  ok(/^[0-9a-f]{64}$/.test(m.sha256) && Number.isInteger(m.bytes) && m.bytes > 0, m.id + ': sha256 และขนาดถูกรูปแบบ');
  ok(/^[0-9a-f]{40}$/.test(m.revision) && m.file.endsWith('.gguf'), m.id + ': revision และชื่อไฟล์ถูกรูปแบบ');
  const c = cat.find(x => x.id === m.id || (x.sha256 === m.sha256));
  // revision อาจต่างกันได้ถ้าเป็นต้นทางคนละ repo (เช่น Nanthasit กับ Qwen) แต่ไฟล์ต้องเหมือนกันทุกไบต์ จึงเทียบ sha256 และขนาด
  ok(!!c && c.sha256 === m.sha256 && c.bytes === m.bytes, m.id + ': ตรงกับแคตตาล็อก (sha256 และขนาด)');
}
const sak = rel.models.find(m => m.id === 'native_sakthai_coder15_q4km');
ok(sak && kt.includes('const val SHA256 = "' + sak.sha256 + '"') && kt.includes('const val BYTES = ' + sak.bytes + 'L'), 'SakThai ตรงกับ NinoLlm.kt');
const qw = rel.models.find(m => m.id === 'native:qwen3-0.6b:q8_0');
ok(qw && kt.includes('"' + qw.sha256 + '"') && kt.includes('"' + qw.file + '"') && kt.includes(String(qw.bytes) + 'L'), 'qwen3-0.6b ตรงกับรายการ Spec ใน NinoLlm.kt');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
