// Browser test: ชั้นความรู้จากการสอน ("สอนมิ้ม: …") ที่ 390 px
// ตรวจ: สอนแล้วค้นกลับได้ตรงคำถาม, ไม่ปนกับความจำ, ข้อความสั้นเกินไปไม่บันทึก,
// เก็บไม่เกิน 50 รายการ, ลืมทั้งหมดลบชั้นความรู้ด้วย, ไม่มีเครือข่าย
const { start } = require('./harness');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('  FAIL: ' + n); } }

(async () => {
  console.log('== ชั้นความรู้จากการสอน ที่ 390 px');
  const h = await start();
  const seen = [];
  await h.page.goto(h.base + '/index.html', { waitUntil: 'load' });
  await sleep(800);
  await h.page.route('**/*', async (route) => {
    const url = route.request().url();
    if (/^(https?:\/\/)(localhost|127\.0\.0\.1)/.test(url) || url.indexOf('file:') === 0 || url.indexOf('data:') === 0) return route.continue();
    seen.push(url); return route.abort();
  });
  await h.page.evaluate(() => { localStorage.removeItem('nino.brain.memories'); localStorage.removeItem('nino.brain.shelf'); });

  await h.page.evaluate(() => ninoBrain.onUserText('สอนมิ้ม: ร้านกาแฟของเราเปิดทุกวันจันทร์ถึงศุกร์ เวลา 8 โมงถึง 2 ทุ่ม และหยุดวันอาทิตย์'));
  const one = await h.page.evaluate(() => ninoBrain.promptBlock('ร้านกาแฟเปิดกี่โมง'));
  ok(one.indexOf('ที่ผู้ใช้สอน') >= 0 && one.indexOf('วันจันทร์') >= 0, 'สอนแล้วค้นกลับได้ (เอกสารเดียว)');
  const mems = await h.page.evaluate(() => ninoBrain.memories().length);
  ok(mems === 0, 'การสอนไม่ปนกับความจำ');

  await h.page.evaluate(() => ninoBrain.onUserText('สอนมิ้ม: สั้น'));
  const shortCount = await h.page.evaluate(() => JSON.parse(localStorage.getItem('nino.brain.shelf') || '[]').length);
  ok(shortCount === 1, 'ข้อความสั้นเกินไปไม่บันทึก: ' + shortCount);

  await h.page.evaluate(() => {
    for (let i = 0; i < 60; i++) ninoBrain.onUserText('สอนมิ้ม: เอกสารหมายเลข ' + i + ' เป็นเรื่องของการปลูกผักสวนครัวในกระถางขนาดเล็กที่บ้าน');
  });
  const capped = await h.page.evaluate(() => JSON.parse(localStorage.getItem('nino.brain.shelf') || '[]').length);
  ok(capped <= 50 && capped > 0, 'เก็บไม่เกิน 50 รายการ: ' + capped);

  await h.page.evaluate(() => ninoBrain.onUserText('สอนมิ้ม: หมายเลขทะเบียนรถของบ้านคือ กข 1234 กรุงเทพ ต่ออายุทุกปีในเดือนมีนาคม'));
  const found = await h.page.evaluate(() => ninoBrain.promptBlock('ทะเบียนรถของบ้านคืออะไร'));
  ok(found.indexOf('กข 1234') >= 0, 'เอกสารที่สอนทีหลังค้นเจอในชั้นใหญ่');

  await h.page.evaluate(() => ninoBrain.forget());
  const gone = await h.page.evaluate(() => ninoBrain.promptBlock('ทะเบียนรถ'));
  ok(gone === '', 'ลืมทั้งหมดลบชั้นความรู้ด้วย');

  ok(seen.length === 0, 'ไม่มีการเรียกเครือข่าย: ' + seen.length);
  await h.close();
  console.log('  ' + pass + ' passed, ' + fail + ' failed');
  if (fail) process.exit(1);
})().catch(e => { console.log('FAIL: ' + (e && e.stack || e)); process.exit(1); });
