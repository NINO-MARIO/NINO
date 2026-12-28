/* มิ้ม | 55-spell
 * ตัวสะกดคำ: เสนอแก้คำที่ไม่รู้จักซึ่งห่างจากคำในคลังหนึ่งการแก้ไข
 *   (แทรก ลบ แทนที่ หรือสลับกลุ่มอักขระหนึ่งกลุ่ม)
 * วิธี: ดัชนีการลบหนึ่ง grapheme (แนวเดียวกับ SymSpell ระยะ 1)
 * หลักการไม่เดา:
 *   - คำที่รู้จักแล้วไม่ถูกแก้เด็ดขาด
 *   - คำสั้นกว่า MIN_LEN กลุ่มอักขระไม่แก้
 *   - ผู้สมัครต้องชนะชัด (ไม่เสมอ และความถี่ของตัวชนะ/ผลรวม >= MIN_CONF) ไม่เช่นนั้นไม่เสนอ
 * ไม่แก้ข้อความของผู้ใช้เอง: คืนรายการข้อเสนอให้ UI ให้ผู้ใช้กดรับเอง
 */
(function (root) {
  'use strict';
  const NINO = root.NINO;
  // Keep the historical minimum-length gate in Unicode code points for recall parity;
  // use grapheme clusters only for edit distance and delete-index matching.
  const MIN_LEN = 4;
  const MIN_CONF = 0.8;

  // ใช้ Unicode grapheme segmentation เมื่อ runtime รองรับ (Chrome/WebView และ Node รุ่นใหม่)
  // fallback รวม combining marks และ ZWJ sequence เพื่อไม่แยกสระ/วรรณยุกต์ไทยออกจากฐาน
  let segmenter = null;
  try {
    if (typeof Intl !== 'undefined' && Intl.Segmenter) {
      segmenter = new Intl.Segmenter('th', { granularity: 'grapheme' });
    }
  } catch (_) {}

  function graphemes(value) {
    const text = Array.isArray(value) ? value.join('') : String(value ?? '');
    if (segmenter) return Array.from(segmenter.segment(text), x => x.segment);
    const out = [];
    for (const cp of text) {
      if (/\p{M}/u.test(cp) || cp === '\u200d' || (out.length && out[out.length - 1].endsWith('\u200d'))) {
        if (out.length) out[out.length - 1] += cp;
        else out.push(cp);
      } else {
        out.push(cp);
      }
    }
    return out;
  }

  // ตรวจว่าสองลำดับ grapheme ห่างกันไม่เกินหนึ่งการแก้ไข
  function withinOne(a, b) {
    a = graphemes(a);
    b = graphemes(b);
    const n = a.length, m = b.length;
    if (Math.abs(n - m) > 1) return false;
    if (n > m) return withinOne(b, a);
    let i = 0;
    while (i < n && i < m && a[i] === b[i]) i++;
    if (n === m) {
      if (i === n) return true;
      // สลับกลุ่มอักขระที่ติดกัน
      if (i + 1 < n && a[i] === b[i + 1] && a[i + 1] === b[i] &&
          a.slice(i + 2).join('') === b.slice(i + 2).join('')) return true;
      // แทนที่กลุ่มอักขระเดียว
      return a.slice(i + 1).join('') === b.slice(i + 1).join('');
    }
    // n < m: b ยาวกว่าหนึ่งกลุ่ม ต้องแทรกหนึ่งกลุ่มใน a
    return a.slice(i).join('') === b.slice(i + 1).join('');
  }

  // การลบหนึ่ง grapheme ทุกตำแหน่ง รวมตัวมันเอง
  function deletes(arr) {
    const out = new Set([arr.join('')]);
    for (let i = 0; i < arr.length; i++) out.add(arr.slice(0, i).concat(arr.slice(i + 1)).join(''));
    return out;
  }

  class Speller {
    constructor(lexicon) {
      this.lex = lexicon;
      this.index = new Map();
      this.rebuild();
    }

    rebuild() {
      this.index = new Map();
      for (const [w] of this.lex.freq) {
        const arr = graphemes(w);
        if (Array.from(w).length < MIN_LEN) continue;
        for (const d of deletes(arr)) {
          let list = this.index.get(d);
          if (!list) { list = []; this.index.set(d, list); }
          list.push(w);
        }
      }
    }

    // คืน {to, conf} ถ้ามีผู้สมัครที่ชนะชัด ไม่เช่นนั้นคืน null
    correct(word) {
      if (this.lex.freq.has(word)) return null;
      const known = root.NINO_KNOWN_WORDS;
      if (known && known.has(word)) return null;
      const pairs = root.NINO_SPELL_PAIRS;
      if (pairs && Object.prototype.hasOwnProperty.call(pairs, word)) return { to: pairs[word], conf: 1 };
      const q = graphemes(word);
      if (Array.from(String(word)).length < MIN_LEN) return null;
      const cands = new Map();
      for (const d of deletes(q)) {
        for (const w of this.index.get(d) || []) {
          if (cands.has(w)) continue;
          if (withinOne(q, graphemes(w))) cands.set(w, this.lex.freq.get(w));
        }
      }
      if (!cands.size) return null;
      const ranked = [...cands].sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1));
      const total = ranked.reduce((s, x) => s + x[1], 0);
      const [best, bf] = ranked[0];
      if (ranked.length > 1 && ranked[1][1] === bf) return null;
      const conf = bf / total;
      if (conf < MIN_CONF) return null;
      return { to: best, conf: Math.round(conf * 1000) / 1000 };
    }

    // ข้อเสนอแก้ทั้งข้อความ: ตำแหน่งเป็นดัชนี UTF-16 ในข้อความเดิม (สำหรับ slice ของ UI)
    suggest(text) {
      const src = String(text ?? '');
      const out = [];
      let pos = 0;
      for (const t of this.lex.segment(src)) {
        const start = src.indexOf(t.w, pos);
        if (start < 0) continue;
        pos = start + t.w.length;
        if (t.known) continue;
        const c = this.correct(t.w);
        if (c) out.push({ from: t.w, to: c.to, conf: c.conf, start, end: pos });
      }
      return out;
    }
  }

  // แก้คำพิมพ์ทั้งข้อความก่อนส่งเข้าการค้นคำตอบ: แก้เฉพาะคำที่ตัวสะกดคำมั่นใจ
  // ข้อความที่แก้แล้วจะถูกใช้ค้นเท่านั้น ข้อความที่ผู้ใช้พิมพ์ยังถูกบันทึกตามเดิม
  let shared = null;
  function sharedSpeller() {
    if (!shared && NINO.Lexicon && NINO.BASE_WORDS) shared = new Speller(new NINO.Lexicon(NINO.BASE_WORDS));
    return shared;
  }
  NINO.typoFix = function (text) {
    const src = String(text ?? '');
    const sp = sharedSpeller();
    if (!sp || !src) return { text: src, changes: [] };
    const fixes = sp.suggest(src);
    if (!fixes.length) return { text: src, changes: [] };
    let out = src;
    for (let i = fixes.length - 1; i >= 0; i--) {
      const f = fixes[i];
      out = out.slice(0, f.start) + f.to + out.slice(f.end);
    }
    return { text: out, changes: fixes.map(f => ({ from: f.from, to: f.to })) };
  };
  NINO.Speller = Speller;
  NINO.spellWithin1 = withinOne;
  NINO.spellGraphemes = graphemes;
  NINO.SPELL_MIN_LEN = MIN_LEN;
  NINO.SPELL_MIN_CONF = MIN_CONF;
})(typeof globalThis !== 'undefined' ? globalThis : this);
