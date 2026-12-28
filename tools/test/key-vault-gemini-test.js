// คีย์ Gemini ในตู้นิรภัย (bridge 8): จำลอง NinoNative ในหน้า แล้วตรวจว่า
// 1) คีย์ค้างใน localStorage ถูกย้ายเข้าตู้ และ cfg เหลือแค่ตัวแทน (ไม่มีค่าจริง)
// 2) คำขอไป Gemini ส่งคีย์จากตู้ผ่าน header x-goog-api-key โดยฝั่งจำลองเนทีฟเป็นคนใส่ ไม่ใช่ JS
// 3) การล้างคีย์ลบออกจากตู้
// หมายเหตุ: ตัวจำลองนี้ทำหน้าที่แทน NativeBridge.kt (ทดสอบ Kotlin จริงได้เฉพาะตอน CI คอมไพล์และบนเครื่องจริง)
const H = require('./harness.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
function ok(c, n, extra) { if (c) pass++; else { fail++; console.log('  FAIL: ' + n + (extra ? ' — ' + extra : '')); } }
const SECRET = 'TEST-VAULT-KEY-5678';
const PH = '••••(ตู้นิรภัย)';

// ตัวจำลอง NinoNative bridge 8: เก็บคีย์ในตัวแปรปิด (closure) เหมือนที่เก็บใน Keystore
const STUB = `(function () {
  var vault = {};
  window.__failVaultSet = false;
  window.__vaultDump = function () { return Object.assign({}, vault); };
  window.__sent = [];
  var NN = { onmessage: null, postMessage: function (s) { var m = JSON.parse(s); setTimeout(function () { handle(m); }, 0); } };
  function reply(m, o) { o.id = m.id; NN.onmessage({ data: JSON.stringify(o) }); }
  function handle(m) {
    if (m.op === 'info') return reply(m, { done: true, info: { bridge: 8, package: 'app.nino', sdk: 34 } });
    if (m.op === 'vault.set') {
      if (window.__failVaultSet) return reply(m, { error: 'simulated vault write failure' });
      vault[m.name] = m.value;
      return reply(m, { done: true });
    }
    if (m.op === 'vault.del') { delete vault[m.name]; return reply(m, { done: true }); }
    if (m.op === 'vault.has') return reply(m, { done: true, has: m.name in vault });
    if (m.op === 'cancel') return reply(m, { done: true });
    if (m.op === 'http') {
      window.__sent.push({ url: m.url, headers: m.headers, authVault: m.authVault, authHeader: m.authHeader });
      var h = Object.assign({}, m.headers || {});
      if (m.authVault && vault[m.authVault] !== undefined) {
        if (m.authHeader) h[m.authHeader] = vault[m.authVault];
        else h['Authorization'] = 'Bearer ' + vault[m.authVault];
      }
      fetch(m.url, { method: m.method || 'GET', headers: h, body: m.body || undefined })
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
  console.log('== คีย์ Gemini ในตู้นิรภัย (bridge 8)');
  const h = await H.start();
  try {
    const P = h.page;
    const gemini = [];
    await P.route('https://generativelanguage.googleapis.com/**', route => {
      gemini.push(route.request().headers()['x-goog-api-key'] || '');
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ models: [{ name: 'models/gemini-2.5-flash', supportedGenerationMethods: ['generateContent'] }] }) });
    });
    await P.addInitScript(STUB);
    await P.goto(h.base + '/chat.html', { waitUntil: 'load' });
    await sleep(800);

    // 1) คีย์เดิมค้างใน localStorage (แบบแอปเวอร์ชันก่อน) แล้วเปิดใหม่ -> ต้องย้ายเข้าตู้
    await P.evaluate(s => localStorage.setItem('nino-config-v3', JSON.stringify(Object.assign({}, JSON.parse(localStorage.getItem('nino-config-v3') || '{}'), { apiKey: s }))), SECRET);
    await P.reload({ waitUntil: 'load' });
    await sleep(1200);
    const stored = await P.evaluate(() => localStorage.getItem('nino-config-v3') || '');
    ok(JSON.parse(stored || '{}').apiKey === PH, 'หลังย้ายเข้าตู้ cfg.apiKey เป็นตัวแทน', 'apiKey=' + (JSON.parse(stored || '{}').apiKey || '').slice(0, 12));
    ok(!stored.includes(SECRET), 'ค่าคีย์จริงไม่อยู่ใน localStorage');
    ok((await P.evaluate(() => window.__vaultDump().gemini_key)) === SECRET, 'คีย์ถูกเก็บในตู้ (gemini_key)');

    // 2) คำขอ Gemini: JS ไม่เห็นคีย์ เนทีฟใส่ header ให้
    gemini.length = 0;
    await P.evaluate(() => listGeminiModels(getCfg().apiKey)).catch(() => {});
    await sleep(300);
    const sent = await P.evaluate(() => window.__sent.filter(x => /generativelanguage/.test(x.url)));
    ok(sent.length > 0, 'คำขอ Gemini ไปที่ bridge (ไม่ใช่ fetch ตรงจาก JS)');
    ok(sent.every(x => x.authVault === 'gemini_key' && x.authHeader === 'x-goog-api-key'), 'คำขอระบุ authVault และ authHeader ให้เนทีฟ');
    ok(sent.every(x => !Object.keys(x.headers || {}).some(k => /x-goog-api-key/i.test(k))), 'JS ไม่ได้ส่ง header คีย์เอง', JSON.stringify(sent[0] && sent[0].headers));
    ok(gemini.length > 0 && gemini.every(k => k === SECRET), 'ปลายทางได้รับคีย์จากตู้ใน header x-goog-api-key', JSON.stringify(gemini.slice(0, 2)));
    const html = await P.evaluate(() => document.documentElement.outerHTML);
    ok(!html.includes(SECRET), 'คีย์จริงไม่อยู่ใน DOM');

    // 3) ตั้งคีย์ใหม่ผ่าน setCfg แล้วล้างคีย์
    await P.evaluate(s => setCfg(Object.assign(getCfg(), { apiKey: s })), 'TEST-VAULT-KEY-NEW-9999');
    await sleep(200);
    ok((await P.evaluate(() => window.__vaultDump().gemini_key)) === 'TEST-VAULT-KEY-NEW-9999', 'ตั้งคีย์ใหม่แล้วตู้ได้ค่าใหม่');
    ok(JSON.parse(await P.evaluate(() => localStorage.getItem('nino-config-v3')) || '{}').apiKey === PH, 'หลังตั้งคีย์ใหม่ cfg ยังเป็นตัวแทน');
    await P.evaluate(() => setCfg(Object.assign(getCfg(), { apiKey: '' })));
    await sleep(200);
    ok(!(await P.evaluate(() => 'gemini_key' in window.__vaultDump())), 'ล้างคีย์แล้วลบออกจากตู้');

    // 4) ถ้า native vault ปฏิเสธการเขียน ต้องไม่บันทึก placeholder ทับ config เดิม
    await P.evaluate(() => {
      const cur = JSON.parse(localStorage.getItem('nino-config-v3') || '{}');
      cur.apiKey = '••••(ตู้นิรภัย)';
      localStorage.setItem('nino-config-v3', JSON.stringify(cur));
      window.__failVaultSet = true;
    });
    const failure = await P.evaluate(async secret => {
      const cur = getCfg();
      cur.apiKey = secret;
      try { await setCfg(cur); return ''; }
      catch (e) { return String(e && e.message || e); }
    }, 'TEST-VAULT-KEY-FAILED-WRITE');
    const afterFailure = await P.evaluate(() => localStorage.getItem('nino-config-v3') || '');
    ok(failure.includes('simulated vault write failure'), 'setCfg reports a failed vault write');
    ok(JSON.parse(afterFailure || '{}').apiKey === PH, 'failed vault write keeps the previous config placeholder');
    ok(!afterFailure.includes('TEST-VAULT-KEY-FAILED-WRITE'), 'failed key is never persisted to localStorage');
  } finally {
    await h.close();
  }
  console.log('\nคีย์ในตู้: ผ่าน ' + pass + ', ไม่ผ่าน ' + fail);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('ERROR ' + e.message); process.exit(1); });
