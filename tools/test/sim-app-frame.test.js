/* Flux-Sim P2: NINO ในกรอบต่างต้นทาง (ดูแผน plans/FLUXSIM-PLAN.md หัวข้อ 15 แถว P2)
   1) ที่อยู่แอปที่เป็นต้นทางเดียวกับเชลล์ ต้องไม่ถูกโหลด
   2) เปิดแชทในกรอบ → sim-agent พร้อม → state ตอบ → native:info อ่านได้จาก NinoNative (mock)
   3) native op ที่ไม่ได้อนุญาต ถูกปฏิเสธ
   4) ล็อบบี้ → แชท (มีแสงเรืองแสง) ทำงาน 10/10 ครั้ง ทุกครั้งไม่มี pageerror และรายงานคลิปที่ขอโหลด
      และสถานะเสียงของวิดีโอ (muted / readyState) ที่อ่านได้จริง
   เซิร์ฟเวอร์สองตัวคนละ origin: เชลล์ (A) และแอป (B). sim-agent กับ native-mock แทรกให้ B เฉพาะ ?sim=1
   รัน: node tools/test/sim-app-frame.test.js */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.mp4': 'video/mp4', '.svg': 'image/svg+xml' };
const RUNS = 10;

function loadPlaywright() {
  const tries = ['playwright', '/opt/npm-tools/node_modules/playwright', path.join(process.env.HOME || '', '.npm-global/lib/node_modules/playwright')];
  for (const t of tries) { try { return require(t); } catch (e) { /* next */ } }
  throw new Error('playwright is not installed');
}

function makeServer(inject) {
  return http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    const u = decodeURIComponent(url.pathname);
    if (decodeURIComponent(new URL(req.url, 'http://x').pathname) === '/tools/sim/apps.json') { res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); return res.end(JSON.stringify(require('../sim/copy-server.js').appsList(require('path').join(__dirname, '..', 'sim', 'apps')))); }
    const f = path.join(ROOT, u === '/' ? 'index.html' : u);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('nf'); }
    const ext = path.extname(f);
    if (inject && ext === '.html') {
      const tags = '<script src="/tools/test/native-mock.js"></script><script src="/tools/sim/sim-agent.js"></script>';
      const html = fs.readFileSync(f, 'utf8').replace(/<head[^>]*>/i, m => m + tags);
      res.writeHead(200, { 'Content-Type': MIME[ext], 'Cache-Control': 'no-store' });
      return res.end(html);
    }
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(f).pipe(res);
  });
}

