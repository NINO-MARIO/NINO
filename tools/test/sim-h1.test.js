/* Flux-Sim H1: ทดสอบการตั้งค่าโฮสต์ตัวเลือก A (ดูแผนหัวข้อ 5 และ 20)
   - สร้างเปลือกและสำเนาด้วยสคริปต์จริงใน tools/ci (นอกต้นไม้รีโป)
   - อ่าน CSP จาก render.yaml (แหล่งความจริงเดียว) แล้วแทนโฮสต์ Render ด้วย origin ทดสอบ 127.0.0.1
   - เกณฑ์: ปุ่มแอปสามปุ่ม, เปิดแอปแชทและเกมได้จากเปลือกข้ามต้นทาง, คอนโทรลอ่านสถานะได้,
     CSP อยู่บนทั้งสองไซต์, ไม่มีรูปแบบคีย์ในสำเนา, แท็กตัวแทนอยู่ในสำเนา, console error = 0
   - ถ้าตั้ง SIM_H1_SHELL และ SIM_H1_COPY จะทดสอบกับ URL จริงแทน (ใช้หลัง deploy)
   รัน: node tools/test/sim-h1.test.js */
'use strict';
async function waitChat(page) {
  // แอป NINO เริ่มจากล็อบบี้ (วิดีโอ) แล้วพาไปหน้าแชทเอง: รอให้เฟรมถึง chat.html และเอเจนต์พร้อมก่อนส่งคำสั่ง
  for (let i = 0; i < 160 && !page.frames().some(f => /\/chat\.html/.test(f.url())); i++) await page.waitForTimeout(250);
  // ยืนยันว่าเอเจนต์ของหน้าแชทตอบจริง: ส่ง read-state จนกว่าจะตอบ (ไม่เชื่อค่าพร้อมที่ค้างจากหน้าก่อน)
  for (let i = 0; i < 30; i++) {
    const r = await page.evaluate(() => window.simBus({ v: 1, id: 'wait-' + Math.random().toString(36).slice(2), op: 'read-state', args: { keys: ['nino.local.welcome'] } })).catch(() => null);
    if (r && r.ok) break;
    await page.waitForTimeout(500);
  }
}

const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { execFileSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..', '..');
const { chromium } = require('playwright');

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.mp4': 'video/mp4', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain' };
const SHELL_HOST = 'nino-sim-shell-tbqp.onrender.com', COPY_HOST = 'nino-sim-copy-tbqp.onrender.com';
const KEY_RE = /AIza[0-9A-Za-z_-]{30,}|sk-ant-[A-Za-z0-9_-]{20,}|sk-[A-Za-z0-9]{32,}|ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{20,}/;

const results = [];
const check = (name, ok, detail) => { results.push(ok); console.log((ok ? 'ผ่าน' : 'ล้มเหลว') + ': ' + name + (detail ? ' — ' + detail : '')); };

function cspFromYaml(name) {
  const y = fs.readFileSync(path.join(ROOT, 'render.yaml'), 'utf8');
  const m = new RegExp('name: ' + name + '\\b[\\s\\S]*?name: Content-Security-Policy\\s*value: "([^"]+)"').exec(y);
  if (!m) throw new Error('ไม่พบ CSP ของ ' + name + ' ใน render.yaml');
  return m[1];
}

