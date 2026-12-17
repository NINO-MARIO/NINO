/* หน้าโฮม NINO (เฟส 3 ย่อย): เอฟเฟกต์เดินเข้าประตู
   - เดินเข้าประตูที่เปิดแล้ว: ห้องเลื่อนเข้าหาจอ (translateZ) และตัวละครจางหาย
   - ออกจากห้อง: ห้องกลับที่เดิม ตัวละครกลับมาแสดง
   - ไม่มี error ในคอนโซล
   รัน: node tools/test/home-enter-anim.test.js */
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
  const ready = await page.evaluate(() => window.ninoHomeGrid.sceneReady());
  ok(ready === true, 'ฉากโหลดครบก่อนเริ่มทดสอบ');

  await page.getByRole('button', { name: 'สวิตช์ประตู 1' }).click();
  ok(await page.evaluate(() => window.ninoHomeGrid.doorOpen(0)), 'กดสวิตช์ประตู 1 แล้วประตูเปิด');

  await page.evaluate(() => window.ninoHomeGrid.setJoystick(0, -1));
  for (let i = 0; i < 80 && (await page.evaluate(() => window.ninoHomeGrid.insideRoom())) < 0; i++) await sleep(60);
  await page.evaluate(() => window.ninoHomeGrid.stopJoystick());
  ok((await page.evaluate(() => window.ninoHomeGrid.insideRoom())) === 0, 'เดินถึงประตูที่เปิดแล้วเข้าห้องที่ 1');

  const inT = await page.$eval('#room', el => el.style.transform);
  ok(inT.includes('translateZ(700px)'), 'ตอนเข้าห้อง ฉากเลื่อนเข้าหาจอ: ' + inT);
  const heroIn = await page.$eval('#hero', el => el.classList.contains('entering'));
  ok(heroIn === true, 'ตอนเข้าห้อง ตัวละครอยู่ในสถานะจางหาย');
  await sleep(700);
  const heroOpacity = await page.$eval('#hero', el => getComputedStyle(el).opacity);
  ok(heroOpacity === '0', 'หลังเอฟเฟกต์ ตัวละครจางจนมองไม่เห็น (opacity = ' + heroOpacity + ')');
  await sleep(1000);
  const heroBack = await page.$eval('#hero', el => getComputedStyle(el).opacity);
  ok(heroBack === '1', 'ตัวละครกลับมาแสดงในห้อง (opacity = ' + heroBack + ')');

  await page.getByRole('button', { name: 'ออกจากห้อง' }).click();
  await sleep(700);
  ok((await page.evaluate(() => window.ninoHomeGrid.insideRoom())) === -1, 'กดออกจากห้องแล้วกลับเป็นไม่อยู่ในห้อง');
  const outT = await page.$eval('#room', el => el.style.transform);
  ok(outT.includes('translateZ(0px)'), 'ออกจากห้อง ฉากกลับที่เดิม: ' + outT);
  const heroOut = await page.$eval('#hero', el => ({ entering: el.classList.contains('entering'), op: getComputedStyle(el).opacity }));
  ok(heroOut.entering === false && heroOut.op === '1', 'ออกจากห้อง ตัวละครกลับมาแสดง (opacity = ' + heroOut.op + ')');

  ok(errors.length === 0, 'หน้าฉากไม่มี error' + (errors.length ? ': ' + errors.join(' | ') : ''));
  await browser.close();
  console.log(fails === 0 ? '\nผ่านทั้งหมด' : '\nไม่ผ่าน ' + fails + ' ข้อ');
  process.exit(fails === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
