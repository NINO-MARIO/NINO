/* Flux-OS S2: ตัวจัดการหน้าต่าง (แผนหัวข้อ 15 แถว S2, หัวข้อ 20)
   - เปิดแอปและกลับได้ 10 จาก 10 ครั้ง (เปิด → โฮม → เปิดซ้ำ) โดยแอปยังพร้อมทำงาน
   - สถานะของแอปคงอยู่หลังสลับ: ค่าที่พิมพ์ในแชทยังอยู่หลังไปแอปอื่นแล้วกลับมาทางรายการล่าสุด
   - ปิดแอปแล้วไม่มีเฟรมค้าง และไม่เปิดเกิน 3 แอป
   - console error = 0 และ pageerror = 0 (คำขอภายนอกที่ถูกบล็อกไม่นับ)
   รัน: node tools/test/sim-s2.test.js */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { serve, ROOT } = require('../sim/copy-server.js');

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

(async () => {
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const appSrv = serve(true);
  const appB = `http://127.0.0.1:${await listen(appSrv)}`;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'flux-s2-'));
  // แอปทดสอบ: ทั้งหมดเป็นหน้าแชท (ไม่มีวิดีโอเปิดและไม่พาไปหน้าอื่น) เพื่อให้สถานะวัดได้
  const chatM = JSON.parse(fs.readFileSync(path.join(APPS, 'nino.json'), 'utf8'));
  const mk = (id) => Object.assign({}, chatM, { id, name: 'Chat ' + id.toUpperCase(), path: 'chat.html' });
  ['chat', 'd1', 'd2', 'd3'].forEach(id => fs.writeFileSync(path.join(tmp, id + '.json'), JSON.stringify(mk(id), null, 2)));
  const shellSrv = serve(false, { appsDir: tmp });
  const shell = `http://127.0.0.1:${await listen(shellSrv)}`;
  const errors = [];
  let ctx = null;
  try {
    ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.route('**/*', r => { const h = new URL(r.request().url()).hostname; return h === '127.0.0.1' ? r.continue() : r.abort(); });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED/.test(m.text())) errors.push(m.text()); });
    await page.goto(`${shell}/tools/sim/index.html?frame=${encodeURIComponent(appB)}`, { waitUntil: 'load' });
    await page.waitForSelector('#home .app[data-app="chat"]', { timeout: 15000 });
    const frameOf = async (id) => { const el = await page.$('#frame-' + id); return el ? await el.contentFrame() : null; };
    const visibleFrame = () => page.evaluate(() => { const f = document.querySelector('#screen iframe:not([hidden])'); return f ? f.id : null; });

    // 1) เปิด → โฮม → เปิดซ้ำ 10 รอบ: ต้องกลับมาพร้อมทำงานทุกรอบ
    let okCycles = 0;
    await page.click('.app[data-app="chat"]');
    await page.waitForFunction(() => window.simReady && window.simReady(), null, { timeout: 30000 });
    for (let i = 0; i < 10; i++) {
      await page.click('#home-btn');
      await page.click('.app[data-app="chat"]');
      await page.waitForFunction(() => window.simReady && window.simReady(), null, { timeout: 15000 }).catch(() => {});
      const vis = await visibleFrame();
      if (vis === 'frame-chat' && await page.evaluate(() => !!(window.simReady && window.simReady()))) okCycles++;
    }
    check('เปิดแอปและกลับได้ 10 จาก 10 ครั้ง', okCycles === 10, `ได้ ${okCycles}/10`);

    // 2) สถานะคงอยู่หลังสลับ: พิมพ์ในแชท ไปแอป d1 แล้วกลับมาทางรายการล่าสุด
    const cf = await frameOf('chat');
    await cf.evaluate(() => { const t = document.getElementById('prompt-input'); if (t) t.value = 'S2-คงอยู่'; });
    await page.click('.app[data-app="chat"]').catch(() => {});
    await page.click('#home-btn');
    await page.click('.app[data-app="d1"]');
    await page.waitForFunction(() => window.simReady && window.simReady(), null, { timeout: 15000 }).catch(() => {});
    await page.click('#recents-btn');
    await page.click('[data-switch="chat"]');
    const back = await (await frameOf('chat')).evaluate(() => { const t = document.getElementById('prompt-input'); return t ? t.value : null; });
    check('สถานะคงอยู่หลังสลับ: ค่าที่พิมพ์ในแชทยังอยู่', back === 'S2-คงอยู่', `ได้ ${JSON.stringify(back)}`);
    check('หลังสลับกลับมาที่แชท และเฟรมแชทยังพร้อม', (await visibleFrame()) === 'frame-chat' && await page.evaluate(() => !!(window.simReady && window.simReady())));

    // 3) จำกัดสูงสุด 3 แอป: เปิด d2 ได้ (รวม 3) แต่ d3 ต้องถูกปฏิเสธ
    await page.click('#home-btn');
    await page.click('.app[data-app="d2"]');
    await page.click('#home-btn');
    await page.click('.app[data-app="d3"]');
    const openNow = await page.evaluate(() => window.simOpenApps());
    const msg = await page.evaluate(() => document.getElementById('msg').textContent);
    check('เปิดได้ไม่เกิน 3 แอป: แอปที่ 4 ถูกปฏิเสธพร้อมข้อความ', openNow.length === 3 && !openNow.includes('d3') && /ไม่เกิน 3/.test(msg), `เปิดอยู่: ${openNow.join(',')} | ${msg}`);

    // 4) ปิดแอป: ลบเฟรม และไม่มีเฟรมค้าง
    await page.click('#home-btn');
    await page.click('#recents-btn');
    await page.click('[data-close="d1"]');
    const afterClose = await page.evaluate(() => ({ frames: Array.from(document.querySelectorAll('#screen iframe')).map(f => f.id), open: window.simOpenApps() }));
    check('ปิดแอป d1 แล้วไม่มีเฟรมค้าง', !afterClose.frames.includes('frame-d1') && !afterClose.open.includes('d1'), afterClose.frames.join(','));

    // 5) ปุ่มหยุดทันทียังทำงานกับแอปที่เปิดอยู่
    await page.click('[data-shell="settings"]'); await page.click('#lv-tap');
    await page.click('#recents-btn'); await page.click('[data-shell="settings"]'); await page.click('#kill');
    const lvl = await page.evaluate(() => window.simLevel());
    check('ปุ่มหยุดทันทียังทำงานหลังมีหลายเฟรม', lvl === 'none', 'ระดับ=' + lvl);

    check('console error = 0 และ pageerror = 0', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    check('เทส S2 ทำงานจนจบ', false, String(e.message || e).split('\n')[0]);
  } finally {
    if (ctx) await ctx.close();
    await browser.close();
    shellSrv.close();
    appSrv.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  const failed = results.filter(r => !r[1]).length;
  console.log(`\nS2 ตัวจัดการหน้าต่าง: ผ่าน ${results.length - failed}, ไม่ผ่าน ${failed}`);
  process.exit(failed === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
