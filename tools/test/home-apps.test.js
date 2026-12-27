/* แอปจริงบนหน้าโฮม (H2c-H2d): หน้าตั้งค่า ร้านแอป และการจัดตารางหน้าโฮม
   - หน้าตั้งค่า: แสดงข้อมูลเครื่องจากสะพาน NinoSettings, ค่าวอลเปเปอร์/คอลัมน์/ขนาดไอคอนบันทึกลงที่เก็บของแอป, ปุ่มกลับเรียก close
   - หน้าตั้งค่าไม่มีสะพาน: แสดง "ไม่มีการเชื่อมต่อ" โดยไม่มี error
   - ร้านแอป: แสดงรายการแอปที่เปิดได้, แตะแล้วเรียก launchApp, เลือก .apk, อนุญาตการติดตั้ง, สถานะจากฝั่งแอป, รายการว่าง
   - หน้าโฮม: อ่านคอลัมน์และขนาดไอคอนที่ตั้งไว้ (5 คอลัมน์ ไอคอน L ไม่ล้นจอ) และ refresh() โหลดแอปที่ติดตั้งใหม่
   - ทุกหน้า: console error = 0, pageerror = 0, ไม่มีคำขอออกนอกไฟล์ของแอป
   รัน: node tools/test/home-apps.test.js */
'use strict';
const path = require('path');
const { pathToFileURL } = require('url');

