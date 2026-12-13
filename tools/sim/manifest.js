/* Flux-Sim S1: schema manifest v1 ของแอปในระบบจำลอง + ตัวตรวจ (ใช้ได้ทั้ง node และเบราว์เซอร์)
 *  - เพิ่มแอปด้วยไฟล์ JSON ใหม่ใน tools/sim/apps/ โดยไม่แก้เชลล์
 *  - ทุกฟิลด์ที่ไม่รู้จัก, ค่าผิดชนิด, id ซ้ำ, path ที่ไม่ปลอดภัย หรือ op ที่ไม่อยู่ในหัวข้อ 12 ถูกปฏิเสธ
 *  - origin เป็นทางเลือก ถ้าใส่ต้องเป็น 127.0.0.1 หรือ localhost เท่านั้น (ไม่มีโฮสต์ภายนอกใน manifest)
 */
(function (root) {
  'use strict';
  var OPS = (typeof module !== 'undefined' && module.exports)
    ? require('./bus.js').OPS
    : root.SimBus.OPS;

  var REQUIRED = ['v', 'id', 'name', 'path', 'icon', 'accent', 'ops', 'offline'];
  var ALLOWED_KEYS = REQUIRED.concat(['origin', 'accepts']);
  var ICONS = { lobby: '◈', chat: '◉', spark: '◇', ring: '◎', block: '▣', half: '◐' };
  var ACCENTS = ['cyan', 'pink'];
  var ID_RE = /^[a-z][a-z0-9-]{1,31}$/;
  var PATH_RE = /^[a-z0-9][a-z0-9_-]{0,63}\.html$/;
  var GAME_PATH_RE = /^games\/[a-z0-9][a-z0-9_-]{0,63}\/index\.html$/;   // S4: หน้าเกมในโฟลเดอร์ games/<slug>/
  var ORIGIN_RE = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d{1,5})?$/;
  var MAX_OPS = 12;

  function isPlainObject(x) { return x !== null && typeof x === 'object' && !Array.isArray(x); }

  // คืนรายการข้อผิดพลาด ว่างหมายถึงผ่าน
  function validate(m) {
    var errors = [];
    if (!isPlainObject(m)) return ['not-object'];
    Object.keys(m).forEach(function (k) { if (ALLOWED_KEYS.indexOf(k) < 0) errors.push('unknown-key:' + k); });
    REQUIRED.forEach(function (k) { if (!Object.prototype.hasOwnProperty.call(m, k)) errors.push('missing:' + k); });
    if (m.v !== 1) errors.push('bad-version');
    if (typeof m.id !== 'string' || !ID_RE.test(m.id)) errors.push('bad-id');
    if (typeof m.name !== 'string' || m.name.trim().length < 1 || m.name.length > 40) errors.push('bad-name');
    if (typeof m.path !== 'string' || !(PATH_RE.test(m.path) || GAME_PATH_RE.test(m.path))) errors.push('bad-path');
    if (typeof m.icon !== 'string' || !Object.prototype.hasOwnProperty.call(ICONS, m.icon)) errors.push('bad-icon');
    if (ACCENTS.indexOf(m.accent) < 0) errors.push('bad-accent');
    if (!Array.isArray(m.ops) || m.ops.length < 1 || m.ops.length > MAX_OPS) {
      errors.push('bad-ops');
    } else {
      var seen = {};
      m.ops.forEach(function (op) {
        if (typeof op !== 'string' || !Object.prototype.hasOwnProperty.call(OPS, op)) errors.push('unknown-op:' + String(op));
        else if (seen[op]) errors.push('dup-op:' + op);
        seen[op] = true;
      });
    }
    if (typeof m.offline !== 'boolean') errors.push('bad-offline');
    if (Object.prototype.hasOwnProperty.call(m, 'accepts')) {
      if (!Array.isArray(m.accepts) || m.accepts.length > MAX_OPS) errors.push('bad-accepts');
      else {
        var seenA = {};
        m.accepts.forEach(function (op) {
          if (typeof op !== 'string' || !Object.prototype.hasOwnProperty.call(OPS, op)) errors.push('unknown-accept:' + String(op));
          else if (seenA[op]) errors.push('dup-accept:' + op);
          seenA[op] = true;
        });
      }
    }
    if (Object.prototype.hasOwnProperty.call(m, 'origin') && (typeof m.origin !== 'string' || !ORIGIN_RE.test(m.origin))) errors.push('bad-origin');
    return errors;
  }

  // ตรวจทั้งรายการ: แยกที่รับได้และที่ถูกปฏิเสธ (id ซ้ำ ตัวหลังถูกปฏิเสธ)
  function validateList(list) {
    var ok = [], rejected = [], ids = {};
    (Array.isArray(list) ? list : []).forEach(function (m, i) {
      var errors = validate(m);
      var id = isPlainObject(m) ? m.id : undefined;
      if (!errors.length && ids[id]) errors.push('dup-id');
      if (errors.length) rejected.push({ index: i, id: id, errors: errors });
      else { ids[id] = true; ok.push(m); }
    });
    return { ok: ok, rejected: rejected };
  }

  function glyph(name) { return Object.prototype.hasOwnProperty.call(ICONS, name) ? ICONS[name] : '?'; }
  var api = { REQUIRED: REQUIRED, ICONS: Object.keys(ICONS), ACCENTS: ACCENTS, glyph: glyph, validate: validate, validateList: validateList };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SimManifest = api;
})(typeof window !== 'undefined' ? window : globalThis);
