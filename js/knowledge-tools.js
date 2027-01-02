/* เครื่องมือคลังความรู้ให้ AI ใช้ได้ทั้งแอป (เฟส B) และผู้เขียนอัตโนมัติหลังห้องเรียนจบ
   - knowledge_read {book} → สารบัญสั้น ๆ ; {book, page} → เนื้อหาหน้า (ตัดไม่เกิน MAX_READ ตัวอักษร)
   - knowledge_write {book, text} → จดต่อท้ายเป็นหน้าใหม่ (ยาวเกินหนึ่งหน้าแบ่งเป็นหลายหน้า) ; {book, page, text} → เขียนทับหน้านั้น
   - ทุกเครื่องมือมีเพดาน เพื่อให้พรอมต์และการตอบไม่ยาวขึ้นตามจำนวนหน้า
   - ผู้เขียนหลังเรียน (afterLesson) ใช้ window.ninoResearch.llm ที่มีอยู่แล้ว หนึ่งครั้งต่อหัวข้อที่เรียนสำเร็จ */
(function () {
    'use strict';
    var MAX_READ = 3000;           // ตัวอักษรสูงสุดต่อการอ่านหนึ่งหน้า
    var MAX_WRITE = 6000;          // ตัวอักษรสูงสุดต่อการเขียนหนึ่งครั้ง
    var MAX_PAGES_PER_WRITE = 5;   // หน้าสูงสุดที่เขียนได้ในหนึ่งครั้ง
    var MAX_INDEX = 20;            // จำนวนรายการในสารบัญที่แสดง
    var LESSON_PAGES = 3;          // หน้าสูงสุดที่ผู้เขียนหลังเรียนเขียนต่อหนึ่งหัวข้อ
    var NAME_RE = /^[a-z0-9][a-z0-9._-]{0,80}$/;

    function store() { return window.ninoPages && window.ninoPages.store && window.ninoPages.store(); }
    function fsOf() { return window.ninoLib && window.ninoLib.fs; }

    /* แบ่งข้อความเป็นชิ้นไม่เกิน max ตัวอักษร โดยพยายามตัดตามย่อหน้า */
    function splitPages(text, max) {
        var s = String(text == null ? '' : text).replace(/\r\n/g, '\n').trim();
        if (!s) return [];
        var paras = s.split(/\n\s*\n/), out = [], buf = '';
        paras.forEach(function (p) {
            p = p.trim();
            while (p.length > max) {
                if (buf) { out.push(buf.trim()); buf = ''; }
                out.push(p.slice(0, max));
                p = p.slice(max).trim();
            }
            if (!p) return;
            var next = buf ? buf + '\n\n' + p : p;
            if (next.length > max) { out.push(buf.trim()); buf = p; } else buf = next;
        });
        if (buf.trim()) out.push(buf.trim());
        return out.filter(function (x) { return x.length > 0; });
    }

    /* รับได้ทั้งพาธเต็มของเล่มและชื่อสั้น (เช่น debug-loop) คืนพาธโฟลเดอร์เล่มหรือ null */
    function resolveBook(F, name) {
        var S = store();
        if (!F || !S) return null;
        var n = String(name || '').trim();
        if (n.indexOf('/') >= 0) return S.bookOk(n);
        if (!NAME_RE.test(n)) return null;
        var re = new RegExp('^skills\\/[^\\/]+\\/[^\\/]+\\/' + n.replace(/[.\-_]/g, '\\$&') + '\\/Skill\\.md$');
        var hit = F.keys().filter(function (k) { return re.test(k); }).sort()[0];
        return hit ? hit.slice(0, -'Skill.md'.length) : null;
    }

    function firstLine(t) {
        return String(t || '').split('\n').map(function (x) { return x.trim(); }).filter(Boolean)[0] || '';
    }

    function doRead(a) {
        var F = fsOf(), S = store();
        var dir = resolveBook(F, a.book);
        if (!dir) return { ok: false, error: 'ไม่พบเล่มนี้ในห้องสมุด ลองใช้ชื่อเล่มจาก skill_index' };
        var c = S.count(dir);
        if (a.page == null || a.page === '') {
            var items = [];
            for (var i = 1; i <= Math.min(c, MAX_INDEX); i++) {
                var t = S.read(dir, i).text;
                items.push({ page: i, head: firstLine(t).slice(0, 60) });
            }
            return { ok: true, result: { book: dir, count: c, pages: items, more: Math.max(0, c - MAX_INDEX) } };
        }
        var r = S.read(dir, Number(a.page));
        if (!r.ok) return { ok: false, error: r.error };
        if (!r.exists) return { ok: false, error: 'ยังไม่มีหน้า ' + a.page + ' (มี ' + c + ' หน้า)' };
        var text = r.text.length > MAX_READ ? r.text.slice(0, MAX_READ) : r.text;
        return { ok: true, result: { book: dir, page: r.n, text: text, truncated: r.text.length > MAX_READ } };
    }

    function doWrite(a) {
        var F = fsOf(), S = store();
        var dir = resolveBook(F, a.book);
        if (!dir) return { ok: false, error: 'ไม่พบเล่มนี้ในห้องสมุด ลองใช้ชื่อเล่มจาก skill_index' };
        if (typeof a.text !== 'string' || !a.text.trim()) return { ok: false, error: 'ต้องมี text ที่เป็นข้อความ' };
        if (a.text.length > MAX_WRITE) return { ok: false, error: 'เขียนได้ไม่เกิน ' + MAX_WRITE + ' ตัวอักษรต่อครั้ง (แบ่งเขียนหลายครั้ง)' };
        var chunks = splitPages(a.text, S.PAGE_MAX);
        if (chunks.length > MAX_PAGES_PER_WRITE) return { ok: false, error: 'ยาวเกิน ' + MAX_PAGES_PER_WRITE + ' หน้าในครั้งเดียว ให้แบ่งเขียนหลายครั้ง' };
        var written = [];
        if (a.page != null && a.page !== '') {
            var n = Number(a.page);
            var w = S.write(dir, n, chunks[0]);
            if (!w.ok) return { ok: false, error: w.error };
            written.push(n);
            for (var j = 1; j < chunks.length; j++) {
                var add = S.add(dir);
                if (!add.ok) return { ok: false, error: add.error, written: written };
                var wr = S.write(dir, add.count, chunks[j]);
                if (!wr.ok) return { ok: false, error: wr.error, written: written };
                written.push(add.count);
            }
        } else {
            for (var k = 0; k < chunks.length; k++) {
                var ad = S.add(dir);
                if (!ad.ok) return { ok: false, error: ad.error, written: written };
                var wk = S.write(dir, ad.count, chunks[k]);
                if (!wk.ok) return { ok: false, error: wk.error, written: written };
                written.push(ad.count);
            }
        }
        return { ok: true, result: { book: dir, pages: written, count: S.count(dir) } };
    }

    /* knowledge_search {query, book?, limit?} → ผลไม่เกิน 5 รายการ ข้อความตัวอย่างไม่เกิน 160 ตัวอักษร */
    async function searchTool(a) {
        var S = window.ninoKnowledgeSearch;
        if (!S) return { ok: false, error: 'ระบบค้นคลังยังไม่พร้อม' };
        var q = typeof a.query === 'string' ? a.query.trim() : '';
        if (!q) return { ok: false, error: 'ต้องมี query เป็นคำค้น' };
        var dir = null;
        if (a.book != null && a.book !== '') {
            dir = resolveBook(fsOf(), a.book);
            if (!dir) return { ok: false, error: 'ไม่พบเล่มนี้ในห้องสมุด ลองใช้ชื่อเล่มจาก skill_index' };
        }
        var hits = await S.search(q, { book: dir, limit: a.limit });
        return { ok: true, result: { hits: hits, count: hits.length } };
    }

    /* บล็อกสั้นในพรอมต์: จำนวนหน้ารวมและวิธีใช้ ขนาดคงที่ไม่ขึ้นกับเนื้อหา */
    function promptBlock(F) {
        var pages = 0, books = {};
        if (F && F.keys) F.keys().forEach(function (k) {
            var m = /^(skills\/[^\/]+\/[^\/]+\/[^\/]+\/)pages\/\d{3}\.md$/.exec(k);
            if (m) { pages++; books[m[1]] = true; }
        });
        return '\n\n## คลังความรู้ (หน้า 1–100 ต่อเล่ม · ค้นได้ทั้งแอป)\n' +
            'มี ' + pages + ' หน้าใน ' + Object.keys(books).length + ' เล่ม · knowledge_read {book} ดูสารบัญ · knowledge_read {book,page} อ่านหน้า (ไม่เกิน ' + MAX_READ + ' ตัวอักษร) · knowledge_search {query} หาหน้าที่เกี่ยวข้องทั้งแอป (ไม่เกิน 5 ผล) · knowledge_write {book,text} จดต่อท้ายเป็นหน้าใหม่ เมื่อได้ความรู้ที่ควรเก็บ';
    }

    function handle(name, args) {
        try {
            if (name === 'knowledge_read') return doRead(args || {});
            if (name === 'knowledge_write') return doWrite(args || {});
            return { ok: false, error: 'ไม่รู้จักเครื่องมือ ' + name };
        } catch (e) {
            return { ok: false, error: String(e && e.message || e).slice(0, 160) };
        }
    }

    async function handleAsync(name, args) {
        if (!window.NINO || !window.NINO.ToolCapabilityGateway || window.NINO.ToolCapabilityGateway.runtimeInstalled !== true) {
            return { ok: false, error: 'TOOL_GATEWAY_UNAVAILABLE' };
        }
        if (name === 'knowledge_search') {
            try { return await searchTool(args || {}); }
            catch (e) { return { ok: false, error: String(e && e.message || e).slice(0, 160) }; }
        }
        return handle(name, args);
    }

    /* ผู้เขียนหลังเรียน: ตัวละครที่ใช้งานอยู่เขียนบันทึกเป็นเสียงของตัวเอง จากสรุปบทเรียนที่ตรวจแล้วเท่านั้น */
    function voice() {
        var c = null;
        try { c = window.getActiveCharacter && window.getActiveCharacter(); } catch (e) { c = null; }
        var name = (c && c.name) || 'NINO';
        var persona = String((c && (c.persona || c.description)) || '').slice(0, 400);
        return { name: name, persona: persona };
    }
    /* ninoResearch.llm ตั้งโหมด JSON เสมอ คำตอบจึงต้องเป็น {"text": "..."} ; ถ้าอ่านไม่ได้ให้ปฏิเสธ ไม่บันทึกดิบ */
    function pickText(raw) {
        var s = String(raw == null ? '' : raw).trim();
        if (!s) return '';
        try {
            var j = JSON.parse(s);
            if (j && typeof j.text === 'string') return j.text.trim();
            if (typeof j === 'string') return j.trim();
            return '';
        } catch (e) {
            if (s.charAt(0) === '{' || s.charAt(0) === '[') return '';
            return s;
        }
    }
    async function afterLesson(paths, sig) {
        var out = { written: 0, errors: [] };
        var R = window.ninoResearch, F = fsOf(), S = store();
        if (!R || !R.llm || !F || !S) return out;
        var v = voice();
        for (var i = 0; i < (paths || []).length; i++) {
            if (sig && sig.aborted) break;
            var dir = String(paths[i] || '').replace(/Skill\.md$/, '');
            if (!S.bookOk(dir)) continue;
            var sk = F.read(dir + 'Skill.md') || '';
            var sys = 'คุณคือ ' + v.name + '. ' + v.persona + '\n' +
                'เขียนบันทึกหลังเรียนเป็นภาษาไทยด้วยน้ำเสียงและมุมมองของตัวเองเท่านั้น จดสิ่งที่เรียนรู้จริงจากสรุปที่ให้ ' +
                'ห้ามเพิ่มข้อเท็จจริงที่ไม่อยู่ในสรุป ตอบเป็น JSON รูปแบบ {"text": "บันทึกทั้งหมด"} ความยาวไม่เกิน 2500 ตัวอักษร';
            var usr = 'หัวข้อ: ' + firstLine(sk) + '\n\nสรุปบทเรียนที่ตรวจแล้ว:\n' + sk.slice(0, 1800);
            var text = '';
            try { text = pickText(await R.llm(sys, usr, sig)); }
            catch (e) { if (e && e.name === 'AbortError') break; out.errors.push(String(e && e.message || e).slice(0, 120)); continue; }
            if (!text) { out.errors.push('ผู้เขียนตอบไม่ถูกรูปแบบหรือว่างเปล่า'); continue; }
            var chunks = splitPages(text, S.PAGE_MAX).slice(0, LESSON_PAGES);
            for (var k = 0; k < chunks.length; k++) {
                var ad = S.add(dir);
                if (!ad.ok) { out.errors.push(ad.error); break; }
                var wr = S.write(dir, ad.count, chunks[k]);
                if (!wr.ok) { out.errors.push(wr.error); break; }
                out.written++;
            }
        }
        return out;
    }

    /* ต่อเข้ากับเครื่องมือและพรอมต์ที่มีอยู่ ไม่แทนที่ */
    var dt = window.dispatchTool;
    if (typeof dt === 'function') window.dispatchTool = async function (call) {
        if (!window.NINO || !window.NINO.ToolCapabilityGateway || window.NINO.ToolCapabilityGateway.runtimeInstalled !== true) {
            return { ok: false, result: null, error: 'TOOL_GATEWAY_UNAVAILABLE' };
        }
        var n = String(call && call.name || '');
        if (n === 'knowledge_read' || n === 'knowledge_write' || n === 'knowledge_search') {
            return window.ninoKnowledgeTools && typeof window.ninoKnowledgeTools.handleAsync === 'function'
                ? window.ninoKnowledgeTools.handleAsync(n, (call && call.args) || {})
                : { ok: false, error: 'KNOWLEDGE_TOOL_GATE_UNAVAILABLE' };
        }
        return dt.apply(this, arguments);
    };
    ['buildSystemPrompt', 'buildRoleplaySystemPrompt'].forEach(function (name) {
        var pb = window[name];
        if (typeof pb !== 'function' || pb.__ninoKnowledge) return;
        var wrapped = function () {
            var out = pb.apply(this, arguments);
            return typeof out === 'string' ? out + promptBlock(fsOf()) : out;
        };
        wrapped.__ninoKnowledge = true;
        window[name] = wrapped;
    });

    window.ninoKnowledgeTools = {
        handle: handle, handleAsync: handleAsync, splitPages: splitPages, resolveBook: function (name) { return resolveBook(fsOf(), name); },
        promptBlock: promptBlock, afterLesson: afterLesson,
        MAX_READ: MAX_READ, MAX_WRITE: MAX_WRITE, MAX_PAGES_PER_WRITE: MAX_PAGES_PER_WRITE, LESSON_PAGES: LESSON_PAGES
    };
    window.ninoKnowledgeWriter = { afterLesson: afterLesson };
})();
