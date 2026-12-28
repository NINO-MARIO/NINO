/* Flux-Sim P2-P3: ตัวแทนในกรอบแอป
   โหลดเฉพาะเมื่อ URL มี ?sim=1 และเซิร์ฟเวอร์ของสำเนาทดสอบแทรกให้เท่านั้น ไม่อยู่ในชุดแอปจริง
   (prepare-web.sh ตัดโฟลเดอร์ tools/ ออกจากชุดที่ใช้จริง)
   ช่องทาง: postMessage กับ window.parent เท่านั้น
   รับ: {sim:'cmd', id, op, args} จากเชลล์ (เชลล์ตัดสินสิทธิ์แล้ว ตัวแทนตรวจซ้ำเฉพาะขอบเขตของตัวเอง)
   ตอบ: {sim:'reply', id, ok, result|error} กลับไปยัง origin ของเชลล์
   ส่ง: {sim:'log', level:'error', msg} เมื่อแอปเรียก console.error (ไม่เปลี่ยนพฤติกรรมของแอป)
   คำสั่ง kill หยุดคำสั่งค้างทั้งหมดและปฏิเสธคำสั่งใหม่จนกว่าจะได้รับ resume */
(function () {
  'use strict';
  if (window.top === window) return; // ทำงานเฉพาะเมื่ออยู่ในกรอบ
  var NATIVE_OPS = { info: true };
  var KEYS = { 'nino.local.welcome': true };
  var killed = false;
  var bridgePending = Object.create(null);
  var seq = 0;
  // origin ของเชลล์ (ผู้เรียก) ต้องอ่านจาก ancestorOrigins: referrer ของหน้าหลังพาไปหน้าอื่น (เช่น ล็อบบี้ไปแชท) จะเป็นของแอป
  var parentOrigin = '*';
  try { var anc = window.location.ancestorOrigins; if (anc && anc.length && anc[0] && anc[0] !== 'null') parentOrigin = anc[0]; } catch (e) { parentOrigin = '*'; }

  function reply(src, origin, body) {
    try { src.postMessage(Object.assign({ sim: 'reply' }, body), origin); } catch (e) { /* เชลล์ปิดไปแล้ว */ }
  }

  function bridgeCall(op) {
    return new Promise(function (resolve, reject) {
      var nn = window.NinoNative;
      if (!nn || typeof nn.postMessage !== 'function') { reject(new Error('no-bridge')); return; }
      var id = 'sim' + (++seq);
      var t = setTimeout(function () { delete bridgePending[id]; reject(new Error('timeout')); }, 8000);
      bridgePending[id] = {
        resolve: function (v) { clearTimeout(t); resolve(v); },
        reject: function (e) { clearTimeout(t); reject(e); }
      };
      nn.postMessage(JSON.stringify({ op: op, id: id }));
    });
  }

  function cancelBridge() {
    Object.keys(bridgePending).forEach(function (id) {
      var p = bridgePending[id];
      delete bridgePending[id];
      p.reject(new Error('killed'));
    });
  }

  // ดักช่องรับข้อความของสะพาน: ผลของ sim ไม่ไปถึงแอป และแอปยังได้ข้อความของตัวเองตามเดิม
  function hookBridge(nn) {
    var app = nn.onmessage || null;
    function dispatch(e) {
      var d = null;
      try { d = JSON.parse(e.data); } catch (x) { d = null; }
      if (d && d.id && bridgePending[d.id]) {
        if (d.progress) return;
        var p = bridgePending[d.id];
        delete bridgePending[d.id];
        if (d.error) p.reject(new Error(String(d.error))); else p.resolve(d);
        return;
      }
      if (app) return app.call(this, e);
    }
    try {
      Object.defineProperty(nn, 'onmessage', {
        configurable: true, enumerable: true,
        get: function () { return dispatch; },
        set: function (fn) { app = fn; }
      });
    } catch (e) { /* สะพานนี้ตั้งค่าไม่ได้ ข้ามไป */ }
  }
  if (window.NinoNative) hookBridge(window.NinoNative);

  // องค์ประกอบที่มีขนาดและไม่ถูกซ่อน (ไม่นับตำแหน่งบนจอ)
  function renderedEl(el) {
    if (!el || !el.isConnected) return false;
    var r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    var cs = window.getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none';
  }
  // ถ้าองค์ประกอบอยู่นอกจอ เลื่อนมาตรงกลางก่อนเหมือนผู้ใช้ แล้วค่อยตรวจว่าอยู่ในจอจริง
  function visibleEl(el) {
    if (!renderedEl(el)) return false;
    var r = el.getBoundingClientRect();
    if (r.bottom < 0 || r.right < 0 || r.top > window.innerHeight || r.left > window.innerWidth) {
      el.scrollIntoView({ block: 'center', inline: 'nearest' });
      r = el.getBoundingClientRect();
    }
    return r.bottom > 0 && r.right > 0 && r.top < window.innerHeight && r.left < window.innerWidth;
  }

  var handlers = {
    state: function () { return { path: location.pathname, bridge: !!window.NinoNative, killed: killed }; },
    native: function (args) {
      if (!NATIVE_OPS[args.op]) throw new Error('op-not-allowed');
      return bridgeCall(args.op).then(function (d) { return { result: d }; });
    },
    'read-state': function (args) {
      var out = {};
      (args.keys || []).forEach(function (k) {
        if (!KEYS[k]) throw new Error('key-not-allowed');
        try { out[k] = localStorage.getItem(k); } catch (e) { out[k] = null; }
      });
      return { values: out };
    },
    tap: function (args) {
      var el = typeof args.selector === 'string' ? document.querySelector(args.selector)
        : document.elementFromPoint(args.x, args.y);
      if (!el) throw new Error('no-target');
      if (!visibleEl(el)) throw new Error('not-visible');
      el.click();
      return { tapped: el.tagName.toLowerCase() };
    },
    type: function (args) {
      var el = document.querySelector(args.selector);
      if (!el || !('value' in el)) throw new Error('no-target');
      if (!visibleEl(el)) throw new Error('not-visible');
      var proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
      var setter = Object.getOwnPropertyDescriptor(proto, 'value');
      setter && setter.set ? setter.set.call(el, args.text) : (el.value = args.text);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return { typed: args.text.length };
    },
    back: function () { history.back(); return { navigated: 'back' }; },
    kill: function () { killed = true; cancelBridge(); return { stopped: true }; },
    resume: function () { killed = false; return { resumed: true }; }
  };

  window.addEventListener('message', function (e) {
    if (e.source !== window.parent) return;
    var m = e.data;
    if (!m || m.sim !== 'cmd' || typeof m.op !== 'string') return;
    var src = e.source, origin = e.origin, id = m.id;
    var h = handlers[m.op];
    if (!h) { reply(src, origin, { id: id, ok: false, error: 'unknown-op' }); return; }
    if (killed && m.op !== 'kill' && m.op !== 'resume') { reply(src, origin, { id: id, ok: false, error: 'killed' }); return; }
    var out;
    try { out = h(m.args || {}); } catch (err) { reply(src, origin, { id: id, ok: false, error: String((err && err.message) || err) }); return; }
    Promise.resolve(out).then(
      function (r) { reply(src, origin, Object.assign({ id: id, ok: true }, r || {})); },
      function (err) { reply(src, origin, { id: id, ok: false, error: String((err && err.message) || err) }); }
    );
  });

  // ดัก console.error ของแอปเข้าล็อกของเชลล์ (ยังเรียกของเดิมทุกครั้ง)
  var origErr = console.error;
  console.error = function () {
    try {
      var text = Array.prototype.map.call(arguments, function (a) { return String(a && a.message ? a.message : a); }).join(' ');
      window.parent.postMessage({ sim: 'log', level: 'error', msg: text.slice(0, 200) }, parentOrigin);
    } catch (e) { /* ไม่ให้การล็อกไปรบกวนแอป */ }
    return origErr.apply(console, arguments);
  };

  // บอกเชลล์ว่าพร้อม (ไม่มีข้อมูลในข้อความ)
  try { window.parent.postMessage({ sim: 'ready', v: 1 }, parentOrigin); } catch (e) { /* ไม่มีเชลล์ */ }
  // พร้อมอีกครั้งเมื่อโหลดหน้าเสร็จ: เชลล์ตั้งค่าว่ายังไม่พร้อมทุกครั้งที่เฟรมเปลี่ยนหน้า
}());
