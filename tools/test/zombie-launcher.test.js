/* Zombie Warehouse launcher (js/zombie.js). Run: node tools/test/zombie-launcher.test.js
   The live site is replaced by routes, so the result does not depend on the network.
   1. the launcher button sits in the toolbar next to 168ro, and 168ro is still there
   2. the button is the same size as the toolbar buttons beside it
   3. live site reachable: the frame opens the live site even when a bundled copy exists
   4. live site down, bundled copy present: the frame opens the bundled copy
   5. live site down, no bundled copy: the frame opens the live site
   6. Escape hides the game, reopening keeps the frame source (no reload)
   7. the bundled copy's assets all exist in the repo
   Needs playwright + chromium (the machine's own browser install). */
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const LIVE = 'https://zombie-warehouse.onrender.com/';
const LOCAL = 'games/zombie-warehouse/index.html';
let pass = 0, fail = 0;
function ok(c, name) { if (c) pass++; else { fail++; console.log('  FAIL: ' + name); } }

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.webmanifest': 'application/manifest+json' };
function serve() {
  return http.createServer((req, res) => {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const f = path.join(ROOT, p === '/' ? 'index.html' : p);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('nf'); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  });
}

// live: 'up' answers 200, 'down' aborts the request; local: whether a bundled copy is answered
async function openApp(browser, base, live, local) {
  const c = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await c.addInitScript(() => { try { localStorage.setItem('nino.local.welcome', '1'); } catch (e) {} });
  const page = await c.newPage();
  await page.route('https://zombie-warehouse.onrender.com/**', r => live === 'up'
    ? r.fulfill({ status: 200, contentType: 'text/html', body: '<html>live</html>' }) : r.abort());
  // the copy file is in the repo, so "no bundled copy" is simulated by answering 404 for it
  await page.route('**/' + LOCAL, r => local
    ? r.fulfill({ status: 200, contentType: 'text/html', body: '<html>local copy</html>' })
    : r.fulfill({ status: 404, body: 'nf' }));
  await page.goto(base + '/chat.html', { waitUntil: 'load' }).catch(() => null);
  await page.waitForSelector('#btn-zombie', { timeout: 15000 }).catch(() => null);
  return { c, page };
}
async function openGame(page) {
  await page.click('#btn-zombie').catch(() => null);
  await page.waitForSelector('#zombie-root.on', { timeout: 5000 }).catch(() => null);
  await page.waitForFunction(() => { const f = document.getElementById('zw-frame'); return f && f.getAttribute('src'); }, null, { timeout: 8000 }).catch(() => null);
  return page.evaluate(() => document.getElementById('zw-frame').getAttribute('src'));
}

(async () => {
  const { chromium } = require('playwright');
  const srv = serve();
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  try {
    // 1-2, 6: live down, no bundled copy
    let s = await openApp(browser, base, 'down', false);
    const docked = await s.page.evaluate(() => {
      const z = document.getElementById('btn-zombie'), t = document.getElementById('btn-site168');
      return { zombie: !!z, site168: !!t, after: !!(z && t && t.nextElementSibling === z) };
    });
    ok(docked.zombie, 'launcher button is docked');
    ok(docked.site168, '168ro button is still docked');
    ok(docked.after, 'launcher button sits right after the 168ro button');
    const box = await s.page.locator('#btn-zombie').boundingBox().catch(() => null);
    const boxRef = await s.page.locator('#btn-site168').boundingBox().catch(() => null);
    ok(box && boxRef && Math.round(box.width) === Math.round(boxRef.width) && Math.round(box.height) === Math.round(boxRef.height), 'launcher button is the same size as the toolbar buttons beside it');

    const src1 = await openGame(s.page);
    ok(src1 === LIVE, 'live down and no bundled copy: frame opens the live site (got ' + src1 + ')');
    const remoteSandbox = await s.page.locator('#zw-frame').getAttribute('sandbox');
    ok(remoteSandbox === 'allow-scripts allow-forms allow-popups', 'remote game frame remains sandboxed without same-origin access');
    await s.page.keyboard.press('Escape');
    await s.page.waitForTimeout(100);
    ok(!(await s.page.evaluate(() => document.getElementById('zombie-root').classList.contains('on'))), 'Escape hides the game');
    const src2 = await openGame(s.page);
    ok(src2 === src1, 'reopening keeps the same frame source');
    await s.c.close();

    // 3: live reachable, bundled copy also present: live wins (online rooms and leaderboard need the server)
    s = await openApp(browser, base, 'up', true);
    const src3 = await openGame(s.page);
    ok(src3 === LIVE, 'live reachable with a bundled copy: frame opens the live site (got ' + src3 + ')');
    await s.c.close();

    // 4: live down, bundled copy present: the copy is used
    s = await openApp(browser, base, 'down', true);
    const src4 = await openGame(s.page);
    ok(src4 === LOCAL, 'live down with a bundled copy: frame opens the bundled copy (got ' + src4 + ')');
    const localSandbox = await s.page.locator('#zw-frame').getAttribute('sandbox');
    ok(localSandbox === 'allow-scripts allow-forms allow-popups', 'bundled game copy remains sandboxed too');
    await s.c.close();

    // 7: every asset the bundled copy names is in the repo
    const html = fs.existsSync(path.join(ROOT, LOCAL)) ? fs.readFileSync(path.join(ROOT, LOCAL), 'utf8') : '';
    const refs = [...new Set((html.match(/assets\/[A-Za-z0-9_.\-]+/g) || []))];
    const missing = refs.filter(r => !fs.existsSync(path.join(ROOT, 'games/zombie-warehouse', r)));
    ok(refs.length > 0 && missing.length === 0, 'bundled copy has its assets (' + refs.length + ' referenced, missing: ' + (missing.join(',') || 'none') + ')');
  } catch (e) {
    fail++; console.log('  FAIL: ' + (e && e.message || e));
  } finally {
    await browser.close();
    srv.close();
  }
  console.log('zombie-launcher: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