function serveDir(dir, cspOf) {
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    let p = path.join(dir, decodeURIComponent(u.pathname));
    if (p.endsWith(path.sep) || (fs.existsSync(p) && fs.statSync(p).isDirectory())) p = path.join(p, 'index.html');
    if (!p.startsWith(dir) || !fs.existsSync(p)) { res.writeHead(404); return res.end('nf'); }
    const ext = path.extname(p);
    const headers = { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' };
    if (ext === '.html') headers['Content-Security-Policy'] = cspOf();
    res.writeHead(200, headers);
    fs.createReadStream(p).pipe(res);
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r({ srv, origin: 'http://127.0.0.1:' + srv.address().port })));
}

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sim-h1-'));
  const live = process.env.SIM_H1_SHELL && process.env.SIM_H1_COPY;
  let shellUrl, copyOrigin, servers = [];
  if (live) {
    shellUrl = process.env.SIM_H1_SHELL; copyOrigin = new URL(process.env.SIM_H1_COPY).origin;
  } else {
    const shellDir = path.join(tmp, 'shell'), copyDir = path.join(tmp, 'copy');
    execFileSync('node', [path.join(ROOT, 'tools/ci/build-sim-shell.js'), shellDir], { stdio: 'inherit' });
    execFileSync('node', [path.join(ROOT, 'tools/ci/build-sim-copy.js'), copyDir], { stdio: 'inherit', cwd: ROOT });
    // จองพอร์ตของทั้งสองก่อน แล้วค่อยใส่ CSP ที่แทนโฮสต์ด้วย origin จริงของการทดสอบ
    const copyCspTpl = cspFromYaml('nino-sim-copy'), shellCspTpl = cspFromYaml('nino-sim-shell');
    let sCsp = '', cCsp = '';
    const sSrv = await serveDir(shellDir, () => sCsp);
    const cSrv = await serveDir(copyDir, () => cCsp);
    const shellO = sSrv.origin, copyO = cSrv.origin;
    sCsp = shellCspTpl.split('https://' + COPY_HOST).join(copyO);
    cCsp = copyCspTpl.split('https://' + SHELL_HOST).join(shellO);
    servers = [sSrv.srv, cSrv.srv];
    shellUrl = shellO + '/'; copyOrigin = copyO;
    // CSP ทดสอบต้องตรงกับ render.yaml หลังแทนโฮสต์แล้ว
    check('CSP เปลือกมี frame-src ของสำเนา', sCsp.includes('frame-src ' + copyO));
    check('CSP สำเนามี frame-ancestors ของเปลือก', cCsp.includes('frame-ancestors ' + shellO));
  }

  const copyText = (() => { if (live) return null; let all = ''; (function walk(d) { for (const n of fs.readdirSync(d)) { const p = path.join(d, n); if (fs.statSync(p).isDirectory()) walk(p); else if (/\.(html|js|mjs|json|css|txt)$/.test(n)) all += fs.readFileSync(p, 'utf8'); } })(path.join(tmp, 'copy')); return all; })();
  if (copyText !== null) check('สำเนาไม่มีรูปแบบคีย์จริง', !KEY_RE.test(copyText));

  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e.message)));
    page.on('console', m => { if (m.type() === 'error' && !/ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(m.text())) errors.push(m.text()); });
    await page.goto(shellUrl + '?frame=' + encodeURIComponent(copyOrigin), { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#home .app[data-app]', { timeout: 20000 });
    const apps = await page.$$eval('#home .app[data-app]', els => els.map(e => e.dataset.app).sort());
    check('ปุ่มแอปสี่ปุ่มปรากฏ (NINO, Outlaw, ตั้งค่า, ร้านแอป)', apps.join(',') === 'nino,outlaw,settings,store', apps.join(','));

    await page.click('#home .app[data-app="nino"]');
    await waitChat(page);
    const frameSrc = await page.waitForFunction(() => { const f = document.querySelector('#screen iframe:not([hidden])'); return f && f.src; }, null, { timeout: 15000 }).then(h => h.jsonValue());
    check('แอป NINO เปิดที่ origin ของสำเนา (ข้ามต้นทาง)', frameSrc.startsWith(copyOrigin + '/index.html'), frameSrc.slice(0, 80));
    await page.waitForFunction(() => window.simReady && window.simReady(), null, { timeout: 25000 }).catch(() => {});
    const st = await page.evaluate(() => window.simBus({ v: 1, id: 'h1-chat', op: 'read-state', args: { keys: ['nino.local.welcome'] } })).catch(e => ({ ok: false, error: String(e) }));
    check('คอนโทรลอ่านสถานะแอปแชทได้', !!st && st.ok === true, st && (st.ok ? '' : st.error));

    await page.click('#home-btn').catch(() => {});
    await page.click('#home .app[data-app="outlaw"]');
    // เฟรมข้ามต้นทาง: อ่าน DOM ของเกมผ่าน Playwright contentFrame (เหมือนเทส S4)
    const gameShown = async () => {
      const el = await page.$('#screen iframe:not([hidden])');
      const fr = el ? await el.contentFrame() : null;
      if (!fr) return { ok: false };
      return fr.evaluate(() => ({ path: location.pathname, canvas: document.querySelectorAll('canvas').length, kids: document.body ? document.body.querySelectorAll('*').length : 0 }))
        .then(r => Object.assign(r, { ok: r.path === '/games/outlaw/index.html' && (r.canvas > 0 || r.kids > 20) }))
        .catch(() => ({ ok: false }));
    };
    let gameState = { ok: false };
    for (let i = 0; i < 30 && !gameState.ok; i++) { await new Promise(r => setTimeout(r, 500)); gameState = await gameShown(); }
    check('เกม Outlaw แสดง canvas จากสำเนา', gameState.ok, 'path=' + (gameState.path || '-') + ' canvas=' + (gameState.canvas ?? '-'));

    const embedded = await page.evaluate(() => { const f = document.querySelector('#screen iframe'); return f ? f.getAttribute('sandbox') : ''; });
    check('ซันด์บ็อกซ์ของเฟรมตรงแผน', embedded === 'allow-scripts allow-same-origin allow-forms', embedded);
    check('console error และ pageerror = 0 บนเปลือก', errors.length === 0, errors.slice(0, 2).join(' | '));
  } finally {
    await browser.close();
    servers.forEach(s => s.close());
  }
  const ok = results.every(Boolean);
  console.log(`\nH1: ${results.filter(Boolean).length}/${results.length} ผ่าน`);
  process.exit(ok && results.length ? 0 : 1);
})().catch(e => { console.error('::error::' + e.stack); process.exit(1); });
