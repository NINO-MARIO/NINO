/* มิ้ม | ระบบความรู้ส่วนตัวแบบออฟไลน์ที่ผู้ใช้สอนเอง ภายในแอป NINO
 * ตัวควบคุมหน้าจอ: สร้างกล่องป็อปอัพตอนเปิดครั้งแรก ต่อเข้ากับเครื่องยนต์ใน mim/engine
 * แล้วแสดงข้อความด้วยคลาสชุดเดียวกับแชตหลัก เพื่อให้ดูเป็นส่วนเดียวกับแอป
 *
 * ข้อกำหนด (ดูคู่มือ mim/MANUAL_TH.md):
 *  - มิ้มเองไม่เรียกเครือข่าย ยกเว้นพี่นาเดียร์ (mim/nadia.js) ที่ส่งคำถามผ่านฟังก์ชันของแอป
 *    เฉพาะตอนที่ผู้ใช้เปิดโหมดเองและพิมพ์ถาม และใช้ API ที่ผู้ใช้ตั้งค่าไว้เท่านั้น
 *  - ค่าเริ่มต้นตอบจากความรู้ที่ผู้ใช้สอนและชุดความรู้เริ่มต้น ไม่มีโมเดลภาษาในเครื่อง
 *  - คำตอบจาก API ต้องถูกจำเองก่อนจึงเข้าคลังความรู้ออฟไลน์
 *  - ความรู้เก็บที่คีย์ localStorage เดิม nino_local_ai_* (ห้ามเปลี่ยนชื่อคีย์)
 *  - ข้อความทั้งหมดใส่ด้วย textContent (ไม่แทรก HTML จากผู้ใช้)
 *  - ไม่มีอิโมจิ
 */
