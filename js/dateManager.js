(function () {
  'use strict';
  /* DateUtils ของ NINO: อ่านเวลาปัจจุบันเขตเวลา Asia/Bangkok และบันทึก history.log (ค่าใน localStorage แบบวนทับ) */
  var TZ = 'Asia/Bangkok';
  var OFFSET = '+07:00'; // กรุงเทพไม่มี DST
  var FORMATS = ['iso', 'date', 'time', 'datetime', 'thai', 'epoch'];
  var LOG_KEY = 'history.log';
  var LOG_MAX = 500;

  function resolve(v) {
    var d = v instanceof Date ? v : new Date(v === undefined ? Date.now() : v);
    if (isNaN(d.getTime())) throw new Error('วันที่ไม่ถูกต้อง');
    return d;
  }
  function parts(v) {
    var d = resolve(v);
    var f = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
    var o = {};
    f.formatToParts(d).forEach(function (p) { if (p.type !== 'literal') o[p.type] = p.value; });
    return { year: +o.year, month: +o.month, day: +o.day, hour: +o.hour, minute: +o.minute, second: +o.second };
  }
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function iso(v) {
    var p = parts(v);
    return p.year + '-' + p2(p.month) + '-' + p2(p.day) + 'T' + p2(p.hour) + ':' + p2(p.minute) + ':' + p2(p.second) + OFFSET;
  }
  function format(v, fmt) {
    var f = fmt || 'iso';
    if (FORMATS.indexOf(f) < 0) throw new Error('รูปแบบเวลาไม่รู้จัก: ' + f + ' (ใช้ได้: ' + FORMATS.join(', ') + ')');
    var d = resolve(v);
    var p = parts(d);
    var date = p.year + '-' + p2(p.month) + '-' + p2(p.day);
    var time = p2(p.hour) + ':' + p2(p.minute) + ':' + p2(p.second);
    if (f === 'iso') return iso(d);
    if (f === 'date') return date;
    if (f === 'time') return time;
    if (f === 'datetime') return date + ' ' + time;
    if (f === 'thai') return new Intl.DateTimeFormat('th-TH-u-ca-buddhist', { timeZone: TZ, dateStyle: 'long', timeStyle: 'medium' }).format(d);
    return String(Math.floor(d.getTime() / 1000)); // epoch
  }
  function now() { return new Date(); }
  function readLog() {
    try {
      var raw = localStorage.getItem(LOG_KEY);
      var a = raw ? JSON.parse(raw) : [];
      return Array.isArray(a) ? a : [];
    } catch (e) { return []; }
  }
  function appendLog(msg) {
    try {
      var a = readLog();
      a.push(iso(now()) + ' ' + String(msg));
      if (a.length > LOG_MAX) a = a.slice(a.length - LOG_MAX);
      localStorage.setItem(LOG_KEY, JSON.stringify(a));
      return true;
    } catch (e) { return false; }
  }

  window.ninoDate = {
    TZ: TZ, OFFSET: OFFSET, FORMATS: FORMATS, LOG_KEY: LOG_KEY, LOG_MAX: LOG_MAX,
    resolve: resolve, parts: parts, iso: iso, format: format, now: now,
    appendLog: appendLog, readLog: readLog
  };
})();