const listen = (srv) => new Promise(r => srv.listen(0, '127.0.0.1', () => r(srv.address().port)));
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function main() {
  const { chromium } = loadPlaywright();
  const serverA = makeServer(false);
  const serverB = makeServer(true);
  const shellA = `http://127.0.0.1:${await listen(serverA)}`;
  const appB = `http://127.0.0.1:${await listen(serverB)}`;
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const results = [];
  const check = (name, ok, extra) => {
    results.push([name, !!ok]);
    console.log((ok ? 'ผ่าน: ' : 'ไม่ผ่าน: ') + name + (extra ? ' — ' + extra : ''));
  };

  async function newCtx(introOn) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
    await ctx.addInitScript(on => {
      window.NINO_CI_POLL = 150;
      window.NINO_AFTER_MS = 1500;
      window.NINO_INTRO_TEST = on;
      try { localStorage.setItem('nino.local.welcome', '1'); } catch (e) { /* ไม่มี storage */ }
    }, introOn);
    // ไม่มีการออกนอกเครื่อง: อนุญาตเฉพาะสองเซิร์ฟเวอร์ทดสอบ
    await ctx.route(u => !u.href.startsWith(shellA) && !u.href.startsWith(appB), r => r.abort());
    return ctx;
  }
  async function openShell(page, frameUrl) {
    await page.goto(`${shellA}/tools/sim/index.html?frame=${encodeURIComponent(frameUrl)}`, { waitUntil: 'load' });
  }
  async function waitAppFrame(page, timeout = 30000) {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      const f = page.frames().find(x => x !== page.mainFrame() && x.url().startsWith(appB));
      if (f) return f;
      await sleep(150);
    }
    throw new Error('ไม่พบกรอบแอป');
  }

  try {
    // 1) ที่อยู่แอปต้นทางเดียวกับเชลล์ ต้องไม่ถูกโหลด
    {
      const ctx = await newCtx(false);
      const page = await ctx.newPage();
      await openShell(page, shellA);
      await page.click('[data-app="nino"]');
      const st = await page.evaluate(() => {
        const f = document.querySelector('#screen iframe:not([hidden])');
        return { none: !f && document.querySelectorAll('#screen iframe').length === 0, msg: document.getElementById('msg').textContent };
      });
      check('ที่อยู่แอปต้นทางเดียวกับเชลล์: ไม่สร้างเฟรม และแจ้งเหตุผล', st.none && st.msg.includes('ต่างต้นทาง'), st.msg.slice(0, 60));
      await ctx.close();
    }

    // 2–3) แชทในกรอบ: sim-agent ตอบ, สะพานอ่านได้, op ที่ไม่อนุญาตถูกปฏิเสธ
    {
      const ctx = await newCtx(false);
      const page = await ctx.newPage();
      const errs = [];
      page.on('pageerror', e => errs.push(String(e.message || e)));
      await openShell(page, appB);
      await page.click('[data-app="nino"]');
      await page.waitForFunction(() => window.simReady && window.simReady(), null, { timeout: 30000 });
      const fr = await page.evaluate(() => {
        const f = document.querySelector('#screen iframe:not([hidden])');
        return { src: f.getAttribute('src'), sandbox: f.getAttribute('sandbox'), allow: f.getAttribute('allow'), hidden: f.hidden };
      });
      check('เปิดแอป NINO ในกรอบต่างต้นทาง: sandbox มี allow-same-origin และ allow มี autoplay',
        !fr.hidden && fr.src === appB + '/index.html?sim=1' && /allow-same-origin/.test(fr.sandbox) && /autoplay/.test(fr.allow),
        fr.src);
      const call = (op, args) => page.evaluate(m => window.simBus(m), { v: 1, id: 'p2-' + op + '-' + Math.random().toString(36).slice(2, 7), op, args: args || {} });
      // ล็อบบี้อาจพาไปแชทระหว่างคำสั่ง: รอให้ถึงหน้าแชทก่อนส่งคำสั่งที่ต้องการตัวแทนที่พร้อม
      for (let i = 0; i < 160 && !page.frames().some(f => /\/chat\.html/.test(f.url())); i++) await page.waitForTimeout(250);
      await page.waitForTimeout(800);
      const st = await call('state');
      check('sim-agent ตอบ state จากกรอบ (ล็อบบี้หรือแชท, สะพานมีอยู่)', st.ok === true && st.bridge === true && ['/index.html', '/chat.html'].includes(st.path), JSON.stringify(st).slice(0, 120));
      const info = await call('native', { op: 'info' });
      check('อ่านค่าผ่าน NinoNative (mock) ได้: package = app.nino', info.ok === true && !!info.result && !!info.result.info && info.result.info.package === 'app.nino', JSON.stringify(info).slice(0, 140));
      const denied = await call('native', { op: 'ota.install' });
      check('op ที่ไม่ได้อนุญาต (ota.install) ถูกปฏิเสธ: op-not-allowed', denied.ok === false && denied.error === 'op-not-allowed', JSON.stringify(denied).slice(0, 120));
      check('ไม่มี pageerror ระหว่างการทดสอบชุดนี้', errs.length === 0, errs[0] || '');
      await ctx.close();
    }

    // 4) ล็อบบี้ → แชท ทำงาน 10/10
    const runs = [];
    for (let i = 1; i <= RUNS; i++) {
      const ctx = await newCtx(true);
      const page = await ctx.newPage();
      const errs = [];
      const clipReqs = [];
      page.on('pageerror', e => errs.push(String(e.message || e)));
      page.on('request', r => { if (/intro-.*\.mp4$/.test(r.url())) clipReqs.push(r.url().split('/').pop()); });
      const evs = [];
      await page.exposeFunction('__vev', (n, ms, src, muted) => evs.push({ n, ms, src, muted }));
      await ctx.addInitScript(() => {
        const T0 = performance.now();
        const hook = (v) => {
          if (v.__h) return; v.__h = true;
          ['loadstart', 'playing', 'waiting', 'stalled', 'error', 'ended'].forEach(n => v.addEventListener(n, () => {
            try { window.__vev(n, Math.round(performance.now() - T0), String(v.currentSrc).split('/').pop(), v.muted); } catch (e) { /* ไม่มีบริดจ์ */ }
          }));
        };
        setInterval(() => { const v = document.getElementById('nl-video'); if (v) hook(v); }, 5);
      });
      const t0 = Date.now();
      let reached = false, reveal = false;
      try {
        await openShell(page, appB);
        await page.click('[data-app="nino"]');
        const fr = await waitAppFrame(page);
        await fr.waitForSelector('#nl-enter', { state: 'visible', timeout: 20000 });
        await fr.click('#nl-enter');
        await fr.waitForURL(/chat\.html\?reveal=1/, { timeout: 45000 });
        reached = true;
        await fr.waitForFunction(() => {
          const n = document.getElementById('nino');
          return !!n && n.classList.contains('nino-reveal');
        }, null, { timeout: 8000 });
        reveal = true;
      } catch (e) {
        errs.push('run: ' + String(e.message || e).split('\n')[0]);
      }
      // เสียง: playing ของคลิปแรกและคลิปที่สอง โดย muted = false (อ่านจากเหตุการณ์ของสื่อจริง)
      const soundOk = (clip) => evs.some(e => e.n === 'playing' && e.src === clip && e.muted === false);
      const video = { first: soundOk('intro-first.mp4'), second: soundOk('intro-second.mp4') };
      runs.push({ i, reached, reveal, pageErrors: errs.length, clips: clipReqs.length, video, ms: Date.now() - t0 });
      console.log(`รอบ ${i}: ${reached && reveal && errs.length === 0 ? 'ผ่าน' : 'ไม่ผ่าน'} (ถึงแชท=${reached}, แสง=${reveal}, error=${errs.length}, เสียงคลิป1=${video.first}, เสียงคลิป2=${video.second}, ${Date.now() - t0} ms)`);
      await ctx.close();
    }
    const passed = runs.filter(r => r.reached && r.reveal && r.pageErrors === 0).length;
    check(`ล็อบบี้ → แชท ทำงาน ${RUNS}/${RUNS} ครั้ง (ผ่าน ${passed})`, passed === RUNS);
    const withSound = runs.filter(r => r.video.first && r.video.second).length;
    console.log(`วิดีโอ: รอบที่คลิปทั้งสองเล่นพร้อมเสียง ${withSound}/${RUNS}`);
    check(`วิดีโอทั้งสองคลิปเล่นพร้อมเสียง ${RUNS}/${RUNS} รอบ`, withSound === RUNS, `ครบ ${withSound}`);
  } finally {
    await browser.close();
    serverA.close();
    serverB.close();
  }
  const failed = results.filter(r => !r[1]).length;
  console.log(`\nP2 NINO ในกรอบ: ผ่าน ${results.length - failed}, ไม่ผ่าน ${failed}`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch(e => { console.error(e); process.exit(1); });
