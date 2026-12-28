/* NINO | ปุ่มเป็ด (DuckDuckGo): แผงค้นคู่กับปุ่ม G (แยกจากแผง G ไม่แก้โค้ด G)
 *  - เปิดคำค้นในกรอบ duckduckgo.com และมีลิงก์เปิดนอกแอปเสมอ เพราะกรอบอาจถูกบล็อก
 *  - "ค้นและดูผล" ใช้ ninoWeb.ddgHtml (ไม่ใช้คีย์) แสดงผลเป็นรายการ ทุกค่าใส่ด้วย textContent
 *  - "ส่งให้ NINO สรุป" ใส่ผลลงช่องพิมพ์ของแชตเท่านั้น ไม่เรียกเครือข่ายเพิ่ม
 *  - ไม่ค้นระหว่างพิมพ์ ค้นเมื่อกดเท่านั้น
 * ปุ่มเว็บ RRF และห้องเรียนยังไม่ได้เรียกแผงนี้โดยอัตโนมัติ (ใช้ ninoDuck.panel(q) ได้เมื่อต้องการ) */
(function (root) {
  'use strict';
  var BASE = 'https://duckduckgo.com/';
  var SHEET = 'nino-d-sheet';

  function destination(q) {
    q = String(q || '').trim();
    if (/^https?:\/\//i.test(q)) return q;
    return BASE + '?q=' + encodeURIComponent(q) + '&kl=th-th';
  }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = String(text);
    return n;
  }
  function btn(id, text) {
    var b = el('button', 'np-b', text);
    b.type = 'button';
    b.id = id;
    return b;
  }
  function sheet() {
    var sh = document.getElementById(SHEET);
    if (!sh) {
      sh = el('div', 'nino-sheet nino-sheet-full');
      sh.id = SHEET;
      sh.setAttribute('role', 'dialog');
      sh.setAttribute('aria-label', 'DuckDuckGo');
      document.body.appendChild(sh);
    }
    return sh;
  }
  function promptBox() { return document.getElementById('prompt-input'); }

  function showError(list, msg) {
    list.textContent = '';
    list.appendChild(el('div', 'np-note', msg));
  }

  function renderResults(list, rows) {
    list.textContent = '';
    if (!rows.length) { list.appendChild(el('div', 'np-note', 'ไม่พบผลลัพธ์จาก DuckDuckGo สำหรับคำนี้')); return; }
    rows.forEach(function (r) {
      var item = el('div', 'gd-item');
      var a = el('a', 'gd-title', r.title || r.url);
      a.href = r.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      item.appendChild(a);
      item.appendChild(el('div', 'gd-url', r.url));
      if (r.text) item.appendChild(el('div', 'gd-snip', r.text));
      list.appendChild(item);
    });
  }

  function build(sh, q) {
    sh.textContent = '';
    var bar = el('div', 'gp-bar');
    var input = el('input');
    input.id = 'gd-q';
    input.type = 'text';
    input.value = q;
    input.placeholder = 'ค้นหาด้วย DuckDuckGo';
    input.setAttribute('aria-label', 'ค้นหาด้วย DuckDuckGo');
    input.setAttribute('autocomplete', 'off');
    input.setAttribute('enterkeyhint', 'search');
    var go = btn('gd-go', 'ค้น');
    var close = btn('gd-x', 'ปิด');
    bar.append(input, go, close);

    var tools = el('div', 'gp-tools');
    var ask = btn('gd-ask', 'ค้นและดูผล');
    var send = btn('gd-send', 'ส่งให้ NINO สรุป');
    var ext = el('a', 'np-b', 'เปิด DuckDuckGo นอกแอป');
    ext.id = 'gd-ext';
    ext.target = '_blank';
    ext.rel = 'noopener noreferrer';
    tools.append(ask, send, ext);

    var note = el('div', 'np-note', 'DuckDuckGo อาจไม่แสดงในกรอบนี้ ถ้ากรอบว่าง ให้กดเปิดนอกแอป');
    var list = el('div');
    list.id = 'gd-list';
    list.setAttribute('aria-live', 'polite');
    var frame = el('iframe');
    frame.id = 'gd-frame';
    frame.title = 'DuckDuckGo';
    frame.referrerPolicy = 'no-referrer';
    frame.setAttribute('sandbox', 'allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox');
    frame.src = destination(q);
    sh.append(bar, tools, note, list, frame);

    var last = [];
    function go_(qq) {
      qq = String(qq || '').trim();
      frame.src = destination(qq);
      ext.href = destination(qq);
    }
    async function runAsk() {
      var qq = input.value.trim();
      if (!qq) { showError(list, 'พิมพ์คำค้นก่อนนะคะ'); return; }
      if (!root.ninoWeb || !root.ninoWeb.ddgHtml) { showError(list, 'ยังไม่พร้อมค้น ลองใหม่อีกครั้ง'); return; }
      list.textContent = 'กำลังค้นด้วย DuckDuckGo…';
      try {
        last = await root.ninoWeb.ddgHtml(qq);
        renderResults(list, last);
      } catch (e) {
        last = [];
        showError(list, 'ค้นไม่สำเร็จ: ' + String(e && e.message || e).slice(0, 160));
      }
    }
    go_(q);
    go.onclick = function () { go_(input.value); };
    input.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); go_(input.value); } };
    close.onclick = function () { sh.classList.remove('open'); };
    ask.onclick = runAsk;
    send.onclick = function () {
      var qq = input.value.trim();
      var p = promptBox();
      if (!p || !last.length) { showError(list, last.length ? 'ไม่พบช่องพิมพ์ของแชต' : 'กดค้นและดูผลก่อน แล้วค่อยส่งให้สรุป'); return; }
      var lines = last.map(function (r, i) { return (i + 1) + '. ' + r.title + ' (' + r.url + ')' + (r.text ? '\n   ' + r.text : ''); });
      p.value = 'ผลค้นจาก DuckDuckGo สำหรับ "' + qq + '" ช่วยสรุปให้หน่อย:\n' + lines.join('\n');
      p.dispatchEvent(new Event('input', { bubbles: true }));
      p.focus();
      sh.classList.remove('open');
    };
  }

  function panel(q) {
    var sh = sheet();
    build(sh, String(q || ''));
    sh.classList.add('open');
  }

  root.ninoDuck = { panel: panel, destination: destination };
})(typeof window !== 'undefined' ? window : globalThis);
