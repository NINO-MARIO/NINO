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
        function readState(dir) {
            var d = bookOk(dir), fallback = { page: 1, mode: 'grid', remember: true };
            if (!d) return fallback;
            try {
                var x = JSON.parse(String(F.read(d + 'reader-state.json') || '{}'));
                var mode = ['grid', 'single', 'continuous'].indexOf(x.mode) >= 0 ? x.mode : 'grid';
                var remember = x.remember !== false;
                var page = isInt(x.page) && x.page >= 1 && x.page <= MAX_PAGES ? x.page : 1;
                return { page: remember ? Math.min(page, Math.max(1, count(d) + 1)) : 1, mode: mode, remember: remember };
            } catch (_) { return fallback; }
        }
        function writeState(dir, value) {
            var d = bookOk(dir);
            if (!d) return fail('ไม่พบเล่มนี้ในห้องสมุด');
            value = value || {};
            var mode = ['grid', 'single', 'continuous'].indexOf(value.mode) >= 0 ? value.mode : 'grid';
            var remember = value.remember !== false;
            var page = isInt(value.page) && value.page >= 1 && value.page <= MAX_PAGES ? value.page : 1;
            var saved = { schema: 1, page: remember ? Math.min(page, Math.max(1, count(d) + 1)) : 1, mode: mode, remember: remember };
            var raw = JSON.stringify(saved);
            F.write(d + 'reader-state.json', raw);
            if (String(F.read(d + 'reader-state.json')) !== raw) return fail('บันทึกตำแหน่งอ่านไม่สำเร็จ อาจเพราะพื้นที่เก็บในเครื่องเต็ม');
            return { ok: true, state: saved };
        }
        return { MAX_PAGES: MAX_PAGES, PAGE_MAX: PAGE_MAX, bookOk: bookOk, pathOf: pathOf, count: count, read: read, write: write, add: add, readState: readState, writeState: writeState };
    }


    function esc(s) { return String(s == null ? '' : s).replace(/[&<>\"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

    function ui(F) {
        var S = api(F), dir = null, page = 1, mode = 'grid', remember = true, timer = null;
        function overlay() {
            var o = document.getElementById('nino-pages');
            if (o) o.remove();
            o = document.createElement('div'); o.id = 'nino-pages'; o.className = 'kp-over';
            o.addEventListener('click', click); o.addEventListener('input', input); o.addEventListener('focusout', blur, true); o.addEventListener('change', change); o.addEventListener('scroll', scroll, true);
            document.body.appendChild(o); return o;
        }
        function title() { return String(F.read(dir + 'Skill.md') || dir).split('\n')[0].replace(/^#\s*/, '').trim(); }
        function status(s, bad) {
            var e = document.getElementById('kp-status'); if (!e) return;
            e.textContent = s || ''; e.className = 'kp-status' + (bad ? ' is-error' : '');
        }
        function progress() { S.writeState(dir, { page: page, mode: mode, remember: remember }); }
        function save() {
            var o = document.getElementById('nino-pages'), good = true; if (!o) return true;
            o.querySelectorAll('.kp-ta[data-dirty="1"]').forEach(function (t) {
                var r = S.write(dir, Number(t.dataset.n), t.value);
                if (!r.ok) { status(r.error, true); good = false; } else t.dataset.dirty = '0';
            });
            return good;
        }
        function excerpt(t) { return String(t || '').replace(/\s+/g, ' ').trim().slice(0, 110) || 'ยังไม่มีข้อความในหน้านี้'; }
        function editor(n, c) {
            if (n > c) return '<section class="kp-page kp-empty-page"><div class="kp-kicker">PAGE ' + n + '</div><div class="kp-empty"><b>พร้อมเพิ่มหน้าใหม่</b><button class="kp-primary" data-act="add">＋ สร้างหน้า ' + n + '</button></div></section>';
            var r = S.read(dir, n);
            return '<section class="kp-page"><div class="kp-kicker"><span>READING PAGE</span><span>' + n + ' / ' + c + '</span></div><textarea class="kp-ta" data-n="' + n + '" data-dirty="0" spellcheck="false" aria-label="เนื้อหาหน้า ' + n + '">' + esc(r.text) + '</textarea><div class="kp-page-foot">บันทึกอัตโนมัติ · ' + r.text.length + ' ตัวอักษร</div></section>';
        }
        function content(c) {
            if (mode === 'grid') {
                var h = '<div class="kp-grid">';
                for (var n = 1; n <= c; n++) {
                    var t = S.read(dir, n).text, head = String(t).split('\n').filter(Boolean)[0] || ('หน้า ' + n);
                    h += '<button class="kp-card" data-page="' + n + '"><small>PAGE ' + String(n).padStart(2, '0') + '</small><b>' + esc(head.replace(/^#+\s*/, '').slice(0, 55)) + '</b><span>' + esc(excerpt(t)) + '</span></button>';
                }
                if (c < MAX_PAGES) h += '<button class="kp-card kp-card-add" data-act="add"><b>＋</b><span>สร้างหน้าใหม่</span></button>';
                return h + '</div>' + (!c ? '<div class="kp-empty"><b>เล่มนี้ยังไม่มีหน้า</b><button class="kp-primary" data-act="add">สร้างหน้าแรก</button></div>' : '');
            }
            if (mode === 'continuous') {
                var all = '<div class="kp-continuous">';
                if (!c) all += editor(1, 0);
                else {
                    for (var i = 1; i <= c; i++) all += editor(i, c);
                    if (c < MAX_PAGES) all += editor(c + 1, c);
                }
                return all + '</div>';
            }
            return '<div class="kp-single"><button class="kp-nav" data-act="prev"' + (page <= 1 ? ' disabled' : '') + '>‹</button>' + editor(page, c) + '<button class="kp-nav" data-act="next"' + (page >= Math.min(c + 1, MAX_PAGES) ? ' disabled' : '') + '>›</button></div>';
        }
        function render() {
            var o = overlay(), c = S.count(dir), pct = c ? Math.round(Math.min(page, c) / c * 100) : 0;
            var modes = [['grid', '▦', 'Grid'], ['single', '▣', 'Single'], ['continuous', '≋', 'Continuous']];
            var buttons = modes.map(function (m) { return '<button class="kp-mode' + (mode === m[0] ? ' active' : '') + '" data-mode="' + m[0] + '" aria-pressed="' + (mode === m[0]) + '">' + m[1] + ' ' + m[2] + '</button>'; }).join('');
            o.innerHTML = '<main class="kp-shell" role="dialog" aria-modal="true"><header class="kp-head"><div><small>NINO KNOWLEDGE ARCHIVE</small><h1 class="kp-title">' + esc(title()) + '</h1><div class="kp-meta">' + c + ' หน้า · หน้า ' + Math.min(page, c + 1) + ' · ' + pct + '%</div></div><button class="kp-close" data-act="close" aria-label="ปิด">×</button></header>' +
                '<div class="kp-progress"><i style="width:' + pct + '%"></i></div><div class="kp-toolbar"><div class="kp-modes">' + buttons + '</div><div class="kp-tools"><label><input type="checkbox" data-act="remember"' + (remember ? ' checked' : '') + '> จำตำแหน่งอ่าน</label><button data-act="clear" class="kp-link">ล้างตำแหน่ง</button></div></div>' +
                '<div class="kp-content" id="kp-content">' + content(c) + '</div><footer class="kp-footer"><span id="kp-status" class="kp-status">เก็บในห้องสมุดของเครื่องนี้</span><div><button class="kp-link" data-act="toc">สารบัญ</button><button class="kp-primary" data-act="' + (mode === 'grid' ? 'read' : 'next') + '">' + (mode === 'grid' ? 'อ่านต่อ →' : 'หน้าถัดไป →') + '</button></div></footer></main>';
            if (mode === 'continuous') { var current = o.querySelector('.kp-ta[data-n="' + page + '"]'); if (current) current.scrollIntoView({ block: 'start' }); }
        }
        function move(n) { if (!save()) return; page = Math.max(1, Math.min(n, Math.min(S.count(dir) + 1, MAX_PAGES))); progress(); render(); }
        function add() {
            if (!save()) return;
            var r = S.add(dir); if (!r.ok) return status(r.error, true);
            page = r.n; mode = 'single'; progress(); render(); status('สร้างหน้า ' + r.n + ' แล้ว');
        }
        function click(e) {
            var m = e.target.closest('[data-mode]'); if (m) { if (save()) { mode = m.dataset.mode; progress(); render(); } return; }
            var card = e.target.closest('[data-page]'); if (card) { page = Number(card.dataset.page); mode = 'single'; progress(); render(); return; }
            var a = e.target.closest('[data-act]'); if (!a || a.disabled) return;
            switch (a.dataset.act) {
                case 'close': save(); progress(); document.getElementById('nino-pages').remove(); document.removeEventListener('keydown', key); break;
                case 'add': add(); break;
                case 'prev': move(page - 1); break;
                case 'next': move(page >= S.count(dir) + 1 ? 1 : page + 1); break;
                case 'toc': if (save()) { mode = 'grid'; progress(); render(); } break;
                case 'read': mode = 'single'; page = Math.min(page, S.count(dir) + 1); progress(); render(); break;
                case 'clear': page = 1; progress(); render(); status('ล้างตำแหน่งอ่านแล้ว'); break;
            }
        }
        function input(e) {
            var t = e.target.closest && e.target.closest('.kp-ta'); if (!t) return;
            t.dataset.dirty = '1'; clearTimeout(timer); timer = setTimeout(function () { if (save()) status('บันทึกแล้ว'); }, 600);
        }
        function blur(e) { if (e.target && e.target.classList && e.target.classList.contains('kp-ta')) save(); }
        function scroll(e) {
            if (mode !== 'continuous' || !e.target || e.target.id !== 'kp-content') return;
            var sections = e.target.querySelectorAll('[data-n]'), best = page, distance = Infinity;
            sections.forEach(function (ta) { var d = Math.abs(ta.getBoundingClientRect().top - 110); if (d < distance) { distance = d; best = Number(ta.dataset.n); } });
            if (best !== page) { page = best; clearTimeout(timer); timer = setTimeout(progress, 650); }
        }
        function key(e) {
            if (!document.getElementById('nino-pages')) { document.removeEventListener('keydown', key); return; }
            if (e.key === 'Escape') { save(); progress(); document.getElementById('nino-pages').remove(); document.removeEventListener('keydown', key); }
            if (e.target && /^(TEXTAREA|INPUT)$/.test(e.target.tagName)) return;
            if (mode === 'single' && e.key === 'ArrowLeft') move(page - 1);
            if (mode === 'single' && e.key === 'ArrowRight') move(page + 1);
        }
        function change(e) {
            if (e.target && e.target.matches('input[data-act="remember"]')) { remember = e.target.checked; progress(); status(remember ? 'เปิดการจำตำแหน่งอ่าน' : 'ปิดการจำตำแหน่งอ่าน'); }
        }
        function open(bookDir) {
            if (!S.bookOk(bookDir)) return;
            dir = S.bookOk(bookDir); var saved = S.readState(dir);
            page = saved.remember ? saved.page : 1; mode = saved.mode; remember = saved.remember;
            render(); document.addEventListener('keydown', key);
        }
        return { open: open };
    }
    var view = null;
    function F() { return window.ninoLib && window.ninoLib.fs; }
    var api_ = { api: api, MAX_PAGES: MAX_PAGES, PAGE_MAX: PAGE_MAX };
    api_.store = function () { return api(F()); };
    api_.count = function (dir) { return F() ? api(F()).count(dir) : 0; };
    api_.getState = function (dir) { return F() ? api(F()).readState(dir) : { page: 1, mode: 'grid', remember: true }; };
    api_.open = function (dir) { if (typeof document !== 'undefined' && F()) { if (!view) view = ui(F()); view.open(dir); } };
    window.ninoPages = api_;
})();
