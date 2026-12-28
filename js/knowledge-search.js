/* ค้นคลังความรู้ทุกเล่มได้ (เฟส C) — ดัชนีจากหน้า pages/NNN.md ทั้งแอป
 * - ทั้งหน้า: BM25 ระดับคำ (ตัดคำไทยด้วยตัวตัดคำของ hybrid-rrf)
 * - หัวหน้า HEAD_CHARS ตัวอักษร (พร้อมชื่อเล่ม): BM25 ระดับ trigram ให้ค้นคำสะกดคลาดเคลื่อนได้
 * - รวมอันดับด้วย RRF เหมือนการค้นห้องสมุด
 * - ดัชนีเพิ่มทีละหน้า: หน้าที่ข้อความไม่เปลี่ยนไม่ถูกตัดคำซ้ำ ประกอบดัชนีใหม่เฉพาะเมื่อมีหน้าเพิ่ม แก้ หรือลบ
 * - งานตัดคำแบ่งเป็นช่วงสั้น ๆ และคืนการควบคุมให้หน้าจอ ไม่ค้างตอนหน้าเยอะ
 * - ผลลัพธ์จำกัดจำนวนและความยาว เพื่อไม่ให้พรอมต์ยาวขึ้น
 */
(function () {
    'use strict';
    var HEAD_CHARS = 300;     // ตัวอักษรหัวหน้าที่ใช้ทำดัชนี trigram
    var MAX_HITS = 5;         // ผลสูงสุดต่อการค้น
    var SNIP = 160;           // ตัวอักษรสูงสุดของข้อความตัวอย่างในผล
    var POOL = 200;           // จำนวนอันดับจากแต่ละรายการก่อนรวม RRF (จำกัดงานต่อคิวรี)
    var YIELD_EVERY = 100;    // คืนการควบคุมทุก N หน้าที่ตัดคำ
    var RRF_K = 60;
    var PAGE_RE = /^((skills\/[^\/]+\/[^\/]+\/[^\/]+\/)pages\/\d{3}\.md)$/;

    var cache = new Map();   // path -> {path, text, title, dir, n, len, tf, hlen, htf}
    var index = null;        // {word, head} ที่ประกอบจาก cache
    var chain = Promise.resolve();

    function R() { return window.ninoRRF; }
    function F() { return window.ninoLib && window.ninoLib.fs; }
    function tick() { return new Promise(function (r) { setTimeout(r, 0); }); }

    function tfOf(list) {
        var m = new Map();
        list.forEach(function (w) { m.set(w, (m.get(w) || 0) + 1); });
        return m;
    }

    function titleOf(f, dir, memo) {
        if (!(dir in memo)) {
            var first = String(f.read(dir + 'Skill.md') || '').split('\n')[0] || '';
            memo[dir] = first.replace(/^#\s*/, '').slice(0, 120);
        }
        return memo[dir];
    }

    function build(path, dir, n, text, title) {
        var toks = R().tokens(title + ' ' + text);
        var head = R().trigrams((title + ' ' + text.slice(0, HEAD_CHARS)));
        return {
            path: path, text: text, title: title, dir: dir, n: n,
            len: toks.length || 1, tf: tfOf(toks),
            hlen: head.length || 1, htf: tfOf(head)
        };
    }

    /* ประกอบดัชนีจาก cache ให้รูปแบบเดียวกับที่ rankBm25 ใช้ (docs, df, avg, N) */
    function assemble() {
        var list = Array.from(cache.values());
        function part(tfOfEntry, lenOfEntry) {
            var df = new Map(), total = 0, docs = [];
            list.forEach(function (e, i) {
                var tf = tfOfEntry(e);
                tf.forEach(function (_, w) { df.set(w, (df.get(w) || 0) + 1); });
                var len = lenOfEntry(e);
                total += len;
                docs.push({ id: e.path, pos: i, tf: tf, len: len });
            });
            return { docs: docs, df: df, avg: docs.length ? total / docs.length : 1, N: docs.length };
        }
        return {
            word: part(function (e) { return e.tf; }, function (e) { return e.len; }),
            head: part(function (e) { return e.htf; }, function (e) { return e.hlen; }),
            entries: new Map(cache)   // ภาพนิ่งของหน้าที่ใช้จัดดัชนีนี้ การค้นอ่านจากตรงนี้เท่านั้น
        };
    }

    /* อ่านคลังทั้งหมดเทียบกับ cache: ตัดคำเฉพาะหน้าที่ข้อความ/ชื่อเปลี่ยน */
    async function refresh() {
        var f = F(), r = R();
        if (!f || !f.keys || !f.read || !r || !r.tokens) return index;
        var memo = {}, seen = new Set(), todo = [];
        f.keys().forEach(function (k) {
            var m = PAGE_RE.exec(k);
            if (!m) return;
            seen.add(k);
            todo.push({ path: k, dir: m[2], n: Number(k.slice(-6, -3)) });
        });
        var changed = false, work = 0;
        for (var i = 0; i < todo.length; i++) {
            var t = todo[i];
            var text = String(f.read(t.path) || '');
            var title = titleOf(f, t.dir, memo);
            var e = cache.get(t.path);
            if (!e || e.text !== text || e.title !== title) {
                cache.set(t.path, build(t.path, t.dir, t.n, text, title));
                changed = true;
                if (++work % YIELD_EVERY === 0) await tick();
            }
        }
        var gone = [];
        cache.forEach(function (_, k) { if (!seen.has(k)) gone.push(k); });
        gone.forEach(function (k) { cache.delete(k); changed = true; });
        if (changed || !index) index = assemble();
        return index;
    }

    /* ทำทีละคิวรี่ต่อกัน เพื่อให้แต่ละการค้นเห็นคลังล่าสุดตอนเริ่ม */
    function ensure() {
        var p = chain.then(refresh, refresh);
        chain = p.catch(function () { return null; });
        return p;
    }

    function snip(text) {
        return String(text || '').replace(/\s+/g, ' ').trim().slice(0, SNIP);
    }

    function clampLimit(n) {
        var v = Math.floor(Number(n));
        if (!isFinite(v) || v < 1) return MAX_HITS;
        return Math.min(v, MAX_HITS);
    }

    /* opts: {book: พาธโฟลเดอร์เล่มเต็ม (ไม่บังคับ), limit (ไม่เกิน 5)} */
    async function search(q, opts) {
        var r = R();
        var text = String(q || '').trim().slice(0, 200);
        var o = opts || {};
        var lim = clampLimit(o.limit);
        if (!r || !text) return [];
        var idx = await ensure();
        if (!idx || !idx.entries.size) return [];
        var qt = r.tokens(text);
        if (!qt.length) return [];
        var a = r.rankBm25(idx.word, qt, 1).slice(0, POOL).map(function (x) { return x.id; });
        var b = r.rankBm25(idx.head, r.trigrams(text), 2).slice(0, POOL).map(function (x) { return x.id; });
        if (!a.length && !b.length) return [];
        var fused = r.rrf([a, b], RRF_K);
        var out = [];
        for (var i = 0; i < fused.length && out.length < lim; i++) {
            var e = idx.entries.get(fused[i].id);
            if (!e) continue;
            if (o.book && e.dir !== o.book) continue;
            out.push({ book: e.dir, page: e.n, title: e.title, snippet: snip(e.text) });
        }
        return out;
    }

    function stats() {
        var words = 0;
        cache.forEach(function (e) { words += e.len; });
        return { pages: cache.size, tokens: words };
    }

    window.ninoKnowledgeSearch = { search: search, refresh: ensure, stats: stats, MAX_HITS: MAX_HITS, SNIP: SNIP };
})();
