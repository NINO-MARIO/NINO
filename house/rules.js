/* บ้านของ Claude: กฎแจ้งเตือน (ฟังก์ชันบริสุทธิ์ ไม่มีเวลาเรียกเอง ไม่มีตัวตั้งเวลา)
   evaluate(facts) รับข้อมูลที่เก็บแล้วจาก build.js แล้วคืนรายการแจ้งเตือนเรียงตามความรุนแรง
   ไม่มีฟังก์ชันป้องกันหรือหยุดการทำงานใด ๆ: กฎแค่บอกสิ่งที่ควรมองเห็น
   รันได้ทั้งใน node (module.exports) และในเบราว์เซอร์ (window.NINO_HOUSE_RULES) */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NINO_HOUSE_RULES = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ค่าเริ่มต้นที่เลือกเอง แก้ได้ที่นี่ที่เดียว (ไม่ใช่ตัวตั้งเวลา)
  var THRESHOLDS = {
    PR_STALE_DAYS: 3,          // PR เปิดค้างเกินนี้ถือว่าค้าง
    HANDOFF_STALE_DAYS: 3,     // HANDOFF.md เก่ากว่า commit ล่าสุดเกินนี้
    CONTEXT_WARN_TOKENS: 400000 // โทเค็นของบริบทล่าสุดที่เริ่มเตือน (ค่าประมาณจาก transcript)
  };
  var RANK = { high: 0, med: 1, low: 2, info: 3 };

  function days(a, b) { return (new Date(a).getTime() - new Date(b).getTime()) / 86400000; }

  function alert(id, sev, title, detail) { return { id: id, sev: sev, title: title, detail: detail || '' }; }

  // กฎที่ 1: CI ล่าสุดของแต่ละ workflow บน main ล้ม (นับเฉพาะการรันจาก push: การรันด้วยมือไม่ใช่สัญญาณของ main)
  function ciRed(f) {
    if (!f.gh || !f.gh.ok) return [];
    var latest = {};
    f.gh.mainRuns.forEach(function (r) {
      if (r.event !== 'push') return;
      if (!latest[r.name] || r.createdAt > latest[r.name].createdAt) latest[r.name] = r;
    });
    return Object.keys(latest).filter(function (n) { return latest[n].conclusion === 'failure'; }).map(function (n) {
      return alert('ci-red', 'high', 'CI บน main ล้ม: ' + n, latest[n].url || '');
    });
  }

  // กฎที่ 1b: CI ล่าสุดของ main ที่ยังทำงานอยู่ต้องแสดงเป็นข้อมูล ไม่ใช่ผลผ่าน/ล้ม
  function ciRunning(f) {
    if (!f.gh || !f.gh.ok) return [];
    var latest = {};
    f.gh.mainRuns.forEach(function (r) {
      if (r.event !== 'push') return;
      if (!latest[r.name] || r.createdAt > latest[r.name].createdAt) latest[r.name] = r;
    });
    return Object.keys(latest).filter(function (n) {
      return latest[n].status === 'queued' || latest[n].status === 'in_progress' || latest[n].status === 'waiting';
    }).map(function (n) {
      return alert('ci-running', 'info', 'CI บน main กำลังทำงาน: ' + n, latest[n].url || '');
    });
  }

  // กฎที่ 2: PR เปิดค้างนานเกินกำหนด
  function prStale(f, now) {
    if (!f.gh || !f.gh.ok) return [];
    return f.gh.openPulls.filter(function (p) { return days(now, p.updatedAt || p.createdAt) > THRESHOLDS.PR_STALE_DAYS; }).map(function (p) {
      return alert('pr-stale', 'med', 'PR ไม่มีความคืบหน้าเกิน ' + THRESHOLDS.PR_STALE_DAYS + ' วัน: #' + p.number + ' ' + p.title, p.url || '');
    });
  }

  // กฎที่ 3: สถานะการ push (เฉพาะในเครื่อง) ใช้ทั้ง upstream และผล git ls-remote
  function unpushed(f) {
    if (f.mode !== 'local' || !f.git) return []; // ใน CI เช็กเอาต์เป็น detached ไม่มีความหมาย
    var r = f.git.remote;
    if (r && r.status === 'ok' && r.branchOnRemote === false) {
      return [alert('unpushed', 'med', 'สาขา ' + f.git.branch + ' ยังไม่มีบนรีโมต', 'ผล git ls-remote ยืนยันแล้ว')];
    }
    if (!f.git.upstream) {
      if (r && r.status === 'ok' && r.branchOnRemote === true) {
        return [alert('unpushed', 'low', 'สาขา ' + f.git.branch + ' มีบนรีโมตแล้ว แต่ยังไม่ได้ตั้ง upstream', 'ผล git ls-remote ยืนยันว่ามีอยู่บนรีโมต')];
      }
      return [alert('unpushed', 'med', 'สาขา ' + f.git.branch + ' ยังไม่ได้ตั้ง upstream', 'ตรวจรีโมตด้วย git ls-remote ก่อนสรุปว่ายังไม่ push')];
    }
    if (f.git.ahead > 0) return [alert('unpushed', 'med', 'มี ' + f.git.ahead + ' commit ยังไม่ push: ' + f.git.branch)];
    return [];
  }

  // กฎที่ 4: HANDOFF.md ไม่ได้อัปเดตตามโค้ดที่เปลี่ยน
  function handoffStale(f) {
    if (!f.git || !f.handoff || !f.handoff.lastCommitDate) return [];
    var gap = days(f.git.head.date, f.handoff.lastCommitDate);
    if (gap > THRESHOLDS.HANDOFF_STALE_DAYS) {
      return [alert('handoff-stale', 'low', 'HANDOFF.md เก่ากว่า commit ล่าสุด ' + Math.floor(gap) + ' วัน', 'อัปเดต HANDOFF.md ก่อนปิดงาน')];
    }
    return [];
  }

  // กฎที่ 5: คิวจากผู้ใช้ที่ยังไม่ได้ทำ
  function inboxOpen(f) {
    if (!f.inbox || f.inbox.open.length === 0) return [];
    return [alert('inbox-open', 'info', 'คิวจากคุณรออยู่ ' + f.inbox.open.length + ' ข้อ', f.inbox.open.slice(0, 3).join(' · '))];
  }

  // กฎที่ 6: บริบทเซสชันสูง (ค่าประมาณ ไม่ใช่การวัดจาก harness โดยตรง)
  function contextHigh(f) {
    if (!f.context || f.context.tokens < THRESHOLDS.CONTEXT_WARN_TOKENS) return [];
    return [alert('context-high', 'med', 'บริบทเซสชันสูงประมาณ ' + Math.round(f.context.tokens / 1000) + 'k โทเค็น', 'ค่านี้มาจากบันทึกการใช้โทเค็นของ Claude Code')];
  }

  // กฎที่ 8: ข้อมูล GitHub จากตัวเชื่อมของ Claude เก่าเกินหนึ่งวัน (ภาพเก่า ไม่ใช่ข้อมูลสด)
  function connectorStale(f, now) {
    if (!f.gh || !f.gh.ok || f.gh.channel !== 'connector' || !f.gh.takenAt) return [];
    if (days(now, f.gh.takenAt) <= 1) return [];
    return [alert('connector-stale', 'info', 'ข้อมูล GitHub จากตัวเชื่อมเก่าเกินหนึ่งวัน', 'ให้ Claude ป้อนใหม่ตอนเขียนภาพ (--write)')];
  }

  // กฎที่ 7: อ่าน GitHub ไม่ได้ ต้องบอกให้เห็น ไม่ใช่เงียบ
  function ghUnavailable(f) {
    if (!f.gh || f.gh.ok) return [];
    return [alert('gh-unavailable', 'info', 'อ่านข้อมูล GitHub ไม่ได้', String(f.gh.error || '').slice(0, 200))];
  }

  // Missing runtime evidence must remain visible; it is not an empty or healthy roster.
  function runtimeInventoryUnknown(f) {
    var r = f.runtimeAgents;
    if (r && r.status === 'observed' && r.evidenceVerified === true && r.observedAt && Array.isArray(r.entries) && Number.isInteger(r.activeAgentCount)) return [];
    return [alert('runtime-agents-unknown', 'med', 'ยังยืนยัน Agent ที่กำลังทำงานจริงในฐานบัญชาการไม่ได้', 'ไม่มี live registry/heartbeat ที่ยืนยันตัวตนและจำนวน instance; Unknown ไม่ใช่ 0 และไม่ใช่หลักฐานว่าปลอดภัย')];
  }

  function evaluate(facts) {
    var now = facts.now || new Date().toISOString();
    var out = [].concat(
      runtimeInventoryUnknown(facts), ciRed(facts), ciRunning(facts), prStale(facts, now), unpushed(facts), handoffStale(facts),
      inboxOpen(facts), contextHigh(facts), ghUnavailable(facts), connectorStale(facts, now));
    out.sort(function (a, b) { return RANK[a.sev] - RANK[b.sev] || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0); });
    return out;
  }

  return { evaluate: evaluate, THRESHOLDS: THRESHOLDS, RANK: RANK };
});
