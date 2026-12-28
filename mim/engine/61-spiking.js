/* มิ้ม | 61-spiking: สมองเข็มแบบ LIF บนกราฟเชื่อมโยง เรียนจากรางวัลและการลงโทษ
 * แนวคิดจากงานวิจัยสมองแมลงวันทั้งตัว (connectome + leaky integrate-and-fire + dopamine)
 *   - เซลล์: leaky integrate-and-fire ค่าพารามิเตอร์เป็นของเราเอง ไม่ได้คัดลอกจาก model.py
 *   - อินพุต: โทเคนของคำถาม กระตุ้นเซลล์อินพุตที่ผูกกับโทเคนนั้น
 *   - เอาต์พุต: เซลล์ต่อหนึ่งคำตอบ (คีย์ของความรู้) ตัดสินจากจำนวนสไปก์สูงสุด เสมอให้คีย์ที่เรียงก่อน
 *   - การเรียน (ตามผลวิจัย KC->MBON): ลงโทษลดน้ำหนักเส้นที่มีสไปก์ก่อนหน้า รางวัลเพิ่มน้ำหนัก
 *     ลงโทษหลังรางวัลย้อนกลับได้ (reversible) และน้ำหนักถูกจำกัดช่วง [0, WMAX]
 *   - ไม่สุ่ม: ผลกำหนดได้จากสถานะเดิมเสมอ
 * เชื่อมกับเส้นทางตอบเฉพาะการจัดลำดับตัวเลือกทางเลือก และฟีดแบคต้องผูกกับคำตอบที่แสดง ส่วนการตอบคำถามเรื่องความคิดเท่านั้น
 */
