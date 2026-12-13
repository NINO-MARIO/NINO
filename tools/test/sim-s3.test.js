/* Flux-OS S3: บัสระหว่างแอป (แผนหัวข้อ 12 แถว relay, หัวข้อ 15 แถว S3, หัวข้อ 20)
   ข้อความ relay จากแอปต้องผ่านเชลล์ ตรวจผู้ส่ง ผู้รับ ขนาด ความลับ และบันทึกล็อกทุกข้อความ
   - กรณีที่ไม่ได้ประกาศถูกปฏิเสธ 100%
   - กรณีที่ประกาศครบผ่าน และผู้รับได้รับข้อความที่ผ่านเท่านั้น
   - ล็อกมีรายการครบทุกข้อความ โดยไม่มีเนื้อหาข้อความ
   - console error = 0 และ pageerror = 0
   รัน: node tools/test/sim-s3.test.js */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { serve, ROOT } = require('../sim/copy-server.js');

const results = [];
const check = (name, ok, extra) => { results.push([name, !!ok]); console.log((ok ? 'ผ่าน: ' : 'ไม่ผ่าน: ') + name + (extra ? ' — ' + extra : '')); };
const listen = (srv) => new Promise(r => srv.listen(0, '127.0.0.1', () => r(srv.address().port)));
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
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'flux-s3-'));
  const base = JSON.parse(fs.readFileSync(path.join(APPS, 'nino.json'), 'utf8'));
  const write = (id, extra) => fs.writeFileSync(path.join(tmp, id + '.json'), JSON.stringify(Object.assign({}, base, { id, name: 'App ' + id, path: 'chat.html' }, extra), null, 2));
  write('chat', { ops: base.ops.concat([]), accepts: ['state'] });            // ผู้ส่งหลัก: ประกาศ relay, รับ state
  write('d1', { accepts: [] });                                                // ประกาศ relay แต่ไม่รับอะไร
  write('d2', { ops: base.ops.filter(o => o !== 'relay'), accepts: ['state'] }); // รับ state แต่ไม่ประกาศ relay
  write('d3', { accepts: ['state'] });                                         // ไม่ได้เปิด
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

    // เปิด chat, d1, d2 (ไม่ได้เปิด d3)
    for (const id of ['chat', 'd1', 'd2']) {
      await page.click('#home-btn');
      await page.click(`.app[data-app="${id}"]`);
      await page.waitForFunction(() => window.simReady && window.simReady(), null, { timeout: 30000 }).catch(() => {});
    }
    const frameOf = async (id) => { const el = await page.$('#frame-' + id); return el ? await el.contentFrame() : null; };
    // ผู้รับเก็บข้อความ relay ที่ได้รับ
    const listen = (id) => frameOf(id).then(f => f.evaluate(() => { window.__in = []; window.addEventListener('message', e => { if (e.data && e.data.sim === 'relay') window.__in.push(e.data); }); }));
    await listen('chat'); await listen('d2');
    const send = async (fromId, args) => {
      const f = await frameOf(fromId);
      return f.evaluate(({ args }) => new Promise(res => {
        const id = 'r-' + Math.random().toString(36).slice(2);
        const onMsg = (e) => { if (e.data && e.data.sim === 'reply' && e.data.id === id) { window.removeEventListener('message', onMsg); res(e.data); } };
        window.addEventListener('message', onMsg);
        window.parent.postMessage({ v: 1, id, op: 'relay', args }, '*');
        setTimeout(() => res({ timeout: true }), 4000);
      }), { args });
    };

    // ผู้ส่งที่ไม่ได้ประกาศ relay (d2) ต้องถูกปฏิเสธ
    const notDeclared = await send('d2', { to: 'chat', op: 'state', payload: { a: 1 } });
    // ปลายทางไม่รับ op (d1 accepts [])
    const notAccepted = await send('chat', { to: 'd1', op: 'state', payload: { a: 2 } });
    // ส่งถึงตัวเอง
    const self = await send('chat', { to: 'chat', op: 'state', payload: { a: 3 } });
    // ปลายทางไม่ได้เปิด (d3)
    const closed = await send('chat', { to: 'd3', op: 'state', payload: { a: 4 } });
    // เกินขนาด 4 KB
    const big = await send('chat', { to: 'd2', op: 'state', payload: { big: 'x'.repeat(5000) } });
    // ข้อความเป็นความลับ
    const secret = await send('chat', { to: 'd2', op: 'state', payload: { note: 'password=hunter2' } });
    // ถูกต้อง: ประกาศครบ ผู้รับรับ state
    const okRes = await send('chat', { to: 'd2', op: 'state', payload: { hello: 'สวัสดี' } });
    // คอนโทรลเลอร์ห้ามส่ง relay เอง (ต้องมาจากแอป)
    await page.click('#recents-btn'); await page.click('[data-shell="settings"]'); await page.click('#lv-tap');
    const ctrl = await page.evaluate(() => window.simBus({ v: 1, id: 'ctrl-relay', op: 'relay', args: { to: 'd2', op: 'state', payload: {} } }).then(r => r, e => ({ ok: false, error: String(e.message || e) })));

    check('ผู้ส่งที่ไม่ได้ประกาศ relay ถูกปฏิเสธ', notDeclared.ok === false && notDeclared.error === 'not-declared', JSON.stringify(notDeclared));
    check('ปลายทางที่ไม่รับ op ถูกปฏิเสธ', notAccepted.ok === false && notAccepted.error === 'not-accepted', JSON.stringify(notAccepted));
    check('ส่งถึงตัวเองถูกปฏิเสธ', self.ok === false && self.error === 'self', JSON.stringify(self));
    check('ปลายทางที่ไม่ได้เปิดถูกปฏิเสธ', closed.ok === false && closed.error === 'target-closed', JSON.stringify(closed));
    check('payload เกิน 4 KB ถูกปฏิเสธ', big.ok === false && big.error === 'too-large', JSON.stringify(big).slice(0, 80));
    check('payload เป็นความลับถูกปฏิเสธ', secret.ok === false && secret.error === 'sensitive', JSON.stringify(secret));
    check('ข้อความที่ประกาศครบผ่านและส่งถึงผู้รับ', okRes.ok === true, JSON.stringify(okRes));
    check('คอนโทรลเลอร์ส่ง relay เองไม่ได้ แม้มีสิทธิ์แตะ', ctrl && ctrl.ok === false && /relay-from-app-only|not-implemented/.test(String(ctrl.error)), JSON.stringify(ctrl).slice(0, 120));

    const inD2 = await (await frameOf('d2')).evaluate(() => window.__in);
    check('ผู้รับได้รับเฉพาะข้อความที่ผ่าน (1 ข้อความ)', inD2.length === 1 && inD2[0].from === 'chat' && inD2[0].op === 'state' && inD2[0].payload.hello === 'สวัสดี', JSON.stringify(inD2).slice(0, 160));
    const inD2Text = JSON.stringify(inD2);
    check('ข้อความที่ถูกปฏิเสธไม่ไปถึงผู้รับ', !/hunter2/.test(inD2Text) && !/xxxxx/.test(inD2Text) && !/"a":/.test(inD2Text));

    const logAll = await page.evaluate(() => window.simLog());
    const relayLog = logAll.filter(e => e.op === 'relay');
    const logText = JSON.stringify(logAll);
    check(`ทุกข้อความ relay มีรายการในล็อก (${relayLog.length} รายการ)`, relayLog.length >= 8, 'ต้องมีอย่างน้อย 8 (ปฏิเสธ 6 + ผ่าน 1 + คอนโทรลเลอร์ 1)');
    check('ล็อกไม่มีเนื้อหา payload', !/hunter2/.test(logText) && !/xxxxxxxxxx/.test(logText));
    check('console error = 0 และ pageerror = 0', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    check('เทส S3 ทำงานจนจบ', false, String(e.message || e).split('\n')[0]);
  } finally {
    if (ctx) await ctx.close();
    await browser.close();
    shellSrv.close();
    appSrv.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  const failed = results.filter(r => !r[1]).length;
  console.log(`\nS3 บัสระหว่างแอป: ผ่าน ${results.length - failed}, ไม่ผ่าน ${failed}`);
  process.exit(failed === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
