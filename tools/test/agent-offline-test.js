// Browser test: เอเจนต์ขั้นที่ 2 ส่วนออฟไลน์ (js/agent-offline.js) ในเบราว์เซอร์จริง 390 px
// ตรวจ: เครื่องคิดเลขไม่ใช้ eval และปฏิเสธค่าที่ไม่ถูกต้อง, ร้อยละและรากที่สอง, วันที่ (ไทยและอังกฤษ),
// แปลงหน่วยและอุณหภูมิ, การเลือกเครื่องมือออฟไลน์, และไม่มีการเรียกเครือข่ายจากโมดูลนี้
const { start } = require('./harness');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('  FAIL: ' + n); } }

(async () => {
  console.log('== เอเจนต์ออฟไลน์ (เครื่องคิดเลข วันที่ แปลงหน่วย) บนมือถือ 390 px');
  const h = await start();
  const P = h.page;
  const netCalls = [];
  await P.goto(h.base + '/index.html', { waitUntil: 'load' });
  await sleep(1500);
  // ดักเครือข่ายหลังหน้าโหลดเสร็จ เพื่อดูเฉพาะที่โมดูลนี้ทำ (CDN ของหน้าเองไม่นับ)
  await h.ctx.route(u => !u.href.startsWith(h.base) && !/^(data|blob):/.test(u.href), r => { netCalls.push(r.request().url()); r.abort(); });

  ok(await P.evaluate(() => !!window.ninoAgentOffline), 'โมดูลออฟไลน์โหลดในหน้า');
  const r = await P.evaluate(() => {
    const A = window.ninoAgentOffline;
    return {
      add: A.calculate('2+3*4'), paren: A.calculate('(2+3)*4'), pow: A.calculate('2^10'),
      divZero: A.calculate('10/0'), junk: A.calculate('alert(1)'), letters: A.calculate('abc'),
      pct: A.findSums('15% ของ 2400').map(x => x.value), thaiAdd: A.findSums('12 บวก 30').map(x => x.value),
      unit: A.unitFacts('1 ไร่ เป็น ตารางวา'), temp: A.unitFacts('100 c เป็น f'),
      planCalc: A.planOffline('2+3 เท่าไร'), planTime: A.planOffline('วันนี้วันอะไร'), planNone: A.planOffline('อัตราแลกเปลี่ยนวันนี้'),
      date: (A.dateIn('25 ธันวาคม 2026') || {}).getFullYear && A.dateIn('25 ธันวาคม 2026').getMonth(),
      dateDay: A.dateIn('25 ธันวาคม 2026') && A.dateIn('25 ธันวาคม 2026').getDate(),
      timeFacts: A.timeFacts('วันนี้วันอะไร').length,
      noEval: /\beval\s*\x28|new Function/.test(String(A.calculate))
    };
  });
  ok(r.add === 14 && r.paren === 20 && r.pow === 1024, 'คำนวณ +, วงเล็บ, ยกกำลัง ถูกต้อง');
  ok(r.divZero === null && r.junk === null && r.letters === null, 'ปฏิเสธหารศูนย์ โค้ดแปลกปลอม และตัวอักษร');
  ok(r.pct[0] === 360, 'ร้อยละ 15% ของ 2400 = 360');
  ok(r.thaiAdd[0] === 42, 'คำไทย "บวก" ใช้ได้');
  ok(r.unit[0] === '1 ไร่ = 400 ตารางวา (exact conversion).', 'แปลงหน่วยพื้นที่: ' + r.unit[0]);
  ok(r.temp[0] === '100 c = 212 f (exact conversion).', 'แปลงอุณหภูมิ C เป็น F: ' + r.temp[0]);
  ok(JSON.stringify(r.planCalc) === '["calc"]' && JSON.stringify(r.planTime) === '["time"]', 'เลือกเครื่องมือตามคำถาม');
  ok(r.planNone.length === 0, 'คำถามเรื่องอัตราแลกเปลี่ยนไม่ใช่เครื่องมือออฟไลน์');
  ok(r.date === 11 && r.dateDay === 25, 'วันที่ 25 ธันวาคม 2026 อ่านได้ถูก');
  ok(r.timeFacts >= 1, 'ข้อเท็จจริงเวลามีอย่างน้อยหนึ่งรายการ');
  ok(r.noEval === false, 'เครื่องคิดเลขไม่ใช้ eval');
  ok(netCalls.length === 0, 'โมดูลนี้ไม่ยิงเครือข่ายระหว่างทดสอบ: ' + JSON.stringify(netCalls.slice(0, 3)));

  await P.evaluate(() => window.ninoAgentOffline.offlineFacts('2+3 เท่าไร และ 1 ไร่ เป็น ตารางวา วันนี้วันอะไร'));
  await sleep(200);
  await h.close();

  console.log('agent-offline: ' + pass + '/' + (pass + fail) + ' passed, ' + fail + ' failed (ต้องผ่านทั้งหมด)');
  if (fail) process.exit(1);
})().catch(e => { console.log('CRASH', e.stack); process.exit(2); });
