// โมเดลในแอป Android หลายตัว (llm.status.models) ในเบราว์เซอร์จริง ผ่านตัวจำลองแอปใน native-mock.js
// ตรวจ: แอปรุ่นใหม่แสดงทั้งสองตัวที่แอปรายงาน โมเดลที่เลือกถูกส่งชื่อทุกครั้ง ตัวที่แอปไม่รายงานไม่ปรากฏ
// แอปรุ่นเก่า (ไม่มี models) ยังได้รายการเดิมเหมือนที่ llm-native.test.js ตรวจไว้
const H = require('./harness.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('  FAIL: ' + n); } }
const SAK = 'native_sakthai_coder15_q4km';
const QW3 = 'native:qwen3-0.6b:q8_0';

(async () => {
  console.log('== โมเดลในแอป Android หลายตัว (llm.status.models)');
  const h = await H.start();
  await h.ctx.addInitScript(() => {
    window.__mockLLM = true;
    window.__llmActive = 'native:qwen3-0.6b:q8_0';
    window.__llmModels = [{ id: 'native_sakthai_coder15_q4km', installed: false, bytes: 1117320768 }, { id: 'native:qwen3-0.6b:q8_0', installed: false, bytes: 639446688 }];
  });
  const P = h.page;
  await P.goto(h.base + '/index.html', { waitUntil: 'load' });
  await sleep(1800);
  // แผงโมเดลเรียก status() ตอนเปิด (ดู refreshNative) จึงจำลองเส้นทางเดียวกัน แล้วรอให้ llm.status ตอบ
  await P.evaluate(() => NINOLocalLLM.status());
  await sleep(800);

  const ids = await P.evaluate(() => NINOLocalLLM.MODELS.filter(m => m.backend === 'native').map(m => m.id));
  ok(ids.includes('native_sakthai_coder15_q4km') && ids.includes('native:qwen3-0.6b:q8_0') && ids.length === 2, 'แอปรายงานสองตัว: เว็บแสดงสองตัว: ' + JSON.stringify(ids));
  ok(!ids.includes('native_qwen25_05b_q4km'), 'โมเดลที่แอปไม่รายงาน (Qwen2.5 รุ่นเดิม) ไม่ปรากฏ');
  ok(await P.evaluate(() => NINOLocalLLM.MODEL.id === 'native:qwen3-0.6b:q8_0'), 'ค่าเริ่มต้นเป็นโมเดลหลักที่แอปบอก');

  // เลือก SakThai แล้วโหลด: ทุกคำสั่งต้องส่งชื่อ SakThai
  await P.evaluate(() => NINOLocalLLM.setModel('native_sakthai_coder15_q4km'));
  await P.evaluate(() => NINOLocalLLM.load().catch(() => 0));
  await sleep(600);
  const sakCalls = await P.evaluate(() => (window.__llmCalls || []).filter(c => c.op !== 'llm.status').map(c => c.model));
  ok(sakCalls.length > 0 && sakCalls.every(m => m === SAK), 'เลือก SakThai: ทุกคำสั่งส่งชื่อ SakThai: ' + JSON.stringify([...new Set(sakCalls)]));

  // สลับไป Qwen3: คำสั่งถัดไปต้องส่งชื่อ Qwen3 ไม่ใช่ชื่อเดิม
  await P.evaluate(() => { window.__llmCalls = []; });
  await P.evaluate(() => NINOLocalLLM.setModel('native:qwen3-0.6b:q8_0'));
  await P.evaluate(() => NINOLocalLLM.load().catch(() => 0));
  await sleep(600);
  // ก่อนโหลดตัวใหม่ แอปปลดโมเดลตัวเก่า (llm.unload) ซึ่งต้องส่งชื่อ SakThai ตัวเก่า ส่วนคำสั่งอื่นต้องเป็น Qwen3
  const allCalls = await P.evaluate(() => (window.__llmCalls || []).filter(c => c.op !== 'llm.status').map(c => ({ op: c.op, model: c.model })));
  const unloads = allCalls.filter(c => c.op === 'llm.unload');
  const qCalls = allCalls.filter(c => c.op !== 'llm.unload').map(c => c.model);
  ok(unloads.every(c => c.model === SAK), 'สลับเป็น Qwen3: llm.unload ส่งชื่อ SakThai ตัวเก่า: ' + JSON.stringify(unloads));
  ok(qCalls.length > 0 && qCalls.every(m => m === QW3), 'สลับเป็น Qwen3: คำสั่งโหลดและตอบส่งชื่อ Qwen3: ' + JSON.stringify([...new Set(qCalls)]));
  const reply = await P.evaluate(() => NINOLocalLLM.generate({ systemInstruction: 'ระบบ', contents: [{ role: 'user', parts: [{ text: 'สวัสดี' }] }], maxTokens: 100 }).then(t => t, e => 'ERR:' + e.message));
  ok(typeof reply === 'string' && reply.length > 0 && !/^ERR:/.test(reply), 'ตอบได้หลังสลับเป็น Qwen3');
  const chatModels = await P.evaluate(() => (window.__llmCalls || []).filter(c => c.op === 'llm.chat').map(c => c.model));
  ok(chatModels.length > 0 && chatModels.every(m => m === QW3), 'คำสั่งแชตส่งชื่อ Qwen3');
  await h.close();

  // แอปรุ่นเก่า: ไม่มี models ได้รายการเดิม
  const g = await H.start();
  await g.ctx.addInitScript(() => { window.__mockLLM = true; });
  await g.page.goto(g.base + '/index.html', { waitUntil: 'load' });
  await sleep(1500);
  await g.page.evaluate(() => NINOLocalLLM.status());
  await sleep(800);
  ok(await g.page.evaluate(() => NINOLocalLLM.MODELS.filter(m => m.backend === 'native').map(m => m.id).join() === 'native_qwen25_05b_q4km'), 'แอปรุ่นเก่า: รายการเนทีฟเดิมเพียงตัวเดียว');
  await g.close();

  console.log('  ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  FAIL: crashed: ' + e.message); process.exit(1); });
