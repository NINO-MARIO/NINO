// มิ้ม | เทสต์หน้าแผนที่ neuropil ในเบราว์เซอร์ (มือถือ 390 px): 78 แถว ค้นได้ ไม่มีแถบเลื่อนแนวนอน ไม่มีข้อผิดพลาดในคอนโซล
const H = require('../../tools/test/harness.js');
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('  FAIL: ' + n); } }

(async () => {
  console.log('== มิ้ม: หน้าแผนที่ neuropil บนมือถือ 390 px');
  const h = await H.start();
  const P = h.page;
  await P.goto(h.base + '/mim/neuropil-map.html', { waitUntil: 'load' });
  const rows = await P.$$eval('#list li', els => els.length);
  ok(rows === 78, 'แสดง 78 แถว ได้ ' + rows);
  const statsText = await P.$eval('#stats', el => el.textContent);
  ok(/78\s*จำนวน neuropil/.test(statsText), "สถิติแสดงจำนวน 78");
  const overflow = await P.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok(overflow <= 0, 'ไม่มีแถบเลื่อนแนวนอนบน 390 px (เกิน ' + overflow + ' px)');
  await P.fill('#q', 'AME_L');
  const found = await P.$$eval('#list li .id', els => els.map(e => e.textContent));
  ok(found.length === 1 && found[0] === 'AME_L', 'ค้นหา AME_L ได้หนึ่งแถว');
  await P.fill('#q', 'ไม่มีแน่ๆ');
  const emptyShown = await P.$eval('#empty', el => !el.hidden);
  ok(emptyShown, 'แสดงข้อความไม่พบเมื่อค้นไม่เจอ');
  const errors = h.errors.concat(h.logs);
  ok(errors.length === 0, 'ไม่มีข้อผิดพลาดในคอนโซล: ' + errors.join(' | '));
  if (process.env.NEUROPIL_SHOT) await P.screenshot({ path: process.env.NEUROPIL_SHOT, fullPage: false });
  await h.close();
  console.log('ผ่าน ' + pass + ' ไม่ผ่าน ' + fail);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL: ' + (e && e.stack || e)); process.exit(1); });
