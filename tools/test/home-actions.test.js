/* หน้าโฮม NINO (P-A1): ปุ่มนั่งและปุ่มวิ่งเล็กมุมขวาล่าง
   - กดนั่ง: เล่นคลิปนั่งหน้าตรง (sit/sit-front.webp) กดซ้ำเพื่อลุก
   - กดวิ่ง: เล่นคลิปวิ่งของทิศที่หันอยู่ (run/run-dN.webp, 56 เฟรมวนเนียน) กับที่ กดซ้ำเพื่อหยุด
   - ขยับจอยสติ๊กตอนนั่งอยู่ ท่านั่งจะถูกยกเลิก
   - ไม่มี error ในคอนโซล
   รัน: node tools/test/home-actions.test.js */
'use strict';
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

const ROOT = path.join(__dirname, '..', '..');
const HOME = path.join(ROOT, 'android', 'app', 'src', 'main', 'assets', 'home');
const PAGE = path.join(HOME, 'index.html');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

function loadPlaywright() {
  const tries = ['playwright', '/opt/npm-tools/node_modules/playwright', path.join(process.env.HOME || '', '.npm-global/lib/node_modules/playwright')];
  for (const t of tries) { try { return require(t); } catch (e) { /* next */ } }
  throw new Error('playwright is not installed');
}

(async () => {
  let fails = 0;
  const ok = (cond, msg) => { if (cond) console.log('ok   ' + msg); else { fails++; console.log('FAIL ' + msg); } };

  for (const f of ['sit/sit-front.webp', 'run/run-d4.webp', 'walk/walk-d4.webp', 'sprite/d4.webp']) {
    ok(fs.existsSync(path.join(HOME, f)), 'มีไฟล์ ' + f);
  }

  const pw = loadPlaywright();
  const browser = await pw.chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(pathToFileURL(PAGE).href);
  await sleep(400);

  const pressed = async (id) => (await page.getAttribute('#' + id, 'aria-pressed')) === 'true';
  const heroSrc = () => page.getAttribute('#hero', 'src');

  ok(await page.isVisible('#btn-sit') && await page.isVisible('#btn-run'), 'มีปุ่มนั่งและปุ่มวิ่งมองเห็นได้');
  const box = await page.locator('#btn-sit').boundingBox();
  ok(box && box.width <= 48 && box.height <= 48, 'ปุ่มเล็ก (ไม่เกิน 48 px)');

  await page.click('#btn-sit'); await sleep(150);
  ok(await pressed('btn-sit') && /sit\/sit-front\.webp/.test(await heroSrc()), 'กดนั่ง: เล่นคลิปนั่ง');
  await page.click('#btn-sit'); await sleep(150);
  ok(!(await pressed('btn-sit')) && !/sit\/sit-front\.webp/.test(await heroSrc()), 'กดนั่งซ้ำ: ลุกขึ้น');

  await page.click('#btn-run'); await sleep(150);
  ok(await pressed('btn-run') && /run\/run-d\d\.webp/.test(await heroSrc()), 'กดวิ่ง: เล่นคลิปวิ่งของทิศนั้นกับที่');
  await page.click('#btn-run'); await sleep(150);
  ok(!(await pressed('btn-run')), 'กดวิ่งซ้ำ: หยุด');

  await page.click('#btn-sit'); await sleep(150);
  await page.mouse.move(120, 600); await page.mouse.down(); await page.mouse.move(150, 600, { steps: 3 }); await page.mouse.up();
  await sleep(150);
  ok(!(await pressed('btn-sit')), 'ขยับจอยตอนนั่ง: ยกเลิกท่านั่ง');

  ok(errors.length === 0, 'ไม่มี error ในคอนโซล' + (errors.length ? ': ' + errors.join(' | ') : ''));
  await browser.close();
  console.log(fails === 0 ? 'ALL PASS' : fails + ' FAILED');
  process.exit(fails === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
