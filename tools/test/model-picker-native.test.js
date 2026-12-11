// Browser test: หมวด "โมเดลในเครื่อง (แอป Android)" ในชีตโมเดลข้าง RRF ที่ 390 px
// ตรวจว่า: หมวดแสดงเฉพาะเมื่อแอปรองรับ llm.* และรายงานโมเดล, กดแล้วเปลี่ยนโมเดลที่ใช้,
// ตามด้วยการโหลดส่งชื่อที่ถูก, ไม่แตะ config ของโมเดลหลัก/Pool, และชีตเดิมยังทำงาน
// ใช้ตัวจำลองแอป (native-mock.js) ไม่ยิงเครือข่ายจริง
const { start } = require('./harness');
const path = require('path');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('  FAIL: ' + n); } }
const CFG_KEY = 'nino-config-v3';
const SAK = 'native_sakthai_coder15_q4km', QW3 = 'native:qwen3-0.6b:q8_0';
const MODELS = [{ id: SAK, installed: false, bytes: 1117320768 }, { id: QW3, installed: false, bytes: 639446688 }];
const SHOT = path.join(process.env.NINO_SHOTS || '/tmp/claude-0/-home-claude/75d0c95c-0a42-5803-8146-c1c8d7fa1b3b/scratchpad', 'model-picker-native-390.png');

async function openSheet(P) {
  await P.evaluate(() => { const b = document.getElementById('model-btn'); if (b) b.click(); });
  await sleep(700);
}

(async () => {
  console.log('== หมวดโมเดลในเครื่อง ในชีตโมเดล 390 px');

  // 1) แอปรองรับ llm.* และรายงานสองตัว
  const h = await start();
  const P = h.page;
  await h.ctx.addInitScript(() => {
    window.__mockLLM = true; window.__llmActive = 'native:qwen3-0.6b:q8_0';
    window.__llmModels = [{ id: 'native_sakthai_coder15_q4km', installed: false, bytes: 1117320768 }, { id: 'native:qwen3-0.6b:q8_0', installed: false, bytes: 639446688 }];
  });
  await P.goto(h.base + '/index.html', { waitUntil: 'load' });
  await sleep(2000);
  await P.evaluate((k) => { try { localStorage.setItem(k, JSON.stringify({ provider: 'gemini', apiKey: '', model: 'gemini-2.0-flash', modelList: ['gemini-2.5-flash'] })); } catch (e) {} }, CFG_KEY);
  await P.evaluate(() => { try { window.NINOLocalLLM.forget && window.NINOLocalLLM.forget(); } catch (e) {} });
  await openSheet(P);
  await P.evaluate(() => NINOLocalLLM.status());
  await sleep(900);

  const sec = await P.evaluate(() => { const s = document.querySelector('#nino-m-sheet [data-section="native"]'); return s ? Array.from(s.querySelectorAll('.gd-title')).map(x => x.textContent) : null; });
  ok(Array.isArray(sec) && sec.length === 2, 'หมวดโมเดลในเครื่องแสดงสองรายการเมื่อแอปรายงานสองตัว: ' + JSON.stringify(sec));

  // ตัวที่กำลังใช้มีป้ายกำกับ ตัวอื่นมีปุ่ม "ใช้โมเดลนี้"
  // นับเฉพาะปุ่ม "ใช้โมเดลนี้" (สวิตช์กันเครื่องค้างอยู่ในหมวดเดียวกันแต่ไม่ใช่ปุ่มเลือกโมเดล)
  const useBtns = await P.evaluate(() => Array.from(document.querySelectorAll('#nino-m-sheet [data-section="native"] button')).map(b => b.textContent).filter(t => t === 'ใช้โมเดลนี้'));
  ok(useBtns.length === 1, 'มีปุ่มใช้โมเดลนี้ 1 ปุ่ม (ตัวที่ไม่ได้ใช้): ' + JSON.stringify(useBtns));
  const usingLabel = await P.evaluate(() => { const s = document.querySelector('#nino-m-sheet [data-section="native"]'); return s && s.textContent.indexOf('กำลังใช้') >= 0; });
  ok(usingLabel === true, 'มีป้าย "กำลังใช้" ตรงตัวที่ใช้อยู่');

  // config ของโมเดลหลัก/Pool ต้องไม่เปลี่ยน
  const cfgBefore = await P.evaluate((k) => localStorage.getItem(k), CFG_KEY);

  // กด "ใช้โมเดลนี้" ของตัวที่ยังไม่ได้ใช้ (SakThai ตอนนี้ยังไม่ได้ใช้ ระบบจะเลือก Qwen3 เป็นค่าเริ่มต้น)
  await P.evaluate(() => { const b = Array.from(document.querySelectorAll('#nino-m-sheet [data-section="native"] button')).find(x => x.textContent === 'ใช้โมเดลนี้'); if (b) b.click(); });
  await sleep(500);
  const active = await P.evaluate(() => NINOLocalLLM.MODEL && NINOLocalLLM.MODEL.id);
  ok(active === SAK, 'กดใช้โมเดลนี้แล้วโมเดลที่ใช้เปลี่ยนเป็น SakThai: ' + active);
  const cfgAfter = await P.evaluate((k) => localStorage.getItem(k), CFG_KEY);
  ok(cfgBefore === cfgAfter, 'การเลือกโมเดลในเครื่องไม่เปลี่ยน config ของโมเดลหลัก/Pool');

  // คำสั่งโหลดหลังเลือกต้องส่งชื่อ SakThai
  await P.evaluate(() => { window.__llmCalls = []; });
  await P.evaluate(() => NINOLocalLLM.load().catch(() => 0));
  await sleep(600);
  const loadCalls = await P.evaluate(() => (window.__llmCalls || []).filter(c => c.op !== 'llm.status').map(c => c.model));
  ok(loadCalls.length > 0 && loadCalls.every(m => m === SAK), 'หลังเลือก คำสั่ง llm.* ส่งชื่อ SakThai: ' + JSON.stringify([...new Set(loadCalls)]));

  // ชีตเดิมยังอยู่: โมเดลหลัก และ Pool ยังแสดง
  const primaryNote = await P.evaluate(() => { const s = document.querySelector('#nino-m-sheet'); return s && s.textContent.indexOf('โมเดลหลัก: gemini-2.0-flash') >= 0; });
  ok(primaryNote === true, 'ชีตเดิมยังแสดงโมเดลหลักเดิม');

  // ภาพหน้าจอ 390 px ของชีตที่เปิด
  await P.evaluate(() => document.querySelector('#nino-m-sheet').scrollTop = 0);
  await P.locator('#nino-m-sheet').screenshot({ path: SHOT }).catch(() => {});
  await h.close();

  // 2) แอปรุ่นเก่า (ไม่มี llm.*): หมวดนี้ต้องไม่แสดง
  const g = await start();
  const Q = g.page;
  await Q.goto(g.base + '/index.html', { waitUntil: 'load' });
  await sleep(1800);
  await openSheet(Q);
  const oldHidden = await Q.evaluate(() => !document.querySelector('#nino-m-sheet [data-section="native"]'));
  ok(oldHidden === true, 'ไม่มี native host: หมวดโมเดลในเครื่องไม่แสดง');
  await g.close();

  console.log('model-picker-native: ' + pass + '/' + (pass + fail) + ' passed, ' + fail + ' failed (ต้องผ่านทั้งหมด)');
  if (fail) process.exit(1);
})().catch(e => { console.log('CRASH', e.stack); process.exit(2); });
