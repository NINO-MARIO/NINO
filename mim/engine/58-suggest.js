/* มิ้ม | 58-suggest: สมองของแถบคำแนะนำพิมพ์ (ไม่มี DOM)
 * ตัดสินใจว่าจะเสนออะไรต่อข้อความที่กำลังพิมพ์ ตามลำดับ:
 *   1) เว้นวรรคแล้ว และคำล่าสุดสะกดผิดชัดเจน -> เสนอแก้ (สะกดเป็น)
 *   2) เว้นวรรคแล้ว -> เสนอคำถัดไปจากคู่คำ (ต่อด้วย)
 *   3) ยังไม่เว้นวรรค -> เสนอตัวอักษรต่อจากโมเดลออฟไลน์ (แนะนำ)
 *      ลำดับโมเดล: ส่วนผสม (Transformer + นับจำนวน) -> โครงข่ายตัวอักษร -> ระดับกลุ่ม
 *      ถ้าไม่มีน้ำหนัก Transformer ใช้นับจำนวนแทนขั้นแรก (เลือกตัวแรกที่มั่นใจพอ)
 * ผลเป็นข้อเสนอ ไม่แก้ข้อความของผู้ใช้เอง UI เป็นผู้กดรับ
 */
(function (root) {
  'use strict';
  const NINO = root.NINO;
  const MIN_PROB = 0.1; // เกณฑ์เริ่มต้น ยังไม่ได้ปรับจากการใช้จริง

  let assistCache = null;

  // ตัวช่วยที่สร้างครั้งเดียว: คลังคำ ตัวเดาคำถัดไป และตัวสะกดคำ
  function assist() {
    if (assistCache) return assistCache;
    if (!NINO || !NINO.Lexicon || !NINO.NextWord || !NINO.Speller || !NINO.BASE_WORDS) return null;
    const lex = new NINO.Lexicon(NINO.BASE_WORDS);
    const nw = new NINO.NextWord();
    const pack = (root.NINO_PACK_TH && root.NINO_PACK_TH.entries) || [];
    nw.trainLines(lex, pack.flat());
    assistCache = { lex: lex, nw: nw, spell: new NINO.Speller(lex) };
    return assistCache;
  }

  // โมเดลตัวอักษรที่พร้อมใช้ เรียงตามลำดับการลอง
  // ขั้นแรกใช้ส่วนผสม (มีนับจำนวนอยู่ข้างในแล้ว) ถ้ายังไม่พร้อมใช้นับจำนวนแทน
  function charModels() {
    const first = root.MimMixLM && root.MimMixLM.ready() ? root.MimMixLM : root.MimNgramLM;
    return [first, root.MimCharLM, root.MimClustLM].filter(m => m && m.ready());
  }

  function available() {
    // Keyboard assistance is usable when either a character model or the local
    // lexicon/speller/next-word fallback can run. Keep this aligned with decide().
    return charModels().length > 0 || !!assist();
  }

  // ต่อข้อความด้วยโมเดลตัวแรกที่มั่นใจพอ ไม่คืนค่าถ้าไม่มีโมเดลใดมั่นใจ
  function complete(text) {
    for (const m of charModels()) {
      const s = m.complete(text, 8, MIN_PROB);
      if (s) return s;
    }
    return '';
  }

  // ข้อเสนอสำหรับข้อความปัจจุบัน หรือ null ถ้าไม่มี
  // คืน { label, action } โดย action เป็น {type:'replace', start, end, to} หรือ {type:'append', text}
  function decide(v) {
    const text = String(v ?? '');
    if (!text || !available() && !assist()) return null;
    if (/\s$/.test(text)) {
      const head = text.trimEnd();
      const m = assist();
      if (!head || !m) return null;
      const fixes = m.spell.suggest(head).filter(x => x.end === head.length);
      if (fixes.length) {
        const f = fixes[0];
        return { label: 'สะกดเป็น: ' + f.to, action: { type: 'replace', start: f.start, end: f.end, to: f.to } };
      }
      const toks = m.lex.segment(head);
      const last = toks.length ? toks[toks.length - 1].w : '';
      // Punctuation/symbol-only trailing tokens are boundaries, not lexical
      // context. Never turn them into a next-word prompt.
      if (!last || !/[\\p{L}\\p{N}]/u.test(last)) return null;
      const pred = m.nw.predict(last, 1) : [];
      if (pred.length) return { label: 'ต่อด้วย: ' + pred[0], action: { type: 'append', text: pred[0] + ' ' } };
      return null;
    }
    const s = complete(text);
    if (!s) return null;
    return { label: 'แนะนำ: ' + s, action: { type: 'append', text: s } };
  }

  NINO.Suggest = { decide: decide, complete: complete, available: available, minProb: MIN_PROB };
})(typeof globalThis !== 'undefined' ? globalThis : this);
