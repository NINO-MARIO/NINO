/* Flux-Sim P4: ความปลอดภัย ดีไซน์ และ CI (ดูแผนหัวข้อ 14, 15, 20)
   - CSP เป็น response header ของสำเนาทดสอบเท่านั้น (เชลล์ และแอปที่ ?sim=1) ไม่มีในไฟล์ของแอปจริง
   - route allowlist ยืนยันจากโค้ด: แอปโหลดเองแค่ cdn.tailwindcss.com (chat.html) และ fonts.googleapis.com /
     fonts.gstatic.com (js/fonts.js) คำขอโฮสต์อื่นถูกยกเลิกและนับเป็นการละเมิด
   - console error = 0 และ pageerror = 0 ในทุกเซสชัน: ปกติ, ลดการเคลื่อนไหว, ออฟไลน์หลังโหลด, ล็อบบี้→แชท
   รัน: node tools/test/sim-p4.test.js */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.mp4': 'video/mp4' };
const ALLOW_HOSTS = ['cdn.tailwindcss.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

// CSP ของสำเนาทดสอบ (ไม่ใช่ของแอปจริง): ไม่มีโฮสต์ API ภายนอกใน connect-src
const CSP_SHELL = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; frame-src http://127.0.0.1:*; object-src 'none'; base-uri 'self'; form-action 'self'";
const CSP_APP = "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' https://cdn.tailwindcss.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob:; media-src 'self' blob:; worker-src 'self' blob:; connect-src 'self'; frame-ancestors http://127.0.0.1:*; object-src 'none'; base-uri 'self'";

function serve(isApp) {
  return http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    const u = decodeURIComponent(url.pathname);
    if (isApp && u === '/build-info.json') { res.writeHead(200, { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store' }); return res.end(JSON.stringify({ commit: 'sim', run: 0, version: 'sim' })); }
    const f = path.join(ROOT, u === '/' ? 'index.html' : u);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('nf'); }
    const ext = path.extname(f);
    const headers = { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' };
    if (ext === '.html') {
      if (!isApp) headers['Content-Security-Policy'] = CSP_SHELL;
      else if (url.searchParams.get('sim') === '1') headers['Content-Security-Policy'] = CSP_APP;
    }
    if (isApp && ext === '.html' && url.searchParams.get('sim') === '1') {
      const tags = '<script src="/tools/test/native-mock.js"></script><script src="/tools/sim/sim-agent.js"></script>';
      res.writeHead(200, headers);
      return res.end(fs.readFileSync(f, 'utf8').replace(/<head[^>]*>/i, m => m + tags));
    }
    res.writeHead(200, headers);
    fs.createReadStream(f).pipe(res);
  });
}

const listen = (srv) => new Promise(r => srv.listen(0, '127.0.0.1', () => r(srv.address().port)));
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
function loadPlaywright() {
  const tries = ['playwright', '/opt/npm-tools/node_modules/playwright', path.join(process.env.HOME || '', '.npm-global/lib/node_modules/playwright')];
  for (const t of tries) { try { return require(t); } catch (e) { /* next */ } }
  throw new Error('playwright is not installed');
}

(async () => {
  const results = [];
  const check = (name, ok, extra) => { results.push([name, !!ok]); console.log((ok ? 'ผ่าน: ' : 'ไม่ผ่าน: ') + name + (extra ? ' — ' + extra : '')); };

  // ตรวจจากโค้ด: แอปโหลดเองจากโฮสต์ใดบ้าง และทุกโฮสต์อยู่ใน allowlist
  const chat = fs.readFileSync(path.join(ROOT, 'chat.html'), 'utf8');
  const fonts = fs.readFileSync(path.join(ROOT, 'js', 'fonts.js'), 'utf8');
  const chatHosts = [...chat.matchAll(/<(?:script|link)[^>]*(?:src|href)="https?:\/\/([^/"]+)/g)].map(m => m[1]);
  const fontHosts = [...new Set([...fonts.matchAll(/https?:\/\/([a-z.]+)/g)].map(m => m[1]))].filter(h => h.endsWith('googleapis.com') || h.endsWith('gstatic.com'));
  const codeHosts = [...new Set([...chatHosts, ...fontHosts])];
  check('โฮสต์ที่แอปโหลดเองจากโค้ด อยู่ใน allowlist ทั้งหมด', codeHosts.length > 0 && codeHosts.every(h => ALLOW_HOSTS.includes(h)), codeHosts.join(', '));
  check('ไฟล์ของแอปจริงไม่มี CSP (meta)', !/Content-Security-Policy/i.test(chat) && !/Content-Security-Policy/i.test(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')));

  const S = serve(false), B = serve(true);
  const shellA = `http://127.0.0.1:${await listen(S)}`;
  const appB = `http://127.0.0.1:${await listen(B)}`;
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch({ args: ['--no-sandbox'] });

  async function session(name, o) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, reducedMotion: o.reduce ? 'reduce' : 'no-preference' });
    await ctx.addInitScript((intro) => {
      window.NINO_CI_POLL = 150; window.NINO_AFTER_MS = 1500; window.NINO_INTRO_TEST = intro;
      try { localStorage.setItem('nino.local.welcome', '1'); } catch (e) { /* ไม่มี storage */ }
    }, !!o.intro);
    const attempts = [], csp = {};
    await ctx.route(() => true, async (route) => {
      const req = route.request();
      const u = new URL(req.url());
      if (u.origin === shellA || u.origin === appB || u.protocol === 'data:' || u.protocol === 'blob:') return route.continue();
      if (u.hostname === 'cdn.tailwindcss.com') return route.fulfill({ status: 200, contentType: 'application/javascript', body: '/* stub สำเนาทดสอบ */' });
      if (u.hostname === 'fonts.googleapis.com') return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
      if (u.hostname === 'fonts.gstatic.com') return route.fulfill({ status: 404, body: '' });
      attempts.push(u.origin + u.pathname.slice(0, 80));
      return route.abort();
    });
    const page = await ctx.newPage();
    const errors = [], failedReq = [];
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
    page.on('requestfailed', r => failedReq.push(r.resourceType() + ' ' + new URL(r.url()).origin + new URL(r.url()).pathname.slice(0, 60) + ' ' + (r.failure() && r.failure().errorText)));
    page.on('pageerror', e => errors.push('pageerror: ' + String(e.message || e).slice(0, 160)));
    page.on('response', r => {
      const h = r.headers()['content-security-policy'];
      if (h && r.request().resourceType() === 'document') csp[new URL(r.url()).origin] = !!h;
    });
    let ok = true, detail = '';
    try {
      await page.goto(`${shellA}/tools/sim/index.html?frame=${encodeURIComponent(appB)}`, { waitUntil: 'load' });
      if (o.lobby) {
        await page.click('[data-app="lobby"]');
        const end = Date.now() + 30000;
        let fr = null;
        while (!fr && Date.now() < end) { fr = page.frames().find(f => f !== page.mainFrame() && f.url().startsWith(appB)) || null; if (!fr) await sleep(150); }
        await fr.waitForSelector('#nl-enter', { state: 'visible', timeout: 20000 });
        await fr.click('#nl-enter');
        await fr.waitForURL(/chat\.html\?reveal=1/, { timeout: 45000 });
      } else {
        await page.click('[data-app="chat"]');
        await page.waitForFunction(() => window.simReady && window.simReady(), null, { timeout: 30000 });
        await page.click('#lv-tap');
        await page.evaluate(() => window.simBus({ v: 1, id: 'p4-s', op: 'state', args: {} }));
        await page.evaluate(() => window.simBus({ v: 1, id: 'p4-t', op: 'tap', args: { selector: 'body' } }));
        if (o.reduce) {
          const anim = await page.evaluate(() => { const b = document.getElementById('lv-tap'); b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); return getComputedStyle(b).animationName; });
          if (anim !== 'none') { ok = false; detail += ' animation=' + anim; }
        }
      }
      if (o.offline) {
        // ออฟไลน์หลังโหลดจริง: รอให้เฟรมแอปโหลดเสร็จ (load + networkidle) ก่อนตัดเน็ต
        const fr = page.frames().find(f => f !== page.mainFrame() && f.url().includes('chat.html'));
        if (!fr) throw new Error('ไม่พบเฟรมแชทก่อนตัดเน็ต');
        await fr.waitForLoadState('load', { timeout: 30000 });
        await fr.waitForLoadState('networkidle', { timeout: 30000 });
        await ctx.setOffline(true);
        await page.click('#lv-type');
        await page.evaluate(() => window.simBus({ v: 1, id: 'p4-o1', op: 'state', args: {} }));
        await page.evaluate(() => window.simBus({ v: 1, id: 'p4-o2', op: 'kill', args: {} }));
        await page.click('#lv-read');
      }
      await sleep(1200);
    } catch (e) {
      ok = false; detail += ' ' + String(e.message || e).split('\n')[0];
    } finally {
      await ctx.close();
    }
    const cspShell = csp[shellA] === true, cspApp = csp[appB] === true;
    check(`${name}: console error และ pageerror = 0`, errors.length === 0, errors.length ? errors.slice(0, 3).join(' | ') : '');
    if (failedReq.length) console.log(`  คำขอที่ล้มเหลว (${name}): ` + failedReq.slice(0, 12).join(' | '));
    check(`${name}: ไม่มีคำขอนอก allowlist`, attempts.length === 0, attempts.length ? attempts.slice(0, 3).join(', ') : '');
    check(`${name}: CSP อยู่บนเชลล์และสำเนาแอป`, cspShell && cspApp, `shell=${cspShell} app=${cspApp}`);
    check(`${name}: ทำงานจนจบ`, ok, detail.trim());
  }

  try {
    await session('ปกติ (เชลล์→แชท)', {});
    await session('ลดการเคลื่อนไหว', { reduce: true });
    await session('ออฟไลน์หลังโหลด', { offline: true });
    await session('ล็อบบี้→แชท', { lobby: true, intro: true });
  } finally {
    await browser.close();
    S.close(); B.close();
  }
  const failed = results.filter(r => !r[1]).length;
  console.log(`\nP4 ความปลอดภัยและดีไซน์: ผ่าน ${results.length - failed}, ไม่ผ่าน ${failed}`);
  process.exit(failed === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
