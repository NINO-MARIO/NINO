/* มิ้ม | 58-feedback-log
 * ชั้นบันทึกสัญญาณฟีดแบค แยกจากความรู้เดิมโดยสิ้นเชิง
 *   - เก็บเฉพาะบันทึกสัญญาณ: kind = 'right' | 'wrong' | 'kept' (ผู้ใช้ไม่แก้ต่อ)
 *   - ไม่เขียนทับความรู้ คลัง pack หรือค่าปรับเกณฑ์ใด ๆ
 *   - คีย์ของตัวเองเท่านั้น: nino_mim_feedback_v1 (ไม่ใช้คีย์ nino_local_ai_* หรือ nino_mim_nadia_v1)
 *   - เก็บสูงสุด MAX รายการ เกินแล้วตัดรายการเก่าสุดออก
 *   - ถ้าพื้นที่เก็บไม่พร้อม (ส่วนตัว/ถูกบล็อก/ข้อมูลเสีย) ใช้หน่วยความจำชั่วคราวแทน ไม่โยนข้อผิดพลาด
 * ยังไม่มีการเชื่อมเข้ากับเส้นทางตอบคำถาม: รอบนี้ไม่เปลี่ยนพฤติกรรมของมิ้มเลย
 */
(function (root) {
  'use strict';
  const NINO = root.NINO || (root.NINO = {});
  const KEY = 'nino_mim_feedback_v1';
  const MAX = 2000;
  const KINDS = { right: 1, wrong: 1, kept: 1 };

  let mem = null; // หน่วยความจำชั่วคราวเมื่อพื้นที่เก็บใช้ไม่ได้

  function readAll() {
    try {
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem(KEY);
        if (raw) {
          const arr = JSON.parse(raw);
          if (Array.isArray(arr)) return arr;
        }
        return [];
      }
    } catch (e) { /* ใช้หน่วยความจำชั่วคราวต่อ */ }
    return mem || [];
  }

  function writeAll(arr) {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(KEY, JSON.stringify(arr));
        return;
      }
    } catch (e) { /* ตกไปหน่วยความจำชั่วคราว */ }
    mem = arr;
  }

  function clean(s) { return typeof s === 'string' ? s.slice(0, 500) : ''; }

  // บันทึกหนึ่งสัญญาณ คืนค่า true เมื่อบันทึกได้
  function record(signal) {
    if (!signal || !KINDS[signal.kind]) return false;
    const q = clean(signal.q);
    if (!q) return false;
    const arr = readAll();
    arr.push({ kind: signal.kind, q: q, a: clean(signal.a), at: Date.now() });
    if (arr.length > MAX) arr.splice(0, arr.length - MAX);
    writeAll(arr);
    return true;
  }

  function list() { return readAll().slice(); }

  function stats() {
    const out = { right: 0, wrong: 0, kept: 0, total: 0 };
    for (const r of readAll()) { if (KINDS[r.kind]) { out[r.kind]++; out.total++; } }
    return out;
  }

  function exportData() {
    return JSON.stringify({ format: 'nino-feedback', version: 1, rows: readAll() });
  }

  NINO.FeedbackLog = { record: record, list: list, stats: stats, exportData: exportData, MAX: MAX, KEY: KEY };
})(typeof globalThis !== 'undefined' ? globalThis : this);
