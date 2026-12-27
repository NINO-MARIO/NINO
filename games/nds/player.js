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
  var DEFAULTS = { volume: 0.6, showFps: true, smooth: false, screenLayout: 'auto', screenView: 'dual', controlMode: 'stick', stickAutoHide: true, graphics: 'performance' };
  /* จอยเกมตามมาตรฐาน Gamepad API (ปุ่มล่างของจอยเกมคือ B ของ DS) */
  var PAD_MAP = { 0: 'B', 1: 'A', 2: 'Y', 3: 'X', 4: 'L', 5: 'R', 8: 'SELECT', 9: 'START', 12: 'UP', 13: 'DOWN', 14: 'LEFT', 15: 'RIGHT' };
  var settings = { volume: DEFAULTS.volume, showFps: DEFAULTS.showFps, smooth: DEFAULTS.smooth, screenLayout: DEFAULTS.screenLayout, screenView: DEFAULTS.screenView, controlMode: DEFAULTS.controlMode, stickAutoHide: DEFAULTS.stickAutoHide, graphics: DEFAULTS.graphics };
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
        if (v.screenLayout === 'auto' || v.screenLayout === 'side' || v.screenLayout === 'stacked') settings.screenLayout = v.screenLayout;
        if (v.screenView === 'dual' || v.screenView === 'screen1' || v.screenView === 'screen2') settings.screenView = v.screenView;
        if (v.controlMode === 'stick' || v.controlMode === 'dpad') settings.controlMode = v.controlMode;
        if (typeof v.stickAutoHide === 'boolean') settings.stickAutoHide = v.stickAutoHide;
        if (v.binds && typeof v.binds === 'object') {
          Object.keys(DEFAULT_BINDS).forEach(function (k) {
            if (typeof v.binds[k] === 'string') binds[k] = v.binds[k];
          });
        }
      }
    }).catch(function () {});
  }
  function saveSettings() {
    if (io.put) io.put('nds:settings', { volume: settings.volume, showFps: settings.showFps, smooth: settings.graphics === 'smooth', graphics: settings.graphics, screenLayout: settings.screenLayout, screenView: settings.screenView, controlMode: settings.controlMode, stickAutoHide: settings.stickAutoHide, binds: copyBinds(binds) }).catch(function () {});
  }
  function setScreenView(view) {
    if (view !== 'dual' && view !== 'screen1' && view !== 'screen2') return;
    if (settings.screenView === view) return;
    settings.screenView = view;
    /* Switching screens must never leave a held stylus press on the hidden canvas. */
    touchDown = false; touchPointerId = null;
    if (core && typeof core.setTouch === 'function') core.setTouch(0, 0, false);
    var cursor = $('np-stylus-cursor'); if (cursor) cursor.classList.remove('on');
    applySettings(); saveSettings();
  }
  function applySettings() {
    if (gain) gain.gain.value = settings.volume;
    var fps = $('fps'); if (fps) fps.hidden = !settings.showFps;
    var layout = settings.screenLayout;
    if (layout === 'auto') {
      var landscape = false;
      try { landscape = !!(window.matchMedia && window.matchMedia('(orientation: landscape)').matches); } catch (e) {}
      layout = landscape ? 'side' : 'stacked';
    }
    var pair = $('np-screen-pair');
    if (pair) {
      pair.classList.toggle('np-layout-side', layout === 'side');
      pair.classList.toggle('np-layout-stacked', layout !== 'side');
      pair.classList.toggle('np-view-dual', settings.screenView === 'dual');
      pair.classList.toggle('np-view-screen1', settings.screenView === 'screen1');
      pair.classList.toggle('np-view-screen2', settings.screenView === 'screen2');
    }
    var viewButtons = document.querySelectorAll('.np-view-btn');
    for (var j = 0; j < viewButtons.length; j++) {
      var active = viewButtons[j].getAttribute('data-view') === settings.screenView;
      viewButtons[j].classList.toggle('is-active', active);
      viewButtons[j].setAttribute('aria-pressed', active ? 'true' : 'false');
    }
    var viewSelect = $('np-screen-view'); if (viewSelect) viewSelect.value = settings.screenView;
    var screenHint = $('np-screen-hint');
    if (screenHint) screenHint.textContent = settings.screenView === 'screen1'
      ? 'จอ 1 · แตะปุ่ม “จอ 2” เพื่อเปิดหน้าจอสัมผัส'
      : settings.screenView === 'screen2'
        ? 'จอ 2 · แตะหรือใช้ปากกา DS บนภาพได้โดยตรง'
        : 'แสดงจอทั้งสองพร้อมกัน · แตะจอล่างเพื่อใช้ปากกา DS';
    var host = $('play');
    if (host) {
      host.classList.toggle('np-control-stick', settings.controlMode === 'stick');
      host.classList.toggle('np-control-dpad', settings.controlMode === 'dpad');
      host.classList.toggle('np-performance', settings.graphics === 'performance');
      host.classList.toggle('np-smooth', settings.graphics === 'smooth');
    }
    var canvases = document.querySelectorAll('.np-screen-canvas');
    for (var i = 0; i < canvases.length; i++) canvases[i].classList.toggle('np-smooth', settings.graphics === 'smooth');
    var mode = $('np-control-mode'); if (mode) mode.value = settings.controlMode;
    var autoHide = $('np-stick-autohide'); if (autoHide) autoHide.checked = settings.stickAutoHide;
    var graphics = $('np-graphics-mode'); if (graphics) graphics.value = settings.graphics;
    var screenLayout = $('np-screen-layout'); if (screenLayout) screenLayout.value = settings.screenLayout;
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
      [
        { value: 'dual', label: 'คู่', aria: 'แสดงสองจอพร้อมกัน', title: 'จอคู่' },
        { value: 'screen1', label: 'จอ 1', aria: 'ขยายจอเกมหลักเต็มพื้นที่', title: 'เต็มจอ 1' },
        { value: 'screen2', label: 'จอ 2', aria: 'ขยายจอสัมผัสเต็มพื้นที่', title: 'เต็มจอ 2' }
      ].forEach(function (item) {
        var button = el('button', 'np-view-btn', item.label);
        button.type = 'button'; button.id = 'np-view-' + item.value;
        button.setAttribute('data-view', item.value);
        button.setAttribute('aria-label', item.aria);
        button.setAttribute('aria-pressed', 'false'); button.title = item.title;
        button.addEventListener('click', function () { setScreenView(item.value); });
        viewSwitch.appendChild(button);
      });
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

    var bar = el('div', 'np-bar');
    var pauseBtn = el('button', 'np-btn', 'หยุดชั่วคราว');
    pauseBtn.type = 'button'; pauseBtn.id = 'np-pause';
    pauseBtn.addEventListener('click', function () {
      setPaused(!paused, true);
    });
    var shotBtn = el('button', 'np-btn', 'ถ่ายรูป');
    shotBtn.type = 'button';
    shotBtn.addEventListener('click', screenshot);
    var exitBtn = el('button', 'np-btn np-exit-game', 'กลับห้องสมุด');
    exitBtn.type = 'button'; exitBtn.id = 'np-exit-game';
    exitBtn.setAttribute('aria-label', 'กลับห้องสมุด NDS');
    exitBtn.addEventListener('click', function () { if (typeof window.ndsBack === 'function') window.ndsBack(); });
    var fullBtn = el('button', 'np-btn', 'เต็มจอ');
    fullBtn.type = 'button'; fullBtn.id = 'np-fullscreen';
    fullBtn.addEventListener('click', function () { toggleGameFullscreen(host); });
    document.addEventListener('fullscreenchange', function () {
      fullBtn.textContent = document.fullscreenElement === host ? 'ออกเต็มจอ' : 'เต็มจอ';
      if (document.fullscreenElement !== host) unlockLandscape();
    });
    var setBtn = el('button', 'np-btn', 'ตั้งค่า');
    setBtn.type = 'button';
    var stSaveBtn = el('button', 'np-btn', 'บันทึกสถานะ');
    stSaveBtn.type = 'button'; stSaveBtn.id = 'np-state-save';
    stSaveBtn.addEventListener('click', function () {
      if (!core || typeof core.saveState !== 'function' || !curId) return;
      var bytes = core.saveState();
      if (!bytes || !bytes.length) { io.toast('แกนยังไม่ส่งสถานะออกมาค่ะ'); return; }
      io.put('state:' + curId, new Uint8Array(bytes)).then(function () { io.toast('บันทึกสถานะแล้วค่ะ'); })
        .catch(function () { io.toast('บันทึกสถานะไม่สำเร็จ'); });
    });
    var stLoadBtn = el('button', 'np-btn', 'โหลดสถานะ');
    stLoadBtn.type = 'button'; stLoadBtn.id = 'np-state-load';
    stLoadBtn.addEventListener('click', function () {
      if (!core || typeof core.loadState !== 'function' || !curId) return;
      io.get('state:' + curId).then(function (b) {
        if (!b) { io.toast('ยังไม่มีสถานะที่บันทึกไว้ค่ะ'); return; }
        var restored = core.loadState(new Uint8Array(b));
        io.toast(restored ? 'โหลดสถานะแล้วค่ะ' : 'ไฟล์สถานะไม่ถูกต้องหรือไม่เข้ากับแกนนี้ค่ะ');
      }).catch(function () { io.toast('โหลดสถานะไม่สำเร็จ'); });
    });
    bar.appendChild(stSaveBtn); bar.appendChild(stLoadBtn);
    var resetBtn = el('button', 'np-btn', 'รีเซ็ต');
    resetBtn.type = 'button'; resetBtn.id = 'np-reset';
    resetBtn.addEventListener('click', function () {
      if (core && typeof core.reset === 'function') {
        flushSave().then(function () { core.reset(); io.toast('รีเซ็ตเครื่องแล้วค่ะ'); });
      } else {
        io.toast('แกนนี้ยังรีเซ็ตไม่ได้ค่ะ');
      }
    });
    bar.appendChild(exitBtn); bar.appendChild(pauseBtn); bar.appendChild(shotBtn); bar.appendChild(fullBtn); bar.appendChild(setBtn); bar.appendChild(resetBtn);

    /* เค้าโครงตาม DS: กากบาทซ้าย, ปุ่มหน้า X บน Y ซ้าย A ขวา B ล่าง, L/R มุมบน, Start/Select กลาง */
    var shoulder = el('div', 'np-shoulder');
    shoulder.appendChild(touchBtn('L', 'L')); shoulder.appendChild(touchBtn('R', 'R'));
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
        e.preventDefault(); touchDown = true; touchPointerId = e.pointerId; moveTouch(e, touchScreen); var cursor = $('np-stylus-cursor'); if (cursor) cursor.classList.add('on');
        try { touchScreen.setPointerCapture(e.pointerId); } catch (err) { /* capture may be unavailable in an embedded browser */ }
      });
      touchScreen.addEventListener('pointermove', function (e) { if (touchDown && (touchPointerId === null || e.pointerId === touchPointerId)) moveTouch(e, touchScreen); });
      var releaseTouch = function (e) { if (touchPointerId !== null && e && e.pointerId !== touchPointerId) return; touchDown = false; touchPointerId = null; var cursor = $('np-stylus-cursor'); if (cursor) cursor.classList.remove('on'); };
      touchScreen.addEventListener('pointerup', releaseTouch);
      touchScreen.addEventListener('pointercancel', releaseTouch);
      touchScreen.addEventListener('lostpointercapture', releaseTouch);
    }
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
    var viewLabel = el('label', '', 'การแสดงหน้าจอ');
    var viewSelect = el('select'); viewSelect.id = 'np-screen-view';
    [['dual','สองจอพร้อมกัน'],['screen1','เต็มจอ 1 · เกมหลัก'],['screen2','เต็มจอ 2 · จอสัมผัส']].forEach(function (item) {
      var opt = el('option'); opt.value = item[0]; opt.textContent = item[1]; viewSelect.appendChild(opt);
    });
    viewSelect.value = settings.screenView;
    viewSelect.addEventListener('change', function () { setScreenView(viewSelect.value); });
    viewLabel.appendChild(viewSelect); set.appendChild(viewLabel);
    var layoutLabel = el('label', '', 'การจัดวางจอคู่');
    var layout = el('select'); layout.id = 'np-screen-layout';
    [['auto','อัตโนมัติตามแนวหน้าจอ'],['stacked','บน–ล่าง'],['side','ซ้าย–ขวา']].forEach(function (item) { var opt = el('option'); opt.value = item[0]; opt.textContent = item[1]; layout.appendChild(opt); });
    layout.value = settings.screenLayout;
    layout.addEventListener('change', function () { settings.screenLayout = layout.value === 'side' || layout.value === 'stacked' ? layout.value : 'auto'; applySettings(); saveSettings(); });
    layoutLabel.appendChild(layout); set.appendChild(layoutLabel);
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
    set.appendChild(el('div', '', 'ระบบรองรับของแกนนี้'));
    var list = el('ul'); list.id = 'np-support';
    set.appendChild(list);
    host.appendChild(set);
    setBtn.addEventListener('click', function () { set.hidden = !set.hidden; refreshSupport(); });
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
    var pb = $('np-pause');
    if (pb) { pb.textContent = 'หยุดชั่วคราว'; pb.classList.remove('np-on'); }
    var canState = !!(core && curId);
    var s1 = $('np-state-save'), s2 = $('np-state-load');
    if (s1) { s1.disabled = !(canState && typeof core.saveState === 'function'); s1.title = s1.disabled ? 'แกนนี้ยังไม่รองรับการบันทึกสถานะ' : ''; }
    if (s2) { s2.disabled = !(canState && typeof core.loadState === 'function'); s2.title = s2.disabled ? 'แกนนี้ยังไม่รองรับการโหลดสถานะ' : ''; }
    audioAvailable = false;
    applySettings();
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
    var pb = $('np-pause');
    if (pb) {
      pb.textContent = paused ? 'เล่นต่อ' : 'หยุดชั่วคราว';
      pb.classList.toggle('np-on', paused);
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
    settings: function () { return { volume: settings.volume, showFps: settings.showFps, smooth: settings.graphics === 'smooth', graphics: settings.graphics, screenLayout: settings.screenLayout, screenView: settings.screenView, controlMode: settings.controlMode, stickAutoHide: settings.stickAutoHide, audioAvailable: audioAvailable }; },
    enterFullscreenFromGesture: enterFullscreenFromGesture,
    leaveGameFullscreen: leaveGameFullscreen,
    BITS: BITS
  };
})();
