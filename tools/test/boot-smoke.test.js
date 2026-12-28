/* สตาร์ทแอปครั้งเดียวในเบราว์เซอร์ (มือถือ 390 px) แล้วตรวจสองอย่าง:
   1) ไม่มี error ฝั่งหน้า (pageerror) และไม่มี console.error จากไฟล์ในรีโป
   2) ทุกไฟล์ในรีโปที่ index.html อ้างโหลดได้ (ไม่มี 4xx/5xx และไม่ล้มเหลว)
   CDN ภายนอกถูกบล็อกโดยเจตนาในฮาร์เนส จึงไม่นับ
   รัน: node tools/test/boot-smoke.test.js  (ต้องมี playwright + chromium) */
'use strict';
const assert = require('assert');
const { start } = require('./harness');

(async () => {
  const h = await start();
  const consoleErrors = [], badResponses = [], failed = [];
  const isOwn = u => !!u && u.startsWith(h.base) && !u.endsWith('/favicon.ico');
  h.page.on('console', m => {
    if (m.type() !== 'error') return;
    const loc = m.location() && m.location().url;
    if (loc && !loc.startsWith(h.base)) return;   // ข้อผิดพลาดจาก CDN ที่บล็อกโดยเจตนา
    consoleErrors.push(m.text());
  });
  h.page.on('response', r => {
    if (isOwn(r.url()) && r.status() >= 400) badResponses.push(r.status() + ' ' + r.url().slice(h.base.length));
  });
  h.page.on('requestfailed', r => { if (isOwn(r.url())) failed.push(r.url().slice(h.base.length)); });
  try {
    await h.page.goto(h.base + '/chat.html', { waitUntil: 'load', timeout: 60000 });
    await h.page.waitForTimeout(2000);
    assert.deepStrictEqual(h.errors, [], 'pageerror: ' + h.errors.slice(0, 3).join(' | '));
    assert.deepStrictEqual(consoleErrors, [], 'console.error: ' + consoleErrors.slice(0, 3).join(' | '));
    assert.deepStrictEqual(badResponses, [], 'ไฟล์ที่โหลดไม่ได้: ' + badResponses.slice(0, 5).join(' | '));
    assert.deepStrictEqual(failed, [], 'คำขอในรีโปล้มเหลว: ' + failed.slice(0, 5).join(' | '));
    console.log('ผ่าน: สตาร์ทแอปไม่มี error และไฟล์ในรีโปโหลดได้ครบ');
  } finally {
    await h.close();
  }
})().catch(e => { console.error('ไม่ผ่าน: ' + e.message); process.exit(1); });
