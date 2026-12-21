/* มิ้ม | 50-chat
 * โหนดแชต: รับข้อความจาก chat.in แล้วส่งขั้นตอนการคิดเป็นลำดับไปยัง think.*
 * และส่งคำตอบสุดท้ายไปยัง chat.out ลำดับบนบัสคือ think.begin -> think.step* -> think.end -> chat.out
 */
(function (root) {
  'use strict';
  const NINO = root.NINO;
  const Text = NINO.Text;
  const LIMITS = NINO.LIMITS;

  const TEACH_RE = /^(?:สอน|จำ)(?:\s+|\s*[:：]\s*)([\s\S]+?)\s*[|｜]\s*([\s\S]+)$/;
  const FORGET_RE = /^ลืม(?:\s+|\s*[:：]\s*)([\s\S]+)$/;
  const READ_RE = /^(?:อ่าน|เรียนเอง)(?:\s+|\s*[:：]\s*)([\s\S]+)$/;
  const SOURCE_LIST_RE = /^(?:แหล่ง|แหล่งข้อมูล)$/;
  const SOURCE_LOAD_RE = /^โหลดแหล่ง(?:\s+(\S+))?$/;
  const SOURCE_UNLOAD_RE = /^ลบแหล่ง\s+(\S+)$/;
  const SOURCE_SEARCH_RE = /^ค้นแหล่ง\s+(.+)$/;
  const COIN_RE = /^(?:เสนอคำ|สร้างคำใหม่|สร้างคำ)(?:\s+(\S+))?$/;
  const REF_LIMIT = 5;

  // รายการความรู้ที่คำตอบนี้ใช้จริง: คำตอบหลักและทางเลือก (ไม่ใส่สิ่งที่ไม่ได้ใช้)
  function buildRefs(res) {
    const refs = [];
    if (res && res.entry) refs.push({ q: res.entry.q, role: res.kind === 'related' ? 'ใกล้เคียง' : 'หลัก' });
    if (res && Array.isArray(res.alts)) {
      for (const e of res.alts) {
        if (e && e.q && refs.length < REF_LIMIT) refs.push({ q: e.q, role: 'เผื่อพลาด' });
      }
    }
    return refs;
  }

  // เมื่อมิ้มตอบไม่ได้: ความรู้ที่มีคำเนื้อหาร่วมกับคำถามมากที่สุด (กราฟคำของผู้คิด) แนะให้ดูหรือสอนต่อได้
  function nearbyRefs(thinker, store, question, limit) {
    if (!thinker || !thinker._content || !store || !Array.isArray(store.entries)) return [];
    const qw = new Set(thinker._content(question));
    if (!qw.size) return [];
    const scored = [];
    for (const e of store.entries) {
      let n = 0;
      for (const w of thinker._content(e.q)) if (qw.has(w)) n++;
      if (n > 0) scored.push({ e: e, n: n });
    }
    scored.sort((a, b) => (b.n - a.n) || (a.e.q < b.e.q ? -1 : a.e.q > b.e.q ? 1 : 0));
    return scored.slice(0, limit).map(x => ({ q: x.e.q, role: 'ใกล้เคียง' }));
  }

  // ตรวจรอบที่สอง: คำตอบจากความรู้ต้องมีคำเนื้อหาอย่างน้อยหนึ่งคำที่ตรงกับคำถาม
  // ถ้าไม่มีเลย แปลว่าคำตอบอาจไม่ตรงเรื่องที่ถาม ระบบแสดงว่าไม่มั่นใจ แต่ไม่เปลี่ยนคำตอบ
  function sharesContent(thinker, question, entryQ) {
    if (!thinker || !thinker._content) return true;
    const qWords = new Set(thinker._content(question));
    const eWords = thinker._content(entryQ);
    if (!qWords.size || !eWords.length) return true;
    return eWords.some(w => qWords.has(w));
  }

  // น้ำเสียงเริ่มต้นเป็นผู้หญิงสุภาพ (ลงท้ายค่ะ/คะ) ตามที่เจ้าของเลือก
  // ความซื่อสัตย์: ทุกข้อบอกตรงๆ ว่าไม่รู้ และเชิญให้สอน ไม่เดาคำตอบ
  const FALLBACKS = [
    'ยังไม่มีความรู้เรื่องนี้ค่ะ ลองสอนฉันได้นะคะ โดยพิมพ์ "สอน คำถาม | คำตอบ"',
    'ฉันยังไม่แน่ใจค่ะ ลองถามใหม่ด้วยคำที่ต่างออกไป หรือสอนคำตอบให้ฉันได้เลยนะคะ',
    'ยังไม่เจอคำตอบที่ใกล้เคียงค่ะ ช่วยสอนฉันหน่อยนะคะ',
    'ตอนนี้ฉันยังไม่รู้เรื่องนี้ค่ะ ช่วยสอนฉันหน่อยได้ไหมคะ'
  ];

  const TEACH_MSG = {
    invalid: 'คำถามหรือคำตอบว่างเปล่า หรือมีแต่สัญลักษณ์ค่ะ',
    too_long: 'ข้อความยาวเกินกำหนดค่ะ คำถามไม่เกิน ' + LIMITS.question + ' ตัวอักษร คำตอบไม่เกิน ' + LIMITS.answer + ' ตัวอักษร',
    full: 'ความรู้เต็มแล้วค่ะ สูงสุด ' + LIMITS.entries + ' รายการ'
  };

  function parseTeach(raw) {
    const m = String(raw ?? '').match(TEACH_RE);
    if (!m) return null;
    return { q: m[1].trim(), a: m[2].trim() };
  }

  function parseForget(raw) {
    const m = String(raw ?? '').match(FORGET_RE);
    return m ? m[1].trim() : null;
  }

  // คำสั่งดูความรู้ บันทึกคำถาม และทดสอบซ้ำ ต้องพิมพ์ตรงทั้งข้อความ จึงไม่ไปแย่งคำถามทั่วไป
  const MEM_CMD = [
    ['learning', /^(?:มิ้มเรียนอะไร(?:ไปแล้ว)?|การเรียนรู้|ดูการเรียนรู้)$/],
    ['gaps', /^(?:ช่องว่าง|คำถามที่มิ้มตอบไม่ได้)$/],
    ['draft', /^(?:ร่างคำตอบ|ร่างความรู้)$/],
    ['qlogOn', /^เปิดบันทึกคำถาม$/],
    ['qlogOff', /^ปิดบันทึกคำถาม$/],
    ['qlogClear', /^ล้างบันทึกคำถาม$/],
    ['replay', /^ทดสอบซ้ำ(?:คำถาม)?$/]
  ];
  const DRAFT_LIMIT = 20;
  const DRAFT_CHARS = 600;

  function memCommand(raw) {
    const t = String(raw ?? '').replace(/[\s?？!！.。]+$/g, '').trim();
    const hit = MEM_CMD.find(c => c[1].test(t));
    return hit ? hit[0] : null;
  }

  // สรุปสิ่งที่มิ้มเรียนแล้วจากผลตอบรับของแต่ละคำตอบ (ตอบถูก/ไม่ถูกที่ผู้ใช้กด)
  function learningLines(store) {
    const entries = store.entries || [];
    let ok = 0, bad = 0;
    const rated = [];
    for (const e of entries) {
      const a = Math.round((e.fb && e.fb.a) || 0), b = Math.round((e.fb && e.fb.b) || 0);
      ok += a;
      bad += b;
      if (a + b > 0) rated.push({ q: e.q, a, b });
    }
    const lines = ['ความรู้ทั้งหมด ' + entries.length + ' รายการ'];
    if (!rated.length) {
      lines.push('ยังไม่มีผลตอบรับ กดตอบถูก หรือไม่ถูก ใต้คำตอบเพื่อให้มิ้มเรียนรู้');
      return lines;
    }
    lines.push('ผลตอบรับ: ถูก ' + ok + ' ครั้ง ผิด ' + bad + ' ครั้ง จาก ' + rated.length + ' รายการ');
    const good = rated.filter(r => r.a > r.b).sort((x, y) => (y.a - y.b) - (x.a - x.b)).slice(0, 5);
    const review = rated.filter(r => r.b >= r.a && r.b > 0).sort((x, y) => (y.b - y.a) - (x.b - x.a)).slice(0, 5);
    if (good.length) { lines.push('ตอบถูกบ่อย:'); good.forEach(r => lines.push('• ' + r.q + ' (ถูก ' + r.a + ' / ผิด ' + r.b + ')')); }
    if (review.length) { lines.push('ควรทบทวน:'); review.forEach(r => lines.push('• ' + r.q + ' (ถูก ' + r.a + ' / ผิด ' + r.b + ')')); }
    return lines;
  }

  function gapLines(store) {
    const gaps = store.topGaps(20);
    if (!gaps.length) return ['ยังไม่มีคำถามที่มิ้มตอบไม่ได้ค่ะ'];
    return gaps.map(g => '• ' + g.q + ' (ถามแล้ว ' + g.n + ' ครั้ง)');
  }

  // ให้ขั้นถัดไปเริ่มหลังเบราว์เซอร์วาดขั้นก่อนหน้าแล้ว; ถ้าแท็บอยู่เบื้องหลังเฟรมไม่มา จึงมีเวลาสำรอง 50 ms
  function nextFrame(fn) {
    if (typeof requestAnimationFrame === 'function') {
      let done = false;
      const go = () => { if (!done) { done = true; fn(); } };
      requestAnimationFrame(go);
      setTimeout(go, 50);
    } else {
      setTimeout(fn, 0);
    }
  }

  // รันผู้คิดจนจบโดยไม่สนใจขั้นระหว่างทาง คืนผลสุดท้าย
  function drain(gen) {
    let r = gen.next();
    while (!r.done) r = gen.next();
    return r.value || {};
  }

  // LOG ใต้คำตอบ: บอกว่าระบบยังขาดอะไรสำหรับคำถามนี้ (คำที่ไม่รู้จัก ความรู้ที่ยังไม่มี การสะกดที่อาจผิด)
  // ใช้ข้อมูลจากรอยทางการคิดและตัวสะกดคำ ไม่เดาเพิ่ม
  function buildLog(question, res, lexicon) {
    const out = [];
    const trace = (res && res.trace) || [];
    const gaps = trace.filter(s => s.kind === 'gap').map(s => s.text.replace(/^ยังไม่รู้จัก: /, ''));
    if (gaps.length) out.push('ยังไม่รู้จักคำ: ' + gaps.join(', '));
    if (res && (res.kind === 'fallback' || res.kind === 'related')) out.push('ความรู้ในคลังยังไม่มีคำตอบตรงกับคำถามนี้');
    if (res && res.fuzzy) out.push('ตอบจากคำถามที่ใกล้เคียง ไม่ได้ตรงทุกคำ');
    if (lexicon && NINO.Speller) {
      try {
        for (const s of new NINO.Speller(lexicon).suggest(question)) {
          out.push('อาจสะกดผิด: "' + s.from + '" ควรเป็น "' + s.to + '" (ความมั่นใจ ' + Math.round(s.conf * 100) + '%)');
        }
      } catch (e) { /* ตัวสะกดพัง ไม่ควรทำให้คำตอบหาย */ }
    }
    return out;
  }

  class ChatNode extends NINO.Node {
    constructor(id, bus, store, thinker) {
      super(id, bus);
      this.store = store;
      this.thinker = thinker;
      this._seq = 0;
      this._turnSeq = 0;
      this._lastEntry = null; // รายการความรู้ที่ตอบไปรอบล่าสุด ใช้รับผลตอบรับรอบถัดไป
      this.drafter = null;      // ฟังก์ชันร่างคำตอบจากโมเดลในเครื่อง (ตั้งค่าจากหน้าจอ) รับคำถาม คืน Promise<string|null>
      this.listen('chat.in', text => this.handle(text));
      // ข้อความจากช่องพิมพ์บนหน้าจอ: คิดทีละขั้นและให้หน้าจอวาดขั้นนั้นก่อนขั้นถัดไปเริ่ม
      this.listen('chat.stream', text => this.handleLive(text));
      // ปุ่มหยุดบนหน้าจอ: มีผลกับการคิดแบบทีละขั้นเท่านั้น
      this.listen('chat.cancel', () => { this._cancel = true; });
      // ผลตอบรับที่ผู้ใช้กดเอง (ตอบถูก / ไม่ถูก) ส่งมาทางบัส
      this.listen('chat.feedback', m => this.feedback(m && m.q, m && m.ok, m && m.decisionId, m && m.spikingObservationId));
      this.declareOutput('chat.out');
    }

    _memoryCommand(kind) {
      if (kind === 'learning') return this.reply('learning', learningLines(this.store).join('\n'), 'การเรียนรู้');
      if (kind === 'gaps') return this.reply('gaps', gapLines(this.store).join('\n'), 'คำถามที่มิ้มยังตอบไม่ได้');
      if (kind === 'draft') return this._draftGaps();
      if (kind === 'qlogOn') { this.store.qlogOn = true; this.store.save(); return this.reply('qlog', 'เปิดบันทึกคำถามแล้วค่ะ คำถามที่คุยต่อจากนี้จะถูกจดไว้ในเครื่องนี้เท่านั้น'); }
      if (kind === 'qlogOff') { this.store.qlogOn = false; this.store.save(); return this.reply('qlog', 'ปิดบันทึกคำถามแล้วค่ะ บันทึกเดิมยังอยู่ จนกว่าจะสั่งล้างบันทึกคำถาม'); }
      if (kind === 'qlogClear') { this.store.qlog = []; this.store.save(); return this.reply('qlog', 'ล้างบันทึกคำถามแล้วค่ะ'); }
      if (kind === 'replay') return this._replayLog();
      return null;
    }

    // ร่างคำตอบของช่องว่างที่ถามบ่อยด้วยโมเดลในเครื่อง ร่างเข้าถาดยืนยันเท่านั้น ไม่เข้าความรู้เอง
    _draftGaps() {
      if (!this.drafter) return this.reply('drafts', 'ยังไม่มีโมเดลในเครื่องที่พร้อมร่างคำตอบค่ะ เปิดโมเดลในเครื่องก่อนแล้วลองใหม่');
      const gaps = this.store.topGaps(DRAFT_LIMIT).map(g => g.q);
      if (!gaps.length) return this.reply('drafts', 'ยังไม่มีคำถามที่มิ้มตอบไม่ได้ให้ร่างค่ะ');
      this.reply('drafts', 'กำลังร่างคำตอบให้ ' + gaps.length + ' คำถาม ร่างจะรอในถาดยืนยัน ยังไม่เข้าความรู้จนกว่าคุณจะยืนยันค่ะ');
      const drafter = this.drafter;
      return Promise.all(gaps.map(q => Promise.resolve().then(() => drafter(q)).then(a => ({ q, a }), () => ({ q, a: null }))))
        .then(rows => {
          const cands = rows
            .filter(r => typeof r.a === 'string' && r.a.trim())
            .map(r => ({ q: r.q, a: r.a.trim().slice(0, DRAFT_CHARS), src: 'llm', trust: 'low' }));
          const added = cands.length ? NINO.WebCand.queue(this.store, cands) : 0;
          this.store.save();
          let text;
          if (!cands.length) text = 'ร่างไม่ได้เลยค่ะ โมเดลอาจยังไม่พร้อม หรือไม่แน่ใจทุกคำถาม';
          else if (!added) text = 'คำร่างเหล่านี้อยู่ในถาดยืนยันแล้วค่ะ';
          else text = 'ร่างไว้ ' + added + ' ข้อ รอคุณยืนยันในถาดยืนยันค่ะ ยังไม่เข้าความรู้จนกว่าจะยืนยัน';
          this.reply('drafts', text);
        });
    }

    // ทดสอบซ้ำคำถามในบันทึกตามลำดับเดิม โดยไม่สุ่มสำรวจและไม่แตะความรู้ เทียบกับชนิดคำตอบรอบที่แล้ว
    _replayLog() {
      const log = this.store.qlog || [];
      if (!log.length) return this.reply('replay', 'ยังไม่มีคำถามในบันทึกค่ะ เปิดบันทึกคำถามก่อน แล้วคุยกับมิ้มสักพัก');
      const ctx = this.thinker.context;
      const frozen = this.thinker.frozen;
      const changed = [];
      let same = 0;
      this.thinker.context = { last: null, topic: null, topics: [] };
      this.thinker.frozen = true;
      try {
        for (const item of log) {
          const r = drain(this.thinker.think(item.q));
          if (r.kind === item.kind) same++;
          else changed.push({ q: item.q, from: item.kind, to: r.kind });
          item.kind = r.kind;
        }
      } finally {
        this.thinker.context = ctx;
        this.thinker.frozen = frozen;
      }
      this.store.save();
      const lines = ['ทดสอบซ้ำ ' + log.length + ' คำถาม · เหมือนเดิม ' + same + ' · เปลี่ยน ' + changed.length];
      changed.slice(0, 10).forEach(c => lines.push('• ' + c.q + ': ' + c.from + ' → ' + c.to));
      if (!changed.length) lines.push('ไม่มีคำตอบที่เปลี่ยนตั้งแต่ทดสอบครั้งก่อนค่ะ');
      return this.reply('replay', lines.join('\n'));
    }

    // ผลตอบรับอาจมีสองเป้าหมายแยกกัน: entryQ คือความรู้ที่ถูกแสดง และ decisionId คือการตัดสินใจของรอบนั้น
    // การใช้ decisionId ทำให้กดฟองเก่าได้โดยไม่ไปแก้ช่อง last ของคำถามใหม่
    feedback(q, ok, decisionId, spikingObservationId) {
      const entry = this.store && q ? this.store.find(q) : null;
      let policySaved = false;
      if (decisionId && NINO.Brain && typeof NINO.Brain.onDecisionFeedback === 'function') {
        policySaved = NINO.Brain.onDecisionFeedback(decisionId, !!ok) === true;
      }
      if (!entry && !policySaved) return { status: 'missing' };
      if (entry) {
        if (this._lastEntry && this._lastEntry.q === entry.q) { this._lastEntry = null; this._last = null; }
        this.thinker.reward(entry, !!ok);
        // เส้นทางเก่าคงพฤติกรรมเดิมไว้; ถ้ามี decisionId ให้ใช้ตัวระบุรอบแทน q
        if (!decisionId && NINO.Brain) NINO.Brain.onFeedback(q, !!ok);
        // Spiking รับผลตอบรับผ่าน observation ID ของฟองนี้เท่านั้น ไม่ใช้ช่องสังเกตล่าสุดร่วมกัน
        try {
          if (NINO.Spiking && spikingObservationId) NINO.Spiking.feedback(entry.q, !!ok, spikingObservationId);
        } catch (e) { /* ข้าม */ }
      }
      this.store.save();
      return { status: 'saved', entry: !!entry, policy: policySaved };
    }

    reply(kind, text, meta, entryQ, log, extra) {
      // คำถามที่มิ้มตอบไม่ได้ถูกจดไว้ให้ผู้ใช้สอนต่อ (ดูแท็บสอนของมิ้ม)
      if ((kind === 'fallback' || kind === 'related' || kind === 'generated') && this._asked && this.store && this.store.noteQuestionGap) {
        this.store.noteQuestionGap(this._asked);
        this.store.save();
      }
      const out = Text.stripEmoji(text);
      // บันทึกรอบการตอบไว้ในหน่วยความจำเท่านั้น (ไม่เขียนลงที่เก็บถาวร) เพื่อให้ดูย้อนหลังและตรวจผลได้ทันที
      this._turns = this._turns || [];
      this._turns.push({ seq: ++this._turnSeq, asked: this._asked || '', kind, text: out, meta: meta || '' });
      if (this._turns.length > 50) this._turns.shift();
      const payload = { kind, text: out, meta: meta || '' };
      // Carry the originating question with the transient event so async specialists cannot attach to a newer turn.
      if (this._asked) payload.question = this._asked;
      // คำตอบจากความรู้ของมิ้มบอกคำถามที่ตอบไว้ เพื่อให้ปุ่มตอบถูก/ไม่ถูกบันทึกเข้ารายการนั้น
      if (entryQ) payload.entryQ = entryQ;
      if (extra && extra.decisionId) payload.policyDecisionId = extra.decisionId;
      if (extra && extra.spikingObservationId) payload.spikingObservationId = extra.spikingObservationId;
      // LOG บอกว่าระบบขาดอะไรในคำตอบนี้ แสดงใต้ฟองคำตอบ
      if (log && log.length) payload.log = log;
      // รายการอ้างอิง ขั้นตอนคิดที่เกิดขึ้นจริง และสัญญาณไม่มั่นใจ แสดงใต้ฟองคำตอบ
      if (extra && extra.refs && extra.refs.length) payload.refs = extra.refs;
      if (extra && extra.steps && extra.steps.length) payload.steps = extra.steps;
      if (extra && extra.unsure) payload.unsure = true;
      this.send('chat.out', payload);
    }

    // รอบการตอบล่าสุดในหน่วยความจำ (ใหม่สุดอยู่ท้าย) ใช้ดูว่ามิ้มตอบอะไรและเพราะอะไร
    recentTurns() {
      return (this._turns || []).slice();
    }

    // ดึงขั้นตอนการคิดทีละขั้นออกจากผู้คิดแล้วส่งเข้าบัส ทำให้หน้าจอสตรีมได้ทันที
    // บันทึกเวลาถึงขั้นแรกและจำนวนขั้นไว้ในบันทึกของรอบนี้ (turn)
    _run(gen, id, turn) {
      let r = gen.next();
      const trace = [];
      while (!r.done) {
        if (r.value.kind === 'token') { this.send('think.token', { id, text: r.value.text }); r = gen.next(); continue; }
        if (turn.firstStepMs === null) turn.firstStepMs = NINO.now() - turn.t0;
        turn.steps++;
        trace.push({ kind: r.value.kind, text: r.value.text });
        this.send('think.step', { id, kind: r.value.kind, text: r.value.text });
        r = gen.next();
      }
      // รอยทางการคิดของรอบนี้ ใช้ทำ LOG ใต้คำตอบ (ไม่เขียนลงที่เก็บถาวร)
      if (r.value && typeof r.value === 'object') r.value.trace = trace;
      return r.value;
    }

    // label: 'ตอบ' หรือ 'สอน' ใช้แยกประเภทของรอบในหน้าค่าวัด
    _thought(gen, label) {
      const id = ++this._seq;
      const turn = { label, t0: NINO.now(), firstStepMs: null, steps: 0, totalMs: 0, stats: null };
      this.send('think.begin', { id });
      try {
        return this._run(gen, id, turn);
      } finally {
        turn.totalMs = NINO.now() - turn.t0;
        turn.stats = this.thinker.lastStats;
        if (turn.firstStepMs === null) turn.firstStepMs = turn.totalMs;
        this.send('think.end', { id });
        NINO.profiler.last = turn;
        NINO.profiler.record('chat.turn', turn.totalMs);
      }
    }

    // ผู้คิดแบบทีละขั้น: ทุกขั้นถูกส่งออกทันทีที่เอนจินคิดได้ (yield) ไม่ต้องรอจนจบ
    *_thoughtFlow(gen, label) {
      const id = ++this._seq;
      const turn = { label, t0: NINO.now(), firstStepMs: null, steps: 0, totalMs: 0, stats: null };
      this.send('think.begin', { id });
      const trace = [];
      try {
        let r = gen.next();
        while (!r.done) {
          if (r.value.kind === 'token') {
            this.send('think.token', { id, text: r.value.text });
            yield r.value;
            r = gen.next();
            continue;
          }
          if (turn.firstStepMs === null) turn.firstStepMs = NINO.now() - turn.t0;
          turn.steps++;
          trace.push({ kind: r.value.kind, text: r.value.text });
          this.send('think.step', { id, kind: r.value.kind, text: r.value.text });
          yield r.value;
          r = gen.next();
        }
        if (r.value && typeof r.value === 'object') r.value.trace = trace;
        return r.value;
      } finally {
        turn.totalMs = NINO.now() - turn.t0;
        turn.stats = this.thinker.lastStats;
        if (turn.firstStepMs === null) turn.firstStepMs = turn.totalMs;
        this.send('think.end', { id });
        NINO.profiler.last = turn;
        NINO.profiler.record('chat.turn', turn.totalMs);
      }
    }

    // จดความพยายามร่างของแต่ละคำถามไว้ (สูงสุด 20 รายการ ไม่เก็บลงที่เก็บถาวร)
    _recordDraft(question, res) {
      const trace = (res && res.trace) || [];
      const checks = trace.filter(s => s.kind === 'check');
      const accepted = res && res.kind === 'generated';
      if (!checks.length && !accepted) return;
      this._drafts = this._drafts || [];
      this._drafts.push({ q: question, tries: checks.length + (accepted ? 1 : 0), accepted: accepted, last: (checks[checks.length - 1] || {}).text || '' });
      if (this._drafts.length > 20) this._drafts.shift();
    }

    _draftLines() {
      const list = this._drafts || [];
      if (!list.length) return 'ยังไม่มีประวัติการร่างค่ะ คำถามที่มิ้มต้องร่างคำตอบเองจะถูกจดไว้ที่นี่';
      return list.map(d => '• ' + d.q + ' — ' + d.tries + ' ครั้ง ' + (d.accepted ? 'ผ่านการตรวจ' : 'ไม่ผ่าน') + (d.last && !d.accepted ? ' (' + d.last + ')' : '')).join('\n');
    }

    // เส้นทางซิงโครนัสเดิม (เทสต์และการเรียกตรง): ทำทุกขั้นจนจบในครั้งเดียว
    handle(raw) {
      drain(this._handleFlow(raw));
    }

    // เส้นทางบนหน้าจอ: ทำทีละขั้น ระหว่างขั้นคืนการควบคุมให้เบราว์เซอร์วาดผล
    // ขั้นแต่ละขั้นคำนวณจริงในเอนจิน ไม่มีการหน่วงเวลาปลอม
    handleLive(raw) {
      const g = this._handleFlow(raw);
      this._cancel = false;
      return new Promise((resolve, reject) => {
        const pump = () => {
          try {
            if (this._cancel) {
              // ผู้ใช้กดหยุด: ปิดผู้คิด (ตัวสร้างเรียก finally และบันทึกรอบคิด) แล้วตอบว่าหยุดแล้ว
              this._cancel = false;
              g.return(undefined);
              this.reply('cancelled', 'หยุดการคิดแล้วค่ะ ถามใหม่ได้เลย');
              resolve(undefined);
              return;
            }
            const r = g.next();
            if (r.done) resolve(r.value);
            else nextFrame(pump);
          } catch (e) { reject(e); }
        };
        pump();
      });
    }

    *_handleFlow(raw) {
      const text = String(raw ?? '').trim();
      if (!text) return;
      this._asked = text;
      // ประวัติการร่างของมิ้ม (เฉพาะรอบนี้ในหน่วยความจำ) ดูด้วยคำสั่ง "ประวัติร่าง"
      if (text === 'ประวัติร่าง') return this.reply('draftlog', this._draftLines());

      // ก่อนประมวลผลข้อความใหม่ ดูว่าข้อความนี้บอกอะไรเกี่ยวกับคำตอบที่แล้ว (ตัวปรับเกณฑ์)
      this._observe(text);

      const taught = parseTeach(text);
      if (taught) return this._teach(taught);

      const forget = parseForget(text);
      if (forget !== null) return this._forget(forget);

      const read = text.match(READ_RE);
      if (read && NINO.SelfStudy) return this._read(read[1].trim());

      const src = this._sourceCommand(text);
      if (src !== null) return src;

      const coin = this._coinCommand(text);
      if (coin !== null) return coin;

      const mem = memCommand(text);
      if (mem !== null) return this._memoryCommand(mem);

      // ทักษะกฎตายตัว: ความปลอดภัยทำงานเสมอแม้ปิดระบบ ส่วนอื่นทำเมื่อเปิดใช้งาน
      const skill = NINO.Skills ? NINO.Skills.match(text, new Date()) : null;
      if (skill && (skill.id === 'crisis' || this.store.settings.enabled)) {
        this.store.save();
        return this.reply(skill.id, skill.text, 'ทักษะ');
      }

      if (!this.store.settings.enabled) {
        return this.reply('disabled', 'ระบบยังไม่เปิดใช้งานค่ะ กดปุ่มเปิดใช้งานก่อนนะคะ');
      }

      const fix = NINO.typoFix ? NINO.typoFix(text) : { text: text, changes: [] };
      // สมองสไปก์แค่สังเกตคำถาม ไม่มีผลต่อคำตอบ และเก็บ ID เฉพาะรอบนี้
      let spikingObservationId = null;
      try {
        if (NINO.Spiking) {
          const observation = NINO.Spiking.present(NINO.Spiking.tokensOf(fix.text), fix.text);
          spikingObservationId = observation && observation.observationId || null;
        }
      } catch (e) { /* ข้าม */ }
      const res = yield* this._thoughtFlow(this.thinker.think(fix.text), 'ตอบ');
      this._recordDraft(text, res);
      if (res.entry) this.store.hit(res.entry);
      this._last = res.fuzzy && res.entry ? { entryQ: res.entry.q } : null;
      this._lastEntry = res.entry || null;
      try { if (NINO.Spiking) NINO.Spiking.bind(res.entry ? res.entry.q : null, spikingObservationId); } catch (e) { /* ข้าม */ }
      this.store.save();
      // ที่มาของคำตอบ (แหล่งที่ติดตั้งไว้) ต่อท้ายคำตอบให้ตรวจได้
      const cite = NINO.Sources ? NINO.Sources.describe(this.store, res) : '';
      const fixNote = fix.changes.length ? 'แก้คำพิมพ์: ' + fix.changes.map(c => c.from + ' → ' + c.to).join(', ') : '';
      const meta = [fixNote, res.meta, cite].filter(Boolean).join(' · ');
      this.store.logQuestion(text, res.kind);
      const answered = (res.kind === 'answer' || res.kind === 'composed' || res.kind === 'related') && res.entry ? res.entry.q : '';
      // คำตอบจากความรู้ที่ไม่มีคำเนื้อหาร่วมกับคำถามเลย ถูกทำเครื่องหมายว่าไม่มั่นใจ (ไม่เปลี่ยนคำตอบ)
      const unsure = (res.kind === 'answer' || res.kind === 'composed') && !!res.entry
        && !sharesContent(this.thinker, fix.text, res.entry.q);
      this.reply(res.kind, res.text, meta, answered, buildLog(text, res, this.thinker && this.thinker.lexicon), {
        refs: (res.kind === 'fallback' || res.kind === 'generated') ? nearbyRefs(this.thinker, this.store, fix.text, REF_LIMIT) : buildRefs(res),
        steps: res.trace || [],
        unsure: unsure,
        decisionId: res.decisionId || null,
        spikingObservationId: res.entry ? spikingObservationId : null
      });
    }

    // สัญญาณจากพฤติกรรมหลังคำตอบแบบคล้ายกัน:
    //   สอนคำถามอื่น หรือ ลืมทันที  -> ตอบผิด (wrong)
    //   ถามเรื่องใหม่ต่อโดยไม่แก้ไข -> ยอมรับ (ok)
    // สอนคำถามเดิมซ้ำถือว่าไม่ใช่สัญญาณ เพราะไม่ได้บอกว่าคำตอบผิด
    _observe(text) {
      const last = this._last;
      this._last = null;
      const lastEntry = this._lastEntry;
      this._lastEntry = null;
      const norm = NINO.Text.normalize;
      // ผลตอบรับต่อรายการ: สอนคำถามเดิมซ้ำไม่นับ (ไม่ได้บอกว่าผิด)
      if (lastEntry) {
        const taughtSame = parseTeach(text);
        if (!(taughtSame && norm(taughtSame.q) === norm(lastEntry.q))) {
          this.thinker.reward(lastEntry, !(parseTeach(text) || parseForget(text) !== null));
        }
      }
      if (!last) return;
      const taught = parseTeach(text);
      const forget = parseForget(text);
      if (taught) {
        if (norm(taught.q) !== norm(last.entryQ)) NINO.Calibrator.feedback(this.store, 'wrong');
      } else if (forget !== null) {
        NINO.Calibrator.feedback(this.store, 'wrong');
      } else {
        NINO.Calibrator.feedback(this.store, 'ok');
      }
    }

    _teach(t) {
      const before = this.thinker.knownWords();
      // สอนหนึ่งครั้งได้รูปคำถามใกล้เคียงเพิ่มด้วย (39-learn) ไม่เขียนทับความรู้เดิม
      const learned = NINO.Learn
        ? NINO.Learn.teach(this.store, t.q, t.a)
        : { status: this.store.teach(t.q, t.a), derived: [] };
      const r = learned.status;
      if (TEACH_MSG[r]) return this.reply('error', TEACH_MSG[r]);

      const entry = this.store.find(t.q);
      const newWords = this.thinker.newWordsOf(entry, before);
      this.thinker.lastStats = null;
      this._thought(this.thinker.reflect(entry, newWords), 'สอน');
      this.store.save();

      const isNew = r === 'new';
      this.reply(
        isNew ? 'taught' : 'updated',
        (isNew ? 'จำแล้ว' : 'อัปเดตคำตอบแล้ว') + '\nถาม: ' + t.q + '\nตอบ: ' + t.a +
          (learned.derived.length ? '\nขยายความรู้ให้ถามได้อีก ' + learned.derived.length + ' แบบ' : ''),
        'ความรู้ทั้งหมด ' + this.store.entries.length + ' รายการ'
      );
    }

    // คำสั่งแหล่งข้อมูล: แหล่ง / โหลดแหล่ง [id] / ลบแหล่ง <id> / ค้นแหล่ง <คำ>
    // คืน null ถ้าไม่ใช่คำสั่งแหล่ง
    // "เสนอคำ <คำราก>": ประกอบคำใหม่จากคำที่รู้จักแล้วด้วยกฎ แล้วบอกชัดว่าเป็นคำที่เสนอเอง
    _coinCommand(text) {
      const m = text.match(COIN_RE);
      if (!m || !NINO.Coin) return null;
      const arg = (m[1] || '').trim();
      if (!arg) {
        return this.reply('answer', 'พิมพ์ "เสนอคำ คำราก" ได้เลยค่ะ เช่น "เสนอคำ ดนตรี" มิ้มจะประกอบคำใหม่จากคำนั้นตามกฎ และบอกว่าเป็นคำที่เสนอเองค่ะ');
      }
      const lex = this.thinker.lexicon;
      const word = NINO.Text.normalize(arg);
      if (!lex || !NINO.Coin.isRoot(lex, word)) {
        return this.reply('answer', 'มิ้มยังไม่รู้จักคำว่า "' + arg + '" ค่ะ ให้สอนความหมายก่อน หรืออ่านข้อความที่มีคำนี้ แล้วมิ้มจะประกอบคำจากมันได้');
      }
      const taken = w => !!(this.store.find(w) || this.store.find(w + 'คืออะไร'));
      const list = NINO.Coin.propose(lex, word, taken);
      return this.reply('answer', NINO.Coin.describe(list, word), 'คำที่เสนอเอง (กฎการประกอบคำ)');
    }

    _sourceCommand(text) {
      if (!NINO.Sources) return null;
      if (SOURCE_LIST_RE.test(text)) {
        const rows = NINO.Sources.listing(this.store);
        if (!rows.length) return this.reply('answer', 'ยังไม่มีแหล่งข้อมูลที่ลงทะเบียนไว้ค่ะ');
        const lines = rows.map(r => '• ' + r.id + ' · ' + r.title + ' · ' +
          (r.loaded ? 'ติดตั้งแล้ว (เรียน ' + r.learned + ' ข้าม ' + r.skipped + ')' : 'ยังไม่ติดตั้ง') +
          ' · ' + NINO.Sources.trustLabel(r.trust));
        return this.reply('answer', 'แหล่งข้อมูลที่มี:\n' + lines.join('\n'),
          'พิมพ์ "โหลดแหล่ง <id>" เพื่อติดตั้ง หรือ "ลบแหล่ง <id>" เพื่อถอน');
      }
      let m = text.match(SOURCE_LOAD_RE);
      if (m) {
        const ids = m[1] ? [m[1]] : NINO.Sources.listing(this.store).filter(r => !r.loaded).map(r => r.id);
        if (!ids.length) return this.reply('answer', 'ติดตั้งครบทุกแหล่งแล้วค่ะ');
        const out = ids.map(id => NINO.Sources.load(this.store, this.thinker, id));
        const ok = out.filter(r => !r.error);
        const lines = out.map(r => r.error
          ? '• ' + r.id + ': ' + r.error
          : '• ' + r.title + ': เรียนนิยามได้ ' + r.learned.length + ' เรื่อง ข้าม ' + r.skipped.length + ' · ' + NINO.Sources.trustLabel(r.trust));
        return this.reply(ok.length ? 'taught' : 'error', lines.join('\n'),
          'ตอบจากแหล่งที่ติดตั้งจะบอกชื่อแหล่งเสมอ');
      }
      m = text.match(SOURCE_UNLOAD_RE);
      if (m) {
        const r = NINO.Sources.unload(this.store, m[1]);
        if (r.error) return this.reply('error', r.error);
        this.store.save();
        return this.reply('forgot', 'ถอนแหล่ง "' + r.id + '" แล้ว ลบความรู้ที่มาจากแหล่งนี้ ' + r.removed + ' รายการ');
      }
      m = text.match(SOURCE_SEARCH_RE);
      if (m) {
        const hits = NINO.Sources.search(m[1].trim(), 5);
        if (!hits.length) return this.reply('answer', 'ไม่พบ "' + m[1].trim() + '" ในแหล่งที่ลงทะเบียนค่ะ');
        const lines = hits.map(h => '• ' + h.line + '\n   (' + h.source.title + (NINO.Sources.isLoaded(this.store, h.source.id) ? '' : ', ยังไม่ติดตั้ง') + ')');
        return this.reply('answer', lines.join('\n'));
      }
      return null;
    }

    // อ่านข้อความ: เก็บเป็นบันทึกและเรียนนิยามที่ตรวจผ่านเอง ไม่ต้องพิมพ์ "สอน คำถาม | คำตอบ"
    _read(text) {
      const res = NINO.SelfStudy.ingest(this.store, this.thinker, text);
      const lines = [];
      if (res.learned.length) {
        lines.push('เรียนเองได้ ' + res.learned.length + ' เรื่องค่ะ:');
        for (const l of res.learned.slice(0, 6)) lines.push('• ' + l.q);
      } else {
        lines.push('ยังไม่พบนิยามที่เรียนได้จากข้อความนี้ค่ะ');
      }
      if (res.skipped.length) {
        lines.push('ข้ามไป ' + res.skipped.length + ' รายการ (' + res.skipped[0].reason + ')');
      }
      this.reply(res.learned.length ? 'taught' : 'error', lines.join('\n'),
        'บันทึกที่อ่านไว้ ' + this.store.notes.length + ' ข้อความ · ความรู้ทั้งหมด ' + this.store.entries.length + ' รายการ');
    }

    _forget(q) {
      if (this.store.forget(q)) {
        this.store.save();
        return this.reply('forgot', 'ลืม "' + q + '" แล้ว', 'ความรู้ทั้งหมด ' + this.store.entries.length + ' รายการ');
      }
      return this.reply('error', 'ไม่พบความรู้ที่ชื่อ "' + q + '"');
    }
  }

  NINO.ChatNode = ChatNode;
  NINO.parseTeach = parseTeach;
  NINO.parseForget = parseForget;
  NINO.FALLBACKS = FALLBACKS;
})(typeof globalThis !== 'undefined' ? globalThis : this);
