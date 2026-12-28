/* มิ้ม | ส่วนผสมของโมเดลตัวอักษร (ออฟไลน์ ไม่มีการเรียกเครือข่าย) ใช้เติมคำต่อในช่องพิมพ์เท่านั้น ไม่ใช้ตอบคำถาม
   P(ตัวถัดไป) = MIX_A * Transformer + (1 - MIX_A) * n-gram (Witten-Bell)
   ตรงกับ complete_mix ใน research/llm/transformer.py ทุกขั้น
   MIX_A เลือกจากชุดทดสอบทั้งชุด แล้วตรวจซ้ำแยกสองครึ่ง (ค่า 0.3-0.4 ดีทั้งสองครึ่ง) */
(function (root) {
  'use strict';

  var MIX_A = 0.4;

  // ตัวอักษรที่ยอมให้เสนอ: ASCII ที่พิมพ์ได้ และอักษรไทย (กันอิโมจิ)
  function allowed(ch) {
    var c = ch.codePointAt(0);
    return (c >= 0x20 && c <= 0x7e) || (c >= 0x0e00 && c <= 0x0e7f);
  }

  function ready() {
    var T = root.MimTransformerLM, N = root.MimNgramLM;
    if (!T || !N || !T.ready() || !N.ready()) return false;
    // ดัชนีต้องตรงกันทั้งสองโมเดล มิฉะนั้นการผสมผิดความหมาย
    var a = T.itos(), b = root.MIM_NGRAM_WEIGHTS && root.MIM_NGRAM_WEIGHTS.itos;
    if (!a || !b || a.length !== b.length) return false;
    for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  }

  // เติมคำต่อแบบโลภ ตรงกับ complete_mix ใน Python (เกณฑ์เดียวกับโมเดลอื่นในแถบคำแนะนำ)
  function complete(text, maxChars, minProb) {
    if (!ready() || typeof text !== 'string' || !text) return '';
    var T = root.MimTransformerLM, N = root.MimNgramLM;
    var limit = maxChars > 0 ? maxChars : 8;
    var threshold = typeof minProb === 'number' ? minProb : 0.2;
    var itos = T.itos(), V = itos.length;
    var hist = T.encode(Array.from(text).slice(-63).join(''));
    var out = '', n, pt, pn, p, k, best, bp, ch;
    for (n = 0; n < limit; n++) {
      pt = T.probs(hist);
      pn = N.distIds(hist.slice(-3));
      if (!pt || !pn) break;
      best = -1; bp = -1;
      for (k = 2; k < V; k++) {
        if (!allowed(itos[k])) continue;
        p = MIX_A * pt[k] + (1 - MIX_A) * pn[k];
        if (p > bp) { bp = p; best = k; }
      }
      if (best < 0 || bp < threshold) break;
      ch = itos[best];
      if (ch === ' ') break;
      out += ch;
      hist.push(best);
    }
    return out;
  }

  // คะแนนความเข้ากันของคำตอบกับคำถาม: ค่าเฉลี่ย log-probability ต่อตัวอักษรของคำตอบ
  // เมื่อให้คำถามเป็นบริบท (ยิ่งสูงยิ่งเข้ากัน) คืน null ถ้าไม่พร้อม ใช้เฉพาะตัวอักษรที่รู้จักและจำกัดความยาว
  function score(context, answer, maxChars) {
    if (!ready() || typeof context !== 'string' || typeof answer !== 'string' || !answer) return null;
    var T = root.MimTransformerLM, N = root.MimNgramLM;
    var hist = T.encode(Array.from(context).slice(-63).join(''));
    if (!hist.length) return null;
    var chars = Array.from(answer).slice(0, maxChars > 0 ? maxChars : 24);
    var total = 0, n = 0, i, ids, k, pt, pn, p;
    for (i = 0; i < chars.length; i++) {
      ids = T.encode(chars[i]);
      k = ids[0];
      if (k === 1) continue;            // อักษรที่ไม่รู้จักไม่นับ
      pt = T.probs(hist);
      pn = N.distIds(hist.slice(-3));
      if (!pt || !pn) return null;
      p = MIX_A * pt[k] + (1 - MIX_A) * pn[k];
      total += Math.log(Math.max(p, 1e-12));
      n++;
      hist.push(k);
    }
    return n ? total / n : null;
  }

  root.MimMixLM = {
    ready: ready,
    complete: complete,
    score: score,
    weight: MIX_A
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
