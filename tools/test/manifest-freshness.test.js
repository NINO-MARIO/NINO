// ทดสอบว่าแมนิเฟสต์ (home.json, skills/manifest.json, ai/manifest.json) ตามไฟล์จริงเสมอ:
// เพิ่มไฟล์ใหม่ต้องถูกจับ ลบไฟล์ต้องถูกจับ และหลังรัน make-manifests.py ต้องผ่านอีกครั้ง
// ทำงานบนสำเนาของรีโป ไม่แตะไฟล์จริง
// หมายเหตุ: ตรวจเฉพาะข้อความแมนิเฟสต์ เพราะไฟล์ที่เพิ่มอาจค้างประตูอื่น (บทบาทไฟล์ NOW.md) ซึ่งไม่ใช่เรื่องของการทดสอบนี้
const fs = require('fs');
const os = require('os');
const path = require('path');
const cp = require('child_process');

const ROOT = path.join(__dirname, '..', '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nino-manifest-'));
const copy = path.join(tmp, 'repo');
let failures = 0;
const ok = (name) => console.log('ok    ' + name);
const bad = (name, why) => { failures++; console.log('FAIL  ' + name + (why ? ' — ' + why : '')); };

function strictCheck(root) {
  try {
    cp.execFileSync('node', [path.join(ROOT, 'tools', 'check.js'), '--root', root, '--strict'], { stdio: 'pipe' });
    return { ok: true, out: '' };
  } catch (e) {
    return { ok: false, out: String(e.stdout || '') + String(e.stderr || '') };
  }
}
const regen = (root) => cp.execFileSync('python3', [path.join(root, 'tools', 'make-manifests.py')], { cwd: root, stdio: 'pipe' });
const MANIFEST_MSG = 'แมนิเฟสต์ไม่ตรงกับไฟล์จริง';

try {
  fs.cpSync(ROOT, copy, { recursive: true, filter: (src) => !/[\\/](\.git|node_modules)([\\/]|$)/.test(src) });

  // 1) ฐาน: สำเนาที่เพิ่งสร้างจากรีโปจริงต้องผ่าน strict
  const base = strictCheck(copy);
  base.ok ? ok('ฐานของสำเนาผ่าน strict') : bad('ฐานของสำเนาผ่าน strict', 'ไม่ผ่านก่อนทดสอบ');

  // 2) เพิ่มไฟล์ใหม่ที่มีนามสกุลในแมนิเฟสต์ -> ต้องถูกจับ
  const probe = path.join(copy, 'zz-manifest-probe.md');
  fs.writeFileSync(probe, '# probe\n');
  const added = strictCheck(copy);
  (!added.ok && added.out.includes(MANIFEST_MSG)) ? ok('เพิ่มไฟล์ใหม่ถูกจับ') : bad('เพิ่มไฟล์ใหม่ถูกจับ', 'ไม่พบข้อความแมนิเฟสต์');
  regen(copy);
  !strictCheck(copy).out.includes(MANIFEST_MSG) ? ok('หลังรัน make-manifests ไม่มีแมนิเฟสต์ค้างจากไฟล์ที่เพิ่ม') : bad('หลังรัน make-manifests ไม่มีแมนิเฟสต์ค้างจากไฟล์ที่เพิ่ม');
  fs.rmSync(probe);
  regen(copy);

  // 3) ลบไฟล์ที่ยังอยู่ในแมนิเฟสต์ -> ต้องถูกจับ
  const victim = path.join(copy, 'PROJECT_MAP.md');
  if (fs.existsSync(victim)) {
    fs.rmSync(victim);
    const removed = strictCheck(copy);
    (!removed.ok && removed.out.includes(MANIFEST_MSG)) ? ok('ลบไฟล์ถูกจับ') : bad('ลบไฟล์ถูกจับ', 'ไม่พบข้อความแมนิเฟสต์');
    regen(copy);
    !strictCheck(copy).out.includes(MANIFEST_MSG) ? ok('หลังรัน make-manifests ไม่มีแมนิเฟสต์ค้างจากการลบ') : bad('หลังรัน make-manifests ไม่มีแมนิเฟสต์ค้างจากการลบ');
  } else {
    bad('ลบไฟล์ถูกจับ', 'ไม่พบ PROJECT_MAP.md ให้ใช้เป็นตัวทดสอบ');
  }
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log(failures ? `\nไม่ผ่าน ${failures} กรณี` : '\nmanifest freshness: ผ่านทั้งหมด');
process.exit(failures ? 1 : 0);
