// Browser test: ตอนเริ่มแอปที่ยังไม่มีคีย์ (390 px) ต้องไม่มี
//  - ป้ายเหลือง "กดปุ่ม เพื่อตั้งค่า API"
//  - ข้อความสถานะ "รอ API Key" (ผู้ใช้สั่งให้ลบ จึงให้ช่องสถานะว่าง)
//  - หน้า "เริ่มต้นใช้งาน NINO" (เลือก API คลาวด์ / Local AI)
const { start } = require('./harness');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('  FAIL: ' + n); } }

(async () => {
  console.log('== ไม่มีป้ายแจ้งให้ใส่ API Key และไม่มีหน้าเริ่มต้นใช้งาน (ยังไม่มีคีย์) บนมือถือ 390 px');
  const h = await start();
  await h.page.goto(h.base + '/chat.html', { waitUntil: 'load' });
  await sleep(3000);
  const txt = await h.page.evaluate(() => document.body.innerText || '');
  const ind = await h.page.evaluate(() => { const e = document.getElementById('status-indicator'); return e ? e.textContent : null; });
  ok(txt.indexOf('กดปุ่ม เพื่อตั้งค่า API') < 0, 'ไม่มีข้อความป้ายเตือนเริ่มแอป');
  ok(txt.indexOf('รอ API Key') < 0, 'ไม่มีสถานะ "รอ API Key"');
  ok(ind !== null && ind.trim() === '', 'ช่องสถานะว่างเมื่อยังไม่มีคีย์');
  ok(txt.indexOf('เริ่มต้นใช้งาน NINO') < 0, 'ไม่มีหน้า "เริ่มต้นใช้งาน NINO"');
  ok(txt.indexOf('เลือกวิธีที่จะใช้') < 0, 'ไม่มีข้อความ "เลือกวิธีที่จะใช้" ของหน้าเริ่มต้น');
  await h.close();
  console.log('no-key-banner: ' + pass + '/' + (pass + fail) + ' passed, ' + fail + ' failed (ต้องผ่านทั้งหมด)');
  if (fail) process.exit(1);
})().catch(e => { console.log('CRASH', e.stack); process.exit(2); });
