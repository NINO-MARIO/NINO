/* Flux-Sim P2: ตัวแทนในกรอบแอป
   โหลดเฉพาะเมื่อ URL มี ?sim=1 และเซิร์ฟเวอร์ของสำเนาทดสอบแทรกให้เท่านั้น ไม่อยู่ในชุดแอปจริง
   (prepare-web.sh ตัดโฟลเดอร์ tools/ ออกจากชุดที่ใช้จริง)
   ช่องทาง: postMessage กับ window.parent เท่านั้น ตอบกลับไปยัง origin ของเชลล์ที่ส่งคำสั่งมา
   P2 เปิดเฉพาะ: cmd "state" (อ่านอย่างเดียว) และ cmd "native" กับ op ในรายการอนุญาต (ตอนนี้: info)
   ระยะ P3 จะเพิ่มบัส สิทธิ์ ล็อก และปุ่มหยุด */
(function () {
  'use strict';
  if (window.top === window) return; // ทำงานเฉพาะเมื่ออยู่ในกรอบ
  var ALLOW_OPS = { info: true };
  var pending = Object.create(null);
  var seq = 0;

  function reply(src, origin, body) {
    try { src.postMessage(Object.assign({ sim: 'reply' }, body), origin); } catch (e) { /* เชลล์ปิดไปแล้ว */ }
  }

  function bridgeCall(op) {
    return new Promise(function (resolve, reject) {
      var nn = window.NinoNative;
      if (!nn || typeof nn.postMessage !== 'function') { reject(new Error('no-bridge')); return; }
      var id = 'sim' + (++seq);
      var t = setTimeout(function () { delete pending[id]; reject(new Error('timeout')); }, 8000);
      pending[id] = {
        resolve: function (v) { clearTimeout(t); resolve(v); },
        reject: function (e) { clearTimeout(t); reject(e); }
      };
      nn.postMessage(JSON.stringify({ op: op, id: id }));
    });
  }

  // ดักช่องรับข้อความของสะพาน: ผลของ sim ไม่ไปถึงแอป และแอปยังได้ข้อความของตัวเองตามเดิม
  function hookBridge(nn) {
    var app = nn.onmessage || null;
    function dispatch(e) {
      var d = null;
      try { d = JSON.parse(e.data); } catch (x) { d = null; }
      if (d && d.id && pending[d.id]) {
        if (d.progress) return;
        var p = pending[d.id];
        delete pending[d.id];
        if (d.error) p.reject(new Error(String(d.error))); else p.resolve(d);
        return;
      }
      if (app) return app.call(this, e);
    }
    try {
      Object.defineProperty(nn, 'onmessage', {
        configurable: true,
        enumerable: true,
        get: function () { return dispatch; },
        set: function (fn) { app = fn; }
      });
    } catch (e) { /* สะพานนี้ตั้งค่าไม่ได้ ข้ามไป */ }
  }
  if (window.NinoNative) hookBridge(window.NinoNative);

  window.addEventListener('message', function (e) {
    if (e.source !== window.parent) return;
    var m = e.data;
    if (!m || m.sim !== 'cmd' || typeof m.cmd !== 'string') return;
    var src = e.source, origin = e.origin, id = m.id;
    if (m.cmd === 'state') {
      reply(src, origin, { id: id, ok: true, path: location.pathname, bridge: !!window.NinoNative });
      return;
    }
    if (m.cmd === 'native') {
      if (!ALLOW_OPS[m.op]) { reply(src, origin, { id: id, ok: false, error: 'op-not-allowed' }); return; }
      bridgeCall(m.op).then(
        function (d) { reply(src, origin, { id: id, ok: true, result: d }); },
        function (err) { reply(src, origin, { id: id, ok: false, error: String((err && err.message) || err) }); }
      );
      return;
    }
    reply(src, origin, { id: id, ok: false, error: 'unknown-cmd' });
  });

  // บอกเชลล์ว่าพร้อม: ไม่มีข้อมูลในข้อความ ส่งไปยัง origin ของผู้เรียกเท่าที่รู้ ถ้าไม่รู้ใช้ '*'
  var target = '*';
  try { if (document.referrer) { var o = new URL(document.referrer).origin; if (o && o !== 'null') target = o; } } catch (e) { target = '*'; }
  try { window.parent.postMessage({ sim: 'ready', v: 1 }, target); } catch (e) { /* ไม่มีเชลล์ */ }
}());
