/* NINO | กันเครื่องค้าง: ไม่โหลดโมเดลในเครื่องที่ขนาดเกินงบ RAM ของเครื่อง
 *  - ตรรกะเดียวกับ browserMemoryReason ใน zip ADTRA (model-compatibility.js) สำหรับเส้นทาง native
 *    น้ำหนักโมเดลอย่างเดียวไม่พอ จึงบวกงานชั่วคราวและ KV cache (x1.5 + 448 MB) แล้วเทียบกับ RAM ที่ปลอดภัย
 *  - การปิดโมเดลอื่นก่อนโหลดมีอยู่แล้วในแอป (NinoLlm.load ปลด handle เดิมก่อนโหลดตัวใหม่)
 *  - navigator.deviceMemory เป็นค่าประมาณจากเบราว์เซอร์ ถ้าไม่มีค่า ใช้ 1440 MB เหมือนเดิม
 *  - เปิดอยู่เป็นค่าเริ่มต้น ปิดได้ที่ชีตโมเดล เก็บที่ localStorage 'nino.memoryGuard' */
(function (root) {
  'use strict';
  var KEY = 'nino.memoryGuard';
  function enabled() {
    try { var v = root.localStorage.getItem(KEY); return v === null ? true : v === '1'; } catch (e) { return true; }
  }
  function setEnabled(on) {
    try { root.localStorage.setItem(KEY, on ? '1' : '0'); } catch (e) { /* ไม่มีที่เก็บ ใช้ค่าเริ่มต้น */ }
  }
  function ramGiB() {
    var d = root.navigator && Number(root.navigator.deviceMemory);
    return d > 0 ? d : 0;
  }
  function mobile() {
    return /Android|iPhone|iPad|Mobile/i.test((root.navigator && root.navigator.userAgent) || '');
  }
  /* คืน 'MEMORY_BUDGET' ถ้าโมเดลเกินงบ ไม่งั้นคืนสตริงว่าง (bytes = ขนาดไฟล์โมเดล) */
  function reason(bytes) {
    var workMb = (Number(bytes) || 0) / 1048576 * 1.5 + 448;
    var gib = ramGiB();
    var safeRamMb = gib ? gib * 1024 - (mobile() ? 1024 : 768) : 1440;
    return workMb > safeRamMb ? 'MEMORY_BUDGET' : '';
  }
  root.ninoMemoryGuard = { enabled: enabled, setEnabled: setEnabled, reason: reason, ramGiB: ramGiB, mobile: mobile };
})(typeof window !== 'undefined' ? window : globalThis);
