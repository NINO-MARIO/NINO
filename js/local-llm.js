/* NINO | โมเดลภาษาในเครื่อง (ทางสำรองเมื่อไม่มี API Key หรือไม่มีอินเทอร์เน็ต)
 * - ใช้เป็น runtime โมเดลในเครื่องของ NINO และ MiM ผ่าน adapter แยก purpose; MiM ใช้เป็น Language Brain ได้โดยไม่เรียก API
 * - Gemma 3 270M IT QAT UD-IQ3_XXS เป็น candidate เริ่มต้นราว 185 MB; ต้องผ่าน SHA-256 ก่อนโหลดเข้า runtime และยังต้องผ่านการประเมินบทสนทนาภาษาไทย
 * - การดาวน์โหลดครั้งแรกต้องได้รับ consent; หลังจากนั้นระบบโหลดจากแคชที่ตรวจแล้วได้อัตโนมัติ
 * - ความปลอดภัยการโหลด (ตามแนวทางที่ใช้ได้จริงบนมือถือ):
 *     1) ตั้งเครื่องหมายก่อนโหลด ถ้าแอปปิดกลางคัน รอบถัดไปจะจำว่าโหลดไม่สำเร็จ และจะไม่โหลดเองจนกว่าผู้ใช้จะกดเอง
 *     2) ถ้าดาวน์โหลดค้างโดยไม่มีความคืบหน้านานเกิน stallMs ระบบจะยกเลิกการรอและแจ้งผู้ใช้
 *     3) เครื่องที่มี RAM น้อยกว่า 2 GB (ถ้าเบราว์เซอร์บอก) จะไม่เริ่มโหลด
 * - ในแอป Android มีโมเดลเพิ่มอีกตัว (NATIVE_MODEL) รันด้วย llama.cpp บนเครื่องผ่าน ninoNative bridge 5 ขึ้นไป ดู loadNative/generateNative
 * - ตัวรัน wllama (llama.cpp WASM) ปักเวอร์ชันบน jsdelivr ไม่มี COOP/COEP จึงรันเธรดเดียว (n_threads = 1)
 * - ยังไม่ได้ทดสอบโมเดลจริงบนมือถือ: ชุดทดสอบใช้ตัวปลอมของ wllama
 */
