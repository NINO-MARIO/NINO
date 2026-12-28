/* ปุ่มเปิด/ปิด Hybrid RRF วางทางซ้ายของปุ่มตัวโน้ต (#music-btn) ในแถบงานเดียวกัน
   ไม่แตะโค้ดของ music.js หรือ music-boost.js: แทรกปุ่มก่อนปุ่มตัวโน้ตเท่านั้น
   สถานะเก็บที่ localStorage 'nino.hybridRRF' ผ่าน window.ninoRRF.setEnabled (ค่าเริ่มต้นปิด) */
(function () {
    'use strict';
    var ID = 'rrf-btn';
    var STYLE_ID = 'rrf-btn-css';

    function addCss() {
        if (document.getElementById(STYLE_ID)) return;
        var st = document.createElement('style');
        st.id = STYLE_ID;
        st.textContent = '#rrf-btn{font:700 10px/1 system-ui,sans-serif;letter-spacing:.3px;color:#A79BB3;}' +
            '#rrf-btn[aria-pressed="true"]{color:#7fe7ff;border-color:#7fe7ff;box-shadow:0 0 10px rgba(127,231,255,.3);}';
        document.head.appendChild(st);
    }

    function paint(b) {
        var on = !!(window.ninoRRF && window.ninoRRF.enabled());
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
        b.title = on ? 'ค้นแบบผสม RRF: เปิดอยู่ (กดเพื่อปิด)' : 'ค้นแบบผสม RRF: ปิดอยู่ (กดเพื่อเปิด)';
    }

    function mount() {
        var mb = document.getElementById('music-btn');
        if (!mb || document.getElementById(ID)) return !!mb;
        if (!window.ninoRRF) return false;
        addCss();
        var b = document.createElement('button');
        b.id = ID;
        b.type = 'button';
        b.className = 'mb';
        b.setAttribute('aria-label', 'ค้นแบบผสม RRF');
        b.textContent = 'RRF';
        paint(b);
        b.addEventListener('click', function (e) {
            e.stopPropagation();
            window.ninoRRF.setEnabled(!window.ninoRRF.enabled());
            paint(b);
        });
        mb.parentNode.insertBefore(b, mb);
        return true;
    }

    function waitMount() {
        if (mount()) return;
        var mo = new MutationObserver(function () { if (mount()) mo.disconnect(); });
        mo.observe(document.body, { childList: true, subtree: true });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', waitMount);
    else waitMount();
})();
