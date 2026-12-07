// การดาวน์โหลดโมเดลภาษาในเครื่อง (js/local-llm.js) ในเบราว์เซอร์จริง ด้วยตัวปลอมของ wllama ที่รองรับ AbortSignal
// และมีแคชในหน่วยความจำ (ไม่มีเครือข่าย) ตรวจ:
//   A) โหลดค้างต้องยกเลิกการเชื่อมต่อจริง (ไม่เหลือการเชื่อมต่อค้าง) และบอกผู้ใช้
//   B) ลองใหม่หลังค้างต้องโหลดสำเร็จ และไม่เคยมีสองการโหลดพร้อมกัน
//   C) เรียก load ซ้ำระหว่างโหลดต้องได้งานเดียว
//   D) ไฟล์กำพร้า (ไม่มีข้อมูลกำกับ) ถูกลบตอนเริ่มโหลดรอบใหม่ ไฟล์ที่ครบยังอยู่
//   E) ลบโมเดลต้องลบไฟล์ของโมเดลนั้นจริง และลบไม่สำเร็จต้องบอกผู้ใช้ แล้วลบซ้ำได้
//   F) แผงแท็บ LLM บอกขนาดที่ใช้จริง ตรงกับไฟล์ภายใน 5%
// ไม่ครอบคลุม: เส้นทาง Android (llm.download/cancel ผ่าน ninoNative) ต้องทดสอบบนเครื่องจริง
const H = require('./harness.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('  FAIL: ' + n); } }
const FLOOR = 18;
const SIZE = 88202080; // ขนาดไฟล์ปลอม (ใกล้ขนาดที่ wllama รายงานในการทดสอบอื่น)
const HF = 'https://huggingface.co/unsloth/gemma-3-270m-it-qat-GGUF/resolve/main/gemma-3-270m-it-qat-UD-IQ2_XXS.gguf';

const FAKE = `
window.__store = window.__store || new Map();
export class CacheManager {
  async list() {
    return [...window.__store.entries()].map(([name, v]) => ({
      name: name, size: v.size,
      metadata: v.metadata || { originalSize: v.size, originalURL: '', etag: '' }
    }));
  }
  async delete(nameOrURL) {
    window.__deleted = (window.__deleted || []).concat([nameOrURL]);
    if (window.__delFail) throw new Error('disk busy');
    window.__store.delete(nameOrURL);
  }
}
export class Wllama {
  constructor(paths, opts) {}
  async loadModelFromHF(m, c) {
    window.__calls = (window.__calls || 0) + 1;
    window.__active = (window.__active || 0) + 1;
    window.__maxActive = Math.max(window.__maxActive || 0, window.__active);
    const url = 'https://huggingface.co/' + m.repo + '/resolve/main/' + m.file;
    try {
      if (window.__stall) {
        // เหมือน wllama จริง: ถ้าไม่ส่ง signal มา การเชื่อมต่อค้างตลอดไป (ไม่มีทางยกเลิก)
        await new Promise((_, rej) => { if (!c.signal) return; c.signal.addEventListener('abort', () => {
          window.__aborted = (window.__aborted || 0) + 1;
          const e = new Error('aborted'); e.name = 'AbortError'; rej(e);
        }); });
      }
      for (const f of [0.3, 0.7, 1]) {
        c.progressCallback({ loaded: f * ${SIZE}, total: ${SIZE} });
        await new Promise(r => setTimeout(r, 40));
      }
      window.__store.set(url, { size: ${SIZE}, metadata: { originalURL: url, originalSize: ${SIZE}, etag: 'x' } });
    } finally { window.__active--; }
  }
  async createChatCompletion() { return { choices: [{ message: { content: 'ok' } }] }; }
  async exit() {}
}`;

(async () => {
  console.log('== โมเดลในเครื่อง: การดาวน์โหลด (ยกเลิกจริง ไม่ซ้อน ลบไฟล์ ไฟล์กำพร้า ขนาดในแผง)');
  const h = await H.start();
  const P = h.page;
  await h.ctx.route(u => u.href === 'https://cdn.jsdelivr.net/npm/@wllama/wllama@3.8.1/esm/index.js',
    r => r.fulfill({ status: 200, contentType: 'application/javascript', body: FAKE }));
  const state = () => P.evaluate(() => NINOLocalLLM.status().state);
  const waitFor = async (fn, ms) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await sleep(50); } return false; };

  await P.goto(h.base + '/index.html', { waitUntil: 'load' });
  await sleep(1500);

  // A) โหลดค้าง: ต้องยกเลิกการเชื่อมต่อจริง ไม่ปล่อยให้ทำต่อเบื้องหลัง
  await P.evaluate(() => { localStorage.setItem('nino.llm.consent', 'gemma3_270m'); window.__stall = true; NINOLocalLLM.stallMs = 300; NINOLocalLLM.load().catch(() => {}); });
  ok(await waitFor(async () => (await state()) === 'error', 5000), 'A: stall moves state to error');
  await sleep(200);
  const a = await P.evaluate(() => ({ aborted: window.__aborted || 0, active: window.__active || 0, err: NINOLocalLLM.status().error || '' }));
  ok(a.aborted >= 1, 'A: stalled download is aborted (aborted=' + a.aborted + ')');
  ok(a.active === 0, 'A: no connection left open after stall (active=' + a.active + ')');
  ok(/ค้าง/.test(a.err), 'A: stall message is shown to the user');

  // B) ลองใหม่หลังค้าง: โหลดสำเร็จ และไม่เคยมีสองการโหลดพร้อมกัน
  await P.evaluate(() => { window.__stall = false; window.__maxActive = 0; NINOLocalLLM.stallMs = 60000; NINOLocalLLM.load().catch(() => {}); });
  ok(await waitFor(async () => (await state()) === 'ready', 5000), 'B: retry after stall reaches ready');
  ok(await P.evaluate(() => window.__maxActive === 1), 'B: retry never runs two downloads at once (max=' + await P.evaluate(() => window.__maxActive) + ')');
  ok(await P.evaluate(([u, s]) => window.__store.has(u) && window.__store.get(u).size === s, [HF, SIZE]), 'B: completed file is cached with the right size');

  // C) เรียก load ซ้ำระหว่างโหลดต้องได้งานเดียว
  await P.evaluate(() => NINOLocalLLM.forget());
  ok(await waitFor(async () => (await state()) === 'off', 3000), 'C: forget returns to off');
  await P.evaluate(() => { localStorage.setItem('nino.llm.consent', 'gemma3_270m'); window.__calls = 0; window.__maxActive = 0; NINOLocalLLM.stallMs = 60000; NINOLocalLLM.load(); NINOLocalLLM.load(); });
  ok(await waitFor(async () => (await state()) === 'ready', 5000), 'C: two load calls reach ready');
  ok(await P.evaluate(() => window.__calls === 1 && window.__maxActive === 1), 'C: two load calls start exactly one download (calls=' + await P.evaluate(() => window.__calls) + ')');

  // D) ไฟล์กำพร้าถูกลบตอนเริ่มโหลดรอบใหม่ ไฟล์ที่ครบยังอยู่
  await P.evaluate(() => NINOLocalLLM.forget());
  ok(await waitFor(async () => (await state()) === 'off', 3000), 'D: forget before orphan test returns to off');
  await P.evaluate(() => { window.__store.set('partial-orphan.gguf', { size: 5000000 }); localStorage.setItem('nino.llm.consent', 'gemma3_270m'); NINOLocalLLM.load().catch(() => {}); });
  ok(await waitFor(async () => (await state()) === 'ready', 5000), 'D: load after orphan reaches ready');
  ok(await P.evaluate(() => !window.__store.has('partial-orphan.gguf')), 'D: orphan file is removed before the new download');
  ok(await P.evaluate(([u]) => window.__store.has(u), [HF]), 'D: completed file is kept');

  // E) ลบโมเดล: ลบไฟล์จริง และถ้าลบไม่สำเร็จต้องบอกผู้ใช้ แล้วลบซ้ำได้
  await P.evaluate(() => NINOLocalLLM.forget());
  ok(await waitFor(async () => (await state()) === 'off', 3000), 'E: forget returns to off');
  ok(await P.evaluate(() => window.__store.size === 0), 'E: forget removes every cached file (left=' + await P.evaluate(() => window.__store.size) + ')');
  ok(await P.evaluate(([u]) => (window.__deleted || []).indexOf(u) >= 0, [HF]), 'E: forget deletes the model URL from the cache');
  await P.evaluate(() => { localStorage.setItem('nino.llm.consent', 'gemma3_270m'); NINOLocalLLM.load().catch(() => {}); });
  ok(await waitFor(async () => (await state()) === 'ready', 5000), 'E: reload before failed-delete test reaches ready');
  await P.evaluate(() => { window.__delFail = true; NINOLocalLLM.forget(); });
  ok(await waitFor(async () => (await state()) === 'error', 3000), 'E: failed delete shows error');
  ok(await P.evaluate(() => /ลบไฟล์โมเดลในเครื่องไม่สำเร็จ/.test(NINOLocalLLM.status().error || '')), 'E: failed delete message says the files were not removed');
  await P.evaluate(() => { window.__delFail = false; NINOLocalLLM.forget(); });
  ok(await waitFor(async () => (await state()) === 'off', 3000), 'E: second delete succeeds and returns to off');

  // F) แผงแท็บ LLM บอกขนาดที่ใช้จริง ตรงกับไฟล์ภายใน 5%
  await P.evaluate(([u, s]) => { window.__store.clear(); window.__store.set(u, { size: s, metadata: { originalURL: u, originalSize: s, etag: 'x' } }); }, [HF, SIZE]);
  await P.evaluate(() => { ninoConsole.open('llm'); });
  await sleep(150);
  await P.evaluate(() => ninoConsole.close());
  await sleep(100);
  // เปลี่ยนโมเดลไปมาเพื่อให้แผงรีเฟรชขนาด (รีเฟรชเมื่อสถานะหรือโมเดลเปลี่ยน)
  await P.evaluate(() => { NINOLocalLLM.setModel('qwen25_05b'); NINOLocalLLM.setModel('gemma3_270m'); ninoConsole.open('llm'); });
  await sleep(400);
  const line = await P.evaluate(() => { const t = [...document.querySelectorAll('#nino-console p')].map(p => p.textContent).find(x => x.indexOf('พื้นที่ที่ใช้ในเครื่อง') >= 0); return t || ''; });
  const mm = /Gemma 3 270M IT \(IQ2_XXS\) (\d+) MB/.exec(line);
  const expectMB = SIZE / 1000000;
  ok(!!mm && Math.abs(Number(mm[1]) - expectMB) / expectMB <= 0.05, 'F: panel shows Gemma size within 5% (shown=' + (mm && mm[1]) + ', file=' + expectMB.toFixed(1) + ' MB)');
  ok(/Qwen2\.5 0\.5B Instruct \(Q2_K\) 0 MB/.test(line), 'F: panel shows 0 MB for a model that is not downloaded');
  await P.evaluate(() => ninoConsole.close());

  // ล้างสถานะก่อนจบ
  await P.evaluate(() => NINOLocalLLM.forget());
  await waitFor(async () => (await state()) === 'off', 3000);

  ok(h.errors.length === 0, 'no page errors: ' + JSON.stringify(h.errors.slice(0, 3)));
  await h.close();
  const total = pass + fail;
  console.log('local-llm-download: ' + pass + '/' + total + ' passed, ' + fail + ' failed (ต้องผ่านอย่างน้อย ' + FLOOR + ')');
  process.exit(fail || total < FLOOR ? 1 : 0);
})().catch(e => { console.error('CRASH', e); process.exit(2); });
