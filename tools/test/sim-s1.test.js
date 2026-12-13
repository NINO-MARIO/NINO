/* Flux-Sim S1: ทะเบียนและตัวเรียก (แผนหัวข้อ 15 แถว S1, หัวข้อ 20)
   1) ตัวตรวจ manifest (node): ชุดกรณีผิด 100% ต้องถูกปฏิเสธ และกรณีถูกต้องต้องผ่าน
   2) เบราว์เซอร์: เชลล์สร้างปุ่มจาก manifest 2 แอปจริง (Lobby, Chat)
   3) เบราว์เซอร์: เพิ่มแอปใหม่ด้วยไฟล์ manifest ในโฟลเดอร์ทดสอบโดยไม่แก้ tools/sim/index.html
      และ manifest ผิด 1 ไฟล์ถูกปฏิเสธ ไม่มีปุ่ม
   รัน: node tools/test/sim-s1.test.js */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { serve, ROOT } = require('../sim/copy-server.js');
const M = require('../sim/manifest.js');

const results = [];
const check = (name, ok, extra) => { results.push([name, !!ok]); console.log((ok ? 'ผ่าน: ' : 'ไม่ผ่าน: ') + name + (extra ? ' — ' + extra : '')); };
const listen = (srv) => new Promise(r => srv.listen(0, '127.0.0.1', () => r(srv.address().port)));
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const APPS = path.join(ROOT, 'tools', 'sim', 'apps');
const read = (n) => JSON.parse(fs.readFileSync(path.join(APPS, n), 'utf8'));

function loadPlaywright() {
  const tries = ['playwright', '/opt/npm-tools/node_modules/playwright', path.join(process.env.HOME || '', '.npm-global/lib/node_modules/playwright')];
  for (const t of tries) { try { return require(t); } catch (e) { /* ถัดไป */ } }
  throw new Error('playwright is not installed');
}

// 1) ตัวตรวจ: กรณีถูกต้องผ่านหมด กรณีผิดทั้งหมดถูกปฏิเสธ
const good = [read('nino.json'), read('outlaw.json')];
const goodOk = good.every(m => M.validate(m).length === 0);
check('manifest จริงสองไฟล์ผ่านตัวตรวจ', goodOk, good.map(m => m.id).join(', '));
const base = () => JSON.parse(JSON.stringify(read('nino.json')));
const bad = [
  ['ไม่ใช่ object', 'x'], ['เป็น array', []], ['null', null],
  ['ฟิลด์ไม่รู้จัก', Object.assign(base(), { extra: 1 })],
  ['ขาด id', (() => { const m = base(); delete m.id; return m; })()],
  ['เวอร์ชัน 2', Object.assign(base(), { v: 2 })],
  ['id มีตัวพิมพ์ใหญ่', Object.assign(base(), { id: 'Lobby' })],
  ['id มีช่องว่าง', Object.assign(base(), { id: 'my app' })],
  ['name ว่าง', Object.assign(base(), { name: '   ' })],
  ['name ยาวเกิน', Object.assign(base(), { name: 'x'.repeat(41) })],
  ['path ไดเรกทอรี', Object.assign(base(), { path: '../x.html' })],
  ['path ไม่ใช่ .html', Object.assign(base(), { path: 'x.js' })],
  ['path มีเครื่องหมาย /', Object.assign(base(), { path: 'a/b.html' })],
  ['icon ไม่อยู่ในรายการ', Object.assign(base(), { icon: 'Z' })],
  ['icon เป็นสัญลักษณ์ตรง ๆ', Object.assign(base(), { icon: '◈' })],
  ['accent ไม่อยู่ในรายการ', Object.assign(base(), { accent: 'red' })],
  ['ops ว่าง', Object.assign(base(), { ops: [] })],
  ['ops เป็น string', Object.assign(base(), { ops: 'tap' })],
  ['op ไม่รู้จัก eval', Object.assign(base(), { ops: ['eval'] })],
  ['op ซ้ำ', Object.assign(base(), { ops: ['tap', 'tap'] })],
  ['ops เกิน 12', Object.assign(base(), { ops: ['state','native','read-state','tap','type','back','home','screenshot','kill','state','tap','type','back'] })],
  ['offline ไม่ใช่ boolean', Object.assign(base(), { offline: 'yes' })],
  ['origin ภายนอก', Object.assign(base(), { origin: 'https://evil.example.com' })],
  ['origin เป็น javascript:', Object.assign(base(), { origin: 'javascript:alert(1)' })],
];
let badMissed = [];
for (const [label, m] of bad) {
  const errs = M.validate(m);
  if (errs.length === 0) badMissed.push(label);
}
check(`กรณีผิด ${bad.length} กรณีถูกปฏิเสธ 100%`, badMissed.length === 0, badMissed.length ? 'หลุด: ' + badMissed.join(', ') : '');
const dupRes = M.validateList([read('nino.json'), read('nino.json')]);
check('id ซ้ำตัวหลังถูกปฏิเสธ', dupRes.ok.length === 1 && dupRes.rejected.length === 1 && dupRes.rejected[0].errors.includes('dup-id'));

