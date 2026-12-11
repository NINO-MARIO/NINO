// Browser test: แสดงสถิติการตอบล่าสุดในหมวดโมเดลในเครื่องของชีตโมเดล ที่ 390 px
// ตรวจ: หลังตอบผ่านแอป ชีตแสดงสถิติล่าสุดพร้อมชื่อโมเดล, ยังไม่มีการตอบ ไม่แสดงหัวข้อ, ไม่มีการเรียกเครือข่าย
const { start } = require('./harness');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('  FAIL: ' + n); } }

(async () => {
  console.log('== สถิติการตอบล่าสุดในชีตโมเดล ที่ 390 px');
  const h = await start();
  const seen = [];
  await h.ctx.addInitScript(() => {
    window.__mockLLM = true; window.__llmActive = 'native_sakthai_coder15_q4km';
    window.__llmModels = [{ id: 'native_sakthai_coder15_q4km', installed: true, bytes: 1117320768 }];
    localStorage.removeItem('nino.llm.speed');
  });
  await h.page.goto(h.base + '/index.html', { waitUntil: 'load' });
  await sleep(800);
  await h.page.route('**/*', async (route) => {
    const url = route.request().url();
    if (/^(https?:\/\/)(localhost|127\.0\.0\.1)/.test(url) || url.indexOf('file:') === 0 || url.indexOf('data:') === 0) return route.continue();
    seen.push(url); return route.abort();
  });
  await h.page.evaluate(() => { const b = document.getElementById('model-btn'); if (b) b.click(); });
  await sleep(600);
  const before = await h.page.evaluate(() => document.getElementById('nino-m-sheet').innerText);
  ok(before.indexOf('สถิติการตอบล่าสุด') < 0, 'ยังไม่มีการตอบ ไม่แสดงสถิติ');
  await h.page.evaluate(() => { const b = document.getElementById('model-btn'); if (b) b.click(); });
  await h.page.evaluate(() => NINOLocalLLM.load().catch(() => 0));
  await h.page.evaluate(() => NINOLocalLLM.generate({ systemInstruction: 'ระบบ', contents: [{ role: 'user', parts: [{ text: 'สวัสดี' }] }], maxTokens: 50 }).catch(() => 0));
  await sleep(300);
  await h.page.evaluate(() => { const b = document.getElementById('model-btn'); if (b) b.click(); });
  await sleep(600);
  const after = await h.page.evaluate(() => document.getElementById('nino-m-sheet').innerText);
  ok(after.indexOf('สถิติการตอบล่าสุดจากแอป') >= 0, 'หลังตอบ แสดงหัวข้อสถิติ');
  ok(after.indexOf('native_sakthai_coder15_q4km') >= 0, 'แสดงชื่อโมเดลคู่กับสถิติ');
  ok(seen.length === 0, 'ไม่มีการเรียกเครือข่าย: ' + seen.length);
  await h.close();
  console.log('  ' + pass + ' passed, ' + fail + ' failed');
  if (fail) process.exit(1);
})().catch(e => { console.log('FAIL: ' + (e && e.stack || e)); process.exit(1); });
