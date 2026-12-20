'use strict';
const assert = require('assert');
const { createLog, createBudget } = require('./perspective-log');
let passed = 0;
function check(name, fn) { fn(); passed += 1; console.log('ok   ' + name); }

check('บันทึกของแต่ละคนแยกกัน ไม่เห็นของคนอื่น', () => {
  const a = createLog('agent-a'), b = createLog('agent-b');
  a.append('observed', 'เห็นข้อความ X', '1');
  assert.strictEqual(a.view().length, 1);
  assert.strictEqual(b.view().length, 0);
});
check('ปฏิเสธ kind ที่ไม่รู้จัก และข้อความว่างหรือยาวเกิน', () => {
  const a = createLog('agent-a');
  assert.strictEqual(a.append('secret_memory', 'x').ok, false);
  assert.strictEqual(a.append('observed', '   ').ok, false);
  assert.strictEqual(a.append('observed', 'y'.repeat(501)).ok, false);
  assert.strictEqual(a.view().length, 0);
});
check('view คืนสำเนา แก้ไขค่าที่คืนไม่กระทบบันทึก', () => {
  const a = createLog('agent-a');
  a.append('said', 'สวัสดี', '2');
  a.view()[0].text = 'ถูกแก้';
  assert.strictEqual(a.view()[0].text, 'สวัสดี');
});
check('agentId ไม่ถูกต้องถูกปฏิเสธ', () => {
  assert.throws(() => createLog('Bad Name'));
});
check('งบการเรียกหยุดเมื่อครบ maxCalls', () => {
  const b = createBudget({ maxCalls: 2, maxFails: 5 });
  assert.strictEqual(b.check().allowed, true); b.record(true);
  assert.strictEqual(b.check().allowed, true); b.record(true);
  const r = b.check();
  assert.strictEqual(r.allowed, false);
  assert.strictEqual(r.reason, 'ครบงบการเรียก');
});
check('หยุดเมื่อล้มติดกันครบ maxFails และความสำเร็จรีเซ็ตตัวนับ', () => {
  const b = createBudget({ maxCalls: 100, maxFails: 2 });
  b.record(false); b.record(true); b.record(false);
  assert.strictEqual(b.check().allowed, true);
  b.record(false);
  const r = b.check();
  assert.strictEqual(r.allowed, false);
  assert.strictEqual(r.reason, 'ล้มติดกันเกินกำหนด');
});
check('เมื่อหยุดแล้วยังคงหยุด (ไม่กลับมาเรียกเอง)', () => {
  const b = createBudget({ maxCalls: 1, maxFails: 1 });
  b.record(true);
  assert.strictEqual(b.check().allowed, false);
  assert.strictEqual(b.check().allowed, false);
});
check('ค่างบต้องเป็นจำนวนเต็มบวก', () => {
  assert.throws(() => createBudget({ maxCalls: 0, maxFails: 1 }));
  assert.throws(() => createBudget({ maxCalls: 1, maxFails: 1.5 }));
});
console.log('PASS ' + passed + ' checks');
