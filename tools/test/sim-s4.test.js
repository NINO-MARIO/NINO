/* Flux-OS S4: แอปที่สาม = เกม Outlaw (แผนหัวข้อ 15 แถว S4, หัวข้อ 20)
   - เพิ่มเกมด้วยไฟล์ manifest ใหม่ไฟล์เดียว โดยไม่แก้ tools/sim/index.html (ตรวจด้วย git diff ใน verify)
   - ตัวตรวจ path ยอมรับเฉพาะไฟล์รากเดิมหรือ games/<slug>/index.html
   - เกมเปิดในกรอบ แสดงผลได้ และยังแสดงผลหลังตัดเน็ต (ไม่รีโหลด)
   - ไม่มีคำขอภายนอก, console error = 0, pageerror = 0
   รัน: node tools/test/sim-s4.test.js */
'use strict';
const fs = require('fs');
const path = require('path');
const { serve, ROOT } = require('../sim/copy-server.js');
const M = require('../sim/manifest.js');

const results = [];
const check = (name, ok, extra) => { results.push([name, !!ok]); console.log((ok ? 'ผ่าน: ' : 'ไม่ผ่าน: ') + name + (extra ? ' — ' + extra : '')); };
const listen = (srv) => new Promise(r => srv.listen(0, '127.0.0.1', () => r(srv.address().port)));
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const APPS = path.join(ROOT, 'tools', 'sim', 'apps');

function loadPlaywright() {
  const tries = ['playwright', '/opt/npm-tools/node_modules/playwright', path.join(process.env.HOME || '', '.npm-global/lib/node_modules/playwright')];
  for (const t of tries) { try { return require(t); } catch (e) { /* ถัดไป */ } }
  throw new Error('playwright is not installed');
}

// 1) manifest ของเกม และกฎ path
const outlaw = JSON.parse(fs.readFileSync(path.join(APPS, 'outlaw.json'), 'utf8'));
check('manifest ของ Outlaw ผ่านตัวตรวจ', M.validate(outlaw).length === 0, M.validate(outlaw).join(',') || 'ไม่มีข้อผิดพลาด');
const pathOk = ['games/outlaw/index.html', 'chat.html'];
const pathBad = ['games/../x/index.html', 'games/outlaw/other.html', '/games/outlaw/index.html', 'games/Outlaw/index.html', 'games/a/b/index.html'];
check('path ที่ถูกต้องผ่าน', pathOk.every(p => !M.validate(Object.assign({}, outlaw, { path: p })).includes('bad-path')));
check(`path ที่ไม่ปลอดภัย ${pathBad.length} กรณีถูกปฏิเสธ 100%`, pathBad.every(p => M.validate(Object.assign({}, outlaw, { path: p })).includes('bad-path')));

(async () => {
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const shellSrv = serve(false);                 // โฟลเดอร์แอปจริง: มี outlaw
  const shell = `http://127.0.0.1:${await listen(shellSrv)}`;
  const appSrv = serve(true);
  const appB = `http://127.0.0.1:${await listen(appSrv)}`;
  const errors = [];
  const attempts = [];
  let ctx = null;
  try {
    ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.route('**/*', r => {
      const u = new URL(r.request().url());
      if (u.hostname === '127.0.0.1') return r.continue();
      attempts.push(u.origin + u.pathname.slice(0, 60));
      return r.abort();
    });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|ERR_INTERNET_DISCONNECTED/.test(m.text())) errors.push(m.text()); });
    await page.goto(`${shell}/tools/sim/index.html?frame=${encodeURIComponent(appB)}`, { waitUntil: 'load' });
    await page.waitForSelector('#home .app[data-app="outlaw"]', { timeout: 15000 });
    check('ปุ่ม Outlaw ปรากฏจาก manifest โดยไม่แก้เชลล์', true);

    await page.click('.app[data-app="outlaw"]');
    await page.waitForSelector('#frame-outlaw', { timeout: 10000 });
    const gameShown = async () => {
      const el = await page.$('#frame-outlaw');
      const fr = el ? await el.contentFrame() : null;
      if (!fr) return { ok: false, why: 'no-frame' };
      return fr.evaluate(() => ({
        path: location.pathname,
        canvas: document.querySelectorAll('canvas').length,
        kids: document.body ? document.body.querySelectorAll('*').length : 0,
        text: (document.body && document.body.innerText || '').trim().length
      })).then(r => Object.assign(r, { ok: r.path === '/games/outlaw/index.html' && (r.canvas > 0 || r.kids > 20) }));
    };
    let g = null;
    for (let i = 0; i < 60; i++) { g = await gameShown(); if (g.ok) break; await sleep(500); }
    check('เกม Outlaw เปิดในกรอบและแสดงผล', g && g.ok, JSON.stringify(g));
    const ready = await page.evaluate(() => !!(window.simReady && window.simReady()));
    check('เกมโหลดตัวแทนของเชลล์ (sim-agent) ได้', ready);

    // ตัดเน็ตหลังโหลดแล้ว แล้วเปิดเกมซ้ำจากโฮม (ไม่รีโหลด)
    await ctx.setOffline(true);
    await page.click('#home-btn');
    await page.click('.app[data-app="outlaw"]');
    await sleep(800);
    const g2 = await gameShown();
    check('ตัดเน็ตหลังโหลดแล้วเกมยังแสดงผล', g2 && g2.ok, JSON.stringify(g2));
    await ctx.setOffline(false);

    check('ไม่มีคำขอภายนอก', attempts.length === 0, attempts.slice(0, 3).join(', '));
    check('console error = 0 และ pageerror = 0', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    check('เทส S4 ทำงานจนจบ', false, String(e.message || e).split('\n')[0]);
  } finally {
    if (ctx) await ctx.close();
    await browser.close();
    shellSrv.close();
    appSrv.close();
  }
  const failed = results.filter(r => !r[1]).length;
  console.log(`\nS4 แอปที่สาม (Outlaw): ผ่าน ${results.length - failed}, ไม่ผ่าน ${failed}`);
  process.exit(failed === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
