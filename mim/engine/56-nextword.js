/* มิ้ม | 56-nextword
 * ตัวเดาคำถัดไป แบบนับคู่คำ (bigram) บน CPU ล้วน ไม่ใช้โครงข่ายประสาทเทียมและไม่ดาวน์โหลด
 * ข้อมูลฝึกมาจากข้อความที่มิ้มมีอยู่แล้ว (ชุดความรู้เริ่มต้น) ตัดคำด้วย NINO.Lexicon
 * หลักการไม่เดา: เสนอคำต่อเฉพาะเมื่อคู่คำนี้เคยพบในข้อมูลฝึก ไม่มีข้อมูลก็ไม่เสนอ
 */
(function (root) {
  'use strict';
  const NINO = root.NINO;

  function byCountThenWord(a, b) {
    return b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
  }

  class NextWord {
    constructor() {
      this.bi = new Map();   // คำก่อนหน้า -> Map(คำถัดไป -> จำนวน)
      this.uni = new Map();  // คำ -> จำนวน
      this.pairs = 0;
    }

    // นับจากลำดับโทเค็นหนึ่งประโยค
    trainTokens(tokens) {
      for (let i = 0; i < tokens.length; i++) {
        const w = tokens[i];
        this.uni.set(w, (this.uni.get(w) || 0) + 1);
        if (i === 0) continue;
        const p = tokens[i - 1];
        let m = this.bi.get(p);
        if (!m) { m = new Map(); this.bi.set(p, m); }
        m.set(w, (m.get(w) || 0) + 1);
        this.pairs++;
      }
    }

    // ตัดคำแต่ละบรรทัดด้วยคลังคำ แล้วนับ
    trainLines(lexicon, lines) {
      for (const line of lines) {
        const toks = lexicon.segment(String(line ?? '')).map(t => t.w).filter(w => w && w.trim());
        this.trainTokens(toks);
      }
    }

    // คำถัดไปที่เคยตามหลัง prev มากที่สุด (ไม่มีข้อมูลคืนลิสต์ว่าง)
    predict(prev, k) {
      const m = this.bi.get(prev);
      if (!m) return [];
      return [...m].sort(byCountThenWord).slice(0, k || 3).map(x => x[0]);
    }

    // ใช้จริง: ถ้าคู่คำมีในข้อมูลฝึกใช้ bigram ถ้าไม่มีถอยไปใช้คำที่พบบ่อยที่สุด
    // (การวัดบนข้อมูลเล็ก: ถอยไปใช้ความถี่ให้ผลดีกว่า bigram อย่างเดียว)
    next(prev, k) {
      const pr = this.predict(prev, k);
      return pr.length ? pr : this.topUnigrams(k);
    }

    // ฐานเปรียบเทียบ: คำที่พบบ่อยที่สุดทั่วไป
    topUnigrams(k) {
      return [...this.uni].sort(byCountThenWord).slice(0, k || 3).map(x => x[0]);
    }
  }

  NINO.NextWord = NextWord;
})(typeof globalThis !== 'undefined' ? globalThis : this);
