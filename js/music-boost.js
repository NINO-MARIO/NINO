/* ปุ่ม "เร่งเสียง" ข้างปุ่มตัวโน้ต (music.js) ไม่แตะโค้ดของปุ่มเพลงเดิม
   มีสองแหล่งเสียงที่ผ่านสายประมวลผลเดียวกัน:
   1. คลังเพลง: ไฟล์ที่ผู้ใช้เพิ่มเองจากเครื่อง (js/music-library.js) เล่นด้วย <audio> ของแอป ใช้ได้บนมือถือ
   2. จับเสียงแท็บ: getDisplayMedia (เปิดได้เฉพาะ Chrome บนคอมพิวเตอร์)
   เครื่องเล่น YouTube เป็น iframe ข้ามโดเมน แอปเข้าถึงสัญญาณเสียงนั้นไม่ได้
   ค่าเริ่มต้นทุกตัวเป็น 0 = ไม่เปลี่ยนเสียง
   บันทึกเหตุการณ์และระดับเสียงลง ninoObs (แท็บ Logs) เพื่อตรวจว่าเร่งเสียงได้จริง */
(function () {
    'use strict';
    var KEY = 'nino.boost.opt';
    var GUT = 10;
    var YT_ORIGIN = 'https://www.youtube-nocookie.com';
    var TICK_MS = 40;
    var LOG_EVERY = 25; /* 25 ครั้ง × 40 ms ≈ 1 วินาที */

    function clamp(v, lo, hi) {
        var n = Number(v);
        if (!isFinite(n)) n = lo;
        return Math.min(hi, Math.max(lo, n));
    }

    /* การแปลงค่าตัวเลื่อนเป็นพารามิเตอร์เสียง (ฟังก์ชันบริสุทธิ์ ทดสอบได้ใน Node)
       gain 0..12 dB, level 0..100, nr 0..100 */
    function params(opt) {
        var g = clamp(opt && opt.gain, 0, 12);
        var l = clamp(opt && opt.level, 0, 100) / 100;
        var n = clamp(opt && opt.nr, 0, 100) / 100;
        return {
            hpf: 10 + 70 * n,                 /* Hz: 10 (แทบไม่กรอง) ถึง 80 (ตัดเสียงกระหึ่มต่ำ) */
            gateDb: -70 + 25 * n,             /* เกณฑ์เงียบของ gate: -70 ถึง -45 dBFS */
            gateFloor: 1 - 0.75 * n,          /* เกนตอนเงียบ: 1 (ไม่ลด) ถึง 0.25 (ลด 12 dB) */
            compDb: -6 - 18 * l,              /* threshold ตัวปรับระดับ: -6 ถึง -24 dB */
            compRatio: 1 + 3 * l,             /* อัตราส่วน 1 (ไม่บีบ) ถึง 4 */
            makeup: Math.pow(10, g / 20),     /* เกนเร่งเสียง 1 ถึง ประมาณ 4 เท่า */
            limit: g > 0 ? 20 : 1            /* ตัวกันเสียงแตก ทำงานเฉพาะตอนเร่งเสียง */
        };
    }

    var api = { params: params, clamp: clamp };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (typeof document === 'undefined') return;

    var S = {
        opt: load(), p: params({}), btn: null, panel: null,
        ctx: null, chain: null, src: null, mode: null,
        tabStream: null, audio: null, elSrc: null, audioUrl: null, nowId: null, titles: {},
        timer: null, ticks: 0, buf1: null, buf2: null, gateOpen: null,
        inDb: -120, outDb: -120, muted: false, lastParams: ''
    };
    var ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19V13M10 19V7M15 19V10M20 19V4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

    function $(id) { return document.getElementById(id); }
    function log(level, msg) { try { if (window.ninoObs) window.ninoObs.log(level, 'boost', msg); } catch (e) { } }

    function load() {
        try {
            var o = JSON.parse(localStorage.getItem(KEY) || '{}') || {};
            return { gain: clamp(o.gain, 0, 12), level: clamp(o.level, 0, 100), nr: clamp(o.nr, 0, 100) };
        } catch (e) { return { gain: 0, level: 0, nr: 0 }; }
    }
    function save() { try { localStorage.setItem(KEY, JSON.stringify(S.opt)); } catch (e) { } }

    /* ---------- ส่วนแสดงผล ---------- */
    var CSS = '.bst{position:fixed;z-index:9000;width:min(300px,calc(100vw - 20px));padding:12px;border-radius:14px;' +
        'background:linear-gradient(160deg,#241C2E 0%,#17121F 100%);border:1px solid #3A3145;overflow-y:auto;' +
        'box-shadow:0 18px 40px rgba(0,0,0,.45);color:#E9E2EE;font:13px/1.4 system-ui,sans-serif;display:none;-webkit-overflow-scrolling:touch}' +
        '.bst.show{display:block}' +
        '.bst-head{font-weight:600;margin-bottom:4px}' +
        '.bst-sub{font-weight:600;margin:12px 0 6px;font-size:12px;color:#F6C6DA}' +
        '.bst-hint{margin:0 0 8px;color:#A79BB3;font-size:12px}' +
        '.bst-go,.bst-btn{min-height:36px;border-radius:10px;border:1px solid #F28AB2;background:#2a1f33;color:#E9E2EE;font:inherit;padding:0 10px;cursor:pointer}' +
        '.bst-go{width:100%}' +
        '.bst-go:disabled,.bst-btn:disabled{opacity:.5;cursor:not-allowed}' +
        '.bst-status{margin:8px 0 0;color:#A79BB3;font-size:12px;min-height:1.4em}' +
        '.bst-now{margin:6px 0;color:#F6C6DA;font-size:12px;min-height:1.4em}' +
        '.bst-list{list-style:none;margin:6px 0 0;padding:0}' +
        '.bst-list li{display:flex;align-items:center;gap:6px;padding:6px 0;border-top:1px solid #3A3145}' +
        '.bst-list .t{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
        '.bst-list .d{color:#A79BB3;font-size:11px}' +
        '.bst-list button{min-height:32px;min-width:44px;border-radius:8px;border:1px solid #3A3145;background:#1d1626;color:#E9E2EE;font:inherit;font-size:12px;cursor:pointer}' +
        '.bst-row{margin-top:10px}' +
        '.bst-row label{display:flex;justify-content:space-between;font-size:12px}' +
        '.bst-row input{width:100%;min-height:28px;accent-color:#F28AB2}';

    function addCss() {
        if ($('boost-css')) return;
        var s = document.createElement('style');
        s.id = 'boost-css';
        s.textContent = CSS;
        document.head.appendChild(s);
    }

    function row(key, label, min, max, suffix) {
        return '<div class="bst-row"><label for="boost-' + key + '">' + label +
            ' <span id="boost-' + key + '-v">' + S.opt[key] + suffix + '</span></label>' +
            '<input type="range" id="boost-' + key + '" min="' + min + '" max="' + max + '" step="1" value="' + S.opt[key] + '"></div>';
    }

    function buildPanel() {
        var p = document.createElement('div');
        p.id = 'boost-panel';
        p.className = 'bst';
        p.setAttribute('role', 'dialog');
        p.setAttribute('aria-label', 'เร่งเสียงและปรับระดับเสียง');
        p.innerHTML =
            '<div class="bst-head">เร่งเสียงและปรับระดับ</div>' +
            row('gain', 'เร่งเสียง', 0, 12, ' dB') +
            row('level', 'ปรับระดับเสียง', 0, 100, '') +
            row('nr', 'ลดเสียงรบกวน', 0, 100, '') +
            '<div class="bst-status" id="boost-status" aria-live="polite">ยังไม่เริ่ม · ค่าทุกตัวเป็น 0 คือเสียงเดิม</div>' +
            '<div class="bst-sub">คลังเพลงของฉัน</div>' +
            '<p class="bst-hint">เพิ่มไฟล์เสียงที่คุณมีสิทธิ์ใช้ เก็บไว้ในเครื่องนี้ เล่นได้แม้ไม่มีอินเทอร์เน็ต</p>' +
            '<button type="button" class="bst-btn" id="mlib-add">เพิ่มเพลงจากเครื่อง</button>' +
            '<input type="file" id="mlib-file" accept="audio/*" multiple hidden>' +
            '<div class="bst-now" id="mlib-now" aria-live="polite">หยุดอยู่</div>' +
            '<ul class="bst-list" id="mlib-list"></ul>' +
            '<div class="bst-sub">จับเสียงจากแท็บ (Chrome บนคอมพิวเตอร์)</div>' +
            '<button type="button" class="bst-go" id="boost-go" aria-pressed="false">เริ่มจับเสียงแท็บ</button>';
        document.body.appendChild(p);
        S.panel = p;

        ['gain', 'level', 'nr'].forEach(function (key) {
            var el = $('boost-' + key);
            el.addEventListener('input', function () {
                S.opt[key] = Number(el.value);
                $('boost-' + key + '-v').textContent = el.value + (key === 'gain' ? ' dB' : '');
                save();
                applyParams();
            });
        });
        $('boost-go').addEventListener('click', function () { S.mode === 'tab' ? stopAll('หยุดแล้ว · เสียงเพลงกลับมาตามเดิม') : startTab(); });
        $('mlib-add').addEventListener('click', function () { $('mlib-file').click(); });
        $('mlib-file').addEventListener('change', onFilesPicked);
        renderList();
    }

    function mount() {
        var mb = $('music-btn');
        if (!mb) return false;
        if ($('boost-btn')) return true;
        addCss();
        var b = document.createElement('button');
        b.id = 'boost-btn';
        b.type = 'button';
        b.className = 'mb';
        b.setAttribute('aria-label', 'เร่งเสียงและคลังเพลง');
        b.setAttribute('aria-expanded', 'false');
        b.title = 'เร่งเสียงและคลังเพลง';
        b.innerHTML = '<span class="mb-glyph">' + ICON + '</span>';
        b.addEventListener('click', togglePanel);
        mb.parentNode.insertBefore(b, mb.nextSibling);
        S.btn = b;
        buildPanel();
        return true;
    }

    function togglePanel() {
        var open = !S.panel.classList.contains('show');
        if (open) place();
        S.panel.classList.toggle('show', open);
        S.btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    }
    function closePanel() {
        if (!S.panel) return;
        S.panel.classList.remove('show');
        S.btn.setAttribute('aria-expanded', 'false');
    }
    /* แผงต้องไม่หลุดขอบจอ: ความสูงสูงสุดคือพื้นที่ที่เหลือเหนือปุ่ม ถ้าไม่พอให้เลื่อนภายในแผงได้ */
    function place() {
        var r = S.btn.getBoundingClientRect();
        var w = Math.min(300, innerWidth - 20);
        var left = Math.min(Math.max(GUT, r.right - w), Math.max(GUT, innerWidth - w - GUT));
        S.panel.style.left = Math.round(left) + 'px';
        S.panel.style.bottom = Math.round(innerHeight - r.top + 8) + 'px';
        S.panel.style.maxHeight = Math.max(160, Math.round(r.top - 16)) + 'px';
    }

    function status(msg) { var el = $('boost-status'); if (el) el.textContent = msg; }
    function setGo() {
        var go = $('boost-go');
        if (!go) return;
        var on = S.mode === 'tab';
        go.textContent = on ? 'หยุดจับเสียงแท็บ' : 'เริ่มจับเสียงแท็บ';
        go.setAttribute('aria-pressed', on ? 'true' : 'false');
    }

    /* ---------- เครื่องเล่นเดิม: ปิดเสียงชั่วคราวขณะใช้งาน ---------- */
    function ytSetVolume(v) {
        var f = $('nino-yt');
        if (!f || !f.contentWindow) return;
        try {
            f.contentWindow.postMessage(JSON.stringify({ event: 'command', func: 'setVolume', args: [v] }), YT_ORIGIN);
        } catch (e) { }
    }
    function mute() { if (!S.muted) { S.muted = true; ytSetVolume(0); log('I', 'ปิดเสียงเครื่องเล่นเดิมชั่วคราว'); } }
    function unmute() {
        if (!S.muted) return;
        S.muted = false;
        var vol = $('mp-vol');
        var v = vol ? Number(vol.value) : 100;
        ytSetVolume(v);
        log('I', 'คืนระดับเสียงเครื่องเล่นเดิม = ' + v);
    }

    /* ---------- สายประมวลผลเดียวที่ใช้ร่วมกัน ---------- */
    function ensureChain() {
        if (S.ctx && S.chain) return true;
        var Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) { status('เบราว์เซอร์นี้ไม่รองรับ Web Audio'); return false; }
        S.ctx = new Ctx();
        var ctx = S.ctx;
        var hpf = ctx.createBiquadFilter();
        hpf.type = 'highpass';
        hpf.Q.value = 0.7;
        var gate = ctx.createGain();
        var an = ctx.createAnalyser();
        an.fftSize = 1024;
        var comp = ctx.createDynamicsCompressor();
        comp.knee.value = 20;
        comp.attack.value = 0.01;
        comp.release.value = 0.25;
        var makeup = ctx.createGain();
        var lim = ctx.createDynamicsCompressor();
        lim.threshold.value = -1;
        lim.knee.value = 0;
        lim.attack.value = 0.001;
        lim.release.value = 0.1;
        var an2 = ctx.createAnalyser();
        an2.fftSize = 1024;
        hpf.connect(gate);
        gate.connect(comp);
        comp.connect(makeup);
        makeup.connect(lim);
        lim.connect(an2);
        an2.connect(ctx.destination);
        S.chain = { input: hpf, gate: gate, an: an, comp: comp, makeup: makeup, lim: lim, an2: an2 };
        S.buf1 = new Float32Array(an.fftSize);
        S.buf2 = new Float32Array(an2.fftSize);
        log('I', 'สายประมวลผลพร้อม · sampleRate=' + ctx.sampleRate + ' · state=' + ctx.state);
        return true;
    }

    function attach(src) {
        src.connect(S.chain.input);
        src.connect(S.chain.an);
        S.src = src;
        if (S.ctx.state === 'suspended') S.ctx.resume();
        applyParams();
        startTick();
    }
    function detach() {
        if (S.src) { try { S.src.disconnect(); } catch (e) { } }
        S.src = null;
        stopTick();
    }

    function applyParams() {
        S.p = params(S.opt);
        var key = JSON.stringify(S.p);
        if (key !== S.lastParams) {
            S.lastParams = key;
            log('I', 'ตั้งค่า · เร่ง ' + S.opt.gain + ' dB · ปรับระดับ ' + S.opt.level + ' · ลดรบกวน ' + S.opt.nr);
        }
        if (!S.chain) return;
        var c = S.chain, t = S.ctx.currentTime;
        c.input.frequency.setTargetAtTime(S.p.hpf, t, 0.05);
        c.comp.threshold.setTargetAtTime(S.p.compDb, t, 0.05);
        c.comp.ratio.setTargetAtTime(S.p.compRatio, t, 0.05);
        c.makeup.gain.setTargetAtTime(S.p.makeup, t, 0.05);
        c.lim.ratio.setTargetAtTime(S.p.limit, t, 0.05);
    }

    function rmsDb(an, buf) {
        an.getFloatTimeDomainData(buf);
        var s = 0;
        for (var i = 0; i < buf.length; i++) s += buf[i] * buf[i];
        return 10 * Math.log10(s / buf.length + 1e-12);
    }

    /* ทุก 40 ms: วัดระดับเข้าและออก, gate แบบอ่อน (เสียงเบากว่าเกณฑ์จะลดเกนลง ไม่ตัดขาด), บันทึกทุกวินาที */
    function tick() {
        var c = S.chain;
        if (!c || !S.src) return;
        S.inDb = rmsDb(c.an, S.buf1);
        S.outDb = rmsDb(c.an2, S.buf2);
        var open = !(S.inDb < S.p.gateDb);
        var target = open ? 1 : S.p.gateFloor;
        c.gate.gain.setTargetAtTime(target, S.ctx.currentTime, open ? 0.01 : 0.12);
        if (open !== S.gateOpen) {
            S.gateOpen = open;
            log('I', 'gate ' + (open ? 'เปิด' : 'ปิด (ลดเสียงเบา)') + ' · เข้า ' + S.inDb.toFixed(1) + ' dB');
        }
        if (++S.ticks % LOG_EVERY === 0) {
            log('I', 'ระดับ · เข้า ' + S.inDb.toFixed(1) + ' dB · ออก ' + S.outDb.toFixed(1) + ' dB · เกน ' + S.opt.gain + ' dB');
        }
    }
    function startTick() { if (!S.timer) S.timer = setInterval(tick, TICK_MS); }
    function stopTick() { if (S.timer) clearInterval(S.timer); S.timer = null; S.ticks = 0; S.gateOpen = null; S.inDb = -120; S.outDb = -120; }

    /* ---------- จับเสียงแท็บ ---------- */
    function startTab() {
        var md = navigator.mediaDevices;
        if (!md || typeof md.getDisplayMedia !== 'function') {
            status('เบราว์เซอร์นี้ยังไม่รองรับการจับเสียงแท็บ (ใช้ Chrome บนคอมพิวเตอร์)');
            log('W', 'ไม่มี getDisplayMedia · ใช้คลังเพลงแทนได้');
            return;
        }
        stopAll(null);
        status('เลือกแท็บที่กำลังเล่นเพลง แล้วติ๊ก "แชร์เสียงแท็บ"');
        md.getDisplayMedia({ video: true, audio: true, systemAudio: 'exclude', preferCurrentTab: true })
            .then(beginTab)
            .catch(function (e) {
                var msg = e && e.name === 'NotAllowedError' ? 'ยกเลิกการเลือกแท็บ' : 'เริ่มไม่ได้: ' + ((e && e.message) || e);
                status(msg);
                log('W', 'getDisplayMedia ล้มเหลว · ' + (e && e.name));
            });
    }

    function beginTab(stream) {
        var audio = stream.getAudioTracks();
        stream.getVideoTracks().forEach(function (t) { t.stop(); });
        if (!audio.length) {
            stream.getTracks().forEach(function (t) { t.stop(); });
            status('ไม่มีเสียงจากแท็บนี้ ต้องติ๊ก "แชร์เสียงแท็บ" ตอนเลือกแท็บ');
            log('W', 'แท็บที่เลือกไม่มีแทร็กเสียง');
            return;
        }
        if (!ensureChain()) return;
        S.tabStream = stream;
        S.mode = 'tab';
        audio[0].addEventListener('ended', function () { stopAll('หยุดแล้ว · แท็บหยุดแชร์เสียง'); });
        log('I', 'จับเสียงแท็บได้ · แทร็ก=' + audio.length + ' · ' + (audio[0].label || 'ไม่มีชื่อ'));
        attach(S.ctx.createMediaStreamSource(new MediaStream(audio)));
        mute();
        setGo();
        status('กำลังทำงาน · เสียงเดิมของเพลงถูกปิดไว้ชั่วคราว');
    }

    /* ---------- คลังเพลง ---------- */
    function onFilesPicked(e) {
        var files = Array.prototype.slice.call(e.target.files || []);
        e.target.value = '';
        if (!files.length) return;
        if (!window.ninoMusicLib) { status('คลังเพลงยังไม่พร้อม'); return; }
        status('กำลังเพิ่มไฟล์ ' + files.length + ' ไฟล์...');
        var chain = Promise.resolve();
        files.forEach(function (f) {
            chain = chain.then(function () { return window.ninoMusicLib.add(f); })
                .then(function () { log('I', 'เพิ่มในคลัง · ' + f.name + ' · ' + Math.round(f.size / 1024) + ' KB'); },
                    function (err) { log('E', 'เพิ่มไม่ได้ · ' + f.name + ' · ' + (err && err.name)); });
        });
        chain.then(function () { status('เพิ่มแล้ว ' + files.length + ' ไฟล์'); renderList(); });
    }

    function fmtTime(s) {
        if (s === null || s === undefined || !isFinite(s)) return '';
        var m = Math.floor(s / 60), r = Math.round(s % 60);
        return m + ':' + (r < 10 ? '0' : '') + r;
    }

    function renderList() {
        var ul = $('mlib-list');
        if (!ul || !window.ninoMusicLib) return;
        window.ninoMusicLib.list().then(function (items) {
            ul.textContent = '';
            S.titles = {};
            if (!items.length) {
                var empty = document.createElement('li');
                empty.textContent = 'ยังไม่มีเพลงในคลัง';
                empty.style.color = '#A79BB3';
                ul.appendChild(empty);
            }
            items.forEach(function (it) {
                S.titles[it.id] = it.title;
                var li = document.createElement('li');
                var t = document.createElement('span');
                t.className = 't';
                t.textContent = it.title;
                var d = document.createElement('span');
                d.className = 'd';
                d.textContent = fmtTime(it.duration);
                var play = document.createElement('button');
                play.type = 'button';
                play.textContent = 'เล่น';
                play.setAttribute('aria-label', 'เล่น ' + it.title);
                play.addEventListener('click', function () { playTrack(it.id); });
                var del = document.createElement('button');
                del.type = 'button';
                del.textContent = 'ลบ';
                del.setAttribute('aria-label', 'ลบ ' + it.title);
                del.addEventListener('click', function () {
                    if (S.nowId === it.id) stopAll(null);
                    window.ninoMusicLib.remove(it.id).then(function () { log('I', 'ลบออกจากคลัง · ' + it.title); renderList(); });
                });
                li.appendChild(t);
                li.appendChild(d);
                li.appendChild(play);
                li.appendChild(del);
                ul.appendChild(li);
            });
        }, function (err) { log('E', 'อ่านคลังไม่ได้ · ' + (err && err.name)); });
    }

    function renderNow() {
        var el = $('mlib-now');
        if (!el) return;
        el.textContent = S.mode === 'file' && S.nowId ? 'กำลังเล่น: ' + (S.titles[S.nowId] || '') : 'หยุดอยู่';
    }

    function playTrack(id) {
        stopAll(null);
        if (!ensureChain()) return;
        if (S.ctx.state === 'suspended') S.ctx.resume();
        window.ninoMusicLib.get(id).then(function (blob) {
            if (!blob) { status('ไม่พบไฟล์นี้แล้ว'); renderList(); return; }
            if (!S.audio) {
                S.audio = new Audio();
                S.audio.preload = 'auto';
                S.audio.addEventListener('ended', function () { stopAll('เล่นจบแล้ว'); });
                S.audio.addEventListener('error', function () {
                    var code = S.audio.error ? S.audio.error.code : 'ไม่ทราบ';
                    log('E', 'เล่นไฟล์ไม่ได้ · รหัส ' + code);
                    stopAll('เล่นไฟล์นี้ไม่ได้ (รหัส ' + code + ')');
                });
            }
            if (S.audioUrl) URL.revokeObjectURL(S.audioUrl);
            S.audioUrl = URL.createObjectURL(blob);
            S.audio.src = S.audioUrl;
            if (!S.elSrc) S.elSrc = S.ctx.createMediaElementSource(S.audio);
            S.nowId = id;
            S.mode = 'file';
            attach(S.elSrc);
            mute();
            setGo();
            renderNow();
            log('I', 'เริ่มเล่นจากคลัง · ' + (S.titles[id] || id) + ' · ' + Math.round(blob.size / 1024) + ' KB');
            return S.audio.play().then(function () {
                status('กำลังเล่น · เสียงผ่านสายประมวลผล');
            }, function (err) {
                log('E', 'เล่นไม่ได้ · ' + (err && err.name));
                stopAll('เล่นไม่ได้ · ' + (err && err.name));
            });
        });
    }

    /* หยุดทุกแหล่งเสียง คืนเสียงเดิม แล้วบอกสถานะ (null = ไม่แจ้ง) */
    function stopAll(msg) {
        var wasFile = S.mode === 'file', wasTab = S.mode === 'tab';
        if (S.tabStream) { S.tabStream.getTracks().forEach(function (t) { t.stop(); }); S.tabStream = null; }
        if (S.audio && wasFile) S.audio.pause();
        detach();
        S.mode = null;
        S.nowId = null;
        unmute();
        setGo();
        renderNow();
        if (msg) status(msg);
        if (wasTab || wasFile) log('I', 'หยุดแล้ว · ' + (wasTab ? 'แท็บ' : 'คลังเพลง'));
    }

    /* สถานะสำหรับการทดสอบและการวินิจฉัย (อ่านอย่างเดียว) */
    window.ninoBoostState = function () {
        return {
            mode: S.mode, nowId: S.nowId, running: !!S.src, inDb: S.inDb, outDb: S.outDb,
            gateOpen: S.gateOpen, params: S.p, ctx: S.ctx ? S.ctx.state : null,
            time: S.audio ? S.audio.currentTime : null, muted: S.muted
        };
    };

    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closePanel(); });
    document.addEventListener('pointerdown', function (e) {
        if (!S.panel || !S.panel.classList.contains('show')) return;
        if (S.panel.contains(e.target) || S.btn.contains(e.target)) return;
        closePanel();
    });

    function waitMount() {
        if (mount()) return;
        var mo = new MutationObserver(function () { if (mount()) mo.disconnect(); });
        mo.observe(document.body, { childList: true, subtree: true });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', waitMount);
    else waitMount();
})();
