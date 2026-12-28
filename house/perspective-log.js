'use strict';
// บันทึกหลักฐานรายผู้ร่วม และงบการเรียกของสภา (advisory ในโปรเซสเดียว ไม่ใช่ขอบเขตความปลอดภัย)
// ไม่มี timer ไม่มี keep-alive ไม่มีการเรียกเครือข่าย ไม่บันทึกถาวร (อยู่ในหน่วยความจำเท่านั้น)

const EVIDENCE_KINDS = new Set(['observed', 'heard', 'said', 'decided', 'result']);
const MAX_ENTRY_CHARS = 500;
const MAX_ENTRIES = 100;
const AGENT_RE = /^[a-z][a-z0-9_-]{0,63}$/;
const TIMESTAMP_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,9})?(Z|([+-])(\d{2}):(\d{2}))$/;
function validTimestamp(value) {
  const m = TIMESTAMP_RE.exec(value);
  if (!m) return false;
  const year = +m[1], month = +m[2], day = +m[3], hour = +m[4], minute = +m[5], second = +m[6];
  if (month < 1 || month > 12 || hour > 23 || minute > 59 || second > 59) return false;
  if (m[8] && (+m[9] > 23 || +m[10] > 59)) return false;
  const d = new Date(0);
  d.setUTCFullYear(year, month - 1, day);
  d.setUTCHours(hour, minute, second, 0);
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day
    && d.getUTCHours() === hour && d.getUTCMinutes() === minute && d.getUTCSeconds() === second;
}

// หมายเหตุ: ค่า agentId เป็นเพียงป้ายกำกับ ผู้ที่ถือ object นี้เขียนและอ่านได้
// ขอบเขตความเชื่อถือคือผู้ที่สร้างและถือ instance ต่อผู้ร่วมแต่ละคน (เช่นตัวรัน council)
function createLog(agentId) {
  if (typeof agentId !== 'string' || !AGENT_RE.test(agentId)) throw new Error('agentId ไม่ถูกต้อง');
  const entries = [];
  return {
    agentId,
    append(kind, text, at) {
      if (!EVIDENCE_KINDS.has(kind)) return { ok: false, error: 'kind ไม่รู้จัก' };
      if (typeof text !== 'string' || text.trim() === '' || text.length > MAX_ENTRY_CHARS) {
        return { ok: false, error: 'text ว่างหรือยาวเกินกำหนด' };
      }
      if (at !== undefined && (typeof at !== 'string' || !validTimestamp(at))) {
        return { ok: false, error: 'at ต้องเป็น RFC3339 หรือไม่ระบุ' };
      }
      if (entries.length >= MAX_ENTRIES) return { ok: false, error: 'บันทึกเต็มจำนวนรายการสูงสุด' };
      entries.push(at === undefined ? { kind, text } : { kind, text, at });
      return { ok: true };
    },
    view() { return entries.map(e => ({ ...e })); },
  };
}

// งบการเรียก: admit() จองสิทธิ์ก่อนเรียกผู้ให้บริการ (นับทันที รวมถึงการเรียกที่ยังไม่เสร็จ)
// complete(permit, ok) ใช้ permit ได้ครั้งเดียว ความสำเร็จรีเซ็ตตัวนับการล้มติดกัน
// ล้มติดกันถึงค่าที่กำหนด (fails >= maxFails) จะหยุดทันที
function createBudget({ maxCalls, maxFails }) {
  if (!Number.isInteger(maxCalls) || maxCalls < 1) throw new Error('maxCalls ต้องเป็นจำนวนเต็มบวก');
  if (!Number.isInteger(maxFails) || maxFails < 1) throw new Error('maxFails ต้องเป็นจำนวนเต็มบวก');
  let admitted = 0, completed = 0, fails = 0, stopped = null;
  const open = new Set(); // เก็บ object ของ permit โดยตรง ไม่ใช้ id ที่ปลอมได้
  function stopIfNeeded() {
    if (stopped) return;
    if (fails >= maxFails) stopped = 'ล้มติดกันถึงกำหนด';
  }
  return {
    admit() {
      if (stopped) return { ok: false, reason: stopped };
      if (admitted >= maxCalls) { stopped = 'ครบงบการเรียก'; return { ok: false, reason: stopped }; }
      admitted += 1;
      const permit = Object.freeze({});
      open.add(permit);
      return { ok: true, permit };
    },
    complete(permit, ok) {
      if (!permit || !open.has(permit)) return { ok: false, error: 'permit ไม่ถูกต้องหรือใช้ไปแล้ว' };
      if (typeof ok !== 'boolean') return { ok: false, error: 'ok ต้องเป็น boolean' };
      open.delete(permit);
      completed += 1;
      fails = ok ? 0 : fails + 1;
      stopIfNeeded();
      return { ok: true, admitted, completed, fails, stopped };
    },
    state() { return { admitted, completed, inFlight: open.size, fails, stopped }; },
  };
}

module.exports = { createLog, createBudget, EVIDENCE_KINDS };
