/* Browser test: แผงเป็ด (DuckDuckGo) บนมือถือ 390 px: ปุ่มเปิดแผง ค้นและดูผล ส่งผลให้ NINO สรุป ลิงก์นอกแอป
   Run: node tools/test/duck-panel-test.js. Only mocked hosts are answered; nothing leaves the machine. */
const path = require('path'), fs = require('fs');
const { start } = require('./harness');
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('  FAIL: ' + n); } }
const SAMPLE = fs.readFileSync(path.join(__dirname, 'fixtures', 'ddg-html-sample.html'), 'utf8');
const DDG_URL = 'https://www.example.org/arsenic-rivers';

(async () => {
  console.log('== แผงเป็ด DuckDuckGo บนมือถือ 390 px');
  const h = await start();
  const { page } = h;
  const ddg = { calls: 0 };
  await h.ctx.route(u => /html\.duckduckgo\.com/.test(u.href), async r => {
    ddg.calls++;
    await r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: SAMPLE });
  });
  await page.goto(h.base + '/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.ninoDuck && !!window.ninoWeb && !!document.getElementById('btn-duck'), null, { timeout: 30000 });
  await page.evaluate(() => { delete window.ninoFetch; });

  // 1) ปุ่มเป็ดอยู่บนแถบ และเปิดแผงได้
  const btn = await page.evaluate(() => { const b = document.getElementById('btn-duck'); return b ? { text: b.textContent, label: b.getAttribute('aria-label') } : null; });
  ok(btn && btn.text === '🦆' && /DuckDuckGo/.test(btn.label || ''), 'ปุ่มเป็ดมีอยู่บนแถบ: ' + JSON.stringify(btn));
  await page.click('#hdr-more');
  await page.click('#btn-duck');
  const opened = await page.evaluate(() => { const s = document.getElementById('nino-d-sheet'); return !!s && s.classList.contains('open'); });
  ok(opened, 'กดปุ่มเป็ดแล้วแผงเปิด');

  // 2) ลิงก์นอกแอปเสมอ และกรอบชี้ไป duckduckgo.com
  const ext0 = await page.evaluate(() => document.getElementById('gd-ext').href);
  ok(/^https:\/\/duckduckgo\.com\/\?q=/.test(ext0), 'ลิงก์นอกแอปชี้ไป duckduckgo.com: ' + ext0);

  // 3) ค้นและดูผล: รายการ 2 ข้อ (ข้ามโฆษณา) ลิงก์แรกถูกต้อง
  await page.fill('#gd-q', 'สารหนูในแม่น้ำ');
  await page.click('#gd-ask');
  await page.waitForFunction(() => document.querySelectorAll('#gd-list .gd-item').length > 0, null, { timeout: 20000 });
  const items = await page.evaluate(() => Array.from(document.querySelectorAll('#gd-list .gd-item a.gd-title')).map(a => a.href));
  ok(items.length === 2 && items[0] === DDG_URL, 'แสดงผล 2 รายการและลิงก์แรกถูกต้อง: ' + JSON.stringify(items));
  ok(ddg.calls >= 1, 'ค้นด้วย DuckDuckGo HTML จริงผ่านตัวเรียกที่มีอยู่');
  const adShown = await page.evaluate(() => document.getElementById('gd-list').textContent.includes('Sponsored'));
  ok(!adShown, 'โฆษณาไม่แสดงในผลค้น');

  if (process.env.DUCK_SHOT) await page.screenshot({ path: process.env.DUCK_SHOT });

  // 4) ส่งผลให้ NINO สรุป: ใส่ลงช่องพิมพ์ของแชตและปิดแผง
  await page.click('#gd-send');
  const sent = await page.evaluate(() => { const p = document.getElementById('prompt-input'); return { v: p ? p.value : '', open: document.getElementById('nino-d-sheet').classList.contains('open') }; });
  ok(sent.v.includes('สารหนูในแม่น้ำ') && sent.v.includes(DDG_URL), 'ผลค้นถูกส่งลงช่องพิมพ์ของแชต');
  ok(!sent.open, 'แผงปิดหลังส่งให้สรุป');

  // 5) ค้นว่างไม่เรียกเครือข่าย และแสดงข้อความแทน
  await page.click('#btn-duck');
  await page.fill('#gd-q', '');
  const before = ddg.calls;
  await page.click('#gd-ask');
  const emptyMsg = await page.evaluate(() => document.getElementById('gd-list').textContent);
  ok(/พิมพ์คำค้น/.test(emptyMsg) && ddg.calls === before, 'คำค้นว่างไม่เรียกเครือข่าย');
  await page.click('#gd-x');

  // 6) ไม่มีแถบเลื่อนแนวนอนบน 390 px และไม่มีข้อผิดพลาด
  await page.click('#btn-duck');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok(overflow <= 0, 'ไม่มีแถบเลื่อนแนวนอนบน 390 px (เกิน ' + overflow + ' px)');
  const logs = h.errors.concat(h.logs.filter(t => !/ERR_FAILED|Failed to load resource|net::/.test(t)));
  ok(logs.length === 0, 'ไม่มีข้อผิดพลาดในคอนโซล: ' + logs.join(' | ').slice(0, 300));

  await h.close();
  console.log('ผ่าน ' + pass + ' ไม่ผ่าน ' + fail);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL: ' + (e && e.stack || e)); process.exit(1); });
