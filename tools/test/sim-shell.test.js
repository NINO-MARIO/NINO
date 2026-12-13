// Flux-Sim P1: เปลือกตัวจำลองและหน้าโฮม (ดูแผน plans/FLUXSIM-PLAN.md หัวข้อ 9 และ 15)
// เกณฑ์: ไอคอนไม่ล้นที่ 360 / 390 / 430 px, ไม่มีการเลื่อนแนวนอน, คีย์บอร์ด 300 px ยังเห็นไอคอน,
// แผงเป็นชีตด้านล่างบนมือถือและอยู่ขวาบนเดสก์ท็อป, ปุ่มกดมีแอนิเมชันและปิดได้ด้วย reduced motion
// รันด้วย: node tools/test/sim-shell.test.js (ต้องมี chromium ของ playwright)
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };

function loadPlaywright() {
  const tries = ['playwright', '/opt/npm-tools/node_modules/playwright', path.join(process.env.HOME || '', '.npm-global/lib/node_modules/playwright')];
  for (const t of tries) { try { return require(t); } catch (e) { /* next */ } }
  throw new Error('playwright is not installed');
}

async function run() {
  const { chromium } = loadPlaywright();
  const server = http.createServer((req, res) => {
    const u = decodeURIComponent(req.url.split('?')[0]);
    if (decodeURIComponent(new URL(req.url, 'http://x').pathname) === '/tools/sim/apps.json') { res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); return res.end(JSON.stringify(require('../sim/copy-server.js').appsList(require('path').join(__dirname, '..', 'sim', 'apps')))); }
    const f = path.join(ROOT, u);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('nf'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(f).pipe(res);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/tools/sim/index.html`;
  const results = [];
  const check = (name, ok) => { results.push([name, !!ok]); console.log(`${ok ? 'ผ่าน' : 'ไม่ผ่าน'}: ${name}`); };

  const browser = await chromium.launch();
  try {
    // ไอคอนต้องอยู่ในหน้าจอ และไม่มีการเลื่อนแนวนอน ที่ 360 / 390 / 430 px
    for (const w of [360, 390, 430]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: 800 } });
      const page = await ctx.newPage();
      await page.goto(base);
      await page.waitForSelector('#home .app[data-app]', { timeout: 15000 });
      await page.click(`[data-w="${w}"]`);
      const m = await page.evaluate(() => {
        const screen = document.getElementById('screen').getBoundingClientRect();
        const apps = [...document.querySelectorAll('.app')].map(a => a.getBoundingClientRect());
        const inside = apps.every(r => r.left >= screen.left - 0.5 && r.right <= screen.right + 0.5 && r.bottom <= screen.bottom + 0.5);
        return { noHScroll: document.documentElement.scrollWidth <= window.innerWidth + 1, inside, count: apps.length };
      });
      check(`${w} px: ไม่มีการเลื่อนแนวนอน`, m.noHScroll);
      check(`${w} px: ไอคอนทั้งหมดอยู่ในหน้าจอ (${m.count} ไอคอน)`, m.inside && m.count === 2);
      await ctx.close();
    }

    // คีย์บอร์ดจำลอง 300 px: หน้าจอสูง 300 และไอคอนยังอยู่ในหน้าจอ
    {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 800 } });
      const page = await ctx.newPage();
      await page.goto(base);
      await page.waitForSelector('#home .app[data-app]', { timeout: 15000 });
      await page.click('#kbd');
      const m = await page.evaluate(() => {
        const screen = document.getElementById('screen').getBoundingClientRect();
        const apps = [...document.querySelectorAll('.app')].map(a => a.getBoundingClientRect());
        return { h: Math.round(screen.height), inside: apps.every(r => r.bottom <= screen.bottom + 0.5 && r.top >= screen.top - 0.5), noHScroll: document.documentElement.scrollWidth <= window.innerWidth + 1 };
      });
      check(`คีย์บอร์ดจำลอง: หน้าจอสูง 300 px (ได้ ${m.h})`, m.h === 300);
      check('คีย์บอร์ดจำลอง: ไอคอนยังอยู่ในหน้าจอ', m.inside);
      check('คีย์บอร์ดจำลอง: ไม่มีการเลื่อนแนวนอน', m.noHScroll);
      await ctx.close();
    }

    // แผงควบคุม: มือถือเป็นชีตด้านล่าง เดสก์ท็อปอยู่ขวาของเครื่อง
    {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 800 } });
      const page = await ctx.newPage();
      await page.goto(base);
      await page.waitForSelector('#home .app[data-app]', { timeout: 15000 });
      const m = await page.evaluate(() => {
        const p = document.getElementById('panel').getBoundingClientRect();
        return { bottomSheet: Math.abs(p.bottom - window.innerHeight) < 1 && p.width >= window.innerWidth - 1 };
      });
      check('มือถือ 390 px: แผงควบคุมเป็นชีตด้านล่าง', m.bottomSheet);
      await ctx.close();
    }
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      const page = await ctx.newPage();
      await page.goto(base);
      await page.waitForSelector('#home .app[data-app]', { timeout: 15000 });
      const m = await page.evaluate(() => {
        const p = document.getElementById('panel').getBoundingClientRect();
        const d = document.getElementById('device').getBoundingClientRect();
        return { right: p.left >= d.right - 1, noHScroll: document.documentElement.scrollWidth <= window.innerWidth + 1 };
      });
      check('เดสก์ท็อป 1280 px: แผงควบคุมอยู่ขวาของเครื่อง', m.right);
      check('เดสก์ท็อป 1280 px: ไม่มีการเลื่อนแนวนอน', m.noHScroll);
      await ctx.close();
    }

    // ปุ่มกด: แอนิเมชันเส้นขาวทำงาน และโหมดลดการเคลื่อนไหวปิดแอนิเมชัน
    {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 800 } });
      const page = await ctx.newPage();
      await page.goto(base);
      await page.waitForSelector('#home .app[data-app]', { timeout: 15000 });
      const fx = await page.evaluate(() => {
        const b = document.querySelector('[data-app="lobby"]');
        b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        return b.classList.contains('fx');
      });
      check('กดไอคอนแล้วได้คลาสแอนิเมชัน (fx)', fx);
      await ctx.close();
    }
    {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, reducedMotion: 'reduce' });
      const page = await ctx.newPage();
      await page.goto(base);
      await page.waitForSelector('#home .app[data-app]', { timeout: 15000 });
      const anim = await page.evaluate(() => {
        const b = document.querySelector('.navbar .btn');
        b.classList.add('fx');
        return getComputedStyle(b).animationName;
      });
      check('โหมดลดการเคลื่อนไหว: ปุ่มไม่มีแอนิเมชัน', anim === 'none');
      await ctx.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
  const failed = results.filter(r => !r[1]).length;
  console.log(`\nP1 เปลือกและโฮม: ผ่าน ${results.length - failed}, ไม่ผ่าน ${failed}`);
  process.exit(failed === 0 ? 0 : 1);
}

run().catch(e => { console.error(e); process.exit(1); });
