// Browser test: สวิตช์ข้อมูลออนไลน์และปุ่มนำเข้าเอกสาร ในหมวด "สมอง" ของชีตโมเดล ที่ 390 px
// ตรวจ: สวิตช์เปลี่ยนค่า nino.agentOnline และข้อความปุ่ม, นำเข้าไฟล์ยาวได้และค้นกลับได้,
// ไฟล์สั้นเกินไปไม่นำเข้า, จำนวนเอกสารในหน้าแสดงถูกต้อง, ไม่มีเครือข่ายจากการนำเข้า
const path = require('path');
const { start } = require('./harness');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('  FAIL: ' + n); } }
const DIR = process.env.BRAIN_UI_DIR || '/tmp/claude-0/-home-claude/75d0c95c-0a42-5803-8146-c1c8d7fa1b3b/scratchpad';

(async () => {
  console.log('== สมอง: สวิตช์ออนไลน์และนำเข้าเอกสาร ที่ 390 px');
  const h = await start();
  const P = h.page;
  const seen = [];
  await P.goto(h.base + '/index.html', { waitUntil: 'load' });
  await sleep(1000);
  await P.evaluate(() => { localStorage.removeItem('nino.brain.shelf'); localStorage.removeItem('nino.agentOnline'); });
  await P.route('**/*', async (route) => {
    const url = route.request().url();
    if (/^(https?:\/\/)(localhost|127\.0\.0\.1)/.test(url) || url.indexOf('file:') === 0 || url.indexOf('data:') === 0) return route.continue();
    seen.push(url); return route.abort();
  });
  await P.evaluate(() => { const b = document.getElementById('model-btn'); if (b) b.click(); });
  await sleep(800);

  const before = await P.evaluate(() => { const b = document.getElementById('m-online'); return b ? b.textContent : null; });
  ok(before === 'ข้อมูลออนไลน์: ปิด (กดเพื่อปิด)' || before === 'ข้อมูลออนไลน์: ปิด (กดเพื่อเปิด)', 'ปุ่มข้อมูลออนไลน์แสดงสถานะปิด: ' + before);
  await P.evaluate(() => document.getElementById('m-online').click());
  await sleep(300);
  const on = await P.evaluate(() => [localStorage.getItem('nino.agentOnline'), document.getElementById('m-online').textContent]);
  ok(on[0] === '1' && on[1].indexOf('เปิด') >= 0, 'กดแล้วเปิดสวิตช์: ' + on.join(' | '));
  await P.evaluate(() => document.getElementById('m-online').click());
  await sleep(300);
  ok(await P.evaluate(() => localStorage.getItem('nino.agentOnline')) === '0', 'กดอีกครั้งปิดสวิตช์');

  await P.setInputFiles('#m-import-file', path.join(DIR, 'short.txt'));
  await sleep(700);
  ok(await P.evaluate(() => JSON.parse(localStorage.getItem('nino.brain.shelf') || '[]').length) === 0, 'ไฟล์สั้นเกินไปไม่นำเข้า');

  await P.setInputFiles('#m-import-file', path.join(DIR, 'teach.txt'));
  await sleep(900);
  const stored = await P.evaluate(() => JSON.parse(localStorage.getItem('nino.brain.shelf') || '[]').length);
  ok(stored === 1, 'ไฟล์ยาวนำเข้าได้หนึ่งรายการ: ' + stored);
  const note = await P.evaluate(() => document.getElementById('nino-m-sheet') ? document.getElementById('nino-m-sheet').innerText : '');
  ok(note.indexOf('เอกสารที่มิ้มเรียนไว้: 1 รายการ') >= 0, 'หน้าแสดงจำนวนเอกสารหนึ่งรายการ');
  const hit = await P.evaluate(() => ninoBrain.promptBlock('ร้านกาแฟเปิดกี่โมง'));
  ok(hit.indexOf('วันจันทร์') >= 0, 'เอกสารที่นำเข้าค้นกลับได้ตามคำถาม');

  await P.screenshot({ path: path.join(DIR, 'brain-390.png') });
  ok(seen.length === 0, 'ไม่มีการเรียกเครือข่ายจากการนำเข้า: ' + seen.length);
  await h.close();
  console.log('  ' + pass + ' passed, ' + fail + ' failed');
  if (fail) process.exit(1);
})().catch(e => { console.log('FAIL: ' + (e && e.stack || e)); process.exit(1); });
