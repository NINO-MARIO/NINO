// Browser test: ไม่มีป้ายเหลือง "กดปุ่ม เพื่อตั้งค่า API" ตอนเริ่มแอปที่ยังไม่มีคีย์ (390 px)
// สถานะ "รอ API Key" ยังต้องแสดงอยู่ในหน้า
const { start } = require('./harness');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('  FAIL: ' + n); } }

(async () => {
  console.log('== ไม่มีป้ายเตือนเริ่มแอป (ยังไม่มีคีย์) บนมือถือ 390 px');
  const h = await start();
  await h.page.goto(h.base + '/index.html', { waitUntil: 'load' });
  await sleep(3000);
  const txt = await h.page.evaluate(() => document.body.innerText || '');
  ok(txt.indexOf('กดปุ่ม เพื่อตั้งค่า API') < 0, 'ไม่มีข้อความป้ายเตือนเริ่มแอป');
  ok(txt.indexOf('รอ API Key') >= 0, 'สถานะ "รอ API Key" ยังแสดงอยู่');
  await h.close();
  console.log('no-key-banner: ' + pass + '/' + (pass + fail) + ' passed, ' + fail + ' failed (ต้องผ่านทั้งหมด)');
  if (fail) process.exit(1);
})().catch(e => { console.log('CRASH', e.stack); process.exit(2); });
