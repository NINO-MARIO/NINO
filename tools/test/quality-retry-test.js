// Browser test: ด่านตรวจคำตอบจุดพินิจ (focus-chat.js) ที่ 390 px
// ตรวจ: คำตอบที่ผิดภาษาอย่างรุนแรงถูกขอใหม่หนึ่งครั้ง และคำตอบที่ใช้ได้แล้วขอใหม่ไม่ได้ (ไม่เกินหนึ่งครั้ง)
// การตอบจำลองทั้งหมด ไม่ยิงเครือข่ายจริง
const { start } = require('./harness');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('  FAIL: ' + n); } }

const BAD = 'This answer is written completely in English without any Thai at all here.';
const GOOD = 'ผัดกระเพราเป็นอาหารไทยที่ทำง่ายและอร่อยมาก';

async function ask(replies) {
  const h = await start();
  let calls = 0;
  await h.ctx.route(u => u.hostname === 'generativelanguage.googleapis.com', r => {
    const body = r.request().postData() || '';
    if (body.indexOf('ผัดกระเพราคืออะไร') < 0) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] }) });
    const text = replies[Math.min(calls, replies.length - 1)];
    calls++;
    const obj = { candidates: [{ finishReason: 'STOP', content: { parts: [{ text }] } }] };
    if (r.request().url().indexOf('alt=sse') >= 0) return r.fulfill({ status: 200, contentType: 'text/event-stream', body: 'data: ' + JSON.stringify(obj) + '\n\n' });
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(obj) });
  });
  await h.page.addInitScript(() => { try { localStorage.setItem('nino-config-v3', JSON.stringify({ provider: 'gemini', apiKey: 'TEST-KEY-NOT-REAL', model: 'gemini-2.0-flash', modelList: [] })); } catch (e) {} });
  await h.page.goto(h.base + '/index.html', { waitUntil: 'load' });
  await sleep(1500);
  await h.page.evaluate(() => {
    const orig = ninoQuality.checkAnswer; window.__sev = 0;
    ninoQuality.checkAnswer = function () { const r = orig.apply(this, arguments); if (r.severe) window.__sev++; return r; };
  });
  await h.page.fill('#prompt-input', 'ผัดกระเพราคืออะไร');
  await h.page.click('#btn-send').catch(() => {});
  await sleep(3500);
  const text = await h.page.evaluate(() => document.body.innerText);
  const sev = await h.page.evaluate(() => window.__sev);
  await h.close();
  return { calls, text, sev };
}

(async () => {
  console.log('== ด่านตรวจคำตอบจุดพินิจ ที่ 390 px');
  const bad = await ask([BAD, GOOD]);
  ok(bad.sev >= 1, 'คำตอบผิดภาษาถูกด่านตรวจจับว่ารุนแรง: ' + bad.sev);
  ok(bad.text.indexOf('อร่อยมาก') >= 0 && bad.text.indexOf('written completely') < 0, 'แสดงคำตอบใหม่ที่ถูกภาษา');
  const good = await ask([GOOD]);
  ok(good.sev === 0 && good.text.indexOf('อร่อยมาก') >= 0, 'คำตอบที่ใช้ได้ไม่ถูกตรวจว่ารุนแรง');
  const stillBad = await ask([BAD, BAD]);
  ok(stillBad.sev >= 1 && stillBad.text.indexOf('written completely') >= 0, 'ถ้าขอใหม่แล้วยังผิด เก็บคำตอบเดิมไว้');
  console.log('  ' + pass + ' passed, ' + fail + ' failed');
  if (fail) process.exit(1);
})().catch(e => { console.log('FAIL: ' + (e && e.stack || e)); process.exit(1); });
