/* การเรียกความจำเชิงสัมพันธ์ (ฟังก์ชันล้วน ไม่เก็บสถานะเพิ่ม): ใช้ความจำเหตุการณ์ที่มีอยู่แล้วเป็น hyperedge
   - เหตุการณ์หนึ่งรายการ = hyperedge ที่เชื่อมคำสำคัญทั้งหมดในข้อความของมันเข้าด้วยกัน
   - ฮ็อป 1: เหตุการณ์ที่ครอบคลุมคำค้นอย่างน้อยครึ่งหนึ่ง
   - ฮ็อป 2: เหตุการณ์ที่ร่วมคำสำคัญกับเหตุการณ์ฮ็อป 1 อย่างน้อย 4 หน่วย (กันสัญญาณรบกวน)
   ไม่มีการเรียกโมเดลเพิ่ม และไม่เก็บกราฟแยก จึงไม่ต้องมีการซิงก์ใหม่ */
(function () {
  'use strict';
  var STOP = new Set(['และ', 'หรือ', 'ที่', 'ใน', 'ของ', 'เป็น', 'มี', 'ได้', 'ไม่', 'จะ', 'ก็', 'แล้ว', 'ให้', 'ว่า', 'กับ', 'การ', 'ความ',
    'the', 'a', 'an', 'is', 'are', 'to', 'of', 'in', 'on', 'and', 'or', 'it', 'this', 'that']);
  var THAI_RUN = /[฀-๿]+|[a-z0-9]+/g;

  /* ภาษาไทยไม่มีช่องว่างคั่นคำ จึงแตกเป็นกลุ่มอักษร 3 ตัว (trigram) ส่วนภาษาอังกฤษ/ตัวเลขแยกเป็นคำ */
  function keywords(text) {
    var out = new Set();
    var parts = String(text || '').toLowerCase().match(THAI_RUN) || [];
    parts.forEach(function (p) {
      if (/^[฀-๿]/.test(p)) {
        for (var i = 0; i + 3 <= p.length; i++) {
          var g = p.slice(i, i + 3);
          if (!STOP.has(g))
            out.add(g);
        }
      }
      else if (p.length >= 2 && !STOP.has(p)) {
        out.add(p);
      }
    });
    return out;
  }

  function overlap(a, b) {
    var n = 0;
    a.forEach(function (x) { if (b.has(x)) n++; });
    return n;
  }

  /* episodes: [{id, text, importance}] ; คืน [{ep, score, hops}] เรียงคะแนนมาก->น้อย ไม่เกิน k */
  function recall(episodes, query, opts) {
    var k = (opts && opts.k) || 3;
    var qK = keywords(query);
    if (!qK.size || !episodes || !episodes.length)
      return [];
    var items = episodes.map(function (ep) { return { ep: ep, kw: keywords(ep.text) }; });
    var hop1 = [], frontier = new Set(qK);
    items.forEach(function (x) {
      var o = overlap(x.kw, qK);
      if (o > 0 && o / qK.size >= 0.5) {
        hop1.push({ ep: x.ep, score: o / Math.sqrt(x.kw.size || 1), hops: 1 });
        x.kw.forEach(function (w) { frontier.add(w); });
      }
    });
    var reached = new Set(hop1.map(function (h) { return h.ep; }));
    var hop2 = [];
    items.forEach(function (x) {
      if (reached.has(x.ep))
        return;
      var o = overlap(x.kw, frontier);
      if (o >= 4)
        hop2.push({ ep: x.ep, score: 0.5 * o / Math.sqrt(x.kw.size || 1), hops: 2 });
    });
    return hop1.concat(hop2)
      .map(function (h) { h.score *= (Number(h.ep.importance) || 1); return h; })
      .sort(function (a, b) { return b.score - a.score; })
      .slice(0, k);
  }

  window.ninoAssoc = { keywords: keywords, recall: recall };
})();
