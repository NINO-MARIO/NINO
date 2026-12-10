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

    function render(sh, notice) {
        sh.textContent = '';
        var c = cfg();
        var pool = (c.modelList || []).slice();
        var provider = c.provider || 'gemini';

        sh.appendChild(el('h3', 'nino-sheet-title', 'โมเดล'));
        sh.appendChild(el('div', 'np-note', 'โมเดลหลัก: ' + (c.model || '(ยังไม่ตั้ง)')));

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
        sh.appendChild(setRow);

        sh.appendChild(el('h4', null, 'Model Pool (สำรอง เรียงตามลำดับ)'));
        if (!pool.length) sh.appendChild(el('div', 'np-note', 'ยังไม่มีโมเดลในสำรอง'));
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
            sh.appendChild(row);
        });

        sh.appendChild(el('h4', null, 'โมเดลที่ใช้ได้ (จากการค้นหาโมเดล)'));
        var cands = candidates().filter(function (m) { return m !== c.model; });
        if (!cands.length) sh.appendChild(el('div', 'np-note', 'ยังไม่มีโมเดลที่ค้นพบ กด "ค้นหา + ทดสอบโมเดล" ในหน้าตั้งค่า LLM Provider ก่อน'));
        cands.forEach(function (name) {
            var row = el('div', 'gd-item');
            row.appendChild(el('div', 'gd-title', name));
            var acts = el('div', 'gp-tools');
            acts.append(
                btn('ตั้งเป็นหลัก', function () { setPrimary(name); }),
                btn(pool.indexOf(name) >= 0 ? 'อยู่ใน Pool แล้ว' : 'เพิ่มใน Pool', function () { addPool(name); })
            );
            row.appendChild(acts);
            sh.appendChild(row);
        });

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
        var sh = sheetEl();
        render(sh, '');
        sh.classList.add('open');
    }

    function mount() {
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
