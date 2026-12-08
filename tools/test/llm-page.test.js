// หน้า LLM ใน NINO Console (>_ แท็บ LLM) ในเบราว์เซอร์จริง ไม่มีเครือข่าย (โมเดลและ API เป็นตัวปลอม)
// ตรวจ:
//   A) ปุ่มใช้งาน/ไม่ใช้งาน (B1): เมื่อปิด ไม่มีคำตอบจากโมเดลในเครื่องในเส้นทางอัตโนมัติและเส้นทางโมเดล
//   B) การตอบโมเดลค้าง (B2, B3): ส่งทดลองและตรวจระบบต้องคืนปุ่มได้ภายในเวลาที่กำหนด และลองใหม่ได้
//   C) เส้นทาง API กับ mock ของ Gemini: สำเร็จ, 401, ออฟไลน์, ค้าง (timeout) ต้องได้ข้อความที่ปุ่มกลับมาใช้ได้
//   D) การ์ดมิ้มไม่อยู่ในแท็บ LLM และคีย์ nino.llm.npc ไม่ถูกแตะ
//   E) ไม่มีการเลื่อนแนวนอนที่ความกว้าง 390 px (B6 ยังไม่ยืนยัน แต่ตรวจไว้)
// ไม่ครอบคลุม: มือถือจริง โมเดลจริงขนาด 180 MB และ API จริง (ไม่มีคีย์จริงในการทดสอบ)
const H = require('./harness.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('  FAIL: ' + n); } }
const FLOOR = 18;
const CFG_KEY = 'nino-config-v3';
const NPC_KEY = 'nino.llm.npc';
const NPC_VALUE = JSON.stringify({ mode: 'กระชับ', slots: [{ text: 'ทดสอบ', t: 1 }] });

const FAKE = `
export class CacheManager { async list() { return []; } async delete() {} }
export class Wllama {
  constructor(paths, opts) {}
  async loadModelFromHF(m, c) { c.progressCallback({ loaded: 1, total: 1 }); }
  async createChatCompletion() {
    window.__chat = (window.__chat || 0) + 1;
    if (window.__hang) return new Promise(() => {});
    return { choices: [{ message: { content: 'ตอบจากโมเดลปลอม' } }] };
  }
  async exit() {}
}`;

let apiMode = 'ok'; // ok | 401 | offline | hang (ตั้งจากฝั่งทดสอบ)

(async () => {
  console.log('== หน้า LLM: ปุ่มใช้งาน การตอบค้าง และ API (mock) และการ์ดมิ้ม');
  const h = await H.start();
  const P = h.page;
  await h.ctx.route(u => u.href === 'https://cdn.jsdelivr.net/npm/@wllama/wllama@3.8.1/esm/index.js',
    r => r.fulfill({ status: 200, contentType: 'application/javascript', body: FAKE }));
  await h.ctx.route(/generativelanguage\.googleapis\.com/, route => {
    if (apiMode === 'offline') return route.abort('internetdisconnected');
    if (apiMode === 'hang') return; // ไม่ตอบ ปล่อยให้ fetch timeout ของแอปทำงาน
    if (apiMode === '401') return route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ error: { code: 401, message: 'API key not valid' } }) });
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ text: 'ตอบจาก API ปลอม' }] }, finishReason: 'STOP' }] }) });
  });

  const waitFor = async (fn, ms) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await sleep(100); } return false; };
  const clickBtn = (t) => P.evaluate((t) => { const b = [...document.querySelectorAll('#nino-console button')].find(x => x.textContent.trim() === t); if (b) b.click(); return !!b; }, t);
  const sendBtnEnabled = () => P.evaluate(() => { const b = [...document.querySelectorAll('#nino-console button')].find(x => x.textContent.trim() === 'ส่งทดลอง'); return !!b && !b.disabled; });
  const checkBtnEnabled = () => P.evaluate(() => { const b = [...document.querySelectorAll('#nino-console button')].find(x => x.textContent.trim() === 'ตรวจระบบ'); return !!b && !b.disabled; });
  const setAsk = (t) => P.evaluate((t) => { const ta = [...document.querySelectorAll('#nino-console textarea')][0]; ta.value = t; }, t);
  // กล่องคำตอบคือพี่น้องถัดไปของปุ่มส่งทดลอง (ไม่ผูกกับรูปแบบ style ที่เบราว์เซอร์เขียนใหม่)
  const answerText = () => P.evaluate(() => { const b = [...document.querySelectorAll('#nino-console button')].find(x => x.textContent.trim() === 'ส่งทดลอง'); const d = b && b.nextElementSibling; return d ? d.textContent : ''; });
  const openLlm = async () => { await P.evaluate(() => ninoConsole.open('llm')); await sleep(250); };

  // เริ่มต้นใหม่ทุกกลุ่ม: โหลดหน้า ยินยอม โหลดโมเดลปลอมให้พร้อม
  const fresh = async (opts = {}) => {
    apiMode = opts.apiMode || 'ok';
    await P.goto(h.base + '/index.html', { waitUntil: 'load' });
    await sleep(1200);
    await P.evaluate(([cfgKey, cfgVal, npcKey, npcVal]) => {
      localStorage.setItem('nino.llm.consent', 'gemma3_270m');
      localStorage.setItem('nino.llm.mode', 'plain');
      localStorage.setItem(npcKey, npcVal);
      localStorage.setItem(cfgKey, JSON.stringify(cfgVal));
    }, [CFG_KEY, opts.cfg || { provider: 'gemini', apiKey: '' }, NPC_KEY, NPC_VALUE]);
    await P.evaluate(() => { NINOLocalLLM.load().catch(() => {}); });
    await waitFor(() => P.evaluate(() => NINOLocalLLM.status().state === 'ready'), 8000);
    await openLlm();
  };

  // ---- D) การ์ดมิ้มต้องไม่อยู่ในแท็บ LLM และคีย์ไม่ถูกแตะ
  await fresh();
  ok(await P.evaluate(() => !/มิ้ม: สถานะและความจำ/.test(document.body.textContent)), 'D: การ์ดมิ้มไม่แสดงในหน้าโมเดล');
  ok(await P.evaluate((k) => localStorage.getItem(k), NPC_KEY) === NPC_VALUE, 'D: คีย์ nino.llm.npc ค่าเดิมไม่ถูกแตะ');

  // ---- A) ปุ่มใช้งาน (B1)
  await P.evaluate(() => NINOLocalLLM.setMode('off'));
  const offAuto = await P.evaluate(() => geminiGenerate({ systemInstruction: 'x', contents: [{ role: 'user', parts: [{ text: 'hi' }] }], localOk: true }).then(t => 'ANSWER:' + t, e => 'ERR:' + e.message));
  ok(offAuto.indexOf('ERR:') === 0, 'A1: ปิดแล้ว เส้นทางอัตโนมัติไม่ตอบด้วยโมเดล (ผล: ' + offAuto.slice(0, 60) + ')');
  await P.evaluate(() => ninoLLMHub.setRoute('model'));
  const offModel = await P.evaluate(() => geminiGenerate({ systemInstruction: 'x', contents: [{ role: 'user', parts: [{ text: 'hi' }] }], localOk: true }).then(t => 'ANSWER:' + t, e => 'ERR:' + e.message));
  ok(offModel.indexOf('ERR:') === 0 && /ปิด/.test(offModel), 'A2: ปิดแล้ว เส้นทางโมเดลถูกปฏิเสธพร้อมข้อความว่าปิดอยู่ (ผล: ' + offModel.slice(0, 60) + ')');
  await P.evaluate(() => NINOLocalLLM.setMode('plain'));
  const onModel = await P.evaluate(() => geminiGenerate({ systemInstruction: 'x', contents: [{ role: 'user', parts: [{ text: 'hi' }] }], localOk: true }).then(t => 'ANSWER:' + t, e => 'ERR:' + e.message));
  ok(onModel === 'ANSWER:ตอบจากโมเดลปลอม', 'A3: เปิดแล้ว เส้นทางโมเดลตอบได้ (ผล: ' + onModel.slice(0, 60) + ')');

  // ---- B) โมเดลค้าง (B2, B3)
  await fresh();
  await P.evaluate(() => { window.__hang = true; NINOLocalLLM.genTimeoutMs = 3000; });
  await setAsk('ค้าง');
  await clickBtn('ส่งทดลอง');
  ok(await waitFor(() => sendBtnEnabled(), 9000), 'B3: การตอบค้างต้องคืนปุ่มส่งทดลองได้ภายใน timeout');
  ok(/ตอบไม่ได้|เกินเวลา|นาน/.test(await answerText()), 'B3: ผู้ใช้เห็นข้อความว่าตอบไม่ได้เพราะหมดเวลา');
  await P.evaluate(() => { window.__hang = false; });
  await setAsk('ทดสอบหลังค้าง');
  await clickBtn('ส่งทดลอง');
  ok(await waitFor(async () => (await answerText()).indexOf('ตอบจากโมเดลปลอม') >= 0, 9000), 'B4: หลังการตอบค้าง ส่งครั้งถัดไปตอบได้ (คิวไม่ติด)');

  await P.evaluate(() => { window.__hang = true; });
  await setAsk('ค้างอีก');
  await clickBtn('ส่งทดลอง');
  await sleep(300);
  await clickBtn('ตรวจระบบ');
  ok(await waitFor(() => checkBtnEnabled(), 25000), 'B2: ตรวจระบบต้องคืนปุ่มได้ทั้งที่การตอบโมเดลค้าง');
  await P.evaluate(() => { window.__hang = false; });
  await clickBtn('ตรวจระบบ');
  ok(await waitFor(() => checkBtnEnabled(), 25000), 'B2: กดตรวจระบบซ้ำได้ (กดครั้งที่สองไม่ค้าง)');
  ok(await P.evaluate(() => { const b = [...document.querySelectorAll('#nino-console button')].find(x => x.textContent.trim() === 'ตรวจระบบ'); const d = b && b.nextElementSibling; return !!d && /ตรวจเมื่อ|✓|✗/.test(d.textContent); }), 'B2: ผลตรวจระบบแสดงบนหน้าจอ');

  // ---- C) เส้นทาง API กับ mock (ใช้เส้นทางอัตโนมัติ + คีย์ปลอม)
  const apiCfg = { provider: 'gemini', apiKey: 'TEST-FAKE-KEY' };
  await fresh({ apiMode: 'ok', cfg: apiCfg });
  await P.evaluate(() => ninoLLMHub.setRoute('api'));
  await setAsk('ทดสอบ API');
  await clickBtn('ส่งทดลอง');
  ok(await waitFor(async () => (await answerText()).indexOf('ตอบจาก API ปลอม') >= 0, 15000), 'C1: API สำเร็จ แสดงคำตอบ');

  apiMode = '401';
  await setAsk('ทดสอบ 401');
  await clickBtn('ส่งทดลอง');
  ok(await waitFor(() => sendBtnEnabled(), 30000) && !/กำลังตอบ/.test(await answerText()) && (await answerText()).length > 0, 'C2: API 401 จบด้วยข้อความ และปุ่มกลับมาใช้ได้');

  apiMode = 'offline';
  await setAsk('ทดสอบออฟไลน์');
  await clickBtn('ส่งทดลอง');
  ok(await waitFor(() => sendBtnEnabled(), 30000) && !/กำลังตอบ/.test(await answerText()), 'C3: ออฟไลน์จบด้วยข้อความ และปุ่มกลับมาใช้ได้');

  apiMode = 'hang';
  await setAsk('ทดสอบค้าง');
  await clickBtn('ส่งทดลอง');
  ok(await waitFor(() => sendBtnEnabled(), 60000) && !/กำลังตอบ/.test(await answerText()), 'C4: API ค้างจนหมดเวลาแล้วจบด้วยข้อความ และปุ่มกลับมาใช้ได้');

  // ---- E) ความกว้าง 390 px ไม่มีการเลื่อนแนวนอน และเส้นทางกดได้
  await P.setViewportSize({ width: 390, height: 844 });
  await fresh({ apiMode: 'ok', cfg: apiCfg });
  const wide = await P.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  ok(!wide, 'E: หน้าโมเดลที่ 390 px ไม่มีการเลื่อนแนวนอน');
  await P.evaluate(() => ninoConsole.open('llm')); await sleep(250);
  await clickBtn('โมเดลในเครื่องอย่างเดียว');
  ok(await P.evaluate(() => ninoLLMHub.route()) === 'model', 'E: ปุ่มเส้นทาง "โมเดลในเครื่องอย่างเดียว" ทำงานที่ 390 px');
  await P.setViewportSize({ width: 1280, height: 800 });

  ok(h.errors.length === 0, 'ไม่มี page error: ' + JSON.stringify(h.errors.slice(0, 3)));
  await h.close();
  const total = pass + fail;
  console.log('llm-page: ' + pass + '/' + total + ' passed, ' + fail + ' failed (ต้องผ่านอย่างน้อย ' + FLOOR + ')');
  process.exit(fail || total < FLOOR ? 1 : 0);
})().catch(e => { console.error('CRASH', e); process.exit(2); });
