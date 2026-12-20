// แท็บ "บ้าน" ในคอนโซลในเบราว์เซอร์จริง: โหลด house/state.json, แสดงการ์ด, ไม่เลื่อนแนวนอนที่ 390 px,
// ไม่รันข้อความจากไฟล์ (ใช้ textContent), และขึ้นข้อความแนะนำเมื่อไม่มีไฟล์
const os = require('os'), path = require('path');
const H = require('./harness.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('  FAIL: ' + n); } }

(async () => {
  console.log('== บ้านของ Claude: แท็บในคอนโซล อ่าน state.json อย่างเดียว');
  const h = await H.start();
  const P = h.page;
  // Keep the initial readiness assertion deterministic even if a prior test left GH config behind.
  await P.addInitScript(() => localStorage.removeItem('nino-gh-config'));
  await P.goto(h.base + '/chat.html', { waitUntil: 'load' });
  await sleep(1200);
  const ev = fn => P.evaluate(fn);

  await ev(() => window.ninoConsole.open('house')); await sleep(900);
  ok(await ev(() => window.ninoConsole.tab()) === 'house', 'house tab becomes current');
  const labels = await ev(() => Array.from(document.querySelectorAll('#nino-console .nc-tabs button')).map(b => b.textContent));
  ok(labels.indexOf('บ้าน') === labels.indexOf('Godview') + 1, 'บ้าน sits right after Godview: ' + labels.join(','));
  ok(labels.indexOf('Logs') === 4, 'Logs is now the fifth tab (selector updated)');

  const txt = await ev(() => document.getElementById('nc-p-house').innerText);
  ok(/อัปเดตล่าสุด/.test(txt), 'shows snapshot time');
  ok(/การแจ้งเตือน/.test(txt), 'shows alerts card');
  ok(/แหล่งข้อมูล/.test(txt) && /GitHub:/.test(txt), 'shows data sources card');
  ok(/GitHub/.test(txt) && /Git/.test(txt) && /คิวจากคุณ/.test(txt), 'shows git, github and inbox cards');
  ok(/Terminal Agent/.test(txt) && /ยังไม่พร้อม/.test(txt), 'shows Terminal Agent as not ready when GitHub is not configured');

  // House reuses the existing Terminal Agent and its read-only GH allowlist; it does not dispatch tools.
  await ev(() => localStorage.setItem('nino-gh-config', JSON.stringify({
    owner: 'test-owner', repo: 'NINO', branch: 'main', token: 'test-token'
  })));
  await ev(() => window.ninoConsole.open('godview')); await sleep(200);
  await ev(() => window.ninoConsole.open('house')); await sleep(900);
  const readyText = await ev(() => document.getElementById('nc-p-house').innerText);
  ok(/พร้อมใช้ Terminal Agent/.test(readyText), 'shows Terminal Agent ready when existing GH facade is configured');
  ok(/gh_tree/.test(readyText) && /gh_diagnose/.test(readyText), 'documents the existing read-only GH tool allowlist');
  await ev(() => Array.from(document.querySelectorAll('#nc-p-house button')).find(b => b.textContent === 'เปิด Terminal Agent').click());
  await sleep(250);
  ok(await ev(() => window.ninoConsole.tab()) === 'terminal', 'House button opens the existing Terminal Agent tab');
  await ev(() => window.ninoConsole.open('house')); await sleep(900);

  // ข้อความจากไฟล์ต้องไม่ถูกรันเป็นโค้ด
  await ev(() => { window.__xss = false; });
  await P.route('**/house/state.json', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
    generatedAt: new Date().toISOString(), mode: 'local', alerts: [{ id: 'x', sev: 'high', title: '<img src=x onerror="window.__xss=true">', detail: '' }],
    git: null, gh: null, inbox: { open: ['<b>x</b>'], done: 0 }, context: { tokens: 1234, model: 'm', at: new Date().toISOString() } }) }));
  await ev(() => window.ninoConsole.open('house')); await sleep(900);
  await ev(() => window.ninoConsole.open('godview')); await sleep(200);
  await ev(() => window.ninoConsole.open('house')); await sleep(900);
  const xss = await ev(() => window.__xss);
  ok(xss === false, 'text from state.json is never executed');
  const shown = await ev(() => document.getElementById('nc-p-house').innerText);
  ok(/<img src=x/.test(shown), 'hostile text is shown as plain text');
  ok(/1,234 โทเค็น/.test(shown), 'context tokens formatted');
  await P.unroute('**/house/state.json');

  // ไฟล์หาย: ข้อความแนะนำไม่ใช่หน้าว่าง
  await P.route('**/house/state.json', route => route.fulfill({ status: 404, body: 'nf' }));
  await ev(() => window.ninoConsole.open('godview')); await sleep(200);
  await ev(() => window.ninoConsole.open('house')); await sleep(900);
  const missing = await ev(() => document.getElementById('nc-p-house').innerText);
  ok(/node house\/build\.js --write/.test(missing), 'missing state shows how to create it');
  await P.unroute('**/house/state.json');

  // มือถือ 390 px ไม่เลื่อนแนวนอน
  await ev(() => window.ninoConsole.open('godview')); await sleep(200);
  await ev(() => window.ninoConsole.open('house')); await sleep(1200);
  await P.screenshot({ path: path.join(os.tmpdir(), 'house-390.png') }).catch(() => {});
  ok(await ev(() => {
    const p = document.getElementById('nc-p-house'); return p.scrollWidth <= p.clientWidth + 1;
  }), 'house pane has no horizontal overflow at 390px');

  ok(h.errors.length === 0, 'no page errors: ' + JSON.stringify(h.errors.slice(0, 3)));
  await h.close();
  console.log('house-tab: ' + pass + ' passed, ' + fail + ' failed');
  if (fail) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
