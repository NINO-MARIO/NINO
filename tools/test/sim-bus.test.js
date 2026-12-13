/* Flux-Sim P3: บัสควบคุม schema v1 (ดูแผนหัวข้อ 12, 13, 20)
   ส่วนที่ 1 (โหนด): เมทริกซ์สิทธิ์ทั้งหมด, origin, อาร์กิวเมนต์, ล็อก 300 รายการ, ปุ่มหยุด ≤ 500 ms
   ส่วนที่ 2 (เบราว์เซอร์): เชลล์ + แอปในกรอบ + ตัวแทนจริง ผ่านบัสจริง
   รัน: node tools/test/sim-bus.test.js */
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

const assert = require('assert');
const { RANK, OPS, decide, isSensitive, createBus, LOG_MAX } = require('../sim/bus.js');
const path = require('path');
function loadPlaywright() {
  const tries = ['playwright', '/opt/npm-tools/node_modules/playwright', path.join(process.env.HOME || '', '.npm-global/lib/node_modules/playwright')];
  for (const t of tries) { try { return require(t); } catch (e) { /* next */ } }
  throw new Error('playwright is not installed');
}

const EXP = 'http://127.0.0.1:9999';
const LEVELS = ['none', 'read', 'tap', 'type'];
const VALID = {
  'state': {}, 'native': { op: 'info' }, 'read-state': { keys: ['nino.local.welcome'] }, 'screenshot': {},
  'tap': { selector: 'body' }, 'back': {}, 'home': {}, 'type': { selector: '#q', text: 'สวัสดี' }, 'kill': {}
};
const results = [];
const check = (name, ok, extra) => { results.push([name, !!ok]); console.log((ok ? 'ผ่าน: ' : 'ไม่ผ่าน: ') + name + (extra ? ' — ' + extra : '')); };
const msg = (op, args, id) => ({ v: 1, id: id || ('m-' + op), op, args: args || VALID[op] || {} });