(function () {
  'use strict';
  var WLLAMA_VERSION = '3.8.1'; // เผยแพร่ 2026-10-02 (เก่ากว่า 2 สัปดาห์)
  // ตัวรัน wllama คัดลอกมาไว้ในรีโป (third_party/wllama, MIT) เพื่อใช้ออฟไลน์ได้และไม่เรียกเครือข่ายภายนอก
  var CDN = (function () {
    try { return new URL('third_party/wllama/esm/', typeof document !== 'undefined' ? document.baseURI : location.href).href; }
    catch (e) { return 'third_party/wllama/esm/'; } // ไม่มีหน้าเว็บ (เช่นตอนทดสอบแบบ vm) ใช้พาธสัมพันธ์
  })();
  // ขนาดเป็นค่าประมาณจากหน้าไฟล์ของ Hugging Face (ไม่ใช่จำนวนไบต์แน่นอน)
  var MODELS = [
    {
      id: 'gemma3_270m', name: 'Gemma 3 270M IT QAT (IQ3_XXS)',
      repo: 'unsloth/gemma-3-270m-it-qat-GGUF', file: 'gemma-3-270m-it-qat-UD-IQ3_XXS.gguf',
      revision: '2381883e0c83694f8c61ade1c15072854e40208b',
      sha256: '6e27702216951e83da3b93a795f2ba5bb15b7dda0adb40980b7218a788a360ee',
      bytes: 185000000, license: 'Gemma Terms of Use', licenseUrl: 'https://ai.google.dev/gemma/terms', origin: 'google/gemma-3-270m-it-qat',
      note: 'โมเดล 270M แบบ QAT 3-bit ขนาดประมาณ 185 MB; เป็น baseline ที่อยู่ในงบพื้นที่ แต่ยังต้องประเมินคุณภาพบทสนทนาภาษาไทยก่อนรับรองเป็นรุ่นหลัก'
    },
    {
      id: 'qwen25_05b', name: 'Qwen2.5 0.5B Instruct (Q2_K)',
      repo: 'Qwen/Qwen2.5-0.5B-Instruct-GGUF', file: 'qwen2.5-0.5b-instruct-q2_k.gguf',
      bytes: 415000000, license: 'apache-2.0', origin: 'Qwen/Qwen2.5-0.5B-Instruct',
      note: 'โมเดลมีพารามิเตอร์ประมาณ 500 ล้าน บีบอัดเหลือ 2 บิต จึงตอบได้จำกัด โดยเฉพาะภาษาไทยและงานโค้ดที่ซับซ้อน และรันช้ากว่า API มาก'
    }
    ,{
      id: 'sakthai_coder15_q4km', name: 'SakThai Coder 1.5B (Q4_K_M)',
      repo: 'Nanthasit/sakthai-coder-1.5b', file: 'qwen2.5-coder-1.5b-instruct-q4_k_m.gguf',
      bytes: 1117320768, license: 'apache-2.0', origin: 'Nanthasit/sakthai-coder-1.5b',
      note: 'โมเดลเน้นโค้ด ไฟล์ใหญ่ราว 1.1 GB ใช้เนื้อที่และหน่วยความจำมาก ยังไม่ได้ทดสอบการตอบภาษาไทย (การ์ดโมเดลระบุภาษาอังกฤษ)'
    }
  ];
  // โมเดลในแอป Android (llama.cpp บนเครื่อง) ใช้ได้เมื่อ ninoNative รองรับ bridge 5 ขึ้นไป
  // ค่าทั้งหมดตรงกับ NinoLlm.kt ฝั่ง Android (ปักรุ่นและค่า sha256 ไว้ที่นั่น)
  var NATIVE_MODEL = {
    id: 'native_qwen25_05b_q4km', name: 'Qwen2.5 0.5B Instruct (Q4_K_M) ในแอป Android',
    repo: 'Qwen/Qwen2.5-0.5B-Instruct-GGUF', file: 'qwen2.5-0.5b-instruct-q4_k_m.gguf',
    bytes: 491400032, license: 'Apache-2.0', origin: 'Qwen/Qwen2.5-0.5B-Instruct', backend: 'native',
    note: 'รันบนเครื่องด้วย llama.cpp ในแอป Android ดาวน์โหลดครั้งเดียวแล้วใช้ได้โดยไม่ต้องต่ออินเทอร์เน็ต ตอบภาษาไทยได้จำกัด'
  };
  var NATIVE_SAKTHAI = {
    id: 'native_sakthai_coder15_q4km', name: 'SakThai Coder 1.5B (Q4_K_M) ในแอป Android',
    repo: 'Nanthasit/sakthai-coder-1.5b', file: 'qwen2.5-coder-1.5b-instruct-q4_k_m.gguf',
    bytes: 1117320768, license: 'apache-2.0', origin: 'Nanthasit/sakthai-coder-1.5b', backend: 'native',
    note: 'รันบนเครื่องด้วย llama.cpp ในแอป Android โมเดลนี้เน้นโค้ด ยังไม่ได้ทดสอบการตอบภาษาไทย'
  };
  var NATIVE_QWEN3 = {
    id: 'native:qwen3-0.6b:q8_0', name: 'Qwen3 0.6B (Q8_0) ในแอป Android',
    repo: 'Qwen/Qwen3-0.6B-GGUF', file: 'Qwen3-0.6B-Q8_0.gguf',
    bytes: 639446688, license: 'Apache-2.0', origin: 'Qwen/Qwen3-0.6B-GGUF', backend: 'native',
    note: 'รันบนเครื่องด้วย llama.cpp ในแอป Android ดาวน์โหลดครั้งเดียว ใช้ได้โดยไม่ต้องต่อเน็ต'
  };
  // รายการโมเดลในแอปที่เว็บรู้จัก: แอปจะบอกเองว่ารันตัวไหนได้ (llm.status.models) ตัวที่ไม่อยู่ในรายการไม่ปรากฏ
  var NATIVE_KNOWN = [NATIVE_SAKTHAI, NATIVE_QWEN3];
  var NATIVE_RUNNER = { native: true, exit: function () { return nativeCall('llm.unload', {}).catch(function () { /* ปิดไม่สำเร็จ ไม่เป็นไร */ }); } };
  var LONG_PROMPT_CHARS = 8000, LONG_OUT_TOKENS = 1536; // longOut (ห้องเรียนบน native) ใช้ค่านี้แทน
  var NATIVE_PROMPT_CHARS = 1500; // บริบทของโมเดลในแอปคือ 2048 โทเคน จึงตัดข้อความให้สั้นกว่า wllama
  var NATIVE_ERRORS = {
    NOT_INSTALLED: 'ยังไม่มีไฟล์โมเดลในแอป', CHECKSUM: 'ไฟล์ที่ดาวน์โหลดไม่ตรงกับค่าตรวจสอบ ลองใหม่',
    DOWNLOAD_HOST: 'ที่อยู่ดาวน์โหลดไม่ได้รับอนุญาต', DOWNLOAD_HTTP: 'ดาวน์โหลดโมเดลไม่สำเร็จ ลองใหม่เมื่อสัญญาณดีขึ้น',
    STORAGE: 'บันทึกไฟล์โมเดลไม่ได้ ตรวจพื้นที่ว่าง', NOT_LOADED: 'โมเดลยังไม่ได้โหลด', CANCELLED: 'ยกเลิกแล้ว',
    UNKNOWN_MODEL: 'ไม่รู้จักโมเดลนี้', INVALID_INPUT: 'ไม่มีข้อความให้ตอบ',
    MEMORY_BUDGET: 'โมเดลนี้ใหญ่เกินงบ RAM ของเครื่อง ลองรุ่นที่เล็กกว่า (ปิดกันเครื่องค้างได้ที่ชีตโมเดล)'
  };
  // llm เป็น true เมื่อแอปยืนยันว่ารองรับ llm.* (js/native-bridge.js ถาม info แล้วตั้งค่า)
  function nativeHost() { var n = window.ninoNative; return !!(n && n.llm === true && typeof n.call === 'function'); }
  // ninoNative โหลดหลัง local-llm.js จึงตรวจทุกครั้งที่ใช้โมเดล ไม่ตรวจครั้งเดียวตอนเริ่ม
  var nativeProbe = null; // คำสัญญาว่า APK รายงานโมเดลที่รันได้แล้ว (ทำครั้งเดียว)
  // APK แต่ละรุ่นรันโมเดลไม่เหมือนกัน จึงถาม llm.status ก่อนใช้ (APK รุ่นเก่า = Qwen, รุ่นใหม่ = SakThai)
  function setNative(m) {
    var i = MODELS.findIndex(function (x) { return x.backend === 'native'; });
    if (i >= 0) MODELS[i] = m; else MODELS.unshift(m);
    if (MODEL && MODEL.backend === 'native') MODEL = m;
    NATIVE_MODEL = m;
  }
  // แอปรุ่นใหม่บอกรายการโมเดลที่รันได้ (llm.status.models) จัดรายการในเว็บให้ตรงกับแอป ไม่มีการเดา
  function applyNativeList(list, activeId) {
    var want = NATIVE_KNOWN.filter(function (k) { return list.some(function (x) { return x && x.id === k.id; }); });
    for (var i = MODELS.length - 1; i >= 0; i--) {
      if (MODELS[i].backend === 'native' && !want.some(function (k) { return k.id === MODELS[i].id; })) MODELS.splice(i, 1);
    }
    want.forEach(function (k) {
      var j = MODELS.findIndex(function (x) { return x.id === k.id; });
      if (j >= 0) MODELS[j] = k; else MODELS.unshift(k);
    });
    var pick = want.find(function (k) { return k.id === activeId; }) || want[0] || null;
    if (pick) NATIVE_MODEL = pick;
    if (MODEL && MODEL.backend === 'native') {
      var still = want.find(function (k) { return k.id === MODEL.id; });
      MODEL = still || pick || MODELS.find(function (x) { return x.backend !== 'native'; }) || MODELS[0];
    }
  }
  // โมเดลที่กำลังเรียกผ่านสะพาน: ตัวที่เลือกอยู่ถ้าเป็นโมเดลในแอป ไม่งั้นตัวหลักของแอป
  function activeNativeId() { return MODEL && MODEL.backend === 'native' ? MODEL.id : NATIVE_MODEL.id; }
  function probeNative() {
    if (nativeProbe) return nativeProbe;
    var limit = new Promise(function (_, rej) { setTimeout(function () { rej(new Error('PROBE_TIMEOUT')); }, 3000); });
    nativeProbe = Promise.race([nativeCall('llm.status', {}), limit]).then(function (m) {
      var llm = (m && m.llm) || {};
      if (Array.isArray(llm.models)) applyNativeList(llm.models, llm.model);
      else if (llm.model === NATIVE_SAKTHAI.id) setNative(NATIVE_SAKTHAI);
      emit();
    }, function () { /* APK ไม่ตอบหรือเป็นรุ่นเก่า ใช้ค่าเดิม (Qwen) */ });
    return nativeProbe;
  }
  function refreshNative() {
    if (!nativeHost()) return;
    probeNative();
    if (MODELS.some(function (x) { return x.backend === 'native'; })) return;
    MODELS.unshift(NATIVE_MODEL);
    var saved = null; try { saved = localStorage.getItem(KEY_MODEL); } catch (e) { /* ไม่มีที่เก็บ */ }
    if (!saved) MODEL = NATIVE_MODEL;
  }
  function nativeCall(op, params, onEv) { return window.ninoNative.call(op, Object.assign({ model: activeNativeId() }, params || {}), onEv); }
  function memoryGuardOn() { return window.ninoMemoryGuard && typeof window.ninoMemoryGuard.enabled === 'function' ? !!window.ninoMemoryGuard.enabled() : true; }
  // ADTRA compatibility logic, adapted for NINO's existing native llama.cpp backend.
  // A model being downloadable is not proof that it can run; runtime evidence stays separate.
  function runtimeFailure(value) {
    var message = String(value && value.message != null ? value.message : value || '');
    if (value && value.code) return String(value.code);
    if (/out[ _]of[ _]memory|bad_alloc|\boom\b|allocation fail|failed to allocate|memory access out of bounds|aborted\(/i.test(message)) return 'OUT_OF_MEMORY';
    if (/device.*lost|lost.*device/i.test(message)) return 'DEVICE_LOST';
    if (/context_overflow|context length|context is too small/i.test(message)) return 'CONTEXT_OVERFLOW';
    return '';
  }
  function compatibilityState(reason, backend, ready, active) {
    var unsupported = ['BACKEND_UNSUPPORTED', 'PC_ONLY', 'MODEL_EXCEEDS_DEVICE_RAM', 'MEMORY_BUDGET', 'WASM_MEMORY_LIMIT'];
    if (active) return { state: active, reason: reason || '', backend: backend || '' };
    if (unsupported.indexOf(reason) >= 0) return { state: 'UNSUPPORTED', reason: reason, backend: backend || '' };
    if (reason) return { state: 'UNTESTED', reason: reason, backend: backend || '' };
    return { state: ready ? 'READY_TO_TEST' : 'UNKNOWN', reason: '', backend: backend || '' };
  }
  function nativeFriendly(e) {
    var c = runtimeFailure(e) || (e && e.message);
    var mapped = { OUT_OF_MEMORY: 'หน่วยความจำไม่พอสำหรับโมเดลนี้', DEVICE_LOST: 'ระบบประมวลผลของอุปกรณ์หยุดตอบสนอง ลองปิดโมเดลแล้วเปิดใหม่', CONTEXT_OVERFLOW: 'ข้อความยาวเกินบริบทที่โมเดลรองรับ' };
    return mapped[c] || (c && NATIVE_ERRORS[c] ? NATIVE_ERRORS[c] : friendly(e));
  }

  var KEY_MODEL = 'nino.llm.model'; // รหัสโมเดลที่เลือก ไม่มีหรือไม่รู้จัก = ตัวแรก
  function findModel(id) { for (var i = 0; i < MODELS.length; i++) if (MODELS[i].id === id) return MODELS[i]; return null; }
  function savedModel() { try { return findModel(localStorage.getItem(KEY_MODEL)) || MODELS[0]; } catch (e) { return MODELS[0]; } }
  var MODEL = savedModel(); // โมเดลที่กำลังใช้ (เปลี่ยนได้ด้วย setModel)
  var KEY_CONSENT = 'nino.llm.consent'; // เก็บรหัสโมเดลที่ยินยอมแล้ว ค่าเก่าจากไฟล์อื่นไม่นับ
  var KEY_LOADING = 'nino.llm.loading'; // เครื่องหมายระหว่างโหลด (sessionStorage)
  var KEY_INTERRUPTED = 'nino.llm.interrupted'; // โหลดครั้งก่อนไม่สำเร็จ (sessionStorage)
  var KEY_MODE = 'nino.llm.mode'; // 'plain' = เปิดใช้งาน (ค่าเริ่มต้น) · 'off' = ไม่ใช้งาน
  var MODES = ['plain', 'off'];
  var MAX_PROMPT_CHARS = 6000;
  var MAX_OUT_TOKENS = 512;
  // ชั้นโค้ด: กติกาที่ส่งให้โมเดลทุกครั้ง และตัวตรวจคำตอบก่อนส่งให้ผู้ใช้ (ดู checkCode)
  var CODE_RULES = 'กติกาการตอบ: ถ้ามีโค้ดให้ใส่ในบล็อก ``` ที่ปิดครบ และระบุภาษาหลังเปิดบล็อก ห้ามบอกว่าตัวเองเป็นโมเดลหรือผลงานของบริษัทใด';
  var FORBIDDEN_ID = /SmolLM|Hugging\s*Face|Qwen|Gemma|Llama|OpenAI|ChatGPT|Gemini|Anthropic|Claude|GPT|Google|Alibaba|Meta\s*AI/i;
  var MIN_RAM_GB = 2;
  var stallMs = 90000;
  // เพดานเวลาตอบของโมเดลในเครื่อง: บนมือถือตอบช้าได้ แต่ต้องไม่ค้างคิวตลอดไป (ตั้งได้เพื่อทดสอบ)
  var genTimeoutMs = 120000;

  var state = 'off'; // off | downloading | ready | error
  var wl = null, loading = null, progress = 0, lastError = '';
  var gen = 0, stallTimer = null, abandon = null; // abandon: ปฏิเสธการรอ load() ที่ค้างอยู่
  var listeners = [];
  var lastUsage = null;
  var dl = null;          // การดาวน์โหลดที่ยังทำงานอยู่ {ac, w, native, p} ใช้ยกเลิกได้จริง
  var modPromise = null;  // โมดูล wllama ที่โหลดแล้ว (ใช้ CacheManager ของมัน)
  var stalledGen = 0;     // รอบที่ค้างและตั้งข้อความไว้แล้ว ไม่ให้ข้อผิดพลาดจากการยกเลิกทับข้อความ
  var forgetting = false; // กำลังลบโมเดล ห้ามเริ่มโหลดระหว่างนี้

  function abortErr() { var e = new Error('ยกเลิกการตอบแล้ว'); e.name = 'AbortError'; return e; }
  function mb(bytes) { return Math.round(bytes / 1000000); }

  function consentedFor(id) {
    try { return localStorage.getItem(KEY_CONSENT) === id; } catch (e) { return false; }
  }
  function consented() { return consentedFor(MODEL.id); }
  function interruptedFor(id) {
    try {
      var s = ss(), raw = s && s.getItem(KEY_INTERRUPTED);
      if (!raw) return false;
      var marker = JSON.parse(raw);
      return !!(marker && marker.id === id);
    } catch (e) { return false; }
  }
  function canAutoLoadFor(id) { return consentedFor(id) && !interruptedFor(id) && !memoryReason(); }
  function setConsent(v) {
    try { if (v) localStorage.setItem(KEY_CONSENT, MODEL.id); else localStorage.removeItem(KEY_CONSENT); } catch (e) { /* ใช้ค่าในหน่วยความจำ */ }
  }

  // โหมดการใช้โมเดล: plain เปิดใช้งานเป็นค่าเริ่มต้น; off ปิดการใช้โมเดล
  function mode() {
    try { var v = localStorage.getItem(KEY_MODE); if (MODES.indexOf(v) >= 0) return v; } catch (e) { /* ไม่มีที่เก็บ */ }
    return 'plain';
  }
  function enabled() { return mode() === 'plain'; }
  function setMode(v) {
    if (MODES.indexOf(v) < 0) return false;
    try { localStorage.setItem(KEY_MODE, v); } catch (e) { /* ใช้ค่าในหน่วยความจำไม่ได้ จึงคงค่าเดิม */ }
    emit();
    return true;
  }

  // เปลี่ยนโมเดล: ปิดตัวรันเดิม และไม่ให้เปลี่ยนระหว่างดาวน์โหลด (ยินยอมแยกตามรหัสโมเดลอยู่แล้ว)
  function setModel(id) {
    refreshNative();
    var m = findModel(id);
    if (!m) return false;
    if (m === MODEL) return true;
    // loading ค้างค่าไว้หลังโหลดสำเร็จ จึงดูจากสถานะดาวน์โหลดจริง
    if (state === 'downloading') { lastError = 'รอให้การดาวน์โหลดปัจจุบันจบหรือยกเลิกก่อนเปลี่ยนโมเดล'; emit(); return false; }
    gen++;
    clearTimeout(stallTimer); stallTimer = null;
    cancelDownload();
    var old = wl;
    if (old && typeof old.exit === 'function') { try { Promise.resolve(old.exit()).catch(function () { /* ปิดไม่สำเร็จ ไม่เป็นไร */ }); } catch (e) { /* ไม่เป็นไร */ } }
    MODEL = m; wl = null; loading = null; state = 'off'; progress = 0; lastError = '';
    try { localStorage.setItem(KEY_MODEL, m.id); } catch (e) { /* ใช้ค่าในหน่วยความจำ */ }
    clearMarker(); emit();
    return true;
  }

  function ss() { try { return window.sessionStorage || null; } catch (e) { return null; } }
  function setMarker(id) { try { var s = ss(); if (s) s.setItem(KEY_LOADING, JSON.stringify({ id: id, t: Date.now() })); } catch (e) { /* ไม่มีที่เก็บ */ } }
  function clearMarker() { try { var s = ss(); if (s) s.removeItem(KEY_LOADING); } catch (e) { /* ไม่มีที่เก็บ */ } }
  function clearInterrupted() { try { var s = ss(); if (s) s.removeItem(KEY_INTERRUPTED); } catch (e) { /* ไม่มีที่เก็บ */ } }
  function interrupted() { try { var s = ss(); return !!(s && s.getItem(KEY_INTERRUPTED)); } catch (e) { return false; } }
  // ตอนโหลดไฟล์นี้: ถ้ายังมีเครื่องหมายค้างจากรอบก่อน แปลว่าโหลดไม่จบ (แอปปิดหรือรีเฟรชระหว่างโหลด)
  (function markInterruptedIfAny() {
    try {
      var s = ss(); if (!s) return;
      var raw = s.getItem(KEY_LOADING);
      if (raw) { s.removeItem(KEY_LOADING); s.setItem(KEY_INTERRUPTED, raw); }
    } catch (e) { /* ไม่มีที่เก็บ */ }
  })();

  // เหตุผลที่ไม่ควรเริ่มโหลด (ว่างหมายถึงโหลดได้)
  function memoryReason() {
    var dm = (typeof navigator !== 'undefined') ? navigator.deviceMemory : 0;
    if (dm && dm < MIN_RAM_GB) return 'เครื่องนี้มี RAM ไม่ถึง ' + MIN_RAM_GB + ' GB โมเดลนี้อาจทำให้แอปปิดตัว';
    return '';
  }
  function friendly(e) {
    var t = String((e && e.message) || e || '');
    if (/CHECKSUM_UNAVAILABLE/.test(t)) return 'อุปกรณ์นี้ไม่มี Web Crypto สำหรับตรวจ SHA-256 จึงไม่โหลดโมเดลที่ยังยืนยันความถูกต้องไม่ได้';
    if (/CHECKSUM/.test(t)) return 'ไฟล์โมเดลไม่ผ่านการตรวจ SHA-256 ระบบลบสำเนาที่ผิดและจะไม่โหลดมาใช้งาน';
    if (/MODEL_SIZE/.test(t)) return 'ไฟล์โมเดลมีขนาดเกินงบที่กำหนด จึงไม่โหลดเข้า MiM';
    if (/memory|OOM|allocation|RangeError|out of/i.test(t)) return 'หน่วยความจำไม่พอสำหรับโมเดลนี้';
    if (/fetch|network|Failed to|NetworkError/i.test(t)) return 'เชื่อมต่อดาวน์โหลดไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่';
    return t || 'โหลดไม่สำเร็จ';
  }

  // จำกัดเวลาของงานหนึ่ง: เกินเวลาแล้วเรียก onTimeout และโยนข้อผิดพลาดที่มีข้อความไทย (มีคุณสมบัติ timeout = true)
  function withTimeout(p, ms, onTimeout) {
    var t = null;
    var limit = new Promise(function (_, rej) {
      t = setTimeout(function () {
        var e = new Error('ตอบนานเกิน ' + Math.round(ms / 1000) + ' วินาที ลองส่งอีกครั้ง');
        e.timeout = true;
        if (onTimeout) { try { onTimeout(); } catch (x) { /* ไม่เป็นไร */ } }
        rej(e);
      }, ms);
    });
    return Promise.race([p, limit]).then(function (v) { clearTimeout(t); return v; }, function (e) { clearTimeout(t); throw e; });
  }
  // ตัวรันบนเว็บค้างหลังหมดเวลา: ทิ้งตัวนี้ ปิดตัว และให้การเรียกถัดไปโหลดใหม่จากไฟล์ที่แคชไว้ (ไม่ดาวน์โหลดซ้ำ)
  function abandonRunner() {
    var old = wl;
    wl = null; loading = null; state = 'off'; progress = 0;
    if (old && typeof old.exit === 'function') { try { Promise.resolve(old.exit()).catch(function () { /* ปิดไม่สำเร็จ ไม่เป็นไร */ }); } catch (e) { /* ไม่เป็นไร */ } }
    emit();
  }
  function emit() {
    var s = status();
    for (var i = 0; i < listeners.length; i++) { try { listeners[i](s); } catch (e) { /* ผู้ฟังพัง ไม่ลามไปยังผู้เรียก */ } }
  }
  function status() {
    refreshNative();
    return {
      state: state, progress: progress, error: lastError,
      consented: consented(), interrupted: interrupted(), model: MODEL, mode: mode(),
      models: MODELS, memoryReason: memoryReason(),
      compatibility: compatibilityState(runtimeFailure(lastError) || (state === 'error' ? lastError : ''), MODEL && MODEL.backend || 'web', state === 'ready', state === 'ready' ? 'READY' : (state === 'downloading' ? 'DOWNLOADING' : ''))
    };
  }
  function isReady() { return state === 'ready' && !!wl; }
  // โหลดเองได้เฉพาะเมื่อยินยอมแล้ว ไม่มีเหตุขัดข้อง และรอบก่อนไม่ได้ค้างกลางคัน
  function canAutoLoad() { return consented() && !interrupted() && !memoryReason(); }

  function armStall(myGen, phase) {
    clearTimeout(stallTimer);
    stallTimer = setTimeout(function () {
      var text = phase === 'loading'
        ? 'โหลดโมเดลเข้า runtime ค้างเกิน ' + Math.round(stallMs / 1000) + ' วินาที ลองปิดแล้วเริ่มใหม่'
        : 'ดาวน์โหลดโมเดลค้างเกิน ' + Math.round(stallMs / 1000) + ' วินาที ลองใหม่เมื่อสัญญาณดีขึ้น';
      stalledGen = myGen;
      fail(myGen, text);
      if (myGen === gen) cancelDownload(); // ยกเลิกงานจริง ไม่ปล่อยให้ทำต่อเบื้องหลัง
      var e = new Error(text); e.stalled = true;
      if (abandon && myGen === gen) { var f = abandon; abandon = null; f(e); }
    }, stallMs);
  }
  function fail(myGen, text) {
    if (myGen !== gen) return;
    clearTimeout(stallTimer); stallTimer = null;
    state = 'error'; wl = null; loading = null; lastError = text;
    clearMarker(); emit();
  }

  // ยกเลิกงานดาวน์โหลดที่ยังทำงานอยู่จริง: ฝั่งเว็บ abort ที่ fetch, ฝั่งแอป Android ส่งคำสั่ง cancel
  // แล้วรอให้งานเดิมปิดตัวไม่เกิน SETTLE_MS (ไม่ใช่คูลดาวน์ของการลองใหม่ เป็นแค่เวลารอให้ปิดตัว)
  var SETTLE_MS = 3000;
  function cancelDownload() {
    var d = dl; dl = null;
    if (!d) return Promise.resolve();
    try { if (d.ac) d.ac.abort(); } catch (e) { /* ยกเลิกไม่ได้ก็ปล่อยไป */ }
    try { if (d.native && typeof d.native.cancel === 'function') d.native.cancel(); } catch (e) { /* ไม่เป็นไร */ }
    try { if (d.w && typeof d.w.exit === 'function') Promise.resolve(d.w.exit()).catch(function () { /* ไม่เป็นไร */ }); } catch (e) { /* ไม่เป็นไร */ }
    var settle = Promise.resolve(d.p).then(function () {}, function () {});
    var bound = new Promise(function (r) { setTimeout(r, SETTLE_MS); });
    return Promise.race([settle, bound]);
  }
  function getModule() {
    // โหลดโค้ด wllama เป็นข้อความแล้วส่งเข้า import() ผ่าน blob ที่เป็น text/javascript
    // จึงไม่พึ่ง MIME ของเซิร์ฟเวอร์หรือ WebView (ไฟล์ .mjs บางที่ถูกส่งเป็น octet-stream)
    if (!modPromise) modPromise = fetch(CDN + 'index.mjs')
      .then(function (r) { if (!r.ok) throw new Error('wllama HTTP ' + r.status); return r.text(); })
      .then(function (code) { return import(URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))); })
      .catch(function (e) { modPromise = null; throw e; });
    return modPromise;
  }
  // URL เดียวกับที่ wllama ใช้ดาวน์โหลด (ใช้เป็นกุญแจหาไฟล์ในแคช)
  function hfUrl(m) { return 'https://huggingface.co/' + m.repo + '/resolve/' + (m.revision || 'main') + '/' + m.file; }
  // ลบไฟล์ของโมเดลนั้นจากแคชของ wllama (ทั้งที่โหลดเสร็จและที่ค้าง) คืนข้อความผิดพลาดหรือ null
  async function removeModelFiles(m) {
    if (!m || m.backend === 'native') return null; // ไฟล์ในแอป Android ลบจากหน้านี้ไม่ได้ (ต้องมีคำสั่งลบในแอป)
    var mod = await getModule().catch(function () { return null; });
    if (!mod) return 'ลบไฟล์โมเดลไม่ได้ เพราะยังเปิดตัวจัดการไฟล์ไม่ได้ (ต้องมีอินเทอร์เน็ต)';
    if (typeof mod.CacheManager !== 'function') return null; // ไม่มีตัวจัดการแคช (ไม่มีไฟล์ให้ลบ)
    try { await new mod.CacheManager().delete(hfUrl(m)); return null; }
    catch (e) { return 'ลบไฟล์โมเดลในเครื่องไม่สำเร็จ ลองกดลบอีกครั้ง'; }
  }
  // ก่อนดาวน์โหลดใหม่: ลบไฟล์ค้างที่ไม่มีข้อมูลกำกับ (ไฟล์ที่โหลดไม่จบ wllama ไม่ใช้ต่อ) ความล้มเหลวไม่ขัดการโหลด
  async function pruneOrphans(mod) {
    try {
      if (!mod || typeof mod.CacheManager !== 'function') return;
      var cm = new mod.CacheManager();
      var list = await cm.list();
      for (var i = 0; i < list.length; i++) {
        var e = list[i];
        if (!(e.metadata && e.metadata.originalURL)) await cm.delete(e.name);
      }
    } catch (e) { /* ลบไม่ได้ก็ปล่อยไว้ */ }
  }
  // พื้นที่ที่ใช้จริงของแต่ละโมเดลในเว็บ และไฟล์ค้าง (ไบต์)
  async function storageInfo() {
    var out = { models: {}, partial: 0, native: null };
    MODELS.forEach(function (m) { if (m.backend !== 'native') out.models[m.id] = 0; });
    if (nativeHost()) {
      try { var st = await nativeCall('llm.status', {}); out.native = { installed: !!(st.llm && st.llm.installed), bytes: (st.llm && st.llm.bytes) || 0 }; }
      catch (e) { out.native = null; }
    }
    var mod = await getModule().catch(function () { return null; });
    if (!mod || typeof mod.CacheManager !== 'function') return out;
    var list = await new mod.CacheManager().list();
    list.forEach(function (e) {
      var url = e.metadata && e.metadata.originalURL;
      var hit = MODELS.find(function (m) { return m.backend !== 'native' && hfUrl(m) === url; });
      if (hit) out.models[hit.id] += e.size || 0;
      else if (!url) out.partial += e.size || 0;
    });
    return out;
  }

  // โหลดตัวรันและไฟล์โมเดล (เรียกหลังผู้ใช้ยืนยันแล้วเท่านั้น หรือเรียกเองเมื่อ canAutoLoad)
  // โหลดผ่านแอป Android: แอปดาวน์โหลดและตรวจ sha256 เอง แล้วโหลดเข้า llama.cpp
  function loadNative() {
    /* กันเครื่องค้าง: เช็กงบก่อนดาวน์โหลด เพื่อไม่โหลดไฟล์ที่เครื่องจะรันไม่ได้ */
    var guard = window.ninoMemoryGuard;
    var gr = (guard && guard.enabled() && guard.reason(MODEL.bytes)) || '';
    if (gr) { state = 'error'; lastError = NATIVE_ERRORS[gr] || gr; emit(); return Promise.reject(new Error(gr)); }
    var myGen = ++gen;
    state = 'downloading'; progress = 0; lastError = '';
    setMarker(MODEL.id); armStall(myGen); emit();
    var mine = { ac: null, w: null, native: null, p: null };
    dl = mine;
    loading = (async function () {
      mine.native = nativeCall('llm.download', {}, function (m) {
        if (myGen !== gen) return;
        if (typeof m.progress === 'number') progress = Math.min(99, m.progress);
        armStall(myGen); emit();
      });
      await mine.native;
      if (dl === mine) dl = null;
      if (myGen !== gen) throw abortErr();
      var lr = await nativeCall('llm.load', { guard: memoryGuardOn() });
      if (lr && lr.warning === 'LOW_MEMORY' && typeof toast === 'function') toast('แรมของเครื่องอาจไม่พอ โหลดโมเดลต่อแล้ว อาจทำให้เครื่องช้าหรือค้าง', 'warn');
      if (myGen !== gen) throw abortErr();
      clearTimeout(stallTimer); stallTimer = null;
      wl = NATIVE_RUNNER; state = 'ready'; progress = 100;
      clearMarker(); clearInterrupted(); emit();
      return wl;
    })().catch(function (e) {
      if (dl === mine) dl = null;
      if (e && e.name === 'AbortError') throw e;
      if (stalledGen === myGen) throw e; // ค้างแล้ว ข้อความค้างเกินเวลาอยู่แล้ว
      fail(myGen, nativeFriendly(e));
      throw e;
    });
    mine.p = loading;
    return loading;
  }

  function load() {
    if (isReady()) return Promise.resolve(wl);
    if (loading) return loading;
    if (forgetting) return Promise.reject(new Error('กำลังลบโมเดลอยู่ รอให้เสร็จก่อน'));
    if (dl) return cancelDownload().then(load); // งานเดิมยังค้าง: ยกเลิกและรอให้จบก่อนเริ่มใหม่
    refreshNative();
    if (MODEL.backend === 'native') return probeNative().then(function () { return loadNative(); });
    var reason = memoryReason();
    if (reason) { state = 'error'; lastError = reason; emit(); return Promise.reject(new Error(reason)); }
    var myGen = ++gen;
    state = 'downloading'; progress = 0; lastError = '';
    var stalledP = new Promise(function (_, reject) { abandon = reject; });
    stalledP.catch(function () { /* ถูกรอในขั้นตอนโหลดอยู่แล้ว */ });
    setMarker(MODEL.id); armStall(myGen); emit();
    var mine = { ac: new AbortController(), w: null, native: null, p: null };
    dl = mine;
    loading = (async function () {
      var mod = await getModule();
      var Wllama = mod.Wllama;
      if (typeof Wllama !== 'function' || typeof mod.CacheManager !== 'function') throw new Error('ตัวรันหรือระบบแคช wllama ไม่ถูกต้อง');
      var w = new Wllama({ default: CDN + 'wasm/wllama.wasm' }, { parallelDownloads: 1 });
      mine.w = w;
      await pruneOrphans(mod);
      var url = hfUrl(MODEL);
      var cache = new mod.CacheManager();
      await Promise.race([cache.download(url, {
        signal: mine.ac.signal,
        progressCallback: function (p) {
          if (myGen !== gen) return;
          if (p && p.total > 0) progress = Math.min(99, Math.round(p.loaded / p.total * 100));
          armStall(myGen); emit();
        }
      }), stalledP]);
      var cached = await cache.open(url);
      if (!cached || cached.size <= 0 || cached.size > 200000000) {
        await cache.delete(url);
        throw new Error('MODEL_SIZE');
      }
      if (!window.crypto || !window.crypto.subtle || typeof cached.arrayBuffer !== 'function') {
        await cache.delete(url);
        throw new Error('CHECKSUM_UNAVAILABLE');
      }
      var modelBytes = await cached.arrayBuffer();
      var digest = await window.crypto.subtle.digest('SHA-256', modelBytes);
      modelBytes = null; cached = null;
      var actualHash = Array.prototype.map.call(new Uint8Array(digest), function (b) {
        return b.toString(16).padStart(2, '0');
      }).join('');
      if (actualHash !== MODEL.sha256) {
        await cache.delete(url);
        throw new Error('CHECKSUM');
      }
      if (myGen !== gen) throw abortErr();
      clearTimeout(stallTimer); stallTimer = null;
      var threads = self.crossOriginIsolated ? undefined : 1;
      armStall(myGen, 'loading');
      await Promise.race([w.loadModelFromUrl(url, {
        n_ctx: 2048, n_threads: threads, signal: mine.ac.signal
      }), stalledP]);
      abandon = null;
      if (dl === mine) dl = null;
      if (myGen !== gen) { try { await w.exit(); } catch (e) { /* ปิดไม่สำเร็จ ไม่เป็นไร */ } throw abortErr(); }
      clearTimeout(stallTimer); stallTimer = null;
      wl = w; state = 'ready'; progress = 100;
      clearMarker(); clearInterrupted(); emit();
      return w;
    })().catch(function (e) {
      abandon = null;
      if (dl === mine) dl = null;
      if (e && e.name === 'AbortError') throw e;
      if (!(e && e.stalled) && stalledGen !== myGen) fail(myGen, friendly(e)); // กรณีค้างได้ตั้งสถานะไว้แล้วใน armStall
      throw e;
    });
    mine.p = loading;
    return loading;
  }

  // แปลงรูปแบบข้อความของแอป (contents แบบ Gemini) เป็น messages ของ wllama
  // ข้อความเท่านั้น: รูปภาพถูกข้าม และตัดข้อความเก่าออกเมื่อยาวเกินบริบทของโมเดล
  function toMessages(systemInstruction, contents, maxChars) {
    var msgs = [];
    var sys = String(systemInstruction || '').trim();
    if (sys) msgs.push({ role: 'system', content: sys });
    for (var i = 0; i < (contents || []).length; i++) {
      var c = contents[i] || {};
      var text = (c.parts || []).map(function (p) { return (p && p.text) || ''; }).join('\n').trim();
      if (!text) continue;
      msgs.push({ role: c.role === 'model' ? 'assistant' : 'user', content: text });
    }
    var total = function () { return msgs.reduce(function (n, m) { return n + m.content.length; }, 0); };
    var cap = maxChars || MAX_PROMPT_CHARS;
    while (total() > cap && msgs.length > 2) msgs.splice(sys ? 1 : 0, 1);
    return msgs;
  }

  // ตรวจคำตอบก่อนส่งให้ผู้ใช้ คืนเหตุผลที่ไม่ผ่าน หรือ '' ถ้าผ่าน
  // - บอกชื่อโมเดลหรือบริษัทอื่น  - บล็อกโค้ดไม่ปิด (คำตอบถูกตัดกลางคัน)
  // - บล็อก js ที่ผิดไวยากรณ์ (ตรวจด้วย new Function เฉพาะไวยากรณ์ ไม่รันโค้ด)  - บล็อก json ที่ parse ไม่ได้
  function checkCode(text) {
    var t = String(text || '').trim();
    if (!t) return 'คำตอบว่างเปล่า';
    if (FORBIDDEN_ID.test(t)) return 'คำตอบบอกชื่อโมเดลหรือบริษัทอื่น';
    var fences = t.match(/^\s*```/gm) || [];
    if (fences.length % 2 === 1) return 'บล็อกโค้ดไม่ปิด (อาจถูกตัดความยาว)';
    var re = /```([^\n`]*)\n([\s\S]*?)```/g, m;
    while ((m = re.exec(t))) {
      var lang = m[1].trim().toLowerCase();
      if (lang === 'js' || lang === 'javascript') {
        var why = jsSyntax(m[2]);
        if (why) return why;
      } else if (lang === 'json') {
        try { JSON.parse(m[2]); } catch (e) { return 'JSON ไม่ถูกต้อง'; }
      }
    }
    return '';
  }
  function jsSyntax(body) {
    try { new Function(body); return ''; } catch (e) {
      if (e instanceof SyntaxError) return 'โค้ด JavaScript ผิดไวยากรณ์: ' + e.message;
      return 'ตรวจโค้ดไม่ได้ในสภาพแวดล้อมนี้';
    }
  }

  // ตอบผ่านแอป Android: แอปรันโมเดลและส่งข้อความกลับทีละส่วน ตรวจคำตอบด้วยกติกาเดียวกับ wllama
  /* บันทึกสถิติความเร็วที่แอปส่งกลับมา (stats) ไว้ในเครื่อง 20 รายการล่าสุด ไม่ส่งออกไปไหน */
  var SPEED_KEY = 'nino.llm.speed';
  function recordSpeed(res, model) {
    try {
      var stats = res && Array.isArray(res.stats) ? res.stats : null;
      if (!stats) return;
      var log = JSON.parse(window.localStorage.getItem(SPEED_KEY) || '[]');
      log.push({ at: Date.now(), model: model || '', stats: stats.slice(0, 8) });
      window.localStorage.setItem(SPEED_KEY, JSON.stringify(log.slice(-20)));
    } catch (e) { /* ไม่มีที่เก็บ ไม่บันทึก */ }
  }
  function speedLog() {
    try { var a = JSON.parse(window.localStorage.getItem(SPEED_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; }
  }
  // Incremental filter: never expose <think> blocks, including tags split across native callbacks.
  function thinkStreamFilter(onText) {
    var pending = '', inside = false;
    function suffixPrefixLength(value, tag) {
      var max = Math.min(value.length, tag.length - 1);
      for (var n = max; n > 0; n--) if (tag.slice(0, n) === value.slice(-n)) return n;
      return 0;
    }
    function emitSafe(value) { if (value) { try { onText(value); } catch (e) { /* observer failure is isolated */ } } }
    function process(final) {
      while (pending) {
        var lower = pending.toLowerCase();
        if (inside) {
          var close = lower.indexOf('</think>');
          if (close >= 0) { pending = pending.slice(close + 8); inside = false; continue; }
          if (final) { pending = ''; return; }
          var keepClose = suffixPrefixLength(lower, '</think>');
          pending = keepClose ? pending.slice(-keepClose) : '';
          return;
        }
        var open = lower.indexOf('<think>');
        if (open >= 0) { emitSafe(pending.slice(0, open)); pending = pending.slice(open + 7); inside = true; continue; }
        if (final) { emitSafe(pending); pending = ''; return; }
        var keepOpen = suffixPrefixLength(lower, '<think>');
        var safeLength = pending.length - keepOpen;
        emitSafe(pending.slice(0, safeLength));
        pending = keepOpen ? pending.slice(-keepOpen) : '';
        return;
      }
    }
    return {
      push: function (chunk) { pending += String(chunk || ''); process(false); },
      finish: function () { process(true); pending = ''; }
    };
  }

  var streamSequence = 0;
  function streamEmitter(callback, requestId, source) {
    if (typeof callback !== 'function' || typeof requestId !== 'string' || !requestId) return null;
    var seq = 0, closed = false;
    function send(type, payload) {
      if (closed) return;
      var terminal = type === 'answer.complete' || type === 'answer.error' || type === 'answer.cancelled';
      try { callback({ requestId: requestId, seq: ++seq, type: type, payload: payload }); } catch (e) { /* observer failure is isolated */ }
      if (terminal) closed = true;
    }
    send('answer.start', { source: source || 'local-native', mode: 'provisional' });
    return { send: send };
  }

  async function generateNative(a) {
    if (a.signal && a.signal.aborted) throw abortErr();
    var cap = a.longOut ? LONG_PROMPT_CHARS : NATIVE_PROMPT_CHARS;
    var isMim = a.purpose === 'mim';
    var sysText = (a.systemInstruction ? a.systemInstruction + '\n\n' : '') + (isMim ? '' : CODE_RULES);
    var raw = sysText.length + (a.contents || []).reduce(function (n, c) { return n + (c.parts || []).reduce(function (k, p) { return k + String(p.text || '').length; }, 0); }, 0);
    // longOut ไม่ตัดข้อความเงียบ ๆ: ถ้าเกินเพดานให้แจ้ง error ชัดเจนแทน
    if (a.longOut && raw > cap) throw new Error('ข้อความยาวเกินบริบทของโมเดลในเครื่อง');
    var messages = toMessages(sysText, a.contents, Math.min(a.maxPrompt || MAX_PROMPT_CHARS, cap));
    if (!messages.length) throw new Error('ไม่มีข้อความให้ตอบ');
    var text = '', emitter = null, filter = null, validationFailed = false, earlyChunks = [];
    var p = nativeCall('llm.chat', {
      messages: messages,
      maxTokens: Math.min(a.longOut ? LONG_OUT_TOKENS : MAX_OUT_TOKENS, a.maxTokens > 0 ? a.maxTokens : (a.longOut ? LONG_OUT_TOKENS : MAX_OUT_TOKENS)),
      longOut: !!a.longOut,
      temperature: a.temperature != null ? Number(a.temperature) : 0.7
    }, function (m) {
      if (typeof m.chunk !== 'string') return;
      text += m.chunk;
      if (filter) filter.push(m.chunk);
      else earlyChunks.push(m.chunk);
    });
    emitter = streamEmitter(a.onStreamEvent, p && p.requestId);
    if (emitter) {
      filter = thinkStreamFilter(function (chunk) {
        emitter.send('answer.chunk', { text: chunk });
      });
      earlyChunks.forEach(function (chunk) { filter.push(chunk); });
    }
    earlyChunks = [];
    if (a.signal) a.signal.addEventListener('abort', function () { p.cancel(); });
    var res = null;
    try {
      res = await withTimeout(p, genTimeoutMs, function () { try { p.cancel(); } catch (x) { /* ไม่เป็นไร */ } });
      if (a.signal && a.signal.aborted) throw abortErr();
      recordSpeed(res, activeNativeId());
      lastUsage = null; // แอปยังไม่ส่งจำนวนโทเคนกลับมาในรูปแบบที่ยืนยันแล้ว
      var cleanText = String(text).replace(/<think>[\s\S]*?(?:<\/think>|$)/gi, '');
      var why = isMim ? (cleanText.trim() ? '' : 'คำตอบว่างเปล่า') : checkCode(cleanText);
      if (why) { validationFailed = true; throw new Error('คำตอบจากโมเดลในเครื่องไม่ผ่านการตรวจ: ' + why); }
      var out = typeof cleanResponse === 'function' ? cleanResponse(text) : String(text).trim();
      if (filter) filter.finish();
      if (emitter) {
        emitter.send('answer.replace', { text: out, reason: 'validated-final' });
        emitter.send('answer.complete', { finishReason: 'stop' });
      }
      if (a.onChunk && out) a.onChunk(out);
      return out;
    } catch (e) {
      if (emitter) {
        if ((a.signal && a.signal.aborted) || (e && (e.name === 'AbortError' || e.code === 'CANCELLED'))) {
          emitter.send('answer.cancelled', { reason: 'cancelled' });
        } else {
          emitter.send('answer.error', { code: validationFailed ? 'VALIDATION_FAILED' : (e && e.timeout ? 'TIMEOUT' : 'GENERATION_FAILED'), recoverable: false });
        }
      }
      if (a.signal && a.signal.aborted) throw abortErr();
      if (e && e.timeout) throw e;
      if (validationFailed) throw e;
      throw new Error(nativeFriendly(e));
    }
  }

  async function generate(a) {
    a = a || {};
    refreshNative();
    if (!isReady()) throw new Error('โมเดลในเครื่องยังไม่พร้อม');
    if (wl && wl.native) return generateNative(a);
    if (a.signal && a.signal.aborted) throw abortErr();
    var isMim = a.purpose === 'mim';
    var messages = toMessages((a.systemInstruction ? a.systemInstruction + '\n\n' : '') + (isMim ? '' : CODE_RULES), a.contents, a.maxPrompt);
    if (!messages.length) throw new Error('ไม่มีข้อความให้ตอบ');

    // The pinned bundled wllama v3 API supports stream:true and an async iterator.
    // Use it only when a consumer explicitly requests real generation events.
    if (typeof a.onStreamEvent === 'function') {
      var requestId = 'mim-wllama-' + Date.now() + '-' + (++streamSequence);
      var emitter = streamEmitter(a.onStreamEvent, requestId, 'local-wllama');
      var rawStreamText = '', validationFailed = false;
      var filter = thinkStreamFilter(function (chunk) {
        if (emitter) emitter.send('answer.chunk', { text: chunk });
      });
      try {
        var streamed = await withTimeout((async function () {
          var iterator = await wl.createChatCompletion({
            messages: messages,
            max_tokens: Math.min(MAX_OUT_TOKENS, a.maxTokens > 0 ? a.maxTokens : MAX_OUT_TOKENS),
            temperature: a.temperature != null ? Number(a.temperature) : 0.7,
            top_p: 0.9,
            stream: true,
            abortSignal: a.signal
          });
          for await (var chunk of iterator) {
            if (a.signal && a.signal.aborted) throw abortErr();
            var delta = chunk && chunk.choices && chunk.choices[0] && chunk.choices[0].delta
              ? chunk.choices[0].delta.content : '';
            if (typeof delta !== 'string' || !delta) continue;
            rawStreamText += delta;
            filter.push(delta);
          }
          if (a.signal && a.signal.aborted) throw abortErr();
          filter.finish();
          var cleanRaw = String(rawStreamText).replace(/<think>[\s\S]*?(?:<\/think>|$)/gi, '');
          var why = isMim ? (cleanRaw.trim() ? '' : 'คำตอบว่างเปล่า') : checkCode(cleanRaw);
          if (why) { validationFailed = true; throw new Error('คำตอบจากโมเดลในเครื่องไม่ผ่านการตรวจ: ' + why); }
          var finalText = typeof cleanResponse === 'function' ? cleanResponse(rawStreamText) : String(rawStreamText).trim();
          if (!finalText) { validationFailed = true; throw new Error('คำตอบว่างเปล่า'); }
          if (emitter) {
            emitter.send('answer.replace', { text: finalText, reason: 'validated-final' });
            emitter.send('answer.complete', { finishReason: 'stop' });
          }
          return finalText;
        })(), genTimeoutMs, abandonRunner);
        if (a.signal && a.signal.aborted) throw abortErr();
        lastUsage = null; // wllama stream does not provide a verified aggregate usage record here
        if (a.onChunk && streamed) a.onChunk(streamed);
        return streamed;
      } catch (error) {
        if (emitter) {
          if ((a.signal && a.signal.aborted) || (error && (error.name === 'AbortError' || error.code === 'CANCELLED'))) {
            emitter.send('answer.cancelled', { reason: 'cancelled' });
          } else {
            emitter.send('answer.error', { code: validationFailed ? 'VALIDATION_FAILED' : (error && error.timeout ? 'TIMEOUT' : 'GENERATION_FAILED'), recoverable: false });
          }
        }
        if (a.signal && a.signal.aborted) throw abortErr();
        if (error && error.timeout) throw error;
        throw error;
      }
    }

    var res = await withTimeout(wl.createChatCompletion({
      messages: messages,
      max_tokens: Math.min(MAX_OUT_TOKENS, a.maxTokens > 0 ? a.maxTokens : MAX_OUT_TOKENS),
      temperature: a.temperature != null ? Number(a.temperature) : 0.7,
      top_p: 0.9,
      abortSignal: a.signal
    }), genTimeoutMs, abandonRunner);
    if (a.signal && a.signal.aborted) throw abortErr();
    lastUsage = (res && res.usage) || null; // ถ้าตัวรันให้จำนวนโทเคนมา ใช้ค่านั้น
    var raw = (res && res.choices && res.choices[0] && res.choices[0].message && res.choices[0].message.content) || '';
    var cleanRaw = String(raw).replace(/<think>[\s\S]*?(?:<\/think>|$)/gi, '');
    var why = isMim ? (cleanRaw.trim() ? '' : 'คำตอบว่างเปล่า') : checkCode(cleanRaw);
    if (why) throw new Error('คำตอบจากโมเดลในเครื่องไม่ผ่านการตรวจ: ' + why);
    var text = typeof cleanResponse === 'function' ? cleanResponse(raw) : String(raw).trim();
    if (a.onChunk && text) a.onChunk(text);
    return text;
  }

  // ลบโมเดล: ยกเลิกการดาวน์โหลดที่ค้าง ปิดตัวรัน ลบไฟล์ของโมเดลนั้นจริง แล้วค่อยรีเซ็ตสถานะ
  async function forget() {
    gen++; // ทำให้การโหลดที่ค้างอยู่ไม่มีผล
    forgetting = true;
    setConsent(false);
    clearTimeout(stallTimer); stallTimer = null;
    try {
      await cancelDownload();
      try { if (wl && typeof wl.exit === 'function') await wl.exit(); } catch (e) { /* ปิดไม่สำเร็จ ไม่เป็นไร */ }
      var removeErr = await removeModelFiles(MODEL);
      wl = null; loading = null; state = 'off'; progress = 0; lastError = '';
      if (removeErr) { state = 'error'; lastError = removeErr; }
      clearMarker(); clearInterrupted();
    } finally {
      forgetting = false;
      emit();
    }
  }

  // ข้อความพื้นที่ที่ใช้ในเครื่อง (ใช้ mb() เดิม)
  function storageText(i) {
    var parts = MODELS.filter(function (m) { return m.backend !== 'native'; }).map(function (m) { return m.name + ' ' + mb(i.models[m.id] || 0) + ' MB'; });
    var line = 'พื้นที่ที่ใช้ในเครื่อง: ' + parts.join(' · ');
    if (i.partial > 0) line += '\nไฟล์โหลดค้าง ' + mb(i.partial) + ' MB (จะถูกลบเมื่อเริ่มโหลดรอบถัดไป)';
    if (i.native) line += i.native.installed
      ? '\nแอป Android: ติดตั้งแล้ว ' + mb(i.native.bytes) + ' MB (ลบจากหน้านี้ยังไม่ได้ ต้องมีการอัปเดตแอป)'
      : '\nแอป Android: ยังไม่ได้ติดตั้งโมเดล';
    return line;
  }

  // เปิดแท็บ LLM ใน NINO Console (>_) ถ้ายังไม่มีคอนโซล ไม่ทำอะไร
  function panel() {
    try { if (window.ninoConsole && typeof window.ninoConsole.open === 'function') window.ninoConsole.open('llm'); } catch (e) { /* ไม่มีคอนโซล */ }
  }

  function subscribe(fn) {
    listeners.push(fn);
    return function () { listeners = listeners.filter(function (f) { return f !== fn; }); };
  }

  // วาดแผงควบคุมลงในองค์ประกอบที่กำหนด (แท็บ LLM ของคอนโซล) ทำซ้ำได้ ไม่ซ้อน
  function mount(el) {
    if (!el || el.__llmMounted) return;
    el.__llmMounted = true;
    el.innerHTML = '';
    var wrap = document.createElement('div');
    wrap.className = 'nc-card';
    var h = document.createElement('h4');
    h.textContent = 'โมเดลภาษาในเครื่อง (ใช้แทน API เมื่อไม่มีคีย์หรือไม่มีอินเทอร์เน็ต)';
    var p = document.createElement('p');
    p.className = 'nc-muted';
    p.style.cssText = 'margin:0 0 8px;line-height:1.5';
    function infoText() {
      return MODEL.name + ' · ประมาณ ' + mb(MODEL.bytes) + ' MB · ต้นทาง ' + MODEL.origin + ' · ใบอนุญาต ' + MODEL.license + '. ' + MODEL.note + ' แนะนำให้ใช้ Wi-Fi';
    }
    p.textContent = infoText();
    var storageLine = document.createElement('p');
    storageLine.className = 'nc-muted';
    storageLine.style.cssText = 'margin:0 0 8px;line-height:1.5;white-space:pre-line';
    var lastStoKey = null;
    function refreshStorage(s) {
      var key = s.state + ':' + (s.model && s.model.id) + ':' + s.consented;
      if (key === lastStoKey) return;
      lastStoKey = key;
      storageInfo().then(function (i) { storageLine.textContent = storageText(i); },
        function () { storageLine.textContent = 'พื้นที่ที่ใช้: ตรวจไม่ได้'; });
    }
    var modelBtns = {};
    var modelRow = document.createElement('div');
    modelRow.className = 'nc-row';
    MODELS.forEach(function (m) {
      var mb1 = document.createElement('button');
      mb1.type = 'button';
      mb1.className = 'nc-btn';
      mb1.textContent = m.name + ' · ' + mb(m.bytes) + ' MB';
      mb1.addEventListener('click', function () { setModel(m.id); });
      modelBtns[m.id] = mb1;
      modelRow.appendChild(mb1);
    });
    var modeNote = document.createElement('p');
    modeNote.className = 'nc-muted';
    modeNote.style.cssText = 'margin:0 0 8px;line-height:1.5';
    var modeRow = document.createElement('div');
    modeRow.className = 'nc-row';
    var toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'nc-btn';
    toggle.addEventListener('click', function () { setMode(mode() === 'plain' ? 'off' : 'plain'); });
    modeRow.appendChild(toggle);
    modeNote.textContent = 'ใช้งาน: เมื่อไม่มีคีย์ API ระบบใช้โมเดลในเครื่องตอบแทน · ไม่ใช้งาน: ไม่ใช้โมเดลในเครื่อง ตอบด้วย API เท่านั้น';
    var msg = document.createElement('p');
    msg.className = 'nc-muted';
    msg.style.cssText = 'margin:0 0 8px;min-height:18px';
    var bar = document.createElement('div');
    bar.style.cssText = 'height:8px;border-radius:4px;background:#3A3145;overflow:hidden;margin-bottom:10px;display:none';
    var fill = document.createElement('i');
    fill.style.cssText = 'display:block;height:100%;width:0;background:#F28AB2;transition:width .3s';
    bar.appendChild(fill);
    var row = document.createElement('div');
    row.className = 'nc-row';
    function btn(label, cls, fn) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'nc-btn ' + cls;
      b.textContent = label;
      b.addEventListener('click', fn);
      return b;
    }
    var del = btn('ลบโมเดลออกจากเครื่องนี้', 'dng', function () { forget(); });
    var go = btn('ยืนยันและดาวน์โหลด', 'pri', function () {
      setConsent(true); clearInterrupted();
      load().catch(function () { /* สถานะจะแสดงผ่าน subscribe */ });
    });
    row.appendChild(del); row.appendChild(go);
    wrap.appendChild(h); wrap.appendChild(p); wrap.appendChild(storageLine); wrap.appendChild(modelRow); wrap.appendChild(modeNote); wrap.appendChild(modeRow); wrap.appendChild(msg); wrap.appendChild(bar); wrap.appendChild(row);
    el.appendChild(wrap);

    function render(s) {
      toggle.textContent = s.mode === 'plain' ? 'ใช้งาน (กดเพื่อปิด)' : 'ไม่ใช้งาน (กดเพื่อเปิด)';
      toggle.classList.toggle('pri', s.mode === 'plain');
      Object.keys(modelBtns).forEach(function (id) {
        modelBtns[id].classList.toggle('pri', s.model.id === id);
        modelBtns[id].disabled = s.state === 'downloading';
      });
      p.textContent = infoText();
      refreshStorage(s);
      fill.style.width = s.progress + '%';
      var busy = s.state === 'downloading';
      bar.style.display = busy || s.state === 'ready' ? 'block' : 'none';
      go.style.display = s.state === 'ready' || busy ? 'none' : '';
      go.textContent = s.state === 'error' ? 'ลองดาวน์โหลดอีกครั้ง' : 'ยืนยันและดาวน์โหลด';
      go.disabled = !!s.memoryReason;
      del.style.display = s.consented || s.state === 'ready' || s.state === 'error' ? '' : 'none';
      if (s.memoryReason) msg.textContent = s.memoryReason;
      else if (s.state === 'downloading') msg.textContent = 'กำลังดาวน์โหลด ' + s.progress + '%';
      else if (s.state === 'ready') msg.textContent = 'พร้อมใช้งานแล้ว (ใช้แทน API เมื่อไม่มีคีย์)';
      else if (s.state === 'error') msg.textContent = 'โหลดไม่สำเร็จ: ' + (s.error || '');
      else if (s.interrupted) msg.textContent = 'การโหลดครั้งก่อนไม่สำเร็จ (แอปอาจปิดระหว่างโหลด) ระบบจะไม่โหลดเองจนกว่าคุณจะกดลองอีกครั้ง';
      else msg.textContent = s.consented ? 'ยืนยันแล้ว กำลังเตรียม' : '';
    }
    var unsub = subscribe(function (s) {
      if (!el.isConnected) { unsub(); el.__llmMounted = false; return; }
      render(s);
    });
    render(status());
  }

  window.NINOLocalLLM = {
    CDN: CDN,
    status: status,
    lastUsage: function () { return lastUsage; },
    subscribe: subscribe,
    isReady: isReady,
    activeBackend: function () { return MODEL && MODEL.backend; },
    consented: consented,
    mode: mode,
    setMode: setMode,
    enabled: enabled,
    interrupted: interrupted,
    canAutoLoad: canAutoLoad,
    canAutoLoadFor: canAutoLoadFor,
    consentedFor: consentedFor,
    ensureReady: function (userConfirmed) {
      if (isReady()) return Promise.resolve(true);
      if (userConfirmed === true) { setConsent(true); clearInterrupted(); }
      else if (!canAutoLoad()) return Promise.resolve(false);
      return load().then(function () { return true; });
    },
    cancel: function () {
      gen++;
      clearTimeout(stallTimer); stallTimer = null;
      return cancelDownload().then(function () {
        state = 'off'; wl = null; loading = null; progress = 0; lastError = '';
        try { var store = ss(); if (store) store.setItem(KEY_INTERRUPTED, JSON.stringify({ id: MODEL.id, t: Date.now() })); } catch (e) { /* no session storage */ }
        clearMarker(); emit(); return true;
      });
    },
    load: load,
    generate: generate,
    speedLog: speedLog,
    runtimeFailure: runtimeFailure,
    compatibility: function () { return compatibilityState(runtimeFailure(lastError) || (state === 'error' ? lastError : ''), MODEL && MODEL.backend || 'web', state === 'ready', state === 'downloading' ? 'DOWNLOADING' : ''); },
    checkCode: checkCode,
    CODE_RULES: CODE_RULES,
    forget: forget,
    setModel: setModel,
    MODELS: MODELS,
    panel: panel,
    mount: mount,
    toMessages: toMessages
  };
  // MODEL เปลี่ยนได้ด้วย setModel จึงอ่านค่าปัจจุบันทุกครั้ง
  Object.defineProperty(window.NINOLocalLLM, 'MODEL', { get: function () { return MODEL; } });
  Object.defineProperty(window.NINOLocalLLM, 'genTimeoutMs', {
    get: function () { return genTimeoutMs; },
    set: function (v) { if (typeof v === 'number' && v > 0) genTimeoutMs = v; }
  });
  Object.defineProperty(window.NINOLocalLLM, 'stallMs', {
    get: function () { return stallMs; },
    set: function (v) { if (typeof v === 'number' && v > 0) stallMs = v; }
  });
})();
