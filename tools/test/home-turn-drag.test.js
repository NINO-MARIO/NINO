/* หน้าโฮม NINO (เฟส 2): ปัดหมุนฉาก 3 มิติตามนิ้ว
   - ระหว่างลาก ห้องหมุนตามระยะที่ลาก ไม่มีแอนิเมชันค้าง (transition = none)
   - ปล่อยนิ้วเกินระยะเกณฑ์: เด้งเข้าผนังถัดไป และบันทึกผนังที่หัน
   - ปัดสั้นกว่าเกณฑ์: เด้งกลับที่เดิม ผนังไม่เปลี่ยน
   - ไม่มี error ในคอนโซล
   รัน: node tools/test/home-turn-drag.test.js */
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

  const pw = loadPlaywright();
  const browser = await pw.chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(pathToFileURL(PAGE).href);
  await sleep(500);

  const roomStyle = () => page.$eval('#room', el => ({ t: el.style.transform, tr: el.style.transition }));
  
  // Movement-frame helpers must use cached geometry rather than forcing synchronous layout.
  const source = fs.readFileSync(PAGE, 'utf8');
  const syncBubble = (source.match(/function syncHomeBubble\(\) \{([\s\S]*?)\n  \}/) || [])[1] || '';
  const doorPoint = (source.match(/function doorPoint\(\) \{([\s\S]*?)\n  \}/) || [])[1] || '';
  const movementStep = (source.match(/function step\(dt\) \{([\s\S]*?)\n  \}/) || [])[1] || '';
  ok(!!syncBubble && !/getBoundingClientRect|offsetWidth|offsetHeight|clientWidth|clientHeight/.test(syncBubble), 'ติดตามบับเบิลโดยไม่บังคับคำนวณ layout ระหว่างเดิน');
  ok(!!doorPoint && !/clientWidth|clientHeight|getBoundingClientRect/.test(doorPoint), 'คำนวณตำแหน่งประตูจากขนาดฉากที่แคชไว้');
  ok(!!movementStep && !/clientWidth|clientHeight|getBoundingClientRect/.test(movementStep), 'วงจรเดินไม่อ่าน layout ซ้ำในแต่ละเฟรม');

  const start = await roomStyle();
  ok(start.t === 'rotateY(0deg)', 'เริ่มที่ผนัง 0: ' + start.t);

  // ลากไปทางซ้าย 150 px ค้างไว้ก่อนปล่อย: ห้องต้องหมุนตามนิ้วแต่ยังไม่เปลี่ยนผนัง
  await page.mouse.move(300, 400);
  await page.mouse.down();
  await page.mouse.move(250, 400, { steps: 4 });
  await page.mouse.move(150, 400, { steps: 6 });
  await sleep(60);
  const mid = await roomStyle();
  const midDeg = parseFloat((mid.t.match(/rotateY\((-?[\d.]+)deg\)/) || [])[1]);
  ok(!Number.isNaN(midDeg) && midDeg < -40 && midDeg > -80, 'ระหว่างลากห้องหมุนตามนิ้ว: ' + mid.t);
  ok(mid.tr === 'none', 'ระหว่างลากไม่มีแอนิเมชันค้าง (transition=none): "' + mid.tr + '"');

  await page.mouse.up();
  await sleep(600);
  const after = await roomStyle();
  ok(after.t === 'rotateY(-90deg)', 'ปล่อยนิ้วเกินเกณฑ์ เด้งเข้าผนังถัดไป: ' + after.t);
  ok(after.tr === '', 'หลังปล่อยกลับมาใช้แอนิเมชันของ CSS: "' + after.tr + '"');

  // ปัดสั้นกว่าเกณฑ์ 70 px: ต้องเด้งกลับ ผนังเดิม (-90)
  await page.mouse.move(300, 400);
  await page.mouse.down();
  await page.mouse.move(260, 400, { steps: 4 });
  await page.mouse.up();
  await sleep(600);
  const back = await roomStyle();
  ok(back.t === 'rotateY(-90deg)', 'ปัดสั้นเด้งกลับที่เดิม: ' + back.t);

  // ปัดไปทางขวาเกินเกณฑ์: ต้องกลับไปผนัง 0
  // เริ่มจากครึ่งขวาของจอ (ครึ่งซ้ายไม่รับการปัดหมุน)
  await page.mouse.move(210, 400);
  await page.mouse.down();
  await page.mouse.move(370, 400, { steps: 6 });
  await page.mouse.up();
  await sleep(600);
  const wrap = await roomStyle();
  ok(wrap.t === 'rotateY(0deg)', 'ปัดขวาเกินเกณฑ์กลับผนัง 0: ' + wrap.t);

  ok(errors.length === 0, 'ไม่มี error ในคอนโซล: ' + (errors.join(' | ') || 'ไม่มี'));
  await browser.close();
  console.log(fails === 0 ? '\nผ่านทั้งหมด' : '\nไม่ผ่าน ' + fails + ' รายการ');
  process.exit(fails === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
