/* ตัวกรองบันทึกความคิด (ฟังก์ชันล้วน ไม่เรียกโมเดล): ตรวจบันทึกคิดก่อนส่งให้ตอบ แล้วแสดงธงเตือนใน LOGS คิด ไม่ขึ้นบนหน้าแชท
   ที่มาของกฎ: ระบบสังเกตการณ์ (ObservationEngine) ของโค้ดเก่า เอามาเฉพาะกฎที่ตรวจได้จากข้อความจริง */
(function () {
  'use strict';
  var RULES = [
    { code: 'code', level: 'warn', test: /<\s*script|<\/script|function\s*\(|console\.log|document\.|=>\s*\{/i, msg: 'มีโค้ดปนอยู่ในความคิด อาจเตรียมตอบเป็นโค้ด' },
    { code: 'fence', level: 'warn', test: /```/, msg: 'มีเครื่องหมาย code fence ในความคิด' },
    { code: 'html', level: 'info', test: /<\/?[a-z][a-z0-9]*[\s>\/]/i, msg: 'มีแท็ก HTML ในความคิด' },
    { code: 'img-md', level: 'info', test: /!\[[^\]]*\]\([^)]*\)/, msg: 'มีรูปแบบรูปภาพ markdown ในความคิด' }
  ];

  function countOf(re, s) {
    var m = s.match(new RegExp(re.source, 'g'));
    return m ? m.length : 0;
  }

  function analyze(text) {
    var t = String(text == null ? '' : text);
    if (!t.trim())
      return [{ code: 'empty', level: 'info', msg: 'ไม่มีบันทึกความคิด' }];
    var out = [];
    RULES.forEach(function (r) {
      if (r.test.test(t))
        out.push({ code: r.code, level: r.level, msg: r.msg });
    });
    if (!/^\s*ส่ง:/m.test(t))
      out.push({ code: 'no-decision', level: 'warn', msg: 'ไม่มีบรรทัด "ส่ง:" ท้ายบันทึก อาจถูกตัดกลางคัน' });
    if (t.trim().length < 60)
      out.push({ code: 'short', level: 'info', msg: 'บันทึกสั้นผิดปกติ' });
    if (countOf(/อาจจะ|บางที|ไม่แน่ใจ|สงสัย/, t) >= 6)
      out.push({ code: 'hedging', level: 'info', msg: 'ลังเลซ้ำมาก อาจวนอยู่กับทางเลือกเดิม' });
    if (countOf(/ผู้ใช้ถามว่า|ตามที่ผู้ใช้บอก/, t) >= 3)
      out.push({ code: 'echo', level: 'info', msg: 'อ้างคำถามผู้ใช้ซ้ำหลายครั้ง' });
    var seen = {}, dup = 0;
    t.split('\n').forEach(function (ln) {
      var k = ln.trim();
      if (k.length < 20)
        return;
      seen[k] = (seen[k] || 0) + 1;
    });
    Object.keys(seen).forEach(function (k) {
      if (seen[k] >= 3)
        dup++;
    });
    if (dup)
      out.push({ code: 'repeat', level: 'warn', msg: 'มี ' + dup + ' บรรทัดซ้ำตั้งแต่ 3 ครั้งขึ้นไป' });
    return out;
  }

  window.ninoThoughtFilter = { analyze: analyze };
})();
