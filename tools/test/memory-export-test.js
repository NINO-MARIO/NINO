// Browser test: ส่งออกความจำ (js/ui-tools.js handleMemoryExport) บนมือถือ 390 px
// ตรวจ: มี bridge รุ่น 4 ขึ้นไป → ส่งไฟล์ผ่าน saveFile ไม่ดาวน์โหลดในเบราว์เซอร์, ได้ JSON ครบ (รวม characters และ exportedAt),
// bridge รุ่นเก่า/ไม่มี bridge → ดาวน์โหลดตามเดิม, ไม่มีข้อผิดพลาดของหน้า
const { start } = require('./harness');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('  FAIL: ' + n); } }

(async () => {
  console.log('== ส่งออกความจำ บนมือถือ 390 px');
  const h = await start();
  const P = h.page;
  await P.goto(h.base + '/index.html', { waitUntil: 'load' });
  await sleep(1500);
  await P.evaluate(() => {
    window.__saves = []; window.__clicks = 0;
    HTMLAnchorElement.prototype.click = function () { window.__clicks++; };
  });

  // 1) bridge รุ่น 5 (แอป): ต้องเรียก saveFile และไม่ดาวน์โหลด
  await P.evaluate(() => {
    window.ninoNative = { bridge: 5, call: (op, p) => {
      if (op === 'saveFile') { window.__saves.push(p); return Promise.resolve({ saved: true }); }
      return Promise.reject(new Error('unexpected op ' + op));
    } };
    handleMemoryExport();
  });
  await sleep(500);
  const a = await P.evaluate(() => {
    const s = window.__saves[0];
    if (!s) return { n: 0 };
    const json = JSON.parse(atob(s.data));
    return { n: window.__saves.length, name: s.name, mime: s.mime, clicks: window.__clicks,
      keys: Object.keys(json).sort(), chars: Array.isArray(json.characters), at: typeof json.exportedAt };
  });
  ok(a.n === 1, 'แอป bridge 5: เรียก saveFile หนึ่งครั้ง');
  ok(a.name && /^nino-memory-\d+\.json$/.test(a.name) && a.mime === 'application/json', 'ชื่อไฟล์และชนิดไฟล์ถูกต้อง: ' + a.name);
  ok(a.clicks === 0, 'แอป bridge 5: ไม่ดาวน์โหลดในเบราว์เซอร์');
  ok(['characters', 'episodic', 'exportedAt', 'facts', 'events', 'roleplayMemory', 'skill', 'summaries'].every(k => (a.keys || []).includes(k)), 'JSON มีครบทุกฟิลด์: ' + (a.keys || []).join(','));
  ok(a.chars === true && a.at === 'number', 'characters เป็นอาร์เรย์ และ exportedAt เป็นตัวเลข');

  // 2) bridge รุ่นเก่า (3): ดาวน์โหลดตามเดิม
  await P.evaluate(() => { window.__saves = []; window.__clicks = 0; window.ninoNative = { bridge: 3, call: () => Promise.resolve({ saved: false }) }; handleMemoryExport(); });
  await sleep(200);
  const b = await P.evaluate(() => ({ saves: window.__saves.length, clicks: window.__clicks }));
  ok(b.saves === 0 && b.clicks === 1, 'bridge 3: ดาวน์โหลดในเบราว์เซอร์ตามเดิม');

  // 3) ไม่มี bridge: ดาวน์โหลดตามเดิม
  await P.evaluate(() => { window.__saves = []; window.__clicks = 0; window.ninoNative = undefined; handleMemoryExport(); });
  await sleep(200);
  const c = await P.evaluate(() => ({ saves: window.__saves.length, clicks: window.__clicks }));
  ok(c.saves === 0 && c.clicks === 1, 'ไม่มี bridge: ดาวน์โหลดในเบราว์เซอร์ตามเดิม');

  // 4) แอปปฏิเสธการบันทึก: ไม่ล้ม และแจ้งผู้ใช้
  await P.evaluate(() => { window.__clicks = 0; window.__toasts = []; window.toast = (m, t) => window.__toasts.push([m, t]);
    window.ninoNative = { bridge: 5, call: () => Promise.resolve({ saved: false, error: 'ยกเลิก' }) }; handleMemoryExport(); });
  await sleep(400);
  const d = await P.evaluate(() => ({ toasts: window.__toasts, clicks: window.__clicks }));
  ok(d.toasts.length === 1 && d.toasts[0][1] === 'err' && d.toasts[0][0].includes('ยังไม่ได้บันทึก'), 'แอปปฏิเสธ: แจ้งผู้ใช้ไม่ล้ม');

  ok(h.errors.length === 0, 'ไม่มีข้อผิดพลาดของหน้า: ' + (h.errors[0] || ''));
  console.log('memory-export: ' + pass + '/' + (pass + fail) + ' passed, ' + fail + ' failed (ต้องผ่านทั้งหมด)');
  await h.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('ERR ' + (e && e.stack || e)); process.exit(1); });
