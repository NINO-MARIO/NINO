// Flux-Sim P1 + S5: เปลือกตัวจำลองและหน้าโฮม (ดูแผน plans/FLUXSIM-PLAN.md หัวข้อ 9 และ 20)
// เกณฑ์ (S5 ที่อนุมัติ):
//  - ปุ่มแอปจากทะเบียน (NINO, Outlaw) และปุ่มเปลือก (ตั้งค่า, ร้านแอป) ไม่ล้นที่ 360 / 390 / 430 px และไม่มีการเลื่อนแนวนอน
//  - แถบนำทาง: ≡ ซ้าย (ล่าสุด) · ▢ กลาง (โฮม) · ◁ ขวา (ย้อนกลับ)
//  - ไม่มีกรอบเครื่องปลอม ไม่มีแถบสถานะปลอม: เฟรมแอปสูงเท่าจอลบแถบนำทาง (ที่ 390x844)
//  - ย้อนกลับทำงานจริง: ปิดรายการล่าสุด → ปิดหน้าตั้งค่า/ร้านแอป → กลับโฮมจากแอป
//  - ปุ่มกดมีแอนิเมชัน และโหมดลดการเคลื่อนไหวปิดแอนิเมชัน
// รันด้วย: node tools/test/sim-shell.test.js (ต้องมี chromium ของ playwright)
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.mjs': 'text/javascript' };
const NAV = 60;

function loadPlaywright() {
  const tries = ['playwright', '/opt/npm-tools/node_modules/playwright', path.join(process.env.HOME || '', '.npm-global/lib/node_modules/playwright')];
  for (const t of tries) { try { return require(t); } catch (e) { /* next */ } }
  throw new Error('playwright is not installed');
}