(function () {
  'use strict';

  const state = { root: null, booted: false, rustReady: false, rustPromise: null, open: false, chat: null, bus: null, store: null, agentRuntime: null, workspaceStore: null, atomicCoordinator: null, lastQ: '', teachOpen: false, chatRequestSeq: 0, llmStreamConsumer: null, appearance: 'cloud', cloud: { blinkTimer: 0, blinkEndTimer: 0, moodTimer: 0, magneticTimer: 0, moveTimer: 0, settleTimer: 0, targetIndex: -1, previousTargetIndex: -1 } };

  const APPEARANCE_KEY = 'nino_mim_appearance_v1';
  const APPEARANCES = {
    cloud: { fill: '#F6FAFF', stroke: '#AFC4D8', glow: 'rgba(196, 225, 255, .48)', cheek: '#F3A9C1' },
    mint: { fill: '#DDFBF1', stroke: '#72C8B0', glow: 'rgba(126, 235, 203, .42)', cheek: '#F09CB6' },
    lilac: { fill: '#F0E8FF', stroke: '#B49AE8', glow: 'rgba(190, 161, 255, .42)', cheek: '#E7A6C5' },
    peach: { fill: '#FFE9DF', stroke: '#E5A38D', glow: 'rgba(255, 187, 157, .42)', cheek: '#E98F9F' }
  };
  const CLOUD_MOODS = {
    idle: 'กำลังพัก',
    thinking: 'กำลังคิด',
    happy: 'ได้คำตอบแล้ว',
    confused: 'กำลังตรวจสอบ',
    listening: 'กำลังฟัง'
  };
  function readAppearance() {
    try {
      const value = localStorage.getItem(APPEARANCE_KEY);
      return Object.prototype.hasOwnProperty.call(APPEARANCES, value) ? value : 'cloud';
    } catch (e) { return 'cloud'; }
  }
  function applyAppearance(name, persist) {
    if (!Object.prototype.hasOwnProperty.call(APPEARANCES, name)) return false;
    const cloud = $('mim-cloud');
    if (!cloud) return false;
    const palette = APPEARANCES[name];
    state.appearance = name;
    cloud.setAttribute('data-palette', name);
    cloud.style.setProperty('--mim-cloud-fill', palette.fill);
    cloud.style.setProperty('--mim-cloud-stroke', palette.stroke);
    cloud.style.setProperty('--mim-cloud-glow', palette.glow);
    cloud.style.setProperty('--mim-cloud-cheek', palette.cheek);
    const buttons = document.querySelectorAll('[data-mim-palette]');
    buttons.forEach(function (button) {
      button.setAttribute('aria-pressed', button.getAttribute('data-mim-palette') === name ? 'true' : 'false');
    });
    if (persist) {
      try { localStorage.setItem(APPEARANCE_KEY, name); } catch (e) {}
    }
    return true;
  }
  function setCloudMood(mood) {
    if (!Object.prototype.hasOwnProperty.call(CLOUD_MOODS, mood)) return false;
    const cloud = $('mim-cloud');
    if (!cloud) return false;
    cloud.setAttribute('data-mood', mood);
    clearTimeout(state.cloud.magneticTimer);
    cloud.setAttribute('data-magnetic', 'true');
    state.cloud.magneticTimer = setTimeout(function () { cloud.setAttribute('data-magnetic', 'false'); }, 560);
    cloud.setAttribute('aria-label', 'มิ้ม' + CLOUD_MOODS[mood]);
    const label = $('mim-cloud-status');
    if (label) label.textContent = CLOUD_MOODS[mood];
    return true;
  }
  function stopCloudBlink() {
    clearTimeout(state.cloud.blinkTimer);
    clearTimeout(state.cloud.blinkEndTimer);
    state.cloud.blinkTimer = 0;
    state.cloud.blinkEndTimer = 0;
    const cloud = $('mim-cloud');
    if (cloud) cloud.setAttribute('data-blink', 'false');
  }
  function blinkCloud() {
    const cloud = $('mim-cloud');
    if (!cloud || !state.open || document.hidden) return false;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    cloud.setAttribute('data-blink', 'true');
    clearTimeout(state.cloud.blinkEndTimer);
    state.cloud.blinkEndTimer = setTimeout(function () {
      cloud.setAttribute('data-blink', 'false');
      scheduleCloudBlink();
    }, 170);
    return true;
  }
  function scheduleCloudBlink() {
    clearTimeout(state.cloud.blinkTimer);
    if (!state.open || document.hidden || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    state.cloud.blinkTimer = setTimeout(function () {
      blinkCloud();
    }, 2600 + Math.floor(Math.random() * 2600));
  }



  // กริดจุดหมายล่องหน 11 x 20: 220 จุดคำนวณจากขนาดหน้าจอจริง ไม่มี DOM จุดหรือ hitbox
  const CLOUD_MAGNET_COLUMNS = 11;
  const CLOUD_MAGNET_ROWS = 20;
  const CLOUD_MAGNET_TARGETS = Array.from(
    { length: CLOUD_MAGNET_COLUMNS * CLOUD_MAGNET_ROWS },
    function (_, index) {
      const column = index % CLOUD_MAGNET_COLUMNS;
      const row = Math.floor(index / CLOUD_MAGNET_COLUMNS);
      return {
        index: index,
        column: column,
        row: row,
        name: 'c' + column + '-r' + row
      };
    }
  );
  // YES/NO gate: report an auditable reason before a proposed waypoint is accepted.
  function cloudTargetDecision(candidateIndex) {
    const candidate = CLOUD_MAGNET_TARGETS[candidateIndex];
    if (!candidate) return { yes: false, reason: 'unknown-target' };
    const cloud = $('mim-cloud');
    if (!cloud || !state.open) return { yes: false, reason: 'closed' };
    if (document.hidden) return { yes: false, reason: 'document-hidden' };
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return { yes: false, reason: 'reduced-motion' };
    }
    if (candidateIndex === state.cloud.targetIndex) return { yes: false, reason: 'current-target' };
    if (candidateIndex === state.cloud.previousTargetIndex) return { yes: false, reason: 'previous-target' };
    if (candidate.column < 0 || candidate.column >= CLOUD_MAGNET_COLUMNS ||
        candidate.row < 0 || candidate.row >= CLOUD_MAGNET_ROWS) {
      return { yes: false, reason: 'outside-grid' };
    }
    const point = cloudGridPoint(candidateIndex);
    if (!point) return { yes: false, reason: 'missing-point' };
    const width = Math.max(1, window.innerWidth || document.documentElement.clientWidth || 1);
    const height = Math.max(1, window.innerHeight || document.documentElement.clientHeight || 1);
    const halfWidth = Math.min(width / 2, (cloud.offsetWidth || 58) / 2);
    const halfHeight = Math.min(height / 2, (cloud.offsetHeight || 48) / 2);
    if (point.x < halfWidth || point.x > width - halfWidth ||
        point.y < halfHeight || point.y > height - halfHeight) {
      return { yes: false, reason: 'outside-viewport' };
    }
    return {
      yes: true,
      reason: 'accepted',
      target: candidate.name,
      index: candidate.index,
      column: candidate.column,
      row: candidate.row
    };
  }
  function cloudTargetYesNo(candidateIndex) {
    return cloudTargetDecision(candidateIndex).yes;
  }
  function chooseCloudMagnetTarget() {
    const count = CLOUD_MAGNET_TARGETS.length;
    const startAt = Math.floor(Math.random() * count);
    for (let offset = 0; offset < count; offset += 1) {
      const candidateIndex = (startAt + offset) % count;
      // NO = ปฏิเสธจุดปัจจุบัน/จุดก่อนหน้า; YES = รับจุดแรกที่อยู่ในกริด 11 x 20
      if (cloudTargetYesNo(candidateIndex)) return candidateIndex;
    }
    return -1;
  }
  function cloudGridPoint(candidateIndex) {
    const target = CLOUD_MAGNET_TARGETS[candidateIndex];
    if (!target) return null;
    const cloud = $('mim-cloud');
    const width = Math.max(1, window.innerWidth || document.documentElement.clientWidth || 1);
    const height = Math.max(1, window.innerHeight || document.documentElement.clientHeight || 1);
    const insetX = Math.min(width / 2, Math.max((cloud ? cloud.offsetWidth : 58) / 2 + 8, 24));
    const insetY = Math.min(height / 2, Math.max((cloud ? cloud.offsetHeight : 48) / 2 + 8, 24));
    return {
      x: insetX + (width - insetX * 2) * (target.column / (CLOUD_MAGNET_COLUMNS - 1)),
      y: insetY + (height - insetY * 2) * (target.row / (CLOUD_MAGNET_ROWS - 1))
    };
  }
  function stopCloudMagnet() {
    clearTimeout(state.cloud.moveTimer);
    clearTimeout(state.cloud.settleTimer);
    clearTimeout(state.cloud.magneticTimer);
    state.cloud.moveTimer = 0;
    state.cloud.settleTimer = 0;
    state.cloud.magneticTimer = 0;
    state.cloud.targetIndex = -1;
    state.cloud.previousTargetIndex = -1;
    const cloud = $('mim-cloud');
    if (!cloud) return;
    cloud.setAttribute('data-magnet-motion', 'false');
    cloud.setAttribute('data-magnetic', 'false');
    cloud.removeAttribute('data-magnet-target');
    cloud.removeAttribute('data-magnet-grid');
    cloud.removeAttribute('data-grid-index');
    if (cloud.parentElement) cloud.parentElement.removeAttribute('data-mim-cloud-detached');
    ['position', 'left', 'top', 'z-index', 'transform'].forEach(function (property) {
      cloud.style.removeProperty(property);
    });
    cloud.style.setProperty('--mim-magnet-x', '0px');
    cloud.style.setProperty('--mim-magnet-y', '0px');
    cloud.style.setProperty('--mim-magnet-tilt', '0deg');
    cloud.style.setProperty('--mim-magnet-pixel', '1');
  }
  function moveCloudByMagnet(targetName) {
    const cloud = $('mim-cloud');
    if (!cloud || !state.open || document.hidden ||
        (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) return false;
    let targetIndex = -1;
    if (typeof targetName === 'string') {
      targetIndex = CLOUD_MAGNET_TARGETS.findIndex(function (target) { return target.name === targetName; });
      if (targetIndex < 0 || !cloudTargetDecision(targetIndex).yes) return false;
    } else {
      targetIndex = chooseCloudMagnetTarget();
    }
    if (targetIndex < 0) return false;
    const target = CLOUD_MAGNET_TARGETS[targetIndex];
    const point = cloudGridPoint(targetIndex);
    if (!point) return false;
    clearTimeout(state.cloud.moveTimer);
    clearTimeout(state.cloud.settleTimer);
    state.cloud.previousTargetIndex = state.cloud.targetIndex;
    state.cloud.targetIndex = targetIndex;
    cloud.setAttribute('data-magnet-grid', 'true');
    cloud.setAttribute('data-grid-index', String(targetIndex));
    if (cloud.parentElement) cloud.parentElement.setAttribute('data-mim-cloud-detached', 'true');
    cloud.setAttribute('data-magnet-target', target.name);
    cloud.setAttribute('data-magnet-motion', 'true');
    cloud.setAttribute('data-magnetic', 'true');
    cloud.style.left = point.x + 'px';
    cloud.style.top = point.y + 'px';
    cloud.style.setProperty('--mim-magnet-x', '0px');
    cloud.style.setProperty('--mim-magnet-y', '0px');
    cloud.style.setProperty('--mim-magnet-tilt', (((target.column - 5) / 5) * 0.55).toFixed(2) + 'deg');
    cloud.style.setProperty('--mim-magnet-pixel', '1.008');
    state.cloud.settleTimer = setTimeout(function () {
      cloud.setAttribute('data-magnetic', 'false');
      cloud.setAttribute('data-magnet-motion', 'false');
      scheduleCloudMagnet();
    }, 1120);
    return true;
  }
  function scheduleCloudMagnet() {
    clearTimeout(state.cloud.moveTimer);
    if (!state.open || document.hidden ||
        (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    state.cloud.moveTimer = setTimeout(function () {
      moveCloudByMagnet();
    }, 900 + Math.floor(Math.random() * 900));
  }

  function E() {
    // เครื่องยนต์ของ มิ้ม ใช้ชื่อออบเจกต์ NINO ภายในไฟล์ของ mim/engine เท่านั้น
    return window.NINO;
  }

  // โมดูลพี่นาเดียร์ หากโหลดไม่ได้ ให้ทำงานแบบออฟไลน์อย่างเดียว
  function NADIA() {
    return window.NINO_NADIA || {
      NAME: 'พี่นาเดียร์',
      status: function () { return { on: false, consentAt: 0 }; },
      setOn: function () { return { on: false, consentAt: 0 }; },
      ask: function () { return Promise.resolve({ ok: false, error: 'ยังไม่ได้โหลดโมดูลนาเดียร์' }); },
      teach: function () { return { status: 'invalid', derived: [] }; }
    };
  }

  function $(id) {
    return document.getElementById(id);
  }

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }

  function online() {
    return navigator.onLine !== false;
  }

  // ตรวจว่าแอปหลักตั้งค่า API ไว้แล้วหรือยัง (ไม่อ่านคีย์เอง ใช้ฟังก์ชันของแอป)
  function apiReady() {
    try {
      return typeof window.getCfg === 'function' &&
        typeof window.providerHasKey === 'function' &&
        !!window.providerHasKey(window.getCfg());
    } catch (e) {
      return false;
    }
  }

  function apiLabel() {
    try {
      const cfg = window.getCfg();
      return typeof window.providerLabel === 'function' ? window.providerLabel(cfg.provider) : String(cfg.provider || '');
    } catch (e) {
      return '';
    }
  }

  // ชื่อที่แสดงของระบบ: ใช้ชื่อมิ้มเสมอ (ไม่แก้ข้อมูลที่เก็บ)
  function nameOf(text) {
    const L = E() && E().Learn;
    return L ? L.displayName(text) : String(text ?? '');
  }

  // ฟอนต์สไตล์เรโทสำหรับหัวป็อปอัพ โหลดตอนเปิดครั้งแรกเท่านั้น ถ้าโหลดไม่ได้ใช้ฟอนต์สำรองของแอป
  function loadFonts() {
    try {
      if ($('mim-fonts')) return;
      const l = document.createElement('link');
      l.id = 'mim-fonts';
      l.rel = 'stylesheet';
      l.href = 'https://fonts.googleapis.com/css2?family=Pixelify+Sans:wght@500;700&family=Chakra+Petch:wght@400;600&display=swap';
      document.head.appendChild(l);
    } catch (e) {
      // ออฟไลน์หรือถูกบล็อก: ใช้ฟอนต์สำรอง ไม่ทำให้ป็อปอัพพัง
    }
  }

  function template() {
    return '' +
      '<div class="mim-win" role="dialog" aria-modal="true" aria-labelledby="mim-title">' +
      '  <header class="mim-head">' +
      '    <div class="mim-identity">' +
      '      <div class="mim-cloud" id="mim-cloud" data-mood="idle" data-palette="cloud" data-blink="false" role="img" aria-label="มิ้มกำลังพัก">' +
      '        <svg viewBox="0 0 88 68" aria-hidden="true" focusable="false">' +
      '          <defs><pattern id="mim-pixel-grid" width="6" height="6" patternUnits="userSpaceOnUse"><rect x="1" y="1" width="3" height="3" rx="0" fill="var(--mim-cloud-stroke)" opacity=".72"/></pattern></defs>' +
      '          <path class="mim-cloud-body" d="M19 52C9 52 4 45 5 36c1-8 8-13 16-13 2-12 12-19 24-18 10 1 17 8 19 17 11-2 20 5 20 15 0 9-7 15-17 15H19Z"/>' +
      '          <path class="mim-cloud-pixels" d="M19 52C9 52 4 45 5 36c1-8 8-13 16-13 2-12 12-19 24-18 10 1 17 8 19 17 11-2 20 5 20 15 0 9-7 15-17 15H19Z"/>' +
      '          <g class="mim-cloud-face">' +
      '            <ellipse class="mim-cloud-eye" cx="32" cy="34" rx="3.2" ry="5.2"/>' +
      '            <ellipse class="mim-cloud-eye" cx="56" cy="34" rx="3.2" ry="5.2"/>' +
      '            <path class="mim-cloud-eye-closed" d="M27 35q5 5 10 0M51 35q5 5 10 0"/>' +
      '            <path class="mim-cloud-mouth" d="M39 44q5 5 10 0"/>' +
      '            <ellipse class="mim-cloud-cheek" cx="22" cy="42" rx="4" ry="2.2"/>' +
      '            <ellipse class="mim-cloud-cheek" cx="66" cy="42" rx="4" ry="2.2"/>' +
      '          </g>' +
      '        </svg>' +
      '        <span class="mim-cloud-spark mim-cloud-spark-a"></span><span class="mim-cloud-spark mim-cloud-spark-b"></span>' +
      '      </div>' +
      '      <div class="mim-brand">' +
      '        <span id="mim-title" class="mim-title">มิ้ม</span>' +
      '        <span class="mim-sub" id="mim-cloud-status">กำลังพัก · ออฟไลน์เป็นหลัก</span>' +
      '      </div>' +
      '    </div>' +
      '    <div class="mim-acts">' +
      '      <button type="button" class="mim-btn mim-look-toggle" id="mim-look-toggle" aria-expanded="false" aria-controls="mim-look-panel">รูปลักษณ์</button>' +
      '      <button type="button" class="mim-btn" id="mim-brain-toggle" aria-expanded="false" aria-controls="mim-brain-panel">สมอง</button>' +
      '      <button type="button" class="mim-btn" id="mim-export">ส่งออก</button>' +
      '      <button type="button" class="mim-btn" id="mim-import">นำเข้า</button>' +
      '      <button type="button" class="mim-x" id="mim-close" aria-label="ปิด">×</button>' +
      '    </div>' +
      '  </header>' +
      '  <div class="mim-look-panel" id="mim-look-panel" role="group" aria-label="ปรับสีตัวละครมิ้ม" hidden>' +
      '    <span class="mim-look-label">สีของมิ้ม</span>' +
      '    <button type="button" class="mim-look-swatch" data-mim-palette="cloud" aria-label="สีเมฆ" aria-pressed="true"><i class="mim-swatch-cloud"></i> เมฆ</button>' +
      '    <button type="button" class="mim-look-swatch" data-mim-palette="mint" aria-label="สีมิ้นต์" aria-pressed="false"><i class="mim-swatch-mint"></i> มิ้นต์</button>' +
      '    <button type="button" class="mim-look-swatch" data-mim-palette="lilac" aria-label="สีลาเวนเดอร์" aria-pressed="false"><i class="mim-swatch-lilac"></i> ลาเวนเดอร์</button>' +
      '    <button type="button" class="mim-look-swatch" data-mim-palette="peach" aria-label="สีพีช" aria-pressed="false"><i class="mim-swatch-peach"></i> พีช</button>' +
      '  </div>' +
      '  <section class="mim-brain-panel" id="mim-brain-panel" role="region" aria-label="Web Unit ห้องควบคุมสมอง" hidden>' +
      '    <div class="mim-brain-panel-head">' +
      '      <div><strong>WEB UNIT / ห้องควบคุมสมอง</strong><span>ข้อมูลทะเบียนสมอง · อ่านอย่างเดียว</span></div>' +
      '      <button type="button" class="mim-btn" id="mim-brain-close">ปิด</button>' +
      '    </div>' +
      '    <div class="mim-brain-summary" id="mim-brain-summary"></div>' +
      '    <div class="mim-brain-runtime" id="mim-brain-runtime"></div>' +
      '    <div class="mim-brain-list" id="mim-brain-list"></div>' +
      '    <p class="mim-brain-foot" id="mim-brain-foot">อ่านเฉพาะข้อมูลทะเบียน ไม่เรียกใช้สมองเพิ่ม ไม่อ่านหรือเขียนความจำส่วนตัว ไม่ใช้เครือข่าย และไม่สั่งเครื่องมือ</p>' +
      '  </section>' +
      '  <div class="mim-bar" id="mim-bar">' +
      '    <span id="mim-status" class="mim-status"></span>' +
      '    <span class="mim-bar-acts">' +
      '      <button type="button" class="mim-btn mim-nadia" id="mim-nadia" aria-pressed="false">นาเดียร์: ปิด</button>' +
      '      <button type="button" class="mim-btn mim-primary" id="mim-enable" hidden>เปิดใช้งาน</button>' +
      '    </span>' +
      '  </div>' +
      '  <div id="mim-msgs" class="mim-msgs" aria-live="polite"></div>' +
      '  <div class="mim-teach" id="mim-teach" hidden>' +
      '    <div class="mim-teach-label">สอนมิ้ม: พิมพ์คำถาม แล้วกดปุ่มคำตอบ ระบบจะใส่ | ให้เอง</div>' +
      '    <div class="mim-gaps" id="mim-gaps" hidden></div>' +
      '    <div class="mim-tray" id="mim-tray" hidden></div>' +
      '    <div class="mim-teach-box">' +
      '      <div class="mim-teach-mirror" id="mim-teach-mirror" aria-hidden="true"></div>' +
      '      <textarea id="mim-teach-input" class="mim-teach-input" rows="2" spellcheck="false" placeholder="คำถาม"></textarea>' +
      '    </div>' +
      '  </div>' +
      '  <form class="mim-compose" id="mim-form">' +
      '    <button type="button" class="mim-btn mim-qa" id="mim-qa">คำถาม</button>' +
      '    <textarea id="mim-input" rows="1" placeholder="พิมพ์ถามมิ้ม (Ctrl+Enter = ส่ง)"></textarea>' +
      '    <button type="submit" class="mim-send" id="mim-send">ส่ง</button>' +
      '    <button type="button" class="mim-btn" id="mim-classroom" title="ส่งข้อความที่พิมพ์ไปเป็นหัวข้อในห้องเรียน">ห้องเรียน</button>' +
      '  </form>' +
      '  <div class="mim-suggest" id="mim-suggest" hidden>' +
      '    <span id="mim-suggest-text"></span>' +
      '    <button type="button" class="mim-btn mim-primary" id="mim-suggest-take">รับ</button>' +
      '  </div>' +
      '  <input type="file" id="mim-file" accept=".txt,text/plain" hidden>' +
      '</div>';
  }

  function renderWebUnit() {
    const summary = $('mim-brain-summary');
    const runtime = $('mim-brain-runtime');
    const list = $('mim-brain-list');
    if (!summary || !runtime || !list) return;
    while (runtime.firstChild) runtime.removeChild(runtime.firstChild);
    while (list.firstChild) list.removeChild(list.firstChild);

    const N = E();
    const W = N && N.WebUnit;
    if (!W || typeof W.snapshot !== 'function') {
      summary.textContent = 'ยังไม่พบโมดูล Web Unit';
      return;
    }

    let snapshot;
    try { snapshot = W.snapshot(); }
    catch (_) {
      summary.textContent = 'อ่านข้อมูลทะเบียนไม่สำเร็จ';
      return;
    }

    const brains = snapshot.registry && Array.isArray(snapshot.registry.brains)
      ? snapshot.registry.brains : [];
    summary.textContent = 'ทะเบียนสมอง ' + brains.length + ' รายการ · โหมดอ่านอย่างเดียว';

    const routeLines = [
      'แชตหลัก: ChatNode → Thinker',
      'Fly Registry: ' + (snapshot.runtime.flyRegistryConnected ? 'เชื่อมต่อแล้ว' : 'ยังไม่พร้อม'),
      'Brain Router: ' + (snapshot.runtime.brainRouterLoaded ? 'โหลดแล้ว' : 'ยังไม่โหลด'),
      'Model Room: ' + (snapshot.runtime.modelRoomLoaded ? 'โหลดแล้ว' : 'ยังไม่โหลด'),
      'Multi-Brain Pipeline: ' + (snapshot.runtime.multiBrainPipelineLoaded ? 'โหลดแล้ว · ใช้ผ่านเส้นทาง fallback ที่กำหนด' : 'ยังไม่โหลด'),
      'Thai Primary fallback: ' + (snapshot.runtime.thaiPrimaryFallbackLoaded ? 'เปิดใช้แบบ ' + (snapshot.runtime.thaiPrimaryFallbackMode || 'local-only') : 'ยังไม่โหลด')
    ];
    routeLines.forEach(function (line) {
      runtime.appendChild(el('div', 'mim-brain-runtime-row', line));
    });

    brains.forEach(function (brain) {
      const card = el('article', 'mim-brain-card');
      const title = el('strong', 'mim-brain-card-title', brain.id);
      const meta = el('div', 'mim-brain-card-meta',
        'v' + (brain.version || '?') + ' · ' + (brain.kind || 'specialist') + ' · ' + (brain.privacy || 'privacy unknown'));
      const caps = el('div', 'mim-brain-card-caps',
        Array.isArray(brain.capabilities) ? brain.capabilities.join(' · ') : '');
      card.appendChild(title);
      card.appendChild(meta);
      card.appendChild(caps);
      list.appendChild(card);
    });

    const limits = snapshot.limits || {};
    const foot = $('mim-brain-foot');
    if (foot) {
      foot.textContent = 'ขอบเขต: Router ' + (limits.maxBrains || 0) +
        ' สมอง · Fly ' + (limits.flyMaxCandidates || 0) + ' ตัวเลือก · ' +
        (limits.flyMaxLearnedOutputs || 0) + ' ผลลัพธ์ที่เรียนรู้ล่าสุด · ไม่อ่าน/เขียน MiM memory · ไม่ใช้เครือข่าย · ไม่สั่งเครื่องมือ';
    }
  }

  function closeWebUnit() {
    const panel = $('mim-brain-panel');
    if (panel) panel.hidden = true;
    const button = $('mim-brain-toggle');
    if (button) { button.setAttribute('aria-expanded', 'false'); button.focus(); }
  }

  function build() {
    if (state.root) return;
    const root = el('div', 'mim-overlay');
    root.id = 'mim-root';
    root.hidden = true;
    root.innerHTML = template();
    document.body.appendChild(root);
    state.root = root;

    $('mim-close').addEventListener('click', close);
    $('mim-look-toggle').addEventListener('click', function () {
      const panel = $('mim-look-panel');
      panel.hidden = !panel.hidden;
      $('mim-look-toggle').setAttribute('aria-expanded', panel.hidden ? 'false' : 'true');
    });
    $('mim-brain-toggle').addEventListener('click', function () {
      const panel = $('mim-brain-panel');
      if (!panel) return;
      panel.hidden = !panel.hidden;
      $('mim-brain-toggle').setAttribute('aria-expanded', panel.hidden ? 'false' : 'true');
      if (!panel.hidden) {
        renderWebUnit();
        const active = document.activeElement;
        if (active && typeof active.blur === 'function') active.blur();
      }
    });
    $('mim-brain-close').addEventListener('click', closeWebUnit);
    $('mim-look-panel').addEventListener('click', function (e) {
      const button = e.target.closest('[data-mim-palette]');
      if (!button) return;
      applyAppearance(button.getAttribute('data-mim-palette'), true);
    });
    applyAppearance(readAppearance(), false);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { stopCloudBlink(); stopCloudMagnet(); }
      else { scheduleCloudBlink(); scheduleCloudMagnet(); }
    });
    window.addEventListener('resize', function () {
      if (state.open && state.cloud.targetIndex >= 0) {
        const cloud = $('mim-cloud');
        const point = cloudGridPoint(state.cloud.targetIndex);
        if (cloud && point) {
          cloud.style.left = point.x + 'px';
          cloud.style.top = point.y + 'px';
        }
      }
    });
    root.addEventListener('click', function (e) {
      if (e.target === root) close();
    });
    $('mim-form').addEventListener('submit', function (e) {
      e.preventDefault();
      if (state.teachOpen) sendTeach();
      else send();
    });
    $('mim-input').addEventListener('focus', function () {
      if (state.open) setCloudMood('listening');
    });
    $('mim-input').addEventListener('blur', function () {
      const cloud = $('mim-cloud');
      if (cloud && cloud.getAttribute('data-mood') === 'listening') setCloudMood('idle');
    });
    $('mim-input').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        send();
      }
    });
    $('mim-teach-input').addEventListener('input', renderMirror);
    // พิมพ์ใหม่: ซ่อนข้อเสนอเก่าทันที (กันกดรับข้อความที่ไม่ตรงแล้ว) แล้วคำนวณข้อเสนอใหม่หลังหยุดพิมพ์ 80 ms
    // เพราะโมเดลส่วนผสมใช้เวลาหลายมิลลิวินาทีต่อครั้ง ไม่ควรทำทุกตัวอักษร
    let suggestTimer = 0;
    $('mim-input').addEventListener('input', function () {
      hideSuggest();
      clearTimeout(suggestTimer);
      suggestTimer = setTimeout(refreshSuggest, 80);
    });
    $('mim-suggest-take').addEventListener('click', takeSuggest);
    refreshSuggest();
    $('mim-teach-input').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        sendTeach();
      }
    });
    $('mim-qa').addEventListener('click', onQaButton);
    $('mim-classroom').addEventListener('click', function () {
      const C = window.ninoClassroom;
      if (C && C.openWith) C.openWith($('mim-input').value.trim());
    });
    // ปุ่มพิมพ์ทั้งหมดในป็อปอัพต้องไม่ทะลุไปถึงทางลัดของแชตหลัก (เช่น Ctrl+Enter ส่งข้อความของ Code/Roleplay)
    // Escape จัดการตรงนี้ก่อนหยุดการทะลุ เพราะตัวจัดการ Escape ที่ document จะไม่ได้รับเหตุการณ์แล้ว
    root.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') close();
      e.stopPropagation();
    });
    $('mim-enable').addEventListener('click', enable);
    $('mim-nadia').addEventListener('click', toggleNadia);
    $('mim-export').addEventListener('click', exportText);
    $('mim-import').addEventListener('click', function () {
      $('mim-file').click();
    });
    $('mim-file').addEventListener('change', importText);
  }

  // เริ่ม Rust แบบไม่บล็อก UI และลองใหม่ในครั้งถัดไปที่เปิดมิ้มเมื่อโหลดล้มเหลว
  function warmRustCore() {
    if (state.rustReady) return Promise.resolve(true);
    if (state.rustPromise) return state.rustPromise;
    const loader = E() && E().RustCoreLoader;
    if (!loader || typeof loader.load !== 'function') return Promise.resolve(null);
    state.rustPromise = Promise.resolve().then(() => loader.load()).then(runtime => {
      state.rustReady = !!runtime;
      return runtime;
    }, () => null).finally(() => { state.rustPromise = null; });
    return state.rustPromise;
  }

  function boot() {
    warmRustCore();
    if (state.booted) return Promise.resolve(true);
    const N = E();
    const bus = new N.Bus();
    const graph = new N.Graph();
    const store = new N.KnowledgeStore().load();
    const retrieval = graph.add(new N.RetrievalNode('retrieval', bus, store));
    const language = graph.add(new N.LanguageNode('language', bus, store));
    const thinker = graph.add(new N.ThinkNode('thinker', bus, store, retrieval, language));
    const chatNode = graph.add(new N.ChatNode('chat', bus, store, thinker));
    chatNode.drafter = draftWithLocalModel;

    if (store.ensureSeed(N.SEED_KNOWLEDGE)) store.save();
    // ชุดความรู้เริ่มต้น: เติมเฉพาะคำถามที่ยังไม่มี และบันทึกรุ่นไว้ จึงไม่เขียนทับความรู้ของผู้ใช้
    const packBefore = store.settings.packVersion;
    if (N.Learn && window.NINO_PACK_TH) N.Learn.ensurePack(store, window.NINO_PACK_TH);
    if (store.settings.packVersion !== packBefore) store.save();

    // ขั้นตอนคิดแสดงสดระหว่างเอนจินคิด: กล่องกำลังคิดจะถูกแทนด้วยฟองคำตอบเมื่อ chat.out มาถึง
    bus.on('think.begin', function () { setCloudMood('thinking'); clearLive(); state.live = liveBubble(); });
    // ร่างดิบจากโมเดลตัวอักษรที่สุ่มออกมาทีละตัว (ยังไม่ผ่านการตรวจ จึงแสดงเป็นร่างเท่านั้น)
    bus.on('think.token', function (m) {
      setCloudMood('thinking');
      if (!state.live) return;
      let d = state.live.querySelector('.mim-live-draft');
      if (!d) {
        d = el('div', 'mim-live-draft');
        d.appendChild(el('div', 'mim-live-draft-label'));
        d.appendChild(el('div', 'mim-live-draft-text'));
        state.live.querySelector('.mim-bub').appendChild(d);
        d.__n = 0; d.__swaps = 0; d.__prevN = 0; d.__prevSwaps = 0; d.__att = 0;
      }
      // นับข้ามความพยายาม: ความพยายามใหม่เริ่มตัวนับของตัวเองแต่ยังรวมยอดเดิม
      if (m.attempt !== d.__att) { d.__prevN = d.__n; d.__prevSwaps = d.__swaps; d.__att = m.attempt; }
      d.__n = d.__prevN + [...m.text].length;
      d.__swaps = d.__prevSwaps + (m.swaps || 0);
      const sp = document.createElement('span');
      sp.textContent = m.text;
      const c = m.conf || 0;
      sp.className = 'mim-conf ' + (c >= 0.5 ? 'mim-conf-hi' : c >= 0.2 ? 'mim-conf-mid' : 'mim-conf-lo');
      d.querySelector('.mim-live-draft-text').appendChild(sp);
      const self = d.__n ? Math.round(100 * (1 - d.__swaps / d.__n)) : 100;
      d.querySelector('.mim-live-draft-label').textContent = 'ร่างดิบ ยังไม่ผ่านการตรวจ · รู้จัก ' + (m.pct || 0) + '% · โมเดลเลือกเอง ' + self + '% · ความพยายามที่ ' + (m.attempt || 1);
    });
    bus.on('think.step', function (m) {
      const ul = state.live && state.live.querySelector('.mim-live-steps');
      if (!ul) return;
      ul.appendChild(el('li', '', m.text));
      const msgs = $('mim-msgs');
      if (msgs) msgs.scrollTop = msgs.scrollHeight;
    });

    // Real local-LLM stream only: consume ordered runtime events, never animate a completed answer.
    bus.on('chat.llm.stream', function (event) {
      if (!event || typeof event !== 'object') return;
      if (event.type === 'answer.start') {
        clearLive();
        if (!window.NINOAnswerStream || typeof window.NINOAnswerStream.createConsumer !== 'function') return;
        state.llmStreamConsumer = window.NINOAnswerStream.createConsumer(function (snapshot) {
          if (snapshot.state === 'invalid' || snapshot.state === 'error' || snapshot.state === 'cancelled') {
            if (state.live) clearLive();
            return;
          }
          if (!state.live) state.live = liveBubble();
          const textNode = state.live.querySelector('.mim-live-llm-text');
          const label = state.live.querySelector('.mim-live-label');
          if (textNode) {
            textNode.hidden = false;
            textNode.textContent = snapshot.text || '';
          }
          if (label) {
            label.textContent = snapshot.state === 'complete'
              ? 'โมเดลสร้างข้อความเสร็จแล้ว'
              : snapshot.state === 'validated'
                ? 'ตรวจคำตอบจากโมเดลแล้ว'
                : 'กำลังสร้างคำตอบจากโมเดลจริง';
          }
          const msgs = $('mim-msgs');
          if (msgs) msgs.scrollTop = msgs.scrollHeight;
        });
      }
      if (state.llmStreamConsumer) state.llmStreamConsumer.accept(event);
    });
    function renderChatOut(m) {
      setCloudMood('happy');
      clearTimeout(state.cloud.moodTimer);
      state.cloud.moodTimer = setTimeout(function () { setCloudMood('idle'); }, 1700);
      // Keep the originating question attached to its own actions and evidence.
      const question = typeof m.question === 'string' && m.question ? m.question : state.lastQ;
      const fixable = (m.kind === 'answer' || m.kind === 'composed') && question;
      const teachable = (m.kind === 'fallback' || m.kind === 'related' || m.kind === 'generated') && question;
      const webable = m.kind === 'fallback' && question;
      let extra = teachable ? { fix: question, fixLabel: 'สอนเรื่องนี้', web: webable ? question : '' } : null;
      if (fixable) extra = { fix: question };
      // คำตอบจากความรู้ของมิ้มมีปุ่มตอบถูก/ไม่ถูก เพื่อให้ผู้ใช้บอกผลได้โดยตรง
      if (m.entryQ || m.policyDecisionId) extra = Object.assign(extra || {}, { feedback: { entryQ: m.entryQ || '', decisionId: m.policyDecisionId || '', spikingObservationId: m.spikingObservationId || '' } });
      if (m.log && m.log.length) extra = Object.assign(extra || {}, { log: m.log });
      if (m.refs && m.refs.length) extra = Object.assign(extra || {}, { refs: m.refs });
      if (m.steps && m.steps.length) extra = Object.assign(extra || {}, { steps: m.steps });
      if (m.unsure) extra = Object.assign(extra || {}, { unsure: true });
      extra = Object.assign(extra || {}, { stream: true });
      bubble('nino', m.text, m.meta, extra, 'mim');
      refreshBar();
    }

    bus.on('chat.out', function (m) {
      clearLive();
      const question = m && typeof m.question === 'string' && m.question ? m.question : state.lastQ;
      const requestSeq = state.chatRequestSeq;
      const F = E() && E().MultiBrainFallback;
      // Only an unknown local answer may consult the deterministic local Thai table.
      // The existing thinker remains the primary path; no user memory is sent or modified.
      if (m && m.kind === 'fallback' && question && question === state.lastQ &&
          F && typeof F.resolve === 'function') {
        F.resolve(question).then(function (result) {
          if (requestSeq !== state.chatRequestSeq) {
            renderChatOut(m);
            return;
          }
          if (result && result.status === 'ok' && result.sourceId === 'mim/data/thai-primary.js') {
            const enhanced = Object.assign({}, m, {
              kind: 'primary',
              text: result.text,
              meta: [m.meta, 'คำตอบจากตารางภาษาไทยในเครื่อง · ไม่ใช้เครือข่าย'].filter(Boolean).join(' · '),
              refs: [{ role: 'แหล่งความรู้', q: result.sourceId }],
              steps: [],
              unsure: false
            });
            renderChatOut(enhanced);
          } else {
            renderChatOut(m);
          }
        }).catch(function () {
          renderChatOut(m);
        });
        return;
      }
      renderChatOut(m);
    });
    bus.on('error', function (e) {
      setCloudMood('confused');
      state.cloud.moodTimer = setTimeout(function () { setCloudMood('idle'); }, 2200);
      clearLive();
      const msg = e && e.err && e.err.message ? e.err.message : 'ไม่ทราบสาเหตุ';
      bubble('nino', 'เกิดข้อผิดพลาด: ' + msg, '', null, 'mim');
    });

    state.bus = bus;
    state.store = store;
    // Attach the first local-only Agent bridge to the existing store/retrieval objects.
    if (N.MiMAgentBridge && typeof N.MiMAgentBridge.attach === 'function') {
      try { state.agentRuntime = N.MiMAgentBridge.attach(store, retrieval); } catch (error) { state.agentRuntime = null; }
    }
    // Workspace/Atomic are additive and isolated from legacy personal-memory keys.
    if (N.MiMWorkspace && N.MiMAtomic) {
      try {
        state.workspaceStore = N.MiMWorkspace.create();
        state.atomicCoordinator = N.MiMAtomic.create({ workspace: state.workspaceStore });
      } catch (error) {
        state.workspaceStore = null;
        state.atomicCoordinator = null;
      }
    }
    state.booted = true;

    bubble('nino', 'สวัสดีค่ะ นี่คือมิ้ม ระบบตอบคำถามที่ทำงานในเครื่องของคุณ ใช้โมเดลตัวอักษรที่เขียนเองช่วยเลือกคำตอบและเติมคำ ไม่เรียกบริการภายนอก ถ้าอยากสอนฉัน กดปุ่มคำถาม พิมพ์คำถาม แล้วกดคำตอบค่ะ ถ้าอยากให้พี่นาเดียร์ช่วยตอบด้วย กดปุ่มนาเดียร์ได้ค่ะ', '', null, 'mim');
    return Promise.resolve(true);
  }

  // ร่างคำตอบของคำถามที่มิ้มตอบไม่ได้ด้วยโมเดลในเครื่อง ถ้าโมเดลไม่พร้อมหรือไม่แน่ใจ คืน null
  const DRAFT_SYSTEM = 'ตอบคำถามเป็นภาษาไทยสั้นๆ ไม่เกิน 3 ประโยค ตอบเฉพาะสิ่งที่แน่ใจ ถ้าไม่แน่ใจให้ตอบว่า ไม่แน่ใจ';
  function draftWithLocalModel(q) {
    const L = window.NINOLocalLLM;
    if (!L || typeof L.isReady !== 'function' || !L.isReady() || typeof L.generate !== 'function') return Promise.resolve(null);
    return L.generate({ systemInstruction: DRAFT_SYSTEM, contents: [{ role: 'user', parts: [{ text: q }] }], maxTokens: 160 })
      .then(function (t) { const s = String(t || '').trim(); return s && s.indexOf('ไม่แน่ใจ') < 0 ? s : null; });
  }

  // ปุ่มเลื่อนกลับไปต้นข้อความของมิ้ม: ให้ขอบบนของฟองนี้ขึ้นมาอยู่บนสุดของกล่องข้อความ
  // เลื่อนแบบนุ่มนวล ถ้าผู้ใช้ตั้งค่าลดการเคลื่อนไหวไว้ จะเลื่อนทันที
  function toTopButton(wrap) {
    const btn = el('button', 'mim-to-top');
    btn.type = 'button';
    btn.title = 'ขึ้นไปยังข้อความนี้';
    btn.setAttribute('aria-label', 'เลื่อนขึ้นไปยังข้อความนี้');
    btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 14l6-6 6 6"/><path d="M6 19l6-6 6 6" opacity=".45"/></svg>';
    btn.addEventListener('click', function () {
      const msgs = $('mim-msgs');
      if (!msgs || !wrap.isConnected) return;
      const top = Math.max(0, wrap.getBoundingClientRect().top - msgs.getBoundingClientRect().top + msgs.scrollTop - 8);
      const reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      if (reduce || typeof msgs.scrollTo !== 'function') msgs.scrollTop = top;
      else msgs.scrollTo({ top: top, behavior: 'smooth' });
      btn.classList.remove('flash');
      void btn.offsetWidth; // เริ่มแอนิเมชันวงแสงใหม่ทุกครั้งที่กด
      btn.classList.add('flash');
    });
    return btn;
  }

  // extra.teach = { q, a } ใส่ปุ่ม "จำคำตอบนี้" ให้คำตอบจากนาเดียร์ (จำได้เมื่อผู้ใช้กดเองเท่านั้น)
  // extra.fix = คำถาม ใส่ปุ่ม "ผิด ช่วยแก้" ให้เปิดช่องสอนพร้อมคำถามเดิม
  // รายการความรู้ที่คำตอบใช้จริง (ของจริงจากเอนจิน ไม่ได้แต่งขึ้น)
  function refsBlock(refs) {
    const d = el('div', 'mim-refs');
    d.appendChild(el('span', 'mim-refs-label', 'อ้างอิง:'));
    refs.forEach(function (r) { d.appendChild(el('span', 'mim-ref', r.role + ' · ' + r.q)); });
    return d;
  }

  // ขั้นตอนคิดที่เอนจินทำจริงสำหรับคำตอบนี้ แสดงทีละขั้นให้เห็นลำดับ (บันทึกไว้แล้ว ไม่ได้คำนวณใหม่ตอนแสดง)
  function stepsBlock(steps) {
    const d = el('details', 'mim-log mim-steps');
    d.open = true;
    d.appendChild(el('summary', 'mim-log-sum', 'ขั้นตอนคิด (' + steps.length + ')'));
    const ul = el('ul', 'mim-log-list');
    d.appendChild(ul);
    steps.forEach(function (st, i) {
      setTimeout(function () { ul.appendChild(el('li', '', st.text)); }, 120 * i);
    });
    return d;
  }

  // กล่องกำลังคิด: แสดงขั้นตอนที่เอนจินคิดจริงทีละขั้นระหว่างรอคำตอบ (ไม่ใช่รายการที่เตรียมไว้ล่วงหน้า)
  function liveBubble() {
    const msgs = $('mim-msgs');
    const wrap = el('div', 'flex flex-col items-start');
    const box = el('div', 'mim-bub mim-bub-nino mim-live');
    box.appendChild(el('span', 'mim-chip mim-chip-mim', 'มิ้ม'));
    const head = el('div', 'mim-live-head');
    head.appendChild(el('span', 'mim-live-dot'));
    const label = el('span', 'mim-live-label', 'กำลังคิด');
    head.appendChild(label);
    const stop = el('button', 'mim-live-stop', 'หยุด');
    stop.type = 'button';
    stop.setAttribute('aria-label', 'หยุดการคิด');
    stop.addEventListener('click', function () { stop.disabled = true; state.bus.emit('chat.cancel'); });
    head.appendChild(stop);
    box.appendChild(head);
    const llmText = el('div', 'mim-live-llm-text');
    llmText.hidden = true;
    llmText.setAttribute('aria-live', 'polite');
    box.appendChild(llmText);
    box.appendChild(el('ul', 'mim-log-list mim-live-steps'));
    wrap.appendChild(box);
    msgs.appendChild(wrap);
    msgs.scrollTop = msgs.scrollHeight;
    return wrap;
  }
  function clearLive() {
    if (state.live) { state.live.remove(); state.live = null; }
    state.llmStreamConsumer = null;
  }

  // แยกข้อความเป็นหน่วยอักขระที่แสดงผลได้ (ภาษาไทยมีตัวกำกับวรรณยุกต์ที่ต้องอยู่กับตัวหลัก)
  const SEG = (typeof Intl !== 'undefined' && Intl.Segmenter) ? new Intl.Segmenter('th', { granularity: 'grapheme' }) : null;
  function graphemes(text) {
    return SEG ? Array.from(SEG.segment(text), s => s.segment) : Array.from(text);
  }

  // พิมพ์คำตอบแบบสตรีม: ข้อความเต็มอยู่ใน DOM ตั้งแต่แรก (อ่านและค้นได้ทันที)
  // แต่ละหน่วยอักขระเริ่มเป็นโปร่งใสและค่อยปรากฏตามลำดับด้วย CSS ไม่ต้องใช้ตัวจับเวลาต่อตัวอักษร
  // ผู้ใช้ที่ตั้งค่าลดการเคลื่อนไหว หรือแตะข้อความระหว่างพิมพ์ จะเห็นข้อความเต็มทันที
  const STREAM_MS_PER_CHAR = 22, STREAM_MIN_MS = 400, STREAM_MAX_MS = 2400;
  function streamInto(node, text) {
    const reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (reduce || !text) { node.textContent = text; return; }
    const parts = graphemes(text);
    const n = parts.length;
    const total = Math.min(STREAM_MAX_MS, Math.max(STREAM_MIN_MS, n * STREAM_MS_PER_CHAR));
    const step = total / n;
    node.classList.add('mim-streaming');
    parts.forEach(function (g, i) {
      const s = document.createElement('span');
      s.className = 'mim-tok';
      s.style.animationDelay = Math.round(i * step) + 'ms';
      s.textContent = g;
      node.appendChild(s);
    });
    const caret = el('span', 'mim-caret');
    caret.setAttribute('aria-hidden', 'true');
    node.appendChild(caret);
    const finish = function () {
      node.classList.remove('mim-streaming');
      node.classList.add('mim-done');
      if (caret.isConnected) caret.remove();
      node.removeEventListener('click', finish);
    };
    node.addEventListener('click', finish);
    setTimeout(finish, total + 300);
  }

  // source = 'mim' | 'nadia' ใช้เลือกป้ายชื่อที่หัวฟอง
  function bubble(role, text, meta, extra, source) {
    const msgs = $('mim-msgs');
    const wrap = el('div', 'flex flex-col ' + (role === 'user' ? 'items-end' : 'items-start'));
    // สไตล์ของฟองข้อความอยู่ใน mim.css เองทั้งหมด เพื่อไม่ต้องพึ่ง Tailwind (ใช้ได้แม้ออฟไลน์)
    let box;
    if (role === 'user') {
      box = el('div', 'mim-bub mim-bub-user', text);
    } else {
      box = el('div', 'mim-bub mim-bub-nino');
      const isNadia = source === 'nadia';
      box.appendChild(el('span', 'mim-chip ' + (isNadia ? 'mim-chip-nadia' : 'mim-chip-mim'), isNadia ? NADIA().NAME : 'มิ้ม'));
      const tx = el('div', 'mim-bub-text');
      if (extra && extra.stream) streamInto(tx, nameOf(text));
      else tx.textContent = nameOf(text);
      box.appendChild(tx);
      if (meta) box.appendChild(el('div', 'mim-bub-meta', meta));
      if (extra && extra.log && extra.log.length) {
        const d = el('details', 'mim-log');
        d.appendChild(el('summary', 'mim-log-sum', 'LOG: ระบบยังขาดอะไร (' + extra.log.length + ')'));
        const ul = el('ul', 'mim-log-list');
        for (const line of extra.log) ul.appendChild(el('li', '', line));
        d.appendChild(ul);
        box.appendChild(d);
      }
      if (extra && extra.unsure) box.appendChild(el('div', 'mim-unsure', 'ไม่มั่นใจ: คำตอบนี้ไม่มีคำเนื้อหาร่วมกับคำถาม ดูรายการอ้างอิงด้านล่าง หรือสอนคำตอบที่ถูกได้ค่ะ'));
      if (extra && extra.refs && extra.refs.length) box.appendChild(refsBlock(extra.refs));
      if (extra && extra.steps && extra.steps.length) box.appendChild(stepsBlock(extra.steps));
      const acts = el('div', 'mim-bub-acts');
      if (extra && extra.teach) acts.appendChild(teachButton(extra.teach));
      if (extra && extra.learn) acts.appendChild(learnButton(extra.learn));
      if (extra && extra.fix) acts.appendChild(fixButton(extra.fix, extra.fixLabel));
      if (extra && extra.web && webOn()) acts.appendChild(webButton(extra.web));
      if (extra && extra.feedback) feedbackButtons(extra.feedback).forEach(b => acts.appendChild(b));
      if (acts.childNodes.length) box.appendChild(acts);
      // ทุกคำตอบของมิ้มมีปุ่มเลื่อนกลับมาที่ต้นข้อความนี้ อยู่มุมขวาล่างของฟอง
      const foot = el('div', 'mim-bub-foot');
      foot.appendChild(toTopButton(wrap));
      box.appendChild(foot);
    }
    wrap.appendChild(box);
    msgs.appendChild(wrap);
    msgs.scrollTop = msgs.scrollHeight;
    return wrap;
  }

  const TEACH_RESULT = {
    'new': 'จำแล้วค่ะ ต่อไปมิ้มจะตอบเรื่องนี้ได้แม้ออฟไลน์',
    'updated': 'อัปเดตความรู้เดิมให้เป็นคำตอบนี้แล้วค่ะ',
    'full': 'ความรู้เต็มแล้วค่ะ ลบรายการเก่าบางส่วนก่อนได้ไหมคะ',
    'too_long': 'ข้อความยาวเกินกำหนดค่ะ จึงยังจำไม่ได้',
    'invalid': 'คำถามหรือคำตอบว่างเปล่า จึงยังจำไม่ได้ค่ะ'
  };

  function teachButton(pair) {
    const btn = el('button', 'mim-bub-act mim-bub-teach', 'จำคำตอบนี้');
    btn.type = 'button';
    btn.addEventListener('click', function () {
      if (!state.store) return;
      const r = NADIA().teach(state.store, pair.q, pair.a);
      btn.disabled = true;
      btn.textContent = r.status === 'new' ? 'จำแล้ว' : (r.status === 'updated' ? 'อัปเดตแล้ว' : 'จำไม่ได้');
      bubble('nino', TEACH_RESULT[r.status] || 'จำไม่ได้ค่ะ', '', null, 'mim');
      refreshBar();
    });
    return btn;
  }

  // ปุ่มยืนยันของโหมด 1: มิ้มจำคำถามที่ผู้ใช้ถาม โดยใช้คำตอบที่สอนไว้เดิมของรายการนั้น ไม่ใช่ข้อความของโมเดล
  // ผลคือคำถามรูปนี้ครั้งหน้ามิ้มตอบเองได้ โดยไม่ต้องเรียกโมเดล
  function learnButton(pair) {
    const btn = el('button', 'mim-bub-act mim-bub-teach', 'ใช่ ตอบตรง ให้มิ้มจำ');
    btn.type = 'button';
    btn.addEventListener('click', function () {
      if (!state.store || !pair.entry || !pair.entry.a) return;
      const r = E().Learn.teach(state.store, pair.q, pair.entry.a);
      btn.disabled = true;
      btn.textContent = r.status === 'new' ? 'จำแล้ว' : (r.status === 'updated' ? 'อัปเดตแล้ว' : 'จำไม่ได้');
      const msg = r.status === 'new' ? 'มิ้มจำคำถามนี้แล้วค่ะ ครั้งหน้าจะตอบเองได้โดยไม่ต้องใช้โมเดล' : (TEACH_RESULT[r.status] || 'จำไม่ได้ค่ะ');
      bubble('nino', msg, '', null, 'mim');
      refreshBar();
    });
    return btn;
  }

  // ปุ่มตอบถูก / ไม่ถูกส่งเป้าหมายแยกกัน: ความรู้ที่แสดง (entryQ) และการตัดสินใจเฉพาะรอบ (decisionId)
  function feedbackButtons(target) {
    const q = typeof target === 'string' ? target : (target && target.entryQ) || '';
    const decisionId = target && typeof target === 'object' ? target.decisionId || '' : '';
    const spikingObservationId = target && typeof target === 'object' ? target.spikingObservationId || '' : '';
    const yes = el('button', 'mim-bub-act mim-bub-verdict mim-bub-verdict-yes', 'ตอบถูก');
    const no = el('button', 'mim-bub-act mim-bub-verdict mim-bub-verdict-no', 'ไม่ถูก');
    yes.type = 'button';
    no.type = 'button';
    function send(ok, chosen) {
      if (!state.bus || (!q && !decisionId)) return;
      state.bus.emit('chat.feedback', { q: q, ok: ok, decisionId: decisionId, spikingObservationId: spikingObservationId });
      yes.disabled = true;
      no.disabled = true;
      chosen.textContent = 'บันทึกแล้ว';
    }
    yes.addEventListener('click', () => send(true, yes));
    no.addEventListener('click', () => send(false, no));
    return [yes, no];
  }

  function fixButton(question, label) {
    const btn = el('button', 'mim-bub-act mim-bub-fix', label || 'ผิด ช่วยแก้');
    btn.type = 'button';
    btn.addEventListener('click', function () {
      openTeach(question + ' | ');
    });
    return btn;
  }

  // ---- ช่องสอน: คำถามเป็นสีชมพู คำตอบเป็นสีทอง คั่นด้วย | ----

  function splitTeach(v) {
    const i = v.indexOf('|');
    if (i < 0) return { q: v, sep: false, a: '' };
    return { q: v.slice(0, i), sep: true, a: v.slice(i + 1) };
  }

  // ทับซ้อนสีบนช่องพิมพ์ (ข้อความในช่องพิมพ์โปร่งใส แสดงสีจากชั้นนี้แทน)
  function renderMirror() {
    const input = $('mim-teach-input');
    const mirror = $('mim-teach-mirror');
    const parts = splitTeach(input.value);
    mirror.textContent = '';
    if (parts.q) mirror.appendChild(el('span', 'mim-tq', parts.q));
    if (parts.sep) mirror.appendChild(el('span', 'mim-tsep', '|'));
    if (parts.a) mirror.appendChild(el('span', 'mim-ta', parts.a));
    // ปลายบรรทัดว่างต้องมีความสูงจริงเพื่อให้ตำแหน่งตรงกับช่องพิมพ์
    mirror.appendChild(document.createTextNode(' '));
    syncMirrorScroll();
  }

  function syncMirrorScroll() {
    const input = $('mim-teach-input');
    const mirror = $('mim-teach-mirror');
    mirror.scrollTop = input.scrollTop;
  }

  // ปุ่มคำถาม: เปิดช่องสอน แล้วกดซ้ำเพื่อใส่คำตอบ (คั่น | ให้เอง) และกดอีกครั้งเพื่อปิด
  function onQaButton() {
    if (!state.teachOpen) {
      openTeach('');
      return;
    }
    const input = $('mim-teach-input');
    if (input.value.indexOf('|') < 0) {
      input.value = input.value.replace(/\s+$/, '') + ' | ';
      renderMirror();
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
      refreshQa();
      return;
    }
    closeTeach();
  }

  // ค้นเว็บหาคำตอบ: เฉพาะตอนผู้ใช้เปิดสวิตช์ค้นเว็บไว้ ผลเข้าถาดรอยืนยัน ไม่เข้าความรู้เอง
  function webOn() {
    return Boolean(window.ninoWeb && typeof window.ninoWeb.on === 'function' && window.ninoWeb.on() && E().WebCand);
  }

  function webButton(question) {
    const btn = el('button', 'mim-bub-act mim-bub-web', 'ค้นเว็บหาคำตอบ');
    btn.type = 'button';
    btn.addEventListener('click', function () { lookupWeb(question, btn); });
    return btn;
  }

  async function lookupWeb(question, btn) {
    if (!state.store || !webOn()) {
      bubble('nino', 'การค้นเว็บปิดอยู่ เปิดสวิตช์ค้นเว็บก่อนค่ะ', '', null, 'mim');
      return;
    }
    const N = E();
    btn.disabled = true;
    btn.textContent = 'กำลังค้นเว็บ...';
    let results = [];
    let errs = [];
    try {
      results = await window.ninoWeb.search(question, { wiki: true, perSource: 6 });
      errs = Array.isArray(results && results.errs) ? results.errs : [];
    } catch (e) {
      errs = [String((e && e.message) || e).slice(0, 160)];
    }
    const found = N.WebCand.candidates(question, results);
    const added = N.WebCand.queue(state.store, found);
    state.store.save();
    btn.disabled = false;
    btn.textContent = 'ค้นเว็บอีกครั้ง';
    if (!found.length) {
      const why = errs.length ? ' (' + errs[0] + ')' : '';
      bubble('nino', 'ค้นเว็บแล้วไม่พบประโยคนิยามที่ตรงกับคำถามนี้' + why + ' มิ้มจึงยังไม่จำอะไรเพิ่มค่ะ', '', null, 'mim');
    } else if (!added) {
      bubble('nino', 'ผลค้นเว็บเรื่องนี้มีอยู่ในความรู้หรือในรายการรอยืนยันแล้วค่ะ', '', null, 'mim');
    } else {
      bubble('nino', 'พบ ' + found.length + ' ข้อจากเว็บ แต่ยังไม่ได้จำค่ะ กดปุ่มคำถาม (สอนมิ้ม) เพื่อดูรายการ "รอยืนยันจากเว็บ" แล้วกดยืนยันหรือทิ้งเองทีละข้อ', '', null, 'mim');
    }
    renderTray();
    refreshBar();
  }

  function renderTray() {
    const box = $('mim-tray');
    if (!box) return;
    const N = E();
    const rows = state.store && N.WebCand ? N.WebCand.list(state.store) : [];
    box.textContent = '';
    box.hidden = rows.length === 0;
    if (!rows.length) return;
    const head = el('div', 'mim-tray-head');
    head.appendChild(el('div', 'mim-teach-label', 'รอยืนยันจากเว็บ (ยังไม่ได้จำ ต้องกดยืนยันเองทุกข้อ):'));
    const all = el('button', 'mim-bub-act mim-bub-teach', 'ยืนยันทั้งหมด');
    all.type = 'button';
    all.addEventListener('click', function () {
      rows.forEach(function (c) { N.WebCand.confirm(state.store, c.id); });
      bubble('nino', 'ยืนยันผู้สมัครทั้งหมดแล้วค่ะ รายการที่มีความรู้เดิมจะไม่ถูกเขียนทับ', '', null, 'mim');
      renderTray();
      refreshBar();
    });
    head.appendChild(all);
    box.appendChild(head);
    rows.forEach(function (c) {
      const row = el('div', 'mim-tray-row');
      row.appendChild(el('div', 'mim-tray-q', c.q));
      row.appendChild(el('div', 'mim-tray-a', c.a));
      const where = (c.title || c.host || c.src) + (c.url ? ' · ' + c.url : '');
      row.appendChild(el('div', 'mim-tray-meta', 'แหล่ง: ' + where + ' · ' + N.Sources.trustLabel(c.trust)));
      const acts = el('div', 'mim-bub-acts');
      const ok = el('button', 'mim-bub-act mim-bub-teach', 'ยืนยัน จำไว้');
      ok.type = 'button';
      ok.addEventListener('click', function () { confirmCand(c.id); });
      const no = el('button', 'mim-bub-act', 'ทิ้ง');
      no.type = 'button';
      no.addEventListener('click', function () { N.WebCand.dismiss(state.store, c.id); renderTray(); });
      acts.appendChild(ok);
      acts.appendChild(no);
      row.appendChild(acts);
      box.appendChild(row);
    });
  }

  function confirmCand(id) {
    const r = E().WebCand.confirm(state.store, id);
    let msg = TEACH_RESULT[r.status] || 'จำไม่ได้ค่ะ';
    if (r.status === 'new') msg = 'จำแล้วค่ะ (จากเว็บ ยืนยันโดยคุณ) ต่อไปมิ้มตอบเรื่องนี้ได้เองแม้ออฟไลน์';
    if (r.status === 'exists') msg = 'มีความรู้เรื่องนี้อยู่แล้ว จึงไม่เขียนทับค่ะ';
    bubble('nino', msg, '', null, 'mim');
    renderTray();
    refreshBar();
  }

  // รายการคำถามล่าสุดที่มิ้มตอบไม่ได้ กดเพื่อเติมช่องสอนพร้อมคำถามนั้น
  function renderGaps() {
    const box = $('mim-gaps');
    if (!box) return;
    const list = (state.store && Array.isArray(state.store.qgaps) ? state.store.qgaps : []).slice(-5).reverse();
    box.textContent = '';
    box.hidden = list.length === 0;
    if (!list.length) return;
    box.appendChild(el('div', 'mim-teach-label', 'คำถามล่าสุดที่มิ้มยังตอบไม่ได้ (กดเพื่อสอน):'));
    list.forEach(function (q) {
      const btn = el('button', 'mim-bub-act mim-gap-chip', q);
      btn.type = 'button';
      btn.addEventListener('click', function () { openTeach(q + ' | '); });
      box.appendChild(btn);
    });
  }

  function openTeach(value) {
    const row = $('mim-teach');
    const input = $('mim-teach-input');
    state.teachOpen = true;
    row.hidden = false;
    input.value = value;
    renderGaps();
    renderTray();
    renderMirror();
    refreshQa();
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  }

  function closeTeach() {
    state.teachOpen = false;
    $('mim-teach').hidden = true;
    $('mim-teach-input').value = '';
    renderMirror();
    refreshQa();
    $('mim-input').focus();
  }

  // ข้อความบนปุ่มเปลี่ยนตามขั้น: คำถาม -> คำตอบ -> ปิดสอน
  function refreshQa() {
    const btn = $('mim-qa');
    if (!state.teachOpen) {
      btn.textContent = 'คำถาม';
      btn.classList.remove('on');
    } else if ($('mim-teach-input').value.indexOf('|') < 0) {
      btn.textContent = 'คำตอบ';
      btn.classList.add('on');
    } else {
      btn.textContent = 'ปิดสอน';
      btn.classList.add('on');
    }
  }

  function sendTeach() {
    const input = $('mim-teach-input');
    const parts = splitTeach(input.value);
    const q = parts.q.trim();
    const a = parts.a.trim();
    if (!parts.sep) {
      bubble('nino', 'ใส่คำตอบก่อนนะคะ กดปุ่มคำตอบเพื่อให้ระบบใส่ | ให้ หรือพิมพ์ | เองก็ได้ค่ะ', '', null, 'mim');
      return;
    }
    if (!q || !a) {
      bubble('nino', 'ต้องมีทั้งคำถามและคำตอบค่ะ', '', null, 'mim');
      return;
    }
    const line = 'สอน ' + q + ' | ' + a;
    bubble('user', line, '');
    closeTeach();
    // ChatNode รับคำสั่งสอนทางบัส แล้วตอบยืนยันทาง chat.out
    state.lastQ = '';
    state.chatRequestSeq += 1;
    state.bus.emit('chat.in', line);
  }

  function refreshBar() {
    if (!state.store) return;
    const on = !!state.store.settings.enabled;
    const nadia = NADIA().status().on;
    let text;
    if (nadia) {
      const label = apiLabel();
      text = 'ออนไลน์ · ' + NADIA().NAME + (label ? ' (' + label + ')' : '');
      if (!online()) text += ' · ตอนนี้ไม่มีเครือข่าย จะใช้มิ้มออฟไลน์แทน';
    } else {
      text = 'ออฟไลน์ · มิ้ม';
    }
    text += on ? ' · พร้อมใช้งาน' : ' · ยังไม่เปิดใช้งาน กดปุ่มเพื่อเริ่มใช้';
    $('mim-status').textContent = text;
    $('mim-enable').hidden = on;

    const nbtn = $('mim-nadia');
    nbtn.textContent = nadia ? 'นาเดียร์: เปิด' : 'นาเดียร์: ปิด';
    nbtn.classList.toggle('on', nadia);
    nbtn.setAttribute('aria-pressed', nadia ? 'true' : 'false');
  }

  function enable() {
    state.store.settings.enabled = true;
    state.store.save();
    refreshBar();
    bubble('nino', 'เปิดใช้งานแล้วค่ะ ลองถามได้เลย', '', null, 'mim');
  }

  function toggleNadia() {
    if (!state.booted) return;
    const s = NADIA().status();
    if (s.on) {
      NADIA().setOn(false);
      refreshBar();
      bubble('nino', 'ปิดพี่นาเดียร์แล้วค่ะ กลับมาตอบแบบออฟไลน์ด้วยความรู้ของมิ้มเอง', '', null, 'mim');
      return;
    }
    if (!apiReady()) {
      bubble('nino', 'ยังไม่ได้ตั้งค่า API ในแอปค่ะ ไปตั้งค่า API (เช่น Gemini) ในหน้าตั้งค่าก่อน แล้วค่อยกดนาเดียร์อีกครั้ง ระหว่างนี้มิ้มยังตอบแบบออฟไลน์ได้ค่ะ', '', null, 'mim');
      return;
    }
    const ok = window.confirm('เปิดพี่นาเดียร์\n\nคำถามที่คุณพิมพ์และความรู้ที่เกี่ยวข้องจะถูกส่งไปยัง API ที่ตั้งไว้ในแอป เฉพาะตอนที่พิมพ์ถามเท่านั้น ปิดได้ทุกเมื่อ\n\nยืนยันไหม');
    if (!ok) return;
    NADIA().setOn(true);
    refreshBar();
    bubble('nino', NADIA().NAME + ' เข้าเวรแล้วค่ะ คำถามจะไปถึง ' + (apiLabel() || 'API ที่ตั้งไว้') + ' และคำตอบจาก API จะยังไม่ยืนยัน จนกว่าคุณจะกดจำคำตอบนั้นเอง', '', null, 'mim');
  }

  // คำแนะนำพิมพ์ต่อ: โมเดลตัวอักษรที่เขียนเอง ทำงานในเครื่องทั้งหมด ค่าเริ่มต้นปิด เปิดด้วยปุ่มในแถบด้านบน
  // ใช้เติมคำในช่องถามเท่านั้น ไม่ใช้ตอบคำถาม (คำตอบของมิ้มยังมาจากกฎและความรู้เดิม)
  // ไม่มีปุ่มเปิดปิดแล้ว: ทำงานอัตโนมัติเมื่อโมเดลพร้อม (ตามแนวทางสมองอัตโนมัติ ไม่มีสวิตช์ปิด)
  function suggestAvailable() { return !!(window.NINO && NINO.Suggest && NINO.Suggest.available()); }
  function hideSuggest() {
    state.suggestAction = null;
    const box = $('mim-suggest');
    if (box) box.hidden = true;
  }
  // โมเดลคำถัดไปและตัวสะกด สร้างครั้งแรกเมื่อต้องใช้ จากคลังคำและชุดความรู้เริ่มต้นเท่านั้น
  function refreshSuggest() {
    const on = suggestAvailable();
    const input = $('mim-input');
    if (!on || !input || !input.value || input.selectionStart !== input.value.length) { hideSuggest(); return; }
    const v = input.value;
    const label = $('mim-suggest-text');
    const box = $('mim-suggest');
    const show = (text, action) => {
      state.suggestAction = action;
      label.textContent = text;
      box.hidden = false;
    };
    const d = window.NINO && NINO.Suggest ? NINO.Suggest.decide(v) : null;
    if (!d) { hideSuggest(); return; }
    show(d.label, d.action);
  }
  function takeSuggest() {
    const a = state.suggestAction;
    if (!a) return;
    const input = $('mim-input');
    if (a.type === 'replace') {
      const v = input.value;
      input.value = v.slice(0, a.start) + a.to + v.slice(a.end);
    } else {
      input.value = input.value + a.text;
    }
    hideSuggest();
    input.focus();
    refreshSuggest();
  }

  function send() {
    const input = $('mim-input');
    const text = input.value.trim();
    if (!text) return;
    if (!state.booted) {
      const ready = boot();
      if (ready && typeof ready.then === 'function') ready.then(() => { if (state.open && input.value.trim() === text) send(); }).catch(() => {});
      return;
    }
    if (!weightsDone) { waitWeightsThen(send); return; }
    input.value = '';
    hideSuggest();
    setCloudMood('thinking');
    bubble('user', text, '');
    state.chatRequestSeq += 1;
    state.lastQ = text;
    if (NADIA().status().on) {
      if (online() && apiReady() && typeof window.geminiGenerate === 'function') {
        askNadia(text);
      } else {
        bubble('nino', online()
          ? 'ตอนนี้ยังไม่ได้ตั้งค่า API ในแอป จึงใช้มิ้มออฟไลน์ตอบค่ะ'
          : 'ตอนนี้ไม่มีเครือข่าย จึงใช้มิ้มออฟไลน์ตอบค่ะ', '', null, 'mim');
        state.bus.emit('chat.in', text);
      }
    } else {
      // ChatNode รับข้อความทางบัส คิดทีละขั้นให้เห็นระหว่างคิด แล้วตอบกลับทาง chat.out ซึ่งแสดงผลด้านบน
      state.bus.emit('chat.stream', text);
    }
    input.focus();
  }

  // ถามพี่นาเดียร์ ถ้าใช้ไม่ได้ให้กลับไปใช้มิ้มออฟไลน์ทันที และบอกผู้ใช้ว่าทำไม
  function askNadia(text) {
    const waiting = bubble('nino', NADIA().NAME + ' กำลังตอบ...', '', null, 'nadia');
    NADIA().ask({ question: text, store: state.store, generate: function (a) { return window.geminiGenerate(Object.assign({}, a, { noLocal: true })); } }).then(function (r) {
      waiting.remove();
      setCloudMood(r.ok ? 'happy' : 'confused');
      clearTimeout(state.cloud.moodTimer);
      state.cloud.moodTimer = setTimeout(function () { setCloudMood('idle'); }, 1800);
      if (r.ok) {
        bubble('nino', r.text,
          NADIA().NAME + ' · ผ่าน API ที่ตั้งไว้ · ยังไม่ยืนยัน · อ้างความรู้ ' + r.usedKnowledge + ' รายการ',
          { teach: { q: text, a: r.text } }, 'nadia');
      } else {
        bubble('nino', NADIA().NAME + ' ตอบไม่ได้ตอนนี้ (' + r.error + ') จึงใช้มิ้มออฟไลน์ตอบแทนค่ะ', '', null, 'nadia');
        state.bus.emit('chat.in', text);
      }
      refreshBar();
    });
  }

  function exportText() {
    if (!state.booted) return;
    const text = E().TextPipe.generate(state.store.entries);
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'mim-knowledge-' + new Date().toISOString().slice(0, 10) + '.txt';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    bubble('nino', 'ส่งออกความรู้ ' + state.store.entries.length + ' รายการเป็นไฟล์ข้อความแล้วค่ะ', '', null, 'mim');
  }

  function importText(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file || !state.booted) return;
    const reader = new FileReader();
    reader.onload = function () {
      const r = E().TextPipe.ingest(state.store, String(reader.result || ''));
      state.store.save();
      refreshBar();
      const c = r.counts || {};
      bubble('nino',
        'นำเข้าแล้วค่ะ เพิ่มใหม่ ' + (c.new || 0) + ' รายการ อัปเดต ' + (c.updated || 0) +
        ' ไม่ถูกต้อง ' + (c.invalid || 0) + ' บรรทัดที่อ่านไม่ได้ ' + (r.errors ? r.errors.length : 0) + ' บรรทัด', '', null, 'mim');
    };
    reader.readAsText(file);
  }

  /* น้ำหนักโมเดลของมิ้ม (รวมราว 1.8 MB) โหลดตอนเปิดมิ้มครั้งแรก ไม่โหลดตอนเปิดแอป */
  const WEIGHT_FILES = ['./mim/charlm-weights.js', './mim/clustlm-weights.js', './mim/ngramlm-weights.js', './mim/transformer-weights.js', './mim/transformer-big-weights.js'];
  let weightsDone = false, weightsPromise = null;
  function ensureWeights() {
    if (weightsDone) return Promise.resolve();
    if (!weightsPromise) {
      weightsPromise = WEIGHT_FILES.reduce(function (p, src) {
        return p.then(function () {
          return new Promise(function (res, rej) {
            const s = document.createElement('script');
            s.src = src;
            s.onload = function () { res(); };
            s.onerror = function () { rej(new Error('โหลดไม่ได้: ' + src)); };
            document.head.appendChild(s);
          });
        });
      }, Promise.resolve()).then(function () { weightsDone = true; }, function (e) { weightsPromise = null; throw e; });
    }
    return weightsPromise;
  }
  // รอน้ำหนักก่อนตอบ: ระหว่างรอจะแสดงข้อความสั้นๆ ข้อความที่พิมพ์ค้างไว้ในช่องจะไม่หาย
  function waitWeightsThen(fn) {
    if (state.weightWait) return;
    state.weightWait = true;
    bubble('nino', 'กำลังโหลดความรู้ของมิ้มนิดหนึ่งนะคะ', '', null, 'mim');
    ensureWeights().then(function () { state.weightWait = false; fn(); }, function () {
      state.weightWait = false;
      bubble('nino', 'โหลดความรู้ของมิ้มไม่สำเร็จ ลองส่งอีกครั้งนะคะ', '', null, 'mim');
    });
  }

  function open() {
    build();
    loadFonts();
    ensureWeights().then(function () { if (state.open) refreshQa(); }, function () {});
    const ready = boot();
    if (ready && typeof ready.then === 'function') ready.then(() => { if (state.open) { refreshBar(); refreshQa(); } }).catch(() => {});
    state.root.hidden = false;
    state.open = true;
    setCloudMood('idle');
    scheduleCloudBlink();
    scheduleCloudMagnet();
    refreshBar();
    refreshQa();
    const btn = $('mode-mim');
    if (btn) btn.classList.add('active');
    // ปิดสถานะเลือกของโหมดเดิม ให้เห็นว่าตอนนี้อยู่ในมิ้ม
    ['mode-code', 'mode-roleplay'].forEach(function (id) {
      const b = $(id);
      if (b) b.classList.remove('active');
    });
    $('mim-input').focus();
  }

  function close() {
    if (!state.root) return;
    closeWebUnit();
    state.root.hidden = true;
    state.open = false;
    stopCloudBlink();
    stopCloudMagnet();
    clearTimeout(state.cloud.moodTimer);
    const btn = $('mode-mim');
    if (btn) btn.classList.remove('active');
    // คืนสถานะปุ่มโหมดให้ตรงกับโหมดจริงของตัวละคร
    if (typeof window.updateModeToggle === 'function') window.updateModeToggle();
  }

  function toggle() {
    if (state.open) close();
    else open();
  }

  // Bounded Agent API: exposes only MiM's visual character controls, never memory, files, network, or shell.
  function evaluateAgentAction(action) {
    if (!action || typeof action !== 'object' || Array.isArray(action)) {
      return { decision: 'NO', reason: 'invalid-action' };
    }
    const keys = Object.keys(action).sort();
    if (keys.join(',') !== 'type,value' || typeof action.type !== 'string' || typeof action.value !== 'string') {
      return { decision: 'NO', reason: 'invalid-action-shape' };
    }
    if (!state.open || !$('mim-cloud')) return { decision: 'NO', reason: 'closed' };
    if (action.type === 'set-appearance') {
      if (!Object.prototype.hasOwnProperty.call(APPEARANCES, action.value)) {
        return { decision: 'NO', reason: 'unknown-appearance' };
      }
      return { decision: 'YES', reason: 'allowlisted-appearance', type: action.type, value: action.value };
    }
    if (action.type === 'set-mood') {
      if (!Object.prototype.hasOwnProperty.call(CLOUD_MOODS, action.value)) {
        return { decision: 'NO', reason: 'unknown-mood' };
      }
      return { decision: 'YES', reason: 'allowlisted-mood', type: action.type, value: action.value };
    }
    if (action.type === 'move-cloud') {
      const index = CLOUD_MAGNET_TARGETS.findIndex(function (target) { return target.name === action.value; });
      const verdict = cloudTargetDecision(index);
      return {
        decision: verdict.yes ? 'YES' : 'NO',
        reason: verdict.reason,
        type: action.type,
        value: verdict.yes ? verdict.target : null
      };
    }
    return { decision: 'NO', reason: 'unsupported-action' };
  }

  function performAgentAction(action) {
    // Re-evaluate immediately before every action; a prior YES is not a reusable permission.
    const verdict = evaluateAgentAction(action);
    if (verdict.decision !== 'YES') return { decision: 'NO', reason: verdict.reason, completed: false };
    let completed = false;
    if (action.type === 'set-appearance') completed = applyAppearance(action.value, true);
    else if (action.type === 'set-mood') completed = setCloudMood(action.value);
    else if (action.type === 'move-cloud') completed = moveCloudByMagnet(action.value);
    const cloud = $('mim-cloud');
    const verified = completed && !!cloud && (
      (action.type === 'set-appearance' && cloud.getAttribute('data-palette') === action.value) ||
      (action.type === 'set-mood' && cloud.getAttribute('data-mood') === action.value) ||
      (action.type === 'move-cloud' && cloud.getAttribute('data-magnet-target') === action.value)
    );
    return {
      decision: verified ? 'YES' : 'NO',
      reason: verified ? 'postcondition-verified' : 'postcondition-failed',
      completed: !!verified,
      type: action.type,
      value: action.value
    };
  }

  function inspectAgentSurface() {
    const cloud = $('mim-cloud');
    return {
      open: !!state.open,
      cloudVisible: !!(cloud && !cloud.hidden && cloud.getClientRects().length),
      cloud: cloud ? {
        appearance: cloud.getAttribute('data-palette') || 'cloud',
        mood: cloud.getAttribute('data-mood') || 'idle',
        target: cloud.getAttribute('data-magnet-target') || null
      } : null,
      capabilities: ['mim.appearance.write', 'mim.mood.write', 'mim.cloud.move'],
      excluded: ['ui.click', 'memory.read', 'memory.write', 'filesystem', 'network', 'shell', 'github.write']
    };
  }

  window.NINO_MIM = {
    open: open,
    close: close,
    toggle: toggle,
    isOpen: function () { return state.open; },
    // API นี้เปลี่ยนได้เฉพาะสีที่อยู่ใน allowlist ไม่รับ CSS/JS จากข้อความแชต
    setAppearance: function (name) { return applyAppearance(name, true); },
    setCloudMood: setCloudMood,
    blink: blinkCloud,
    moveCloudByMagnet: moveCloudByMagnet,
    // Agent/test callers may ask for a YES/NO verdict, but cannot create hitboxes or click the grid.
    evaluateCloudMagnetTarget: function (targetName) {
      const index = typeof targetName === 'string'
        ? CLOUD_MAGNET_TARGETS.findIndex(function (target) { return target.name === targetName; })
        : -1;
      const verdict = cloudTargetDecision(index);
      return {
        decision: verdict.yes ? 'YES' : 'NO',
        reason: verdict.reason,
        target: verdict.target || null,
        index: verdict.yes ? verdict.index : null,
        column: verdict.yes ? verdict.column : null,
        row: verdict.yes ? verdict.row : null
      };
    },
    getCloudState: function () { const target = CLOUD_MAGNET_TARGETS[state.cloud.targetIndex]; return { appearance: state.appearance, mood: $('mim-cloud') ? $('mim-cloud').getAttribute('data-mood') : 'idle', magneticMotion: $('mim-cloud') ? $('mim-cloud').getAttribute('data-magnet-motion') === 'true' : false, magneticTarget: target ? target.name : null, gridColumns: CLOUD_MAGNET_COLUMNS, gridRows: CLOUD_MAGNET_ROWS, gridPointCount: CLOUD_MAGNET_TARGETS.length, gridColumn: target ? target.column : null, gridRow: target ? target.row : null }; },
    runtime: Object.freeze({
      runKnowledgeTask: function (goal, options) {
        if (!state.agentRuntime) return Promise.resolve({ status: 'unavailable', errorCode: 'MIM_AGENT_RUNTIME_UNAVAILABLE', steps: [] });
        return state.agentRuntime.runKnowledgeTask(goal, options);
      },
      runWikiTask: function (goal, options) {
        if (!state.agentRuntime) return Promise.resolve({ status: 'unavailable', errorCode: 'MIM_AGENT_RUNTIME_UNAVAILABLE', steps: [] });
        return state.agentRuntime.runWikiTask(goal, options);
      },
      listTools: function () { return state.agentRuntime ? state.agentRuntime.listTools() : []; },
      wikiInbox: function () { return state.agentRuntime ? state.agentRuntime.wikiInbox : null; }
    }),
    workspace: Object.freeze({
      list: function () { return state.workspaceStore ? state.workspaceStore.list() : []; },
      get: function (id) { return state.workspaceStore ? state.workspaceStore.get(id) : null; },
      create: function (input) { return state.workspaceStore ? state.workspaceStore.create(input) : { ok: false, code: 'WORKSPACE_UNAVAILABLE' }; },
      read: function (id, key) { return state.workspaceStore ? state.workspaceStore.read(id, key) : { ok: false, code: 'WORKSPACE_UNAVAILABLE' }; },
      beginAtomic: function (input) { return state.atomicCoordinator ? state.atomicCoordinator.begin(input) : { ok: false, code: 'ATOMIC_UNAVAILABLE' }; },
      stageAtomic: function (operationId, mutation) { return state.atomicCoordinator ? state.atomicCoordinator.stage(operationId, mutation) : { ok: false, code: 'ATOMIC_UNAVAILABLE' }; },
      previewAtomic: function (operationId) { return state.atomicCoordinator ? state.atomicCoordinator.preview(operationId) : { ok: false, code: 'ATOMIC_UNAVAILABLE' }; },
      commitAtomic: function (operationId) { return state.atomicCoordinator ? state.atomicCoordinator.commit(operationId) : { ok: false, code: 'ATOMIC_UNAVAILABLE' }; },
      abortAtomic: function (operationId, reason) { return state.atomicCoordinator ? state.atomicCoordinator.abort(operationId, reason) : { ok: false, code: 'ATOMIC_UNAVAILABLE' }; }
    }),
    agent: Object.freeze({
      capabilities: function () { return inspectAgentSurface().capabilities.slice(); },
      inspect: inspectAgentSurface,
      evaluate: evaluateAgentAction,
      perform: performAgentAction
    })
  };
})();
