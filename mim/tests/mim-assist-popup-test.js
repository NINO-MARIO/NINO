// มิ้ม | เทสต์เบราว์เซอร์: แถบช่วยพิมพ์ (แก้คำสะกดผิด, เดาคำถัดไป) และ LOG ใต้คำตอบ
// ตรวจ: แก้คำสะกดผิดหลังเว้นวรรค, เดาคำถัดไปจากคู่คำที่เคยเห็น, ปิดแล้วซ่อน,
//       คำตอบที่ไม่มีในความรู้มี LOG บอกสิ่งที่ยังขาด, ไม่มีข้อผิดพลาดของหน้า
const H = require('../../tools/test/harness.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('  FAIL: ' + n); } }

(async () => {
  console.log('== มิ้ม: แถบช่วยพิมพ์และ LOG');
  const h = await H.start();
  const P = h.page;
  await P.goto(h.base + '/index.html', { waitUntil: 'load' });
  await sleep(1500);
  await P.evaluate(() => { try { localStorage.removeItem('nino_mim_suggest_v1'); } catch (e) { /* ไม่มี */ } });
  await P.click('#mode-mim');
  await sleep(300);

  const boxVisible = () => P.evaluate(() => !document.getElementById('mim-suggest').hidden);
  const boxText = () => P.evaluate(() => document.getElementById('mim-suggest-text').textContent);
  const inputVal = () => P.evaluate(() => document.getElementById('mim-input').value);

  // ปิดอยู่เป็นค่าเริ่มต้น
  await P.fill('#mim-input', 'ความรู ');
  await sleep(120);
  ok(!(await boxVisible()), 'ค่าเริ่มต้นปิด: ไม่มีแถบช่วยพิมพ์');

  // เปิด แล้วแก้คำสะกดผิดหลังเว้นวรรค
  await P.click('#mim-suggest-toggle');
  await sleep(120);
  await P.fill('#mim-input', 'ความรู ');
  await sleep(120);
  ok(await boxVisible(), 'เปิดแล้ว: แสดงข้อเสนอ');
  ok((await boxText()) === 'สะกดเป็น: ความรู้', 'เสนอแก้ "ความรู" เป็น "ความรู้": ' + (await boxText()));
  await P.click('#mim-suggest-take');
  await sleep(120);
  ok((await inputVal()) === 'ความรู้ ', 'รับแล้วคำที่ผิดถูกแทนที่ ได้: "' + (await inputVal()) + '"');

  // เดาคำถัดไปจากคู่คำที่เคยเห็นในชุดความรู้
  const pair = await P.evaluate(() => {
    const NINO = window.NINO;
    const pack = (window.NINO_PACK_TH && window.NINO_PACK_TH.entries) || [];
    const lex = new NINO.Lexicon(NINO.BASE_WORDS);
    const nw = new NINO.NextWord();
    nw.trainLines(lex, pack.flat());
    for (const line of pack.flat()) {
      const toks = lex.segment(line).map(t => t.w);
      for (let i = 1; i < toks.length; i++) {
        const p = nw.predict(toks[i - 1], 1);
        if (p.length && p[0] === toks[i]) return { a: toks[i - 1], b: toks[i] };
      }
    }
    return null;
  });
  ok(pair !== null, 'มีคู่คำในชุดความรู้ให้ทดสอบ');
  if (pair) {
    await P.fill('#mim-input', pair.a + ' ');
    await sleep(120);
    ok((await boxText()) === 'ต่อด้วย: ' + pair.b, 'เดาคำถัดไปเป็น "' + pair.b + '": ' + (await boxText()));
    await P.click('#mim-suggest-take');
    await sleep(120);
    ok((await inputVal()) === pair.a + ' ' + pair.b + ' ', 'รับคำถัดไปแล้วต่อท้ายได้');
  }

  // ปิดแล้วซ่อน
  await P.fill('#mim-input', '');
  await P.click('#mim-suggest-toggle');
  await sleep(120);
  await P.fill('#mim-input', 'ความรู ');
  await sleep(120);
  ok(!(await boxVisible()), 'ปิดแล้วซ่อนแถบ');
  await P.click('#mim-suggest-toggle');
  await sleep(120);
  await P.fill('#mim-input', '');

  // LOG ใต้คำตอบที่ความรู้ไม่มี
  await P.click('#mim-enable');
  await sleep(200);
  await P.fill('#mim-input', 'ซองแซงแฟงห่าง ตรวจสอบไม่ได้');
  await P.click('#mim-send');
  // รอให้คำตอบจบ (กล่องกำลังคิดถูกแทนด้วยคำตอบ) แทนการรอเวลาตายตัว
  await P.waitForFunction(() => !document.querySelector('#mim-msgs .mim-live'), null, { timeout: 5000 });
  await sleep(200);
  const logInfo = await P.evaluate(() => {
    const bubbles = document.querySelectorAll('#mim-msgs .mim-bub-nino');
    const last = bubbles[bubbles.length - 1];
    if (!last) return null;
    const d = last.querySelector('details.mim-log');
    if (!d) return { has: false };
    return { has: true, sum: d.querySelector('summary').textContent, items: [...d.querySelectorAll('li')].map(li => li.textContent) };
  });
  ok(logInfo && logInfo.has, 'คำตอบมี LOG ใต้ฟอง');
  ok(logInfo && /^LOG: ระบบยังขาดอะไร \(\d+\)$/.test(logInfo.sum), 'สรุป LOG ขึ้นต้นถูกต้อง: ' + (logInfo && logInfo.sum));
  ok(logInfo && logInfo.items && logInfo.items.some(t => t.indexOf('ยังไม่รู้จักคำ') === 0), 'LOG บอกคำที่ยังไม่รู้จัก: ' + JSON.stringify(logInfo && logInfo.items));
  ok(h.errors.length === 0, 'ไม่มีข้อผิดพลาดของหน้า: ' + JSON.stringify(h.errors.slice(0, 3)));

  await h.close();
  console.log('passed ' + pass + ', failed ' + fail);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('CRASH', e); process.exit(2); });
