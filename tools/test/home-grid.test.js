/* หน้าโฮม NINO (H3): วอลเปเปอร์แบบปัดได้ ตัวละครควบคุมด้วยจอยสติ๊ก 8 ทิศ วาปข้ามขอบ ลิ้นชักแอป Dock และ NINO
   - ภาพนิ่ง 8 ทิศจากชุดที่ผู้ใช้วาด: จอยสติ๊กแต่ละทิศเลือกภาพที่ถูกต้อง
   - เดินชนขอบขวาแล้วปัดไปวอลเปเปอร์ถัดไป และตัวละครไปอยู่อีกฝั่ง
   - ปุ่ม "แอป" หรือปัดขึ้นจากครึ่งล่างเปิดลิ้นชัก แอปที่ติดตั้งอยู่ในลิ้นชัก (ไม่อยู่บนหน้าโฮม)
   - แตะ NINO เรียกสะพาน openNino(); เรียนและเทอร์มินัลขึ้นว่ายังไม่พร้อม; ไม่มีคำขอออกนอก; console error = 0
   รัน: node tools/test/home-grid.test.js */
'use strict';
const path = require('path');
const fs = require('fs');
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
        openNds() { window.__calls.push('openNds'); },
        openSettings() { window.__calls.push('openSettings'); },
        openStore() { window.__calls.push('openStore'); },
        openAgent(mode) { window.__calls.push('openAgent:' + mode); },
        listApps() { return '[]'; },
        launchApp(id) { window.__launched.push(id); },
        termOpen() {
          window.__calls.push('termOpen');
          window.ninoHomeTerminalOpened('t-test');
        },
        termWrite(sid, cmd) {
          window.__calls.push('termWrite:' + sid + ':' + cmd);
          window.ninoHomeTerminalOutput('mock: ' + cmd + '\n');
          window.ninoHomeTerminalDone();
        },
        termKill(sid) { window.__calls.push('termKill:' + sid); }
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

  // 1) โครงหน้าโฮม: NINO หนึ่งไอคอน Dock สี่ปุ่ม ปุ่มแอป ตัวละคร ห้องสี่ผนัง ไม่ล้นแนวนอน
  {
    const s = await open({});
    const { page } = s;
    const nino = await page.evaluate(() => document.querySelectorAll('#nino-slot .tile').length);
    check('มีไอคอน NINO บนหน้าโฮม 1 ไอคอน', nino === 1, 'จำนวน = ' + nino);
    const faces = await page.evaluate(() => window.ninoHomeGrid.faceCount());
    check('ห้องมีสี่ผนัง', faces === 4, 'ผนัง = ' + faces);
    const doorsShown = await page.evaluate(() => document.querySelectorAll('#room .door').length);
    check('มีประตูสี่บาน ผนังละหนึ่งบาน', doorsShown === 4, 'ประตู = ' + doorsShown);
        const hero = await page.evaluate(() => { const h = document.getElementById('hero'); return { w: h.naturalWidth, src: h.getAttribute('src') }; });
    check('ตัวละครโหลดภาพนิ่งได้', hero.w > 0, JSON.stringify(hero));
    check('ปุ่มเปิดลิ้นชักแอปอยู่บนแถบสถานะ', await page.getByRole('button', { name: /แอป/ }).count() === 1);
    const noHScroll = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
    check('หน้าไม่มีการเลื่อนแนวนอนเกินจอ', noHScroll);
    const appsOnHome = await page.evaluate(() => document.querySelectorAll('#pages .tile').length);
    check('บนหน้าโฮมไม่มีไอคอนแอปของผู้ใช้ (แอปอยู่ในลิ้นชัก)', appsOnHome === 0, 'จำนวน = ' + appsOnHome);
    await s.ctx.close();
  }

  // 2) จอยสติ๊ก 8 ทิศเลือกภาพนิ่งให้ถูกต้อง: E=2 NE=1 N=0 NW=7 W=6 SW=5 S=4 SE=3
  {
    const s = await open({});
    const { page } = s;
    const cases = [
      ['ขวา (ตะวันออก)', 1, 0, 2], ['ขวาบน (ตะวันออกเฉียงเหนือ)', 1, -1, 1], ['บน (เหนือ)', 0, -1, 0],
      ['ซ้ายบน (ตะวันตกเฉียงเหนือ)', -1, -1, 7], ['ซ้าย (ตะวันตก)', -1, 0, 6], ['ซ้ายล่าง (ตะวันตกเฉียงใต้)', -1, 1, 5],
      ['ล่าง (ใต้)', 0, 1, 4], ['ขวาล่าง (ตะวันออกเฉียงใต้)', 1, 1, 3]
    ];
    let okAll = true; const detail = [];
    for (const [name, dx, dy, want] of cases) {
      await page.evaluate(([x, y]) => window.ninoHomeGrid.setJoystick(x, y), [dx, dy]);
      const got = await page.evaluate(() => window.ninoHomeGrid.heroFacing());
      if (got !== want) { okAll = false; detail.push(name + ':' + got + '≠' + want); }
    }
    await page.evaluate(() => window.ninoHomeGrid.stopJoystick());
    check('จอยสติ๊กทั้ง 8 ทิศเลือกภาพนิ่งได้ถูกต้อง', okAll, detail.join(' ') || '8/8');
    await s.ctx.close();
  }

  // 3) เดินไปทางขวาจนชนขอบ: หมุนห้องไปผนังถัดไป และตัวละครไปอยู่ฝั่งซ้าย
  {
    const s = await open({});
    const { page } = s;
    await page.evaluate(() => window.ninoHomeGrid.setJoystick(1, 0));
    // รอจนหน้าเปลี่ยน แล้วอ่านตำแหน่งทันที (ก่อนตัวละครเดินต่อ)
    let pg = 0, hx = -1;
    for (let i = 0; i < 60 && pg === 0; i++) {
      await sleep(70);
      pg = await page.evaluate(() => window.ninoHomeGrid.currentFace());
      if (pg === 1) hx = await page.evaluate(() => window.ninoHomeGrid.heroPos().x);
    }
    await page.evaluate(() => window.ninoHomeGrid.stopJoystick());
    check('เดินชนขอบขวาแล้วหมุนห้องไปผนังที่ 2', pg === 1, 'ผนัง = ' + pg);
    check('ตัวละครวาปไปอยู่ฝั่งซ้ายของจอทันทีหลังหมุน', hx >= 0 && hx < 206, 'x = ' + Math.round(hx));
    await s.ctx.close();
  }

  // 4) ลิ้นชักแอป: ปุ่มเปิด/ปิด และแอปที่ติดตั้งอยู่ในลิ้นชัก แตะแล้วเรียก launchApp
  {
    const s = await open({});
    const { page } = s;
    await page.evaluate(() => window.ninoHomeGrid.setApps([{ id: 'com.example.game', label: 'เกม' }]));
    await page.getByRole('button', { name: /แอป/ }).click();
    await sleep(350);
    check('ปุ่มแอปเปิดลิ้นชัก', await page.evaluate(() => window.ninoHomeGrid.drawerOpen()));
    const inDrawer = await page.evaluate(() => [...document.querySelectorAll('#drawer-grid .tile')].map(b => b.getAttribute('aria-label')));
    check('ลิ้นชักมี NDS ร้านแอป ตั้งค่า และแอปที่ติดตั้ง', inDrawer.join(',') === 'NDS,ร้านแอป,ตั้งค่า,เกม', inDrawer.join(','));
    await page.locator('#drawer-grid').getByRole('button', { name: 'NDS' }).click();
    check('แตะ NDS เรียกสะพานเปิดแอป NDS', (await page.evaluate(() => window.__calls.includes('openNds'))));
    await page.locator('#drawer-grid').getByRole('button', { name: 'เกม' }).click();
    check('แตะแอปในลิ้นชักเรียก launchApp ด้วยชื่อแพ็กเกจ', (await page.evaluate(() => window.__launched.join(','))) === 'com.example.game');
    await page.getByRole('button', { name: 'ปิด' }).click();
    await sleep(350);
    check('ปุ่มปิดลิ้นชักทำงาน', !(await page.evaluate(() => window.ninoHomeGrid.drawerOpen())));
    await s.ctx.close();
  }

  // 5) ปัดขึ้นจากครึ่งล่างของจอเปิดลิ้นชัก (ไม่นับการเริ่มจากจอยสติ๊ก)
  {
    const s = await open({});
    const { page } = s;
    // เริ่มเหนือแถบด่วน (y 820) ไม่นับ จึงเริ่มที่ y 700 ซึ่งอยู่เหนือแถบด่วนและอยู่ในครึ่งล่าง
    await page.mouse.move(300, 700);
    await page.mouse.down();
    await page.mouse.move(300, 520, { steps: 8 });
    await page.mouse.up();
    await sleep(350);
    check('ปัดขึ้นจากครึ่งล่างเปิดลิ้นชัก', await page.evaluate(() => window.ninoHomeGrid.drawerOpen()));
    await s.ctx.close();
  }
  {
    const s = await open({});
    const { page } = s;
    await page.mouse.move(70, 740);
    await page.mouse.down();
    await page.mouse.move(70, 560, { steps: 8 });
    await page.mouse.up();
    await sleep(350);
    check('การปัดที่เริ่มจากจอยสติ๊กไม่เปิดลิ้นชัก', !(await page.evaluate(() => window.ninoHomeGrid.drawerOpen())));
    await s.ctx.close();
  }

  // 6) แตะ NINO เรียกสะพาน openNino; Dock: แชท Agent Terminal เรียน ตั้งค่า
  {
    const s = await open({});
    const { page } = s;
    await page.locator('#nino-slot').getByRole('button', { name: 'NINO' }).click();
    check('แตะ NINO เรียกสะพาน openNino ครั้งเดียว', (await page.evaluate(() => window.__opened)) === 1);
    const dock = await page.evaluate(() => [...document.querySelectorAll('#dock .tile')].map(b => b.getAttribute('aria-label')));
    check('Dock มี 5 ปุ่ม: แชท เอเจนต์ เรียน เทอร์มินัล ตั้งค่า', dock.join(',') === 'แชท,เอเจนต์,เรียน,เทอร์มินัล,ตั้งค่า', dock.join(','));
    await page.locator('#dock-pull').click();
    check('ปุ่มดึงเปิดแถบด่วนด้านบน', await page.evaluate(() => document.getElementById('dock').classList.contains('open')));
    await page.locator('#dock').getByRole('button', { name: 'เอเจนต์' }).click();
    check('แตะ Agent บน Dock เปิดโหมด Code Agent', (await page.evaluate(() => window.__calls.includes('openAgent:code'))));
    await page.locator('#dock').getByRole('button', { name: 'เรียน' }).click();
    await sleep(100);
    const t = await page.evaluate(() => document.getElementById('toast').textContent);
    check('แตะเรียนใน Dock ขึ้นว่ายังไม่พร้อมใช้งาน', t.includes('ยังไม่พร้อมใช้งาน'), t);
    await page.locator('#dock-pull').click();
    await page.locator('#dock').getByRole('button', { name: 'เทอร์มินัล' }).click();
    await sleep(100);
    check('แตะเทอร์มินัลเปิดหน้าต่างเชลล์', await page.evaluate(() => document.getElementById('home-term').classList.contains('open')));
    await page.getByRole('textbox', { name: 'คำสั่ง' }).fill('pwd');
    await page.getByRole('button', { name: 'รัน' }).click();
    await sleep(100);
    const termText = await page.evaluate(() => document.getElementById('home-term-out').textContent);
    check('เทอร์มินัลรันคำสั่งและรับผลผ่านสะพาน', termText.includes('mock: pwd'), termText);
    const clockText = await page.evaluate(() => document.getElementById('clock').textContent);
    check('นาฬิกาบนแถบสถานะแสดงรูปแบบ HH:MM', /^\d\d:\d\d$/.test(clockText), clockText);
    await s.ctx.close();
  }

  // 7) จำหน้าวอลเปเปอร์ล่าสุดข้ามการรีโหลด และค่าที่เสียหายใช้หน้าแรก
  {
    const s = await open({});
    const { page } = s;
    await page.evaluate(() => window.ninoHomeGrid.setJoystick(1, 0));
    await sleep(2600);
    await page.evaluate(() => window.ninoHomeGrid.stopJoystick());
    await page.reload({ waitUntil: 'load' });
    await sleep(300);
    check('รีโหลดแล้วยังอยู่ที่ผนังเดิม', (await page.evaluate(() => window.ninoHomeGrid.currentFace())) === 1);
    await page.evaluate(() => { sessionStorage.clear(); localStorage.setItem('nino.home.wallpaper', 'x'); });
    await page.reload({ waitUntil: 'load' });
    await sleep(300);
    check('ค่าผนังที่เสียหายเริ่มที่ผนังแรก', (await page.evaluate(() => window.ninoHomeGrid.currentFace())) === 0);
    await s.ctx.close();
  }

  // 2b) คลิปเดินของแต่ละทิศมีไฟล์ครบ และเดินแล้วใช้คลิปของทิศนั้น หยุดแล้วกลับเป็นภาพนิ่ง
  {
    const base = path.join(__dirname, '..', '..', 'android', 'app', 'src', 'main', 'assets', 'home');
    const missing = [];
    for (let d = 0; d < 8; d++) {
      for (const f of [path.join(base, 'walk', 'walk-d' + d + '.webp'), path.join(base, 'sprite', 'd' + d + '.webp')]) {
        if (!fs.existsSync(f)) missing.push(path.relative(base, f));
      }
    }
    check('มีคลิปเดินและภาพนิ่งครบ 8 ทิศ', missing.length === 0, missing.join(', ') || '16/16');
    const s = await open({});
    const { page } = s;
    await page.evaluate(() => window.ninoHomeGrid.setJoystick(0, -1)); // เหนือ = ทิศ 0
    await sleep(150);
    const walkSrc = await page.evaluate(() => document.getElementById('hero').getAttribute('src'));
    check('ตอนเดินขึ้นเหนือใช้คลิปเดินทิศ 0', walkSrc === './walk/walk-d0.webp', String(walkSrc));
    await page.evaluate(() => window.ninoHomeGrid.stopJoystick());
    await sleep(150);
    const idleSrc = await page.evaluate(() => document.getElementById('hero').getAttribute('src'));
    check('หยุดแล้วกลับเป็นภาพนิ่งทิศเดิม', idleSrc === './sprite/d0.webp', String(idleSrc));
    await s.ctx.close();
  }

  // 2c) จอยสติ๊กลอยตามนิ้วในครึ่งซ้าย: โผล่ตรงจุดแตะ ติดตามนิ้ว จางหายเมื่อไม่มีนิ้ว และไม่เปิดลิ้นชัก
  {
    const s = await open({});
    const { page } = s;
    const padState = () => page.evaluate(() => {
      const p = document.getElementById('pad');
      return { show: p.classList.contains('show'), left: parseFloat(p.style.left), top: parseFloat(p.style.top) };
    });
    const W = await page.evaluate(() => document.getElementById('stage').clientWidth);
    await page.mouse.move(100, 500);
    await page.mouse.down();
    await sleep(80);
    const a = await padState();
    check('แตะครึ่งซ้ายแล้วจอยโผล่ที่จุดแตะ', a.show && Math.abs(a.left - 100) < 2 && Math.abs(a.top - 500) < 2, JSON.stringify(a));
    await page.mouse.move(100, 200, { steps: 8 });
    await sleep(80);
    const b = await padState();
    check('ลากนิ้วขึ้น จอยตามนิ้วไปด้วย (ไม่ค้างที่จุดเดิม)', b.top < 500 - 100, 'top = ' + b.top);
    check('ติดตามนิ้วแล้วทิศยังชี้ขึ้น (ทิศ 0)', (await page.evaluate(() => window.ninoHomeGrid.heroFacing())) === 0);
    check('จอยไม่ล้นออกนอกครึ่งซ้ายของจอ', b.left <= W / 2, 'left = ' + b.left + ' / ' + (W / 2));
    await page.mouse.up();
    await sleep(200);
    check('ปล่อยนิ้วแล้วจอยยังอยู่ช่วงสั้นๆ', (await padState()).show);
    await sleep(1400);
    check('ไม่มีนิ้วบนจอนานพอแล้วจอยจางหาย', !(await padState()).show);

    // ครึ่งขวาไม่ใช่จอยสติ๊ก และการปัดขึ้นจากครึ่งขวาเปิดลิ้นชักได้
    await page.mouse.move(W - 60, 500);
    await page.mouse.down();
    await page.mouse.up();
    await sleep(200);
    check('แตะครึ่งขวาไม่เปิดจอยสติ๊ก', !(await padState()).show);
    await page.mouse.move(100, 800);
    await page.mouse.down();
    await page.mouse.move(100, 600, { steps: 8 });
    await page.mouse.up();
    await sleep(200);
    check('ปัดขึ้นที่ครึ่งซ้ายไม่เปิดลิ้นชัก', !(await page.evaluate(() => window.ninoHomeGrid.drawerOpen())));
    await page.mouse.move(W - 60, 800);
    await page.mouse.down();
    await page.mouse.move(W - 60, 600, { steps: 8 });
    await page.mouse.up();
    await sleep(200);
    check('ปัดขึ้นที่ครึ่งขวาเปิดลิ้นชัก', await page.evaluate(() => window.ninoHomeGrid.drawerOpen()));
    await s.ctx.close();
  }

  // 8) รายการแปลกปลอมในลิ้นชักถูกคัดออก และข้อความแทรกโค้ดไม่ถูกรัน
  {
    const s = await open({});
    const { page } = s;
    await page.evaluate(() => window.ninoHomeGrid.setApps([
      { id: 'ok', label: 'ปกติ' }, { label: 'ไม่มี id' }, { id: 'x' }, null,
      { id: 'evil', label: '<img src=x onerror="window.__xss=1">' }
    ]));
    await sleep(100);
    const n = await page.evaluate(() => document.querySelectorAll('#drawer-grid .tile').length);
    const xss = await page.evaluate(() => window.__xss === 1);
    check('คัดรายการที่ไม่ครบออก เหลือ 2 ระบบ + 2 ที่ถูกต้อง = 4 รายการ', n === 4, 'จำนวน = ' + n);
    check('ข้อความที่มีแท็ก HTML ไม่ถูกรัน', !xss);
    await s.ctx.close();
  }

  // 9) ลดการเคลื่อนไหว และไม่มีคำขอออกนอก / error ในทุกเซสชัน
  {
    const s = await open({ ctx: { reducedMotion: 'reduce' } });
    const { page, errors, external } = s;
    await page.evaluate(() => window.ninoHomeGrid.setJoystick(0, -1));
    await sleep(400);
    await page.evaluate(() => window.ninoHomeGrid.stopJoystick());
    check('ลดการเคลื่อนไหว: ทำงานได้ ไม่มี error', errors.length === 0, errors.join(' | '));
    check('ลดการเคลื่อนไหว: ไม่มีคำขอออกนอกไฟล์ของแอป', external.length === 0, external.join(' , '));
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

  // 10) ทรัพยากรที่หน้าใช้ต้องมีอยู่จริง และฝั่งเนทีฟเปิดโหมดเต็มจอ
  {
    const home = path.join(ROOT, 'android', 'app', 'src', 'main', 'assets', 'home');
    const need = [...[0, 1, 2, 3, 4, 5, 6, 7].map(i => 'sprite/d' + i + '.webp'), ...[0, 1, 2, 3, 4, 5, 6, 7].map(i => 'walk/walk-d' + i + '.webp'), ...[0, 1, 2, 3, 4, 5, 6, 7].map(i => 'run/run-d' + i + '.webp'), 'sit/sit-front.webp'];
    const missing = need.filter(f => !fs.existsSync(path.join(home, f)));
    check('ภาพตัวละคร ท่าเดิน ท่าวิ่ง และท่านั่งมีอยู่ครบ', missing.length === 0, missing.join(' , ') || '12/12');
    const hs = fs.readFileSync(path.join(ROOT, 'android/app/src/main/java/app/nino/HomeActivity.kt'), 'utf-8');
    check('หน้าโฮมเต็มจอ: ซ่อนแถบระบบด้วย WindowInsetsController', hs.includes('setDecorFitsSystemWindows') && hs.includes('hide(WindowInsetsCompat.Type.systemBars())'));
    check('หน้าโฮมให้แถบระบบโผล่ชั่วคราวเมื่อปัด', hs.includes('BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE'));
  }

  // 11) สัญญาเนทีฟ-เว็บ: ปลายทาง nino://home อยู่ทั้งฝั่งเว็บและ MainActivity, และปุ่ม NINO ข้ามอินโทร
  {
    const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf-8');
    check('อินโทรจบแล้วไป nino://home ใน NINO.apk', read('js/intro-lobby.js').includes("'nino://home'"));
    check('ปุ่มกลับในแชทชี้ไป nino://home ใน NINO.apk', read('chat.html').includes("'nino://home'"));
    const main = read('android/app/src/main/java/app/nino/MainActivity.kt');
    check('MainActivity ปิดตัวเมื่อได้รับ nino://home', main.includes('HOME_LINK') && main.includes('finish()'));
    check('MainActivity ข้ามอินโทรเมื่อเปิดจากปุ่ม NINO บนหน้าโฮม', main.includes('EXTRA_SKIP_INTRO') && main.includes('chat.html'));
    check('หน้าโฮมส่งคำสั่งข้ามอินโทร', read('android/app/src/main/java/app/nino/HomeActivity.kt').includes('EXTRA_SKIP_INTRO'));
    check('Agent เปิดโหมด Code จากหน้าโฮม', read('android/app/src/main/java/app/nino/HomeActivity.kt').includes('openAgent') && main.includes('EXTRA_AGENT_MODE') && main.includes('chat.html?agent=$mode'));
    check('Agent Terminal เปิดหน้าคอนโซลจาก query agent=terminal', read('js/agent-launch.js').includes("ninoConsole.open('terminal')"));
  }

  // 12) ฉาก 3 มิติ: โหลดครบแล้วแผ่นประตูหาย กดสวิตช์แล้วเปิด เดินถึงประตูแล้วเข้าห้อง ห้องอื่นปิด และออกได้
  {
    const s = await open({});
    const { page, errors } = s;
    await page.waitForFunction(() => window.ninoHomeGrid.sceneReady() || window.ninoHomeGrid.sceneFailed(), null, { timeout: 20000 }).catch(() => {});
    const ready = await page.evaluate(() => window.ninoHomeGrid.sceneReady());
    const prog = await page.evaluate(() => window.ninoHomeGrid.sceneProgress());
    check('ฉากโหลดไฟล์ครบและถึง 100%', ready === true && prog === 100, 'พร้อม = ' + ready + ', % = ' + prog);
    const frames0 = await page.evaluate(() => [0, 1, 2, 3].map(k => window.ninoHomeGrid.doorFrame(k)));
    check('ก่อนกดสวิตช์ประตูทั้งสี่ใช้เฟรม 1 (ปิดสนิท)', frames0.every(f => f === 0), frames0.join(','));
    const gated = await page.evaluate(() => [0, 1, 2, 3].every(k => window.ninoHomeGrid.doorShowsGate(k)));
    check('ประตูทั้งสี่มีกำแพงพลังงานรอการเปิด', gated);
    await page.getByRole('button', { name: 'สวิตช์ประตู 1' }).click();
    check('กดสวิตช์ประตู 1 แล้วประตูเปิด', await page.evaluate(() => window.ninoHomeGrid.doorOpen(0)));
    check('ประตูที่เปิดแล้วใช้เฟรม 8 (เปิดสุด)', (await page.evaluate(() => window.ninoHomeGrid.doorFrame(0))) === 7);
    check('ประตูที่เปิดแล้วกำแพงพลังงานหายไป', !(await page.evaluate(() => window.ninoHomeGrid.doorShowsGate(0))));
    await page.evaluate(() => window.ninoHomeGrid.setJoystick(0, -1));
    for (let i = 0; i < 80 && (await page.evaluate(() => window.ninoHomeGrid.insideRoom())) < 0; i++) await sleep(60);
    await page.evaluate(() => window.ninoHomeGrid.stopJoystick());
    const inside = await page.evaluate(() => window.ninoHomeGrid.insideRoom());
    check('เดินถึงประตูที่เปิดแล้วเข้าห้องที่ 1', inside === 0, 'ห้อง = ' + inside);
    const others = await page.evaluate(() => [1, 2, 3].map(k => window.ninoHomeGrid.doorOpen(k)));
    check('ห้องอื่นสามห้องปิดอยู่', others.every(v => v === false), others.join(','));
    await page.evaluate(() => window.ninoHomeGrid.pressSwitch(1));
    check('ขณะอยู่ในห้อง กดสวิตช์ประตูอื่นไม่เปิด', !(await page.evaluate(() => window.ninoHomeGrid.doorOpen(1))));
    await page.getByRole('button', { name: 'ออกจากห้อง' }).click();
    await sleep(100);
    check('กดออกจากห้องแล้วกลับเป็นไม่อยู่ในห้อง', (await page.evaluate(() => window.ninoHomeGrid.insideRoom())) === -1);
    check('หน้าฉากไม่มี error', errors.length === 0, errors.join(' | '));
    await s.ctx.close();
  }

  await browser.close();
  const fail = results.filter(([, ok]) => !ok).length;
  console.log(`สรุป: ${results.length - fail}/${results.length} ผ่าน`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('ผิดพลาด: ' + e.message); process.exit(1); });
