// Flux-Sim P0: ทดสอบการแยกข้อมูลของ iframe ตัวจำลอง (ดูแผน plans/FLUXSIM-PLAN.md หัวข้อ 4 และ 15)
//  - เปลือก (origin A) กับเนื้อหาแอป (origin B) คนละ origin และคนละ site
//  - รูปแบบที่รับ: sandbox="allow-scripts allow-same-origin allow-forms" + เนื้อหาจาก origin B
//      ต้องใช้ localStorage ของตัวเองได้ และหน้าแม่อ่านข้อมูลของ iframe ไม่ได้
//  - รูปแบบที่ปฏิเสธ: เนื้อหา origin เดียวกับเปลือก + allow-same-origin ต้องถูกตรวจพบว่ารั่ว
// รันด้วย: node tools/test/sim-isolation.test.js   (ต้องมี chromium ของ playwright)
const http = require('http');
const path = require('path');

function loadPlaywright() {
  const tries = ['playwright', '/opt/npm-tools/node_modules/playwright', path.join(process.env.HOME || '', '.npm-global/lib/node_modules/playwright')];
  for (const t of tries) { try { return require(t); } catch (e) { /* next */ } }
  throw new Error('playwright is not installed');
}

const REAL_KEY = 'nino-real', REAL_VAL = 'real-v1';

function listen(handler, host) {
  return new Promise(resolve => {
    const server = http.createServer(handler);
    server.listen(0, host, () => resolve({ server, origin: `http://${host}:${server.address().port}` }));
  });
}

async function run() {
  const { chromium } = loadPlaywright();
  const results = [];
  const check = (name, ok) => { results.push([name, !!ok]); console.log(`${ok ? 'ผ่าน' : 'ไม่ผ่าน'}: ${name}`); };

  // origin B: เนื้อหาแอป (ตัวจำลองโหลดเข้ามา) ทดสอบ localStorage และพยายามเข้าหน้าแม่
  const appPage = `<!doctype html><meta charset="utf-8"><script>
    const out = {};
    try { localStorage.setItem('sim-own', 'ok'); out.own = localStorage.getItem('sim-own'); } catch (e) { out.own = 'ERR ' + e.name; }
    try { out.parentRead = window.parent.localStorage.getItem('${REAL_KEY}'); } catch (e) { out.parentRead = 'BLOCKED ' + e.name; }
    try { out.parentDoc = window.parent.document.title; } catch (e) { out.parentDoc = 'BLOCKED ' + e.name; }
    parent.postMessage(out, '*');
  </script>`;
  const shellPage = (frameSrc, sandbox) => `<!doctype html><meta charset="utf-8"><title>shell</title>
    <iframe id="f" src="${frameSrc}" sandbox="${sandbox}" allow="autoplay" width="300" height="200"></iframe>
    <script>addEventListener('message', e => { window.__got = e.data; });</script>`;

  let shellHtml = '';
  const B = await listen((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(appPage);
  }, 'localhost');
  const A = await listen((req, res) => {
    if (req.url === '/shell') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end(shellHtml); }
    if (req.url === '/app-same') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end(appPage); }
    res.writeHead(404); res.end('nf');
  }, '127.0.0.1');

  const browser = await chromium.launch();
  try {
    // 1) รูปแบบที่รับ: เนื้อหาข้าม origin + allow-same-origin
    shellHtml = shellPage(`${B.origin}/app.html`, 'allow-scripts allow-same-origin allow-forms');
    let ctx = await browser.newContext();
    let page = await ctx.newPage();
    await page.goto(`${A.origin}/shell`);
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [REAL_KEY, REAL_VAL]);
    await page.reload();
    const frame = page.frameLocator('#f');
    await page.waitForFunction(() => window.__got !== undefined, null, { timeout: 10000 });
    const cross = await page.evaluate(() => window.__got);
    check('รูปแบบที่รับ: iframe ข้าม origin เขียนและอ่าน localStorage ของตัวเองได้', cross && cross.own === 'ok');
    check('รูปแบบที่รับ: iframe อ่านข้อมูลจริงของแม่ไม่ได้ (parent.localStorage ถูกบล็อก)', cross && String(cross.parentRead).startsWith('BLOCKED'));
    check('รูปแบบที่รับ: iframe เข้าถึง document ของหน้าแม่ไม่ได้', cross && String(cross.parentDoc).startsWith('BLOCKED'));
    const parentSees = await page.evaluate(() => {
      try { return document.getElementById('f').contentWindow.localStorage.getItem('sim-own'); } catch (e) { return 'BLOCKED ' + e.name; }
    });
    check('รูปแบบที่รับ: หน้าแม่อ่าน localStorage ของ iframe ไม่ได้', String(parentSees).startsWith('BLOCKED'));
    const realAfter = await page.evaluate(([k]) => localStorage.getItem(k), [REAL_KEY]);
    check('รูปแบบที่รับ: ข้อมูลจริงของแม่ไม่ถูกเขียนทับ', realAfter === REAL_VAL);
    await ctx.close();

    // 2) รูปแบบที่ปฏิเสธ: เนื้อหา origin เดียวกับเปลือก + allow-same-origin ต้องรั่ว (ยืนยันว่าการตรวจจับใช้ได้)
    shellHtml = shellPage('/app-same', 'allow-scripts allow-same-origin allow-forms');
    ctx = await browser.newContext();
    page = await ctx.newPage();
    await page.goto(`${A.origin}/shell`);
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [REAL_KEY, REAL_VAL]);
    await page.reload();
    await page.waitForFunction(() => window.__got !== undefined, null, { timeout: 10000 });
    const leak = await page.evaluate(() => window.__got);
    check('รูปแบบที่ปฏิเสธ: เนื้อหา origin เดียวกันอ่านข้อมูลจริงได้ (รั่ว ตรวจพบ)', leak && leak.parentRead === REAL_VAL);
    await ctx.close();
  } finally {
    await browser.close();
    A.server.close(); B.server.close();
  }
  const failed = results.filter(r => !r[1]).length;
  console.log(`\nP0 การแยกข้อมูล: ผ่าน ${results.length - failed}, ไม่ผ่าน ${failed}`);
  process.exit(failed === 0 ? 0 : 1);
}

run().catch(e => { console.error(e); process.exit(1); });