// ส่วนที่ 2 (เบราว์เซอร์): เชลล์ + แอปในกรอบต่างต้นทาง + ตัวแทนจริง
async function browserTests() {
  const http = require('http'), fs = require('fs'), path = require('path');
  const ROOT = path.resolve(__dirname, '..', '..');
  const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.mp4': 'video/mp4' };
  const serve = (inject) => http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    if (decodeURIComponent(new URL(req.url, 'http://x').pathname) === '/tools/sim/apps.json') { res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); return res.end(JSON.stringify(require('../sim/copy-server.js').appsList(require('path').join(__dirname, '..', 'sim', 'apps')))); }
    const f = path.join(ROOT, decodeURIComponent(url.pathname) === '/' ? 'index.html' : decodeURIComponent(url.pathname));
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('nf'); }
    const ext = path.extname(f);
    if (inject && ext === '.html') {
      const tags = '<script src="/tools/test/native-mock.js"></script><script src="/tools/sim/sim-agent.js"></script>';
      res.writeHead(200, { 'Content-Type': MIME[ext], 'Cache-Control': 'no-store' });
      return res.end(fs.readFileSync(f, 'utf8').replace(/<head[^>]*>/i, m => m + tags));
    }
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(f).pipe(res);
  });
  const listen = (srv) => new Promise(r => srv.listen(0, '127.0.0.1', () => r(srv.address().port)));
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const A = serve(false), B = serve(true);
  const shellA = `http://127.0.0.1:${await listen(A)}`;
  const appB = `http://127.0.0.1:${await listen(B)}`;
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const out = [];
  const check = (name, ok, extra) => { out.push([name, !!ok]); console.log((ok ? 'ผ่าน: ' : 'ไม่ผ่าน: ') + name + (extra ? ' — ' + extra : '')); };
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(() => {
    window.NINO_CI_POLL = 150; window.NINO_AFTER_MS = 1500; window.NINO_INTRO_TEST = false;
    try { localStorage.setItem('nino.local.welcome', '1'); } catch (e) { /* ไม่มี storage */ }
  });
  await ctx.route(u => !u.href.startsWith(shellA) && !u.href.startsWith(appB), r => r.abort());
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e.message || e)));
  const sent = [];
  let seq = 0;
  const send = (op, args) => {
    const id = 'p3-' + (++seq) + '-' + op;
    sent.push(id);
    return page.evaluate(m => window.simBus(m), { v: 1, id, op, args: args || {} });
  };
  try {
    await page.goto(`${shellA}/tools/sim/index.html?frame=${encodeURIComponent(appB)}`, { waitUntil: 'load' });
    await page.click('[data-app="nino"]');
    await waitChat(page);
    await page.waitForFunction(() => window.simReady && window.simReady(), null, { timeout: 30000 });
    const fr = page.frames().find(f => f !== page.mainFrame() && f.url().startsWith(appB));

    const lvl0 = await page.evaluate(() => window.simLevel());
    check('สิทธิ์เริ่มต้นคืออ่านอย่างเดียว', lvl0 === 'read', lvl0);

    let denyTotal = 0, denyOk = 0;
    for (let k = 0; k < 10; k++) {
      for (const [op, args] of [['tap', { selector: 'body' }], ['type', { selector: '#prompt-input', text: 'ทดสอบ' }], ['back', {}]]) {
        denyTotal++;
        const r = await send(op, args);
        if (r && r.ok === false && r.error === 'no-permission') denyOk++;
      }
    }
    check(`คำสั่งที่ไม่มีสิทธิ์ถูกปฏิเสธ 100% (${denyOk}/${denyTotal})`, denyTotal > 0 && denyOk === denyTotal);

    const rs = await send('read-state', { keys: ['nino.local.welcome'] });
    check('read-state คีย์ใน allowlist ผ่าน (อ่านได้ระดับ read)', rs.ok === true && !!rs.values && rs.values['nino.local.welcome'] === '1', JSON.stringify(rs).slice(0, 120));
    const rsDeny = await send('read-state', { keys: ['nino.api_key'] });
    check('read-state คีย์นอก allowlist ถูกปฏิเสธ', rsDeny.ok === false && rsDeny.error === 'key-not-allowed');
    const info = await send('native', { op: 'info' });
    check('native info ผ่านสะพานได้ระดับ read', info.ok === true && !!info.result && !!info.result.info && info.result.info.package === 'app.nino');

    await page.click('#recents-btn'); await page.click('[data-shell="settings"]'); await page.click('#lv-tap');
    const lvl1 = await page.evaluate(() => window.simLevel());
    const tapOk = await send('tap', { selector: 'body' });
    check('ระดับแตะ: tap ผ่าน', lvl1 === 'tap' && tapOk.ok === true, JSON.stringify(tapOk).slice(0, 120));
    const typeNo = await send('type', { selector: '#prompt-input', text: 'ทดสอบ' });
    check('ระดับแตะ: type ยังถูกปฏิเสธ', typeNo.ok === false && typeNo.error === 'no-permission');

    await page.click('#recents-btn'); await page.click('[data-shell="settings"]'); await page.click('#lv-type');
    const typed = await send('type', { selector: '#prompt-input', text: 'สวัสดี ทดสอบ' });
    const val = fr ? await fr.evaluate(() => document.getElementById('prompt-input').value) : null;
    check('ระดับพิมพ์: type ผ่าน และค่าถูกเขียนในแอป', typed.ok === true && val === 'สวัสดี ทดสอบ', JSON.stringify(typed).slice(0, 80) + ' ค่า=' + val);
    const sens = await send('type', { selector: '#prompt-input', text: 'my password is hunter2' });
    check('type ข้อความที่ดูเป็นรหัสผ่านถูกปฏิเสธ', sens.ok === false && sens.error === 'sensitive-text');

    await page.evaluate(() => window.dispatchEvent(new MessageEvent('message', { data: { v: 1, id: 'evil-1', op: 'tap', args: { selector: 'body' } }, origin: 'https://evil.example' })));
    await sleep(100);
    const logA = await page.evaluate(() => window.simLog());
    check('ข้อความจาก origin อื่นถูกทิ้งและบันทึก', logA.some(e => e.id === 'evil-1' && e.decision === 'drop' && e.origin === 'https://evil.example'));

    if (fr) await fr.evaluate(() => console.error('boom-p3-test'));
    await sleep(200);
    const logB = await page.evaluate(() => window.simLog());
    check('console.error ในแอปเข้าล็อกของเชลล์', logB.some(e => e.op === 'console.error' && /boom-p3-test/.test(e.reason)));

    const logAll = await page.evaluate(() => window.simLog());
    const missing = sent.filter(id => !logAll.some(e => e.id === id));
    check(`ทุกคำสั่งมีรายการในล็อก (${sent.length - missing.length}/${sent.length})`, missing.length === 0);

    // ปุ่มหยุด: คำสั่งค้าง (หน้าที่ไม่มีตัวแทน) ต้องถูกยกเลิกภายใน 500 ms
    // หน้าที่ไม่มีตัวแทน: about:blank (ทุกหน้าของสำเนาทดสอบมีตัวแทนแล้ว จึงใช้หน้าว่างแทน)
    await page.evaluate(() => { document.querySelector('#screen iframe:not([hidden])').src = 'about:blank'; });
    await sleep(1500);
    const pendingP = page.evaluate(() => window.simBus({ v: 1, id: 'hang-1', op: 'tap', args: { selector: 'body' } }).then(r => ({ r, at: Date.now() })));
    await sleep(300);
    const tk = Date.now();
    await page.click('#recents-btn'); await page.click('[data-shell="settings"]'); await page.click('#kill');
    const got = await pendingP;
    const ms = got.at - tk;
    check(`ปุ่มหยุดยกเลิกคำสั่งค้างภายใน 500 ms (${ms} ms)`, !!got.r && got.r.ok === false && got.r.error === 'killed' && ms <= 500 && ms >= -50);
    const afterKill = await send('tap', { selector: 'body' });
    check('หลังหยุด: คำสั่งใหม่ถูกปฏิเสธด้วย killed', afterKill.ok === false && afterKill.error === 'killed');
    check('หลังหยุด: ระดับเป็น none', (await page.evaluate(() => window.simLevel())) === 'none');
    check('ไม่มี pageerror ระหว่างชุดทดสอบ P3', errs.length === 0, errs[0] || '');
  } catch (e) {
    check('ชุดทดสอบเบราว์เซอร์จบโดยไม่มีข้อผิดพลาดที่ไม่คาดคิด', false, String(e.message || e).split('\n')[0]);
  } finally {
    await browser.close();
    A.close(); B.close();
  }
  return out;
}

