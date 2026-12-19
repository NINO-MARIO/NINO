/* มิ้ม | 60-brain-policy
 * สมองตัดสินใจจากข้อมูล FlyBrain (neuropil) และเรียนจากผลตอบรับของผู้ใช้
 *
 * จุดตัดสินใจที่ผูกไว้: เมื่อไม่มีคำตอบตรง แต่มีเรื่องใกล้เคียง มีสองทาง
 *   - related: บอกว่าไม่ตรง แล้วเสนอเรื่องใกล้เคียง  (ชื่อเดิมในเกม: right, ค่า = pre)
 *   - alt:     ถามให้ผู้ใช้เลือกเส้นทาง               (ชื่อเดิมในเกม: left,  ค่า = 1 - post)
 * กฎน้ำหนักเริ่มต้นมาจากต้นฉบับ computeBaseWeights ทุกประการ แล้วบวกค่าที่เรียนได้ (learned)
 * การเลือกเป็นแบบกำหนดได้ (argmax, เสมอให้ related) ไม่สุ่ม
 *
 * ผลที่ต้องรู้:
 *   - ค่าเริ่มต้นไม่เคยทำให้ alt ชนะ (pre ต่ำสุด 0.7287 มากกว่า 1 - post สูงสุด 0.7792 ในทุกรายการ
 *     เมื่อจับคู่ดูรายการเดียวกัน) ดังนั้นพฤติกรรมเริ่มต้นเหมือนเดิม จนกว่าผู้ใช้จะให้ผลตอบรับ
 *   - ค่าที่เรียนได้เก็บถาวรในคีย์ของตัวเอง ต่างจากเกมที่รีเซ็ตทุกรอบ มิฉะนั้นผลตอบรับจะหายหมด
 *   - ปุ่มการกระทำอื่นของเกม (กระโดด โจมตี ขึ้น ลง) ไม่มีความหมายในการแชต จึงไม่นำมา
 *
 * Oracle: เก็บบันทึกความคิดล่าสุดจากทุกการตัดสิน ตอบคำถามเรื่องความคิดจากบันทึกนั้นเท่านั้น ไม่เดา
 */
