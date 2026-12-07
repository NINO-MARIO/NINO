(function () {
  'use strict';
  /* ตัวเชื่อม AI กับ dateManager: เครื่องมือ now ให้ AI อ่านเวลาจากแอปเอง ไม่ต้องรันคำสั่ง date บนเครื่องผู้ใช้ */
  var base = window.dispatchTool;

  function getNow(fmt) {
    var D = window.ninoDate;
    var d = D.now();
    var f = fmt || 'iso';
    return { format: f, text: D.format(d, f), iso: D.iso(d), tz: D.TZ, epoch: Math.floor(d.getTime() / 1000) };
  }

  window.dispatchTool = async function (call) {
    var n = String((call && call.name) || '');
    var a = (call && call.args) || {};
    if (n === 'now') {
      try {
        var r = getNow(a.format);
        window.ninoDate.appendLog('now ' + r.format + ' ' + r.iso);
        return { ok: true, result: r };
      } catch (e) {
        return { ok: false, error: String((e && e.message) || e) };
      }
    }
    if (typeof base !== 'function') return { ok: false, error: 'ตัวเรียกเครื่องมือยังไม่พร้อม' };
    return base.apply(this, arguments);
  };

  window.ninoConnector = { getNow: getNow, tool: 'now' };
})();
