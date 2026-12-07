(function () {
  'use strict';
  /* ตัวเชื่อมเวลากับ AI: (1) ใส่บรรทัดเวลาจริงท้ายพรอมต์ของทุกโหมด ทุกครั้งที่สร้างพรอมต์ (2) เครื่องมือ now เป็นสำรอง */
  var base = window.dispatchTool;

  function getNow(fmt) {
    var D = window.ninoDate;
    var d = D.now();
    var f = fmt || 'iso';
    return { format: f, text: D.format(d, f), iso: D.iso(d), tz: D.TZ, epoch: Math.floor(d.getTime() / 1000) };
  }
  function timeLine() {
    try { return window.ninoDate.context(window.ninoDate.now()); } catch (e) { return ''; }
  }
  function wrapPrompt(name) {
    var o = window[name];
    if (typeof o !== 'function' || o.__ninoTime) return;
    var w = function () {
      var out = o.apply(this, arguments);
      var t = timeLine();
      return (typeof out === 'string' && t) ? out + '\n\n' + t : out;
    };
    w.__ninoTime = true;
    window[name] = w;
  }
  wrapPrompt('buildSystemPrompt');
  wrapPrompt('buildRoleplaySystemPrompt');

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

  window.ninoConnector = { getNow: getNow, timeLine: timeLine, tool: 'now' };
})();
