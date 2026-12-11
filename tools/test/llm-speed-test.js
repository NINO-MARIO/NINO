// Browser test: บันทึกสถิติความเร็วของการตอบในเครื่อง (js/local-llm.js) ที่ 390 px
// ตรวจ: การตอบผ่านแอปที่ส่ง stats กลับมาถูกบันทึกพร้อมชื่อโมเดล, ไม่เกิน 20 รายการ,
// การตอบที่ไม่มี stats ไม่บันทึก, ไม่มีการเรียกเครือข่าย ใช้ตัวจำลองแอปและแทรกค่า stats เอง
const { start } = require('./harness');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('  FAIL: ' + n); } }

(async () => {
  console.log('== บันทึกความเร็วในเครื่อง ที่ 390 px');
  const h = await start();
  const seen = [];
  await h.ctx.addInitScript(() => {
    window.__mockLLM = true; window.__llmActive = 'native_sakthai_coder15_q4km';
    window.__llmModels = [{ id: 'native_sakthai_coder15_q4km', installed: true, bytes: 1117320768 }];
  });
  await h.page.goto(h.base + '/index.html', { waitUntil: 'load' });
  await sleep(800);
  await h.page.route('**/*', async (route) => {
    const url = route.request().url();
    if (/^(https?:\/\/)(localhost|127\.0\.0\.1)/.test(url) || url.indexOf('file:') === 0 || url.indexOf('data:') === 0) return route.continue();
    seen.push(url); return route.abort();
  });
  await h.page.evaluate(() => {
    localStorage.removeItem('nino.llm.speed');
    window.__withStats = true;
    const orig = window.ninoNative.call;
    window.ninoNative.call = function (op, params, onEv) {
      return orig.call(this, op, params, onEv).then(function (r) {
        if (op === 'llm.chat') { window.__chatCalls = (window.__chatCalls || 0) + 1; return Object.assign({}, r, window.__withStats ? { stats: [{ tokens: 12, ms: 300 }] } : { stats: undefined }); }
        return r;
      });
    };
  });
  const loadErr = await h.page.evaluate(() => NINOLocalLLM.load().then(() => 'OK', e => 'ERR:' + e.message));
  console.log('  load: ' + loadErr);
  const gen = (t) => h.page.evaluate((t) => NINOLocalLLM.generate({ systemInstruction: 'ระบบ', contents: [{ role: 'user', parts: [{ text: t }] }], maxTokens: 50 }).then(() => 'OK', e => 'ERR:' + e.message), t);
  const snap = () => h.page.evaluate(() => ({ log: NINOLocalLLM.speedLog().length, chat: window.__chatCalls || 0 }));
  const b1 = await snap();
  console.log('  generate: ' + await gen('สวัสดี'));
  await sleep(300);
  const a1 = await snap();
  const one = await h.page.evaluate(() => NINOLocalLLM.speedLog());
  ok(a1.log - b1.log === a1.chat - b1.chat && a1.log > b1.log, 'ทุกการตอบที่มี stats ถูกบันทึกหนึ่งครั้ง (ตอบ ' + (a1.chat - b1.chat) + ' ครั้ง บันทึก ' + (a1.log - b1.log) + ')');
  ok(one[0] && one[0].stats[0].tokens === 12, 'เก็บค่า stats ที่แอปส่งมา');
  ok(one[0] && one[0].model === 'native_sakthai_coder15_q4km', 'บันทึกชื่อโมเดลคู่กับสถิติ');

  await h.page.evaluate(() => { window.__withStats = false; });
  const b2 = await snap();
  await gen('อีกครั้ง');
  await sleep(300);
  const a2 = await snap();
  ok(a2.log === b2.log, 'การตอบที่ไม่มี stats ไม่บันทึกเพิ่ม');

  await h.page.evaluate(() => {
    window.__withStats = true;
    const log = []; for (let i = 0; i < 25; i++) log.push({ at: i, model: 'x', stats: [] });
    localStorage.setItem('nino.llm.speed', JSON.stringify(log));
  });
  await gen('สุดท้าย');
  await sleep(300);
  ok(await h.page.evaluate(() => NINOLocalLLM.speedLog().length) === 20, 'เก็บไม่เกิน 20 รายการ');

  ok(seen.length === 0, 'ไม่มีการเรียกเครือข่าย: ' + seen.length);
  await h.close();
  console.log('  ' + pass + ' passed, ' + fail + ' failed');
  if (fail) process.exit(1);
})().catch(e => { console.log('FAIL: ' + (e && e.stack || e)); process.exit(1); });
