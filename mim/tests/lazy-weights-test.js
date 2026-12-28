// มิ้ม | น้ำหนักโมเดลโหลดแบบ lazy (390 px): ไม่โหลดตอนเปิดแอป, โหลดเมื่อเปิดมิ้ม,
// ถ้าส่งข้อความระหว่างรอ ต้องแสดง "กำลังโหลด" เก็บข้อความไว้ในช่อง และตอบหลังโหลดเสร็จ
const H = require('../../tools/test/harness.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('  FAIL: ' + n); } }

(async () => {
  console.log('== มิ้ม: น้ำหนักโหลดเมื่อเปิดมิ้ม (lazy) บนมือถือ 390 px');
  const h = await H.start();
  const P = h.page;
  // หน่วงไฟล์น้ำหนักไว้ 1.5 วินาที เพื่อให้ทดสอบช่วงรอได้แน่นอน
  await h.ctx.route(u => /\/mim\/[a-z-]+-weights\.js$/.test(u.pathname), async r => { await sleep(1500); await r.continue(); });
  await P.goto(h.base + '/index.html', { waitUntil: 'load' });
  await sleep(1500);
  const atBoot = await P.evaluate(() => performance.getEntriesByType('resource').filter(e => /-weights\.js/.test(e.name)).length);
  ok(atBoot === 0, 'ตอนเปิดแอปยังไม่โหลดไฟล์น้ำหนัก (พบ ' + atBoot + ')');
  ok(await P.evaluate(() => typeof window.MIM_CHARLM_WEIGHTS === 'undefined'), 'ยังไม่มีค่าน้ำหนักในหน้าก่อนเปิดมิ้ม');

  await P.click('#mode-mim');
  await sleep(300);
  await P.click('#mim-enable');
  await sleep(200);
  const text = 'มิ้มคืออะไร';
  await P.fill('#mim-input', text);
  await P.click('#mim-send');
  await sleep(400);
  const during = await P.evaluate(() => {
    const kids = [...document.querySelectorAll('#mim-msgs > *')].map(b => b.innerText.replace(/\s+/g, ' ').trim());
    return { kids, input: document.getElementById('mim-input').value, loaded: typeof window.MIM_CHARLM_WEIGHTS !== 'undefined' };
  });
  ok(during.kids.some(t => t.includes('กำลังโหลดความรู้ของมิ้ม')), 'ระหว่างรอแสดงข้อความกำลังโหลด');
  ok(during.input === text, 'ข้อความยังอยู่ในช่องระหว่างรอ');
  ok(!during.loaded, 'น้ำหนักยังไม่ถูกโหลดในช่วงรอ');

  for (let i = 0; i < 60; i++) {
    if (await P.evaluate(() => typeof window.MIM_TRANSFORMER_BIG_WEIGHTS !== 'undefined' && document.getElementById('mim-input').value === '')) break;
    await sleep(300);
  }
  await sleep(400);
  const after = await P.evaluate(() => {
    const kids = [...document.querySelectorAll('#mim-msgs > *')].map(b => b.innerText.replace(/\s+/g, ' ').trim());
    return { kids, input: document.getElementById('mim-input').value, loaded: typeof window.MIM_CHARLM_WEIGHTS !== 'undefined' && typeof window.MIM_TRANSFORMER_BIG_WEIGHTS !== 'undefined' };
  });
  ok(after.loaded, 'น้ำหนักทั้งหมดโหลดสำเร็จหลังรอ');
  ok(after.input === '', 'ช่องถูกล้างหลังส่งจริง');
  const idxUser = after.kids.findIndex(t => t.includes(text));
  ok(idxUser >= 0 && after.kids.length > idxUser + 1, 'มีคำตอบของมิ้มตามหลังข้อความของผู้ใช้');
  ok(after.kids.filter(t => t.includes('กำลังโหลดความรู้ของมิ้ม')).length === 1, 'ข้อความกำลังโหลดแสดงครั้งเดียว');
  ok(h.errors.length === 0, 'ไม่มีข้อผิดพลาดของหน้า: ' + (h.errors[0] || ''));

  // เปิดแอปครั้งที่สอง เมื่อน้ำหนักอยู่แล้ว: ตอบได้ทันที ไม่มีข้อความกำลังโหลด
  await P.click('#mim-send').catch(() => {});
  await P.fill('#mim-input', 'มิ้มคืออะไร');
  await P.click('#mim-send');
  await sleep(800);
  const again = await P.evaluate(() => [...document.querySelectorAll('#mim-msgs > *')].map(b => b.innerText).join('\n'));
  ok(!/กำลังโหลดความรู้/.test(again.slice(again.lastIndexOf('มิ้มคืออะไร'))), 'ครั้งหลังไม่แสดงกำลังโหลดซ้ำ');

  console.log('lazy-weights: ' + pass + '/' + (pass + fail) + ' passed, ' + fail + ' failed (ต้องผ่านทั้งหมด)');
  await h.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('ERR ' + (e && e.stack || e)); process.exit(1); });
