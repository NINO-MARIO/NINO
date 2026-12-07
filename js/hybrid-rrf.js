/* Hybrid RRF (ฟีเจอร์ใหม่ ต่อยอดจากชั้นความรู้และห้องสมุด ไม่แทนที่ของเดิม)
 * ค้นในเครื่องด้วยสองอันดับ: BM25 ระดับคำ (ตัดคำไทยด้วย Intl.Segmenter) และ BM25 ระดับ trigram ของตัวอักษร
 * แล้วรวมอันดับด้วย Reciprocal Rank Fusion (k = 60) ไม่ใช้เวกเตอร์ ไม่พึ่งไลบรารีภายนอก
 * เปิดด้วย localStorage 'nino.hybridRRF' = '1' ค่าเริ่มต้นปิด เมื่อปิดระบบเดิมทำงานทุกประการ
 */
(function () {
    'use strict';
    var RRF_K = 60;
    var LIMIT = 8;
    var K1 = 1.2, B = 0.75;
    var KNOW_DIR = 'skills/lab/knowledge/';
    var STOP = new Set(['the', 'and', 'for', 'that', 'this', 'with', 'what', 'how', 'are', 'you',
        'ที่', 'และ', 'การ', 'ของ', 'ใน', 'เป็น', 'มี', 'ได้', 'จะ', 'ให้', 'กับ', 'ไป', 'ว่า', 'แล้ว', 'วันนี้', 'สวัสดี']);
    var segmenter = null;

    /* ---------- ฟังก์ชันบริสุทธิ์ (ทดสอบได้โดยไม่มีเบราว์เซอร์) ---------- */

    function tokens(text) {
        var s = String(text || '').toLowerCase();
        var out;
        try {
            segmenter = segmenter || new Intl.Segmenter('th', { granularity: 'word' });
            out = Array.from(segmenter.segment(s)).filter(function (p) { return p.isWordLike; })
                .map(function (p) { return p.segment; });
        } catch (e) {
            out = s.split(/[^\p{L}\p{N}]+/u);
        }
        return out.filter(function (w) { return (w.length > 1 || /[฀-๿]/.test(w)) && !STOP.has(w); });
    }

    function trigrams(text) {
        var s = String(text || '').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '');
        if (!s) return [];
        if (s.length < 3) return [s];
        var out = [];
        for (var i = 0; i + 3 <= s.length; i++) out.push(s.slice(i, i + 3));
        return out;
    }

    /* ดัชนี BM25 แบบเต็มในหน่วยความจำ: docs = [{id, tokens}] */
    function buildBm25(docs) {
        var df = new Map(), total = 0, list = [];
        docs.forEach(function (d, i) {
            var tf = new Map();
            d.tokens.forEach(function (w) { tf.set(w, (tf.get(w) || 0) + 1); });
            tf.forEach(function (_, w) { df.set(w, (df.get(w) || 0) + 1); });
            var len = d.tokens.length || 1;
            total += len;
            list.push({ id: d.id, pos: i, tf: tf, len: len });
        });
        return { docs: list, df: df, avg: list.length ? total / list.length : 1, N: list.length };
    }

    /* คืนรายการ id เรียงตามคะแนน พร้อมคะแนน ต้องตรงกับคำค้นที่ต่างกันอย่างน้อย minDistinct คำ
       (กันคำหยุดสั้นหนึ่ง trigram ดึงเอกสารที่ไม่เกี่ยว) */
    function rankBm25(index, qtoks, minDistinct) {
        var uniq = Array.from(new Set(qtoks));
        if (!index.N || !uniq.length) return [];
        var need = Math.min(minDistinct || 1, uniq.length);
        var scored = [];
        index.docs.forEach(function (d) {
            var score = 0, distinct = 0;
            uniq.forEach(function (w) {
                var f = d.tf.get(w) || 0;
                if (!f) return;
                distinct++;
                var n = index.df.get(w) || 0;
                var idf = Math.log(1 + (index.N - n + 0.5) / (n + 0.5));
                score += idf * ((f * (K1 + 1)) / (f + K1 * (1 - B + B * (d.len / index.avg))));
            });
            if (score > 0 && distinct >= need) scored.push({ id: d.id, score: score, pos: d.pos });
        });
        scored.sort(function (a, b) { return (b.score - a.score) || (a.pos - b.pos); });
        return scored;
    }

    /* รวมอันดับแบบ RRF: คะแนน = Σ 1/(k + อันดับ) ของทุกรายการ (อันดับเริ่มที่ 1) */
    function rrf(rankedLists, k) {
        var kk = k || RRF_K, score = new Map(), best = new Map();
        rankedLists.forEach(function (list) {
            var seen = new Set();
            list.forEach(function (id, idx) {
                if (seen.has(id)) return;
                seen.add(id);
                var rank = idx + 1;
                score.set(id, (score.get(id) || 0) + 1 / (kk + rank));
                if (!best.has(id) || best.get(id) > rank) best.set(id, rank);
            });
        });
        return Array.from(score.keys()).map(function (id) {
            return { id: id, score: score.get(id), best: best.get(id) };
        }).sort(function (a, b) {
            return (b.score - a.score) || (a.best - b.best) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
        });
    }

    /* units = [{src,title,url,text,index}] ; ดัชนีถูกสร้างจาก index (ข้อความเต็มสำหรับค้น) */
    function buildIndex(units) {
        var wordDocs = units.map(function (u, i) { return { id: i, tokens: tokens(u.index || u.text) }; });
        var triDocs = units.map(function (u, i) { return { id: i, tokens: trigrams(u.index || u.text) }; });
        return { units: units, word: buildBm25(wordDocs), tri: buildBm25(triDocs) };
    }

    function search(q, idx, limit) {
        if (!idx || !idx.units.length) return [];
        /* คำค้นที่เหลือแต่คำหยุด (เช่น คำทักทาย) ให้ผลว่าง เหมือนห้องสมุดเดิม */
        if (!tokens(q).length) return [];
        var a = rankBm25(idx.word, tokens(q), 1).map(function (x) { return x.id; });
        var b = rankBm25(idx.tri, trigrams(q), 2).map(function (x) { return x.id; });
        if (!a.length && !b.length) return [];
        var fused = rrf([a, b], RRF_K);
        var seenUrl = new Set(), out = [];
        for (var i = 0; i < fused.length && out.length < (limit || LIMIT); i++) {
            var u = idx.units[fused[i].id];
            var key = u.url + '\u0000' + u.text.slice(0, 80);
            if (seenUrl.has(key)) continue;
            seenUrl.add(key);
            out.push({ src: u.src, title: u.title, url: u.url, text: u.text });
        }
        return out;
    }

    /* ---------- ข้อมูลสด: ห้องสมุดและชั้นความรู้ (อ่านอย่างเดียว) ---------- */

    function liveUnits() {
        var out = [], F = window.ninoLib && window.ninoLib.fs;
        if (!F || !F.keys || !F.read) return out;
        var dirs = {};
        F.keys().forEach(function (k) {
            var m = /^(skills\/[^\/]+\/[^\/]+\/[^\/]+\/)(Skill|notebook)\.md$/.exec(k);
            if (m) dirs[m[1]] = true;
        });
        Object.keys(dirs).sort().forEach(function (dir) {
            var skill = F.read(dir + 'Skill.md') || '', nb = F.read(dir + 'notebook.md') || '';
            var lines = skill.split('\n');
            var title = (lines[0] || dir).replace(/^#\s*/, '').slice(0, 120);
            var body = (lines.slice(1).join('\n') + '\n' + nb).replace(/\s+/g, ' ').trim();
            out.push({ src: 'ห้องสมุด', title: title, url: 'library://' + dir, text: body.slice(0, 700), index: title + ' ' + body });
        });
        var K = window.ninoKnowledge;
        if (K && K.list && K.chunksOf) {
            K.list().forEach(function (d) {
                var t = F.read(KNOW_DIR + d.name + '.md') || '';
                K.chunksOf(t).forEach(function (c) {
                    out.push({ src: 'ชั้นความรู้', title: d.name, url: 'knowledge://' + d.name, text: c, index: d.name + ' ' + c });
                });
            });
        }
        return out;
    }

    function hashStr(s) {
        var h = 0x811c9dc5;
        for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
        return h + ':' + s.length;
    }

    var cache = { sig: null, idx: null };
    function currentIndex() {
        var units = liveUnits();
        var sig = hashStr(units.map(function (u) { return u.url + '\u0001' + u.index; }).join('\u0002'));
        if (cache.sig !== sig) { cache.idx = buildIndex(units); cache.sig = sig; }
        return cache.idx;
    }

    function enabled() {
        try { return localStorage.getItem('nino.hybridRRF') === '1'; } catch (e) { return false; }
    }
    function setEnabled(on) {
        try { localStorage.setItem('nino.hybridRRF', on ? '1' : '0'); } catch (e) { /* ไม่มีที่เก็บ ก็ปล่อยค่าเดิม */ }
        return enabled();
    }

    /* ผลค้นในเครื่องรูปแบบเดียวกับ ninoWeb.localHits (src, title, url, text) */
    function localHits(q) {
        return search(q, currentIndex(), LIMIT);
    }

    window.ninoRRF = {
        enabled: enabled,
        setEnabled: setEnabled,
        localHits: localHits,
        tokens: tokens,
        trigrams: trigrams,
        buildIndex: buildIndex,
        rankBm25: rankBm25,
        search: search,
        rrf: rrf,
        RRF_K: RRF_K,
        LIMIT: LIMIT
    };
})();
