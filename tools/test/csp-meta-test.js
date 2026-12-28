// CSP ในหน้าเข้าแอปจริง (meta): ตรวจว่าหน้าทั้ง 5 โหลดและเริ่มทำงานได้โดยไม่มีการละเมิด CSP ตอนเปิดหน้า
// ตรวจ: ไม่มี securitypolicyviolation ระหว่างเปิดหน้าและรอ 1.5 วินาที (ค่าเริ่มต้นของแอป ไม่มีคีย์ที่ตั้งไว้)
const H = require('./harness.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
function ok(c, n, extra) { if (c) pass++; else { fail++; console.log('  FAIL: ' + n + (extra ? ' — ' + extra : '')); } }
const PAGES = ['/chat.html', '/index.html', '/android/app/src/main/assets/home/index.html', '/android/app/src/main/assets/settings/index.html', '/android/app/src/main/assets/store/index.html'];

(async () => {
  console.log('== CSP meta ในหน้าเข้าแอป 5 หน้า');
  const h = await H.start();
  try {
    for (const p of PAGES) {
      const P = await h.page.context().newPage();
      await P.addInitScript(() => {
        window.__cspv = [];
        document.addEventListener('securitypolicyviolation', e => window.__cspv.push(e.violatedDirective + ' ' + e.blockedURI));
      });
      const errs = [];
      P.on('pageerror', e => errs.push(String(e.message || e)));
      await P.goto(h.base + p, { waitUntil: 'load' });
      await sleep(1500);
      const v = await P.evaluate(() => window.__cspv);
      ok(v.length === 0, 'ไม่มีการละเมิด CSP ที่ ' + p, v.slice(0, 5).join(' | '));
      ok(errs.length === 0, 'ไม่มี pageerror ที่ ' + p, errs.slice(0, 2).join(' | '));
      await P.close();
    }
  } finally {
    await h.close();
  }
  console.log('\nCSP meta: ผ่าน ' + pass + ', ไม่ผ่าน ' + fail);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('ERROR ' + e.message); process.exit(1); });
