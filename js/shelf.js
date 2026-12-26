/* Library as shelves: categories are walls, shelves are planks, books stand with their notebooks beside them.
   Opening a book shows the skill page on the left, the notebook on the right, and the exam below. */
(function () {
    'use strict';
    var L = function () { return window.ninoLib && window.ninoLib.fs; };
    var LEARN = function () { return window.ninoLearn; };
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    var SPINE = ['#F28AB2', '#7FE7FF', '#8FD3B0', '#F2C275', '#C9A8F5', '#F26D78', '#79C0FF', '#E9E2EE'];
    function hash(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }
    function msg(t) { if (typeof toast === 'function') toast(t); }

    function catalog() {
        var F = L(), out = [];
        if (!F) return out;
        F.keys().forEach(function (k) {
            var m = /^skills\/([^\/]+)\/([^\/]+)\/([^\/]+)\/Skill\.md$/.exec(k);
            if (!m) return;
            var text = F.read(k) || '', lines = text.split('\n');
            var dir = 'skills/' + m[1] + '/' + m[2] + '/' + m[3] + '/';
            out.push({
                cat: m[1], shelf: m[2], name: m[3], dir: dir,
                title: (lines[0] || m[3]).replace(/^#\s*/, ''),
                desc: (lines[1] || '').replace(/\[ฉบับร่าง.*$/, '').trim(),
                exam: LEARN() ? LEARN().readExam(dir) : null,
                draft: text.indexOf('ฉบับร่างจากห้องเรียน') >= 0
            });
        });
        return out;
    }
    function wallName(cat) {
        var t = (L() && L().read('skills/' + cat + '/_title.md')) || '';
        return t.split('\n')[0].replace(/^#\s*/, '') || cat;
    }

    /* Overlay shell */
    function overlay(id) {
        var o = document.getElementById(id);
        if (o) o.remove();
        o = document.createElement('div');
        o.id = id;
        o.className = 'sh-over';
        document.body.appendChild(o);
        return o;
    }
    function close() { var o = document.getElementById('nino-shelf'); if (o) o.remove(); closeBook(); }
    function closeBook() { var b = document.getElementById('nino-shelf-book'); if (b) b.remove(); }

    function verdictTag(ex) {
        if (!ex) return '<span class="sh-tag none">ยังไม่สอบ</span>';
        var map = { pass: ['ผ่าน', '#8FD3B0'], partial: ['บางส่วน', '#F2C275'], fail: ['ไม่ผ่าน', '#F26D78'] }[ex.verdict] || ['?', '#A79BB3'];
        return '<span class="sh-tag" style="color:' + map[1] + ';border-color:' + map[1] + '">' + map[0] + ' ' + (ex.score || 0) + '%</span>';
    }

    function open() {
        var o = overlay('nino-shelf');
        var books = catalog();
        var cats = {};
        books.forEach(function (b) { (cats[b.cat] = cats[b.cat] || []).push(b); });
        var order = Object.keys(cats).sort();
        var head = '<header class="sh-head"><div class="sh-title"><span class="sh-logo">' + (LEARN() ? LEARN().sprite(LEARN().BOOK, '#F28AB2', 22) : '') + '</span><div><div class="sh-h1">ห้องสมุด NINO</div><div class="sh-sub">' + books.length + ' เล่ม · ' + order.length + ' หมวด · ' + books.filter(function (b) { return b.exam; }).length + ' เล่มผ่านการสอบ</div></div></div>' +
            '<div class="sh-tools"><input id="sh-q" class="sh-q" type="search" placeholder="ค้นชื่อเล่ม" aria-label="ค้นหาเล่ม"><button type="button" class="sh-x" id="sh-archive">คลังความรู้</button><button type="button" class="sh-x" id="sh-close">ปิด</button></div></header>';
        var body = '<main class="sh-main" id="sh-main">';
        if (!books.length) body += '<div class="sh-empty">ห้องสมุดว่าง — ให้ NINO เรียนจากห้องเรียนก่อน แล้วเล่มใหม่จะขึ้นชั้นนี้</div>';
        order.forEach(function (cat) {
            body += '<section class="sh-wall" data-cat="' + esc(cat) + '"><div class="sh-wallname"><span>' + esc(cat) + '</span> ' + esc(wallName(cat)) + '</div>';
            var shelves = {};
            cats[cat].forEach(function (b) { (shelves[b.shelf] = shelves[b.shelf] || []).push(b); });
            Object.keys(shelves).sort().forEach(function (sh) {
                body += '<div class="sh-shelf" data-shelf="' + esc(sh) + '"><div class="sh-rowlabel">' + esc(sh) + '</div><div class="sh-row">';
                shelves[sh].sort(function (a, b) { return a.name < b.name ? -1 : 1; }).forEach(function (b) {
                    var col = SPINE[hash(b.name) % SPINE.length], h = 96 + (hash(b.name) % 5) * 10;
                    body += '<div class="sh-pair" data-search="' + esc((b.title + ' ' + b.name + ' ' + b.desc).toLowerCase()) + '">' +
                        '<button type="button" class="sh-book" data-open="' + esc(b.dir) + '" style="--c:' + col + ';--h:' + h + 'px" title="' + esc(b.title) + '">' +
                        '<span class="sh-spine">' + esc(b.title) + '</span>' + (b.draft ? '<span class="sh-draft" title="ฉบับร่างจากห้องเรียน"></span>' : '') +
                        '<span class="sh-dot" style="background:' + (b.exam ? (b.exam.verdict === 'pass' ? '#8FD3B0' : b.exam.verdict === 'partial' ? '#F2C275' : '#F26D78') : '#4A3D5C') + '"></span></button>' +
                        '<button type="button" class="sh-nb" data-nb="' + esc(b.dir) + '" title="สมุดจดของ ' + esc(b.name) + '"><span class="sh-nb-rings"></span><span class="sh-nb-label">จด</span></button></div>';
                });
                body += '</div><div class="sh-plank"></div></div>';
            });
            body += '</section>';
        });
        body += '</main>';
        o.innerHTML = head + body;
        o.querySelector('#sh-close').onclick = close;
        o.querySelector('#sh-archive').onclick = openArchive;
        o.querySelector('#sh-q').oninput = function (e) {
            var q = e.target.value.trim().toLowerCase();
            o.querySelectorAll('.sh-pair').forEach(function (p) { p.style.display = !q || p.getAttribute('data-search').indexOf(q) >= 0 ? '' : 'none'; });
        };
        o.addEventListener('click', function (e) {
            var bk = e.target.closest('[data-open]'), nb = e.target.closest('[data-nb]');
            if (bk) openBook(bk.getAttribute('data-open'), 'skill');
            else if (nb) openBook(nb.getAttribute('data-nb'), 'notebook');
        });
    }


    /* Knowledge Archive is a sibling view inside the existing shelf, not a replacement.
       It reads the shared archive registry and never mutates books or memberships. */
    function openArchive() {
        var api = window.ninoArchive;
        if (!api || typeof api.index !== 'function') { msg('คลังความรู้ยังไม่พร้อม'); return; }
        var o = overlay('nino-archive-library');
        var tab = 'overview', query = '', collectionId = '', seriesId = '';
        var continuityResult = null, librarianResult = null, repairResult = null, duplicateResult = null;

        function bookCard(b) {
            var memberships = Array.isArray(b.collections) ? b.collections.length : 0;
            var seriesCount = Array.isArray(b.series) ? b.series.length : 0;
            return '<article class="ka-card ka-book"><div class="ka-card-top"><span class="ka-kicker">' +
                (b.legacy ? 'หนังสือเดิม' : 'KNOWLEDGE BOOK') + '</span><span class="ka-count">' + memberships + ' แฟ้ม · ' + seriesCount + ' ซีรีส์</span></div>' +
                '<h3>' + esc(b.title || b.book_id) + '</h3><p>' + esc(b.summary || b.path || '') + '</p>' +
                '<div class="ka-actions"><button type="button" data-ka-open="' + esc(b.path) + '">เปิดเล่ม</button>' +
                '<button type="button" data-ka-reader="' + esc(b.path) + '">Reader</button>' +
                '<button type="button" data-ka-continuity="' + esc(b.book_id) + '"' + (b.legacy ? ' disabled' : '') + '>บริบทเชื่อมโยง</button></div></article>';
        }
        function collectionCard(c) {
            return '<button type="button" class="ka-card ka-collection" data-ka-collection="' + esc(c.collection_id) + '">' +
                '<span class="ka-kicker">COLLECTION</span><h3>' + esc(c.title || c.collection_id) + '</h3><p>' + esc(c.description || '') +
                '</p><span class="ka-count">' + (c.book_count || 0) + ' เล่ม</span></button>';
        }
        function seriesCard(s) {
            return '<button type="button" class="ka-card ka-series" data-ka-series="' + esc(s.series_id) + '">' +
                '<span class="ka-kicker">SERIES</span><h3>' + esc(s.title || s.series_id) + '</h3><p>' + esc(s.summary || '') +
                '</p><span class="ka-count">' + (s.volume_count || 0) + ' เล่ม · อ่านตามลำดับ</span></button>';
        }
        function section(title, note, body) {
            return '<section class="ka-section"><div class="ka-section-head"><div><h2>' + title + '</h2>' +
                (note ? '<p>' + note + '</p>' : '') + '</div></div>' + body + '</section>';
        }
        function renderBody() {
            var body = o.querySelector('#ka-body');
            if (!body) return;
            var idx = api.index({ query: query, limit: 24 });
            var html = '';
            if (tab === 'overview') {
                html += '<div class="ka-stats"><div><b>' + idx.total + '</b><span>หนังสือ</span></div><div><b>' + idx.collection_total + '</b><span>แฟ้ม</span></div><div><b>' + idx.series_total + '</b><span>ซีรีส์</span></div></div>';
                html += section('แฟ้มความรู้', 'หนังสือหนึ่งเล่มอยู่ได้หลายแฟ้มโดยไม่คัดลอกเนื้อหา', '<div class="ka-grid">' + (idx.collections.slice(0, 6).map(collectionCard).join('') || '<div class="ka-empty">ยังไม่มีแฟ้มที่ตรงกับคำค้น</div>') + '</div>');
                html += section('ซีรีส์และลำดับเล่ม', 'รักษาบริบทและลำดับเล่มให้เป็นเรื่องเดียวกัน', '<div class="ka-grid">' + (idx.series.slice(0, 6).map(seriesCard).join('') || '<div class="ka-empty">ยังไม่มีซีรีส์ที่ตรงกับคำค้น</div>') + '</div>');
                html += section('หนังสือที่ค้นพบ', 'เปิดเล่มเดิมหรือใช้ Reader โดยตรง', '<div class="ka-grid">' + (idx.books.map(bookCard).join('') || '<div class="ka-empty">ไม่พบหนังสือที่ตรงกับคำค้น</div>') + '</div>');
            } else if (tab === 'collections') {
                if (collectionId) {
                    var ci = api.index({ query: query, collection_id: collectionId, limit: 24 });
                    var c = idx.collections.filter(function (x) { return x.collection_id === collectionId; })[0];
                    html += '<button type="button" class="ka-back" data-ka-back="collections">‹ กลับไปยังแฟ้มทั้งหมด</button>';
                    html += section(esc(c ? c.title : collectionId), esc(c ? c.description : ''), '<div class="ka-grid">' + (ci.books.map(bookCard).join('') || '<div class="ka-empty">แฟ้มนี้ยังไม่มีหนังสือที่ตรงกับคำค้น</div>') + '</div>');
                } else {
                    html += section('แฟ้มทั้งหมด', 'เลือกแฟ้มเพื่อดูหนังสือที่เกี่ยวข้อง', '<div class="ka-grid">' + (idx.collections.map(collectionCard).join('') || '<div class="ka-empty">ไม่พบแฟ้ม</div>') + '</div>');
                }
            } else if (tab === 'series') {
                if (seriesId) {
                    var s = api.series(seriesId);
                    html += '<button type="button" class="ka-back" data-ka-back="series">‹ กลับไปยังซีรีส์ทั้งหมด</button>';
                    if (!s) html += '<div class="ka-empty">ไม่พบซีรีส์นี้ในทะเบียน</div>';
                    else {
                        html += section(esc(s.title), esc(s.summary), '<div class="ka-invariants"><b>บริบทกลางของทุกเล่ม</b><ul>' +
                            (s.shared_invariants || []).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>' +
                            '<div class="ka-volume-list">' + s.volumes.map(function (v) {
                                return '<article class="ka-volume" data-order="' + v.order + '"><span class="ka-volume-no">' + String(v.order).padStart(2, '0') + '</span>' +
                                    '<div><h3>' + esc(v.title) + '</h3><p>' + esc(v.summary || '') + '</p><small>' + esc(v.book_id) + '</small></div>' +
                                    (v.path ? '<button type="button" data-ka-open="' + esc(v.path) + '">เปิดเล่ม</button>' : '<span class="ka-count">ยังไม่พบไฟล์เล่ม</span>') +
                                    '</article>';
                            }).join('') + '</div>');
                    }
                } else {
                    html += section('ซีรีส์ทั้งหมด', 'เปิดตามลำดับเล่ม พร้อมบริบทกลางและเล่มก่อนหน้า/ถัดไป', '<div class="ka-grid">' + (idx.series.map(seriesCard).join('') || '<div class="ka-empty">ไม่พบซีรีส์</div>') + '</div>');
                }
            } else if (tab === 'librarian') {
                html += section('Auto Librarian', 'เสนอแฟ้มและหนังสือที่เกี่ยวข้องจากหัวข้อ โดยไม่ย้ายหรือแก้ทะเบียนอัตโนมัติ',
                    '<div class="ka-librarian"><label for="ka-topic">หัวข้อที่กำลังจัดหมวด</label><div class="ka-input-row"><input id="ka-topic" type="search" maxlength="240" placeholder="เช่น repository operations"><button type="button" data-ka-action="suggest">เสนอการจัดหมวด</button></div></div>');
                if (librarianResult) {
                    html += '<div class="ka-result ka-librarian-results"><b>ผลเสนอแนะ · ' + esc(librarianResult.topic || '') + '</b>' +
                        '<p>สถานะ: ' + esc(librarianResult.status) + ' · เป็นคำแนะนำเท่านั้น</p>' +
                        '<div class="ka-grid">' + (librarianResult.collections || []).map(function (x) {
                            return '<div class="ka-card"><span class="ka-kicker">แฟ้มที่เกี่ยวข้อง</span><h3>' + esc(x.title) + '</h3><p>คะแนนความเกี่ยวข้อง ' + Math.round((x.score || 0) * 100) + '% · ' + x.book_count + ' เล่ม</p></div>';
                        }).join('') + '</div><ul class="ka-list">' + (librarianResult.book_candidates || []).slice(0, 12).map(function (x) {
                            return '<li>' + esc(x.title) + ' · ' + esc(x.book_id) + '</li>';
                        }).join('') + '</ul><p>' + (librarianResult.unassigned_books || []).length + ' เล่มยังไม่มีแฟ้ม · ไม่มีการเปลี่ยนแปลงไฟล์</p></div>';
                }
            } else if (tab === 'diagnostics') {
                html += section('ตรวจสุขภาพคลัง', 'การตรวจเป็นแบบอ่านอย่างเดียว ไม่ลบ ไม่รวม และไม่เขียนทับหนังสือ',
                    '<div class="ka-actions"><button type="button" data-ka-action="repair">ตรวจทะเบียนและวางแผนซ่อม</button><button type="button" data-ka-action="duplicates">ตรวจหนังสือซ้ำ</button></div>');
                if (repairResult) {
                    html += '<div class="ka-result ka-repair-result"><b>Archive Self-Healing · ' + repairResult.issue_count + ' ประเด็น</b>' +
                        (repairResult.issue_count ? '<ul class="ka-list">' + repairResult.issues.slice(0, 30).map(function (x) { return '<li><b>' + esc(x.kind) + '</b> · ' + esc(x.action || '') + '</li>'; }).join('') + '</ul>' :
                        '<p>ไม่พบปัญหาทะเบียนตามกฎที่ตรวจได้</p>') + '<small>mutated: ' + String(repairResult.mutated) + ' · แผนตรวจเท่านั้น</small></div>';
                }
                if (duplicateResult) {
                    html += '<div class="ka-result ka-duplicate-result"><b>Duplicate Intelligence · ' + duplicateResult.pair_count + ' คู่</b>' +
                        '<p>ตรวจแล้ว ' + duplicateResult.compared_books + ' เล่ม · ' + (duplicateResult.book_scan_truncated ? 'ข้อมูลเกินขอบเขตสแกน' : 'สแกนครบตามขอบเขต') + '</p>' +
                        (duplicateResult.pairs.length ? '<ul class="ka-list">' + duplicateResult.pairs.map(function (x) {
                            return '<li>' + esc(x.books[0].title) + ' ↔ ' + esc(x.books[1].title) + ' · ' + Math.round(x.similarity * 100) + '% · แหล่งที่ควรทบทวน: ' + esc(x.preferred_source) + '</li>';
                        }).join('') + '</ul>' : '<p>ไม่พบคู่ที่ถึงเกณฑ์ความคล้าย</p>') + '<small>ต้องให้คนทบทวนก่อนทุกครั้ง · ไม่มีการรวม/ลบอัตโนมัติ</small></div>';
                }
            }
            if (continuityResult) html += '<div class="ka-result ka-continuity-result"><b>Knowledge Continuity · ' + esc(continuityResult.title) + '</b>' +
                '<p>แฟ้ม: ' + (continuityResult.collections || []).map(function (x) { return esc(x.title); }).join(' · ') + '</p>' +
                '<ul class="ka-list">' + (continuityResult.series || []).map(function (x) {
                    return '<li><b>' + esc(x.title) + '</b> · เล่ม ' + x.position + '/' + x.total + ' · ก่อนหน้า: ' + esc(x.previous ? x.previous.title : 'ไม่มี') +
                        ' · ถัดไป: ' + esc(x.next ? x.next.title : 'ไม่มี') + '</li>';
                }).join('') + '</ul></div>';
            body.innerHTML = html + '<div class="ka-footer">ใช้ทะเบียนหอสมุดเดิม · ค้นหาและอ่านได้โดยไม่สร้างสำเนาหนังสือ</div>';
        }

        o.innerHTML = '<header class="ka-head"><div><div class="ka-kicker">NINO KNOWLEDGE ARCHIVE</div><h1>คลังความรู้</h1><p id="ka-summary"></p></div>' +
            '<div class="ka-head-actions"><input id="ka-search" type="search" maxlength="240" placeholder="ค้นหนังสือ แฟ้ม หรือซีรีส์" aria-label="ค้นหาคลังความรู้">' +
            '<button type="button" class="ka-close" id="ka-close">ปิด</button></div></header>' +
            '<nav class="ka-tabs" aria-label="ส่วนของคลังความรู้">' +
            '<button type="button" class="ka-tab active" data-ka-tab="overview">ภาพรวม</button>' +
            '<button type="button" class="ka-tab" data-ka-tab="collections">แฟ้ม</button>' +
            '<button type="button" class="ka-tab" data-ka-tab="series">ซีรีส์</button>' +
            '<button type="button" class="ka-tab" data-ka-tab="librarian">Auto Librarian</button>' +
            '<button type="button" class="ka-tab" data-ka-tab="diagnostics">ตรวจคลัง</button></nav>' +
            '<main id="ka-body" class="ka-body"></main>';
        o.querySelector('#ka-summary').textContent = api.summary();
        o.querySelector('#ka-close').onclick = function () { o.remove(); };
        o.querySelector('#ka-search').oninput = function (e) { query = e.target.value; renderBody(); };
        o.addEventListener('click', function (e) {
            var t = e.target.closest('[data-ka-tab]');
            if (t) {
                tab = t.getAttribute('data-ka-tab'); collectionId = ''; seriesId = '';
                o.querySelectorAll('[data-ka-tab]').forEach(function (x) { x.classList.toggle('active', x === t); });
                renderBody(); return;
            }
            var back = e.target.closest('[data-ka-back]');
            if (back) { if (back.getAttribute('data-ka-back') === 'collections') collectionId = ''; else seriesId = ''; renderBody(); return; }
            var collection = e.target.closest('[data-ka-collection]');
            if (collection) { collectionId = collection.getAttribute('data-ka-collection'); tab = 'collections'; o.querySelectorAll('[data-ka-tab]').forEach(function (x) { x.classList.toggle('active', x.getAttribute('data-ka-tab') === tab); }); renderBody(); return; }
            var series = e.target.closest('[data-ka-series]');
            if (series) { seriesId = series.getAttribute('data-ka-series'); tab = 'series'; o.querySelectorAll('[data-ka-tab]').forEach(function (x) { x.classList.toggle('active', x.getAttribute('data-ka-tab') === tab); }); renderBody(); return; }
            var openButton = e.target.closest('[data-ka-open]');
            if (openButton) { var dir = openButton.getAttribute('data-ka-open'); o.remove(); if (window.ninoShelf && typeof window.ninoShelf.openBook === 'function') window.ninoShelf.openBook(dir, 'skill'); else openBook(dir, 'skill'); return; }
            var readerButton = e.target.closest('[data-ka-reader]');
            if (readerButton) { var readerDir = readerButton.getAttribute('data-ka-reader'); o.remove(); if (window.ninoPages) window.ninoPages.openReader(readerDir); else openBook(readerDir, 'skill'); return; }
            var continuityButton = e.target.closest('[data-ka-continuity]');
            if (continuityButton) { continuityResult = api.continuity({ book_id: continuityButton.getAttribute('data-ka-continuity') }); renderBody(); return; }
            var action = e.target.closest('[data-ka-action]');
            if (!action) return;
            if (action.getAttribute('data-ka-action') === 'suggest') {
                var topic = o.querySelector('#ka-topic');
                librarianResult = api.librarian({ topic: topic ? topic.value.trim() : '' });
                renderBody();
            } else if (action.getAttribute('data-ka-action') === 'repair') {
                repairResult = api.repairPlan(); renderBody();
            } else if (action.getAttribute('data-ka-action') === 'duplicates') {
                duplicateResult = api.duplicates({ limit: 12 }); renderBody();
            }
        });
        renderBody();
    }

    /* Minimal, safe markdown for the skill page (escaped first, no HTML from the file). */
    function md(text) {
        var out = [], inCode = false, code = [], inList = false;
        function endList() { if (inList) { out.push('</ul>'); inList = false; } }
        String(text || '').split('\n').forEach(function (raw) {
            if (/^```/.test(raw)) {
                if (inCode) { out.push('<pre class="sh-code">' + esc(code.join('\n')) + '</pre>'); code = []; inCode = false; }
                else { endList(); inCode = true; }
                return;
            }
            if (inCode) { code.push(raw); return; }
            var l = raw.trim();
            if (!l) { endList(); return; }
            if (/^#\s/.test(l)) { endList(); out.push('<h2 class="sh-h2">' + esc(l.replace(/^#\s*/, '')) + '</h2>'); return; }
            if (/^##\s/.test(l)) { endList(); out.push('<h3 class="sh-h3">' + esc(l.replace(/^##\s*/, '')) + '</h3>'); return; }
            if (/^[-*]\s/.test(l) || /^\d+\.\s/.test(l)) { if (!inList) { out.push('<ul class="sh-ul">'); inList = true; } out.push('<li>' + esc(l.replace(/^([-*]|\d+\.)\s*/, '')) + '</li>'); return; }
            if (/^หลักฐาน/.test(l)) { endList(); out.push('<div class="sh-ev">' + esc(l) + '</div>'); return; }
            endList(); out.push('<p>' + esc(l) + '</p>');
        });
        endList();
        if (inCode) out.push('<pre class="sh-code">' + esc(code.join('\n')) + '</pre>');
        return out.join('');
    }

    function examHtml(ex, dir) {
        if (!ex) return '<div class="sh-exam-empty">เล่มนี้ยังไม่มีผลสอบ (มาจากคลังเดิมหรือสร้างเอง) เรียนหัวข้อเดิมใหม่จากห้องเรียนเพื่อให้มีผลสอบ</div>';
        var v = LEARN().VERDICT[ex.verdict] || LEARN().VERDICT.fail;
        var checks = (ex.checks || []).map(function (c) {
            return '<li class="' + (c.ok ? 'ok' : 'no') + '"><span class="sh-box">' + (c.ok ? '✓' : '✗') + '</span><span>' + esc(c.k) + '<i>' + esc(c.detail) + '</i></span></li>';
        }).join('');
        var steps = (ex.steps || []).map(function (s, i) {
            var ok = s.hits && s.hits.length;
            return '<li class="' + (ok ? 'ok' : 'no') + '"><span class="sh-box">' + (ok ? '✓' : '✗') + '</span><span>' + esc(s.text) + (ok ? '<i>แหล่ง ' + s.hits.join(', ') + '</i>' : '<i>ไม่มีข้อความรองรับ</i>') + '</span></li>';
        }).join('');
        var srcs = (ex.sources || []).map(function (s) {
            return '<li><b>[' + s.n + ']</b> ' + esc(s.title || s.src) + (s.url ? ' <a href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">' + esc(s.url.replace(/^https?:\/\//, '').slice(0, 48)) + '</a>' : '') + '</li>';
        }).join('');
        return '<div class="sh-exam">' +
            '<div class="sh-exam-top"><span class="sh-stamp" style="color:' + v[1] + ';border-color:' + v[1] + '">' + v[0] + '</span><span class="sh-score">หลักฐาน ' + (ex.score || 0) + '%</span><span class="sh-at">' + esc((ex.at || '').slice(0, 16).replace('T', ' ')) + '</span></div>' +
            '<div class="sh-bar"><i style="width:' + (ex.score || 0) + '%;background:' + v[1] + '"></i></div>' +
            '<div class="sh-note">ตรวจว่าทุกข้อ มีข้อความรองรับจากแหล่งที่ค้นมาจริง และลิงก์มาจากแหล่งนั้น ไม่ได้ยืนยันว่าแหล่งนั้นถูกต้องในโลกจริง</div>' +
            '<ul class="sh-checks">' + checks + '</ul>' +
            '<div class="sh-h4">ขั้นตอนและหลักฐาน</div><ul class="sh-steps">' + steps + '</ul>' +
            '<div class="sh-h4">แหล่งที่ค้นมา</div><ul class="sh-srcs">' + (srcs || '<li>ไม่มี</li>') + '</ul>' +
            '<div id="sh-recheck" class="sh-recheck"></div>' +
            '<div class="sh-actions"><button type="button" class="sh-btn" data-recheck="' + esc(dir) + '">ทดสอบซ้ำจากไฟล์ที่เก็บ</button></div></div>';
    }

    function openBook(dir, focus) {
        var F = L();
        if (!F || !dir) return;
        dir = String(dir).replace(/\/?$/, '/');
        var name = dir.split('/').filter(Boolean).pop();
        var skill = F.read(dir + 'Skill.md') || '';
        var nb = F.read(dir + 'notebook.md') || '';
        var ex = LEARN() ? LEARN().readExam(dir) : null;
        var b = overlay('nino-shelf-book');
        b.innerHTML = '<div class="sh-bk">' +
            '<header class="sh-head"><div class="sh-title"><div class="sh-h1">' + esc(name) + '</div><div class="sh-sub">' + esc(dir) + '</div></div><button type="button" class="sh-x" id="sh-back">‹ กลับชั้น</button></header>' +
            '<div class="sh-spread">' +
            '<section class="sh-page sh-left"><div class="sh-pagehead">หน้าสกิล · Skill.md</div><div class="sh-md">' + md(skill) + '</div></section>' +
            '<section class="sh-page sh-right"><div class="sh-pagehead">สมุดจด · notebook.md</div><textarea id="sh-nb" class="sh-nbta" spellcheck="false">' + esc(nb) + '</textarea><div class="sh-actions"><button type="button" class="sh-btn" id="sh-savenb">บันทึกสมุดจด</button></div></section>' +
            '</div>' +
            '<section class="sh-examwrap"><div class="sh-h4 big">ผลสอบตอนเรียน</div>' + examHtml(ex, dir) + '</section>' +
            '<footer class="sh-foot"><button type="button" class="sh-btn" id="sh-kp">คลังความรู้ (' + (window.ninoPages ? window.ninoPages.count(dir) : 0) + ' หน้า)</button><button type="button" class="sh-btn danger" id="sh-del">ลบเล่มนี้</button></footer>' +
            '</div>';
        b.querySelector('#sh-back').onclick = closeBook;
        b.querySelector('#sh-kp').onclick = function () { if (window.ninoPages) window.ninoPages.open(dir); };
        b.querySelector('#sh-savenb').onclick = function () { F.write(dir + 'notebook.md', b.querySelector('#sh-nb').value); msg('บันทึกสมุดจดแล้ว'); };
        b.querySelector('#sh-del').onclick = function () {
            if (!window.confirm('ลบเล่ม ' + name + ' และสมุดจดคู่เล่ม?')) return;
            F.rm(dir.replace(/\/$/, ''));
            closeBook(); open(); msg('ลบ ' + name + ' แล้ว');
        };
        b.addEventListener('click', function (e) {
            var rc = e.target.closest('[data-recheck]');
            if (!rc) return;
            var r = LEARN().recheck(rc.getAttribute('data-recheck'));
            var box = b.querySelector('#sh-recheck');
            box.className = 'sh-recheck ' + (r.ok ? 'ok' : 'no');
            box.textContent = r.ok ? 'ทดสอบซ้ำผ่าน: ทุกหลักฐานยังอยู่ในแหล่งที่เก็บและในหนังสือ' : 'ทดสอบซ้ำไม่ผ่าน: ' + r.broken.slice(0, 4).join(' · ');
        });
        if (focus === 'notebook') { var ta = b.querySelector('#sh-nb'); if (ta) ta.focus(); }
    }

    window.ninoShelf = { open: open, openBook: openBook, close: close };
})();