(async () => {
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const appSrv = serve(true);
  const appB = `http://127.0.0.1:${await listen(appSrv)}`;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'flux-s1-'));
  try {
    // 2) โฟลเดอร์แอปจริงเท่านั้น: 2 ปุ่ม ไม่มีรายการที่ถูกปฏิเสธ
    const realSrv = serve(false);
    const realShell = `http://127.0.0.1:${await listen(realSrv)}`;
    const errors2 = [];
    const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx2.route('**/*', r => { const h = new URL(r.request().url()).hostname; return h === '127.0.0.1' ? r.continue() : r.abort(); });
    const page2 = await ctx2.newPage();
    page2.on('pageerror', e => errors2.push('pageerror: ' + e.message));
    page2.on('console', m => { if (m.type() === 'error') errors2.push(m.text()); });
    await page2.goto(`${realShell}/tools/sim/index.html?frame=${encodeURIComponent(appB)}`, { waitUntil: 'load' });
    await page2.waitForFunction(() => document.querySelectorAll('#home .app[data-app]').length >= 2, null, { timeout: 15000 }).catch(() => {});
    const real = await page2.evaluate(() => ({ ids: [...document.querySelectorAll('#home .app[data-app]')].map(b => b.dataset.app), rej: window.simApps ? window.simApps.rejected.length : -1 }));
    check('เชลล์สร้างปุ่มจาก manifest จริง 2 แอป (nino, outlaw) และปุ่มเปลือก 2 (ตั้งค่า, ร้านแอป)', real.ids.slice().sort().join(',') === 'nino,outlaw,settings,store' && real.rej === 0, JSON.stringify(real));
    check('โฟลเดอร์แอปจริง: console error = 0 และ pageerror = 0', errors2.length === 0, errors2.slice(0, 2).join(' | '));
    await ctx2.close();
    realSrv.close();

    // 3) เพิ่มแอปด้วยไฟล์ใหม่ในโฟลเดอร์ทดสอบ โดยไม่แก้ tools/sim/index.html
    fs.copyFileSync(path.join(APPS, 'nino.json'), path.join(tmp, 'nino.json'));
    fs.copyFileSync(path.join(APPS, 'outlaw.json'), path.join(tmp, 'outlaw.json'));
    fs.writeFileSync(path.join(tmp, 'demo.json'), JSON.stringify({ v: 1, id: 'demo', name: 'Demo S1', path: 'index.html', icon: 'spark', accent: 'cyan', ops: ['state', 'tap'], offline: true }, null, 2));
    fs.writeFileSync(path.join(tmp, 'bad.json'), JSON.stringify({ v: 1, id: 'bad', name: 'Bad', path: '../x.html', icon: 'Z', accent: 'red', ops: ['eval'], offline: 1 }));
    const shellIndexBefore = fs.readFileSync(path.join(ROOT, 'tools', 'sim', 'index.html'), 'utf8');
    const extSrv = serve(false, { appsDir: tmp });
    const extShell = `http://127.0.0.1:${await listen(extSrv)}`;
    const errors3 = [];
    const ctx3 = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx3.route('**/*', r => { const h = new URL(r.request().url()).hostname; return h === '127.0.0.1' ? r.continue() : r.abort(); });
    const page3 = await ctx3.newPage();
    const navs = [];
    page3.on('framenavigated', f => { if (f !== page3.mainFrame()) navs.push(f.url()); });
    page3.on('pageerror', e => errors3.push('pageerror: ' + e.message));
    page3.on('console', m => { if (m.type() === 'error') errors3.push(m.text()); });
    await page3.goto(`${extShell}/tools/sim/index.html?frame=${encodeURIComponent(appB)}`, { waitUntil: 'load' });
    await page3.waitForFunction(() => document.querySelectorAll('#home .app[data-app]').length >= 5, null, { timeout: 15000 }).catch(() => {});
    const ext = await page3.evaluate(() => ({ ids: [...document.querySelectorAll('#home .app[data-app]')].map(b => b.dataset.app), rej: window.simApps ? window.simApps.rejected.map(r => r.id) : [] }));
    check('แอปใหม่ demo ปรากฏจากไฟล์ manifest โดยไม่แก้เชลล์', ext.ids.includes('demo') && ext.ids.length === 5, ext.ids.join(','));
    check('manifest ผิด (bad) ถูกปฏิเสธและไม่มีปุ่ม', ext.rej.includes('bad') && !ext.ids.includes('bad'), 'rejected=' + ext.rej.join(','));
    await page3.click('.app[data-app="demo"]');
    await sleep(800);
    check('กดปุ่ม demo แล้วเฟรมเปิด index.html ตามที่ manifest ประกาศ', navs.some(u => u.startsWith(appB + '/index.html')), navs.join(' '));
    check('เชลล์ไม่ถูกแก้ไขระหว่างเทส', fs.readFileSync(path.join(ROOT, 'tools', 'sim', 'index.html'), 'utf8') === shellIndexBefore);
    check('โฟลเดอร์แอปทดสอบ: pageerror = 0 (คำขอภายนอกที่ถูกบล็อกไม่นับ)', errors3.filter(e => e.startsWith('pageerror')).length === 0, errors3.filter(e => !e.startsWith('pageerror')).slice(0, 2).join(' | '));
    await ctx3.close();
    extSrv.close();
  } catch (e) {
    check('เทสเบราว์เซอร์ทำงานจนจบ', false, String(e.message || e).split('\n')[0]);
  } finally {
    await browser.close();
    appSrv.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  const failed = results.filter(r => !r[1]).length;
  console.log(`\nS1 ทะเบียนและตัวเรียก: ผ่าน ${results.length - failed}, ไม่ผ่าน ${failed}`);
  process.exit(failed === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
