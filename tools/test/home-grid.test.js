/* หน้าโฮม NINO (H2a): ตารางไอคอน 4 คอลัมน์ สไลด์ไปหน้าอื่น จุดบอกหน้า และการแตะ
   - ตาราง 4 คอลัมน์บนจอโทรศัพท์ ไม่มีแนวนอนล้นหน้า
   - รายการเกิน 16 ไอคอนแบ่งเป็นหลายหน้า และสไลด์ด้วยล้อเลื่อนแนวนอนไปหน้าถัดไปได้
   - แตะ NINO เรียกสะพาน NinoHome.openNino(); แตะตั้งค่าและร้านแอปเรียก openSettings / openStore; แตะแอปที่ติดตั้งเรียก launchApp(แพ็กเกจ)
   - ไม่มีคำขอออกนอกไฟล์ของแอป, console error = 0, pageerror = 0 (ปกติ และลดการเคลื่อนไหว)
   รัน: node tools/test/home-grid.test.js */
'use strict';
const path = require('path');
const { pathToFileURL } = require('url');

const PAGE = path.join(__dirname, '..', '..', 'android', 'app', 'src', 'main', 'assets', 'home', 'index.html');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
function loadPlaywright() {
  const tries = ['playwright', '/opt/npm-tools/node_modules/playwright', path.join(process.env.HOME || '', '.npm-global/lib/node_modules/playwright')];
  for (const t of tries) { try { return require(t); } catch (e) { /* next */ } }
  throw new Error('playwright is not installed');
}

