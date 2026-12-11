/* NINO | ปุ่มโมเดล: เลือกโมเดลหลักและจัดการ Model Pool ได้จากแชต (ข้างปุ่ม RRF)
 *  - อ่านและเขียนค่าเดิมผ่าน getCfg/setCfg (nino-config-v3) เท่านั้น ไม่เปลี่ยนตรรกะ getModelPool
 *  - ตัวเลือกผู้สมัครมาจาก window.ninoModels.candidates() (โมเดลที่ค้นพบและใช้ได้แล้ว)
 *  - การเปลี่ยนค่าไม่ยิง API ไม่ทดสอบโมเดลใหม่เอง และไม่แตะ preferredModel
 *  - ค่าใน Pool ต้องไม่ว่าง และชื่อโมเดลต้องเป็นอักขระที่ยอมรับได้เท่านั้น */
(function (root) {
    'use strict';
    var BTN = 'model-btn';
    var SHEET = 'nino-m-sheet';
    var NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._\/-]{0,99}$/;

    function cfg() { return (typeof getCfg === 'function') ? getCfg() : {}; }
    function save(c) { if (typeof setCfg === 'function') setCfg(c); }
    function el(tag, cls, text) {
        var n = document.createElement(tag);
        if (cls) n.className = cls;
        if (text != null) n.textContent = String(text);
        return n;
    }
    function btn(text, onclick, id) {
        var b = el('button', 'np-b', text);
        b.type = 'button';
        if (id) b.id = id;
        b.addEventListener('click', onclick);
        return b;
    }
    function candidates() {
        try { return (root.ninoModels && root.ninoModels.candidates()) || []; } catch (e) { return []; }
    }
    function validName(s) { return NAME_RE.test(String(s || '').trim()); }

    /* โมเดลในแอป Android: รายการจาก NINOLocalLLM.MODELS ที่เป็น native (แอปรายงานผ่าน llm.status) แสดงเมื่อแอปรองรับ llm.* เท่านั้น */
    function nativeModels() {
        var n = root.ninoNative, L = root.NINOLocalLLM;
        if (!n || n.llm !== true || !L || !L.MODELS) return null;
        return L.MODELS.filter(function (m) { return m && m.backend === 'native'; });
    }
    /* เลือกโมเดลในเครื่อง: เปลี่ยนค่าที่ใช้เท่านั้น ไม่โหลด ไม่ดาวน์โหลด ไม่แตะ config */
    function useNative(id, sh) {
        try { if (root.NINOLocalLLM && root.NINOLocalLLM.setModel) root.NINOLocalLLM.setModel(id); } catch (e) { /* เลือกไม่ได้ แสดงสถานะเดิม */ }
        render(sh, '');
    }

    /* ซิงก์หน้าตั้งค่า LLM Provider: ค่าเดียวกันกับที่แผงเปลี่ยน */
    function syncSettings(c) {
        var m = document.getElementById('cfg-model');
        var l = document.getElementById('cfg-model-list');
        if (m) m.value = c.model || '';
        if (l) l.value = (c.modelList || []).join(', ');
    }
    function paintButton() {
        var b = document.getElementById(BTN);
        if (!b) return;
        var c = cfg();
        b.title = 'โมเดลหลัก: ' + (c.model || '(ยังไม่ตั้ง)') + ' · Pool ' + (c.modelList || []).length + ' ตัว';
    }

    function section(key, title) {
        var s = el('section', 'mp-sec');
        s.setAttribute('data-section', key);
        s.appendChild(el('h4', 'mp-h', title));
        return s;
    }

    function render(sh, notice) {
        sh.textContent = '';
        var c = cfg();
        var pool = (c.modelList || []).slice();
        var provider = c.provider || 'gemini';

        /* หัวแผง: หัวข้อกับปุ่มย่อ/ปิดด้านบน */
        var head = el('div', 'mp-head');
        head.appendChild(el('div', 'mp-title', 'โมเดล'));
        var min = el('button', 'mp-min', '_');
        min.type = 'button';
        min.id = 'm-min';
        min.setAttribute('aria-label', 'ปิดแผงโมเดล');
        min.addEventListener('click', function () { sh.classList.remove('open'); });
        head.appendChild(min);
        sh.appendChild(head);

        sh.appendChild(el('div', 'np-note', 'โมเดลหลัก: ' + (c.model || '(ยังไม่ตั้ง)')));

        /* 1) โมเดลที่ใช้ได้จากการค้นหา (อยู่บนสุด) */
        var cand = section('cand', 'โมเดลที่ใช้ได้ (จากการค้นหาโมเดล)');
        var cands = candidates().filter(function (m) { return m !== c.model; });
        if (!cands.length) cand.appendChild(el('div', 'np-note', 'ยังไม่มีโมเดลที่ค้นพบ กด "ค้นหา + ทดสอบโมเดล" ในหน้าตั้งค่า LLM Provider ก่อน'));
        cands.forEach(function (name) {
            var row = el('div', 'gd-item');
            row.appendChild(el('div', 'gd-title', name));
            var acts = el('div', 'gp-tools');
            acts.append(
                btn('ตั้งเป็นหลัก', function () { setPrimary(name); }),
                btn(pool.indexOf(name) >= 0 ? 'อยู่ใน Pool แล้ว' : 'เพิ่มใน Pool', function () { addPool(name); })
            );
            row.appendChild(acts);
            cand.appendChild(row);
        });
        sh.appendChild(cand);

        /* 1b) โมเดลในเครื่อง (แอป Android) */
        var nat = nativeModels();
        if (nat && nat.length) {
            var ns = section('native', 'โมเดลในเครื่อง (แอป Android)');
            /* กันเครื่องค้าง: สวิตช์เปิด/ปิดเก็บที่ localStorage (ดู js/memory-guard.js) */
            var guardOn = !!(root.ninoMemoryGuard && root.ninoMemoryGuard.enabled());
            var gBtn = btn(guardOn ? 'กันเครื่องค้าง: เปิด (กดเพื่อปิด)' : 'กันเครื่องค้าง: ปิด (กดเพื่อเปิด)', function () {
                if (root.ninoMemoryGuard) root.ninoMemoryGuard.setEnabled(!guardOn);
                render(sh, '');
            }, 'm-guard');
            gBtn.setAttribute('aria-pressed', guardOn ? 'true' : 'false');
            ns.appendChild(el('div', 'np-note', 'ไม่โหลดโมเดลที่เกินงบ RAM ของเครื่อง (ค่า RAM จากเบราว์เซอร์เป็นค่าประมาณ)'));
            ns.appendChild(gBtn);
            var sp = (root.NINOLocalLLM && typeof root.NINOLocalLLM.speedLog === 'function') ? root.NINOLocalLLM.speedLog().slice(-3) : [];
            if (sp.length) {
                ns.appendChild(el('div', 'np-note', 'สถิติการตอบล่าสุดจากแอป (ค่าดิบ ยังไม่แปลงเป็นความเร็ว):'));
                sp.slice().reverse().forEach(function (e) {
                    ns.appendChild(el('div', 'np-note', (e.model || 'โมเดล') + ': ' + JSON.stringify(e.stats).slice(0, 120)));
                });
            }
            var using = (root.NINOLocalLLM && root.NINOLocalLLM.MODEL) || null;
            nat.forEach(function (m) {
                var row = el('div', 'gd-item');
                row.appendChild(el('div', 'gd-title', m.name || m.id));
                var acts = el('div', 'gp-tools');
                if (using && using.id === m.id) acts.appendChild(el('span', 'np-note', 'กำลังใช้'));
                else acts.appendChild(btn('ใช้โมเดลนี้', function () { useNative(m.id, sh); }));
                row.appendChild(acts);
                ns.appendChild(row);
            });
            sh.appendChild(ns);
        }

        /* 1c) สมอง: สวิตช์ข้อมูลออนไลน์ และนำเข้าเอกสารให้มิ้มเรียน (ดู js/agent-online.js และ js/brain.js) */
        var bs = section('brain', 'สมอง');
        var onOn = false;
        try { onOn = localStorage.getItem('nino.agentOnline') === '1'; } catch (e) { onOn = false; }
        var oBtn = btn(onOn ? 'ข้อมูลออนไลน์: เปิด (กดเพื่อปิด)' : 'ข้อมูลออนไลน์: ปิด (กดเพื่อเปิด)', function () {
            try { localStorage.setItem('nino.agentOnline', onOn ? '0' : '1'); } catch (e) { /* ไม่มีที่เก็บ */ }
            render(sh, '');
        }, 'm-online');
        oBtn.setAttribute('aria-pressed', onOn ? 'true' : 'false');
        bs.appendChild(el('div', 'np-note', 'เมื่อเปิด คำถามเรื่องอากาศ ค่าเงิน สถานที่ หรือวิกิ จะส่งคำค้นไปยังบริการภายนอก (ค่าเริ่มต้นปิด)'));
        bs.appendChild(oBtn);
        var shelfCount = (root.ninoBrain && root.ninoBrain.shelfCount) ? root.ninoBrain.shelfCount() : 0;
        bs.appendChild(el('div', 'np-note', 'เอกสารที่มิ้มเรียนไว้: ' + shelfCount + ' รายการ'));
        var fileIn = el('input');
        fileIn.type = 'file';
        fileIn.accept = '.txt,.md,text/plain,text/markdown';
        fileIn.id = 'm-import-file';
        fileIn.style.display = 'none';
        fileIn.addEventListener('change', function () {
            var f = fileIn.files && fileIn.files[0];
            fileIn.value = '';
            if (!f) return;
            var reader = new FileReader();
            reader.onload = function () {
                var ok = !!(root.ninoBrain && root.ninoBrain.teach && root.ninoBrain.teach(String(reader.result || '')));
                if (typeof root.toast === 'function') root.toast(ok ? 'นำเข้าเอกสารแล้ว มิ้มจะค้นเนื้อหานี้ตามคำถาม' : 'ไฟล์สั้นเกินไปหรือว่างเปล่า ยังไม่ได้นำเข้า', ok ? 'ok' : 'warn');
                render(sh, '');
            };
            reader.onerror = function () { if (typeof root.toast === 'function') root.toast('อ่านไฟล์ไม่ได้', 'warn'); };
            reader.readAsText(f);
        });
        bs.appendChild(fileIn);
        bs.appendChild(btn('สอนมิ้ม: นำเข้าเอกสาร (.txt / .md)', function () { fileIn.click(); }, 'm-import'));
        sh.appendChild(bs);

        /* 2) โมเดลหลัก: ช่องพิมพ์ชื่อเอง */
        var prim = section('primary', 'โมเดลหลัก');
        var setRow = el('div', 'gp-bar');
        var input = el('input');
        input.id = 'm-custom';
        input.type = 'text';
        input.placeholder = 'พิมพ์ชื่อโมเดล เช่น gemini-2.5-flash';
        input.setAttribute('aria-label', 'พิมพ์ชื่อโมเดลหลัก');
        input.setAttribute('autocomplete', 'off');
        setRow.append(input, btn('ตั้งเป็นหลัก', function () {
            var v = input.value.trim();
            if (!validName(v)) return fail(sh, 'ชื่อโมเดลไม่ถูกต้อง (ใช้ได้เฉพาะตัวอักษร ตัวเลข . _ / -)');
            setPrimary(v);
        }, 'm-set'));
        prim.appendChild(setRow);
        sh.appendChild(prim);

        /* 3) Model Pool: อยู่ล่างสุดก่อนปุ่มปิด */
        var pl = section('pool', 'Model Pool (สำรอง เรียงตามลำดับ)');
        if (!pool.length) pl.appendChild(el('div', 'np-note', 'ยังไม่มีโมเดลในสำรอง'));
        pool.forEach(function (name, i) {
            var row = el('div', 'gd-item');
            row.appendChild(el('div', 'gd-title', (i + 1) + '. ' + name));
            var acts = el('div', 'gp-tools');
            acts.append(
                btn('ขึ้น', function () { movePool(i, -1); }, 'm-up-' + i),
                btn('ลง', function () { movePool(i, 1); }, 'm-down-' + i),
                btn('เอาออก', function () { removePool(i); }, 'm-rm-' + i)
            );
            row.appendChild(acts);
            pl.appendChild(row);
        });
        sh.appendChild(pl);

        if (provider !== 'gemini' && provider !== 'gemini-proxy')
            sh.appendChild(el('div', 'np-note', 'รายการนี้เป็นโมเดลของ Gemini: ถ้า Provider ปัจจุบันเป็น ' + provider + ' การเปลี่ยนค่าจะมีผลเมื่อกลับมาใช้ Gemini'));
        if (notice) sh.appendChild(el('div', 'np-note', notice));
        sh.appendChild(btn('ปิด', function () { sh.classList.remove('open'); }, 'm-close'));
    }

    function fail(sh, msg) { render(sh, msg); }
    function commit(sh, next, msg) {
        save(next);
        syncSettings(next);
        paintButton();
        render(sh, msg || 'บันทึกแล้ว มีผลกับการตอบครั้งถัดไป');
    }
    function setPrimary(name) {
        var sh = sheetEl();
        var c = cfg();
        commit(sh, Object.assign({}, c, { model: name }), 'ตั้ง ' + name + ' เป็นโมเดลหลักแล้ว');
    }
    function addPool(name) {
        var sh = sheetEl();
        var c = cfg();
        var pool = (c.modelList || []).slice();
        if (pool.indexOf(name) >= 0) return render(sh, 'อยู่ใน Pool แล้ว');
        pool.push(name);
        commit(sh, Object.assign({}, c, { modelList: pool }), 'เพิ่ม ' + name + ' ลงใน Pool แล้ว');
    }
    function removePool(i) {
        var sh = sheetEl();
        var c = cfg();
        var pool = (c.modelList || []).slice();
        if (pool.length <= 1) return render(sh, 'ต้องมีโมเดลอย่างน้อยหนึ่งตัวใน Pool จึงไม่ได้เอาออก');
        var name = pool.splice(i, 1)[0];
        commit(sh, Object.assign({}, c, { modelList: pool }), 'เอา ' + name + ' ออกจาก Pool แล้ว');
    }
    function movePool(i, dir) {
        var sh = sheetEl();
        var c = cfg();
        var pool = (c.modelList || []).slice();
        var j = i + dir;
        if (j < 0 || j >= pool.length) return;
        var t = pool[i]; pool[i] = pool[j]; pool[j] = t;
        commit(sh, Object.assign({}, c, { modelList: pool }), 'เปลี่ยนลำดับ Pool แล้ว');
    }

    function sheetEl() {
        var sh = document.getElementById(SHEET);
        if (!sh) {
            sh = el('div', 'nino-sheet');
            sh.id = SHEET;
            sh.setAttribute('role', 'dialog');
            sh.setAttribute('aria-label', 'เลือกโมเดล');
            document.body.appendChild(sh);
        }
        return sh;
    }

    function open() {
        subscribeNative(); /* ถ้าโมเดลในเครื่องโหลดหลังปุ่มสร้างแล้ว จะยังติดตามได้ */
        var sh = sheetEl();
        render(sh, '');
        sh.classList.add('open');
        /* ขอ llm.status จากแอป (ครั้งเดียวต่อการเปิดแอป) แล้วรายการโมเดลในเครื่องจะถูกวาดใหม่ผ่าน subscribe */
        try { if (root.NINOLocalLLM && root.NINOLocalLLM.status) root.NINOLocalLLM.status(); } catch (e) { /* ไม่มีแอป ไม่ต้องทำอะไร */ }
    }
    var subscribed = false;
    function subscribeNative() {
        if (subscribed || !root.NINOLocalLLM || typeof root.NINOLocalLLM.subscribe !== 'function') return;
        subscribed = true;
        root.NINOLocalLLM.subscribe(function () {
            var sh = document.getElementById(SHEET);
            if (sh && sh.classList.contains('open')) render(sh, '');
        });
    }

    function mount() {
        subscribeNative();
        var rrf = document.getElementById('rrf-btn');
        var mb = document.getElementById('music-btn');
        if (document.getElementById(BTN)) return true;
        var anchor = rrf || mb;
        if (!anchor || !anchor.parentNode) return false;
        var b = el('button', 'mb', 'โมเดล');
        b.id = BTN;
        b.type = 'button';
        b.setAttribute('aria-label', 'เลือกโมเดล');
        b.addEventListener('click', function (e) { e.stopPropagation(); open(); });
        anchor.parentNode.insertBefore(b, rrf || mb);
        paintButton();
        return true;
    }

    function waitMount() {
        if (mount()) return;
        var mo = new MutationObserver(function () { if (mount()) mo.disconnect(); });
        mo.observe(document.body, { childList: true, subtree: true });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', waitMount);
    else waitMount();

    root.ninoModelPicker = { open: open, setPrimary: setPrimary, addPool: addPool, removePool: removePool, movePool: movePool, validName: validName };
})(typeof window !== 'undefined' ? window : globalThis);
