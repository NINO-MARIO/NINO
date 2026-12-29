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
    if (!dispatcher || typeof dispatcher.dispatch !== 'function') return legacyHandleLive.call(this, raw);
    if (!this._specialistBridgeId) this._specialistBridgeId = 'mim-chat-' + (++instanceSequence);
    if (NINO.MiMLanguageBrain && typeof NINO.MiMLanguageBrain.supersede === 'function') {
      NINO.MiMLanguageBrain.supersede(this);
    }
    const turn = (this._specialistBridgeTurn || 0) + 1;
    this._specialistBridgeTurn = turn;
    const requestId = this._specialistBridgeId + '-' + turn;
    this._specialistBridgeActiveId = requestId;
    this._cancel = false;
    if (!this._specialistBridgeCancelOff && this.bus && typeof this.bus.on === 'function') {
      this._specialistBridgeCancelOff = this.bus.on('chat.cancel', () => {
        const activeId = this._specialistBridgeActiveId;
        if (activeId && typeof dispatcher.cancel === 'function') dispatcher.cancel(activeId, 'user-cancelled');
      });
    }
    return Promise.resolve(dispatcher.dispatch(text, { requestId, channelId: this._specialistBridgeId, deadlineMs: 15000 }))
      .then(outcome => {
        if (this._specialistBridgeTurn !== turn) return undefined;
        if (this._cancel || (outcome && outcome.status === 'cancelled')) {
          this._cancel = false; this._asked = text; this.reply('cancelled', 'หยุดการคิดแล้วค่ะ ถามใหม่ได้เลย'); return undefined;
        }
        if (outcome && outcome.status === 'superseded') return undefined;
        if (outcome && outcome.status === 'chat') return legacyHandleLive.call(this, raw);
        if (handleSpecialist(this, text, outcome)) return undefined;
        return legacyHandleLive.call(this, raw);
      }).catch(() => {
        if (this._specialistBridgeTurn !== turn || this._cancel) { this._cancel = false; return undefined; }
        return legacyHandleLive.call(this, raw);
      }).finally(() => {
        if (this._specialistBridgeActiveId === requestId) this._specialistBridgeActiveId = null;
      });
  };
  Object.defineProperty(prototype, '_specialistChatBridgeInstalled', { value: true });
  NINO.SpecialistChatBridge = Object.freeze({ installed: true, version: '1.0.0' });
})(typeof globalThis !== 'undefined' ? globalThis : this);
