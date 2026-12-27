/* ตัวเล่นเกม NDS (น่ารักและเล่นง่าย): ปุ่มสัมผัส ปุ่มคีย์บอร์ด เสียง ภาพรูปถ่าย และการตั้งค่า
   ทำงานผ่านสัญญาแกน (core-contract.js) เท่านั้น: setKeys(mask), audioBuffer(), reset() เป็นตัวเลือก
   ถ้าแกนไม่มีฟังก์ชันเหล่านี้ ตัวเล่นจะบอกในหน้าตั้งค่าและไม่ผิดพลาด */
var NDS_PLAYER = (function () {
  /* บิตปุ่มตามลำดับ KEYINPUT ของ DS (1 = กด) */
  var BITS = { A: 0, B: 1, SELECT: 2, START: 3, RIGHT: 4, LEFT: 5, UP: 6, DOWN: 7, R: 8, L: 9, X: 10, Y: 11 };
  var NAMES = { A: 'A', B: 'B', X: 'X', Y: 'Y', L: 'L', R: 'R', START: 'เริ่ม', SELECT: 'เลือก', UP: 'บน', DOWN: 'ล่าง', LEFT: 'ซ้าย', RIGHT: 'ขวา' };
  /* คีย์บอร์ด (ใช้ e.code จึงไม่ขึ้นกับภาษาของแป้น) */
  var DEFAULT_BINDS = {
    UP: 'ArrowUp', DOWN: 'ArrowDown', LEFT: 'ArrowLeft', RIGHT: 'ArrowRight',
    A: 'KeyX', B: 'KeyZ', X: 'KeyS', Y: 'KeyA', L: 'KeyQ', R: 'KeyW',
    START: 'Enter', SELECT: 'Backspace'
  };
  var binds = copyBinds(DEFAULT_BINDS);       /* การกระทำ -> รหัสแป้น (ตั้งค่าได้) */
  var waitingFor = null;                       /* การกระทำที่กำลังรอให้กดปุ่มใหม่ */
  /* D-pad is the visual default from the approved reference; stick remains selectable in settings. */
  var DEFAULTS = { volume: 0.6, showFps: true, smooth: false, screenView: 'controller', showPreview: true, toolbarExpanded: true, controlMode: 'dpad', stickAutoHide: true, graphics: 'performance' };
  /* จอยเกมตามมาตรฐาน Gamepad API (ปุ่มล่างของจอยเกมคือ B ของ DS) */
  var PAD_MAP = { 0: 'B', 1: 'A', 2: 'Y', 3: 'X', 4: 'L', 5: 'R', 8: 'SELECT', 9: 'START', 12: 'UP', 13: 'DOWN', 14: 'LEFT', 15: 'RIGHT' };
  var settings = { volume: DEFAULTS.volume, showFps: DEFAULTS.showFps, smooth: DEFAULTS.smooth, screenView: DEFAULTS.screenView, showPreview: DEFAULTS.showPreview, toolbarExpanded: DEFAULTS.toolbarExpanded, controlMode: DEFAULTS.controlMode, stickAutoHide: DEFAULTS.stickAutoHide, graphics: DEFAULTS.graphics };
  var io = { get: null, put: null, toast: function () {} };
  var built = false, playing = false, paused = false;
  var held = {};              /* ชื่อปุ่ม -> จำนวนแหล่งที่กดอยู่ (คีย์บอร์ดและสัมผัส) */
  var stickHeld = {};
  var stickPointerId = null, stickOriginX = 0, stickOriginY = 0, stickHideTimer = 0;
  var fullscreenTicket = 0;
  var core = null, title = '';
  var ac = null, gain = null, nextAt = 0, audioCalls = 0, audioAvailable = false;
  var romKey = null, curId = null, ready = true, saveTimer = 0, lastSum = -1;   /* เซฟของเกม: คีย์ IndexedDB และสถานะการโหลด */
  var touchDown = false, touchX = 0, touchY = 0, touchPointerId = null;                  /* จอสัมผัส (จอล่าง 256x192) */
  var padHeld = {};                                               /* ปุ่มจากจอยเกมในเฟรมนี้ */

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function iconButton(id, label, markup, extraClass) {
    var b = el('button', 'np-btn np-tool' + (extraClass ? ' ' + extraClass : ''));
    b.type = 'button'; b.id = id; b.setAttribute('aria-label', label); b.title = label;
    b.innerHTML = markup;
    return b;
  }
  function iconSvg(name) {
    var start = '<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false">';
    var end = '</svg>';
    var icons = {
      tape: '<path d="M4 10h21l-5-5m5 5-5 5M28 22H7l5-5m-5 5 5 5"/><path d="M8 7h4m8 10h4"/>',
      swap: '<path d="M4 10h23l-5-5M28 22H5l5 5"/><path d="m22 5 5 5-5 5M10 17l-5 5 5 5"/>',
      save: '<path d="M5 3h19l5 5v21H3V3z"/><path d="M9 3v9h14V3M9 29V18h14v11"/><path d="M12 22h8"/>',
      load: '<path d="M16 3v17m-7-7 7 7 7-7"/><path d="M5 21v7h22v-7"/>',
      play: '<path d="M9 5v22l18-11z"/>',
      pause: '<path d="M8 5h6v22H8zM19 5h6v22h-6z"/>',
      camera: '<path d="M4 10h6l2-4h8l2 4h6v17H4z"/><circle cx="16" cy="18" r="6"/><circle cx="16" cy="18" r="2"/>',
      fan: '<path class="np-fan-petal" d="M16 15C10 13 9 5 14 4c4-1 5 5 2 11z"/><path class="np-fan-petal" d="M17 16c2-6 10-7 11-2 1 4-5 5-11 2z"/><path class="np-fan-petal" d="M16 17c6 2 7 10 2 11-4 1-5-5-2-11z"/><path class="np-fan-petal" d="M15 16C13 22 5 23 4 18c-1-4 5-5 11-2z"/><circle cx="16" cy="16" r="3"/>',
      gear: '<path d="M13 3h6l1 4 3 1 3-2 3 5-3 3v4l3 3-3 5-4-2-3 1-1 4h-6l-1-4-3-1-3 2-3-5 3-3v-4l-3-3 3-5 4 2 3-1z"/><circle cx="16" cy="16" r="5"/>',
      reset: '<circle cx="16" cy="17" r="11"/><path d="M16 7V3l5 3-5 3"/><path class="np-reset-needle" d="M16 17l6-7"/><circle cx="16" cy="17" r="2"/>',
      stick: '<path d="M16 3c-4 0-5 5 0 10 5-5 4-10 0-10zM29 16c0-4-5-5-10 0 5 5 10 4 10 0zM16 29c4 0 5-5 0-10-5 5-4 10 0 10zM3 16c0 4 5 5 10 0-5-5-10-4-10 0z"/><circle cx="16" cy="16" r="3"/>',
      monitor: '<rect x="3" y="5" width="26" height="19" rx="3"/><path d="M11 29h10M16 24v5"/>'
    };
    return start + (icons[name] || icons.monitor) + end;
  }

  /* ---------- การตั้งค่า (เก็บไว้ในเครื่อง) ---------- */
  function loadSettings() {
    if (!io.get) return Promise.resolve();
    return io.get('nds:settings').then(function (v) {
      if (v && typeof v === 'object') {
        if (typeof v.volume === 'number') settings.volume = Math.max(0, Math.min(1, v.volume));
        if (typeof v.showFps === 'boolean') settings.showFps = v.showFps;
        if (typeof v.smooth === 'boolean') settings.smooth = v.smooth;
        if (v.graphics === 'performance' || v.graphics === 'balanced' || v.graphics === 'smooth') { settings.graphics = v.graphics; settings.smooth = v.graphics === 'smooth'; }
        else if (typeof v.smooth === 'boolean') settings.graphics = v.smooth ? 'smooth' : 'balanced';
        /* Migrate legacy saved values into one of the two separate pages. */
        settings.screenView = (v.screenView === 'touch' || v.screenView === 'screen2') ? 'touch' : 'controller';
        if (typeof v.showPreview === 'boolean') settings.showPreview = v.showPreview;
        if (typeof v.toolbarExpanded === 'boolean') settings.toolbarExpanded = v.toolbarExpanded;
        /* Migrate installations that saved the older stick-first layout to the approved D-pad reference once. */
        if (v.controlModeVersion === 2) {
          if (v.controlMode === 'stick' || v.controlMode === 'dpad') settings.controlMode = v.controlMode;
        } else {
          settings.controlMode = 'dpad';
        }
        if (typeof v.stickAutoHide === 'boolean') settings.stickAutoHide = v.stickAutoHide;
        if (v.binds && typeof v.binds === 'object') {
          Object.keys(DEFAULT_BINDS).forEach(function (k) {
            if (typeof v.binds[k] === 'string') binds[k] = v.binds[k];
          });
        }
      }
    }).then(function (v) {
      if (!v || v.controlModeVersion !== 2) saveSettings();
    }).catch(function () {});
  }
  function saveSettings() {
    if (io.put) io.put('nds:settings', { volume: settings.volume, showFps: settings.showFps, smooth: settings.graphics === 'smooth', graphics: settings.graphics, screenView: settings.screenView, showPreview: settings.showPreview, toolbarExpanded: settings.toolbarExpanded, controlModeVersion: 2, controlMode: settings.controlMode, stickAutoHide: settings.stickAutoHide, binds: copyBinds(binds) }).catch(function () {});
  }
  function setScreenView(view) {
    if (view !== 'controller' && view !== 'touch') return;
    if (settings.screenView === view) return;
    /* Release stylus input before hiding its canvas; keep the emulator session alive. */
    touchDown = false; touchPointerId = null;
    if (core && typeof core.setTouch === 'function') core.setTouch(0, 0, false);
    var cursor = $('np-stylus-cursor'); if (cursor) cursor.classList.remove('on');
    var panel = $('np-set'); if (panel) panel.hidden = true;
    settings.screenView = view;
    applySettings(); saveSettings();
  }
  function applySettings() {
    if (gain) gain.gain.value = settings.volume;
    var fps = $('fps'); if (fps) fps.hidden = !settings.showFps;
    var pair = $('np-screen-pair');
    if (pair) {
      pair.classList.toggle('np-view-controller', settings.screenView === 'controller');
      pair.classList.toggle('np-view-touch', settings.screenView === 'touch');
    }
    /* Paint the selected display plus its opposite preview; hiding the preview also stops its canvas uploads. */
    var topCanvas = $('screen-top'), bottomCanvas = $('screen-bottom');
    var topIsMain = settings.screenView === 'controller';
    if (topCanvas) {
      topCanvas.classList.toggle('np-main-screen', topIsMain);
      topCanvas.classList.toggle('np-preview-screen', !topIsMain);
      topCanvas.setAttribute('data-nds-active', topIsMain || settings.showPreview ? 'true' : 'false');
    }
    if (bottomCanvas) {
      bottomCanvas.classList.toggle('np-main-screen', !topIsMain);
      bottomCanvas.classList.toggle('np-preview-screen', topIsMain);
      bottomCanvas.setAttribute('data-nds-active', !topIsMain || settings.showPreview ? 'true' : 'false');
    }
    var viewHost = $('play');
    if (viewHost) {
      viewHost.classList.toggle('np-view-controller', settings.screenView === 'controller');
      viewHost.classList.toggle('np-view-touch', settings.screenView === 'touch');
    }
    var prev = $('np-view-prev'), next = $('np-view-next');
    if (prev) { prev.disabled = settings.screenView === 'controller'; prev.setAttribute('aria-disabled', prev.disabled ? 'true' : 'false'); }
    if (next) { next.disabled = settings.screenView === 'touch'; next.setAttribute('aria-disabled', next.disabled ? 'true' : 'false'); }
    var viewLabel = $('np-view-label');
    if (viewLabel) viewLabel.textContent = settings.screenView === 'controller' ? 'จอหลัก: จอบน' : 'จอหลัก: จอล่าง';
    var previewToggle = $('np-preview-toggle');
    if (previewToggle) { previewToggle.setAttribute('aria-pressed', settings.showPreview ? 'true' : 'false'); previewToggle.title = settings.showPreview ? 'ซ่อนจอแสดงผลย่อ' : 'แสดงจอแสดงผลย่อ'; previewToggle.classList.toggle('np-selected', settings.showPreview); }
    var toolbar = $('np-toolbar'), menuToggle = $('np-menu-toggle');
    if (toolbar) toolbar.classList.toggle('is-collapsed', !settings.toolbarExpanded);
    if (menuToggle) { menuToggle.setAttribute('aria-expanded', settings.toolbarExpanded ? 'true' : 'false'); menuToggle.title = settings.toolbarExpanded ? 'พับแถบเครื่องมือ' : 'กางแถบเครื่องมือ'; }
    var screenSwap = $('np-screen-swap');
    if (screenSwap) { screenSwap.setAttribute('aria-label', topIsMain ? 'สลับไปจอสัมผัส' : 'สลับไปจอบน'); screenSwap.title = topIsMain ? 'สลับไปจอสัมผัส' : 'สลับไปจอบน'; }
    var inputMode = $('np-control-toggle');
    if (inputMode) { var usingStick = settings.controlMode === 'stick'; inputMode.setAttribute('aria-pressed', usingStick ? 'true' : 'false'); inputMode.title = usingStick ? 'เปลี่ยนเป็น D-pad' : 'เปลี่ยนเป็นจอยสติ๊ก'; inputMode.classList.toggle('np-selected', usingStick); }
    var screenHint = $('np-screen-hint');
    if (screenHint) screenHint.textContent = settings.screenView === 'controller'
      ? 'หน้า 1 · จอเกมพร้อมจอยสติ๊กและปุ่มควบคุมในหน้าจอเดียวกัน'
      : 'หน้า 2 · จอสัมผัสเต็มพื้นที่ · แตะและลากเพื่อใช้ปากกา DS';
    var host = $('play');
    if (host) {
      host.classList.toggle('np-control-stick', settings.controlMode === 'stick');
      host.classList.toggle('np-control-dpad', settings.controlMode === 'dpad');
      host.classList.toggle('np-performance', settings.graphics === 'performance');
      host.classList.toggle('np-smooth', settings.graphics === 'smooth');
      host.classList.toggle('np-preview-hidden', !settings.showPreview);
    }
    var canvases = document.querySelectorAll('.np-screen-canvas');
    for (var i = 0; i < canvases.length; i++) canvases[i].classList.toggle('np-smooth', settings.graphics === 'smooth');
    var mode = $('np-control-mode'); if (mode) mode.value = settings.controlMode;
    var autoHide = $('np-stick-autohide'); if (autoHide) autoHide.checked = settings.stickAutoHide;
    var graphics = $('np-graphics-mode'); if (graphics) graphics.value = settings.graphics;
    var smoothBox = $('np-smooth'); if (smoothBox) smoothBox.checked = settings.graphics === 'smooth';
    var zone = $('np-stick-zone');
    if (zone) {
      if (settings.controlMode !== 'stick') { zone.classList.remove('visible', 'active'); clearTimeout(stickHideTimer); }
      else if (!settings.stickAutoHide) { clearTimeout(stickHideTimer); zone.classList.add('visible'); }
    }
    var volume = $('np-volume'); if (volume) volume.disabled = !audioAvailable;
    var audioHint = $('np-audio-hint');
    if (audioHint) audioHint.textContent = audioAvailable ? 'เสียงพร้อมใช้งาน' : 'เสียงยังไม่รองรับในแกน Rust รุ่นนี้';
  }

  /* ---------- ปุ่ม ---------- */
  function copyBinds(src) {
    var out = {};
    Object.keys(src).forEach(function (k) { out[k] = src[k]; });
    return out;
  }
  /* รหัสแป้น -> การกระทำ (ใช้เมื่อกดแป้นจริง) */
  function nameForCode(code) {
    var found = null;
    Object.keys(binds).forEach(function (k) { if (binds[k] === code) found = k; });
    return found;
  }
  function press(name) { held[name] = (held[name] || 0) + 1; }
  function release(name) {
    if (!held[name]) return;
    held[name]--;
    if (held[name] <= 0) delete held[name];
  }
  function pollGamepads() {
    var list = (navigator.getGamepads && navigator.getGamepads()) || [];
    var now = {};
    for (var i = 0; i < list.length; i++) {
      var g = list[i];
      if (!g) continue;
      var btns = g.buttons || [];
      for (var b = 0; b < btns.length; b++) {
        if (btns[b] && btns[b].pressed && PAD_MAP[b]) now[PAD_MAP[b]] = true;
      }
      var ax = g.axes || [];
      if (ax[0] < -0.5) now.LEFT = true;
      if (ax[0] > 0.5) now.RIGHT = true;
      if (ax[1] < -0.5) now.UP = true;
      if (ax[1] > 0.5) now.DOWN = true;
    }
    padHeld = now;
  }
  function mask() {
    var m = 0;
    Object.keys(held).forEach(function (name) { if (BITS[name] !== undefined && held[name] > 0) m |= (1 << BITS[name]); });
    Object.keys(stickHeld).forEach(function (name) { if (BITS[name] !== undefined && stickHeld[name]) m |= (1 << BITS[name]); });
    Object.keys(padHeld).forEach(function (name) { if (BITS[name] !== undefined) m |= (1 << BITS[name]); });
    return m;
  }
  function onKeyDown(e) {
    if (waitingFor) return;
    if (!playing || (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName))) return;
    if (e.target && e.target.tagName === 'BUTTON' && (e.code === 'Enter' || e.code === 'Space')) return;
    var name = nameForCode(e.code);
    if (!name) return;
    e.preventDefault();
    if (!e.repeat) press(name);
  }
  function onKeyUp(e) {
    var name = nameForCode(e.code);
    if (name) release(name);
  }
  function releaseStick(hideNow) {
    stickPointerId = null; stickHeld = {};
    var zone = $('np-stick-zone'), knob = $('np-stick-knob');
    if (knob) knob.style.transform = 'translate(0px,0px)';
    clearTimeout(stickHideTimer);
    if (!zone) return;
    zone.classList.remove('active');
    if (hideNow || settings.controlMode !== 'stick') zone.classList.remove('visible');
    else if (settings.stickAutoHide) stickHideTimer = window.setTimeout(function () {
      if (stickPointerId === null && settings.stickAutoHide && settings.controlMode === 'stick') zone.classList.remove('visible');
    }, 1900);
    else zone.classList.add('visible');
  }
  function releaseAll() { held = {}; releaseStick(false); }
  function bindStick(zone, base, knob) {
    function move(e) {
      if (stickPointerId === null || e.pointerId !== stickPointerId) return;
      e.preventDefault();
      var dx = e.clientX - stickOriginX, dy = e.clientY - stickOriginY;
      var len = Math.sqrt(dx * dx + dy * dy), radius = 46;
      if (len > radius) { dx *= radius / len; dy *= radius / len; }
      knob.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px)';
      var nx = dx / radius, ny = dy / radius, next = {}, dead = 0.24;
      if (nx < -dead) next.LEFT = true; if (nx > dead) next.RIGHT = true;
      if (ny < -dead) next.UP = true; if (ny > dead) next.DOWN = true;
      stickHeld = next;
    }
    function down(e) {
      if (settings.controlMode !== 'stick' || !playing || paused || stickPointerId !== null) return;
      e.preventDefault(); clearTimeout(stickHideTimer);
      stickPointerId = e.pointerId; stickOriginX = e.clientX; stickOriginY = e.clientY;
      var r = zone.getBoundingClientRect();
      base.style.left = (e.clientX - r.left) + 'px'; base.style.top = (e.clientY - r.top) + 'px';
      zone.classList.add('visible', 'active');
      try { zone.setPointerCapture(e.pointerId); } catch (err) {}
      move(e);
    }
    function up(e) { if (stickPointerId === null || (e && e.pointerId !== stickPointerId)) return; releaseStick(false); }
    zone.addEventListener('pointerdown', down); zone.addEventListener('pointermove', move);
    zone.addEventListener('pointerup', up); zone.addEventListener('pointercancel', up); zone.addEventListener('lostpointercapture', up);
  }

  /* ---------- เสียง ---------- */
  function ensureAudio() {
    if (ac) {
      if (ac.state === 'suspended') {
        try { var resumed = ac.resume(); if (resumed && resumed.catch) resumed.catch(function () {}); } catch (e) {}
      }
      return;
    }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      ac = new AC();
      gain = ac.createGain();
      gain.gain.value = settings.volume;
      gain.connect(ac.destination);
      nextAt = 0;
      if (ac.state === 'suspended') {
        try { var started = ac.resume(); if (started && started.catch) started.catch(function () {}); } catch (e) {}
      }
    } catch (e) { ac = null; gain = null; }
  }
  /* Call synchronously from the cartridge tap, before IndexedDB's async ROM read. */
  function unlockAudio() { ensureAudio(); }
  function pushAudio(samples) {
    if (!ac || !gain || !samples || !samples.length) return;
    var frames = samples.length >> 1;
    if (!frames) return;
    var buf = ac.createBuffer(2, frames, NDS_CORE.AUDIO_RATE);
    var L = buf.getChannelData(0), R = buf.getChannelData(1);
    for (var i = 0; i < frames; i++) {
      L[i] = samples[2 * i] / 32768;
      R[i] = samples[2 * i + 1] / 32768;
    }
    var now = ac.currentTime;
    if (nextAt < now) nextAt = now + 0.05;      /* เสียงขาด: เริ่มใหม่เล็กน้อย */
    if (nextAt - now > 0.25) return;            /* ค้างเกินไป: ทิ้งเพื่อให้ตอบสนองไว */
    var src = ac.createBufferSource();
    src.buffer = buf;
    src.connect(gain);
    src.start(nextAt);
    nextAt += buf.duration;
  }

  /* ---------- ภาพ: บันทึกหน้าจอเป็นรูป ---------- */
  function screenshot() {
    var c = $('screen');
    if (!c) return;
    var safe = (title || 'game').replace(/[^\w\u0E00-\u0E7F-]+/g, '_').slice(0, 40);
    var stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    var name = 'NINO-DS-' + safe + '-' + stamp + '.png';
    if (NDS_NATIVE.inApp()) {
      if (!NDS_NATIVE.supported()) { io.toast('แอปรุ่นนี้ยังบันทึกรูปไม่ได้ค่ะ อัปเดตแอปก่อนนะคะ'); return; }
      var dataUrl;
      try { dataUrl = c.toDataURL('image/png'); }
      catch (e) { io.toast('บันทึกรูปไม่ได้ค่ะ'); return; }
      var saving = NDS_NATIVE.saveDataUrl(name, 'image/png', dataUrl);
      if (!saving) { io.toast('แอปรุ่นนี้ยังบันทึกรูปไม่ได้ค่ะ อัปเดตแอปก่อนนะคะ'); return; }
      saving.then(function (r) {
        io.toast(r.saved ? 'บันทึกรูปแล้วค่ะ' : 'ยังไม่ได้บันทึก: ' + r.why);
      }).catch(function () { io.toast('บันทึกรูปไม่ได้ค่ะ'); });
      return;
    }
    c.toBlob(function (blob) {
      if (!blob) { io.toast('บันทึกรูปไม่ได้ค่ะ'); return; }
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      io.toast('บันทึกรูปแล้วค่ะ');
    });
  }

  /* ---------- หน้าตั้งค่าและปุ่มต่างๆ ---------- */
  function supportRows() {
    var rows = [];
    var c = core || {};
    var items = [
      { k: 'setKeys', label: 'ส่งปุ่มให้แกน (setKeys)' },
      { k: 'audioBuffer', label: 'ส่งเสียงออก (audioBuffer)' },
      { k: 'reset', label: 'รีเซ็ตเครื่อง (reset)' },
      { k: 'status', label: 'ข้อมูลสถานะ (status)' },
      { k: 'setTouch', label: 'จอสัมผัส (setTouch)' },
      { k: 'saveData', label: 'บันทึกเซฟ (saveData)' },
      { k: 'loadSaveData', label: 'โหลดเซฟ (loadSaveData)' },
      { k: 'saveState', label: 'บันทึกสถานะ (saveState)' },
      { k: 'loadState', label: 'โหลดสถานะ (loadState)' }
    ];
    items.forEach(function (it) {
      var has = typeof c[it.k] === 'function';
      rows.push(it.label + ': ' + (has ? 'มี' : 'ยังไม่มี'));
    });
    return rows;
  }
  function renderBinds() {
    var box = $('np-binds');
    if (!box) return;
    box.innerHTML = '';
    Object.keys(DEFAULT_BINDS).forEach(function (name) {
      var row = el('div', 'np-bind-row');
      row.appendChild(el('span', '', (NAMES[name] || name) + ': '));
      var btn = el('button', 'np-btn', waitingFor === name ? 'กดปุ่มใหม่...' : (binds[name] || '-'));
      btn.type = 'button';
      btn.setAttribute('data-bind', name);
      btn.addEventListener('click', function () { waitingFor = name; renderBinds(); });
      row.appendChild(btn);
      box.appendChild(row);
    });
    if (waitingFor) {
      var cancel = el('button', 'np-btn np-bind-cancel', 'ยกเลิกการเปลี่ยนปุ่ม');
      cancel.type = 'button'; cancel.id = 'np-bind-cancel';
      cancel.addEventListener('click', function () { waitingFor = null; renderBinds(); });
      box.appendChild(cancel);
    }
  }
  /* ตอนรอปุ่มใหม่: แป้นที่กดจะถูกผูกกับการกระทำนั้น (Escape ยกเลิก); ถ้าแป้นนั้นเคยผูกอยู่ จะถูกย้ายมา */
  function captureBind(e) {
    if (!waitingFor) return;
    e.preventDefault(); e.stopPropagation();
    if (e.code === 'Escape') { waitingFor = null; renderBinds(); return; }
    Object.keys(binds).forEach(function (k) { if (binds[k] === e.code) binds[k] = ''; });
    binds[waitingFor] = e.code;
    waitingFor = null;
    saveSettings(); renderBinds();
    io.toast('ตั้งปุ่มใหม่แล้วค่ะ');
  }
  function refreshSupport() {
    var box = $('np-support');
    if (!box) return;
    box.innerHTML = '';
    supportRows().forEach(function (t) { box.appendChild(el('li', '', t)); });
  }
  function build() {
    if (built) return;
    built = true;
    var host = $('play');
    if (!host) return;
    /* สไตล์ตัวเล่นทั้งหมดอยู่ในไฟล์ player.css ลิงก์ครั้งเดียวต่อหน้า */
    if (!document.querySelector('link[data-np-css]')) {
      var npCss = el('link'); npCss.rel = 'stylesheet'; npCss.href = 'player.css'; npCss.setAttribute('data-np-css', '');
      document.head.appendChild(npCss);
    }
    var playBar = document.querySelector('.play-bar');
    if (playBar && !$('np-view-switch')) {
      var viewSwitch = el('div', 'np-view-switch'); viewSwitch.id = 'np-view-switch';
      viewSwitch.setAttribute('role', 'group'); viewSwitch.setAttribute('aria-label', 'เลือกหน้าจอเกม');
      var prev = el('button', 'np-view-arrow', '‹');
      prev.type = 'button'; prev.id = 'np-view-prev';
      prev.setAttribute('aria-label', 'กลับไปหน้าจอจอยสติ๊ก'); prev.title = 'หน้าก่อน · จอจอยสติ๊ก';
      prev.addEventListener('click', function () { setScreenView('controller'); });
      var label = el('span', 'np-view-label', '1 / 2 · จอจอยสติ๊ก'); label.id = 'np-view-label';
      var next = el('button', 'np-view-arrow', '›');
      next.type = 'button'; next.id = 'np-view-next';
      next.setAttribute('aria-label', 'ไปหน้าจอสัมผัส'); next.title = 'หน้าถัดไป · จอสัมผัส';
      next.addEventListener('click', function () { setScreenView('touch'); });
      viewSwitch.appendChild(prev); viewSwitch.appendChild(label); viewSwitch.appendChild(next);
      var fpsNode = $('fps');
      if (fpsNode) playBar.insertBefore(viewSwitch, fpsNode); else playBar.appendChild(viewSwitch);
    }
    var tvFrame = document.querySelector('.frame');
    if (tvFrame && !tvFrame.classList.contains('np-tv')) {
      tvFrame.classList.add('np-tv');
      var tvKnobs = el('div', 'np-tv-knobs'); tvKnobs.setAttribute('aria-hidden', 'true');
      tvKnobs.appendChild(el('span', 'np-knob')); tvKnobs.appendChild(el('span', 'np-grill')); tvKnobs.appendChild(el('span', 'np-knob'));
      tvFrame.appendChild(tvKnobs);
    }

    var bar = el('div', 'np-bar'); bar.id = 'np-toolbar';
    var menuBtn = iconButton('np-menu-toggle', 'กางหรือพับแถบเครื่องมือ', iconSvg('tape'), 'np-menu-toggle');
    menuBtn.setAttribute('aria-expanded', settings.toolbarExpanded ? 'true' : 'false');
    menuBtn.addEventListener('click', function () { settings.toolbarExpanded = !settings.toolbarExpanded; applySettings(); saveSettings(); });
    bar.appendChild(menuBtn);
    var items = el('div', 'np-bar-items'); items.id = 'np-bar-items';
    var swapBtn = iconButton('np-screen-swap', 'สลับจอหลัก', iconSvg('swap'));
    swapBtn.addEventListener('click', function () { setScreenView(settings.screenView === 'controller' ? 'touch' : 'controller'); });
    var stSaveBtn = iconButton('np-state-save', 'บันทึกสถานะ', iconSvg('save'));
    stSaveBtn.addEventListener('click', function () {
      if (!core || typeof core.saveState !== 'function' || !curId) return;
      var bytes = core.saveState();
      if (!bytes || !bytes.length) { io.toast('แกนยังไม่ส่งสถานะออกมาค่ะ'); return; }
      io.put('state:' + curId, new Uint8Array(bytes)).then(function () { io.toast('บันทึกสถานะแล้วค่ะ'); })
        .catch(function () { io.toast('บันทึกสถานะไม่สำเร็จ'); });
    });
    var stLoadBtn = iconButton('np-state-load', 'โหลดสถานะ', iconSvg('load'));
    stLoadBtn.addEventListener('click', function () {
      if (!core || typeof core.loadState !== 'function' || !curId) return;
      io.get('state:' + curId).then(function (b) {
        if (!b) { io.toast('ยังไม่มีสถานะที่บันทึกไว้ค่ะ'); return; }
        var restored = core.loadState(new Uint8Array(b));
        io.toast(restored ? 'โหลดสถานะแล้วค่ะ' : 'ไฟล์สถานะไม่ถูกต้องหรือไม่เข้ากับแกนนี้ค่ะ');
      }).catch(function () { io.toast('โหลดสถานะไม่สำเร็จ'); });
    });
    var playBtn = iconButton('np-play', 'เล่นต่อ', iconSvg('play'));
    playBtn.addEventListener('click', function () { setPaused(false, true); });
    var pauseBtn = iconButton('np-pause', 'หยุดชั่วคราว', iconSvg('pause'));
    pauseBtn.addEventListener('click', function () { setPaused(true, true); });
    var shotBtn = iconButton('np-screenshot', 'ถ่ายภาพหน้าจอ', iconSvg('camera'));
    shotBtn.addEventListener('click', screenshot);
    var fullBtn = iconButton('np-fullscreen', 'เปิดเต็มจอ', iconSvg('fan'));
    fullBtn.addEventListener('click', function () { toggleGameFullscreen(host); updateFullscreenButton(host); });
    function updateFullscreenButton(target) {
      var active = !!(document.fullscreenElement && document.fullscreenElement === target);
      fullBtn.classList.toggle('np-fan-open', active);
      fullBtn.classList.toggle('np-fan-folded', !active);
      fullBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
      fullBtn.title = active ? 'พับใบพัด / ออกจากเต็มจอ' : 'กางใบพัด / เต็มจอ';
      fullBtn.setAttribute('aria-label', fullBtn.title);
    }
    document.addEventListener('fullscreenchange', function () {
      updateFullscreenButton(host);
      if (document.fullscreenElement !== host) unlockLandscape();
    });
    var modeBtn = iconButton('np-control-toggle', 'เปลี่ยนโหมดควบคุม', iconSvg('stick'));
    modeBtn.addEventListener('click', function () { settings.controlMode = settings.controlMode === 'dpad' ? 'stick' : 'dpad'; applySettings(); saveSettings(); });
    var setBtn = iconButton('np-settings', 'ตั้งค่า', iconSvg('gear'));
    var resetBtn = iconButton('np-reset', 'รีเซ็ตเครื่อง', iconSvg('reset'));
    resetBtn.addEventListener('click', function () {
      var needle = resetBtn.querySelector('svg');
      if (needle) { needle.classList.remove('np-needle-spin'); void needle.getBoundingClientRect(); needle.classList.add('np-needle-spin'); window.setTimeout(function () { needle.classList.remove('np-needle-spin'); }, 720); }
      if (core && typeof core.reset === 'function') {
        flushSave().then(function () { core.reset(); io.toast('รีเซ็ตเครื่องแล้วค่ะ'); });
      } else io.toast('แกนนี้ยังรีเซ็ตไม่ได้ค่ะ');
    });
    [swapBtn, stSaveBtn, stLoadBtn, playBtn, pauseBtn, shotBtn, modeBtn, setBtn, resetBtn, fullBtn].forEach(function (b) { items.appendChild(b); });
    bar.appendChild(items);

    /* เค้าโครงตาม DS: กากบาทซ้าย, ปุ่มหน้า X บน Y ซ้าย A ขวา B ล่าง, L/R มุมบน, Start/Select กลาง */
    var shoulder = el('div', 'np-shoulder');
    shoulder.appendChild(touchBtn('L', '<span class="np-shoulder-arrow">‹</span><span>L</span>')); shoulder.appendChild(touchBtn('R', '<span>R</span><span class="np-shoulder-arrow">›</span>'));
    var console_ = el('div', 'np-console');
    console_.classList.add('np-kawaii');
    var controls = el('div', 'np-controls'); controls.id = 'np-controls';
    var dpad = el('div', 'np-grid3'); dpad.id = 'np-dpad';
    var dcells = [null, touchBtn('UP', ARROW_UP), null, touchBtn('LEFT', ARROW_LEFT), null, touchBtn('RIGHT', ARROW_RIGHT), null, touchBtn('DOWN', ARROW_DOWN), null];
    dcells.forEach(function (c) { dpad.appendChild(c || el('div')); });
    var face = el('div', 'np-grid3'); face.id = 'np-face';
    var fcells = [null, touchBtn('X', 'X'), null, touchBtn('Y', 'Y'), null, touchBtn('A', 'A'), null, touchBtn('B', 'B'), null];
    fcells.forEach(function (c) { face.appendChild(c || el('div')); });
    controls.appendChild(dpad); controls.appendChild(face);
    var padLabel = el('div', 'np-label', 'จอยสติ๊ก'); padLabel.setAttribute('aria-hidden', 'true');
    console_.appendChild(padLabel);
    console_.appendChild(shoulder);
    console_.appendChild(controls);
    var mid = el('div', 'np-mid'); mid.id = 'np-mid';
    mid.appendChild(touchBtn('SELECT', 'SELECT')); mid.appendChild(touchBtn('START', 'START'));
    var previewBtn = iconButton('np-preview-toggle', 'ซ่อนจอแสดงผลย่อ', iconSvg('monitor'), 'np-preview-toggle');
    previewBtn.setAttribute('aria-pressed', settings.showPreview ? 'true' : 'false');
    previewBtn.addEventListener('click', function () { settings.showPreview = !settings.showPreview; applySettings(); saveSettings(); });
    mid.appendChild(previewBtn);
    console_.appendChild(mid);
    host.appendChild(console_);
    host.appendChild(bar);
    var stickZone = el('div', 'np-stick-zone'); stickZone.id = 'np-stick-zone';
    stickZone.setAttribute('role', 'application'); stickZone.setAttribute('aria-label', 'จอยสติ๊กติดตาม');
    var stickBase = el('div', 'np-stick-base'); stickBase.id = 'np-stick-base';
    var stickKnob = el('div', 'np-stick-knob'); stickKnob.id = 'np-stick-knob';
    stickBase.appendChild(stickKnob); stickZone.appendChild(stickBase); controls.appendChild(stickZone);
    bindStick(stickZone, stickBase, stickKnob);

    var touchScreen = $('screen-bottom');
    if (touchScreen) {
      touchScreen.addEventListener('pointerdown', function (e) {
        if (settings.screenView !== 'touch') { e.preventDefault(); setScreenView('touch'); return; }
        e.preventDefault(); touchDown = true; touchPointerId = e.pointerId; moveTouch(e, touchScreen); var cursor = $('np-stylus-cursor'); if (cursor) cursor.classList.add('on');
        try { touchScreen.setPointerCapture(e.pointerId); } catch (err) { /* capture may be unavailable in an embedded browser */ }
      });
      touchScreen.addEventListener('pointermove', function (e) { if (touchDown && (touchPointerId === null || e.pointerId === touchPointerId)) moveTouch(e, touchScreen); });
      var releaseTouch = function (e) { if (touchPointerId !== null && e && e.pointerId !== touchPointerId) return; touchDown = false; touchPointerId = null; var cursor = $('np-stylus-cursor'); if (cursor) cursor.classList.remove('on'); };
      touchScreen.addEventListener('pointerup', releaseTouch);
      touchScreen.addEventListener('pointercancel', releaseTouch);
      touchScreen.addEventListener('lostpointercapture', releaseTouch);
    }
    var topScreen = $('screen-top');
    if (topScreen) topScreen.addEventListener('pointerdown', function (e) { if (settings.screenView !== 'controller') { e.preventDefault(); setScreenView('controller'); } });
    var set = el('div', 'np-set');
    set.id = 'np-set';
    set.hidden = true;
    var volLabel = el('label', '', 'ระดับเสียง');
    var vol = el('input'); vol.type = 'range'; vol.min = '0'; vol.max = '1'; vol.step = '0.05'; vol.id = 'np-volume';
    vol.setAttribute('aria-label', 'ระดับเสียง');
    vol.value = String(settings.volume);
    vol.disabled = true;
    vol.addEventListener('input', function () {
      settings.volume = parseFloat(vol.value) || 0;
      applySettings(); saveSettings();
    });
    volLabel.appendChild(vol);
    set.appendChild(volLabel);
    var audioHint = el('p', 'np-audio-hint', 'เสียงยังไม่รองรับในแกน Rust รุ่นนี้'); audioHint.id = 'np-audio-hint';
    set.appendChild(audioHint);
    var controlLabel = el('label', '', 'รูปแบบปุ่มควบคุม');
    var controlMode = el('select'); controlMode.id = 'np-control-mode';
    [['stick','จอยสติ๊กติดตาม'],['dpad','ปุ่มลูกศร']].forEach(function (item) { var opt = el('option'); opt.value = item[0]; opt.textContent = item[1]; controlMode.appendChild(opt); });
    controlMode.value = settings.controlMode;
    controlMode.addEventListener('change', function () { settings.controlMode = controlMode.value === 'dpad' ? 'dpad' : 'stick'; releaseStick(true); applySettings(); saveSettings(); });
    controlLabel.appendChild(controlMode); set.appendChild(controlLabel);
    var stickAutoLabel = el('label', '', 'ซ่อนจอยสติ๊กเมื่อไม่ได้ใช้งาน');
    var stickAuto = el('input'); stickAuto.type = 'checkbox'; stickAuto.id = 'np-stick-autohide'; stickAuto.checked = settings.stickAutoHide;
    stickAuto.addEventListener('change', function () { settings.stickAutoHide = stickAuto.checked; releaseStick(false); applySettings(); saveSettings(); });
    stickAutoLabel.appendChild(stickAuto); set.appendChild(stickAutoLabel);
    var graphicsLabel = el('label', '', 'การแสดงผลภาพ');
    var graphicsMode = el('select'); graphicsMode.id = 'np-graphics-mode';
    [['performance','ประหยัดเครื่อง (คมชัดแบบพิกเซล)'],['balanced','สมดุล'],['smooth','ขยายภาพนุ่มนวล']].forEach(function (item) { var opt = el('option'); opt.value = item[0]; opt.textContent = item[1]; graphicsMode.appendChild(opt); });
    graphicsMode.value = settings.graphics;
    graphicsMode.addEventListener('change', function () { settings.graphics = graphicsMode.value === 'smooth' || graphicsMode.value === 'balanced' ? graphicsMode.value : 'performance'; settings.smooth = settings.graphics === 'smooth'; applySettings(); saveSettings(); });
    graphicsLabel.appendChild(graphicsMode); set.appendChild(graphicsLabel);
    set.appendChild(el('p', 'np-graphics-hint', 'ปรับเฉพาะการขยายภาพและเอฟเฟกต์หน้าจอ ความละเอียดดั้งเดิมของเกมยังคงเดิม'));
    var fpsLabel = el('label', '', 'แสดง FPS');
    var fpsBox = el('input'); fpsBox.type = 'checkbox'; fpsBox.id = 'np-fps';
    fpsBox.checked = settings.showFps;
    fpsBox.addEventListener('change', function () { settings.showFps = fpsBox.checked; applySettings(); saveSettings(); });
    fpsLabel.appendChild(fpsBox); set.appendChild(fpsLabel);
    var smLabel = el('label', '', 'ภาพนุ่มนวล (ไม่ทำให้พิกเซลเบลอ ปิดไว้ = คมชัดแบบพิกเซล)');
    var smBox = el('input'); smBox.type = 'checkbox'; smBox.id = 'np-smooth';
    smBox.checked = settings.graphics === 'smooth';
    smBox.addEventListener('change', function () { settings.graphics = smBox.checked ? 'smooth' : 'performance'; settings.smooth = smBox.checked; var mode = $('np-graphics-mode'); if (mode) mode.value = settings.graphics; applySettings(); saveSettings(); });
    smLabel.appendChild(smBox); set.appendChild(smLabel);
    var help = el('div', 'np-help');
    help.appendChild(el('div', '', 'วิธีเล่น: จอยสติ๊กติดตามใช้แตะที่มุมควบคุมแล้วลาก ส่วนปุ่มลูกศรเลือกได้ในการตั้งค่า'));
    help.appendChild(el('div', '', 'จอยเกมมาตรฐานและคีย์บอร์ดยังใช้ได้ พร้อมแตะจอล่างเพื่อใช้ปากกา DS'));
    help.appendChild(el('div', '', 'เซฟจะถูกบันทึกอัตโนมัติ เมื่อแกนรองรับการบันทึกเซฟ'));
    help.appendChild(el('div', '', 'แกน Rust ใช้ HLE BIOS ภายใน ไม่ต้องเตรียมไฟล์ BIOS หรือ Firmware เพิ่ม'));
    set.appendChild(help);
    set.appendChild(el('div', '', 'ปุ่มคีย์บอร์ด (กดปุ่มที่ต้องการเปลี่ยน)'));
    var bindBox = el('div', 'np-binds'); bindBox.id = 'np-binds';
    set.appendChild(bindBox);
    var resetBinds = el('button', 'np-btn', 'คืนค่าปุ่มเดิม');
    resetBinds.type = 'button'; resetBinds.id = 'np-binds-reset';
    resetBinds.addEventListener('click', function () {
      binds = copyBinds(DEFAULT_BINDS); waitingFor = null; saveSettings(); renderBinds();
      io.toast('คืนค่าปุ่มเดิมแล้วค่ะ');
    });
    set.appendChild(resetBinds);
    var exitBtn = el('button', 'np-btn np-exit-game', 'กลับห้องสมุด');
    exitBtn.type = 'button'; exitBtn.id = 'np-exit-game';
    exitBtn.setAttribute('aria-label', 'กลับห้องสมุด NDS');
    exitBtn.addEventListener('click', function () { if (typeof window.ndsBack === 'function') window.ndsBack(); });
    set.appendChild(exitBtn);
    set.appendChild(el('div', '', 'ระบบรองรับของแกนนี้'));
    var list = el('ul'); list.id = 'np-support';
    set.appendChild(list);
    host.appendChild(set);
    setBtn.addEventListener('click', function () { set.hidden = !set.hidden; refreshSupport(); });
    updateFullscreenButton(host);
    window.addEventListener('resize', applySettings);

    /* ปุ่มคีย์บอร์ดและปุ่มสัมผัส */
    document.addEventListener('keydown', captureBind, true);
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', function () { releaseAll(); touchDown = false; touchPointerId = null; var cursor = $('np-stylus-cursor'); if (cursor) cursor.classList.remove('on'); if (core && typeof core.setTouch === 'function') core.setTouch(0, 0, false); });
    applySettings();
  }
  /* ลูกศรทิศทาง (SVG คงที่ ไม่รับข้อความจากภายนอก) */
  var ARROW_UP = '<svg viewBox="0 0 8 8" width="14" height="14" aria-hidden="true"><path d="M4 1L7 6H1Z" fill="currentColor"/></svg>';
  var ARROW_DOWN = '<svg viewBox="0 0 8 8" width="14" height="14" aria-hidden="true"><path d="M4 7L1 2H7Z" fill="currentColor"/></svg>';
  var ARROW_LEFT = '<svg viewBox="0 0 8 8" width="14" height="14" aria-hidden="true"><path d="M1 4L6 1V7Z" fill="currentColor"/></svg>';
  var ARROW_RIGHT = '<svg viewBox="0 0 8 8" width="14" height="14" aria-hidden="true"><path d="M7 4L2 7V1Z" fill="currentColor"/></svg>';
  function touchBtn(name, label) {
    var b = el('button', 'np-btn');
    if (label.charAt(0) === '<') b.innerHTML = label; else b.textContent = label;
    b.type = 'button';
    b.setAttribute('data-key', name);
    b.setAttribute('aria-label', NAMES[name] || name);
    /* pointerup และ pointerleave มักเกิดคู่กัน: ปล่อยเพียงครั้งเดียว ไม่ให้ไปหักการกดของคีย์บอร์ด */
    var isDown = false;
    var down = function (e) { e.preventDefault(); if (isDown) return; isDown = true; b.classList.add('np-on'); press(name); };
    var up = function () { if (!isDown) return; isDown = false; b.classList.remove('np-on'); release(name); };
    b.addEventListener('pointerdown', down);
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
    b.addEventListener('pointerleave', up);
    return b;
  }

  /* ---------- วงจรชีวิต ---------- */
  function init(opts) {
    io.get = opts.get; io.put = opts.put; io.toast = opts.toast || io.toast;
    return loadSettings();
  }
  function start(theCore, theTitle, romId) {
    core = theCore;
    title = theTitle || '';
    curId = romId || null;
    romKey = romId ? 'save:' + romId : null;
    lastSum = -1;
    touchDown = false; touchX = 0; touchY = 0; touchPointerId = null;
    ready = true;
    if (core && typeof core.loadSaveData === 'function' && romKey && io.get) {
      ready = false;
      io.get(romKey).then(function (bytes) {
        if (bytes && bytes.length && core.loadSaveData(new Uint8Array(bytes)) === false) io.toast('เซฟเดิมไม่เข้ากับแกนรุ่นนี้ค่ะ');
        ready = true;
      }).catch(function () { ready = true; });
    }
    clearInterval(saveTimer);
    saveTimer = setInterval(flushSave, 10000);
    build();
    refreshSupport();
    renderBinds();
    playing = true;
    paused = false;
    releaseAll();
    window.dispatchEvent(new Event('nds:resume'));
    var pb = $('np-pause'), playButton = $('np-play');
    if (pb) { pb.classList.remove('np-on'); pb.setAttribute('aria-pressed', 'false'); }
    if (playButton) { playButton.classList.add('np-on'); playButton.setAttribute('aria-pressed', 'true'); }
    var canState = !!(core && curId);
    var s1 = $('np-state-save'), s2 = $('np-state-load');
    if (s1) { s1.disabled = !(canState && typeof core.saveState === 'function'); s1.title = s1.disabled ? 'แกนนี้ยังไม่รองรับการบันทึกสถานะ' : ''; }
    if (s2) { s2.disabled = !(canState && typeof core.loadState === 'function'); s2.title = s2.disabled ? 'แกนนี้ยังไม่รองรับการโหลดสถานะ' : ''; }
    audioAvailable = false;
    applySettings();
    if (playing && !paused) window.dispatchEvent(new Event('nds:resume'));
  }
  function unlockLandscape() {
    try { var orientation = window.screen && window.screen.orientation; if (orientation && typeof orientation.unlock === 'function') orientation.unlock(); } catch (e) {}
  }
  function requestGameFullscreen(host) {
    if (!host || typeof host.requestFullscreen !== 'function') return false;
    var ticket = ++fullscreenTicket, request;
    try { request = host.requestFullscreen({ navigationUI: 'hide' }); } catch (e) { return false; }
    if (request && typeof request.then === 'function') request.then(function () {
      if (ticket !== fullscreenTicket || !host.classList.contains('on')) {
        if (document.fullscreenElement === host && document.exitFullscreen) document.exitFullscreen().catch(function () {});
        return;
      }
      try { var orientation = window.screen && window.screen.orientation; if (orientation && typeof orientation.lock === 'function') { var locked = orientation.lock('landscape'); if (locked && typeof locked.catch === 'function') locked.catch(function () {}); } } catch (e) {}
    }).catch(function () {});
    return true;
  }
  function leaveGameFullscreen() {
    fullscreenTicket++;
    var host = $('play');
    if (host && document.fullscreenElement === host && document.exitFullscreen) {
      try { var exited = document.exitFullscreen(); if (exited && typeof exited.catch === 'function') exited.catch(function () {}); } catch (e) {}
    }
    unlockLandscape();
  }
  function toggleGameFullscreen(host) {
    if (document.fullscreenElement === host) leaveGameFullscreen();
    else if (!requestGameFullscreen(host)) io.toast('อุปกรณ์นี้เปิดเต็มจอไม่ได้ค่ะ');
  }
  function enterFullscreenFromGesture() {
    build();
    var host = $('play');
    if (!host) return false;
    host.classList.add('on');
    requestGameFullscreen(host);
    return true;
  }
  function stop() {
    playing = false;
    releaseAll();
    leaveGameFullscreen();
    clearInterval(saveTimer); saveTimer = 0;
    flushSave();
    touchDown = false; touchPointerId = null; var cursor = $('np-stylus-cursor'); if (cursor) cursor.classList.remove('on');
    if (ac && ac.state === 'running') ac.suspend();
    if (typeof core === 'object' && core && typeof core.setKeys === 'function') core.setKeys(0);
    if (typeof core === 'object' && core && typeof core.setTouch === 'function') core.setTouch(0, 0, false);
  }
  function setPaused(value, notify) {
    if (!playing) return;
    paused = !!value;
    if (paused) {
      releaseAll();
      touchDown = false; touchPointerId = null; var cursor = $('np-stylus-cursor'); if (cursor) cursor.classList.remove('on');
      flushSave();
      if (ac && ac.state === 'running') ac.suspend();
      if (typeof core === 'object' && core && typeof core.setKeys === 'function') core.setKeys(0);
      if (typeof core === 'object' && core && typeof core.setTouch === 'function') core.setTouch(0, 0, false);
    } else {
    }
    var pb = $('np-pause'), playButton = $('np-play');
    if (pb) { pb.classList.toggle('np-on', paused); pb.setAttribute('aria-pressed', paused ? 'true' : 'false'); }
    if (playButton) { playButton.classList.toggle('np-on', !paused); playButton.setAttribute('aria-pressed', !paused ? 'true' : 'false'); }
    if (!paused) {
      if (ac && ac.state === 'suspended') { var resumed = ac.resume(); if (resumed && typeof resumed.catch === 'function') resumed.catch(function () {}); }
      window.dispatchEvent(new Event('nds:resume'));
    }
    if (notify && io.toast) io.toast(paused ? 'พักเกมไว้แล้วค่ะ' : 'เล่นต่อเลยค่ะ');
  }
  window.addEventListener('nino:background', function () { setPaused(true, false); });
  window.addEventListener('pagehide', function () { setPaused(true, false); });
  window.addEventListener('nino:memory-pressure', function () { setPaused(true, false); });

  function sumOf(bytes) {
    var h = 2166136261 >>> 0;                       /* FNV-1a 32 บิต */
    for (var i = 0; i < bytes.length; i++) { h ^= bytes[i]; h = Math.imul(h, 16777619) >>> 0; }
    return h ^ bytes.length;
  }
  function flushSave() {
    if (!core || !romKey || !ready || typeof core.saveData !== 'function' || !io.put) return Promise.resolve(false);
    var bytes = core.saveData();
    if (!bytes || !bytes.length) return Promise.resolve(false);
    var sum = sumOf(bytes);
    if (sum === lastSum) return Promise.resolve(false);
    lastSum = sum;
    return io.put(romKey, new Uint8Array(bytes)).then(function () { return true; }).catch(function () { lastSum = -1; return false; });
  }
  function moveTouch(e, target) {
    var pad = target || $('screen-bottom');
    if (!pad) return;
    var r = pad.getBoundingClientRect();
    var x = Math.round((e.clientX - r.left) / r.width * 255);
    var y = Math.round((e.clientY - r.top) / r.height * 191);
    touchX = Math.max(0, Math.min(255, x));
    touchY = Math.max(0, Math.min(191, y));
    var pair = $('np-screen-pair'), cursor = $('np-stylus-cursor');
    if (pair && cursor) { var pr = pair.getBoundingClientRect(); cursor.style.left = (e.clientX - pr.left) + 'px'; cursor.style.top = (e.clientY - pr.top) + 'px'; }
  }
  /* เรียกก่อน runFrame: ส่งสถานะปุ่มให้แกน */
  function beforeFrame() {
    pollGamepads();
    if (!core) return;
    if (typeof core.setKeys === 'function') core.setKeys(mask());
    if (typeof core.setTouch === 'function') core.setTouch(touchDown ? touchX : 0, touchDown ? touchY : 0, touchDown);
  }
  /* เรียกหลัง runFrame: ส่งเสียงของเฟรมนี้ */
  function afterFrame() {
    if (core && typeof core.audioBuffer === 'function') {
      audioCalls++;
      var samples = core.audioBuffer();
      audioAvailable = !!(samples && samples.length);
      if (audioAvailable) { ensureAudio(); pushAudio(samples); }
      else { var volume = $('np-volume'); if (volume) volume.disabled = true; var hint = $('np-audio-hint'); if (hint) hint.textContent = 'เสียงยังไม่รองรับในแกน Rust รุ่นนี้'; }
      if (audioAvailable) { var volumeReady = $('np-volume'); if (volumeReady) volumeReady.disabled = false; var hintReady = $('np-audio-hint'); if (hintReady) hintReady.textContent = 'เสียงพร้อมใช้งาน'; }
    }
  }
  return {
    init: init, start: start, stop: stop, setPaused: setPaused, unlockAudio: unlockAudio,
    beforeFrame: beforeFrame, afterFrame: afterFrame,
    isPaused: function () { return paused; },
    status: function () { return !playing ? 'stopped' : paused ? 'paused' : !ready ? 'loading' : 'running'; },
    flushSave: flushSave,
    isPlaying: function () { return playing; },
    audioState: function () { return ac ? ac.state : 'none'; },
    audioCalls: function () { return audioCalls; },
    mask: mask,
    settings: function () { return { volume: settings.volume, showFps: settings.showFps, smooth: settings.graphics === 'smooth', graphics: settings.graphics, screenView: settings.screenView, showPreview: settings.showPreview, toolbarExpanded: settings.toolbarExpanded, controlMode: settings.controlMode, stickAutoHide: settings.stickAutoHide, audioAvailable: audioAvailable }; },
    enterFullscreenFromGesture: enterFullscreenFromGesture,
    leaveGameFullscreen: leaveGameFullscreen,
    BITS: BITS
  };
})();
