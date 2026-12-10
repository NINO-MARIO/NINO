/* Browser test: ปุ่มโมเดลข้าง RRF บนมือถือ 390 px
   ตั้งหลัก จัดลำดับ Pool เพิ่มและเอาออก กันค่าว่างและชื่อผิด ซิงก์หน้าตั้งค่า และไม่ยิง API ตอนเปลี่ยนค่า */
const { start } = require('./harness');
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('  FAIL: ' + n); } }
const CFG_KEY = 'nino-config-v3';
const STATE_KEY = 'nino-model-state-v2';
const SEED_CFG = { provider: 'gemini', apiKey: '', model: 'gemini-2.0-flash', modelList: ['gemini-2.5-flash', 'gemini-1.5-pro'] };
const SEED_STATE = { v: 2, ok: { 'gemini-3-test': Date.now() }, red: {} };

(async () => {
  console.log('== ปุ่มโมเดล บนมือถือ 390 px');
  const h = await start();
  const { page } = h;
  let apiCalls = 0;
  await h.ctx.route(u => /googleapis\.com|generativelanguage/.test(u.href), async r => { apiCalls++; await r.abort(); });
  await page.goto(h.base + '/index.html', { waitUntil: 'load' });
  await page.evaluate(([k, v, sk, sv]) => { localStorage.setItem(k, JSON.stringify(v)); localStorage.setItem(sk, JSON.stringify(sv)); }, [CFG_KEY, SEED_CFG, STATE_KEY, SEED_STATE]);
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => !!window.ninoModelPicker && !!document.getElementById('model-btn'), null, { timeout: 30000 });
  await page.evaluate(() => { delete window.ninoFetch; });

  const cfgNow = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '{}'), CFG_KEY);
  const openSheet = () => page.evaluate(() => document.getElementById('model-btn').click());

  // 1) ปุ่มอยู่ข้าง RRF และแสดงโมเดลหลักใน title
  const place = await page.evaluate(() => { const b = document.getElementById('model-btn'); const r = document.getElementById('rrf-btn'); return { after: !!r && b.nextElementSibling === r, title: b.title }; });
  ok(place.after, 'ปุ่มโมเดลอยู่ทันทีก่อนปุ่ม RRF (ปุ่ม RRF ยังอยู่ก่อนปุ่มตัวโน้ตทันที)');
  ok(/gemini-2\.0-flash/.test(place.title) && /Pool 2/.test(place.title), 'title แสดงโมเดลหลักและจำนวน Pool: ' + place.title);

  // 2) เปิดแผงแสดงค่าตรงกับการตั้งค่า
  await openSheet();
  const shown = await page.evaluate(() => ({ open: document.getElementById('nino-m-sheet').classList.contains('open'), pool: Array.from(document.querySelectorAll('#nino-m-sheet .gd-title')).map(e => e.textContent), cands: Array.from(document.querySelectorAll('#nino-m-sheet .gd-title')).length }));
  ok(shown.open, 'กดปุ่มโมเดลแล้วแผงเปิด');
  ok(shown.pool.some(t => /gemini-2\.5-flash/.test(t)) && shown.pool.some(t => /gemini-3-test/.test(t)), 'แผงแสดงโมเดลที่ค้นพบ: ' + JSON.stringify(shown.pool));

  // 3) จัดลำดับ Pool: เลื่อน gemini-1.5-pro ขึ้น
  await page.evaluate(() => document.getElementById('m-up-1').click());
  let c = await cfgNow();
  ok(JSON.stringify(c.modelList) === JSON.stringify(['gemini-1.5-pro', 'gemini-2.5-flash']), 'ลำดับ Pool เปลี่ยนและเก็บลง nino-config-v3: ' + JSON.stringify(c.modelList));
  const syncList = await page.evaluate(() => { const l = document.getElementById('cfg-model-list'); return l ? l.value : null; });
  ok(syncList === 'gemini-1.5-pro, gemini-2.5-flash', 'หน้าตั้งค่า LLM Provider ซิงก์ Pool: ' + syncList);

  // 4) ตั้งผู้สมัครเป็นโมเดลหลัก
  await page.evaluate(() => { const b = Array.from(document.querySelectorAll('#nino-m-sheet button')).find(x => x.textContent === 'ตั้งเป็นหลัก' && x.closest('.gd-item') && /gemini-3-test/.test(x.closest('.gd-item').textContent)); b.click(); });
  c = await cfgNow();
  ok(c.model === 'gemini-3-test', 'ตั้งผู้สมัครเป็นโมเดลหลักแล้ว: ' + c.model);
  const syncModel = await page.evaluate(() => { const m = document.getElementById('cfg-model'); return m ? m.value : null; });
  ok(syncModel === 'gemini-3-test', 'ช่องโมเดลหลักในหน้าตั้งค่าซิงก์แล้ว: ' + syncModel);

  // 5) ช่องพิมพ์: ชื่อผิดถูกปฏิเสธ ชื่อถูกตั้งได้
  await page.fill('#m-custom', 'bad name!!');
  await page.click('#m-set');
  c = await cfgNow();
  ok(c.model === 'gemini-3-test', 'ชื่อที่มีอักขระต้องห้ามถูกปฏิเสธ');
  await page.fill('#m-custom', 'gemini-2.5-pro');
  await page.click('#m-set');
  c = await cfgNow();
  ok(c.model === 'gemini-2.5-pro', 'พิมพ์ชื่อโมเดลแล้วตั้งเป็นหลักได้');

  // 6) เพิ่มและเอาออก: กันไม่ให้ Pool ว่าง
  await page.evaluate(() => document.getElementById('m-rm-0').click());
  c = await cfgNow();
  ok(c.modelList.length === 1, 'เอาออกได้จนเหลือหนึ่งตัว: ' + JSON.stringify(c.modelList));
  await page.evaluate(() => document.getElementById('m-rm-0').click());
  c = await cfgNow();
  ok(c.modelList.length === 1, 'เอาตัวสุดท้ายออกไม่ได้ (Pool ไม่ว่าง)');
  const warn = await page.evaluate(() => document.getElementById('nino-m-sheet').textContent);
  ok(/อย่างน้อยหนึ่งตัว/.test(warn), 'แจ้งเหตุผลเมื่อเอาตัวสุดท้ายออกไม่ได้');

  // 7) ไม่มีการเรียก API ระหว่างเปลี่ยนค่า และไม่มีแถบเลื่อนแนวนอน
  ok(apiCalls === 0, 'ไม่มีการเรียก API ระหว่างเปลี่ยนค่า (ครั้ง: ' + apiCalls + ')');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok(overflow <= 0, 'ไม่มีแถบเลื่อนแนวนอนบน 390 px (เกิน ' + overflow + ' px)');

  const logs = h.errors.concat(h.logs.filter(t => !/ERR_FAILED|Failed to load resource|net::|generativelanguage|googleapis/.test(t)));
  ok(logs.length === 0, 'ไม่มีข้อผิดพลาดในคอนโซล: ' + logs.join(' | ').slice(0, 300));
  if (process.env.MODEL_SHOT) await page.screenshot({ path: process.env.MODEL_SHOT });

  await h.close();
  console.log('ผ่าน ' + pass + ' ไม่ผ่าน ' + fail);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL: ' + (e && e.stack || e)); process.exit(1); });
