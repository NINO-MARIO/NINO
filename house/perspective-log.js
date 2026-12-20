'use strict';
// บันทึกเฉพาะสิ่งที่ผู้ร่วมแต่ละคนเห็นเอง และงบการเรียกที่หยุดวงสนทนาได้
// ไม่มี timer ไม่มี keep-alive ไม่มีการเรียกเครือข่าย

const EVIDENCE_KINDS = new Set(['observed', 'heard', 'said', 'decided', 'result']);
const MAX_ENTRY_CHARS = 500;

function createLog(agentId) {
  if (typeof agentId !== 'string' || !/^[a-z][a-z0-9_-]{0,63}$/.test(agentId)) {
    throw new Error('agentId ไม่ถูกต้อง');
  }
  const entries = [];
  return {
    agentId,
    // เพิ่มได้เฉพาะหลักฐานที่อยู่ในรายการ ผู้ร่วมคนอื่นเขียนลงบันทึกนี้ไม่ได้
    append(kind, text, at) {
      if (!EVIDENCE_KINDS.has(kind)) return { ok: false, error: 'kind ไม่รู้จัก' };
      if (typeof text !== 'string' || text.trim() === '' || text.length > MAX_ENTRY_CHARS) {
        return { ok: false, error: 'text ว่างหรือยาวเกินกำหนด' };
      }
      entries.push({ kind, text, at: String(at || '') });
      return { ok: true };
    },
    // อ่านได้เฉพาะของตัวเอง คืนสำเนา
    view() { return entries.map(e => ({ ...e })); },
  };
}

function createBudget({ maxCalls, maxFails }) {
  if (!Number.isInteger(maxCalls) || maxCalls < 1) throw new Error('maxCalls ต้องเป็นจำนวนเต็มบวก');
  if (!Number.isInteger(maxFails) || maxFails < 1) throw new Error('maxFails ต้องเป็นจำนวนเต็มบวก');
  let calls = 0, fails = 0, stopped = null;
  return {
    // คืน { allowed, reason } ก่อนทุกการเรียก แล้วเรียก record(ok) หลังเรียกเสร็จ
    check() {
      if (stopped) return { allowed: false, reason: stopped };
      if (calls >= maxCalls) { stopped = 'ครบงบการเรียก'; return { allowed: false, reason: stopped }; }
      if (fails >= maxFails) { stopped = 'ล้มติดกันเกินกำหนด'; return { allowed: false, reason: stopped }; }
      return { allowed: true, reason: null };
    },
    record(ok) {
      calls += 1;
      fails = ok ? 0 : fails + 1; // ล้มติดกันเท่านั้น ความสำเร็จรีเซ็ตตัวนับ
      return { calls, fails };
    },
  };
}

module.exports = { createLog, createBudget, EVIDENCE_KINDS };
