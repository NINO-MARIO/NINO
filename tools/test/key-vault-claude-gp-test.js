// รหัส Claude proxy (Bearer) และ Gemini proxy (?key= ใน URL) ในตู้นิรภัย (bridge 9)
// จำลอง NinoNative: เนทีฟจำลองใส่ Authorization และพารามิเตอร์ key จากตู้เอง
// ตรวจ: ย้ายรหัสเข้าตู้, คำขอปลายทางได้รหัสจริง, JS ไม่ส่งรหัสเอง, localStorage ไม่มีค่าจริง, ล้างได้
const H = require('./harness.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
function ok(c, n, extra) { if (c) pass++; else { fail++; console.log('  FAIL: ' + n + (extra ? ' — ' + extra : '')); } }
const CLAUDE_SECRET = 'TEST-CLAUDE-SECRET-1111';
const GP_SECRET = 'TEST-GP-SECRET-2222';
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
  console.log('== Claude proxy และ Gemini proxy ในตู้นิรภัย (bridge 9)');
  const h = await H.start();
  try {
    const P = h.page;
    const seenClaude = [], seenGp = [];
    await P.route('https://nino-proxy-oregon.onrender.com/**', route => {
      seenClaude.push(route.request().headers()['authorization'] || '');
      route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":{"message":"test"}}' });
    });
    await P.route('https://nino-proxy-oregon.onrender.com/**', route => {
      seenGp.push(route.request().url());
      route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":{"message":"test"}}' });
    });
    await P.addInitScript(STUB);
    await P.goto(h.base + '/chat.html', { waitUntil: 'load' });
    await sleep(600);
    // ค่าเดิมค้างใน localStorage แล้วเปิดใหม่ -> ย้ายเข้าตู้
    await P.evaluate(([c, g]) => {
      const cur = JSON.parse(localStorage.getItem('nino-config-v3') || '{}');
      localStorage.setItem('nino-config-v3', JSON.stringify(Object.assign(cur, { claudeProxyUrl: 'https://nino-proxy-oregon.onrender.com', claudeProxyToken: c, gpUrl: 'https://nino-proxy-oregon.onrender.com', gpToken: g })));
    }, [CLAUDE_SECRET, GP_SECRET]);
    await P.reload({ waitUntil: 'load' });
    await sleep(1200);
    const stored = await P.evaluate(() => localStorage.getItem('nino-config-v3') || '');
    const cfg = JSON.parse(stored || '{}');
    ok(cfg.claudeProxyToken === PH, 'claudeProxyToken เป็นตัวแทนหลังย้าย');
    ok(cfg.gpToken === PH, 'gpToken เป็นตัวแทนหลังย้าย (bridge 9)');
    ok(!stored.includes(CLAUDE_SECRET) && !stored.includes(GP_SECRET), 'ไม่มีรหัสจริงใน localStorage');
    const dump = await P.evaluate(() => window.__vaultDump());
    ok(dump.claude_proxy_token === CLAUDE_SECRET && dump.gp_token === GP_SECRET, 'รหัสอยู่ในตู้ทั้งสองค่า');

    // คำขอ Claude proxy: เนทีฟใส่ Bearer เอง JS ไม่ส่ง Authorization
    await P.evaluate(() => claudeGenerate({ contents: [{ role: 'user', parts: [{ text: 'hi' }] }] })).catch(() => {});
    await sleep(300);
    const sc = await P.evaluate(() => window.__sent.filter(x => /nino-proxy-oregon/.test(x.url)));
    ok(sc.length > 0 && sc.every(x => x.authVault === 'claude_proxy_token' && x.authHeader === ''), 'คำขอ Claude ผ่าน bridge พร้อม authVault');
    ok(sc.every(x => !Object.keys(x.headers || {}).some(k => /^authorization$/i.test(k))), 'JS ไม่ได้ส่ง Authorization เอง');
    ok(seenClaude.length > 0 && seenClaude.every(a => a === 'Bearer ' + CLAUDE_SECRET), 'ปลายทาง Claude ได้ Bearer จากตู้', JSON.stringify(seenClaude.slice(0, 1)));

    // คำขอ Gemini proxy: เนทีฟใส่ ?key= เอง URL ที่ JS ส่งไม่มีรหัส
    await P.evaluate(() => gpCallModel('gemini-2.5-flash', { contents: [{ role: 'user', parts: [{ text: 'hi' }] }] })).catch(() => {});
    await sleep(300);
    const sg = await P.evaluate(() => window.__sent.filter(x => /nino-proxy-oregon/.test(x.url)));
    ok(sg.length > 0 && sg.every(x => x.authQuery === 'key' && x.authVault === 'gp_token'), 'คำขอ Gemini proxy ระบุ authQuery ให้เนทีฟ');
    ok(sg.every(x => !/key=/.test(x.url)), 'URL ที่ JS ส่งไม่มีรหัส');
    ok(seenGp.length > 0 && seenGp.every(u => u.includes('key=' + encodeURIComponent(GP_SECRET))), 'ปลายทาง Gemini proxy ได้รหัสจากตู้ใน URL', JSON.stringify(seenGp.slice(0, 1)));
    const html = await P.evaluate(() => document.documentElement.outerHTML);
    ok(!html.includes(CLAUDE_SECRET) && !html.includes(GP_SECRET), 'รหัสจริงไม่อยู่ใน DOM');

    // ล้างรหัส Claude ในตู้
    await P.evaluate(() => setCfg(Object.assign(getCfg(), { claudeProxyToken: '' })));
    await sleep(200);
    ok(!('claude_proxy_token' in (await P.evaluate(() => window.__vaultDump()))), 'ล้าง claudeProxyToken แล้วลบออกจากตู้');
  } finally {
    await h.close();
  }
  console.log('\nรหัสในตู้ (Claude/GP): ผ่าน ' + pass + ', ไม่ผ่าน ' + fail);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('ERROR ' + e.message); process.exit(1); });
