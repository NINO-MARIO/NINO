/* หน้าโฮม NINO (เฟส 4): การต่อสู้ในห้อง
   - ถือปืน/วางปืน, ยิง (ยิงโดนศัตรูที่อยู่ใกล้ตัว), หลบหลังบังเกอร์
   - ศัตรูที่วิ่งถึงตัวจะทำให้เสียหัวใจ ถ้าไม่ได้หลบ และแพ้เมื่อหมด
   - เริ่มใหม่หลังแพ้ได้
   - ไม่มี error ในคอนโซล
   รัน: node tools/test/home-combat.test.js */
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
  const st = (page) => page.evaluate(() => window.ninoHomeGrid.combatState());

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
  const s0 = await st(page);
  ok(s0 && s0.hp === 3 && s0.armed === false, 'เข้าห้องแล้วหัวใจเต็ม 3 และยังไม่ถือปืน');
  ok((await page.isDisabled('#btn-fire')) === true, 'ยังยิงไม่ได้ก่อนถือปืน');

  // ถือปืนแล้วเล็งตรงกลาง ยิงโดนศัตรูที่ใกล้ตัว
  await page.click('#btn-hand');
  await sleep(300);
  ok((await st(page)).armed === true, 'กดถือปืนแล้วสถานะถือปืน');
  ok((await page.getAttribute('#hero', 'src')).includes('./combat/idle-'), 'ตอนถือปืนตัวละครใช้ท่ารอพร้อมยิง');
  // ถือปืนแล้วขยับไม่ได้ แต่หมุนทิศได้
  await page.evaluate(() => window.ninoHomeGrid.setHeroX(195));
  const lockX0 = await page.evaluate(() => window.ninoHomeGrid.heroPos().x);
  await page.evaluate(() => window.ninoHomeGrid.setJoystick(1, 0));
  await sleep(400);
  const lockX1 = await page.evaluate(() => window.ninoHomeGrid.heroPos().x);
  ok(await page.evaluate(() => window.ninoHomeGrid.armedLocked()) === true, 'ถือปืนอยู่ ระบบล็อกการเดิน');
  ok(Math.abs(lockX1 - lockX0) < 0.5, 'ถือปืนแล้วจอยสติ๊กไม่ทำให้ตัวละครขยับ (' + lockX0 + ' -> ' + lockX1 + ')');
  await page.evaluate(() => window.ninoHomeGrid.setJoystick(-1, 0));
  const faceL = await page.evaluate(() => window.ninoHomeGrid.heroFacing());
  await page.evaluate(() => window.ninoHomeGrid.setJoystick(1, 0));
  const faceR = await page.evaluate(() => window.ninoHomeGrid.heroFacing());
  ok(faceL !== faceR, 'ถือปืนแล้วหมุนทิศตัวละครได้ (ซ้าย ' + faceL + ' ขวา ' + faceR + ')');
  await page.evaluate(() => window.ninoHomeGrid.stopJoystick());
  await sleep(2200);
  ok((await page.evaluate(() => window.ninoHomeGrid.autoAimTarget())) !== null, 'ออโต้เล็งจับเป้าศัตรูได้ขณะถือปืน');
  await page.click('#btn-fire');
  await sleep(100);
  ok(await page.$eval('#hero', el => el.classList.contains('muzzle')), 'กดยิงแล้วตัวละครมีแสงปากกระบอกปืน');
  ok(((await st(page)).kills) >= 1, 'ยิงโดนศัตรูที่อยู่ใกล้ตัว (ฆ่า ' + (await st(page)).kills + ')');
  await sleep(900);

  // วางปืนแล้วกลับมาเดินได้ จากนั้นถือปืนใหม่
  await page.click('#btn-hand');
  await sleep(200);
  ok((await page.evaluate(() => window.ninoHomeGrid.armedLocked())) === false, 'วางปืนแล้วไม่ล็อกการเดิน');
  const freeX0 = await page.evaluate(() => window.ninoHomeGrid.heroPos().x);
  await page.evaluate(() => window.ninoHomeGrid.setJoystick(1, 0));
  await sleep(400);
  await page.evaluate(() => window.ninoHomeGrid.stopJoystick());
  const freeX1 = await page.evaluate(() => window.ninoHomeGrid.heroPos().x);
  ok(Math.abs(freeX1 - freeX0) > 1, 'วางปืนแล้วเดินได้ (' + freeX0 + ' -> ' + freeX1 + ')');
  await page.click('#btn-hand');
  await sleep(200);

  // หลบหลังบังเกอร์ที่กลางจอ: ศัตรูที่วิ่งมาไม่ทำให้หัวใจลด
  await page.click('#btn-cover');
  await sleep(200);
  ok((await st(page)).covered === true, 'กดหลบแล้วอยู่ในสถานะหลบ');
  ok((await page.getAttribute('#hero', 'src')).includes('./combat/cover-'), 'ตอนหลบตัวละครใช้ท่าหมอบ');
  await sleep(9000);
  const hpCovered = (await st(page)).hp;
  ok(hpCovered === 3, 'หลบหลังบังเกอร์แล้วหัวใจไม่ลด (ได้ ' + hpCovered + ')');

  // ออกจากบังเกอร์แล้วปล่อยให้ศัตรูถึงตัว: หัวใจลด
  await page.click('#btn-cover');
  await page.evaluate(() => window.ninoHomeGrid.setHeroX(60));
  await sleep(9500);
  const lost = await st(page);
  ok(lost.hp < 3, 'ไม่ได้หลบแล้วศัตรูถึงตัวทำให้หัวใจลด (เหลือ ' + lost.hp + ')');

  // แพ้เมื่อหัวใจหมด แล้วเริ่มใหม่ได้
  for (let i = 0; i < 40 && !(await st(page)).over; i++) await sleep(500);
  ok((await st(page)).over === true, 'หัวใจหมดแล้วสถานะแพ้');
  ok(await page.isVisible('#btn-restart'), 'แสดงปุ่มเริ่มใหม่หลังแพ้');
  await page.click('#btn-restart');
  await sleep(200);
  const again = await st(page);
  ok(again && again.hp === 3 && !again.over, 'เริ่มใหม่แล้วหัวใจเต็มและไม่อยู่ในสถานะแพ้');

  // ออกจากห้อง: การต่อสู้จบและศัตรูถูกเก็บ
  await page.getByRole('button', { name: 'ออกจากห้อง' }).click();
  await sleep(200);
  ok((await st(page)) === null, 'ออกจากห้องแล้วการต่อสู้จบ');
  ok((await page.$$eval('#enemies .enemy', els => els.length)) === 0, 'ออกจากห้องแล้วไม่มีศัตรูค้างอยู่');

  ok(errors.length === 0, 'หน้าฉากไม่มี error' + (errors.length ? ': ' + errors.join(' | ') : ''));
  await browser.close();
  console.log(fails === 0 ? '\nผ่านทั้งหมด' : '\nไม่ผ่าน ' + fails + ' ข้อ');
  process.exit(fails === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
