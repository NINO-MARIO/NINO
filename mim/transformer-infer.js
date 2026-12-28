/* มิ้ม | Transformer ตัวอักษรใน JS (ออฟไลน์ ไม่มีการเรียกเครือข่าย)
   ใช้ประกอบส่วนผสมกับ n-gram ในการเติมคำต่อเท่านั้น (mim/mixlm-infer.js) ไม่ใช้ตอบคำถาม
   น้ำหนักมาจาก mim/transformer-weights.js (สร้างด้วย research/llm/transformer.py export)
   สูตรตรงกับ research/llm/transformer.py และ research/llm/autodiff.py ทุกขั้น:
     embedding + ตำแหน่ง -> (layernorm -> attention แบบ causal หลายหัว -> ตกค้าง)
       -> (layernorm -> MLP gelu -> ตกค้าง) x LAYERS -> layernorm -> ผูก embedding -> softmax */
(function (root) {
  'use strict';

  var M = null;      // โมเดลที่โหลดแล้ว (โหลดครั้งแรกเมื่อเรียกใช้)
  var tried = false;
  var EPS = 1e-5;    // ค่าเดียวกับ layernorm ใน autodiff.py

  function bytesOf(s) {
    var bin = atob(s);
    var u = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u;
  }

  // คืนตารางน้ำหนักแบบ float64 เรียงแถวต่อแถว: 2 มิติ = int8 คูณสเกลรายคอลัมน์ (เหมือน dequantized_model ใน Python)
  function tensorOf(spec) {
    var shape = spec.shape, data;
    if (spec.q) {
      var rows = shape[0], cols = shape[1];
      var q = new Int8Array(bytesOf(spec.q).buffer);
      var s = new Float64Array(bytesOf(spec.s).buffer);
      if (q.length !== rows * cols || s.length !== cols) throw new Error('ขนาดน้ำหนักไม่ตรง');
      data = new Float64Array(rows * cols);
      for (var r = 0; r < rows; r++) {
        for (var c = 0; c < cols; c++) data[r * cols + c] = q[r * cols + c] * s[c];
      }
    } else {
      data = new Float64Array(bytesOf(spec.f).buffer);
      if (data.length !== shape[0]) throw new Error('ขนาดเวกเตอร์ไม่ตรง');
    }
    return { shape: shape, data: data };
  }

  function load(W) {
    if (!W || W.format !== 1 || !W.tensors || !Array.isArray(W.itos) || W.itos.length !== W.V) return null;
    var T = {}, name;
    for (name in W.tensors) {
      if (Object.prototype.hasOwnProperty.call(W.tensors, name)) T[name] = tensorOf(W.tensors[name]);
    }
    var stoi = new Map(), k;
    for (k = 0; k < W.itos.length; k++) stoi.set(W.itos[k], k);
    return { CTX: W.CTX, D: W.D, H: W.H, LAYERS: W.LAYERS, FF: W.FF, V: W.V, itos: W.itos, stoi: stoi, T: T };
  }

  function model() {
    if (!tried && root.MIM_TRANSFORMER_WEIGHTS) {
      tried = true;
      try { M = load(root.MIM_TRANSFORMER_WEIGHTS); } catch (e) { M = null; }
    }
    return M;
  }

  // โมเดลใหญ่ (ไม่บังคับ) โหลดจาก MIM_TRANSFORMER_BIG_WEIGHTS ถ้าไม่มีหรือคำศัพท์ไม่ตรงจะไม่ใช้
  var bigM = null, bigTried = false, bigOK = null;
  function bigModel() {
    if (!bigTried && root.MIM_TRANSFORMER_BIG_WEIGHTS) {
      bigTried = true;
      try { bigM = load(root.MIM_TRANSFORMER_BIG_WEIGHTS); } catch (e) { bigM = null; }
    }
    return bigM;
  }
  function sameVocab(a, b) {
    if (a.V !== b.V || a.itos.length !== b.itos.length) return false;
    for (var i = 0; i < a.itos.length; i++) if (a.itos[i] !== b.itos[i]) return false;
    return true;
  }
  // ส่วนผสม p = w*p_ใหญ่ + (1-w)*p_เดิม (เชิงความน่าจะเป็น ตรงกับ research/llm/ensemble.py)
  // ใช้บริบทเท่าที่โมเดลเดิมใช้ (m.CTX) ให้ตรงกับการวัดใน Python และลดการคำนวณบนมือถือ
  function mixed(m, hist, w) {
    var h = hist.slice(-m.CTX);
    var p = probs(m, h);
    var b = bigModel();
    if (!p || !b) return p;
    if (bigOK === null) bigOK = sameVocab(b, m);
    if (!bigOK) return p;
    var q = probs(b, h);
    if (!q) return p;
    var out = new Float64Array(p.length);
    for (var t = 0; t < p.length; t++) out[t] = w * q[t] + (1 - w) * p[t];
    return out;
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

  // x (L x D) @ W (D x O) -> (L x O)  ทั้งคู่เก็บแบบแถวต่อแถว
  function matmul(x, L, Din, W, Dout) {
    var out = new Float64Array(L * Dout), i, k, j, xv;
    for (i = 0; i < L; i++) {
      for (k = 0; k < Din; k++) {
        xv = x[i * Din + k];
        if (xv === 0) continue;
        for (j = 0; j < Dout; j++) out[i * Dout + j] += xv * W[k * Dout + j];
      }
    }
    return out;
  }

  // layernorm ต่อแถว (ค่าเฉลี่ยและความแปรปรวนต่อตำแหน่ง) ตรงกับ autodiff.layernorm
  function layernorm(x, L, D, g, b) {
    var out = new Float64Array(L * D), i, j, mean, v, inv;
    for (i = 0; i < L; i++) {
      mean = 0;
      for (j = 0; j < D; j++) mean += x[i * D + j];
      mean /= D;
      v = 0;
      for (j = 0; j < D; j++) { var d = x[i * D + j] - mean; v += d * d; }
      v /= D;
      inv = Math.pow(v + EPS, -0.5);
      for (j = 0; j < D; j++) out[i * D + j] = (x[i * D + j] - mean) * inv * g[j] + b[j];
    }
    return out;
  }

  // gelu แบบ tanh ตรงกับ autodiff.gelu
  function gelu(x) {
    var c = Math.sqrt(2 / Math.PI);
    return x * 0.5 * (Math.tanh(c * (x + x * x * x * 0.044715)) + 1);
  }

  function addInto(a, b) { for (var i = 0; i < a.length; i++) a[i] += b[i]; return a; }

  // การกระจายตัวอักษรถัดไปหลังประวัติ hist (รายการดัชนี) ใช้บริบทไม่เกิน CTX ตัวสุดท้าย
  // ชั้นสุดท้ายคำนวณเฉพาะตำแหน่งสุดท้ายที่ใช้ทำนาย (ผลเท่าเดิม ลดงานประมาณหนึ่งในสาม)
  function probs(m, hist) {
    var D = m.D, H = m.H, dh = D / H, FF = m.FF, V = m.V, T = m.T;
    var h = hist.slice(-m.CTX), L = h.length;
    if (L === 0) return null;
    var E = T.E.data, P = T.P.data, i, j, hh, d, t;
    var x = new Float64Array(L * D);
    for (i = 0; i < L; i++) {
      for (j = 0; j < D; j++) x[i * D + j] = E[h[i] * D + j] + P[i * D + j];
    }
    var scale = 1 / Math.sqrt(dh);
    var sc = new Float64Array(L);
    for (var l = 0; l < m.LAYERS; l++) {
      var pre = 'l' + l + '_';
      var qs = (l === m.LAYERS - 1) ? L - 1 : 0;   // ตำแหน่ง query ที่ต้องคำนวณในชั้นนี้
      var nq = L - qs;
      var hn = layernorm(x, L, D, T[pre + 'g1'].data, T[pre + 'c1'].data);
      var k = matmul(hn, L, D, T[pre + 'Wk'].data, D);
      var v = matmul(hn, L, D, T[pre + 'Wv'].data, D);
      var q = matmul(hn.subarray(qs * D), nq, D, T[pre + 'Wq'].data, D);
      var o = new Float64Array(nq * D);
      for (hh = 0; hh < H; hh++) {
        var off = hh * dh;
        for (i = qs; i < L; i++) {
          // คะแนนเฉพาะ j <= i (causal) ตำแหน่งอนาคตได้น้ำหนัก 0 เหมือนการบวก -1e9 ใน Python
          var mx = -Infinity, ii = i - qs;
          for (j = 0; j <= i; j++) {
            var s = 0;
            for (d = 0; d < dh; d++) s += q[ii * D + off + d] * k[j * D + off + d];
            sc[j] = s * scale;
            if (sc[j] > mx) mx = sc[j];
          }
          var z = 0;
          for (j = 0; j <= i; j++) { sc[j] = Math.exp(sc[j] - mx); z += sc[j]; }
          for (j = 0; j <= i; j++) {
            var w = sc[j] / z;
            for (d = 0; d < dh; d++) o[ii * D + off + d] += w * v[j * D + off + d];
          }
        }
      }
      var xq = x.subarray(qs * D);      // มุมมองของแถว query ใน x (แก้ทับในที่เดิม)
      addInto(xq, matmul(o, nq, D, T[pre + 'Wo'].data, D));
      var h2 = layernorm(xq, nq, D, T[pre + 'g2'].data, T[pre + 'c2'].data);
      var mm = matmul(h2, nq, D, T[pre + 'W1'].data, FF);
      var b1 = T[pre + 'b1'].data, b2 = T[pre + 'b2'].data;
      for (i = 0; i < nq; i++) for (j = 0; j < FF; j++) mm[i * FF + j] = gelu(mm[i * FF + j] + b1[j]);
      var m2 = matmul(mm, nq, FF, T[pre + 'W2'].data, D);
      for (i = 0; i < nq; i++) for (j = 0; j < D; j++) xq[i * D + j] += m2[i * D + j] + b2[j];
    }
    // เฉพาะตำแหน่งสุดท้ายที่ต้องใช้ทำนาย
    var hf = layernorm(x.subarray((L - 1) * D), 1, D, T.gf.data, T.bf.data);
    var logits = new Float64Array(V), mx2 = -Infinity;
    for (t = 0; t < V; t++) {
      var acc = 0;
      for (d = 0; d < D; d++) acc += hf[d] * E[t * D + d];
      logits[t] = acc;
      if (acc > mx2) mx2 = acc;
    }
    var sum = 0;
    for (t = 0; t < V; t++) { logits[t] = Math.exp(logits[t] - mx2); sum += logits[t]; }
    for (t = 0; t < V; t++) logits[t] /= sum;
    return logits;
  }

  root.MimTransformerLM = {
    ready: function () { return !!model(); },
    encode: function (text) { var m = model(); return m ? encode(m, text) : null; },
    probs: function (hist) { var m = model(); return m ? probs(m, hist) : null; },
    // โมเดลใหญ่และส่วนผสม: ใช้เฉพาะเมื่อโหลดได้และคำศัพท์ตรงกันกับโมเดลเดิม
    bigReady: function () { var m = model(); return !!(m && bigModel() && (bigOK === null ? (bigOK = sameVocab(bigM, m)) : bigOK)); },
    bigProbs: function (hist) { var b = bigModel(); return b ? probs(b, hist) : null; },
    mixProbs: function (hist, w) {
      var m = model();
      if (!m || !this.bigReady()) return null;
      return mixed(m, hist, w === undefined ? 0.5 : w);
    },
    itos: function () { var m = model(); return m ? m.itos : null; },
    vocabSize: function () { var m = model(); return m ? m.V : 0; },
    // สุ่มตัวอักษรถัดไปทีละตัวจากการกระจายของโมเดล หลังข้อความ prompt (ผู้เรียกวนด้วย for...of)
    // temp ต่ำ = ระมัดระวังขึ้น; rand ให้ผลซ้ำได้เมื่อส่งตัวสุ่มที่กำหนดค่าเริ่มต้นได้
    // จบเมื่อครบ maxChars, ขึ้นบรรทัดใหม่, หรือได้ <pad>/<unk>
    // opts.word (ไม่บังคับ): {ok(ch), push(ch)} ตัวตรวจระหว่างสุ่ม ตัวอักษรที่ตรวจไม่ผ่านถูกตัดออกก่อนสุ่ม
    //   (สับเปลี่ยนไปตัวที่โมเดลให้รองลงมา) ส่วนนี้ไม่แตะค่าของโมเดล
    // opts.stats (ไม่บังคับ): {conf: [], swaps: 0} เก็บความน่าจะเป็นของตัวที่เลือก (ก่อนตัดตัวตรวจ)
    //   และจำนวนครั้งที่ตัวที่โมเดลชอบที่สุดถูกตัดทิ้ง
    sample: function* (prompt, opts) {
      var m = model();
      if (!m) return;
      opts = opts || {};
      var maxChars = opts.maxChars || 80, temp = opts.temp || 0.8, rnd = opts.rand || Math.random;
      var word = opts.word || null, stats = opts.stats || null;
      var hist = encode(m, String(prompt || ''));
      var nl = m.stoi.get('\n');
      if (!hist.length) hist = [nl === undefined ? 2 : nl];
      for (var n = 0; n < maxChars; n++) {
        var p = opts.mixBig ? mixed(m, hist, opts.mixW === undefined ? 0.5 : opts.mixW) : probs(m, hist);
        if (!p) return;
        var q = new Float64Array(p.length), z = 0, t, k, top = -1, topP = -1, ch0;
        for (t = 0; t < p.length; t++) {
          if (p[t] > topP) { topP = p[t]; top = t; }
          ch0 = m.itos[t];
          // ดัชนี 0 และ 1 เป็นโทเค็นพิเศษ และบรรทัดใหม่ไม่ใช้ระหว่างร่าง
          var okc = t > 1 && ch0 !== '\n' && (!word || word.ok(ch0));
          q[t] = okc ? Math.pow(p[t], 1 / temp) : 0;
          z += q[t];
        }
        if (z <= 0) return;
        var u = rnd() * z, acc = 0;
        for (k = 0; k < q.length - 1; k++) { acc += q[k]; if (u < acc) break; }
        if (q[k] === 0) { for (k = q.length - 1; k > 1 && q[k] === 0; k--) {} }
        var ch = m.itos[k];
        if (stats) { stats.conf.push(p[k]); if (k !== top) stats.swaps++; }
        if (word) word.push(ch);
        hist.push(k);
        yield ch;
      }
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
