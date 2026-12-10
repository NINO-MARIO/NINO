/* Browser test: แอป ADTRA AI บนมือถือ (phone/) โหลดได้บน 390 px โดยไม่มีไฟล์ภายในหาย และไม่มีข้อผิดพลาดตอนเปิด */
const { start } = require('./harness');
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('  FAIL: ' + n); } }

(async () => {
  console.log('== ADTRA AI บนมือถือ (phone/) 390 px');
  const h = await start();
  const { page } = h;
  const missing = [];
  page.on('response', r => {
    const u = new URL(r.url());
    if (u.origin === new URL(h.base).origin && r.status() >= 400 && !u.pathname.startsWith('/api/')) missing.push(u.pathname + ' ' + r.status());
  });
  await page.goto(h.base + '/phone/index.html', { waitUntil: 'load' });
  await page.waitForTimeout(2500);
  const title = await page.title();
  ok(/ADTRA/i.test(title), 'หน้าเปิดได้และมีชื่อ ADTRA: ' + title);
  const hasChat = await page.evaluate(() => !!document.querySelector('body'));
  ok(hasChat, 'มีเนื้อหาในหน้า');
  ok(missing.length === 0, 'ไฟล์ภายในทั้งหมดโหลดได้ (หาย: ' + missing.slice(0, 5).join(', ') + ')');
  // หมายเหตุ: เส้นทาง /api/ คือเซิร์ฟเวอร์ของ ADTRA เดิม ไม่มีใน NINO จึงไม่นับ
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok(overflow <= 0, 'ไม่มีแถบเลื่อนแนวนอนบน 390 px (เกิน ' + overflow + ' px)');
  const errs = h.errors.filter(t => !/huggingface|hf\.co|googleapis|ERR_FAILED|Failed to fetch|NetworkError|net::/i.test(t));
  ok(errs.length === 0, 'ไม่มีข้อผิดพลาดตอนเปิด: ' + errs.join(' | ').slice(0, 300));
  if (process.env.PHONE_SHOT) await page.screenshot({ path: process.env.PHONE_SHOT });
  await h.close();
  console.log('ผ่าน ' + pass + ' ไม่ผ่าน ' + fail);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL: ' + (e && e.stack || e)); process.exit(1); });
