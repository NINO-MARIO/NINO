// คีย์ 9arm (Bearer) ในตู้นิรภัย ninearm_key (bridge 9)
// จำลอง NinoNative: เนทีฟจำลองใส่ Authorization จากตู้เอง
// ตรวจ: ย้ายคีย์เข้าตู้, คำขอ testNinearm และ compatOnce ผ่านเนทีฟพร้อม authVault, JS ไม่ส่ง Authorization เอง, ไม่มีคีย์จริงใน DOM/localStorage, ล้างคีย์ได้
const H = require('./harness.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
function ok(c, n, extra) { if (c) pass++; else { fail++; console.log('  FAIL: ' + n + (extra ? ' — ' + extra : '')); } }
const NINEARM_SECRET = 'TEST-NINEARM-SECRET-3333';
const PH = '••••(ตู้นิรภัย)';

const STUB = `(function () {
  var vault = {};
  window.__vaultDump = function () { return Object.assign({}, vault); };
  window.__sent = [];
  var NN = { onmessage: null, postMessage: function (s) { var m = JSON.parse(s); setTimeout(function () { handle(m); }, 0); } };
  function reply(m, o) { o.id = m.id; NN.onmessage({ data: JSON.stringify(o) }); }
  function handle(m) {
    if (m.op === 'info') return reply(m, { done: true, info: { bridge: 9, package: 'app.nino', sdk: 34 } });
    if (m.op === 'vault.set') { vault[m.name] = m.value; return reply(m, { done: true }); }
    if (m.op === 'vault.del') { delete vault[m.name]; return reply(m, { done: true }); }
    if (m.op === 'vault.has') return reply(m, { done: true, has: m.name in vault });
    if (m.op === 'cancel') return reply(m, { done: true });
    if (m.op === 'http') {
      window.__sent.push({ url: m.url, headers: m.headers, authVault: m.authVault, authHeader: m.authHeader, authQuery: m.authQuery });
      var h = Object.assign({}, m.headers || {});
      var url = m.url;
      if (m.authVault && vault[m.authVault] !== undefined) {
        if (m.authQuery) url += (url.indexOf('?') >= 0 ? '&' : '?') + encodeURIComponent(m.authQuery) + '=' + encodeURIComponent(vault[m.authVault]);
        else if (m.authHeader) h[m.authHeader] = vault[m.authVault];
        else if (!m.authQuery) h['Authorization'] = 'Bearer ' + vault[m.authVault];
      }
      fetch(url, { method: m.method || 'GET', headers: h, body: m.body || undefined })
        .then(function (r) { reply(m, { status: r.status, ok: r.ok }); return r.text(); })
        .then(function (t) { if (t) reply(m, { chunk: t }); reply(m, { done: true }); })
        .catch(function (e) { reply(m, { error: String(e.message || e) }); });
      return;
    }
    return reply(m, { done: true });
  }
  window.NinoNative = NN;
})();`;

(async () => {
  console.log('== คีย์ 9arm ในตู้นิรภัย (bridge 9)');
  const h = await H.start();
  try {
    const P = h.page;
    const seenAuth = [];
    await P.route('https://gateway.9arm.co/**', route => {
      seenAuth.push(route.request().headers()['authorization'] || '');
      route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":{"message":"test"}}' });
    });
    await P.addInitScript(STUB);
    await P.goto(h.base + '/chat.html', { waitUntil: 'load' });
    await sleep(600);
    // ค่าเดิมค้างใน localStorage แล้วเปิดใหม่ -> ย้ายเข้าตู้
    await P.evaluate((k) => {
      const cur = JSON.parse(localStorage.getItem('nino-config-v3') || '{}');
      localStorage.setItem('nino-config-v3', JSON.stringify(Object.assign(cur, { provider: '9arm', ninearmApiKey: k })));
    }, NINEARM_SECRET);
    await P.reload({ waitUntil: 'load' });
    await sleep(1200);
    const stored = await P.evaluate(() => localStorage.getItem('nino-config-v3') || '');
    const cfg = JSON.parse(stored || '{}');
    ok(cfg.ninearmApiKey === PH, 'ninearmApiKey เป็นตัวแทนหลังย้าย');
    ok(!stored.includes(NINEARM_SECRET), 'ไม่มีคีย์จริงใน localStorage');
    const dump = await P.evaluate(() => window.__vaultDump());
    ok(dump.ninearm_key === NINEARM_SECRET, 'คีย์อยู่ในตู้ ninearm_key');

    // testNinearm: คำขอผ่านเนทีฟพร้อม authVault และ JS ไม่ส่ง Authorization เอง
    await P.evaluate(() => testNinearm(getCfg())).catch(() => {});
    await sleep(400);
    const s1 = await P.evaluate(() => window.__sent.filter(x => /9arm\.co/.test(x.url)));
    ok(s1.length > 0 && s1.every(x => x.authVault === 'ninearm_key'), 'testNinearm ส่ง authVault=ninearm_key ให้เนทีฟ', JSON.stringify(s1.slice(0, 1)));
    ok(s1.every(x => !Object.keys(x.headers || {}).some(k => /^authorization$/i.test(k))), 'testNinearm: JS ไม่ได้ส่ง Authorization เอง');

    // compatOnce (การแชทปกติ): เช่นเดียวกัน
    await P.evaluate(() => compatOnce(compatProfile(getCfg()), 'qwen3.8-27b-fp8', { messages: [{ role: 'user', content: 'hi' }], temp: 0.7 })).catch(() => {});
    await sleep(400);
    const s2 = await P.evaluate(() => window.__sent.filter(x => /9arm\.co/.test(x.url) && x.authVault === 'ninearm_key'));
    ok(s2.length >= 2, 'compatOnce ผ่านเนทีฟพร้อม authVault', 'จำนวน ' + s2.length);
    ok(seenAuth.length > 0 && seenAuth.every(a => a === 'Bearer ' + NINEARM_SECRET), 'ปลายทาง 9arm ได้ Bearer จากตู้', JSON.stringify(seenAuth.slice(0, 1)));

    const html = await P.evaluate(() => document.documentElement.outerHTML);
    ok(!html.includes(NINEARM_SECRET), 'คีย์จริงไม่อยู่ใน DOM');

    // ล้างคีย์ในตู้
    await P.evaluate(() => setCfg(Object.assign(getCfg(), { ninearmApiKey: '' })));
    await sleep(200);
    ok(!('ninearm_key' in (await P.evaluate(() => window.__vaultDump()))), 'ล้าง ninearmApiKey แล้วลบออกจากตู้');
  } finally {
    await h.close();
  }
  console.log('\nคีย์ 9arm ในตู้: ผ่าน ' + pass + ', ไม่ผ่าน ' + fail);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('ERROR ' + e.message); process.exit(1); });
