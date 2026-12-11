// Browser test: เช็ก RAM ฝั่ง Kotlin (เตือนแล้วโหลดต่อ เมื่อสวิตช์กันเครื่องค้างปิด)
// ตรวจ: เว็บส่ง guard ตามสวิตช์ไปกับ llm.load, ผลเตือน LOW_MEMORY ขึ้นเป็นข้อความเตือน,
// สวิตช์เปิดไม่ส่งเตือน (เว็บปฏิเสธก่อนแล้ว) ใช้ตัวจำลองแอปและดักคำสั่ง llm.load เท่านั้น
const { start } = require('./harness');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('  FAIL: ' + n); } }

function init() {
  return (args) => {
    window.__mockLLM = true; window.__llmActive = 'native_sakthai_coder15_q4km';
    window.__llmModels = [{ id: 'native_sakthai_coder15_q4km', installed: true, bytes: 1117320768 }];
    Object.defineProperty(navigator, 'deviceMemory', { get: () => 8, configurable: true });
    if (args.g !== null) localStorage.setItem('nino.memoryGuard', args.g);
  };
}

async function run(guardValue, label) {
  const h = await start();
  await h.ctx.addInitScript({ content: '(' + init().toString() + ')(' + JSON.stringify({ g: guardValue }) + ');' });
  await h.page.goto(h.base + '/index.html', { waitUntil: 'load' });
  await sleep(1200);
  // ดักเฉพาะ llm.load: บันทึก guard ที่ส่งไป และเพิ่ม warning เหมือนแอป Kotlin เมื่อเครื่องแรมไม่พอ
  await h.page.evaluate(() => {
    window.__loadParams = []; window.__toasts = [];
    const orig = window.ninoNative.call;
    window.ninoNative.call = function (op, params, onEv) {
      if (op !== 'llm.load') return orig.call(this, op, params, onEv);
      window.__loadParams.push(params);
      return orig.call(this, op, params, onEv).then(r => Object.assign({}, r, params.guard === false ? { warning: 'LOW_MEMORY' } : {}));
    };
    window.toast = function (msg, kind) { window.__toasts.push([msg, kind]); };
  });
  await h.page.evaluate(() => NINOLocalLLM.setModel('native_sakthai_coder15_q4km'));
  await h.page.evaluate(() => NINOLocalLLM.load().then(() => 'OK', e => 'ERR:' + e.message)).catch(() => {});
  await sleep(800);
  const r = await h.page.evaluate(() => ({ params: window.__loadParams, toasts: window.__toasts, state: NINOLocalLLM.status().state }));
  return { label, r, h };
}

(async () => {
  console.log('== เตือน RAM ฝั่ง Kotlin ที่ 390 px');
  const off = await run('0', 'สวิตช์ปิด');
  ok(off.r.params.length === 1, 'สวิตช์ปิด: ส่ง llm.load หนึ่งครั้ง');
  ok(off.r.params[0] && off.r.params[0].guard === false, 'สวิตช์ปิด: ส่ง guard=false (ได้ ' + JSON.stringify(off.r.params[0]) + ')');
  ok(off.r.toasts.some(t => t[1] === 'warn' && t[0].indexOf('แรม') >= 0), 'สวิตช์ปิด: มีข้อความเตือนแรม');
  ok(off.r.state === 'ready', 'สวิตช์ปิด: โหลดต่อจนพร้อมใช้ (ไม่ถูกปฏิเสธ)');
  await off.h.close();

  const on = await run(null, 'สวิตช์เปิด (ค่าเริ่มต้น)');
  ok(on.r.params.length === 1 && on.r.params[0].guard === true, 'สวิตช์เปิด: ส่ง guard=true');
  ok(!on.r.toasts.some(t => t[1] === 'warn' && t[0].indexOf('แรม') >= 0), 'สวิตช์เปิด: ไม่มีข้อความเตือนซ้ำ');
  await on.h.close();

  console.log('  ' + pass + ' passed, ' + fail + ' failed');
  if (fail) process.exit(1);
})().catch(e => { console.log('FAIL: ' + (e && e.stack || e)); process.exit(1); });
