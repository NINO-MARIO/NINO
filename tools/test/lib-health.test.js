'use strict';
const fs = require('fs');
const vm = require('vm');
const src = fs.readFileSync(require('path').join(__dirname, '../../js/lib-health.js'), 'utf8');
const window = {};
vm.runInNewContext(src, { window: window });
const H = window.ninoLibHealth;
function assert(ok, msg) { if (!ok) throw new Error(msg); }
const lines = H.lineIssues('# Skill\nคำอธิบายที่มีเงื่อนไขเพียงพอสำหรับการเลือกใช้เล่มนี้\n' + 'x'.repeat(181) + '\n## ซ้ำ\n## ซ้ำ');
assert(lines.some(x => x.line === 3 && /ยาว/.test(x.msg)), 'long line should report exact line');
assert(lines.some(x => x.line === 5 && /ซ้ำ/.test(x.msg)), 'duplicate heading should report exact line');
const fenced = H.lineIssues('```js\n' + 'x'.repeat(200) + '\n```');
assert(fenced.length === 0, 'code fences should not produce prose line warnings');
const trailing = H.lineIssues('ข้อความมีช่องว่าง  ');
assert(trailing.some(x => x.line === 1 && /ท้ายบรรทัด/.test(x.msg)), 'trailing whitespace should report exact line');
const files = {
  'skills/system/guardian/guardian-01/guardian-01/Skill.md': '# guardian-01\nเมื่อพบสัญญาณผิดปกติให้ตรวจสอบแหล่งข้อมูลและบันทึกหลักฐาน\nเนื้อหาสำหรับทดสอบ\n',
  'skills/system/guardian/guardian-01/guardian-01/notebook.md': 'บันทึก\n',
  'skills/system/guardian/guardian-02/guardian-02/Skill.md': '# guardian-02\nก่อนเปลี่ยนแปลงให้ตรวจสอบผลกระทบและทดสอบการถดถอย\nเนื้อหา\n',
  'skills/system/guardian/guardian-02/guardian-02/notebook.md': 'บันทึก\n'
};
const F = { keys: () => Object.keys(files), read: k => Object.prototype.hasOwnProperty.call(files, k) ? files[k] : null };
const result = H.audit(F, {});
assert(result.books === 2, 'both books should be counted');
assert(result.volumes.length === 1, 'numbered shelves should be grouped as one series');
assert(result.volumes[0].numbers.join(',') === '1,2', 'series volume order should be preserved');
const NL = String.fromCharCode(10);
const gapFiles = {
  'skills/system/series/series-01/series-01/Skill.md': '# series-01' + NL + 'เมื่อเริ่มงานให้ตรวจสอบเงื่อนไขและหลักฐาน' + NL,
  'skills/system/series/series-01/series-01/notebook.md': 'บันทึก' + NL,
  'skills/system/series/series-03/series-03/Skill.md': '# series-03' + NL + 'เมื่อเริ่มงานให้ตรวจสอบเงื่อนไขและหลักฐาน' + NL,
  'skills/system/series/series-03/series-03/notebook.md': 'บันทึก' + NL
};
const gapResult = H.audit({ keys: () => Object.keys(gapFiles), read: k => gapFiles[k] == null ? null : gapFiles[k] }, {});
assert(gapResult.issues.some(x => /ลำดับขาด: 2/.test(x.msg)), 'missing volume numbers should be reported');
const crowded = {};
for (let i = 1; i <= 13; i++) {
  const name = 'book-' + String(i).padStart(2, '0'), dir = 'skills/system/guardian/guardian-01/' + name + '/';
  crowded[dir + 'Skill.md'] = '# ' + name + NL + 'เมื่อเริ่มงานให้ตรวจสอบเงื่อนไขและหลักฐาน' + NL;
  crowded[dir + 'notebook.md'] = 'บันทึก' + NL;
}
const crowdedResult = H.audit({ keys: () => Object.keys(crowded), read: k => crowded[k] == null ? null : crowded[k] }, {});
const capacity = crowdedResult.issues.find(x => x.where === 'system/guardian-01' && /เกินขนาดแนะนำ/.test(x.msg));
assert(capacity && capacity.fix.includes('guardian-02'), 'crowded shelf should recommend next volume in same series');

files['skills/system/guardian/guardian-01/guardian-01/notebook.md'] = 'บันทึก  ' + String.fromCharCode(10);
const notebookResult = H.audit(F, {});
assert(notebookResult.issues.some(x => x.where.includes('guardian-01/guardian-01/notebook.md:L1')), 'notebook line warnings should include the exact file and line');
assert(result.issues.some(x => /:L/.test(x.where)) === false, 'clean skill lines should not create line warnings');
console.log('lib-health: line diagnostics and numbered series passed');
