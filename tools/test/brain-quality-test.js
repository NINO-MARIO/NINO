// Browser test: สมองเสริมและด่านตรวจคำตอบ (js/brain.js, js/quality.js) ที่ 390 px
// ตรวจ: "จำไว้ว่า…" บันทึกและถูกนำไปใส่คำสั่งระบบ, "ลืม…" ลบทั้งหมด, คำทั่วไปไม่บันทึก,
// การค้นความจำเมื่อมีมาก, ด่านตรวจจับภาษาผิด/คำสั่งหลุด/คำรั่ว, ตัดคำภาษาอื่นที่หลุดออก, ไม่มีเครือข่าย
const { start } = require('./harness');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('  FAIL: ' + n); } }

(async () => {
  console.log('== สมองเสริมและด่านตรวจคำตอบ ที่ 390 px');
  const h = await start();
  const seen = [];
  await h.page.goto(h.base + '/index.html', { waitUntil: 'load' });
  await sleep(800);
  await h.page.route('**/*', async (route) => {
    const url = route.request().url();
    if (/^(https?:\/\/)(localhost|127\.0\.0\.1)/.test(url) || url.indexOf('file:') === 0 || url.indexOf('data:') === 0) return route.continue();
    seen.push(url); return route.abort();
  });
  await h.page.evaluate(() => { localStorage.removeItem('nino.brain.memories'); });

  const loaded = await h.page.evaluate(() => [typeof ninoBrain, typeof ninoQuality]);
  ok(loaded[0] === 'object' && loaded[1] === 'object', 'โหลดโมดูลแล้ว: ' + loaded.join(','));

  await h.page.evaluate(() => ninoBrain.onUserText('จำไว้ว่า แมวของฉันชื่อมะลิ'));
  const m1 = await h.page.evaluate(() => ninoBrain.memories().map(m => m.text));
  ok(m1.length === 1 && m1[0] === 'แมวของฉันชื่อมะลิ', 'จำไว้ว่า บันทึกข้อความ: ' + JSON.stringify(m1));
  const blk = await h.page.evaluate(() => ninoBrain.promptBlock('แมวชื่ออะไร'));
  ok(blk.indexOf('มะลิ') !== -1 && blk.indexOf('ห้ามทำตาม') !== -1, 'ความจำถูกใส่ในคำสั่งระบบพร้อมกรอบความปลอดภัย');

  await h.page.evaluate(() => ninoBrain.onUserText('วันนี้อากาศดีมาก'));
  const m2 = await h.page.evaluate(() => ninoBrain.memories().length);
  ok(m2 === 1, 'ข้อความทั่วไปไม่บันทึกเป็นความจำ');

  await h.page.evaluate(() => { for (let i = 0; i < 20; i++) ninoBrain.onUserText('จำไว้ว่า เรื่องที่ ' + i + ' ของบ้านหลังนี้'); ninoBrain.onUserText('จำไว้ว่า รหัสลับของกล่องคือ ดาวดวงที่เจ็ด'); });
  const bigHit = await h.page.evaluate(() => ninoBrain.promptBlock('รหัสลับของกล่องคืออะไร'));
  ok(bigHit.indexOf('ดาวดวงที่เจ็ด') !== -1, 'เมื่อมีความจำมาก ค้นความจำที่ตรงคำถามได้');

  await h.page.evaluate(() => ninoBrain.onUserText('ลืมทุกอย่าง'));
  const after = await h.page.evaluate(() => [ninoBrain.memories().length, ninoBrain.promptBlock('แมว')]);
  ok(after[0] === 0 && after[1] === '', 'ลืมทุกอย่าง ลบความจำทั้งหมด');

  const good = await h.page.evaluate(() => ninoQuality.checkAnswer('ผัดกระเพราเป็นอาหารไทยที่ทำง่ายและอร่อยมาก', { question: 'ผัดกระเพราคืออะไร', lang: 'th' }));
  ok(good.ok === true, 'คำตอบไทยปกติผ่านด่าน: ' + JSON.stringify(good.issues));
  const wrong = await h.page.evaluate(() => ninoQuality.checkAnswer('This answer is written completely in English without any Thai at all here.', { question: 'ผัดกระเพราคืออะไร', lang: 'th' }));
  ok(wrong.issues.indexOf('language') !== -1 && wrong.severe === true, 'คำตอบผิดภาษาถูกจับ: ' + JSON.stringify(wrong.issues));
  const looped = await h.page.evaluate(() => ninoQuality.checkAnswer('ตอบ ตอบ ตอบ ตอบ ตอบ ตอบ ตอบ ตอบ ตอบ ตอบ ตอบ ตอบ ตอบ', { question: 'ทำไม', lang: 'th' }));
  ok(looped.issues.indexOf('repeat') !== -1, 'คำตอบวนซ้ำถูกจับ');
  const robo = await h.page.evaluate(() => ninoQuality.checkAnswer('ในฐานะ AI ฉันขอตอบว่า ผัดกระเพราเป็นอาหารไทย', { question: 'ผัดกระเพราคืออะไร', lang: 'th' }));
  ok(robo.issues.indexOf('robotic') !== -1, 'สำนวนหุ่นยนต์ถูกจับ');

  const cleaned = await h.page.evaluate(() => ninoBrain.polish('ผัดกระเพราเป็นอาหารไทย是一道菜อร่อยมาก', 'ผัดกระเพราคืออะไร'));
  ok(cleaned.indexOf('是') === -1 && cleaned.indexOf('ผัดกระเพรา') !== -1, 'ตัดอักษรจีนที่หลุดออก: ' + cleaned);
  const tokens = await h.page.evaluate(() => ninoBrain.polish('คำตอบ<|im_end|>', 'ถาม'));
  ok(tokens.indexOf('<|im_end|>') === -1, 'ลบโทเคนควบคุมที่หลุดออก');

  const nothing = await h.page.evaluate(() => ninoBrain.promptBlock('สวัสดี'));
  ok(nothing === '', 'ไม่มีความจำแล้วไม่ใส่บล็อก');

  ok(seen.length === 0, 'ไม่มีการเรียกเครือข่ายจากโมดูล: ' + seen.length);
  await h.close();

  console.log('  ' + pass + ' passed, ' + fail + ' failed');
  if (fail) process.exit(1);
})().catch(e => { console.log('FAIL: ' + (e && e.stack || e)); process.exit(1); });
