/* คลังความรู้ของแต่ละเล่มในห้องสมุด: หน้า 1–100 เก็บเป็นไฟล์ pages/001.md ... ในโฟลเดอร์เล่ม
   - หน้าเรียงต่อเนื่องจาก 1 ไม่มีช่องว่าง (สร้างหน้าใหม่ได้เฉพาะหน้าถัดจากหน้าสุดท้าย)
   - เก็บผ่าน ninoLib.fs เท่านั้น ลบเล่มแล้วหน้าก็หายไปพร้อมเล่ม
   - ทุกการเขียนอ่านกลับมาตรวจ เพราะ ninoLib.save() ดัก error ของ localStorage แบบเงียบ
   - ตรรกะเก็บข้อมูลอยู่ใน api(F) ทดสอบได้ใน node โดยไม่ต้องมีเบราว์เซอร์ */
(function () {
    'use strict';
    var MAX_PAGES = 100;
    var PAGE_MAX = 6000;
    var BOOK_RE = /^skills\/[^\/]+\/[^\/]+\/[^\/]+\/$/;

    function api(F) {
        function fail(error) { return { ok: false, error: error }; }
        function isInt(n) { return typeof n === 'number' && isFinite(n) && Math.floor(n) === n; }
        function bookOk(dir) {
            var d = String(dir || '');
            if (d && d.charAt(d.length - 1) !== '/') d += '/';
            if (!BOOK_RE.test(d) || !F || F.read(d + 'Skill.md') == null) return null;
            return d;
        }
        function pathOf(d, n) { return d + 'pages/' + String(n).padStart(3, '0') + '.md'; }
        function count(dir) {
            var d = bookOk(dir); if (!d) return 0;
            var n = 0;
            while (n < MAX_PAGES && F.read(pathOf(d, n + 1)) != null) n++;
            return n;
        }
        function read(dir, n) {
            var d = bookOk(dir);
            if (!d) return fail('ไม่พบเล่มนี้ในห้องสมุด');
            if (!isInt(n) || n < 1 || n > MAX_PAGES) return fail('หน้าต้องเป็นตัวเลข 1–' + MAX_PAGES);
            var t = F.read(pathOf(d, n));
            return { ok: true, n: n, exists: t != null, text: t == null ? '' : String(t) };
        }
        function write(dir, n, text) {
            var d = bookOk(dir);
            if (!d) return fail('ไม่พบเล่มนี้ในห้องสมุด');
            var c = count(d);
            if (!isInt(n) || n < 1 || n > c + 1 || n > MAX_PAGES) return fail('เขียนได้เฉพาะหน้า 1–' + Math.min(c + 1, MAX_PAGES) + ' (หน้าใหม่ต้องสร้างทีละหน้า)');
            if (typeof text !== 'string') return fail('เนื้อหาต้องเป็นข้อความ');
            if (text.length > PAGE_MAX) return fail('หน้านี้ยาวเกิน ' + PAGE_MAX + ' ตัวอักษร');
            var p = pathOf(d, n);
            F.write(p, text);
            if (F.read(p) !== text) return fail('บันทึกไม่สำเร็จ อาจเพราะพื้นที่เก็บในเครื่องเต็ม');
            return { ok: true, n: n, count: count(d) };
        }
        function add(dir) {
            var d = bookOk(dir);
            if (!d) return fail('ไม่พบเล่มนี้ในห้องสมุด');
            var c = count(d);
            if (c >= MAX_PAGES) return fail('คลังความรู้เต็มแล้ว ' + MAX_PAGES + ' หน้า');
            return write(d, c + 1, '');
        }
        return { MAX_PAGES: MAX_PAGES, PAGE_MAX: PAGE_MAX, bookOk: bookOk, pathOf: pathOf, count: count, read: read, write: write, add: add };
    }

    /* ---------- หน้าจอ: หนังสือกางสองหน้า ---------- */
    var CSS = '.kp-over{position:fixed;inset:0;z-index:2147483200;background:#120E18;display:flex;align-items:center;justify-content:center;padding:10px;box-sizing:border-box}' +
        '.kp-book{width:100%;max-width:760px;max-height:100%;display:flex;flex-direction:column;gap:8px;color:#E9E2EE;font:13px/1.5 system-ui,sans-serif}' +
        '.kp-head{display:flex;align-items:center;justify-content:space-between;gap:8px}' +
        '.kp-title{font-weight:700;font-size:15px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
        '.kp-meta{color:#A79BB3;font-size:12px}' +
        '.kp-btn{background:#272030;color:#E9E2EE;border:1px solid #3A3145;border-radius:8px;padding:6px 10px;cursor:pointer;font:inherit}' +
        '.kp-btn:hover{border-color:#F28AB2}' +
        '.kp-spread{position:relative;display:grid;grid-template-columns:1fr 1fr;gap:6px;padding:0 28px;box-sizing:border-box;isolation:isolate}' +
        '.kp-sheet{position:relative;background:#F5EEDF;color:#2A2230;border-radius:4px 10px 10px 4px;padding:10px 12px 12px;min-height:58vh;box-shadow:0 6px 18px rgba(0,0,0,.45);display:flex;flex-direction:column;min-width:0}' +
        '.kp-sheet.kp-r{border-radius:10px 4px 4px 10px;background:#FBF6EA}' +
        '.kp-pno{font-size:11px;color:#7A6E86;margin-bottom:4px;text-align:center}' +
        '.kp-ta{flex:1;width:100%;min-height:44vh;border:0;background:transparent;color:inherit;font:13px/1.6 system-ui,sans-serif;resize:none;outline:none;box-sizing:border-box}' +
        '.kp-empty{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;color:#7A6E86;font-size:12px;text-align:center}' +
        '.kp-new{background:#2A2230;color:#F5EEDF;border:0;border-radius:8px;padding:8px 12px;cursor:pointer;font:inherit}' +
        '.kp-arrow{position:absolute;top:calc(50% - 36px);width:24px;height:72px;border:1px solid #3A3145;border-radius:10px;background:#272030;color:#F28AB2;font-size:22px;line-height:1;cursor:pointer;z-index:5;padding:0}' +
        '.kp-arrow.l{left:2px}.kp-arrow.r{right:2px}' +
        '.kp-arrow:disabled{opacity:.25;cursor:default}' +
        '.kp-arrow:not(:disabled):hover{border-color:#F28AB2}' +
        '.kp-status{min-height:16px;font-size:12px;color:#A79BB3}' +
        '.kp-status.err{color:#F26D78}' +
        '@keyframes kp-turn{0%{transform:scaleX(1);opacity:1}45%{transform:scaleX(.94);opacity:.6}100%{transform:scaleX(1);opacity:1}}' +
        '@keyframes kp-turnb{0%{transform:scaleX(1);opacity:1}45%{transform:scaleX(.94);opacity:.6}100%{transform:scaleX(1);opacity:1}}' +
        '.kp-spread.kp-next{animation:kp-turn .42s ease-in-out}' +
        '.kp-spread.kp-prev{animation:kp-turnb .42s ease-in-out}' +
        '@media (prefers-reduced-motion:reduce){.kp-spread.kp-next,.kp-spread.kp-prev{animation:none}}';

    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

    function ui(F) {
        var S = api(F);
        var dir = null, s = 1, dirty = false, timer = null;

        function injectCss() {
            if (document.getElementById('kp-css')) return;
            var st = document.createElement('style');
            st.id = 'kp-css';
            st.textContent = CSS;
            document.head.appendChild(st);
        }
        function overlay() {
            var o = document.getElementById('nino-pages');
            if (o) o.remove();
            o = document.createElement('div');
            o.id = 'nino-pages';
            o.className = 'kp-over';
            o.addEventListener('click', onClick);
            document.body.appendChild(o);
            return o;
        }
        function status(msg, bad) {
            var el = document.getElementById('kp-status');
            if (!el) return;
            el.textContent = msg || '';
            el.className = 'kp-status' + (bad ? ' err' : '');
            clearTimeout(timer);
            if (msg && !bad) timer = setTimeout(function () { if (el.textContent === msg) el.textContent = ''; }, 2000);
        }
        function saveCurrent() {
            var ta = document.querySelectorAll('#nino-pages .kp-ta');
            var ok = true;
            ta.forEach(function (t) {
                if (!dirty || t.getAttribute('data-dirty') !== '1') return;
                var n = Number(t.getAttribute('data-n'));
                var r = S.write(dir, n, t.value);
                if (!r.ok) { status(r.error, true); ok = false; } else t.setAttribute('data-dirty', '0');
            });
            if (ok) { dirty = false; if (ta.length) status('บันทึกแล้ว'); }
            return ok;
        }
        function sheet(n, c, right) {
            var cls = 'kp-sheet' + (right ? ' kp-r' : '');
            if (n > MAX_PAGES) return '<div class="' + cls + '"><div class="kp-empty">คลังเต็มแล้ว</div></div>';
            var r = S.read(dir, n);
            var head = '<div class="kp-pno">หน้า ' + n + ' / ' + MAX_PAGES + '</div>';
            if (r.exists) {
                return '<div class="' + cls + '">' + head +
                    '<textarea class="kp-ta" data-n="' + n + '" data-dirty="0" aria-label="เนื้อหาหน้า ' + n + '" spellcheck="false">' + esc(r.text) + '</textarea></div>';
            }
            if (n === c + 1) {
                return '<div class="' + cls + '">' + head + '<div class="kp-empty"><div>หน้านี้ยังว่าง</div><button type="button" class="kp-new" data-act="add">+ สร้างหน้า ' + n + '</button></div></div>';
            }
            return '<div class="' + cls + '">' + head + '<div class="kp-empty">ยังไม่มีหน้านี้</div></div>';
        }
        function render(turn) {
            var o = overlay();
            var c = S.count(dir);
            var name = dir.split('/').filter(Boolean).pop();
            var leftN = s, rightN = s + 1;
            var canPrev = s > 1;
            var canNext = s + 2 <= Math.min(c + 1, MAX_PAGES);
            o.innerHTML = '<div class="kp-book" role="dialog" aria-label="คลังความรู้ ' + esc(name) + '">' +
                '<div class="kp-head"><div><div class="kp-title">คลังความรู้ · ' + esc(name) + '</div><div class="kp-meta">' + c + ' หน้า · ดูหน้า ' + leftN + '–' + rightN + ' · กดลูกศรเพื่อพลิก</div></div>' +
                '<button type="button" class="kp-btn" data-act="close">ปิด</button></div>' +
                '<div class="kp-spread' + (turn ? ' ' + turn : '') + '" id="kp-spread">' +
                '<button type="button" class="kp-arrow l" data-act="prev" aria-label="หน้าก่อนหน้า"' + (canPrev ? '' : ' disabled') + '>‹</button>' +
                sheet(leftN, c, false) + sheet(rightN, c, true) +
                '<button type="button" class="kp-arrow r" data-act="next" aria-label="หน้าถัดไป"' + (canNext ? '' : ' disabled') + '>›</button>' +
                '</div>' +
                '<div id="kp-status" class="kp-status" role="status" aria-live="polite"></div></div>';
            var ta = o.querySelectorAll('.kp-ta');
            ta.forEach(function (t) {
                t.addEventListener('input', function () { t.setAttribute('data-dirty', '1'); dirty = true; });
                t.addEventListener('blur', function () { saveCurrent(); });
            });
        }
        function flip(to, turn) {
            if (!saveCurrent()) return;
            s = to;
            render(turn);
        }

        function onClick(e) {
            var a = e.target.closest('[data-act]');
            if (!a || a.disabled) return;
            var act = a.getAttribute('data-act');
            if (act === 'close') return close();
            if (act === 'prev') return flip(Math.max(1, s - 2), 'kp-prev');
            if (act === 'next') return flip(s + 2, 'kp-next');
            if (act === 'add') {
                var r = S.add(dir);
                if (!r.ok) return status(r.error, true);
                render('');
                status('สร้างหน้า ' + r.count + ' แล้ว');
            }
        }
        function onKey(e) {
            if (!document.getElementById('nino-pages')) { document.removeEventListener('keydown', onKey); return; }
            if (e.key === 'Escape') return close();
            if (e.target && e.target.tagName === 'TEXTAREA') return;
            if (e.key === 'ArrowLeft') { var p = document.querySelector('#nino-pages [data-act="prev"]'); if (p && !p.disabled) flip(Math.max(1, s - 2), 'kp-prev'); }
            if (e.key === 'ArrowRight') { var q = document.querySelector('#nino-pages [data-act="next"]'); if (q && !q.disabled) flip(s + 2, 'kp-next'); }
        }
        function close() {
            saveCurrent();
            var o = document.getElementById('nino-pages');
            if (o) o.remove();
            document.removeEventListener('keydown', onKey);
        }
        function open(bookDir) {
            if (!S.bookOk(bookDir)) return;
            injectCss();
            dir = S.bookOk(bookDir);
            s = 1; dirty = false;
            render('');
            document.addEventListener('keydown', onKey);
        }
        return { open: open, close: close };
    }

    var view = null;
    function F() { return window.ninoLib && window.ninoLib.fs; }
    var api_ = { api: api, MAX_PAGES: MAX_PAGES, PAGE_MAX: PAGE_MAX };
    api_.store = function () { return api(F()); };
    api_.count = function (dir) { return F() ? api(F()).count(dir) : 0; };
    api_.open = function (dir) {
        if (typeof document === 'undefined' || !F()) return;
        if (!view) view = ui(F());
        view.open(dir);
    };
    api_.close = function () { if (view) view.close(); };
    window.ninoPages = api_;
})();