(function (root) {
  'use strict';
  const NINO = root.NINO || (root.NINO = {});
  const KEY = 'nino_mim_spiking_v1';
  const DT = 1, TAU = 20, THR = 1.0, RESET = 0.0, REFRAC = 2, STEPS = 20;
  const ETA = 0.2, WMAX = 2.0, EDGES_MAX = 4000, THOUGHT_MAX = 10;

  let mem = null;
  function fresh() { return { w: {}, out: [], lastTokens: [], lastOut: null, lastCounts: {}, thoughts: [], observationSeq: 0, observations: [] }; }
  function load() {
    try {
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem(KEY);
        if (raw) { const s = JSON.parse(raw); if (s && typeof s === 'object' && s.w) return Object.assign(fresh(), s); }
        return fresh();
      }
    } catch (e) { /* ใช้หน่วยความจำชั่วคราว */ }
    return mem || fresh();
  }
  function save(s) {
    try { if (typeof localStorage !== 'undefined') { localStorage.setItem(KEY, JSON.stringify(s)); return; } } catch (e) { /* ตกไปหน่วยความจำชั่วคราว */ }
    mem = s;
  }

  // ทำให้ปุ่มเชื่อมเป็นสตริงคงที่ เพื่อให้ผลกำหนดได้
  function edgeKey(a, b) { return a + '>' + b; }

  // ส่งอินพุตผ่านเครือข่าย: เซลล์อินพุตยิงเป็นพัลส์ทุกสองขั้นเวลา แล้วคืนจำนวนสไปก์ของเอาต์พุต
  function simulate(s, tokens, outs) {
    const counts = {}, v = {}, refr = {};
    for (const o of outs) { v[o] = 0; refr[o] = 0; counts[o] = 0; }
    for (let step = 0; step < STEPS; step++) {
      const pulse = step % 2 === 0;
      const cur = {};
      if (pulse) {
        for (const t of tokens) {
          for (const o of outs) {
            const w = s.w[edgeKey(t, o)];
            if (w) cur[o] = (cur[o] || 0) + w;
          }
        }
      }
      for (const o of outs) {
        if (refr[o] > 0) { refr[o] -= DT; continue; }
        v[o] += DT * (-v[o] / TAU) + (cur[o] || 0);
        if (v[o] >= THR) { v[o] = RESET; refr[o] = REFRAC; counts[o]++; }
      }
    }
    return { counts: counts };
  }

  // ตัดสินจากอินพุต: คืนรายการเอาต์พุตเรียงตามจำนวนสไปก์ และเก็บความคิด
  function present(tokens, question) {
    const s = load();
    const toks = (tokens || []).filter(function (t) { return typeof t === 'string' && t.length > 0; }).slice(0, 32);
    const outs = s.out.slice();
    s.lastTokens = toks;
    s.observationSeq = (Number(s.observationSeq) || 0) + 1;
    const observationId = 'mim-spike-' + Date.now().toString(36) + '-' + s.observationSeq.toString(36);
    s.observations = Array.isArray(s.observations) ? s.observations : [];
    s.observations.push({ id: observationId, tokens: toks, answerKey: null });
    s.observations = s.observations.slice(-50);
    let ranked = [], top = null, spikes = 0;
    if (toks.length && outs.length) {
      const r = simulate(s, toks, outs);
      ranked = outs.slice().sort(function (a, b) {
        return (r.counts[b] - r.counts[a]) || (a < b ? -1 : a > b ? 1 : 0);
      }).map(function (o) { return { out: o, spikes: r.counts[o] }; });
      top = ranked[0].spikes > 0 ? ranked[0].out : null;
      spikes = ranked[0].spikes;
    }
    s.lastOut = top;
    s.thoughts.push({ q: String(question || '').slice(0, 80), top: top, spikes: spikes });
    s.thoughts = s.thoughts.slice(-THOUGHT_MAX);
    save(s);
    return { ranked: ranked, top: top, observationId: observationId };
  }

  // สอนหรือลงโทษตามผลการตัดสินล่าสุด: reward = true รางวัล, false ลงโทษ
  function feedback(answerKey, reward, observationId) {
    if (!answerKey || !observationId) return false;
    const s = load();
    s.observations = Array.isArray(s.observations) ? s.observations : [];
    const i = s.observations.findIndex(function (o) { return o && o.id === observationId; });
    if (i < 0) return false;
    const observation = s.observations[i];
    if (!observation.answerKey || observation.answerKey !== String(answerKey)) return false;
    s.observations.splice(i, 1);
    const sign = reward ? 1 : -1;
    const o = String(answerKey);
    if (s.out.indexOf(o) < 0) s.out.push(o);
    for (const t of observation.tokens) {
      const k = edgeKey(t, o);
      const cur = s.w[k] || 0;
      const next = Math.max(0, Math.min(WMAX, cur + sign * ETA));
      if (next > 0) s.w[k] = next; else delete s.w[k];
    }
    const keys = Object.keys(s.w);
    if (keys.length > EDGES_MAX) {
      keys.sort(function (a, b) { return s.w[a] - s.w[b] || (a < b ? -1 : 1); });
      for (let j = 0; j < keys.length - EDGES_MAX; j++) delete s.w[keys[j]];
    }
    save(s);
    return true;
  }

  // คำตอบของเรื่อง "สมองคิดถึงอะไร" จากการตัดสินล่าสุดเท่านั้น
  function thoughtReply(c) {
    if (!/สมอง.*(คิด|ทำอะไร|สังเกต)|(คิด|ทำอะไร).*สมอง/.test(c)) return null;
    const s = load();
    const last = s.thoughts[s.thoughts.length - 1];
    if (!last) return { id: 'spiking', text: 'สมองยังไม่ได้คิดอะไรค่ะ ยังไม่มีคำถามให้ประมวลผล' };
    if (!last.top) return { id: 'spiking', text: 'ล่าสุด (คำถาม: ' + last.q + ') ไม่มีเซลล์ใดยิงถึงเกณฑ์ค่ะ' };
    return { id: 'spiking', text: 'ล่าสุด คำถาม: ' + last.q + ' | เซลล์ที่ยิงมากที่สุด: ' + last.top + ' (' + last.spikes + ' สไปก์)' };
  }

  // Segment Thai text as graphemes before building bigrams: never split a base
  // character from its vowel/tone marks or split UTF-16 surrogate pairs.
  function graphemesOf(text) {
    const s = String(text || '').replace(/\s+/g, '');
    if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
      try {
        const segmenter = new Intl.Segmenter('th', { granularity: 'grapheme' });
        return Array.from(segmenter.segment(s), function (part) { return part.segment; });
      } catch (_) { /* use the conservative fallback below */ }
    }
    const out = [];
    for (const ch of Array.from(s)) {
      const code = ch.codePointAt(0);
      const mark = (code >= 0x0300 && code <= 0x036F) ||
        (code >= 0x1AB0 && code <= 0x1AFF) ||
        (code >= 0x1DC0 && code <= 0x1DFF) ||
        (code >= 0x20D0 && code <= 0x20FF) ||
        (code >= 0xFE00 && code <= 0xFE0F) ||
        (code >= 0xFE20 && code <= 0xFE2F) ||
        (code >= 0x0E31 && code <= 0x0E31) ||
        (code >= 0x0E34 && code <= 0x0E3A) ||
        (code >= 0x0E47 && code <= 0x0E4E) ||
        (code >= 0x1F3FB && code <= 0x1F3FF);
      const previous = out.length ? out[out.length - 1] : '';
      if (out.length && (mark || ch === '\u200D' || previous.endsWith('\u200D'))) out[out.length - 1] += ch;
      else out.push(ch);
    }
    return out;
  }

  // แบ่งข้อความเป็น bigram ของ grapheme clusters ไม่นับช่องว่าง สูงสุด 32 คู่
  function tokensOf(text) {
    const chars = graphemesOf(text);
    const out = [];
    for (let i = 0; i < chars.length - 1 && out.length < 32; i++) out.push(chars[i] + chars[i + 1]);
    return out;
  }

  // ผูกการสังเกตกับคำตอบที่แสดงจริง: ฟีดแบคจะเรียนเฉพาะเมื่อผูกกับคำตอบนั้นเท่านั้น
  function bind(answerKey, observationId) {
    const s = load();
    s.lastAnswer = answerKey ? String(answerKey) : null;
    s.observations = Array.isArray(s.observations) ? s.observations : [];
    const observation = s.observations.find(function (o) { return o && o.id === observationId; });
    if (observation) observation.answerKey = answerKey ? String(answerKey) : null;
    save(s);
    return true;
  }
  function boundTo() { return load().lastAnswer || null; }

  // จัดลำดับตัวเลือกตามสไปก์ ไม่เปลี่ยนผลถ้ายังไม่เคยเรียน (ค่าเท่ากันคงลำดับเดิม)
  // Synchronous callers (Thinker) must have a hard upper bound on ranking work.
  // Keep only the 64 most recent learned outputs plus at most 16 candidates.
  const RERANK_OUTPUT_MAX = 64;
  const RERANK_CANDIDATE_MAX = 16;
  function rerank(tokens, cands) {
    const list = Array.isArray(cands) ? cands.map(function (c) { return String(c); }) : [];
    if (list.length < 2 || list.length > RERANK_CANDIDATE_MAX) return list;
    const toks = Array.isArray(tokens)
      ? tokens.filter(function (t) { return typeof t === 'string' && t.length > 0; }).slice(0, 32)
      : [];
    if (!toks.length) return list;
    const s = load();
    const learned = Array.isArray(s.out)
      ? s.out.slice(-RERANK_OUTPUT_MAX).filter(function (c) {
          return typeof c === 'string' && c.length > 0 && c.length <= 240;
        })
      : [];
    const outs = Array.from(new Set(learned.concat(list))).slice(0, RERANK_OUTPUT_MAX + RERANK_CANDIDATE_MAX);
    const state = { w: s.w && typeof s.w === 'object' ? s.w : {} };
    const r = simulate(state, toks, outs);
    return list.map(function (c, i) { return { c: c, i: i, n: r.counts[c] || 0 }; })
      .sort(function (a, b) { return (b.n - a.n) || (a.i - b.i); })
      .map(function (x) { return x.c; });
  }

  NINO.Spiking = { present: present, feedback: feedback, thoughtReply: thoughtReply, tokensOf: tokensOf, bind: bind, boundTo: boundTo, rerank: rerank, state: load, KEY: KEY, WMAX: WMAX, ETA: ETA, RERANK_OUTPUT_MAX: RERANK_OUTPUT_MAX, RERANK_CANDIDATE_MAX: RERANK_CANDIDATE_MAX };
})(typeof globalThis !== 'undefined' ? globalThis : this);