async function run() {
  const { chromium } = loadPlaywright();
  const { serve } = require('../sim/copy-server.js');
  const server = http.createServer((req, res) => {
    const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (u === '/tools/sim/apps.json') {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify(require('../sim/copy-server.js').appsList(path.join(ROOT, 'tools', 'sim', 'apps'))));
    }
    const f = path.join(ROOT, u === '/' ? 'tools/sim/index.html' : u);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('nf'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(f).pipe(res);
  });
  const appSrv = serve(true, {});
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  await new Promise(r => appSrv.listen(0, '127.0.0.1', r));
  const shell = `http://127.0.0.1:${server.address().port}`;
  const appB = `http://127.0.0.1:${appSrv.address().port}`;
  const base = `${shell}/tools/sim/index.html?frame=${encodeURIComponent(appB)}`;
  const results = [];
  const check = (name, ok) => { results.push([name, !!ok]); console.log(`${ok ? 'ผ่าน' : 'ไม่ผ่าน'}: ${name}`); };

  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  try {
    // 1) ปุ่มไม่ล้นและไม่มีการเลื่อนแนวนอน
    for (const w of [360, 390, 430]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: 844 } });
      const page = await ctx.newPage();
      await page.goto(base);
      await page.waitForSelector('#home .app[data-app]', { timeout: 15000 });
      const m = await page.evaluate(() => {
        const r = [...document.querySelectorAll('#home .app[data-app]')].map(b => b.getBoundingClientRect());
        return { n: r.length, inside: r.every(b => b.left >= 0 && b.right <= innerWidth), noScroll: document.documentElement.scrollWidth <= innerWidth };
      });
      check(`${w}px: ปุ่มแอป 4 ปุ่มอยู่ในจอ และไม่มีการเลื่อนแนวนอน (n=${m.n})`, m.n === 4 && m.inside && m.noScroll);
      await ctx.close();
    }

    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(String(e.message)));
    // ไม่นับเฉพาะการโหลดทรัพยากรจากโฮสต์ภายนอกที่อนุญาตในโค้ด (ALLOW_HOSTS) ที่ถูกบล็อกในเครื่องทดสอบ
    // ข้อผิดพลาดอื่นทั้งหมด รวมถึง ERR_ จากต้นทางของแอปเอง ยังนับ
    const { ALLOW_HOSTS } = require('../sim/copy-server.js');
    const extHost = new RegExp('^https://(' + ALLOW_HOSTS.map(h => h.replace(/\./g, '\\.')).join('|') + ')/');
    page.on('console', m => {
      if (m.type() !== 'error') return;
      const url = (m.location() || {}).url || '';
      if (/Failed to load resource/.test(m.text()) && extHost.test(url)) return;
      errors.push(m.text() + (url ? ' @ ' + url : ''));
    });
    await page.goto(base);
    await page.waitForSelector('#home .app[data-app]', { timeout: 15000 });

    // 2) แถบนำทางอยู่ตามลำดับ: ≡ ซ้าย · ▢ กลาง · ◁ ขวา
    const nav = await page.evaluate(() => {
      const c = id => { const r = document.getElementById(id).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top }; };
      return { rec: c('recents-btn'), home: c('home-btn'), back: c('back-btn'), glyphs: ['recents-btn', 'home-btn', 'back-btn'].map(id => document.getElementById(id).textContent.trim()), vh: innerHeight };
    });
    check('แถบนำทาง: ≡ อยู่ซ้าย ▢ อยู่กลาง ◁ อยู่ขวา', nav.rec.x < nav.home.x && nav.home.x < nav.back.x && nav.glyphs.join('') === '≡▢◁');
    check('แถบนำทางอยู่ด้านล่างสุด', nav.rec.y > nav.vh - NAV - 4);

    // 3) ไม่มีกรอบเครื่องปลอมหรือแถบสถานะปลอม
    const fake = await page.evaluate(() => ({ device: !!document.getElementById('device'), status: /09:41|87%/.test(document.body.innerText) }));
    check('ไม่มีกรอบเครื่องปลอมและไม่มีแถบสถานะปลอม', !fake.device && !fake.status);

    // 4) เฟรมแอปเต็มพื้นที่ (สูงเท่าจอลบแถบนำทาง)
    await page.click('[data-app="nino"]');
    await page.waitForSelector('#screen iframe:not([hidden])', { timeout: 15000 });
    const fr = await page.evaluate(() => { const f = document.querySelector('#screen iframe:not([hidden])').getBoundingClientRect(); return { h: f.height, top: f.top, w: f.width }; });
    check(`เฟรมแอปสูงเท่าจอลบแถบนำทาง (${fr.h} ≈ ${844 - NAV})`, Math.abs(fr.h - (844 - NAV)) <= 2 && fr.top === 0);

    // 5) ย้อนกลับ: ปิดรายการล่าสุดก่อน
    await page.click('#recents-btn');
    const recOpen = await page.evaluate(() => !document.getElementById('recents').hidden);
    await page.click('#back-btn');
    const recClosed = await page.evaluate(() => document.getElementById('recents').hidden);
    check('ย้อนกลับปิดรายการล่าสุดก่อน', recOpen && recClosed);

    // 6) ย้อนกลับ: ปิดหน้าตั้งค่า แล้วแอปยังอยู่
    await page.click('#recents-btn'); await page.click('[data-shell="settings"]');
    const setOpen = await page.evaluate(() => !document.getElementById('settings').hidden);
    await page.click('#back-btn');
    const setClosed = await page.evaluate(() => document.getElementById('settings').hidden && !document.querySelector('#screen iframe:not([hidden])').hidden);
    check('ย้อนกลับจากตั้งค่าปิดหน้าตั้งค่า และแอปยังอยู่', setOpen && setClosed);

    // 7) ย้อนกลับจากแอปกลับหน้าโฮม
    await page.click('#back-btn');
    const homeAgain = await page.evaluate(() => !document.getElementById('home').hidden);
    check('ย้อนกลับจากแอปกลับหน้าโฮม (ไม่ค้าง)', homeAgain);

    // 8) ร้านแอปแสดงทะเบียนและเปิดแอปได้
    await page.click('[data-app="store"]');
    const storeRows = await page.$$eval('#store-list .srow', rs => rs.length);
    check(`ร้านแอปแสดงแอปจากทะเบียน (${storeRows} แถว)`, storeRows >= 2);
    await page.click('[data-store-open="outlaw"]');
    const outlawOpen = await page.evaluate(() => !!document.querySelector('#screen iframe#frame-outlaw:not([hidden])'));
    check('เปิด Outlaw จากร้านแอปได้', outlawOpen);

    // 9) ปุ่มกดมีแอนิเมชัน
    const anim = await page.evaluate(() => { const b = document.getElementById('back-btn'); b.classList.add('fx'); return getComputedStyle(b).animationName; });
    check('ปุ่มนำทางมีแอนิเมชันเมื่อกด', anim !== 'none');
    check('console error และ pageerror = 0', errors.length === 0);
    await ctx.close();

    // 10) โหมดลดการเคลื่อนไหว: ไม่มีแอนิเมชัน
    const rctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    const rp = await rctx.newPage();
    await rp.goto(base);
    await rp.waitForSelector('#home .app[data-app]', { timeout: 15000 });
    const ranim = await rp.evaluate(() => { const b = document.getElementById('back-btn'); b.classList.add('fx'); return getComputedStyle(b).animationName; });
    check('โหมดลดการเคลื่อนไหว: ปุ่มไม่มีแอนิเมชัน', ranim === 'none');
    await rctx.close();
  } finally {
    await browser.close();
    server.close();
    appSrv.close();
  }
  const failed = results.filter(r => !r[1]).length;
  console.log(`\nP1+S5 เปลือกและโฮม: ผ่าน ${results.length - failed}, ไม่ผ่าน ${failed}`);
  process.exit(failed === 0 ? 0 : 1);
}

run().catch(e => { console.error(e); process.exit(1); });
