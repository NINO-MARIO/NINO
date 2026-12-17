/* หน้าโฮม NINO (เฟส 3 ภายในห้อง): ภาพภายในห้อง และศัตรูโผล่จากกลางจอ
   - เข้าห้อง: ฉากผนังจางออก ภาพภายในห้องปรากฏ
   - ศัตรู 3 ตัวทยอยโผล่จากกลางจอ ขนาดโตเต็มตัว
   - ออกจากห้อง: ภาพภายในห้องหาย ศัตรูถูกเก็บ
   - ไม่มี error ในคอนโซล
   รัน: node tools/test/home-room-scene.test.js */
'use strict';
const path = require('path');
const { pathToFileURL } = require('url');

const ROOT = path.join(__dirname, '..', '..');
const PAGE = path.join(ROOT, 'android', 'app', 'src', 'main', 'assets', 'home', 'index.html');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

function loadPlaywright() {
  const tries = ['playwright', '/opt/npm-tools/node_modules/playwright', path.join(process.env.HOME || '', '.npm-global/lib/node_modules/playwright')];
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
  await page.waitForFunction(() => window.ninoHomeGrid && (window.ninoHomeGrid.sceneReady() || window.ninoHomeGrid.sceneFailed()), null, { timeout: 20000 }).catch(() => {});
  ok((await page.evaluate(() => window.ninoHomeGrid.sceneReady())) === true, 'ฉากโหลดครบก่อนเริ่มทดสอบ');

  await page.getByRole('button', { name: 'สวิตช์ประตู 1' }).click();
  await page.evaluate(() => window.ninoHomeGrid.setJoystick(0, -1));
  for (let i = 0; i < 80 && (await page.evaluate(() => window.ninoHomeGrid.insideRoom())) < 0; i++) await sleep(60);
  await page.evaluate(() => window.ninoHomeGrid.stopJoystick());
  ok((await page.evaluate(() => window.ninoHomeGrid.insideRoom())) === 0, 'เข้าห้องที่ 1 แล้ว');

  ok(await page.$eval('#stage', el => el.classList.contains('inside')), 'ขณะอยู่ในห้อง หน้าจอมีสถานะ inside');
  await sleep(800);
  const interiorOp = await page.$eval('#interior', el => getComputedStyle(el).opacity);
  ok(interiorOp === '1', 'ภาพภายในห้องปรากฏ (opacity = ' + interiorOp + ')');
  const sceneOp = await page.$eval('#scene', el => getComputedStyle(el).opacity);
  ok(sceneOp === '0', 'ผนังฉากจางออกหลังเข้าห้อง (opacity = ' + sceneOp + ')');

  await sleep(3000);
  const enemies = await page.$$eval('#enemies .enemy', els => els.map(el => ({ on: el.classList.contains('on'), t: getComputedStyle(el).transform })));
  ok(enemies.length === 3, 'ศัตรูทยอยโผล่ครบ 3 ตัว (ได้ ' + enemies.length + ')');
  ok(enemies.every(e => e.on), 'ศัตรูทุกตัวอยู่ในสถานะโผล่แล้ว');
  const scales = enemies.map(e => { const m = /matrix\(([^,]+)/.exec(e.t); return m ? parseFloat(m[1]) : 0; });
  ok(scales.every(v => v > 0.95), 'ศัตรูโตเต็มขนาด (scale = ' + scales.map(v => v.toFixed(2)).join(', ') + ')');

  await page.getByRole('button', { name: 'ออกจากห้อง' }).click();
  await sleep(800);
  ok(!(await page.$eval('#stage', el => el.classList.contains('inside'))), 'ออกจากห้องแล้ว หน้าจอไม่มีสถานะ inside');
  ok((await page.$eval('#interior', el => getComputedStyle(el).opacity)) === '0', 'ภาพภายในห้องหายหลังออก');
  ok((await page.$$eval('#enemies .enemy', els => els.length)) === 0, 'ศัตรูถูกเก็บหลังออกจากห้อง');

  ok(errors.length === 0, 'หน้าฉากไม่มี error' + (errors.length ? ': ' + errors.join(' | ') : ''));
  await browser.close();
  console.log(fails === 0 ? '\nผ่านทั้งหมด' : '\nไม่ผ่าน ' + fails + ' ข้อ');
  process.exit(fails === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
