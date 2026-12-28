/* มิ้ม | 59-brain-stats
 * สถิติระดับ neuropil จากข้อมูลวิจัย NINO_FLYBRAIN (mim/data/flybrain-neuropil.js)
 *   - จำนวนรายการ ค่าเฉลี่ย ต่ำสุด สูงสุดของ pre และ post พร้อม id ที่ให้ค่านั้น
 *   - สรุปแยกตามภูมิภาคที่ส่งเข้ามา (ค่าเริ่มต้นทุกรายการเป็น GENERAL)
 * ต่างจากต้นฉบับในเกม: นับเฉพาะข้อมูลวิจัย ไม่นำบันทึกความคิดมานับซ้ำ
 *   (ต้นฉบับเอาบันทึกความคิดล่าสุดมาต่อท้ายข้อมูล ทำให้จำนวนและค่าเฉลี่ยเพี้ยน)
 * ยังไม่เชื่อมกับการตอบหรือหน้าจอ รอบนี้ไม่เปลี่ยนพฤติกรรมของมิ้ม
 */
(function (root) {
  'use strict';
  const NINO = root.NINO || (root.NINO = {});

  function compute(records, regions) {
    const src = Array.isArray(records) ? records : [];
    const count = src.length;
    let preSum = 0, postSum = 0;
    let minPre = Infinity, maxPre = -Infinity, minPreId = '', maxPreId = '';
    let minPost = Infinity, maxPost = -Infinity, minPostId = '', maxPostId = '';
    const byRegion = {};
    for (const it of src) {
      preSum += it.pre;
      postSum += it.post;
      if (it.pre < minPre) { minPre = it.pre; minPreId = it.id; }
      if (it.pre > maxPre) { maxPre = it.pre; maxPreId = it.id; }
      if (it.post < minPost) { minPost = it.post; minPostId = it.id; }
      if (it.post > maxPost) { maxPost = it.post; maxPostId = it.id; }
      const reg = regions && regions[it.id] ? regions[it.id] : 'GENERAL';
      if (!byRegion[reg]) byRegion[reg] = { preSum: 0, postSum: 0, count: 0 };
      byRegion[reg].preSum += it.pre;
      byRegion[reg].postSum += it.post;
      byRegion[reg].count += 1;
    }
    const regionsOut = {};
    for (const r in byRegion) {
      const c = byRegion[r].count;
      regionsOut[r] = { preAvg: byRegion[r].preSum / c, postAvg: byRegion[r].postSum / c, count: c };
    }
    return {
      count: count,
      pre: { min: count ? minPre : 0, max: count ? maxPre : 0, avg: count ? preSum / count : 0, minId: minPreId, maxId: maxPreId },
      post: { min: count ? minPost : 0, max: count ? maxPost : 0, avg: count ? postSum / count : 0, minId: minPostId, maxId: maxPostId },
      regions: regionsOut
    };
  }

  NINO.BrainStats = { compute: compute };
})(typeof globalThis !== 'undefined' ? globalThis : this);