(function (root) {
  'use strict';
  const NINO = root.NINO || (root.NINO = {});
  const KEY = 'nino_mim_brain_v1';
  const LEARN_UP = 0.05, LEARN_DOWN = -0.15, LEARN_CAP = 2.0, W_MIN = 0.05, W_MAX = 2.0;
  const THOUGHT_MAX = 20, HISTORY_MAX = 50;

  let memState = null;

  function fresh() { return { idx: 0, learned: { related: 0, alt: 0 }, thoughts: [], history: [], last: null, decisionSeq: 0, pending: [] }; }

  function load() {
    try {
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem(KEY);
        if (raw) {
          const s = JSON.parse(raw);
          if (s && typeof s === 'object' && s.learned && Array.isArray(s.thoughts)) return Object.assign(fresh(), s);
        }
        return fresh();
      }
    } catch (e) { /* ใช้หน่วยความจำชั่วคราว */ }
    return memState || fresh();
  }

  function save(s) {
    try {
      if (typeof localStorage !== 'undefined') { localStorage.setItem(KEY, JSON.stringify(s)); return; }
    } catch (e) { /* ตกไปหน่วยความจำชั่วคราว */ }
    memState = s;
  }

  function data() { return root.NINO_FLYBRAIN && root.NINO_FLYBRAIN.records; }

  function priors(rec) {
    if (!rec) return { related: 0.9, alt: 0.5 };
    return { related: rec.pre, alt: 1 - rec.post };
  }

  function clamp(v) { return Math.max(W_MIN, Math.min(W_MAX, v)); }

  function weights(s, rec) {
    const p = priors(rec);
    return { related: clamp(p.related + s.learned.related), alt: clamp(p.alt + s.learned.alt) };
  }

  function clock() { return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); }

  // ตัดสินและสร้างรหัสอ้างอิงเฉพาะของแต่ละรอบ เพื่อไม่ให้ผลตอบรับเก่าไปแก้รอบใหม่
  // decide() ยังคงคืน action แบบข้อความเพื่อรักษาความเข้ากันได้กับโค้ดเดิม
  function decideWithContext(question) {
    const recs = data() || [];
    const s = load();
    const rec = recs.length ? recs[s.idx % recs.length] : null;
    const w = weights(s, rec);
    const action = w.alt > w.related ? 'alt' : 'related';
    s.decisionSeq = (Number(s.decisionSeq) || 0) + 1;
    const decisionId = 'mim-brain-' + Date.now().toString(36) + '-' + s.decisionSeq.toString(36);
    const thought = {
      t: clock(),
      region: rec ? rec.id : '',
      observe: rec ? rec.id + ' pre ' + rec.pre.toFixed(4) + ' post ' + rec.post.toFixed(4) : 'ไม่มีข้อมูล',
      interpret: 'น้ำหนัก related ' + w.related.toFixed(2) + ' · alt ' + w.alt.toFixed(2),
      decide: action === 'alt' ? 'ถามให้เลือกเส้นทาง' : 'บอกเรื่องใกล้เคียงที่รู้',
      q: String(question || '').slice(0, 120)
    };
    const pending = { id: decisionId, action: action, q: thought.q, t: Date.now() };
    s.last = pending;
    s.pending = Array.isArray(s.pending) ? s.pending : [];
    s.pending.push(pending);
    s.pending = s.pending.slice(-50);
    s.thoughts.push(thought);
    s.thoughts = s.thoughts.slice(-THOUGHT_MAX);
    if (recs.length) s.idx = (s.idx + 1) % recs.length;
    save(s);
    return { action: action, decisionId: decisionId };
  }

  function decide(question) {
    return decideWithContext(question).action;
  }

  // ผลตอบรับแบบใหม่ผูกกับ decisionId ของฟองคำตอบนั้น ไม่อาศัยช่อง last ที่เป็น global
  function onDecisionFeedback(decisionId, ok) {
    if (!decisionId) return false;
    const s = load();
    s.pending = Array.isArray(s.pending) ? s.pending : [];
    const i = s.pending.findIndex(d => d && d.id === decisionId);
    if (i < 0) return false;
    const decision = s.pending[i];
    if (!decision || (decision.action !== 'related' && decision.action !== 'alt')) return false;
    s.pending.splice(i, 1);
    const d = ok ? LEARN_UP : LEARN_DOWN;
    s.learned[decision.action] = Math.max(-LEARN_CAP, Math.min(LEARN_CAP, s.learned[decision.action] + d));
    s.history.push({ id: decision.id, action: decision.action, ok: !!ok, t: Date.now() });
    s.history = s.history.slice(-HISTORY_MAX);
    if (s.last && s.last.id === decisionId) s.last = null;
    save(s);
    return true;
  }

  // API เดิมคงไว้สำหรับ caller เก่า; caller ใหม่ควรใช้ onDecisionFeedback(id, ok)
  function onFeedback(question, ok) {
    const s = load();
    if (!s.last || s.last.q !== String(question || '').slice(0, 120)) return false;
    const decision = s.last;
    const d = ok ? LEARN_UP : LEARN_DOWN;
    s.learned[decision.action] = Math.max(-LEARN_CAP, Math.min(LEARN_CAP, s.learned[decision.action] + d));
    s.history.push({ id: decision.id || null, action: decision.action, ok: !!ok, t: Date.now() });
    s.history = s.history.slice(-HISTORY_MAX);
    if (Array.isArray(s.pending) && decision.id) s.pending = s.pending.filter(x => x && x.id !== decision.id);
    s.last = null;
    save(s);
    return true;
  }

  function stateSnapshot() { return load(); }

  // คำตอบของ Oracle จากบันทึกความคิดล่าสุดเท่านั้น
  function oracleReply(c) {
    if (!/ออราเคิล|ออเคิล|oracle/i.test(c) || !/คิด|ล่าสุด|ทำอะไร|สังเกต/.test(c)) return null;
    const s = load();
    const last = s.thoughts[s.thoughts.length - 1];
    if (!last) return { id: 'oracle', text: 'ยังไม่มีความคิดบันทึกไว้ค่ะ ลองถามอีกครั้งหลังมีคำถามเข้ามา' };
    return { id: 'oracle', text: 'ล่าสุด [' + last.t + '] สังเกต ' + last.observe + ' | ตีความ ' + last.interpret + ' | ตัดสินใจ ' + last.decide + (last.q ? ' (คำถาม: ' + last.q + ')' : '') };
  }

  // สถิติและแผนที่ neuropil ตอบเป็นข้อความ
  function statsReply(c) {
    const S = NINO.BrainStats, recs = data();
    if (!S || !recs) return null;
    if (/สถิติสมอง|สถิติ.*neuropil|neuropil.*สถิติ/i.test(c)) {
      const s = S.compute(recs);
      return { id: 'brainstats', text: 'สถิติ neuropil ' + s.count + ' รายการ · pre เฉลี่ย ' + s.pre.avg.toFixed(4) + ' (ต่ำสุด ' + s.pre.minId + ' ' + s.pre.min.toFixed(4) + ', สูงสุด ' + s.pre.maxId + ' ' + s.pre.max.toFixed(4) + ') · post เฉลี่ย ' + s.post.avg.toFixed(4) + ' (ต่ำสุด ' + s.post.minId + ' ' + s.post.min.toFixed(4) + ', สูงสุด ' + s.post.maxId + ' ' + s.post.max.toFixed(4) + ')' };
    }
    if (/แผนที่สมอง|neuropilmap|แผนที่.*neuropil/i.test(c)) {
      const top = recs.slice().sort((a, b) => b.pre - a.pre).slice(0, 8).map(r => r.id + ' ' + r.pre.toFixed(4) + '/' + r.post.toFixed(4));
      return { id: 'brainmap', text: 'แผนที่ neuropil 8 อันดับ pre สูงสุด (id pre/post): ' + top.join(' · ') };
    }
    return null;
  }

  NINO.Brain = { decide: decide, decideWithContext: decideWithContext, onFeedback: onFeedback, onDecisionFeedback: onDecisionFeedback, state: stateSnapshot, oracleReply: oracleReply, statsReply: statsReply, priors: priors, weights: weights, KEY: KEY };
})(typeof globalThis !== 'undefined' ? globalThis : this);
