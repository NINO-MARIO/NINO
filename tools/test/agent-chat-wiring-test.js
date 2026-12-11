// Browser test: ข้อเท็จจริงจากเครื่องมือออฟไลน์ไปถึง system prompt ของแชตจริง (390 px)
// พิมพ์คำถามคำนวณ กดส่ง แล้วดักคำขอไปยัง API โดยไม่ยิงเครือข่ายจริง
// ตรวจว่าคำขอมีบล็อกข้อเท็จจริงและผลคำนวณ และคำถามทั่วไปไม่มีบล็อกนี้
const { start } = require('./harness');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('  FAIL: ' + n); } }

async function ask(text) {
  const h = await start();
  const P = h.page;
  const bodies = [];
  await h.ctx.route(u => u.hostname === 'generativelanguage.googleapis.com', r => {
    bodies.push(r.request().postData() || '');
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'ตอบแล้ว' }] } }] }) });
  });
  await P.addInitScript(() => { try { localStorage.setItem('nino-config-v3', JSON.stringify({ provider: 'gemini', apiKey: 'TEST-KEY-NOT-REAL', model: 'gemini-2.0-flash', modelList: [] })); } catch (e) {} });
  await P.goto(h.base + '/index.html', { waitUntil: 'load' });
  await sleep(1500);
  await P.fill('#prompt-input', text);
  await P.click('#btn-send').catch(() => {});
  await sleep(2500);
  await h.close();
  return bodies.join('\n');
}

(async () => {
  console.log('== เครื่องมือออฟไลน์ในแชตจริง 390 px');
  const calc = await ask('2+3 เท่าไร');
  ok(calc.indexOf('ข้อเท็จจริงจากเครื่องมือออฟไลน์') >= 0, 'คำขอของคำถามคำนวณมีบล็อกเครื่องมือออฟไลน์');
  ok(calc.indexOf('2+3 = 5') >= 0 || calc.indexOf('2 + 3 = 5') >= 0, 'บล็อกมีผลคำนวณ 5');
  const plain = await ask('สวัสดีครับ วันนี้อากาศดีไหม');
  ok(plain.indexOf('ข้อเท็จจริงจากเครื่องมือออฟไลน์') < 0, 'คำถามทั่วไปไม่มีบล็อกเครื่องมือออฟไลน์');
  console.log('agent-chat-wiring: ' + pass + '/' + (pass + fail) + ' passed, ' + fail + ' failed (ต้องผ่านทั้งหมด)');
  if (fail) process.exit(1);
})().catch(e => { console.log('CRASH', e.stack); process.exit(2); });