(async () => {
  const results = [];
  const check = (name, ok, extra) => { results.push([name, !!ok]); console.log((ok ? 'ผ่าน: ' : 'ไม่ผ่าน: ') + name + (extra ? ' — ' + extra : '')); };
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch();
  const url = pathToFileURL(PAGE).href;

  async function open(opts) {
    const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, hasTouch: false, ...opts.ctx });
    await ctx.addInitScript(() => {
      window.__opened = 0;
      window.__calls = [];
      window.__launched = [];
      window.NinoHome = {
        openNino() { window.__opened += 1; },
        openSettings() { window.__calls.push('openSettings'); },
        openStore() { window.__calls.push('openStore'); },
        listApps() { return '[]'; },
        launchApp(id) { window.__launched.push(id); }
      };
    });
    const page = await ctx.newPage();
    const errors = [];
    const external = [];
    page.on('pageerror', e => errors.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
    page.on('request', r => { if (!r.url().startsWith('file:') && !r.url().startsWith('data:')) external.push(r.url()); });
    await page.goto(url);
    await sleep(200);
    return { ctx, page, errors, external };
  }

  // 1) หน้าเริ่มต้น: NINO กับแอปที่ยังไม่เปิด ตาราง 4 คอลัมน์ ไม่ล้นแนวนอน
  {
    const s = await open({});
    const { page } = s;
    const cols = await page.evaluate(() => getComputedStyle(document.querySelector('.page')).gridTemplateColumns.split(' ').length);
    check('ตาราง 4 คอลัมน์บนจอโทรศัพท์', cols === 4, 'คอลัมน์ = ' + cols);
    const tiles = await page.evaluate(() => document.querySelectorAll('#pages .tile').length);
    check('มีไอคอนเริ่มต้น 3 รายการ (NINO, ตั้งค่า, ร้านแอป)', tiles === 3, 'จำนวน = ' + tiles);
    const nino = await page.locator('#pages').getByRole('button', { name: 'NINO' }).count();
    check('มีปุ่ม NINO ที่เข้าถึงได้ด้วยชื่อ', nino === 1);
    const noHScroll = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
    check('หน้าไม่มีการเลื่อนแนวนอนเกินจอ', noHScroll);
    check('หน้าเริ่มต้นมี 1 หน้า', await page.evaluate(() => window.ninoHomeGrid.pageCount()) === 1);
    await s.ctx.close();
  }

  // 2) แตะ NINO เรียกสะพาน openNino; ตั้งค่าและร้านแอปเรียกสะพานของตัวเอง; แอปที่ติดตั้งเรียก launchApp
  {
    const s = await open({});
    const { page } = s;
    await page.locator('#pages').getByRole('button', { name: 'NINO' }).click();
    check('แตะ NINO เรียกสะพาน openNino ครั้งเดียว', await page.evaluate(() => window.__opened) === 1);
    await page.locator('#pages').getByRole('button', { name: 'ตั้งค่า' }).click();
    await page.locator('#pages').getByRole('button', { name: 'ร้านแอป' }).click();
    const calls = await page.evaluate(() => window.__calls.join(','));
    check('แตะตั้งค่าและร้านแอปเรียกสะพานของแต่ละหน้า', calls === 'openSettings,openStore', calls);
    check('ไอคอนระบบไม่มีป้ายยังไม่เปิดใช้งาน', await page.getByRole('button', { name: /ยังไม่เปิดใช้งาน/ }).count() === 0);
    await page.evaluate(() => window.ninoHomeGrid.setApps([{ id: 'com.example.game', label: 'เกม' }]));
    await sleep(100);
    await page.locator('#pages').getByRole('button', { name: 'เกม' }).click();
    const launched = await page.evaluate(() => window.__launched.slice());
    check('แตะแอปที่ติดตั้งเรียก launchApp ด้วยชื่อแพ็กเกจ', launched.length === 1 && launched[0] === 'com.example.game', JSON.stringify(launched));
    await s.ctx.close();
  }

  // 3) 40 รายการ: แบ่ง 3 หน้า (16, 16, 8) และสไลด์ไปหน้าถัดไปด้วยล้อเลื่อนแนวนอน
  {
    const s = await open({});
    const { page } = s;
    const list = [{ id: 'nino', label: 'NINO' }];
    for (let i = 1; i < 40; i++) list.push({ id: 'app' + i, label: 'แอป' + i });
    await page.evaluate((l) => window.ninoHomeGrid.setApps(l), list);
    await sleep(150);
    const pages = await page.evaluate(() => window.ninoHomeGrid.pageCount());
    check('40 ไอคอนแบ่งเป็น 3 หน้า', pages === 3, 'หน้า = ' + pages);
    const dots = await page.evaluate(() => document.querySelectorAll('.dot').length);
    check('จุดบอกหน้ามี 3 จุด', dots === 3, 'จุด = ' + dots);
    await page.mouse.move(206, 450);
    await page.mouse.wheel(380, 0);
    await sleep(900);
    const now = await page.evaluate(() => window.ninoHomeGrid.currentPage());
    check('ล้อเลื่อนแนวนอนพาไปหน้า 2', now === 1, 'หน้าปัจจุบัน = ' + now);
    const active = await page.evaluate(() => [...document.querySelectorAll('.dot')].findIndex(d => d.getAttribute('aria-current') === 'true'));
    check('จุดหน้าปัจจุบันตรงกับหน้าที่สไลด์ไป', active === 1, 'จุดที่ใช้งาน = ' + active);
    await s.ctx.close();
  }

  // 4) รายการแปลกปลอม (ไม่มี id หรือ label) ถูกคัดออก และข้อความแทรกโค้ดไม่ถูกรัน
  {
    const s = await open({});
    const { page } = s;
    await page.evaluate(() => window.ninoHomeGrid.setApps([
      { id: 'ok', label: 'ปกติ' }, { label: 'ไม่มี id' }, { id: 'x' }, null,
      { id: 'evil', label: '<img src=x onerror="window.__xss=1">' }
    ]));
    await sleep(100);
    const n = await page.evaluate(() => document.querySelectorAll('#pages .tile').length);
    const xss = await page.evaluate(() => window.__xss === 1);
    check('คัดรายการที่ไม่ครบออก เหลือ 3 ระบบ + 2 ที่ถูกต้อง = 5 รายการ', n === 5, 'จำนวน = ' + n);
    check('ข้อความที่มีแท็ก HTML ไม่ถูกรัน', !xss);
    await s.ctx.close();
  }

  // 5) ลดการเคลื่อนไหว และไม่มีคำขอออกนอก / error ในทุกเซสชัน
  {
    const s = await open({ ctx: { reducedMotion: 'reduce' } });
    const { page, errors, external } = s;
    await page.locator('#pages').getByRole('button', { name: 'NINO' }).click();
    await sleep(300);
    check('ลดการเคลื่อนไหว: ทำงานได้ ไม่มี error', errors.length === 0, errors.join(' | '));
    check('ไม่มีคำขอออกนอกไฟล์ของแอป', external.length === 0, external.join(' , '));
    await s.ctx.close();
  }
  {
    const s = await open({});
    const { errors, external, ctx } = s;
    await sleep(300);
    check('ปกติ: console error = 0 และ pageerror = 0', errors.length === 0, errors.join(' | '));
    check('ปกติ: ไม่มีคำขอออกนอกไฟล์ของแอป', external.length === 0, external.join(' , '));
    await ctx.close();
  }

  // 6) วอลเปเปอร์ (H2b): กดค้างบนพื้นที่ว่างเปิดแผ่น, กดค้างบนไอคอนไม่เปิด, เลือกแล้วจำไว้ข้ามการเปิดใหม่, ค่าเสียหายใช้ค่าเริ่มต้น
  {
    const s = await open({});
    const { page, errors, external, ctx } = s;
    const tileBox = await page.locator('#pages .tile').first().boundingBox();
    await page.mouse.move(tileBox.x + tileBox.width / 2, tileBox.y + tileBox.height / 2);
    await page.mouse.down();
    await sleep(900);
    await page.mouse.up();
    check('กดค้างบนไอคอนไม่เปิดแผ่นวอลเปเปอร์', !(await page.evaluate(() => document.getElementById('sheet').classList.contains('open'))));

    await page.mouse.move(206, 760);
    await page.mouse.down();
    await sleep(900);
    await page.mouse.up();
    const opened = await page.evaluate(() => document.getElementById('sheet').classList.contains('open'));
    check('กดค้างบนพื้นที่ว่างเปิดแผ่นวอลเปเปอร์', opened);
    await page.keyboard.press('Escape');
    check('กด Escape ปิดแผ่นวอลเปเปอร์', !(await page.evaluate(() => document.getElementById('sheet').classList.contains('open'))));

    await page.mouse.move(206, 760);
    await page.mouse.down();
    await sleep(900);
    await page.mouse.up();
    await page.getByRole('button', { name: 'วอลเปเปอร์ เขียวมรกต' }).click();
    const cls = await page.evaluate(() => document.body.className);
    check('เลือกเขียวมรกตแล้วเปลี่ยนพื้นหลัง', cls === 'wp-2', 'class = ' + cls);
    const pressed = await page.getByRole('button', { name: 'วอลเปเปอร์ เขียวมรกต' }).getAttribute('aria-pressed');
    check('ปุ่มที่เลือกแสดงสถานะกดแล้ว', pressed === 'true');

    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => document.body.className === 'wp-2', null, { timeout: 3000 }).catch(() => {});
    check('เปิดหน้าใหม่ยังจำวอลเปเปอร์ที่เลือก', (await page.evaluate(() => document.body.className)) === 'wp-2');

    await page.evaluate(() => localStorage.setItem('nino.home.wallpaper', 'x'));
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => document.body.className === 'wp-0', null, { timeout: 3000 }).catch(() => {});
    check('ค่าที่เสียหายในที่เก็บใช้ค่าเริ่มต้น', (await page.evaluate(() => document.body.className)) === 'wp-0');
    check('การเลือกวอลเปเปอร์ไม่ทำให้เกิด error', errors.length === 0, errors.join(' | '));
    check('การเลือกวอลเปเปอร์ไม่มีคำขอออกนอก', external.length === 0, external.join(' , '));
    await ctx.close();
  }


  // 7) Dock คงที่ด้านล่าง: แชทเปิดได้ เรียนและเทอร์มินัลขึ้น toast ว่ายังไม่พร้อม, นาฬิกาบนแถบสถานะ, จำหน้าล่าสุด
  {
    const s = await open({});
    const { page } = s;
    const dock = await page.evaluate(() => [...document.querySelectorAll('#dock .tile')].map(b => b.getAttribute('aria-label')));
    check('Dock มี 4 ปุ่ม: แชท เรียน เทอร์มินัล ตั้งค่า', dock.join(',') === 'แชท,เรียน,เทอร์มินัล,ตั้งค่า', dock.join(','));
    await page.locator('#dock').getByRole('button', { name: 'แชท' }).click();
    check('แตะแชทใน Dock เรียกสะพาน openNino', (await page.evaluate(() => window.__opened)) === 1);
    await page.locator('#dock').getByRole('button', { name: 'เรียน' }).click();
    await sleep(100);
    const t = await page.evaluate(() => document.getElementById('toast').textContent);
    check('แตะเรียนใน Dock ขึ้นว่ายังไม่พร้อมใช้งาน และไม่เรียกสะพาน', t.includes('ยังไม่พร้อมใช้งาน') && (await page.evaluate(() => window.__opened)) === 1, t);
    const clockText = await page.evaluate(() => document.getElementById('clock').textContent);
    check('นาฬิกาบนแถบสถานะแสดงรูปแบบ HH:MM', /^\d\d:\d\d$/.test(clockText), clockText);
    await s.ctx.close();
  }
  {
    const s = await open({});
    const { page } = s;
    const list = [{ id: 'nino', label: 'NINO' }];
    for (let i = 1; i < 40; i++) list.push({ id: 'app' + i, label: 'แอป' + i });
    await page.evaluate((l) => { sessionStorage.setItem('nino.home.page', '1'); window.ninoHomeGrid.setApps(l); }, list);
    await sleep(300);
    check('กลับมาที่หน้าที่เปิดค้างไว้ล่าสุด (หน้า 2)', (await page.evaluate(() => window.ninoHomeGrid.currentPage())) === 1);
    await s.ctx.close();
  }

  // 8) สัญญาเนทีฟ-เว็บ: ปลายทาง nino://home ต้องอยู่ทั้งฝั่งเว็บและฝั่ง MainActivity, และปุ่ม NINO บนหน้าโฮมข้ามอินโทร
  {
    const root = path.join(__dirname, '..', '..');
    const read = (f) => require('fs').readFileSync(path.join(root, f), 'utf-8');
    check('อินโทรจบแล้วไป nino://home ใน NINO.apk', read('js/intro-lobby.js').includes("'nino://home'"));
    check('ปุ่มกลับในแชทชี้ไป nino://home ใน NINO.apk', read('chat.html').includes("'nino://home'"));
    const main = read('android/app/src/main/java/app/nino/MainActivity.kt');
    check('MainActivity ปิดตัวเมื่อได้รับ nino://home', main.includes('HOME_LINK') && main.includes('finish()'));
    check('MainActivity ข้ามอินโทรเมื่อเปิดจากปุ่ม NINO บนหน้าโฮม', main.includes('EXTRA_SKIP_INTRO') && main.includes('chat.html'));
    check('หน้าโฮมส่งคำสั่งข้ามอินโทร', read('android/app/src/main/java/app/nino/HomeActivity.kt').includes('EXTRA_SKIP_INTRO'));
  }

  await browser.close();
  const fail = results.filter(([, ok]) => !ok).length;
  console.log(`สรุป: ${results.length - fail}/${results.length} ผ่าน`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('ผิดพลาด: ' + e.message); process.exit(1); });
