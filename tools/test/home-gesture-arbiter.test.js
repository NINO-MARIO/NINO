/* หน้าโฮม NINO (เฟส W): ตัวแยกท่าทางบนจอทั้งจอ และความกว้างตัวละครคงที่
   - ปัดแนวนอนเร็วก่อนค้างครบ = หมุนห้อง ทั้งครึ่งซ้ายและครึ่งขวา
   - ค้างนิ่งครบ 150 ms แล้วลาก = จอยสติ๊กเดิน ตัวละครขยับ
   - แตะเฉยๆ ไม่หมุนห้องและไม่เปิดจอย
   - ความกว้างกล่องตัวละครเท่ากันทุกท่า (กันการกระตุกตอนสลับคลิป)
   รัน: node tools/test/home-gesture-arbiter.test.js */
'use strict';
const path = require('path');
const { pathToFileURL } = require('url');

const ROOT = path.join(__dirname, '..', '..');
const PAGE = path.join(ROOT, 'android', 'app', 'src', 'main', 'assets', 'home', 'index.html');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

function loadPlaywright() {
  const tries = ['playwright', '/opt/npm-tools/node_modules/playwright'];
  for (const t of tries) { try { return require(t); } catch (e) { /* next */ } }
  throw new Error('playwright is not installed');
}

(async () => {
  let fails = 0;
  const ok = (cond, msg) => { if (cond) console.log('ok   ' + msg); else { fails++; console.log('FAIL ' + msg); } };
  const pw = loadPlaywright();
  const browser = await pw.chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(pathToFileURL(PAGE).href);
  await sleep(600);

  const face = () => page.evaluate(() => (document.getElementById('room').style.transform.match(/rotateY\((-?\d+)deg\)/) || [])[1]);
  const heroPos = () => page.evaluate(() => { const h = document.getElementById('hero'); return { x: parseFloat(h.style.left), y: parseFloat(h.style.top) }; });
  const heroBox = () => page.evaluate(() => document.getElementById('hero').getBoundingClientRect().width);

  // 1) ปัดเร็วจากครึ่งขวาหมุนห้อง
  const f0 = await face();
  await page.mouse.move(330, 420);
  await page.mouse.down();
  await page.mouse.move(200, 420, { steps: 5 });
  await page.mouse.up();
  await sleep(650);
  ok((await face()) === '-90', 'ปัดเร็วจากครึ่งขวาหมุนห้องไปผนังถัดไป: ' + f0 + ' -> ' + (await face()));

  // 2) ปัดเร็วจากครึ่งซ้ายก็หมุนห้องได้ (ไม่มีโซนห้าม)
  const f1 = await face();
  await page.mouse.move(60, 420);
  await page.mouse.down();
  await page.mouse.move(190, 420, { steps: 5 });
  await page.mouse.up();
  await sleep(650);
  ok((await face()) !== f1, 'ปัดเร็วจากครึ่งซ้ายหมุนห้องได้: ' + f1 + ' -> ' + (await face()));

  // 3) แตะเฉยๆ ไม่หมุนห้อง
  const f2 = await face();
  await page.mouse.move(200, 420);
  await page.mouse.down();
  await page.mouse.up();
  await sleep(650);
  ok((await face()) === f2, 'แตะเฉยๆ ไม่หมุนห้อง');

  // 4) ค้างแล้วลาก = จอยเดิน ตัวละครต้องขยับ (อยู่นอกห้อง)
  const p0 = await heroPos();
  await page.mouse.move(200, 500);
  await page.mouse.down();
  await sleep(230);
  await page.mouse.move(200, 330, { steps: 8 });
  await sleep(120);
  const p1 = await heroPos();
  await page.mouse.up();
  await sleep(200);
  ok(Math.abs(p1.y - p0.y) > 10 || Math.abs(p1.x - p0.x) > 10, 'ค้างแล้วลากเดิน ตัวละครขยับ: ' + JSON.stringify(p0) + ' -> ' + JSON.stringify(p1));

  // 5) ความกว้างกล่องตัวละครคงที่ทุกท่า (ไม่กระตุกตอนสลับคลิป)
  const boxes = [];
  for (const src of ['./sprite/d0.webp', './walk/walk-d0.webp', './run/run-d0.webp', './sit/sit-front.webp']) {
    await page.evaluate((s) => { document.getElementById('hero').src = s; }, src);
    await sleep(120);
    boxes.push(await heroBox());
  }
  ok(boxes.every(w => Math.abs(w - boxes[0]) < 1), 'ความกว้างกล่องตัวละครคงที่: ' + boxes.map(w => Math.round(w)).join(','));

  ok(errors.length === 0, 'ไม่มี error ในคอนโซล: ' + errors.length);
  await browser.close();
  console.log(fails ? 'สรุป: ล้ม ' + fails : 'สรุป: ผ่านทั้งหมด');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
