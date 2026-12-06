/* ชั้นความรู้ (แบบ ADTRA): ไฟล์ที่ผู้ใช้สอนเองเก็บในห้องสมุด ค้นด้วย BM25 เป็นช่วงข้อความ (ตัดคำไทยด้วย Intl.Segmenter) */
(function () {
    'use strict';
    var DIR = 'skills/lab/knowledge/';
    var MAX_CHARS = 200000;
    var STOP = new Set(['the', 'and', 'for', 'that', 'this', 'with', 'what', 'how', 'are', 'you',
        'ที่', 'และ', 'การ', 'ของ', 'ใน', 'เป็น', 'มี', 'ได้', 'จะ', 'ให้', 'กับ', 'ไป', 'ว่า', 'แล้ว']);
    var segmenter = null;
    function F() { return window.ninoLib && window.ninoLib.fs; }
    function slug(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9฀-๿]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60); }
    function tokens(text) {
        var s = String(text || '').toLowerCase();
        try {
            segmenter = segmenter || new Intl.Segmenter('th', { granularity: 'word' });
            return Array.from(segmenter.segment(s)).filter(function (p) { return p.isWordLike; })
                .map(function (p) { return p.segment; }).filter(function (w) { return w.length > 1 || /[฀-๿]/.test(w); });
        } catch (e) {
            return s.split(/[^\p{L}\p{N}]+/u).filter(function (w) { return w.length > 1; });
        }
    }
    function chunksOf(text, size, overlap) {
        size = size || 700; overlap = overlap || 120;
        var s = String(text || '').replace(/\s+\n/g, '\n').trim();
        if (!s) return [];
        var paras = s.split(/\n{2,}/), out = [], buf = '';
        paras.forEach(function (p) {
            if ((buf + p).length > size && buf) { out.push(buf.trim()); buf = buf.slice(-overlap); }
            if (p.length > size * 1.6) {
                for (var at = 0; at < p.length; at += size - overlap) out.push(p.slice(at, at + size));
                buf = '';
            } else buf += p + '\n\n';
        });
        if (buf.trim()) out.push(buf.trim());
        return out;
    }
    function list() {
        var f = F();
        if (!f) return [];
        return f.keys().filter(function (k) { return k.indexOf(DIR) === 0 && /\.md$/.test(k); })
            .map(function (k) { return { name: k.slice(DIR.length, -3), size: String(f.read(k) || '').length }; });
    }
    function add(name, text) {
        var f = F(), n = slug(name), t = String(text == null ? '' : text).trim();
        if (!f) return { err: 'ห้องสมุดยังไม่พร้อม' };
        if (n.length < 2) return { err: 'ชื่อสั้นเกินไป' };
        if (!t) return { err: 'ยังไม่มีเนื้อหา' };
        if (t.length > MAX_CHARS) return { err: 'เนื้อหาใหญ่เกิน ' + MAX_CHARS + ' ตัวอักษร' };
        f.write(DIR + n + '.md', t);
        return { ok: true, name: n, chunks: chunksOf(t).length };
    }
    function remove(name) {
        var f = F();
        return f ? f.rm(DIR + slug(name) + '.md') : 0;
    }
    /* ผลค้นคืนรูปแบบเดียวกับแหล่งเว็บ: src, title, url (knowledge://ชื่อ), text */
    function search(q, limit) {
        limit = limit || 4;
        var docs = [], df = new Map(), total = 0;
        list().forEach(function (d) {
            var text = F().read(DIR + d.name + '.md') || '';
            chunksOf(text).forEach(function (chunk, k) {
                var words = tokens(chunk).filter(function (w) { return !STOP.has(w); });
                var tf = new Map();
                words.forEach(function (w) { tf.set(w, (tf.get(w) || 0) + 1); });
                tf.forEach(function (_, w) { df.set(w, (df.get(w) || 0) + 1); });
                docs.push({ name: d.name, k: k, text: chunk, tf: tf, len: words.length || 1 });
                total += words.length || 1;
            });
        });
        var qs = Array.from(new Set(tokens(q).filter(function (w) { return !STOP.has(w); })));
        if (!docs.length || !qs.length) return [];
        var N = docs.length, avg = total / N;
        return docs.map(function (d) {
            var score = 0;
            qs.forEach(function (w) {
                var f = d.tf.get(w) || 0;
                if (!f) return;
                var n = df.get(w) || 0;
                var idf = Math.log(1 + (N - n + 0.5) / (n + 0.5));
                score += idf * ((f * 2.2) / (f + 1.2 * (0.25 + 0.75 * (d.len / avg))));
            });
            return { d: d, score: score };
        })// เกณฑ์ 0.8 ทำให้คลังเล็ก (1–2 เอกสาร) ไม่มีผลเลย จึงรับทุกเอกสารที่มีคำตรงกัน แล้วเรียงตามคะแนน
        .filter(function (x) { return x.score > 0; })
          .sort(function (a, b) { return b.score - a.score; })
          .slice(0, limit)
          .map(function (x) {
              return { src: 'ชั้นความรู้', title: x.d.name, url: 'knowledge://' + x.d.name, text: x.d.text, score: Math.round(x.score * 10) / 10 };
          });
    }
    window.ninoKnowledge = { list: list, add: add, remove: remove, search: search, chunksOf: chunksOf, slug: slug };
    window.ninoInternalKnowledge = window.ninoKnowledge;
})();
