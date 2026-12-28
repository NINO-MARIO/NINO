/* NINO | เอฟเฟกต์กดปุ่มเดียวกันทั้งแอป (ไซไฟสไตล์อนิเมะ)
 *  - เส้นขาวแนวนอนพร้อมเงาสีฟ้า/ชมพูวิ่งจากซ้ายไปขวา แล้วปุ่มกระพริบ
 *  - ดักที่ระดับเอกสารครั้งเดียว ครอบคลุมปุ่มที่สร้างทีหลัง ไม่แตะตัวจัดการคลิกเดิม
 *  - ความปลอดภัย: กระพริบไม่เกิน 3 ครั้งต่อวินาที และปิดกระพริบเมื่อเครื่องตั้ง reduced-motion (ใน CSS)
 *  - ข้ามปุ่มที่ปิดใช้งาน และบริเวณที่ใส่ data-nofx */
(function (root) {
    'use strict';
    var FLASHES = 3, DURATION_MS = 1000;
    var SEL = 'button,[role="button"],.btn-tactile,a.np-b,a.nino-iconbtn';

    function target(e) {
        var t = e.target;
        if (!t || !t.closest) return null;
        var b = t.closest(SEL);
        if (!b || b.disabled || b.getAttribute('aria-disabled') === 'true') return null;
        if (b.closest('[data-nofx]')) return null;
        return b;
    }
    function clear(b) {
        if (b.__ninoFxT) { clearTimeout(b.__ninoFxT); b.__ninoFxT = 0; }
        var old = b.querySelector(':scope > .nino-fx-beam');
        if (old) old.remove();
        b.classList.remove('nino-fx', 'nino-fx-rel');
    }
    function play(b) {
        clear(b);
        if (getComputedStyle(b).position === 'static') b.classList.add('nino-fx-rel');
        var beam = document.createElement('span');
        beam.className = 'nino-fx-beam';
        beam.setAttribute('aria-hidden', 'true');
        ['w', 'c', 'm'].forEach(function (k) {
            var i = document.createElement('i');
            i.className = k;
            beam.appendChild(i);
        });
        b.appendChild(beam);
        void b.offsetWidth;
        b.classList.add('nino-fx');
        b.__ninoFxT = setTimeout(function () { clear(b); }, DURATION_MS + 80);
    }
    document.addEventListener('pointerdown', function (e) {
        var b = target(e);
        if (b) play(b);
    }, { capture: true, passive: true });
    document.addEventListener('click', function (e) {
        if (e.detail !== 0) return; // คลิกจากเมาส์/นิ้วเล่นไปแล้วตอน pointerdown
        var b = target(e);
        if (b) play(b);
    }, { capture: true, passive: true });

    root.ninoButtonFx = { FLASHES: FLASHES, DURATION_MS: DURATION_MS, play: play, clear: clear };
})(typeof window !== 'undefined' ? window : globalThis);
