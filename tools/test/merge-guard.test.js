// เทสต์ตรรกะประตูก่อนรวม PR (ไม่เรียก GitHub)
'use strict';
const assert = require('assert');
const { judge, judgeBase } = require('../merge-guard.js');

const run = (name, status, conclusion) => ({ name, status, conclusion });
const cases = [
  ['ไม่มี check-run เลย ต้องไม่ผ่าน', [], false],
  ['ทุกตัว success ต้องผ่าน', [run('house', 'completed', 'success'), run('apk', 'completed', 'success')], true],
  ['skipped และ neutral ไม่นับเป็นความล้มเหลว', [run('a', 'completed', 'skipped'), run('b', 'completed', 'neutral')], true],
  ['ยัง in_progress ต้องไม่ผ่าน', [run('house', 'in_progress', null), run('apk', 'completed', 'success')], false],
  ['ยัง queued ต้องไม่ผ่าน', [run('house', 'queued', null)], false],
  ['failure ต้องไม่ผ่าน', [run('house', 'completed', 'success'), run('apk', 'completed', 'failure')], false],
  ['cancelled ต้องไม่ผ่าน', [run('apk', 'completed', 'cancelled')], false],
  ['timed_out ต้องไม่ผ่าน', [run('apk', 'completed', 'timed_out')], false],
];
const baseCases = [
  ['ฐาน main ต้องผ่าน', 'main', true],
  ['ฐานเป็นสาขาทดลองต้องไม่ผ่าน', 'feat/house-conversation-bus-protocol-2026-12-20', false],
  ['ฐานว่างหรือแปลกต้องไม่ผ่าน', '', false],
];
let fails = 0;
for (const [label, runs, want] of cases) {
  const got = judge(runs).ok;
  if (got === want) console.log('ok   ' + label);
  else { fails++; console.log('FAIL ' + label + ' (ได้ ' + got + ')'); }
}
for (const [label, base, want] of baseCases) {
  const got = judgeBase(base).ok;
  if (got === want) console.log('ok   ' + label);
  else { fails++; console.log('FAIL ' + label + ' (ได้ ' + got + ')'); }
}
assert.strictEqual(fails, 0);
console.log('\nผ่านทั้งหมด ' + (cases.length + baseCases.length) + ' เคส');
