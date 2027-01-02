/* NINO | หน้าล็อบบี้เปิดแอป (ไซไฟ)
 *  ทุกครั้งที่เปิดแอป: กด "เข้า NINO" → เล่นคลิป intro-first แล้วตามด้วย intro-second → เข้าแอปพร้อมแสงกระจายและปุ่มกระพริบทีละหนึ่งครั้งเรียงลำดับ
 *  - กดข้ามได้ทุกเวลา
 *  - เล่นไม่ได้ (ไม่รองรับ ผิดพลาด เริ่มไม่ได้ภายใน 6 วินาที หรือรวมเกิน 15 วินาที) → เข้าแอปทันที ไม่ค้าง
 *  - ผู้ใช้ตั้งลดการเคลื่อนไหว หรือรันด้วยเบราว์เซอร์อัตโนมัติ → ไม่แสดงล็อบบี้ เข้าแอปทันที (เทสต์ล็อบบี้ตั้ง NINO_INTRO_TEST เพื่อเปิด)
 *  - ปุ่มกระพริบครั้งเดียวต่อปุ่ม ไม่ซ้ำ (ไม่เกินเกณฑ์ความปลอดภัยของ button-fx) แสงเป็นการเรืองครั้งเดียว ไม่สั่นไหว */
(function (root) {
    'use strict';
    var CLIPS = ['./assets/intro/intro-first.mp4', './assets/intro/intro-second.mp4'];
    var START_TIMEOUT_MS = 6000, OVERALL_TIMEOUT_MS = 15000, REVEAL_TOTAL_MS = 1500, MAX_BLINKS = 60;
    var done = false, lobby = null, video = null, timer = null, overall = null, clip = 0;

    var CSS = [
        '#nino-lobby{position:fixed;inset:0;z-index:9999;display:flex;flex-direction:column;align-items:center;justify-content:center;background:radial-gradient(ellipse at center,#0b1030 0%,#03040a 70%);color:#e6f7ff;font-family:Consolas,"Courier New",monospace;transition:opacity .6s ease;overflow:hidden}',
        '#nino-lobby.nl-out{opacity:0;pointer-events:none}',
        '#nino-lobby:before{content:"";position:absolute;inset:0;pointer-events:none;background:repeating-linear-gradient(to bottom,rgba(255,255,255,.035) 0 1px,transparent 1px 3px)}',
        '.nl-frame{position:relative;text-align:center;padding:28px 22px;border:2px solid #00d9ff;border-radius:14px;box-shadow:0 0 24px rgba(0,217,255,.45),inset 0 0 24px rgba(242,138,178,.15);background:rgba(3,6,20,.6)}',
        '.nl-title{font-size:44px;font-weight:700;letter-spacing:.35em;color:#00d9ff;text-shadow:0 0 12px #00d9ff,0 0 28px #00d9ff}',
        '.nl-sub{margin:10px 0 22px;font-size:13px;color:#F28AB2;letter-spacing:.08em}',
        '.nl-enter{padding:12px 26px;border:1px solid #F28AB2;border-radius:999px;background:linear-gradient(90deg,rgba(0,217,255,.15),rgba(242,138,178,.2));color:#fff;font:inherit;font-size:16px;letter-spacing:.12em;box-shadow:0 0 14px rgba(242,138,178,.5);cursor:pointer}',
        '.nl-enter:active{transform:scale(.97)}',
        '.nl-foundry{display:inline-flex;align-items:center;justify-content:center;margin-top:12px;padding:8px 18px;border:1px solid rgba(0,217,255,.55);border-radius:999px;background:rgba(0,217,255,.08);color:#9ceeff;text-decoration:none;font:inherit;font-size:12px;letter-spacing:.04em}',
        '.nl-foundry:focus-visible{outline:2px solid #F28AB2;outline-offset:3px}',
        '#nl-video{display:none;width:100%;max-height:100%;background:#000;object-fit:contain;opacity:0;transition:opacity .25s ease}',
        '#nl-video.nl-on{display:block}',
        '#nl-video.nl-live{opacity:1}',
        '.nl-skip{position:absolute;right:14px;bottom:18px;padding:6px 14px;border:1px solid #00d9ff;border-radius:999px;background:rgba(0,0,0,.5);color:#00d9ff;font:inherit;font-size:13px;display:none;cursor:pointer}',
        '.nl-skip.nl-on{display:block}',
        '@keyframes nino-glow{0%{box-shadow:inset 0 0 0 0 rgba(0,217,255,0)}35%{box-shadow:inset 0 0 120px 10px rgba(0,217,255,.35),inset 0 0 40px 4px rgba(242,138,178,.25)}100%{box-shadow:inset 0 0 0 0 rgba(0,217,255,0)}}',
        '#nino.nino-reveal{animation:nino-glow 1.6s ease-out 1 both}',
        '@keyframes nino-blink-once{0%{filter:none}40%{filter:brightness(2.1) drop-shadow(0 0 8px #00d9ff)}100%{filter:none}}',
        '.nino-blink-once{animation:nino-blink-once .45s ease-out 1 both;animation-delay:var(--nd,0ms)}'
    ].join('\n');

    function reduced() {
        try { return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
    }

    function injectCss() {
        var s = document.createElement('style');
        s.id = 'nino-lobby-css';
        s.textContent = CSS;
        document.head.appendChild(s);
    }

    function build() {
        lobby = document.createElement('div');
        lobby.id = 'nino-lobby';
        lobby.innerHTML =
            '<div class="nl-frame" id="nl-frame"><div class="nl-title">NINO</div>' +
            '<div class="nl-sub">ผู้ช่วยภาษาไทย · ออนไลน์ / ออฟไลน์</div>' +
            '<button type="button" class="nl-enter" id="nl-enter">เข้า NINO</button>' +
            '<a class="nl-foundry" id="nl-foundry" href="./index.html?game-foundry=1">Game Foundry · ทดลองฉาก</a></div>' +
            '<i id="nl-slot"></i>' +
            '<button type="button" class="nl-skip" id="nl-skip">ข้าม</button>';
        var slot = lobby.querySelector('#nl-slot');
        video = window.ninoVideo.create({ muted: false, preload: 'auto' });
        video.id = 'nl-video';
        video.setAttribute('playsinline', '');
        video.setAttribute('webkit-playsinline', '');
        slot.parentNode.replaceChild(video, slot);
        document.body.appendChild(lobby);
        video = lobby.querySelector('#nl-video');
        lobby.querySelector('#nl-enter').addEventListener('click', begin);
        lobby.querySelector('#nl-skip').addEventListener('click', finish);
        /* ซ่อนคลิปจนกว่าเบราว์เซอร์จะเริ่มเล่นจริง กันกรอบ placeholder สีเทาพร้อมปุ่มเล่นสามเหลี่ยมโผล่ตอนโหลด */
        video.addEventListener('playing', function () { video.classList.add('nl-live'); });
        video.addEventListener('ended', next);
        video.addEventListener('error', finish);
    }

    function begin() {
        if (done) return;
        lobby.querySelector('#nl-frame').style.display = 'none';
        video.classList.add('nl-on');
        lobby.querySelector('#nl-skip').classList.add('nl-on');
        overall = setTimeout(finish, OVERALL_TIMEOUT_MS);
        play(0);
    }

    function play(i) {
        clip = i;
        clearTimeout(timer);
        timer = setTimeout(finish, START_TIMEOUT_MS);
        video.classList.remove('nl-live');
        video.src = CLIPS[i];
        var p = video.play();
        if (p && typeof p.then === 'function') {
            p.then(function () { clearTimeout(timer); }, finish);
        }
    }

    function next() {
        if (done) return;
        if (clip + 1 < CLIPS.length) play(clip + 1); else finish();
    }

    function finish() {
        if (done) return;
        done = true;
        clearTimeout(timer);
        clearTimeout(overall);
        try { video.pause(); } catch (e) { /* ไม่มีผลกับการเข้าแอป */ }
        if (lobby) lobby.classList.add('nl-out');
        setTimeout(function () { go(true); }, lobby ? 650 : 0);
    }

    function go(withReveal) {
        // ใน NINO.apk: จบอินโทรแล้วกลับไปหน้าโฮม (nino://home ให้ MainActivity ปิดตัวลง)
        if (root.location.hostname === 'appassets.androidplatform.net') { root.location.replace('nino://home'); return; }
        root.location.replace('./chat.html' + (withReveal ? '?reveal=1' : ''));
    }

    function reveal() {
        var nino = document.getElementById('nino');
        if (!nino) return;
        nino.classList.add('nino-reveal');
        setTimeout(function () { nino.classList.remove('nino-reveal'); }, 2000);
        var btns = Array.prototype.slice.call(nino.querySelectorAll('button'))
            .filter(function (b) { return b.offsetParent !== null; })
            .slice(0, MAX_BLINKS);
        var step = Math.max(15, Math.min(90, Math.floor(REVEAL_TOTAL_MS / Math.max(1, btns.length))));
        btns.forEach(function (b, i) {
            b.style.setProperty('--nd', (i * step) + 'ms');
            b.classList.add('nino-blink-once');
            b.addEventListener('animationend', function h() {
                b.classList.remove('nino-blink-once');
                b.style.removeProperty('--nd');
                b.removeEventListener('animationend', h);
            });
        });
    }

    function boot() {
        if (document.documentElement.getAttribute('data-nino-page') === 'chat') {
            if (/[?&]reveal=1\b/.test(location.search)) { injectCss(); reveal(); }
            return;
        }
        /* The Game Foundry query route is mounted by preview-ui.js before the lobby boot. */
        if (/(?:^|[?&])game-foundry=1(?:&|$)/.test(root.location.search || '') && document.getElementById('gf-preview-app')) return;
        /* เบราว์เซอร์อัตโนมัติ (navigator.webdriver) ข้ามล็อบบี้ เครื่องผู้ใช้จริงและ WebView ไม่ตั้งค่านี้ */
        var automated = !!(root.navigator && root.navigator.webdriver === true);
        var skip = root.NINO_INTRO_TEST ? false : automated;
        if (skip || reduced()) { done = true; go(false); return; }
        injectCss();
        build();
    }

    root.ninoLobby = { finished: function () { return done; }, skip: finish };

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
})(typeof window !== 'undefined' ? window : this);