const ASSETS = path.join(__dirname, '..', '..', 'android', 'app', 'src', 'main', 'assets');
const HOME = path.join(ASSETS, 'home', 'index.html');
const SETTINGS = path.join(ASSETS, 'settings', 'index.html');
const STORE = path.join(ASSETS, 'store', 'index.html');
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

  async function open(file, initScript, arg) {
    const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, hasTouch: false });
    await ctx.addInitScript(initScript, arg);
    const page = await ctx.newPage();
    const errors = [];
    const external = [];
    page.on('pageerror', e => errors.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
    page.on('request', r => { if (!r.url().startsWith('file:') && !r.url().startsWith('data:')) external.push(r.url()); });
    await page.goto(pathToFileURL(file).href);
    await sleep(200);
    return { ctx, page, errors, external };
  }

  const settingsBridge = (info) => {
    window.__closed = 0;
    window.NinoSettings = {
      deviceInfo() { return JSON.stringify(info); },
      close() { window.__closed += 1; }
    };
  };
  const DEVICE = { model: 'SM-S921B', manufacturer: 'samsung', android: '14', sdk: 34, appVersionName: '1.0', appVersionCode: 4120, bridgeApi: 5 };

  // 1) หน้าตั้งค่า: ข้อมูลเครื่องจากสะพาน
  {
    const s = await open(SETTINGS, settingsBridge, DEVICE);
    const { page } = s;
    const model = await page.evaluate(() => document.getElementById('model').textContent);
    const android = await page.evaluate(() => document.getElementById('android').textContent);
    const app = await page.evaluate(() => document.getElementById('app').textContent);
    check('แสดงรุ่นเครื่องจากสะพาน', model === 'SM-S921B', model);
    check('แสดงเวอร์ชัน Android และ API', android === '14 (API 34)', android);
    check('แสดงเวอร์ชัน NINO และรหัสบิลด์', app === '1.0 (4120)', app);
    check('แสดงเวอร์ชันสะพาน', (await page.evaluate(() => document.getElementById('bridge').textContent)) === 'เวอร์ชัน 5');
    await s.ctx.close();
  }

  // 2) หน้าตั้งค่า: ตั้งค่าแล้วบันทึกลงที่เก็บของแอป และกลับด้วย close
  {
    const s = await open(SETTINGS, settingsBridge, DEVICE);
    const { page, errors, external } = s;
    await page.getByRole('button', { name: 'วอลเปเปอร์ ดำสนิท' }).click();
    check('เลือกวอลเปเปอร์บันทึกค่า 3', (await page.evaluate(() => localStorage.getItem('nino.home.wallpaper'))) === '3');
    check('ปุ่มวอลเปเปอร์ที่เลือกแสดงสถานะกดแล้ว', (await page.getByRole('button', { name: 'วอลเปเปอร์ ดำสนิท' }).getAttribute('aria-pressed')) === 'true');
    await page.getByRole('button', { name: '5', exact: true }).click();
    check('เลือก 5 คอลัมน์บันทึกค่า', (await page.evaluate(() => localStorage.getItem('nino.home.columns'))) === '5');
    await page.getByRole('button', { name: 'L', exact: true }).click();
    check('เลือกขนาดไอคอน L บันทึกค่า', (await page.evaluate(() => localStorage.getItem('nino.home.iconSize'))) === 'l');
    await page.getByRole('button', { name: 'กลับ' }).click();
    check('ปุ่มกลับเรียกสะพาน close', (await page.evaluate(() => window.__closed)) === 1);
    check('หน้าตั้งค่าไม่มี error', errors.length === 0, errors.join(' | '));
    check('หน้าตั้งค่าไม่มีคำขอออกนอก', external.length === 0, external.join(' , '));
    await s.ctx.close();
  }

  // 3) หน้าตั้งค่าไม่มีสะพาน: แสดงว่าไม่มีการเชื่อมต่อ ไม่มี error
  {
    const s = await open(SETTINGS, () => {}, null);
    const { page, errors } = s;
    const bridge = await page.evaluate(() => document.getElementById('bridge').textContent);
    check('ไม่มีสะพานแสดงว่าไม่มีการเชื่อมต่อ', bridge === 'ไม่มีการเชื่อมต่อ', bridge);
    check('ไม่มีสะพานไม่เกิด error', errors.length === 0, errors.join(' | '));
    await s.ctx.close();
  }

  const storeBridge = (apps) => {
    window.__launched = [];
    window.__store = { pick: 0, permit: 0, closed: 0 };
    window.NinoStore = {
      listApps() { return JSON.stringify(apps); },
      launchApp(pkg) { window.__launched.push(pkg); },
      pickApk() { window.__store.pick += 1; },
      openInstallPermission() { window.__store.permit += 1; },
      close() { window.__store.closed += 1; }
    };
  };
  const APPS = [{ id: 'com.example.a', label: 'แอปA' }, { id: 'com.example.b', label: 'แอปB' }];

  // 4) ร้านแอป: แสดงรายการ แตะเปิดแอป
  {
    const s = await open(STORE, storeBridge, APPS);
    const { page, errors, external } = s;
    const rows = await page.evaluate(() => document.querySelectorAll('#apps .app').length);
    check('แสดงแอปที่เปิดได้ 2 รายการ', rows === 2, 'รายการ = ' + rows);
    check('ไม่แสดงข้อความว่างเมื่อมีแอป', (await page.evaluate(() => document.getElementById('apps-empty').hidden)) === true);
    await page.getByRole('button', { name: 'เปิด แอปB' }).click();
    const launched = await page.evaluate(() => window.__launched.slice());
    check('แตะแอปเรียก launchApp ด้วยชื่อแพ็กเกจ', launched.length === 1 && launched[0] === 'com.example.b', JSON.stringify(launched));
    await s.ctx.close();
  }

  // 5) ร้านแอป: เลือกไฟล์ .apk ขออนุญาต สถานะ และกลับ
  {
    const s = await open(STORE, storeBridge, APPS);
    const { page, errors, external } = s;
    await page.getByRole('button', { name: 'เลือกไฟล์ .apk' }).click();
    check('ปุ่มเลือกไฟล์เรียก pickApk', (await page.evaluate(() => window.__store.pick)) === 1);
    await page.evaluate(() => window.ninoStore.status('กำลังคัดลอกไฟล์…'));
    check('แสดงสถานะที่ฝั่งแอปส่งมา', (await page.evaluate(() => document.getElementById('status').textContent)) === 'กำลังคัดลอกไฟล์…');
    await page.evaluate(() => window.ninoStore.status('ก'.repeat(500)));
    const len = await page.evaluate(() => document.getElementById('status').textContent.length);
    check('ข้อความสถานะยาวเกินถูกตัดไม่เกิน 200 ตัวอักษร', len <= 200, 'ความยาว = ' + len);
    await page.getByRole('button', { name: 'อนุญาตการติดตั้งจากแอปนี้' }).click();
    check('ปุ่มอนุญาตเรียก openInstallPermission', (await page.evaluate(() => window.__store.permit)) === 1);
    await page.getByRole('button', { name: 'กลับ' }).click();
    check('ปุ่มกลับเรียก close', (await page.evaluate(() => window.__store.closed)) === 1);
    check('ร้านแอปไม่มี error', errors.length === 0, errors.join(' | '));
    check('ร้านแอปไม่มีคำขอออกนอก', external.length === 0, external.join(' , '));
    await s.ctx.close();
  }

  // 6) ร้านแอป: ไม่มีแอปเลย แสดงข้อความว่าง
  {
    const s = await open(STORE, storeBridge, []);
    const hidden = await s.page.evaluate(() => document.getElementById('apps-empty').hidden);
    check('ไม่มีแอปแสดงข้อความว่าง', hidden === false);
    await s.ctx.close();
  }

  // 7) หน้าโฮม: อ่านคอลัมน์ 5 และไอคอน L ที่ตั้งไว้ ไม่ล้นจอ
  {
    const init = (apps) => {
      window.__apps = apps;
      window.__launched = [];
      window.__ndsOpened = 0;
      window.NinoHome = {
        openNino() {}, openSettings() {}, openStore() {},
        openNds() { window.__ndsOpened++; },
        listApps() { return JSON.stringify(window.__apps); },
        launchApp(id) { window.__launched.push(id); }
      };
    };
    const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, hasTouch: false });
    await ctx.addInitScript(init, []);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
    // ตั้งค่าก่อนหน้าโหลดทุกครั้ง (ไม่ใช้ reload ซึ่งเคยทำให้ค่าไม่ทันเมื่อเครื่องรันหลายชุด)
    await page.addInitScript(() => { try { localStorage.setItem('nino.home.columns', '5'); localStorage.setItem('nino.home.iconSize', 'l'); } catch (e) { } });
    await page.goto(pathToFileURL(HOME).href, { waitUntil: 'load' });
    await sleep(200);
    check('NDS ถูกปักเป็นแอปบนแถบหน้าโฮม', await page.locator('#dock-nds').count() === 1);
    await page.locator('#dock-nds').click();
    check('แตะแอป NDS บนหน้าโฮมเรียกสะพานเปิด NDS', await page.evaluate(() => window.__ndsOpened) === 1);
    // H3: แอปที่เหลืออยู่ในลิ้นชัก ตั้งค่าคอลัมน์และขนาดไอคอนมีผลกับลิ้นชัก
    await page.evaluate(() => window.ninoHomeGrid.openDrawer());
    // รอให้ลิ้นชักจัดคอลัมน์เสร็จ (เดิมใช้ sleep 300 ms ซึ่งล้มเมื่อเครื่องทดสอบรันหลายชุดพร้อมกัน)
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.drawer-grid')).gridTemplateColumns.split(' ').length === 5, null, { timeout: 4000 }).catch(() => {});
    check('NDS ไม่ซ้ำเป็นรายการที่สองในลิ้นชัก', await page.locator('#drawer-grid [data-app="nds"]').count() === 0);
    const cols = await page.evaluate(() => getComputedStyle(document.querySelector('.drawer-grid')).gridTemplateColumns.split(' ').length);
    check('ตั้งค่า 5 คอลัมน์แล้วลิ้นชักมี 5 คอลัมน์', cols === 5, 'คอลัมน์ = ' + cols);
    const iconW = await page.evaluate(() => Math.round(document.querySelector('#drawer-grid .icon').getBoundingClientRect().width));
    check('ไอคอนขนาด L ไม่กว้างเกินช่องตาราง (ไม่ล้นจอ)', iconW <= 412, 'กว้าง = ' + iconW);
    const noHScroll = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
    check('หน้าโฮมไม่เลื่อนแนวนอนเกินจอเมื่อใช้ 5 คอลัมน์และไอคอน L', noHScroll);
    check('หน้าโฮมมี 4 ผนังไม่ว่าตั้งค่าตารางอย่างไร', (await page.evaluate(() => window.ninoHomeGrid.faceCount())) === 4);
    await page.evaluate(() => window.ninoHomeGrid.closeDrawer());
    await sleep(300);

    // 8) refresh(): โหลดแอปที่ติดตั้งใหม่เข้าลิ้นชักต่อจากแอประบบ 2 รายการ
    await page.evaluate(() => { window.__apps = [{ id: 'com.example.c', label: 'แอปC' }]; window.ninoHomeGrid.refresh(); });
    await sleep(100);
    const tiles = await page.evaluate(() => [...document.querySelectorAll('#drawer-grid .tile')].map(t => t.getAttribute('aria-label')));
    check('refresh() แสดงแอปที่ติดตั้งใหม่ในลิ้นชักต่อจากแอประบบ', tiles.length === 3 && tiles[2] === 'แอปC', tiles.join(' | '));
    await page.evaluate(() => window.ninoHomeGrid.openDrawer());
    await sleep(300);
    await page.locator('#drawer-grid').getByRole('button', { name: 'แอปC' }).click();
    check('แตะแอปหลัง refresh เรียก launchApp', (await page.evaluate(() => window.__launched.join(','))) === 'com.example.c');
    check('หน้าโฮมที่มีแอปติดตั้งไม่มี error', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // 9) วอลเปเปอร์ของฉัน: เลือกรูปในหน้าตั้งค่า ย่อและเก็บในเครื่อง แล้วลบได้
  const PNG_B64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
  {
    const s = await open(SETTINGS, settingsBridge, DEVICE);
    const { page, errors } = s;
    check('ตอนยังไม่มีรูปของฉัน ปุ่มลบถูกซ่อน', (await page.evaluate(() => document.getElementById('clear-wp').hidden)) === true);
    await page.setInputFiles('#file-wp', { name: 'me.png', mimeType: 'image/png', buffer: Buffer.from(PNG_B64, 'base64') });
    await page.waitForFunction(() => (localStorage.getItem('nino.home.wallpaperCustom') || '').indexOf('data:image/jpeg') === 0, null, { timeout: 5000 }).catch(() => {});
    const stored = await page.evaluate(() => localStorage.getItem('nino.home.wallpaperCustom') || '');
    check('รูปที่เลือกถูกย่อเป็น JPEG และเก็บในเครื่อง', stored.indexOf('data:image/jpeg') === 0, stored.slice(0, 24));
    check('เลือกรูปแล้วตั้งเป็นวอลเปเปอร์ที่ 5 ทันที', (await page.evaluate(() => localStorage.getItem('nino.home.wallpaper'))) === '4');
    check('มีช่องรูปของฉันหนึ่งช่องและปุ่มลบแสดง', await page.evaluate(() => document.querySelectorAll('#swatches .custom').length === 1 && document.getElementById('clear-wp').hidden === false));
    await page.evaluate(() => localStorage.setItem('nino.home.wallpaper', '0'));
    await page.locator('#swatches .custom').click();
    check('แตะช่องรูปของฉันตั้งค่าเป็นวอลเปเปอร์ที่ 5', (await page.evaluate(() => localStorage.getItem('nino.home.wallpaper'))) === '4');
    await page.getByRole('button', { name: 'ลบ', exact: true }).click();
    check('ลบรูปของฉันแล้วเอาออกจากเครื่อง', (await page.evaluate(() => localStorage.getItem('nino.home.wallpaperCustom'))) === null);
    check('ลบแล้ววอลเปเปอร์กลับเป็นแบบแรก', (await page.evaluate(() => localStorage.getItem('nino.home.wallpaper'))) === '0');
    check('ลบแล้วปุ่มลบถูกซ่อนและไม่มีช่องรูปของฉัน', await page.evaluate(() => document.getElementById('clear-wp').hidden === true && document.querySelectorAll('#swatches .custom').length === 0));
    check('หน้าตั้งค่าเลือกและลบรูปไม่มี error', errors.length === 0, errors.join(' | '));
    await s.ctx.close();
  }

  // 9b) หน้าโฮมรับรูปของฉัน: โหลดใหม่เห็นหน้าที่ 5 และ refresh() เมื่อกลับจากแอปตั้งค่า
  {
    const homeBridge = () => {
      window.NinoHome = {
        openNino() {}, openSettings() {}, openStore() {},
        listApps() { return '[]'; }, launchApp() {}
      };
    };
    const s = await open(HOME, homeBridge);
    const { page, errors } = s;
    check('ไม่มีรูปของฉัน หน้าโฮมมี 4 ผนัง', (await page.evaluate(() => window.ninoHomeGrid.faceCount())) === 4);
    await page.evaluate((url) => {
      localStorage.setItem('nino.home.wallpaperCustom', url);
      localStorage.setItem('nino.home.wallpaper', '4');
    }, 'data:image/png;base64,' + PNG_B64);
    await page.evaluate(() => window.ninoHomeGrid.refresh());
    await sleep(200);
    check('หลังมีรูปของฉัน refresh() ตั้งรูปเป็นฉากหลังของห้อง', (await page.evaluate(() => document.getElementById('stage').classList.contains('has-backdrop'))) === true);
    check('ฉากหลังใช้รูปของฉันที่บันทึกไว้', (await page.evaluate(() => document.getElementById('stage').style.backgroundImage.indexOf('data:image/png') >= 0)) === true);
    await page.evaluate(() => localStorage.removeItem('nino.home.wallpaperCustom'));
    await page.evaluate(() => window.ninoHomeGrid.refresh());
    await sleep(200);
    check('ลบรูปแล้ว refresh() เอาฉากหลังออก', (await page.evaluate(() => !document.getElementById('stage').classList.contains('has-backdrop'))) === true);
    check('หน้าโฮมที่ใช้รูปของฉันไม่มี error', errors.length === 0, errors.join(' | '));
    await s.ctx.close();
  }

  await browser.close();
  const fail = results.filter(([, ok]) => !ok).length;
  console.log(`สรุป: ${results.length - fail}/${results.length} ผ่าน`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('ผิดพลาด: ' + e.message); process.exit(1); });