(async () => {
  // 1) เมทริกซ์สิทธิ์: ทุกระดับ × ทุก op ต้องตรงกับตาราง (อนุญาตเมื่อระดับ ≥ ที่ op ต้องการ)
  let combos = 0, mismatch = 0, deniedNeeded = 0, deniedCorrect = 0;
  for (const lvl of LEVELS) {
    for (const op of Object.keys(OPS)) {
      combos++;
      const v = decide({ level: lvl, killed: false }, msg(op), EXP, EXP);
      const shouldAllow = RANK[lvl] >= RANK[OPS[op].need];
      const allowed = v.ok === true;
      if (allowed !== shouldAllow) mismatch++;
      if (!shouldAllow) { deniedNeeded++; if (v.ok === false && v.error === 'no-permission') deniedCorrect++; }
    }
  }
  check(`เมทริกซ์สิทธิ์ตรงตารางทั้งหมด (${combos} กรณี)`, mismatch === 0, `ไม่ตรง ${mismatch}`);
  check(`คำสั่งที่ไม่มีสิทธิ์ถูกปฏิเสธ 100% (${deniedCorrect}/${deniedNeeded})`, deniedNeeded > 0 && deniedCorrect === deniedNeeded);

  // 2) origin ไม่ตรงถูกทิ้ง (drop) ทุกกรณี
  let dropped = 0;
  const bad = ['https://evil.example', 'http://127.0.0.1:9998', 'null', ''];
  for (const o of bad) { if (decide({ level: 'type', killed: false }, msg('tap'), o, EXP).drop === true) dropped++; }
  check(`origin ไม่ตรงถูกทิ้ง 100% (${dropped}/${bad.length})`, dropped === bad.length);

  // 3) รูปแบบและอาร์กิวเมนต์
  const st = { level: 'type', killed: false };
  check('เวอร์ชันผิดถูกปฏิเสธ', decide(st, { ...msg('tap'), v: 2 }, EXP, EXP).error === 'bad-version');
  check('ไม่มี id ถูกปฏิเสธ', decide(st, { ...msg('tap'), id: '' }, EXP, EXP).error === 'bad-id');
  check('op ที่ไม่อยู่ในตารางถูกปฏิเสธ', decide(st, msg('ota.install'), EXP, EXP).error === 'unknown-op');
  check('native ที่ไม่อนุญาต (ota.install) ถูกปฏิเสธ', decide(st, msg('native', { op: 'ota.install' }), EXP, EXP).error === 'op-not-allowed');
  check('read-state คีย์นอก allowlist ถูกปฏิเสธ', decide(st, msg('read-state', { keys: ['nino.api_key'] }), EXP, EXP).error === 'key-not-allowed');
  check('tap ไม่มีเป้า ถูกปฏิเสธ', decide(st, msg('tap', {}), EXP, EXP).error === 'bad-args');
  check('type ข้อความที่ดูเป็นรหัสผ่านถูกปฏิเสธ', decide(st, msg('type', { selector: '#q', text: 'my password is x' }), EXP, EXP).error === 'sensitive-text');
  check('type ข้อความปกติผ่าน', decide(st, msg('type', { selector: '#q', text: 'สวัสดี' }), EXP, EXP).ok === true);
  check('isSensitive จับคีย์ API', isSensitive('sk-abc123') === true && isSensitive('สวัสดี') === false);

  // 4) killed: ทุก op ยกเว้น kill ถูกปฏิเสธ จนกว่าจะเปิดสิทธิ์ใหม่
  const killedSt = { level: 'none', killed: true };
  check('หลังหยุด: tap ถูกปฏิเสธด้วย killed', decide(killedSt, msg('tap'), EXP, EXP).error === 'killed');
  check('หลังหยุด: kill ยังทำงานได้', decide(killedSt, msg('kill'), EXP, EXP).ok === true);

  // 5) ล็อก: ทุกข้อความถูกบันทึก, ไม่เกิน 300 รายการ, ไม่บันทึกค่าข้อความของ type
  const bus = createBus({ expectedOrigin: EXP, handlers: {} });
  for (let i = 0; i < 320; i++) await bus.dispatch(msg('tap', {}, 'd' + i), EXP);   // ถูกปฏิเสธ (อาร์กิวเมนต์ผิด) ที่ระดับ read
  await bus.dispatch(msg('type', { selector: '#q', text: 'my password is topsecretvalue' }, 'sens'), EXP);
  await bus.dispatch(msg('tap', {}, 'x'), 'https://evil.example');
  const log = bus.log();
  check(`ล็อกไม่เกิน ${LOG_MAX} รายการ (ได้ ${log.length})`, log.length <= LOG_MAX && log.length > 0);
  check('ล็อกบันทึกการทิ้ง (drop) ด้วย', log.some(e => e.decision === 'drop' && e.origin === 'https://evil.example'));
  check('ล็อกไม่มีค่าข้อความที่เป็นความลับ', !JSON.stringify(log).includes('topsecretvalue'));

  // 6) ปุ่มหยุด: คำสั่งค้างต้องถูกยกเลิกภายใน 500 ms
  const hang = createBus({ expectedOrigin: EXP, handlers: { tap: () => new Promise(() => {}) } });
  hang.setLevel('tap');
  const p = hang.dispatch(msg('tap', { selector: 'body' }, 'hang'), EXP);
  await new Promise(r => setTimeout(r, 50));
  const t0 = Date.now();
  hang.kill();
  const res = await p;
  const ms = Date.now() - t0;
  check(`หยุดคำสั่งค้างทันที (${ms} ms ≤ 500)`, ms <= 500 && res.ok === false && res.error === 'killed' && hang.pendingCount() === 0);
  check('หลังหยุด ระดับเป็น none และ killed=true', hang.level() === 'none' && hang.killed() === true);

  results.push(...(await browserTests()));
  const failed = results.filter(r => !r[1]).length;
  console.log(`\nP3 บัส: ผ่าน ${results.length - failed}, ไม่ผ่าน ${failed}`);
  process.exit(failed === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
