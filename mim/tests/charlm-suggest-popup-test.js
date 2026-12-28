// มิ้ม | ทดสอบคำแนะนำพิมพ์ต่อในป็อปอัพ (เบราว์เซอร์จริง ต้องใช้ playwright เหมือนชุดอื่น)
// ตรวจ: ค่าเริ่มต้นปิด, เปิดแล้วแสดงคำแนะนำ, กดรับแล้วเติมคำ, ข้อความว่างซ่อนคำแนะนำ,
//       ค่าที่เปิดไว้คงอยู่หลังรีโหลด, ไม่มีอิโมจิ, ไม่มีข้อผิดพลาดของหน้า
const H = require('../../tools/test/harness.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('  FAIL: ' + n); } }

(async () => {
  console.log('== มิ้ม: คำแนะนำพิมพ์ต่อ (โมเดลตัวอักษร) ทำงานอัตโนมัติ');
  let h = await H.start();
  let P = h.page;

  await P.goto(h.base + '/index.html', { waitUntil: 'load' });
  await sleep(1500);
  await P.click('#mode-mim');
  await sleep(300);

  const btnText = () => P.evaluate(() => document.getElementById('mim-suggest-toggle').textContent.trim());
  const boxHidden = () => P.evaluate(() => document.getElementById('mim-suggest').hidden);
  const boxText = () => P.evaluate(() => document.getElementById('mim-suggest-text').textContent);


  ok(await P.evaluate(() => !!(window.MimCharLM && window.MimCharLM.ready())), 'โมเดลตัวอักษรพร้อมในหน้า');
  ok(await P.evaluate(() => !document.getElementById('mim-suggest-toggle')), 'ไม่มีปุ่มเปิดปิดคำแนะนำพิมพ์แล้ว');
  ok(await P.evaluate(() => !Array.from(document.querySelectorAll('button')).some(b => /คำแนะนำพิมพ์/.test(b.textContent))), 'ไม่มีปุ่มที่มีข้อความ คำแนะนำพิมพ์');

  // ทำงานอัตโนมัติ: พิมพ์แล้วต้องมีคำแนะนำโดยไม่ต้องกดอะไร
  await P.fill('#mim-input', 'ความรู้');
  await sleep(200);
  ok(!(await boxHidden()), 'พิมพ์ "ความรู้" แล้วมีคำแนะนำอัตโนมัติ');
  const shown = await boxText();
  ok(/^แนะนำ: .+/.test(shown), 'ข้อความคำแนะนำขึ้นต้นด้วย แนะนำ: ได้ค่า: ' + shown);
  const sugg = shown.replace('แนะนำ: ', '');
  ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/u.test(sugg), 'คำแนะนำไม่มีอิโมจิ');

  // กดรับ: ต้องเติมคำแนะนำต่อท้ายในช่องพิมพ์
  await P.click('#mim-suggest-take');
  await sleep(150);
  const after = await P.evaluate(() => document.getElementById('mim-input').value);
  ok(after === 'ความรู้' + sugg, 'กดรับแล้วช่องพิมพ์เป็น "ความรู้' + sugg + '" ได้: ' + after);

  // ล้างช่อง: ต้องซ่อนคำแนะนำ
  await P.fill('#mim-input', '');
  await sleep(150);
  ok(await boxHidden(), 'ข้อความว่างซ่อนคำแนะนำ');

  // หลังรีโหลดยังทำงานอัตโนมัติ (ไม่มีค่าที่ต้องจำ)
  await P.reload({ waitUntil: 'load' });
  await sleep(1500);
  await P.click('#mode-mim');
  await sleep(300);
  await P.fill('#mim-input', 'ความรู้');
  await sleep(200);
  ok(!(await boxHidden()), 'หลังรีโหลดยังแสดงคำแนะนำอัตโนมัติ');

  ok(h.errors.length === 0, 'ไม่มีข้อผิดพลาดของหน้า: ' + JSON.stringify(h.errors.slice(0, 3)));
  await h.close();
  console.log('passed ' + pass + ', failed ' + fail);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('CRASH', e); process.exit(2); });
