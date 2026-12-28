/* Flux-Sim P3: บัสควบคุม schema v1 (ดูแผนหัวข้อ 12-13 และ 20)
   ตรรกะล้วน ไม่แตะ DOM ใช้ได้ทั้งในเบราว์เซอร์ (window.SimBus) และในโหนด (เทสต์)
   ลำดับการตัดสิน: origin → รูปแบบข้อความ → killed/สิทธิ์ → อาร์กิวเมนต์ของแต่ละ op
   ทุกข้อความที่เข้ามาถูกบันทึกล็อกหนึ่งรายการ (รวมที่ถูกทิ้งและถูกปฏิเสธ) ไม่บันทึกค่าข้อความที่ส่งให้ type */
(function (root) {
  'use strict';
  var RANK = { none: 0, read: 1, tap: 2, type: 3 };
  var NATIVE_OPS = { info: true };          // สะพานอนุญาตเฉพาะ info ในระยะ P2-P3
  var KEYS = { 'nino.local.welcome': true }; // คีย์ที่อ่านได้ในการทดสอบ (ไม่มีคีย์ API)
  var OPS = {
    'state':      { need: 'read' },   // ภายใน: สถานะของกรอบ (P2)
    'native':     { need: 'read' },   // ภายใน: อ่านผ่านสะพานตาม NATIVE_OPS (P2)
    'read-state': { need: 'read' },
    'screenshot': { need: 'read' },   // Playwright เป็นผู้ถ่าย บัสแค่ตอบว่าส่งต่อแล้ว
    'tap':        { need: 'tap' },
    'back':       { need: 'tap' },
    'home':       { need: 'tap' },
    'type':       { need: 'type' },
    'relay':      { need: 'tap' },   // S3: ส่งต่อระหว่างแอปผ่านเชลล์ (รับจากแอปเท่านั้น ไม่รับจากคอนโทรลเลอร์)
    'kill':       { need: 'none' }    // ทุกระดับ
  };
  var SENSITIVE = /(password|passwd|รหัสผ่าน|api[_-]?key|secret|token|sk-[a-z0-9])/i;
  var LOG_MAX = 300;

  function isSensitive(t) { return SENSITIVE.test(String(t || '')); }

  // คืน {drop:true} ถ้า origin ไม่ตรง, {ok:false,error} ถ้าปฏิเสธ, {ok:true} ถ้าผ่าน
  function decide(state, msg, origin, expectedOrigin) {
    if (origin !== expectedOrigin) return { drop: true, error: 'origin' };
    if (!msg || typeof msg !== 'object') return { ok: false, error: 'bad-message' };
    if (msg.v !== 1) return { ok: false, error: 'bad-version' };
    if (typeof msg.id !== 'string' || !msg.id) return { ok: false, error: 'bad-id' };
    if (!Object.prototype.hasOwnProperty.call(OPS, msg.op)) return { ok: false, error: 'unknown-op' };
    if (msg.op !== 'kill' && state.killed) return { ok: false, error: 'killed' };
    if (RANK[state.level] < RANK[OPS[msg.op].need]) return { ok: false, error: 'no-permission' };
    var a = msg.args || {};
    if (typeof a !== 'object' || Array.isArray(a)) return { ok: false, error: 'bad-args' };
    if (msg.op === 'native' && !NATIVE_OPS[a.op]) return { ok: false, error: 'op-not-allowed' };
    if (msg.op === 'read-state') {
      if (!Array.isArray(a.keys) || a.keys.length === 0 || a.keys.some(function (k) { return !KEYS[k]; })) return { ok: false, error: 'key-not-allowed' };
    }
    if (msg.op === 'tap') {
      if (!(typeof a.selector === 'string' || (typeof a.x === 'number' && typeof a.y === 'number'))) return { ok: false, error: 'bad-args' };
    }
    if (msg.op === 'type') {
      if (typeof a.selector !== 'string' || typeof a.text !== 'string') return { ok: false, error: 'bad-args' };
      if (isSensitive(a.text)) return { ok: false, error: 'sensitive-text' };
    }
    return { ok: true };
  }

  // createBus: opts = { expectedOrigin, handlers: { op: fn(msg, state) -> Promise }, timeoutMs, onKill }
  function createBus(opts) {
    var expected = opts.expectedOrigin;
    var timeoutMs = opts.timeoutMs || 8000;
    var handlers = opts.handlers || {};
    var state = { level: 'read', killed: false };
    var log = [];
    var pending = new Map();
    var seq = 0;

    function logEntry(id, op, decision, reason, origin) {
      log.push({ t: Date.now(), id: id || '', op: op || '', decision: decision, reason: reason || '', origin: origin || '' });
      if (log.length > LOG_MAX) log.shift();
    }

    function settle(key, res) {
      var e = pending.get(key);
      if (!e) return;
      clearTimeout(e.t);
      pending.delete(key);
      logEntry(e.id, e.op, res.ok ? 'done' : 'fail', res.error || '', e.origin);
      e.resolve(res);
    }

    function kill(id) {
      state.level = 'none';
      state.killed = true;
      pending.forEach(function (e, key) { settle(key, { v: 1, id: e.id, ok: false, error: 'killed' }); });
      logEntry(id || '', 'kill', 'done', 'stopped', '');
      if (opts.onKill) { try { opts.onKill(); } catch (e) { /* ผู้เรียกจัดการเอง */ } }
      return { v: 1, id: id || '', ok: true, result: { stopped: true, level: state.level } };
    }

    function dispatch(msg, origin) {
      var id = msg && typeof msg.id === 'string' ? msg.id : '';
      var op = msg && typeof msg.op === 'string' ? msg.op : '';
      var v = decide(state, msg, origin, expected);
      if (v.drop) { logEntry(id, op, 'drop', v.error, origin); return Promise.resolve(null); }
      if (!v.ok) {
        logEntry(id, op, 'deny', v.error, origin);
        return Promise.resolve({ v: 1, id: id, ok: false, error: v.error });
      }
      logEntry(id, op, 'allow', '', origin);
      if (op === 'kill') return Promise.resolve(kill(id));
      var h = handlers[op];
      if (!h) {
        logEntry(id, op, 'fail', 'not-implemented', origin);
        return Promise.resolve({ v: 1, id: id, ok: false, error: 'not-implemented' });
      }
      return new Promise(function (resolve) {
        var key = 'k' + (++seq);
        var e = { id: id, op: op, origin: origin, resolve: resolve, t: null };
        e.t = setTimeout(function () { settle(key, { v: 1, id: id, ok: false, error: 'timeout' }); }, timeoutMs);
        pending.set(key, e);
        Promise.resolve().then(function () { return h(msg, state); }).then(
          function (r) { settle(key, Object.assign({ v: 1, id: id, ok: true }, r || {})); },
          function (err) { settle(key, { v: 1, id: id, ok: false, error: String((err && err.message) || err) }); }
        );
      });
    }

    function setLevel(l) {
      if (l !== 'read' && l !== 'tap' && l !== 'type') return false;
      state.level = l;
      state.killed = false;
      logEntry('', 'level', 'allow', l, '');
      return true;
    }

    return {
      dispatch: dispatch,
      setLevel: setLevel,
      kill: function () { return kill(''); },
      level: function () { return state.level; },
      killed: function () { return state.killed; },
      note: function (op, decision, reason, origin) { logEntry('', op, decision, reason, origin); },
      log: function () { return log.slice(); },
      pendingCount: function () { return pending.size; }
    };
  }

  var api = { RANK: RANK, OPS: OPS, KEYS: KEYS, NATIVE_OPS: NATIVE_OPS, LOG_MAX: LOG_MAX, decide: decide, isSensitive: isSensitive, createBus: createBus };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.SimBus = api;
})(typeof window !== 'undefined' ? window : null);
