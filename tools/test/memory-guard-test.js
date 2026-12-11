// Browser test: กันเครื่องค้าง (js/memory-guard.js) ที่ 390 px
// ตรวจ: ตัวคำนวณงบตาม zip (สองระดับ RAM และโหมดมือถือ), โหลดที่เกินงบถูกปฏิเสธก่อนดาวน์โหลด,
// สวิตช์ปิดแล้วโหลดได้ตามเดิม, และปุ่มในชีตโมเดลสลับค่าได้
// ใช้ตัวจำลองแอป (native-mock.js) ไม่ยิงเครือข่ายจริง
const { start } = require('./harness');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('  FAIL: ' + n); } }
const SAK = 'native_sakthai_coder15_q4km', QW25 = 'native_qwen25_05b_q4km';

function init(devMem, mobile) {
  return (args) => {
    window.__mockLLM = true; window.__llmActive = 'native_sakthai_coder15_q4km';
    window.__llmModels = [{ id: 'native_sakthai_coder15_q4km', installed: false, bytes: 1117320768 }];
    Object.defineProperty(navigator, 'deviceMemory', { get: () => args.dm, configurable: true });
    if (args.mobile) Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (Linux; Android 14) Mobile', configurable: true });
  };
}

(async () => {
  console.log('== กันเครื่องค้าง บนมือถือ 390 px');

  // 1) ตัวคำนวณงบ (ค่าเทียบกับ zip: น้ำหนัก x1.5 + 448 MB เทียบกับ RAM - 768 MB บนเดสก์ท็อป, - 1024 MB บนมือถือ)
  const h = await start();
  await h.ctx.addInitScript({ content: '(' + init({ dm: 2, mobile: false }).toString() + ')({dm:2,mobile:false});' });
  await h.page.goto(h.base + '/index.html', { waitUntil: 'load' });
  await sleep(1500);
  const r2 = await h.page.evaluate(() => ({
    sak2: ninoMemoryGuard.reason(1117320768),
    qw25: ninoMemoryGuard.reason(491400032),
    gib: ninoMemoryGuard.ramGiB()
  }));
  ok(r2.gib === 2, 'อ่าน RAM จาก navigator.deviceMemory = 2');
  ok(r2.sak2 === 'MEMORY_BUDGET', '2 GB เดสก์ท็อป: SakThai 1.07 GB เกินงบ: ' + r2.sak2);
  ok(r2.qw25 === '', '2 GB เดสก์ท็อป: Qwen2.5 0.5B อยู่ในงบ: ' + r2.qw25);

  // 2) โหลดที่เกินงบ ถูกปฏิเสธก่อนดาวน์โหลด (ไม่มี llm.download หรือ llm.load)
  await h.page.evaluate(() => NINOLocalLLM.setModel('native_sakthai_coder15_q4km'));
  await h.page.evaluate(() => { window.__llmCalls = []; });
  const refused = await h.page.evaluate(() => NINOLocalLLM.load().then(() => 'OK', e => 'ERR:' + e.message));
  await sleep(300);
  const calls = await h.page.evaluate(() => (window.__llmCalls || []).map(c => c.op));
  ok(refused === 'ERR:MEMORY_BUDGET', 'โหลด SakThai บน 2 GB ถูกปฏิเสธด้วย MEMORY_BUDGET: ' + refused);
  ok(!calls.includes('llm.download') && !calls.includes('llm.load'), 'ไม่มีการดาวน์โหลดหรือโหลดเกิดขึ้นเมื่อถูกปฏิเสธ: ' + JSON.stringify(calls));
  const msg = await h.page.evaluate(() => NINOLocalLLM.status().error || '');
  ok(/งบ RAM/.test(msg), 'ข้อความสถานะเป็นภาษาไทยและบอกเหตุผล: ' + msg.slice(0, 60));

  // 3) ชีตโมเดล: ปุ่มกันเครื่องค้างสลับค่า และเก็บใน localStorage
  await h.page.evaluate(() => { const b = document.getElementById('model-btn'); if (b) b.click(); });
  await sleep(700);
  const btnBefore = await h.page.evaluate(() => { const b = document.getElementById('m-guard'); return b && b.textContent; });
  ok(!!btnBefore && /เปิด/.test(btnBefore), 'ปุ่มกันเครื่องค้างแสดงสถานะเปิดเป็นค่าเริ่มต้น: ' + btnBefore);
  await h.page.evaluate(() => document.getElementById('m-guard').click());
  await sleep(300);
  const stored = await h.page.evaluate(() => localStorage.getItem('nino.memoryGuard'));
  const btnAfter = await h.page.evaluate(() => { const b = document.getElementById('m-guard'); return b && b.textContent; });
  ok(stored === '0' && /ปิด/.test(btnAfter || ''), 'กดแล้วปิด เก็บค่าเป็น 0 และปุ่มเปลี่ยนเป็นปิด');
  await h.page.evaluate(() => document.querySelector('#nino-m-sheet').scrollTop = 0);
  await h.page.locator('#nino-m-sheet').screenshot({ path: (process.env.NINO_SHOTS || '/tmp/claude-0/-home-claude/75d0c95c-0a42-5803-8146-c1c8d7fa1b3b/scratchpad') + '/memory-guard-390.png' }).catch(() => {});
  await h.close();

  // 4) สวิตช์ปิดแล้ว โหลดต้องไปถึงการดาวน์โหลดตามเดิม (ไม่ถูกปฏิเสธด้วยงบ)
  const g = await start();
  await g.ctx.addInitScript({ content: '(' + init({ dm: 2, mobile: false }).toString() + ')({dm:2,mobile:false});' });
  await g.ctx.addInitScript({ content: "try { localStorage.setItem('nino.memoryGuard','0'); } catch (e) {}" });
  await g.page.goto(g.base + '/index.html', { waitUntil: 'load' });
  await sleep(1500);
  await g.page.evaluate(() => NINOLocalLLM.setModel('native_sakthai_coder15_q4km'));
  await g.page.evaluate(() => { window.__llmCalls = []; });
  await g.page.evaluate(() => NINOLocalLLM.load().then(() => 'OK', e => 'ERR:' + e.message));
  await sleep(600);
  const off = await g.page.evaluate(() => (window.__llmCalls || []).map(c => c.op));
  ok(off.includes('llm.download'), 'สวิตช์ปิดแล้ว โหลดไปถึงการดาวน์โหลดตามเดิม: ' + JSON.stringify(off));
  await g.close();

  // 5) เครื่องใหญ่ (8 GB): โมเดลทั้งสองอยู่ในงบ
  const big = await start();
  await big.ctx.addInitScript({ content: '(' + init({ dm: 8, mobile: false }).toString() + ')({dm:8,mobile:false});' });
  await big.page.goto(big.base + '/index.html', { waitUntil: 'load' });
  await sleep(1500);
  const r8 = await big.page.evaluate(() => ninoMemoryGuard.reason(1117320768));
  ok(r8 === '', '8 GB: SakThai อยู่ในงบ');
  await big.close();

  // 6) มือถือ 2 GB: RAM ที่ปลอดภัยน้อยลง โมเดลเล็กที่สุดก็เกินงบ
  const mob = await start();
  await mob.ctx.addInitScript({ content: '(' + init({ dm: 2, mobile: true }).toString() + ')({dm:2,mobile:true});' });
  await mob.page.goto(mob.base + '/index.html', { waitUntil: 'load' });
  await sleep(1500);
  const rm = await mob.page.evaluate(() => ninoMemoryGuard.reason(491400032));
  ok(rm === 'MEMORY_BUDGET', 'มือถือ 2 GB: Qwen2.5 0.5B เกินงบ (เผื่อระบบมากกว่าเดสก์ท็อป): ' + rm);
  await mob.close();

  console.log('memory-guard: ' + pass + '/' + (pass + fail) + ' passed, ' + fail + ' failed (ต้องผ่านทั้งหมด)');
  if (fail) process.exit(1);
})().catch(e => { console.log('CRASH', e.stack); process.exit(2); });
