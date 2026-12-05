/* เสียงเกม Outlaw บนเครื่องช้า (จำลอง CPU ช้า 6 เท่า): วัดว่ากี่โน้ตเริ่มเล่น และมีโน้ตถูกข้ามเพราะตัวอย่างยังไม่พร้อมหรือไม่
 * ขั้นนี้เป็นการวัดผล ยังไม่บังคับศูนย์ เพราะยังไม่มีการแก้ พฤติกรรมที่ได้จะถูกรายงานใน log บรรทัด [ol-audio]
 * ใช้เบราว์เซอร์จริง (harness.js) จึงไม่อยู่ในประตูตรวจแบบไม่ใช้เบราว์เซอร์ อยู่ใน verify-all.sh
 * รัน: node tools/test/outlaw-audio-slow.test.js */
const H = require('./harness.js');
const fs = require('fs'), path = require('path');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ROOT = path.join(__dirname, '../..');
const BUNDLE = 'games/outlaw/assets/index-x-7a43tV-19.mjs';
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('  FAIL: ' + n); } }

(async () => {
  console.log('== Outlaw: เสียงบนเครื่องช้า (CPU 6x)');
  const html = fs.readFileSync(path.join(ROOT, 'games/outlaw/index.html'), 'utf8');
  ok(html.includes('./assets/index-x-7a43tV-19.mjs'), 'game page loads the current bundle');
  const src = fs.readFileSync(path.join(ROOT, BUNDLE), 'utf8');
  ok(src.includes('[ol-audio] notes skipped'), 'skip counter is present in the bundle');
  ok(src.includes('[ol-audio] track start with samples not ready'), 'track-start log is present in the bundle');

  const h = await H.start();
  const P = h.page;
  const logs = [];
  P.on('console', m => { const t = m.text(); if (t.includes('[ol-audio]')) logs.push(t); });
  await P.route('**/*.mjs', async (route) => {
    const u = new URL(route.request().url());
    const f = path.join(ROOT, decodeURIComponent(u.pathname));
    if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(f) });
  });
  await P.addInitScript(() => {
    window.__starts = [];
    const orig = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...a) { window.__starts.push(performance.now()); return orig.apply(this, a); };
  });
  const cdp = await P.context().newCDPSession(P);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  await P.goto(h.base + '/games/outlaw/index.html', { waitUntil: 'load' });
  await sleep(20000);
  await P.mouse.click(200, 300);
  await sleep(1000);
  const t0 = await P.evaluate(() => performance.now());
  await sleep(20000);
  const starts = await P.evaluate((t0) => window.__starts.filter(t => t >= t0).length, t0);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  console.log('  โน้ตที่เริ่มเล่นใน 20 วินาที (CPU 6x): ' + starts);
  console.log('  บันทึก [ol-audio] ที่เก็บได้: ' + logs.length + ' บรรทัด');
  logs.slice(0, 10).forEach(l => console.log('    ' + l.slice(0, 220)));
  ok(starts >= 10, 'the game still plays on a slow CPU (notes started: ' + starts + ')');

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  await h.close();
  if (fail) { console.log('outlaw-audio-slow: FAILED'); process.exit(1); }
  console.log('outlaw-audio-slow: all ' + pass + ' passed');
})().catch(async (e) => { console.error(e); process.exit(1); });
