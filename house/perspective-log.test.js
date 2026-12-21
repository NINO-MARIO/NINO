'use strict';
const assert = require('assert');
const { createLog, createBudget } = require('./perspective-log');
let passed = 0;
function check(name, fn) { fn(); passed += 1; console.log('ok   ' + name); }

check('บันทึกของแต่ละคนแยกกัน (ขอบเขตโดยการสร้าง instance ไม่ใช่การพิสูจน์ความปลอดภัย)', () => {
  const a = createLog('agent-a'), b = createLog('agent-b');
  a.append('observed', 'เห็นข้อความ X', '2026-12-20T10:00:00Z');
  assert.strictEqual(a.view().length, 1);
  assert.strictEqual(b.view().length, 0);
});
check('ปฏิเสธ kind ไม่รู้จัก ข้อความว่าง ข้อความยาวเกิน และ timestamp ที่ไม่ใช่ RFC3339', () => {
  const a = createLog('agent-a');
  assert.strictEqual(a.append('secret_memory', 'x').ok, false);
  assert.strictEqual(a.append('observed', '   ').ok, false);
  assert.strictEqual(a.append('observed', 'y'.repeat(501)).ok, false);
  assert.strictEqual(a.append('observed', 'ok', 'yesterday').ok, false);
  assert.strictEqual(a.view().length, 0);
});
check('ไม่ระบุ timestamp ได้ และ view คืนสำเนา', () => {
  const a = createLog('agent-a');
  assert.strictEqual(a.append('said', 'สวัสดี').ok, true);
  a.view()[0].text = 'ถูกแก้';
  assert.strictEqual(a.view()[0].text, 'สวัสดี');
  assert.strictEqual('at' in a.view()[0], false);
});
check('agentId ไม่ถูกต้องถูกปฏิเสธ', () => {
  assert.throws(() => createLog('Bad Name'));
});
check('admit ไม่ใช่การเรียกซ้ำโดยไม่จำกัด: ครบงบแล้วปฏิเสธ', () => {
  const b = createBudget({ maxCalls: 2, maxFails: 5 });
  const p1 = b.admit().permit, p2 = b.admit().permit;
  assert.strictEqual(b.admit().ok, false);
  b.complete(p1, true); b.complete(p2, true);
  assert.strictEqual(b.admit().reason, 'ครบงบการเรียก');
});
check('การตรวจซ้ำไม่เพิ่มงบและไม่ปลดล็อก (advisory check ถูกตัดออก)', () => {
  const b = createBudget({ maxCalls: 1, maxFails: 1 });
  const p = b.admit().permit;
  for (let i = 0; i < 5; i++) assert.strictEqual(b.admit().ok, false);
  assert.strictEqual(b.state().admitted, 1);
  b.complete(p, true);
});
check('complete ต้องใช้ permit ที่ admit แล้วและใช้ได้ครั้งเดียว', () => {
  const b = createBudget({ maxCalls: 3, maxFails: 3 });
  assert.strictEqual(b.complete({ id: 99 }, true).ok, false);
  assert.strictEqual(b.complete(undefined, true).ok, false);
  const p = b.admit().permit;
  assert.strictEqual(b.complete(p, true).ok, true);
  assert.strictEqual(b.complete(p, true).ok, false); // ซ้ำ
  assert.strictEqual(b.state().inFlight, 0);
});
check('ok ต้องเป็น boolean', () => {
  const b = createBudget({ maxCalls: 2, maxFails: 2 });
  const p = b.admit().permit;
  assert.strictEqual(b.complete(p, 'yes').ok, false);
  assert.strictEqual(b.complete(p, true).ok, true);
});
check('ล้มติดกันถึงกำหนดแล้วหยุด และความสำเร็จรีเซ็ตตัวนับ', () => {
  const b = createBudget({ maxCalls: 100, maxFails: 2 });
  b.complete(b.admit().permit, false);
  b.complete(b.admit().permit, true);
  b.complete(b.admit().permit, false);
  assert.strictEqual(b.admit().ok, true);
  const last = b.admit();
  assert.strictEqual(last.ok, true);
  b.complete(last.permit, false);
  assert.strictEqual(b.admit().reason, 'ล้มติดกันถึงกำหนด');
});
check('การจองซ้อน (in-flight) นับเข้างบทันที ไม่ทะลุ maxCalls', () => {
  const b = createBudget({ maxCalls: 2, maxFails: 9 });
  const p1 = b.admit().permit;
  const p2 = b.admit().permit;
  assert.strictEqual(b.admit().ok, false);
  assert.strictEqual(b.state().inFlight, 2);
  b.complete(p1, true); b.complete(p2, true);
});
check('permit ปลอมที่มี id เดียวกันถูกปฏิเสธ และ permit จริงยังใช้ได้', () => {
  const b = createBudget({ maxCalls: 2, maxFails: 2 });
  const real = b.admit().permit;
  assert.strictEqual(b.complete({ id: 1 }, true).ok, false);
  assert.strictEqual(b.complete(Object.assign({}, real), true).ok, false);
  assert.strictEqual(b.complete(real, true).ok, true);
});
check('timestamp ที่รูปแบบถูกแต่วันที่/เวลาไม่มีจริงถูกปฏิเสธ', () => {
  const a = createLog('agent-a');
  for (const bad of ['2026-99-01T00:00:00Z', '2026-12-20T29:00:00Z', '2026-02-30T00:00:00Z', '2025-02-29T00:00:00Z', '2026-12-20T00:00:00+25:00']) {
    assert.strictEqual(a.append('observed', 'x', bad).ok, false, bad);
  }
  assert.strictEqual(a.append('observed', 'x', '2024-02-29T23:59:59+07:00').ok, true);
});
check('ค่างบต้องเป็นจำนวนเต็มบวก', () => {
  assert.throws(() => createBudget({ maxCalls: 0, maxFails: 1 }));
  assert.throws(() => createBudget({ maxCalls: 1, maxFails: 1.5 }));
});

check('บันทึกมีจำนวนรายการสูงสุดและไม่ทิ้งหลักฐานเก่าเงียบ ๆ', () => {
  const a = createLog('agent-bounded');
  for (let i = 0; i < 100; i++) assert.strictEqual(a.append('observed', 'entry-' + i).ok, true);
  assert.strictEqual(a.view().length, 100);
  const overflow = a.append('observed', 'entry-overflow');
  assert.strictEqual(overflow.ok, false);
  assert.strictEqual(a.view().length, 100);
  assert.strictEqual(a.view()[0].text, 'entry-0');
  assert.strictEqual(a.view()[99].text, 'entry-99');
});
console.log('PASS ' + passed + ' checks');
