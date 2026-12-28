/* คีย์ Gemini ต้องไปใน header x-goog-api-key ไม่ใช่ใน URL (CSP ไม่อยู่ในไฟล์แอปจริง ตามการออกแบบของ Flux-Sim P4).
 * รัน: node tools/test/key-header-csp-test.js */
const H = require('./harness.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('  FAIL: ' + n); } }

(async () => {
  console.log('== คีย์ใน header');
  const h = await H.start();
  const P = h.page;
  const errors = [];
  P.on('pageerror', e => errors.push(String(e).slice(0, 160)));
  const gemini = [];
  await P.route(/generativelanguage\.googleapis\.com/, r => {
    const req = r.request();
    gemini.push({ url: req.url(), key: req.headers()['x-goog-api-key'] || '' });
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ models: [] }) });
  });
  await P.goto(h.base + '/chat.html', { waitUntil: 'load' });
  await sleep(1500);

  // 1) รายการโมเดลส่งคีย์ใน header ไม่ใช่ใน URL
  await P.evaluate(() => listGeminiModels('TEST-KEY-HEADER-1234'));
  await sleep(500);
  ok(gemini.length >= 1, 'model list request was made');
  ok(gemini.every(g => g.key === 'TEST-KEY-HEADER-1234'), 'key is sent in x-goog-api-key header: ' + JSON.stringify(gemini).slice(0, 200));
  ok(gemini.every(g => !/[?&]key=/.test(g.url)), 'key is not in the URL: ' + gemini.map(g => g.url).join(' ').slice(0, 200));

  // 2) run_js ยังทำงาน
  const r3 = await P.evaluate(() => dispatchTool({ name: 'run_js', args: { code: 'return 6 * 7;' } }));
  ok(r3.ok === true && /RETURN:42/.test(r3.result), 'run_js still works under CSP: ' + JSON.stringify(r3).slice(0, 120));

  ok(errors.length === 0, 'no page errors: ' + errors.slice(0, 2).join(' | '));
  console.log('  ผ่าน ' + pass + ' ไม่ผ่าน ' + fail);
  await h.close();
  if (fail) { console.log('key-header: FAILED'); process.exit(1); }
  console.log('key-header: all ' + pass + ' passed');
})().catch(async (e) => { console.error(e); process.exit(1); });
