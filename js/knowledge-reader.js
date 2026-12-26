/* NINO Library Reader extension.
   Extends the existing knowledge-page store without modifying its trusted implementation.
   Per-book reader preferences live beside pages as reader-state.json. */
(function () {
    'use strict';
    var base = window.ninoPages;
    var F = window.ninoLib && window.ninoLib.fs;
    if (!base || !F || typeof base.store !== 'function') return;

    var MODES = ['grid', 'single', 'continuous'];
    var MAX_PAGES = base.MAX_PAGES || 100;
    var view = null;

    function validDir(dir) {
        try { return base.store().bookOk(dir); } catch (_) { return null; }
    }
    function readState(dir) {
        var d = validDir(dir), fallback = { page: 1, mode: 'grid', remember: true, spacing: 'comfortable', columns: 1, maxWidth: 'full', liked: false, lastReadAt: null };
        if (!d) return fallback;
        try {
            var raw = F.read(d + 'reader-state.json');
            if (raw == null) return fallback;
            var x = JSON.parse(String(raw));
            var mode = MODES.indexOf(x.mode) >= 0 ? x.mode : 'grid';
            var remember = x.remember !== false;
            var spacing = x.spacing === 'compact' ? 'compact' : 'comfortable';
            var columns = x.columns === 2 ? 2 : 1;
            var widths = ['full', '1280', '960', '720', '480'];
            var maxWidth = widths.indexOf(String(x.maxWidth)) >= 0 ? String(x.maxWidth) : 'full';
            var page = Number.isInteger(x.page) && x.page >= 1 && x.page <= MAX_PAGES ? x.page : 1;
            var liked = x.liked === true;
            var lastReadAt = typeof x.lastReadAt === 'string' && Number.isFinite(Date.parse(x.lastReadAt)) ? x.lastReadAt : null;
            return { page: remember ? Math.min(page, Math.max(1, base.count(d) + 1)) : 1, mode: mode, remember: remember, spacing: spacing, columns: columns, maxWidth: maxWidth, liked: liked, lastReadAt: lastReadAt };
        } catch (_) { return fallback; }
    }
    function writeState(dir, value) {
        var d = validDir(dir);
        if (!d) return { ok: false, error: 'ไม่พบเล่มนี้ในห้องสมุด' };
        value = value || {};
        var prior = readState(d);
        var mode = MODES.indexOf(value.mode) >= 0 ? value.mode : 'grid';
        var remember = value.remember !== false;
        var spacing = value.spacing === 'compact' ? 'compact' : 'comfortable';
        var columns = value.columns === 2 ? 2 : 1;
        var widths = ['full', '1280', '960', '720', '480'];
        var maxWidth = widths.indexOf(String(value.maxWidth)) >= 0 ? String(value.maxWidth) : 'full';
        var page = Number.isInteger(value.page) && value.page >= 1 && value.page <= MAX_PAGES ? value.page : 1;
        var liked = typeof value.liked === 'boolean' ? value.liked : prior.liked;
        var lastReadAt = value.lastReadAt === null ? null : (typeof value.lastReadAt === 'string' && Number.isFinite(Date.parse(value.lastReadAt)) ? value.lastReadAt : prior.lastReadAt);
        var saved = { schema: 3, page: remember ? Math.min(page, Math.max(1, base.count(d) + 1)) : 1, mode: mode, remember: remember, spacing: spacing, columns: columns, maxWidth: maxWidth, liked: liked, lastReadAt: lastReadAt };
        var raw = JSON.stringify(saved);
        try {
            F.write(d + 'reader-state.json', raw);
            if (String(F.read(d + 'reader-state.json')) !== raw) return { ok: false, error: 'บันทึกตำแหน่งอ่านไม่สำเร็จ อาจเพราะพื้นที่เก็บในเครื่องเต็ม' };
            return { ok: true, state: saved };
        } catch (_) {
            return { ok: false, error: 'บันทึกตำแหน่งอ่านไม่สำเร็จ' };
        }
    }
    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>\"]/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
        });
    }

    function ui() {
        var S = base.store(), dir = null, page = 1, mode = 'grid', remember = true, spacing = 'comfortable', columns = 1, maxWidth = 'full', liked = false, lastReadAt = null, detailsOpen = false, timer = null;
        function overlay() {
            var o = document.getElementById('nino-pages');
            if (o) o.remove();
            o = document.createElement('div');
            o.id = 'nino-pages'; o.className = 'kp-reader-over';
            o.addEventListener('click', click);
            o.addEventListener('input', input);
            o.addEventListener('focusout', blur, true);
            o.addEventListener('change', change);
            o.addEventListener('scroll', scroll, true);
            document.body.appendChild(o);
            return o;
        }
        function title() {
            var raw = String(F.read(dir + 'Skill.md') || dir).split('\n')[0];
            return raw.replace(/^#\s*/, '').trim();
        }
        function status(s, bad) {
            var e = document.getElementById('kp-status');
            if (!e) return;
            e.textContent = s || '';
            e.className = 'kp-status' + (bad ? ' is-error' : '');
        }
        function saveProgress() {
            lastReadAt = new Date().toISOString();
            var r = writeState(dir, { page: page, mode: mode, remember: remember, spacing: spacing, columns: columns, maxWidth: maxWidth, liked: liked, lastReadAt: lastReadAt });
            if (!r.ok) status(r.error, true);
            return r.ok;
        }
        function save() {
            var o = document.getElementById('nino-pages'), good = true;
            if (!o) return true;
            o.querySelectorAll('.kp-ta[data-dirty="1"]').forEach(function (t) {
                var r = S.write(dir, Number(t.dataset.n), t.value);
                if (!r.ok) { status(r.error, true); good = false; }
                else t.dataset.dirty = '0';
            });
            return good;
        }
        function excerpt(t) {
            return String(t || '').replace(/\s+/g, ' ').trim().slice(0, 110) || 'ยังไม่มีข้อความในหน้านี้';
        }
        function editor(n, c) {
            if (n > c) {
                return '<section class="kp-page kp-empty-page"><div class="kp-kicker">PAGE ' + n +
                    '</div><div class="kp-empty"><b>พร้อมเพิ่มหน้าใหม่</b><button class="kp-primary" data-act="add">＋ สร้างหน้า ' + n + '</button></div></section>';
            }
            var r = S.read(dir, n);
            return '<section class="kp-page"><div class="kp-kicker"><span>READING PAGE</span><span>' + n + ' / ' + c +
                '</span></div><textarea class="kp-ta" data-n="' + n + '" data-dirty="0" spellcheck="false" aria-label="เนื้อหาหน้า ' + n +
                '">' + esc(r.text) + '</textarea><div class="kp-page-foot">บันทึกอัตโนมัติ · ' + r.text.length + ' ตัวอักษร</div></section>';
        }
        function content(c) {
            if (mode === 'grid') {
                var h = '<div class="kp-grid">';
                for (var n = 1; n <= c; n++) {
                    var t = S.read(dir, n).text;
                    var head = String(t).split('\n').filter(Boolean)[0] || ('หน้า ' + n);
                    h += '<button class="kp-card" data-page="' + n + '"><small>PAGE ' + String(n).padStart(2, '0') +
                        '</small><b>' + esc(head.replace(/^#+\s*/, '').slice(0, 55)) + '</b><span>' + esc(excerpt(t)) + '</span></button>';
                }
                if (c > 0 && c < MAX_PAGES) h += '<button class="kp-card kp-card-add" data-act="add"><b>＋</b><span>สร้างหน้าใหม่</span></button>';
                return h + '</div>' + (!c ? '<div class="kp-empty"><b>เล่มนี้ยังไม่มีหน้า</b><button class="kp-primary" data-act="add">สร้างหน้าแรก</button></div>' : '');
            }
            if (mode === 'continuous') {
                var all = '';
                if (!c) all += editor(1, 0);
                else {
                    for (var i = 1; i <= c; i++) all += editor(i, c);
                    if (c < MAX_PAGES) all += editor(c + 1, c);
                }
                return '<div class="kp-continuous kp-spacing-' + spacing + '">' + all + '</div>';
            }
            return '<div class="kp-single"><button class="kp-nav" data-act="prev"' + (page <= 1 ? ' disabled' : '') + '>‹</button>' +
                editor(page, c) + '<button class="kp-nav" data-act="next"' + (page >= Math.min(c + 1, MAX_PAGES) ? ' disabled' : '') + '>›</button></div>';
        }
        function render() {
            var o = overlay(), c = S.count(dir), pct = c ? Math.round(Math.min(page, c) / c * 100) : 0;
            var lastReadLabel = lastReadAt ? new Date(lastReadAt).toLocaleString('th-TH') : 'ยังไม่มีประวัติการอ่าน';
            var details = detailsOpen ? '<section class="kp-details" aria-label="รายละเอียดหนังสือ"><div class="kp-detail"><small>ตำแหน่งในห้องสมุด</small><b>' + esc(dir) + '</b></div><div class="kp-detail"><small>จำนวนหน้า</small><b>' + c + ' หน้า · อ่านอยู่หน้า ' + Math.min(page, c + 1) + '</b></div><div class="kp-detail"><small>อ่านล่าสุด</small><b>' + esc(lastReadLabel) + '</b></div><div class="kp-detail"><small>รายการส่วนตัว</small><b>' + (liked ? 'อยู่ในรายการถูกใจ' : 'ยังไม่ได้กดถูกใจ') + '</b></div></section>' : '';
            var modes = [['grid', '▦', 'Grid'], ['single', '▣', 'Single'], ['continuous', '≋', 'Continuous']];
            var buttons = modes.map(function (m) {
                return '<button class="kp-mode' + (mode === m[0] ? ' active' : '') + '" data-mode="' + m[0] +
                    '" aria-pressed="' + (mode === m[0]) + '">' + m[1] + ' ' + m[2] + '</button>';
            }).join('');
            var pathParts = dir.split('/').filter(Boolean);
            var tags = pathParts.slice(1, 3).map(function (part) { return '<span class="kp-tag">' + esc(part) + '</span>'; }).join('');
            var continuousSettings = mode === 'continuous'
                ? '<label class="kp-cont-settings">ระยะห่าง <select data-act="spacing"><option value="comfortable"' + (spacing === 'comfortable' ? ' selected' : '') + '>ปกติ</option><option value="compact"' + (spacing === 'compact' ? ' selected' : '') + '>กระชับ</option></select></label>'
                : '';
            var columnSettings = mode === 'continuous'
                ? '<label class="kp-cont-settings">คอลัมน์ <select data-act="columns"><option value="1"' + (columns === 1 ? ' selected' : '') + '>1 คอลัมน์</option><option value="2"' + (columns === 2 ? ' selected' : '') + '>2 คอลัมน์</option></select></label>'
                : '';
            var readingSettings = mode !== 'grid'
                ? columnSettings + '<label class="kp-cont-settings">ความกว้าง <select data-act="maxWidth"><option value="full"' + (maxWidth === 'full' ? ' selected' : '') + '>เต็มจอ</option><option value="1280"' + (maxWidth === '1280' ? ' selected' : '') + '>1280px</option><option value="960"' + (maxWidth === '960' ? ' selected' : '') + '>960px</option><option value="720"' + (maxWidth === '720' ? ' selected' : '') + '>720px</option><option value="480"' + (maxWidth === '480' ? ' selected' : '') + '>480px</option></select></label>'
                : '';
            o.innerHTML = '<main class="kp-shell" role="dialog" aria-modal="true"><header class="kp-head"><div><small>NINO KNOWLEDGE ARCHIVE</small><h1 class="kp-title">' +
                esc(title()) + '</h1><div class="kp-meta">' + c + ' หน้า · หน้า ' + Math.min(page, c + 1) + ' · ' + pct +
                '%</div><div class="kp-tags">' + tags + '</div></div><div class="kp-head-actions"><button class="kp-like' + (liked ? ' active' : '') + '" data-act="like" aria-pressed="' + liked + '">' + (liked ? '♥ ถูกใจแล้ว' : '♡ ถูกใจ') + '</button><button class="kp-more" data-act="details" aria-expanded="' + detailsOpen + '">รายละเอียดเพิ่มเติม</button><button class="kp-resume" data-act="resume">อ่านต่อ →</button><button class="kp-close" data-act="close" aria-label="ปิด">×</button></div></header>' + details +
                '<div class="kp-progress"><i style="width:' + pct + '%"></i></div><div class="kp-toolbar"><div class="kp-mode-block"><span class="kp-section-label">รูปแบบหน้า</span><div class="kp-modes">' + buttons +
                '</div></div><div class="kp-tools">' + readingSettings + continuousSettings + '<label><input type="checkbox" data-act="remember"' + (remember ? ' checked' : '') +
                '> จำตำแหน่งอ่าน</label><button data-act="clear" class="kp-link">ล้างตำแหน่ง</button></div></div>' +
                '<div class="kp-preview-label">ตัวอย่างหน้าและสื่อในเล่ม · เลื่อนเพื่ออ่านต่อ</div><div class="kp-content" id="kp-content" data-columns="' + columns + '" data-width="' + maxWidth + '">' + content(c) + '</div><footer class="kp-footer"><span id="kp-status" class="kp-status">เก็บในห้องสมุดของเครื่องนี้</span><div>' +
                '<button class="kp-link" data-act="toc">สารบัญ</button><button class="kp-primary" data-act="' + (mode === 'grid' ? 'read' : 'next') +
                '">' + (mode === 'grid' ? 'อ่านต่อ →' : 'หน้าถัดไป →') + '</button></div></footer></main>';
            if (mode === 'continuous') {
                var current = o.querySelector('.kp-ta[data-n="' + page + '"]');
                if (current) current.scrollIntoView({ block: 'start' });
            }
        }
        function move(n) {
            if (!save()) return;
            page = Math.max(1, Math.min(n, Math.min(S.count(dir) + 1, MAX_PAGES)));
            saveProgress(); render();
        }
        function add() {
            if (!save()) return;
            var r = S.add(dir);
            if (!r.ok) return status(r.error, true);
            page = r.n; mode = 'single'; saveProgress(); render(); status('สร้างหน้า ' + r.n + ' แล้ว');
        }
        function click(e) {
            var m = e.target.closest('[data-mode]');
            if (m) { if (save()) { mode = m.dataset.mode; saveProgress(); render(); } return; }
            var card = e.target.closest('[data-page]');
            if (card) { page = Number(card.dataset.page); mode = 'single'; saveProgress(); render(); return; }
            var a = e.target.closest('[data-act]');
            if (!a || a.disabled) return;
            switch (a.dataset.act) {
                case 'close': close(); break;
                case 'like': liked = !liked; saveProgress(); render(); status(liked ? 'เพิ่มเล่มนี้ในรายการถูกใจแล้ว' : 'นำเล่มนี้ออกจากรายการถูกใจแล้ว'); break;
                case 'details': detailsOpen = !detailsOpen; render(); break;
                case 'add': add(); break;
                case 'prev': move(page - 1); break;
                case 'next': move(page >= S.count(dir) + 1 ? 1 : page + 1); break;
                case 'toc': if (save()) { mode = 'grid'; saveProgress(); render(); } break;
                case 'read': mode = 'single'; page = Math.min(page, S.count(dir) + 1); saveProgress(); render(); break;
                case 'resume': mode = 'single'; page = Math.min(page, S.count(dir) + 1); saveProgress(); render(); break;
                case 'clear': page = 1; saveProgress(); render(); status('ล้างตำแหน่งอ่านแล้ว'); break;
            }
        }
        function input(e) {
            var t = e.target.closest && e.target.closest('.kp-ta');
            if (!t) return;
            t.dataset.dirty = '1';
            clearTimeout(timer);
            timer = setTimeout(function () { if (save()) status('บันทึกแล้ว'); }, 600);
        }
        function blur(e) {
            if (e.target && e.target.classList && e.target.classList.contains('kp-ta')) save();
        }
        function scroll(e) {
            if (mode !== 'continuous' || !e.target || e.target.id !== 'kp-content') return;
            var fields = e.target.querySelectorAll('.kp-ta[data-n]'), best = page, distance = Infinity;
            fields.forEach(function (field) {
                var d = Math.abs(field.getBoundingClientRect().top - 110);
                if (d < distance) { distance = d; best = Number(field.dataset.n); }
            });
            if (best !== page) { page = best; clearTimeout(timer); timer = setTimeout(saveProgress, 650); }
        }
        function change(e) {
            if (e.target && e.target.matches('input[data-act="remember"]')) {
                remember = e.target.checked; saveProgress();
                status(remember ? 'เปิดการจำตำแหน่งอ่าน' : 'ปิดการจำตำแหน่งอ่าน');
            } else if (e.target && e.target.matches('select[data-act="spacing"]')) {
                spacing = e.target.value === 'compact' ? 'compact' : 'comfortable'; saveProgress(); render();
                status(spacing === 'compact' ? 'ใช้ระยะห่างแบบกระชับ' : 'ใช้ระยะห่างแบบปกติ');
            } else if (e.target && e.target.matches('select[data-act="columns"]')) {
                columns = e.target.value === '2' ? 2 : 1; saveProgress(); render(); status('ปรับเป็น ' + columns + ' คอลัมน์แล้ว');
            } else if (e.target && e.target.matches('select[data-act="maxWidth"]')) {
                maxWidth = ['full', '1280', '960', '720', '480'].indexOf(e.target.value) >= 0 ? e.target.value : 'full';
                saveProgress(); render(); status(maxWidth === 'full' ? 'ใช้ความกว้างเต็มจอ' : 'จำกัดความกว้าง ' + maxWidth + 'px');
            }
        }
        function key(e) {
            if (!document.getElementById('nino-pages')) { document.removeEventListener('keydown', key); return; }
            if (e.key === 'Escape') { close(); return; }
            if (e.target && /^(TEXTAREA|INPUT)$/.test(e.target.tagName)) return;
            if (mode === 'single' && e.key === 'ArrowLeft') move(page - 1);
            if (mode === 'single' && e.key === 'ArrowRight') move(page + 1);
        }
        function close() {
            save(); saveProgress();
            var o = document.getElementById('nino-pages');
            if (o) o.remove();
            document.removeEventListener('keydown', key);
            clearTimeout(timer);
        }
        function open(bookDir) {
            if (!S.bookOk(bookDir)) return;
            dir = S.bookOk(bookDir);
            var saved = readState(dir);
            page = saved.remember ? saved.page : 1;
            mode = saved.mode; remember = saved.remember; spacing = saved.spacing; columns = saved.columns || 1; maxWidth = saved.maxWidth || 'full';
            liked = saved.liked === true; lastReadAt = saved.lastReadAt || null; detailsOpen = false;
            render(); saveProgress(); document.addEventListener('keydown', key);
        }
        return { open: open, close: close };
    }

    // Add a distinct reader entry point; preserve the original ninoPages.open/close API.
    base.getState = readState;
    base.saveState = writeState;
    base.openReader = function (dir) {
        if (typeof document === 'undefined' || !F) return;
        if (!view) view = ui();
        view.open(dir);
    };
    base.closeReader = function () { if (view) view.close(); };

    // Add the Reader as a sibling control; do not replace the existing two-page button/API.
    function decorateBook(dir) {
        if (typeof document === 'undefined') return;
        var box = document.getElementById('nino-shelf-book');
        if (!box) return;
        var sub = box.querySelector('.sh-sub');
        dir = String(dir || (sub && sub.textContent) || '').trim();
        if (!/^skills\/[^/]+\/[^/]+\/[^/]+\/?$/.test(dir)) return;
        if (dir.charAt(dir.length - 1) !== '/') dir += '/';
        var legacy = box.querySelector('#sh-kp');
        var foot = box.querySelector('.sh-foot');
        if (!legacy || !foot) return;
        var button = box.querySelector('#sh-reader');
        if (!button) {
            button = document.createElement('button');
            button.type = 'button';
            button.id = 'sh-reader';
            button.className = legacy.className;
            button.textContent = 'Reader ใหม่';
            button.setAttribute('aria-label', 'เปิด Reader รูปแบบใหม่');
            legacy.insertAdjacentElement('afterend', button);
        }
        button.onclick = function () { base.openReader(dir); };
    }
    // Shelf calls this hook after rendering, so Reader integration works regardless of script load order.
    base.decorateShelfBook = decorateBook;

    if (window.ninoShelf && typeof window.ninoShelf.openBook === 'function') {
        var originalOpenBook = window.ninoShelf.openBook;
        window.ninoShelf.openBook = function (dir, focus) {
            var result = originalOpenBook.apply(this, arguments);
            decorateBook(dir);
            return result;
        };
    }
})();
