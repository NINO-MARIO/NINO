/* มิ้ม | โมเดลระดับกลุ่มอักขระ (cluster) ที่เขียนเอง ทายกลุ่มถัดไปแบบออฟไลน์ (JS ล้วน ไม่มีการเรียกเครือข่าย)
   ใช้เติมคำต่อในช่องถามเท่านั้น ไม่ใช้ตอบคำถาม
   น้ำหนักจาก mim/clustlm-weights.js (สร้างด้วย research/llm/export_clust_weights.py)
   กฎการแบ่งกลุ่มเหมือน CLUSTER_RE ใน mim/engine/35-lexicon.js เพื่อให้ตรงกับตัวตัดคำของมิ้ม
   สูตรเดียวกับ research/llm/charlm.py: emb -> ต่อกัน -> tanh -> softmax */
(function (root) {
  'use strict';

  var CLUSTER_RE = /[A-Za-z0-9]+|\p{L}\p{M}*|\p{N}+|\p{M}+|[^\s]/gu;
  var M = null;
  var tried = false;

  function bytesOf(s) {
    var bin = atob(s);
    var u = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u;
  }
  function int8Of(s) { return new Int8Array(bytesOf(s).buffer); }
  function f64Of(s) { return new Float64Array(bytesOf(s).buffer); }

  // ตัวอักษรที่ยอมให้เสนอ: ASCII ที่พิมพ์ได้ และอักษรไทย (กันอิโมจิและสัญลักษณ์อื่น ตามกฎของมิ้ม)
  function allowedText(s) {
    for (const ch of s) {
      var c = ch.codePointAt(0);
      if (!((c >= 0x20 && c <= 0x7e) || (c >= 0x0e00 && c <= 0x0e7f))) return false;
    }
    return true;
  }

  function clustersOf(text) {
    return Array.from(String(text || '').matchAll(CLUSTER_RE), function (m) { return m[0]; });
  }

  function load(W) {
    if (!W || W.format !== 2 || W.tok !== 'cluster-v1') return null;
    var C = W.C, E = W.E, H = W.H, V = W.V;
    var eq = int8Of(W.emb_q), es = f64Of(W.emb_s);
    var w1q = int8Of(W.W1_q), w1s = f64Of(W.W1_s);
    var w2q = int8Of(W.W2_q), w2s = f64Of(W.W2_s);
    if (eq.length !== V * E || w1q.length !== C * E * H || w2q.length !== H * V) return null;
    var emb = new Float64Array(V * E), W1 = new Float64Array(C * E * H), W2 = new Float64Array(H * V);
    var i;
    for (i = 0; i < V * E; i++) emb[i] = eq[i] * es[i % E];
    for (i = 0; i < C * E * H; i++) W1[i] = w1q[i] * w1s[i % H];
    for (i = 0; i < H * V; i++) W2[i] = w2q[i] * w2s[i % V];
    var itos = W.itos, stoi = new Map();
    for (i = 0; i < itos.length; i++) stoi.set(itos[i], i);
    return { C: C, E: E, H: H, V: V, emb: emb, W1: W1, W2: W2,
             b1: f64Of(W.b1), b2: f64Of(W.b2), itos: itos, stoi: stoi };
  }

  function model() {
    if (!tried && root.MIM_CLUSTLM_WEIGHTS) {
      tried = true;
      try { M = load(root.MIM_CLUSTLM_WEIGHTS); } catch (e) { M = null; }
    }
    return M;
  }

  // ความน่าจะเป็นของกลุ่มถัดไปหลังบริบท ids (ตัวเลขดัชนี) ใช้ <pad>=0 เติมด้านหน้าถ้าสั้นกว่า C
  function nextProbs(m, ids) {
    var C = m.C, E = m.E, H = m.H, V = m.V;
    var ctx = new Array(C), i, c, e, j, k;
    for (c = 0; c < C; c++) {
      var pos = ids.length - C + c;
      ctx[c] = pos >= 0 ? ids[pos] : 0;
    }
    var x = new Float64Array(C * E);
    for (c = 0; c < C; c++) for (e = 0; e < E; e++) x[c * E + e] = m.emb[ctx[c] * E + e];
    var h = new Float64Array(H);
    for (j = 0; j < H; j++) {
      var s = m.b1[j];
      for (i = 0; i < C * E; i++) s += x[i] * m.W1[i * H + j];
      h[j] = Math.tanh(s);
    }
    var logits = new Float64Array(V);
    for (k = 0; k < V; k++) {
      var t = m.b2[k];
      for (j = 0; j < H; j++) t += h[j] * m.W2[j * V + k];
      logits[k] = t;
    }
    var mx = -Infinity;
    for (k = 0; k < V; k++) if (logits[k] > mx) mx = logits[k];
    var sum = 0;
    for (k = 0; k < V; k++) { logits[k] = Math.exp(logits[k] - mx); sum += logits[k]; }
    for (k = 0; k < V; k++) logits[k] /= sum;
    return logits;
  }

  function encodeUnits(m, units) {
    var ids = [];
    for (var i = 0; i < units.length; i++) {
      var id = m.stoi.get(units[i]);
      ids.push(id === undefined ? 1 : id); // <unk>
    }
    return ids;
  }

  // เติมคำต่อจากข้อความ: ทายทีละกลุ่มอักขระ จนครบจำนวนตัวอักษรหรือความมั่นใจต่ำกว่าเกณฑ์
  function complete(text, maxChars, minProb) {
    var m = model();
    if (!m || typeof text !== 'string' || !text) return '';
    var limit = maxChars > 0 ? maxChars : 8;
    var threshold = typeof minProb === 'number' ? minProb : 0.1;
    var units = clustersOf(text.slice(-64));
    var ids = encodeUnits(m, units);
    var out = '';
    var outChars = 0;
    for (var n = 0; n < limit; n++) {
      var p = nextProbs(m, ids);
      var best = -1, bp = -1;
      for (var k = 2; k < m.V; k++) {
        if (!allowedText(m.itos[k])) continue;
        if (p[k] > bp) { bp = p[k]; best = k; }
      }
      if (best < 0 || bp < threshold) break;
      var u = m.itos[best];
      var len = Array.from(u).length;
      if (outChars + len > limit) break;
      out += u;
      outChars += len;
      ids.push(best);
    }
    return out;
  }

  // ผลดิบสำหรับเทสต์: ความน่าจะเป็นของกลุ่มถัดไปที่ระบุ หลังบริบทกลุ่มของข้อความ
  function probOf(contextText, nextUnit) {
    var m = model();
    if (!m) return null;
    var ids = encodeUnits(m, clustersOf(contextText));
    var target = m.stoi.get(nextUnit);
    if (target === undefined) target = 1;
    return nextProbs(m, ids)[target];
  }

  // สำหรับเทสต์: ความน่าจะเป็นรวมของลำดับกลุ่มทั้งหมดในข้อความ (บิตรวม) ให้เทียบกับ Python
  function bitsOf(text) {
    var m = model();
    if (!m) return null;
    var units = clustersOf(text);
    var ids = [];
    var bits = 0;
    for (var i = 0; i < units.length; i++) {
      var id = m.stoi.get(units[i]);
      if (id === undefined) id = 1;
      var p = nextProbs(m, ids)[id];
      bits += -Math.log(p) / Math.LN2;
      ids.push(id);
    }
    return bits;
  }

  root.MimClustLM = {
    ready: function () { return !!model(); },
    complete: complete,
    probOf: probOf,
    bitsOf: bitsOf,
    clusters: clustersOf,
    allowedText: allowedText
  };
})(typeof window !== 'undefined' ? window : globalThis);
