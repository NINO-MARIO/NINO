/* มิ้ม | โมเดลตัวอักษรแบบนับจำนวน (Witten-Bell n-gram) ทายตัวอักษรถัดไปแบบออฟไลน์
   ใช้เติมคำต่อในช่องพิมพ์เท่านั้น ไม่ใช้ตอบคำถาม
   น้ำหนักมาจาก mim/ngramlm-weights.js (สร้างด้วย research/llm/ngramlm.py export)
   สูตรเดียวกับ WittenBell ใน research/llm/ngramlm.py:
     P(c|h) = (N(h,c) + T(h) * P(c|h')) / (N(h) + T(h)) ไล่จากบริบทสั้นไปยาว */
(function (root) {
  'use strict';

  var M = null;      // โมเดลที่โหลดแล้ว (โหลดครั้งแรกเมื่อเรียกใช้)
  var tried = false;

  // ตัวอักษรที่ยอมให้เสนอ: ASCII ที่พิมพ์ได้ และอักษรไทย (กันอิโมจิ)
  function allowed(ch) {
    var c = ch.codePointAt(0);
    return (c >= 0x20 && c <= 0x7e) || (c >= 0x0e00 && c <= 0x0e7f);
  }

  function load(W) {
    if (!W || W.format !== 1 || W.tok !== 'char-wb') return null;
    var V = W.V, order = W.order, itos = W.itos;
    if (!Array.isArray(itos) || itos.length !== V || !Array.isArray(W.tables) || W.tables.length !== order) return null;
    var stoi = new Map(), k;
    for (k = 0; k < itos.length; k++) stoi.set(itos[k], k);
    // ตารางบริบท: รหัสบริบท (ฐาน V) -> {ids, cnts, N, T}
    var tables = [];
    for (k = 0; k < order; k++) {
      var m = new Map(), rows = W.tables[k], r, j;
      for (r = 0; r < rows.length; r++) {
        var row = rows[r], n = (row.length - 1) / 2, ids = new Int32Array(n), cnts = new Float64Array(n), N = 0;
        for (j = 0; j < n; j++) { ids[j] = row[1 + 2 * j]; cnts[j] = row[2 + 2 * j]; N += cnts[j]; }
        m.set(row[0], { ids: ids, cnts: cnts, N: N, T: n });
      }
      tables.push(m);
    }
    return { V: V, order: order, itos: itos, stoi: stoi, tables: tables };
  }

  function model() {
    if (!tried && root.MIM_NGRAM_WEIGHTS) {
      tried = true;
      try { M = load(root.MIM_NGRAM_WEIGHTS); } catch (e) { M = null; }
    }
    return M;
  }

  // ดัชนีของอักษรในข้อความ (อักษรที่ไม่รู้จักเป็น <unk> ซึ่งเป็นดัชนี 1)
  function encode(m, text) {
    var out = [], chars = Array.from(text), i;
    for (i = 0; i < chars.length; i++) {
      var id = m.stoi.get(chars[i]);
      out.push(id === undefined ? 1 : id);
    }
    return out;
  }

  // การกระจายตัวอักษรถัดไปหลังประวัติ hist (รายการดัชนี) ตรงกับ WittenBell.dist ใน Python
  function distIds(m, hist) {
    var p = new Float64Array(m.V), k, i, code, ent, a, b, c;
    p.fill(1 / m.V);
    for (k = 0; k < m.order; k++) {
      if (k > hist.length) break;
      code = 0;
      for (i = hist.length - k; i < hist.length; i++) code = code * m.V + hist[i];
      ent = m.tables[k].get(code);
      if (!ent) break;
      a = ent.T / (ent.N + ent.T);
      b = 1 / (ent.N + ent.T);
      for (c = 0; c < m.V; c++) p[c] = a * p[c];
      for (i = 0; i < ent.ids.length; i++) p[ent.ids[i]] += b * ent.cnts[i];
    }
    return p;
  }

  // เติมคำต่อแบบโลภ ตรงกับ complete ใน Python
  function complete(text, maxChars, minProb) {
    var m = model();
    if (!m || typeof text !== 'string' || !text) return '';
    var limit = maxChars > 0 ? maxChars : 8;
    var threshold = typeof minProb === 'number' ? minProb : 0.2;
    var hist = encode(m, Array.from(text).slice(-(m.order - 1)).join(''));
    var out = '', n, p, k, best, bp, ch;
    for (n = 0; n < limit; n++) {
      p = distIds(m, hist.slice(-(m.order - 1)));
      best = -1; bp = -1;
      for (k = 2; k < m.V; k++) {
        if (!allowed(m.itos[k])) continue;
        if (p[k] > bp) { bp = p[k]; best = k; }
      }
      if (best < 0 || bp < threshold) break;
      ch = m.itos[best];
      if (ch === ' ') break;
      out += ch;
      hist.push(best);
    }
    return out;
  }

  // ความน่าจะเป็นของตัวอักษร nextChar หลังข้อความ text (ใช้ในเทสต์)
  function probOf(text, nextChar) {
    var m = model();
    if (!m) return null;
    var hist = encode(m, Array.from(text).slice(-(m.order - 1)).join(''));
    var target = m.stoi.get(nextChar);
    if (target === undefined) target = 1;
    return distIds(m, hist)[target];
  }

  root.MimNgramLM = {
    ready: function () { return !!model(); },
    complete: complete,
    probOf: probOf,
    distIds: function (hist) { var m = model(); return m ? distIds(m, hist) : null; },
    vocabSize: function () { var m = model(); return m ? m.V : 0; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
