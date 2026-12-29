/* NINO | 74-specialist-chat-bridge
 * Connects local specialist results to the existing ChatNode output event.
 * Keeps mim.js and the legacy ChatNode implementation untouched.
 */
(function (root) {
  'use strict';
  const NINO = root.NINO;
  if (!NINO || !NINO.ChatNode || !NINO.SpecialistDispatcher) return;
  const prototype = NINO.ChatNode.prototype;
  if (prototype._specialistChatBridgeInstalled || typeof prototype.handleLive !== 'function') return;
  const legacyHandleLive = prototype.handleLive;
  let instanceSequence = 0;
  function setMiMStatus(value) {
    try {
      const el = root.document && root.document.getElementById('mim-cloud-status');
      if (el) el.textContent = value;
    } catch (_) { /* UI status is optional */ }
  }
  function languageContents(node, currentText) {
    const rows = typeof node.recentTurns === 'function' ? node.recentTurns().slice(-8) : [];
    const contents = [];
    rows.forEach(turn => {
      if (!turn || !turn.text || ['model', 'error', 'cancelled'].includes(turn.kind)) return;
      if (turn.asked) contents.push({ role: 'user', parts: [{ text: String(turn.asked).slice(0, 1200) }] });
      contents.push({ role: 'model', parts: [{ text: String(turn.text).slice(0, 1600) }] });
    });
    contents.push({ role: 'user', parts: [{ text: currentText }] });
    return contents;
  }
  function localLanguageReply(node, text, turn) {
    const llm = root.NINOLocalLLM;
    if (!llm || typeof llm.ensureReady !== 'function' || typeof llm.generate !== 'function') {
      node._asked = text;
      node.reply('error', 'ยังไม่พบโมเดลสนทนาในเครื่องของ MiM จึงยังไม่ส่งคำถามไปยังระบบความรู้เดิม', 'MiM Language Brain · unavailable');
      setMiMStatus('ไม่พบโมเดลภาษา');
      return Promise.resolve();
    }
    if (typeof llm.enabled === 'function' && !llm.enabled()) {
      node._asked = text;
      node.reply('error', 'โมเดลภาษาในเครื่องถูกปิดอยู่ เปิดการใช้งานโมเดลก่อนเริ่มสนทนากับ MiM', 'MiM Language Brain · disabled');
      setMiMStatus('โมเดลถูกปิด');
      return Promise.resolve();
    }
    const compactModel = Array.isArray(llm.MODELS) ? llm.MODELS.find(item => item && item.id === 'gemma3_270m_iq3xxs') : null;
    const model = compactModel || llm.MODEL || {};
    const currentReady = !!(llm.MODEL && model.id === llm.MODEL.id && typeof llm.isReady === 'function' && llm.isReady());
    const auto = compactModel && typeof llm.canAutoLoadFor === 'function'
      ? llm.canAutoLoadFor(compactModel.id)
      : (typeof llm.canAutoLoad === 'function' && llm.canAutoLoad());
    let approved = auto || currentReady;
    if (!approved) {
      const mb = model.bytes ? Math.round(model.bytes / 1000000) : 0;
      const message = 'MiM ต้องเตรียมโมเดลสนทนาในเครื่องครั้งแรก' +
        (model.name ? '\nโมเดล: ' + model.name : '') +
        (mb ? '\nขนาดดาวน์โหลดประมาณ ' + mb + ' MB' : '') +
        (model.repo ? '\nแหล่งโมเดล: huggingface.co/' + model.repo : '') +
        (model.license ? '\nเงื่อนไข: ' + model.license : '') +
        (model.licenseUrl ? '\nอ่านเงื่อนไขก่อนใช้: ' + model.licenseUrl : '') +
        '\nต้องใช้อินเทอร์เน็ตเฉพาะครั้งแรก หลังตรวจไฟล์และเก็บแคชแล้วจะคุยแบบออฟไลน์ได้' +
        '\nอนุญาตให้ MiM เตรียมโมเดลอัตโนมัติหรือไม่?';
      if (typeof root.confirm !== 'function' || root.confirm(message) !== true) {
        node._asked = text;
        node.reply('model', 'ยังไม่ได้อนุญาตให้เตรียมโมเดล MiM จึงยังไม่เริ่มสร้างคำตอบ', 'MiM Language Brain · consent required');
        setMiMStatus('รออนุญาตเตรียมโมเดล');
        return Promise.resolve();
      }
      approved = true;
    }
    if (compactModel && llm.MODEL && llm.MODEL.id !== compactModel.id) {
      if (typeof llm.setModel !== 'function' || llm.setModel(compactModel.id) !== true) {
        node._asked = text;
        node.reply('error', 'MiM ยังเปลี่ยนไปใช้โมเดลขนาดเล็กตามงบพื้นที่ไม่ได้ กรุณารอให้การโหลดโมเดลปัจจุบันจบก่อน', 'MiM Language Brain · model switch blocked');
        setMiMStatus('รอเปลี่ยนโมเดล');
        return Promise.resolve();
      }
    }
    const Abort = root.AbortController || (typeof AbortController !== 'undefined' ? AbortController : null);
    if (!Abort) {
      node._asked = text;
      node.reply('error', 'อุปกรณ์นี้ยังไม่รองรับการยกเลิกรอบสร้างคำตอบอย่างปลอดภัย', 'MiM Language Brain · unsupported');
      return Promise.resolve();
    }
    if (node._languageAbort) {
      try { node._languageAbort.abort(); } catch (_) { /* already closed */ }
    }
    const controller = new Abort();
    node._languageAbort = controller;
    let unsubscribe = function () {};
    if (typeof llm.subscribe === 'function') {
      unsubscribe = llm.subscribe(snapshot => {
        if (node._specialistBridgeTurn !== turn || controller.signal.aborted) return;
        if (snapshot && snapshot.state === 'downloading') {
          setMiMStatus('กำลังเตรียมโมเดล ' + Math.max(0, Math.min(99, snapshot.progress || 0)) + '%');
        } else if (snapshot && snapshot.state === 'ready') setMiMStatus('โมเดลพร้อม · ออฟไลน์');
      });
    }
    setMiMStatus('กำลังเตรียมโมเดลสนทนา');
    return Promise.resolve(llm.ensureReady(approved)).then(ready => {
      if (node._specialistBridgeTurn !== turn || controller.signal.aborted) return undefined;
      if (!ready || (typeof llm.isReady === 'function' && !llm.isReady())) throw new Error('MODEL_NOT_READY');
      setMiMStatus('พร้อมคุยออฟไลน์');
      const contents = languageContents(node, text);
      return llm.generate({
        purpose: 'mim',
        systemInstruction: 'คุณคือ MiM ผู้ช่วยสนทนาออฟไลน์ที่ตอบอย่างเป็นธรรมชาติและตรงคำถาม ใช้ภาษาเดียวกับผู้ใช้ โดยเน้นภาษาไทยเมื่อผู้ใช้ใช้ภาษาไทย อธิบายให้ชัดเจนและไม่ยืดเยื้อ แยกข้อเท็จจริงออกจากการคาดเดา หากไม่รู้หรือข้อมูลไม่พอให้บอกว่าไม่แน่ใจ อย่าแต่งแหล่งอ้างอิงหรืออ้างว่าเข้าถึงข้อมูลสดได้ ไม่มีสิทธิ์เรียกเครือข่ายหรือเครื่องมือด้วยตนเอง รักษาความเป็นส่วนตัวและตอบอย่างปลอดภัยเหมาะสมกับวัย',
        contents: contents,
        maxPrompt: 4200,
        maxTokens: 256,
        temperature: 0.65,
        signal: controller.signal
      });
    }).then(answer => {
      if (node._specialistBridgeTurn !== turn || controller.signal.aborted || !answer) return undefined;
      node._asked = text;
      node.reply('answer', answer, 'MiM Language Brain · local GGUF');
      setMiMStatus('พร้อมคุยออฟไลน์');
      return answer;
    }).catch(error => {
      if (node._specialistBridgeTurn !== turn) return undefined;
      if (controller.signal.aborted || (error && error.name === 'AbortError')) {
        node._cancel = false;
        node._asked = text;
        node.reply('cancelled', 'หยุดการสร้างคำตอบแล้วค่ะ');
        return undefined;
      }
      node._asked = text;
      const code = String(error && error.message || 'MODEL_FAILED').slice(0, 64);
      node.reply('error', 'MiM ยังสร้างคำตอบไม่ได้ค่ะ (' + code + ') ระบบจะไม่เปลี่ยนไปใช้คลังความรู้เดิมแทนโมเดลสนทนา', 'MiM Language Brain · fail-closed');
      setMiMStatus('โมเดลยังไม่พร้อม');
      return undefined;
    }).finally(() => {
      try { unsubscribe(); } catch (_) { /* observer cleanup */ }
      if (node._languageAbort === controller) node._languageAbort = null;
    });
  }
  function mathResult(run) {
    if (!run || run.task !== 'math.calculate' || !run.modelRoom ||
        !Array.isArray(run.modelRoom.results) || run.modelRoom.results.length !== 1) return null;
    const invoked = run.provenance && run.provenance.invokedBrainIds;
    if (!Array.isArray(invoked) || invoked.length !== 1 || invoked[0] !== 'math.calculate') return null;
    const item = run.modelRoom.results[0];
    const evidence = item && Array.isArray(item.evidence) ? item.evidence : [];
    if (!evidence.some(x => x && x.sourceId === 'mim/engine/53-skills.js')) return null;
    if (item.status === 'ok' && item.value && Number.isFinite(item.value.result) &&
        typeof item.value.text === 'string' && item.value.text) return { kind: 'ok', text: item.value.text };
    if (item.status === 'error') return { kind: 'error', code: String(item.errorCode || 'MATH_FAILED').slice(0, 64) };
    return { kind: 'abstain' };
  }
  function yesNoResult(run) {
    if (!run || run.task !== 'decision.yes-no' || !run.modelRoom ||
        !Array.isArray(run.modelRoom.results) || run.modelRoom.results.length !== 1) return null;
    const invoked = run.provenance && run.provenance.invokedBrainIds;
    if (!Array.isArray(invoked) || invoked.length !== 1 || invoked[0] !== 'decision.yes-no') return null;
    const item = run.modelRoom.results[0], value = item && item.value;
    if (!value || !['YES', 'NO', 'UNKNOWN'].includes(value.verdict) || value.verification !== 'not-performed') return null;
    if (value.verdict === 'UNKNOWN' && item.status === 'abstain') return { verdict: 'UNKNOWN', reason: String(value.reasonCode || 'INSUFFICIENT_EVIDENCE').slice(0, 64) };
    const evidence = Array.isArray(item.evidence) ? item.evidence : [];
    const ids = evidence.map(x => x && x.sourceId).filter(Boolean);
    if (item.status !== 'ok' || !['YES', 'NO'].includes(value.verdict) || ids.length < 2 ||
        new Set(ids).size !== ids.length || evidence.some(x => !x || x.stance !== value.verdict)) return null;
    return { verdict: value.verdict };
  }
  function handleSpecialist(node, text, outcome) {
    if (!outcome) return false;
    if (outcome.status === 'evidence_required') {
      node._asked = text;
      node.reply('skill', 'คำถามนี้ต้องมีหลักฐานประกอบก่อนค่ะ มิ้มจะยังไม่สรุปว่าใช่หรือไม่ใช่จากถ้อยคำของคำถามเพียงอย่างเดียว ส่งหลักฐานที่ต้องการให้พิจารณาได้ค่ะ', 'YES/NO Brain · ต้องมีหลักฐาน · local-only');
      return true;
    }
    if (outcome.status === 'error') {
      node._asked = text;
      node.reply('skill', 'สมองเฉพาะทางยังยืนยันผลไม่ได้ค่ะ (' + String(outcome.errorCode || 'SPECIALIST_UNAVAILABLE').slice(0, 64) + ')', 'Specialist Dispatcher · fail-closed · local-only');
      return true;
    }
    if (outcome.status !== 'completed' || !outcome.result) return false;
    const run = outcome.result;
    if (run.task === 'math.calculate') {
      const result = mathResult(run); node._asked = text;
      if (result && result.kind === 'ok') node.reply('skill', result.text, 'Math Brain · deterministic · local-only');
      else if (result && result.kind === 'error') node.reply('skill', 'คำนวณไม่ได้ค่ะ (' + result.code + ')', 'Math Brain · fail-closed · local-only');
      else node.reply('skill', 'ยังยืนยันผลคำนวณนี้ไม่ได้ค่ะ จึงไม่แสดงคำตอบที่ไม่ได้ผ่านการตรวจสอบ', 'Math Brain · abstain · local-only');
      return true;
    }
    if (run.task === 'decision.yes-no') {
      const result = yesNoResult(run); node._asked = text;
      if (result && result.verdict === 'UNKNOWN') node.reply('skill', 'ยังสรุปไม่ได้ค่ะ: ' + result.reason, 'YES/NO Brain · UNKNOWN · evidence summary only');
      else if (result) node.reply('skill', 'ผลสรุปจากหลักฐานที่ส่งมา: ' + result.verdict + ' (ยังไม่ได้ตรวจสอบความแท้จริงของแหล่งข้อมูล)', 'YES/NO Brain · provided-evidence-summary-only · local-only');
      else node.reply('skill', 'หลักฐานยังไม่ผ่านเงื่อนไขตรวจสอบ จึงไม่สรุปว่าใช่หรือไม่ใช่ค่ะ', 'YES/NO Brain · abstain · local-only');
      return true;
    }
    return false;
  }
  prototype.handleLive = function (raw) {
    const text = String(raw == null ? '' : raw).trim();
    if (!text) return legacyHandleLive.call(this, raw);
    const dispatcher = NINO.SpecialistDispatcher;
    if (!dispatcher || typeof dispatcher.dispatch !== 'function') {
      const fallbackTurn = (this._specialistBridgeTurn || 0) + 1;
      this._specialistBridgeTurn = fallbackTurn;
      return localLanguageReply(this, text, fallbackTurn);
    }
    if (!this._specialistBridgeId) this._specialistBridgeId = 'mim-chat-' + (++instanceSequence);
    if (this._languageAbort) { try { this._languageAbort.abort(); } catch (_) { /* already closed */ } }
    const turn = (this._specialistBridgeTurn || 0) + 1;
    this._specialistBridgeTurn = turn;
    const requestId = this._specialistBridgeId + '-' + turn;
    this._specialistBridgeActiveId = requestId;
    this._cancel = false;
    if (!this._specialistBridgeCancelOff && this.bus && typeof this.bus.on === 'function') {
      this._specialistBridgeCancelOff = this.bus.on('chat.cancel', () => {
        const activeId = this._specialistBridgeActiveId;
        if (activeId && typeof dispatcher.cancel === 'function') dispatcher.cancel(activeId, 'user-cancelled');
        if (this._languageAbort) { try { this._languageAbort.abort(); } catch (_) { /* already closed */ } }
        const snapshot = root.NINOLocalLLM && typeof root.NINOLocalLLM.status === 'function' ? root.NINOLocalLLM.status() : null;
        if (snapshot && snapshot.state === 'downloading' && typeof root.NINOLocalLLM.cancel === 'function') root.NINOLocalLLM.cancel();
      });
    }
    return Promise.resolve(dispatcher.dispatch(text, { requestId, channelId: this._specialistBridgeId, deadlineMs: 15000 }))
      .then(outcome => {
        if (this._specialistBridgeTurn !== turn) return undefined;
        if (this._cancel || (outcome && outcome.status === 'cancelled')) {
          this._cancel = false; this._asked = text; this.reply('cancelled', 'หยุดการคิดแล้วค่ะ ถามใหม่ได้เลย'); return undefined;
        }
        if (outcome && outcome.status === 'superseded') return undefined;
        if (outcome && outcome.status === 'chat') return localLanguageReply(this, text, turn);
        if (handleSpecialist(this, text, outcome)) return undefined;
        this._asked = text;
        this.reply('error', 'ตัวจำแนกงานไม่สามารถยืนยันเส้นทางคำตอบได้ จึงหยุดแทนการเดาคำตอบ', 'Brain Router · fail-closed');
        return undefined;
      }).catch(() => {
        if (this._specialistBridgeTurn !== turn) return undefined;
        if (this._cancel) { this._cancel = false; this._asked = text; this.reply('cancelled', 'หยุดการคิดแล้วค่ะ'); return undefined; }
        this._asked = text;
        this.reply('error', 'Brain Router ขัดข้อง จึงหยุดแทนการส่งคำถามไปยังระบบเดิม', 'Brain Router · fail-closed');
        return undefined;
      }).finally(() => {
        if (this._specialistBridgeActiveId === requestId) this._specialistBridgeActiveId = null;
      });
  };
  Object.defineProperty(prototype, '_specialistChatBridgeInstalled', { value: true });
  NINO.SpecialistChatBridge = Object.freeze({ installed: true, version: '1.0.0' });
})(typeof globalThis !== 'undefined' ? globalThis : this);
