/* NINO Console: one full-screen sheet with Terminal · Versions (Build/OTA) · Godview · Logs.
   Everything coming from the repo (commit messages, bundle names) is rendered with textContent, never innerHTML. */
(function () {
  'use strict';
  var N = window.NINO_NATIVE && window.ninoNative && window.ninoNative.call ? window.ninoNative : null;
  var root = null, panes = {}, tabs = {}, cur = 'versions', pushed = false, ignorePop = false, termView = null, logTimer = null, scheduled = false;
  var gv = { a: '', b: '', cmp: null, heat: false };
  function O() { return window.ninoOta; }
  function S() { return window.ninoSys; }
  function G() { return window.ninoGodview; }
  function say(m, t) { if (typeof toast === 'function') toast(m, t || 'ok'); }
  function safeLog(v, max) { return window.ninoObs && window.ninoObs.sanitize ? window.ninoObs.sanitize(v, max) : String(v == null ? '' : v).slice(0, max || 700); }

  var CSS = '#nino-console{position:fixed;inset:0;z-index:100000;display:none;flex-direction:column;background:#14111A;color:#E9E2EE;font:14px/1.45 system-ui,-apple-system,"Noto Sans Thai",sans-serif;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}' +
    '#nino-console.on{display:flex}#nino-console.peek{visibility:hidden}' +
    '#nino-console *{box-sizing:border-box}' +
    '.nc-top{display:flex;align-items:center;gap:8px;padding:8px 10px;border-bottom:1px solid #3A3145;background:#1D1824}' +
    '.nc-top b{font-size:15px}.nc-chip{font-size:11px;padding:2px 8px;border-radius:99px;border:1px solid #3A3145;color:#A79BB3;margin-left:auto;max-width:48vw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.nc-x{background:#272030;color:#E9E2EE;border:1px solid #3A3145;border-radius:8px;padding:6px 12px;font-size:14px}' +
    '.nc-tabs{display:flex;background:#1D1824;border-bottom:1px solid #3A3145}' +
    '.nc-tabs button{flex:1;padding:10px 4px;background:none;border:0;border-bottom:2px solid transparent;color:#A79BB3;font-size:13px}' +
    '.nc-tabs button.on{color:#FBF7FD;border-bottom-color:#F28AB2}' +
    '.nc-body{flex:1;min-height:0;position:relative}.nc-pane{position:absolute;inset:0;overflow:auto;padding:10px;display:none;-webkit-overflow-scrolling:touch}.nc-pane.on{display:block}' +
    '.nc-card{background:#1D1824;border:1px solid #3A3145;border-radius:10px;padding:10px;margin-bottom:10px}.nc-card h4{margin:0 0 6px;font-size:13px;color:#A79BB3;font-weight:600}' +
    '.nc-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.nc-row>*{flex:1 1 auto}' +
    '.nc-btn{padding:10px 12px;border-radius:8px;border:1px solid #3A3145;background:#272030;color:#E9E2EE;font-size:14px;min-height:40px}.nc-btn:disabled{opacity:.45}' +
    '.nc-btn.pri{background:#B8386F;border-color:#E8689C;color:#fff;font-weight:600}.nc-btn.warn{background:#9a6700;border-color:#bb8009;color:#fff}.nc-btn.dng{background:#da3633;border-color:#F26D78;color:#fff}.nc-btn.sm{padding:5px 9px;min-height:30px;font-size:12px}' +
    '.nc-big{width:100%;padding:14px;font-size:16px}' +
    '.nc-muted{color:#A79BB3;font-size:12px}.nc-pre{white-space:pre-wrap;word-break:break-word;font:12px/1.5 ui-monospace,Menlo,monospace;background:#14111A;border:1px solid #3A3145;border-radius:8px;padding:8px;margin:6px 0 0}' +
    '.nc-badge{display:inline-block;font-size:10px;padding:1px 6px;border-radius:99px;border:1px solid #3A3145;margin-left:4px;color:#A79BB3}.nc-badge.ok{color:#8FD3B0;border-color:#D9558A}.nc-badge.bad{color:#ff7b72;border-color:#da3633}.nc-badge.pin{color:#d29922;border-color:#9a6700}' +
    '.nc-ver{border:1px solid #3A3145;border-radius:8px;padding:8px;margin-bottom:6px;background:#14111A}.nc-ver.act{border-color:#E8689C;background:#0f1f14}.nc-ver .t{display:flex;gap:6px;align-items:center;flex-wrap:wrap}' +
    '.nc-st{display:flex;gap:8px;padding:5px 0;border-bottom:1px solid #272030;font-size:13px}.nc-st .i{width:18px;text-align:center}.nc-st .d{color:#A79BB3;font-size:12px}' +
    '.nc-term{display:flex;flex-direction:column;height:100%}.nc-out{flex:1;min-height:0;overflow:auto;background:#010409;padding:8px;font:12px/1.5 ui-monospace,Menlo,monospace;white-space:pre-wrap;word-break:break-all}' +
    '.nc-l.nc-cmd{color:#79c0ff}.nc-l.nc-note{color:#A79BB3}.nc-keys{display:flex;gap:6px;padding:6px;background:#1D1824;overflow-x:auto}.nc-keys button{padding:7px 12px;border-radius:6px;border:1px solid #3A3145;background:#272030;color:#E9E2EE;flex:0 0 auto}' +
    '.nc-in{display:flex;gap:6px;padding:6px;background:#1D1824;border-top:1px solid #3A3145}.nc-in .nc-ps{align-self:center;color:#8FD3B0;font:14px ui-monospace,monospace}.nc-in input{flex:1;min-width:0;background:#14111A;border:1px solid #3A3145;border-radius:6px;color:#FBF7FD;padding:9px;font:14px ui-monospace,Menlo,monospace}.nc-in button{padding:0 14px;border-radius:6px;border:1px solid #E8689C;background:#B8386F;color:#fff}' +
    '.nc-thumbs{display:flex;gap:8px;overflow-x:auto;padding-bottom:6px}.nc-th{flex:0 0 92px;border:2px solid #3A3145;border-radius:8px;overflow:hidden;background:#14111A;position:relative}.nc-th img{display:block;width:100%;height:150px;object-fit:cover;object-position:top}.nc-th.a{border-color:#F28AB2}.nc-th.b{border-color:#8FD3B0}.nc-th .c{font-size:10px;padding:3px;color:#A79BB3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.nc-th .tag{position:absolute;top:2px;left:2px;font-size:10px;padding:1px 5px;border-radius:99px;background:#F28AB2;color:#000}.nc-th.b .tag{background:#8FD3B0}' +
    '.nc-cmp{display:flex;gap:8px}.nc-cmp .p{flex:1;min-width:0;position:relative}.nc-cmp img{width:100%;display:block;border-radius:6px;border:1px solid #3A3145}.nc-cmp canvas{position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;border-radius:6px}' +
    '.nc-lg{font:11px/1.45 ui-monospace,Menlo,monospace;white-space:pre-wrap;word-break:break-word}.nc-lg .E{color:#ff7b72}.nc-lg .W{color:#d29922}.nc-lg .I{color:#E9E2EE}.nc-lg .D{color:#6e7681}' +
    '.nc-sel{background:#14111A;color:#E9E2EE;border:1px solid #3A3145;border-radius:6px;padding:6px}' +
    /* ความคมชัดและเป้ากด (44px ตามเกณฑ์การเข้าถึง): ลิงก์สารบัญเดิมเป็นสีน้ำเงินลิงก์ของเบราว์เซอร์ */
    '.nc-toc a{display:block;padding:12px 0;color:#F5B8D2;text-decoration:underline;text-underline-offset:3px}' +
    '#nino-console button,#nino-console input,#nino-console select{min-height:44px}' +
    '#nino-console button{min-width:44px}' +
    '#nino-console a.nc-btn{min-height:44px;display:inline-flex;align-items:center}' +
    '#nino-console .nc-tabs button{min-height:44px;min-width:44px}';

  function h(tag, props, kids) {
    var e = document.createElement(tag);
    if (props) Object.keys(props).forEach(function (k) {
      var v = props[k];
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
      else if (v !== false && v != null) e.setAttribute(k, v);
    });
    (kids || []).forEach(function (c) { if (c == null || c === false) return; e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  function card(title, kids) { return h('div', { class: 'nc-card' }, [title ? h('h4', { text: title }) : null].concat(kids || [])); }
  function when(ts) { try { return new Date(ts).toLocaleString('th-TH', { hour12: false, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } }
  function mb(n) { return (n / 1048576).toFixed(1) + ' MB'; }
  /* disables a button while its async handler runs; failures become toasts instead of silent no-ops */
  function act(btn, fn, label) {
    return function () {
      if (btn.disabled) return;
      var old = btn.textContent; btn.disabled = true; if (label) btn.textContent = label;
      Promise.resolve().then(fn).catch(function (e) { say('✗ ' + (e && e.message || e), 'err'); }).then(function () { btn.disabled = false; btn.textContent = old; });
    };
  }
  function button(text, cls, fn, label) { var b = h('button', { type: 'button', class: 'nc-btn ' + (cls || ''), text: text }); b.addEventListener('click', act(b, fn, label)); return b; }

  /* ---------- Versions ---------- */
  var remoteList = null, apkInfo = null, checkInfo = null;
  function stepIcon(s) { return { todo: '○', doing: '◐', done: '●', skip: '–', fail: '✗' }[s] || '○'; }

  async function renderVersions() {
    var P = panes.versions; P.textContent = '';
    if (!O() || !O().native) {
      P.appendChild(card('OTA / Build', [h('div', { text: 'ฟีเจอร์นี้ใช้ได้ในแอป NINO.apk (มีสะพานเนทีฟ). ในเบราว์เซอร์ ให้ commit แล้วรอ GitHub Pages deploy ตามเดิม — แต่ Terminal คำสั่ง nino, Godview (ไม่มีภาพจริง) และ Logs ใช้ได้' })]));
      return;
    }
    var s = O().state(); if (!s) { try { s = await O().refresh(); } catch (e) { P.appendChild(card('ข้อผิดพลาด', [h('div', { text: e.message })])); return; } }
    await O().buildInfo();
    var run = O().running(), sys = S(), st = sys.state();

    /* NINO asked for something */
    var rq = sys.pendingRequest();
    if (rq) P.appendChild(card('NINO ขอ ' + (rq.kind === 'build' ? 'Build' : 'ย้อนเวอร์ชัน'), [
      h('div', { text: rq.message || (rq.kind === 'build' ? 'AI ทำงานเสร็จแล้วและขอสร้างเวอร์ชันใหม่ทั้งแอป' : 'AI ขอย้อนกลับเวอร์ชันก่อนหน้า') }),
      h('div', { class: 'nc-row', style: 'margin-top:8px' }, [
        button(rq.kind === 'build' ? '✓ ยืนยัน Build' : '✓ ยืนยันย้อน', 'pri', function () { sys.clearRequest(); return rq.kind === 'build' ? sys.build({ message: rq.message }) : sys.step(-1); }),
        button('ปฏิเสธ', '', function () { sys.clearRequest(); })])]));

    /* now running */
    P.appendChild(card('กำลังใช้งาน', [
      h('div', {}, [h('b', { text: run.builtin ? 'builtin (ติดมากับ APK)' : run.id }), s.pending ? h('span', { class: 'nc-badge pin', text: 'รอยืนยันสุขภาพ' }) : h('span', { class: 'nc-badge ok', text: 'ปกติ' })]),
      h('div', { class: 'nc-muted', text: 'v' + (run.version || '?') + ' · run ' + (run.run || '-') + (run.commit ? ' · ' + run.commit.slice(0, 7) : '') + ' · เก็บไว้ ' + s.history.length + ' เวอร์ชัน (' + mb(s.bytes) + ') · ' + (s.requireSignature ? 'บังคับลายเซ็น' : 'โหมด debug: ไม่บังคับลายเซ็น') }),
      s.lastRollback ? h('div', { class: 'nc-muted', style: 'color:#d29922', text: 'ถอยกลับอัตโนมัติล่าสุด: ' + s.lastRollback }) : null,
      h('div', { class: 'nc-row', style: 'margin-top:8px' }, [
        (function () { var b = button('ย้อนกลับ' + (s.back ? ' (' + s.back + ')' : ''), '', function () { return sys.step(-1, say); }); if (!s.back) b.disabled = true; return b; })(),
        (function () { var b = button('ถัดไป ', '', function () { return sys.step(1, say); }); if (!s.next) b.disabled = true; return b; })()])]));

    /* build */
    var buildKids = [];
    var bb = button(st.running ? (st.armed ? 'รอ NINO ทำงานเสร็จ…' : 'กำลัง Build…') : 'Build & รีบูตทั้งแอป', 'pri nc-big', function () { return sys.build({ log: say }); });
    if (st.running) bb.disabled = true;
    buildKids.push(bb);
    buildKids.push(h('div', { class: 'nc-muted', style: 'margin-top:6px', text: 'กดแล้วรอ NINO ทำงานเสร็จ → จับภาพก่อน → commit งานค้าง → รอ CI → ดาวน์โหลด+ตรวจลายเซ็น → รีบูตทั้งแอป → จับภาพหลังแล้วเทียบ' }));
    if (st.running) buildKids.push(button('ยกเลิก', 'dng sm', function () { sys.cancelBuild(); }));
    if (st.steps.length) {
      var list = h('div', { style: 'margin-top:8px' });
      st.steps.forEach(function (x) { list.appendChild(h('div', { class: 'nc-st' }, [h('span', { class: 'i', text: stepIcon(x.status) }), h('div', {}, [h('div', { text: x.label }), x.detail ? h('div', { class: 'd', text: x.detail }) : null])])); });
      buildKids.push(list);
    }
    if (st.error) buildKids.push(h('div', { style: 'color:#ff7b72;margin-top:6px', text: '✗ ' + st.error }));
    var auto = h('label', { class: 'nc-muted', style: 'display:flex;gap:8px;margin-top:8px;align-items:center' }, [h('input', { type: 'checkbox' }), 'ให้ NINO สั่ง Build/ย้อนเวอร์ชันและรีบูตเองได้ (ปกติปิด: ต้องกดยืนยัน)']);
    auto.firstChild.checked = sys.autoOn();
    auto.firstChild.addEventListener('change', function (e) { sys.setAuto(e.target.checked); });
    buildKids.push(auto);
    P.appendChild(card('Build', buildKids));

    /* result of the last build */
    var res = sys.lastResult();
    if (res) P.appendChild(card(res.ok ? '✓ ผลหลังอัปเดต' : 'ผลหลังอัปเดต', [
      h('pre', { class: 'nc-pre', text: res.text || '(ไม่มีรายละเอียด)' }),
      h('div', { class: 'nc-row', style: 'margin-top:8px' }, [
        button('ใช้ต่อ', 'pri', function () { sys.dismissResult(); }),
        button('ย้อนกลับ', 'warn', function () { sys.dismissResult(); return sys.step(-1, say); }),
        res.after ? button('ดูใน Godview', '', function () { gv.a = res.before || ''; gv.b = res.after; gv.cmp = null; open('godview'); }) : null])]));

    /* update check */
    var upKids = [];
    upKids.push(button('ตรวจเวอร์ชันใหม่', '', async function () { checkInfo = await O().check(); render(); }));
    if (checkInfo) {
      upKids.push(h('div', { class: 'nc-muted', style: 'margin-top:6px', text: checkInfo.pointer ? 'ล่าสุด: ' + checkInfo.pointer.tag + ' (v' + (checkInfo.pointer.version || '?') + ', run ' + (checkInfo.pointer.run || '-') + ')' : 'ยังไม่มีเวอร์ชัน OTA ใน GitHub (ต้อง commit/รัน CI ก่อน)' }));
      if (checkInfo.available) upKids.push(button('ติดตั้งและรีบูต', 'pri', function () { return sys.updateLatest(say); }));
      else if (checkInfo.pointer) upKids.push(h('div', { class: 'nc-muted', text: 'คุณใช้เวอร์ชันล่าสุดอยู่แล้ว' }));
    }
    P.appendChild(card('อัปเดตจาก GitHub', upKids));

    /* history */
    var hist = h('div');
    var rows = [{ id: 'builtin', version: run.builtin ? run.version : (self.NINO_VERSION || ''), message: 'ติดมากับ APK', builtin: true }].concat(s.history.slice().reverse());
    rows.forEach(function (m) {
      var isAct = s.active === m.id;
      var t = h('div', { class: 't' }, [h('b', { text: m.builtin ? 'builtin' : m.id }), m.version ? h('span', { class: 'nc-muted', text: 'v' + m.version }) : null,
        isAct ? h('span', { class: 'nc-badge ok', text: 'ใช้อยู่' }) : null, m.bad ? h('span', { class: 'nc-badge bad', text: 'เปิดไม่ผ่าน' }) : null,
        m.pinned ? h('span', { class: 'nc-badge pin', text: 'ปักหมุด' }) : null, !m.builtin ? h('span', { class: 'nc-badge' + (m.signed ? ' ok' : ''), text: m.signed ? 'signed' : 'unsigned' }) : null]);
      var el = h('div', { class: 'nc-ver' + (isAct ? ' act' : '') }, [t,
        h('div', { class: 'nc-muted', text: (m.run ? 'run ' + m.run + ' · ' : '') + (m.installedAt ? when(m.installedAt) + ' · ' : '') + (m.size ? mb(m.size) + ' · ' : '') + String(m.message || '').slice(0, 90) })]);
      if (!isAct) {
        var r = h('div', { class: 'nc-row', style: 'margin-top:6px' });
        r.appendChild(button('ใช้เวอร์ชันนี้', 'sm', function () { if (!window.confirm('รีบูตแอปเพื่อใช้ ' + m.id + ' ?')) return; return sys.use(m.id, say); }));
        if (!m.builtin) {
          r.appendChild(button(m.pinned ? 'เลิกปักหมุด' : 'ปัก', 'sm', async function () { await O().pin(m.id, !m.pinned); render(); }));
          r.appendChild(button('ลบ', 'sm dng', async function () { if (!window.confirm('ลบ ' + m.id + ' ออกจากเครื่อง?')) return; await O().remove(m.id); render(); }));
        }
        el.appendChild(r);
      }
      hist.appendChild(el);
    });
    P.appendChild(card('เวอร์ชันในเครื่อง (ล่าสุดอยู่บน)', [hist]));

    /* remote */
    var rem = [button(remoteList ? 'โหลดรายการใหม่' : 'ดูเวอร์ชันเก่าบน GitHub', '', async function () { remoteList = await O().remote(); render(); })];
    if (remoteList) {
      if (!remoteList.length) rem.push(h('div', { class: 'nc-muted', text: 'ยังไม่มีรีลีส web-* บน GitHub' }));
      remoteList.forEach(function (x) {
        var row = h('div', { class: 'nc-ver' }, [h('div', { class: 't' }, [h('b', { text: x.tag }), x.installed ? h('span', { class: 'nc-badge ok', text: 'อยู่ในเครื่องแล้ว' }) : null]), h('div', { class: 'nc-muted', text: (x.publishedAt || '').slice(0, 16).replace('T', ' ') + ' · ' + String(x.name || '').slice(0, 70) })]);
        if (!x.installed) { var ib = button('ดาวน์โหลดเก็บไว้', 'sm', async function () { await O().install(x.tag, { allowOlder: true }); remoteList = await O().remote(); render(); }); row.appendChild(h('div', { style: 'margin-top:6px' }, [ib])); }
        rem.push(row);
      });
    }
    P.appendChild(card('ย้อนดูเวอร์ชันที่เคยทำ (จาก GitHub)', rem));

    /* native apk */
    var ak = [button('ตรวจ APK ใหม่ (ส่วนเนทีฟ)', '', async function () { apkInfo = await O().apkCheck(); render(); })];
    if (apkInfo) {
      ak.push(h('div', { class: 'nc-muted', style: 'margin-top:6px', text: 'ติดตั้งอยู่: ' + apkInfo.installedName + ' (code ' + apkInfo.installedCode + ')' + (apkInfo.apk ? ' · ล่าสุด: v' + apkInfo.apk.versionName + ' (code ' + apkInfo.apk.versionCode + ')' : ' · ยังไม่มี APK ในรีลีส nino-latest') }));
      if (apkInfo.newer) ak.push(button('ดาวน์โหลดและติดตั้ง APK', 'warn', async function () {
        if (!window.confirm('ติดตั้ง APK v' + apkInfo.apk.versionName + ' ?\nAndroid จะขอให้กดยืนยันอีกครั้ง และแอปจะรีสตาร์ต')) return;
        await O().apkInstall(function (p) { /* progress shown by the button label below */ });
        say('ส่งให้ตัวติดตั้งของ Android แล้ว — กดยืนยัน', 'ok');
      }));
    }
    ak.push(h('div', { class: 'nc-muted', style: 'margin-top:6px', text: 'ใช้เมื่อมีการแก้ Kotlin/Java (โฟลเดอร์ android/) — แก้เฉพาะหน้าเว็บไม่ต้องใช้ปุ่มนี้ เพราะ Build ด้านบนอัปเดตหน้าเว็บให้เลย' }));
    P.appendChild(card('ส่วนเนทีฟ (APK)', ak));
  }

  /* ---------- Godview ---------- */
  function heatCanvas(px) {
    var c = document.createElement('canvas'); c.width = px.w; c.height = px.h;
    var g = c.getContext('2d'), id = g.createImageData(px.w, px.h);
    for (var i = 0; i < px.mask.length; i++) if (px.mask[i]) { id.data[i * 4] = 255; id.data[i * 4 + 1] = 60; id.data[i * 4 + 2] = 60; id.data[i * 4 + 3] = 170; }
    g.putImageData(id, 0, 0);
    return c;
  }
  function renderGodview() {
    var P = panes.godview; P.textContent = '';
    var g = G(); if (!g) { P.appendChild(card('Godview', [h('div', { text: 'ยังไม่พร้อม' })])); return; }
    var lab = h('input', { class: 'nc-sel', placeholder: 'ชื่อภาพ (เช่น ก่อนแก้ปุ่ม)', style: 'flex:2;min-width:0' });
    P.appendChild(card('จับภาพหน้าจอ', [h('div', { class: 'nc-row' }, [lab, button('จับภาพ', 'pri', async function () { var s = await g.snap(lab.value); say('จับภาพแล้ว ' + s.id + (s.dom.issues.length ? ' · พบ ' + s.dom.issues.length + ' ปัญหา' : '')); render(); })]),
      h('div', { class: 'nc-muted', style: 'margin-top:6px', text: (N ? 'จับพิกเซลจริงของหน้าจอ (PixelCopy) ' : 'เบราว์เซอร์: ไม่มีภาพจริง — ตรวจโครงสร้างอย่างเดียว ') + '· ซ่อนหน้าต่างนี้ชั่วคราวระหว่างจับ' })]));
    var list = g.list();
    var th = h('div', { class: 'nc-thumbs' });
    list.forEach(function (x) {
      var cls = 'nc-th' + (gv.a === x.id ? ' a' : gv.b === x.id ? ' b' : '');
      var el = h('div', { class: cls }, [x.url ? h('img', { src: x.url, loading: 'lazy', alt: '' }) : h('div', { style: 'height:150px;display:flex;align-items:center;justify-content:center;color:#6e7681;font-size:11px', text: 'ไม่มีภาพ' }),
        gv.a === x.id ? h('span', { class: 'tag', text: 'ก่อน' }) : gv.b === x.id ? h('span', { class: 'tag', text: 'หลัง' }) : null,
        h('div', { class: 'c', text: (x.label || x.id) + ' · ' + x.dom.issues.length + '!' })]);
      el.addEventListener('click', function () {
        if (gv.a === x.id) gv.a = ''; else if (gv.b === x.id) gv.b = '';
        else if (!gv.a) gv.a = x.id; else if (!gv.b) gv.b = x.id; else { gv.a = x.id; gv.b = ''; }
        gv.cmp = null; renderGodview();
      });
      th.appendChild(el);
    });
    P.appendChild(card('ภาพที่เก็บไว้ — แตะเลือก "ก่อน" แล้ว "หลัง"', [list.length ? th : h('div', { class: 'nc-muted', text: 'ยังไม่มีภาพ' }),
      h('div', { class: 'nc-row', style: 'margin-top:8px' }, [
        (function () { var b = button('เทียบก่อน/หลัง', 'pri', async function () { gv.cmp = await g.compare(gv.a, gv.b); renderGodview(); }); if (!(gv.a && gv.b)) { /* default compares the two newest */ if (list.length < 2) b.disabled = true; } return b; })(),
        button('ตรวจหน้าจอตอนนี้', '', function () { var d = g.dom(); gv.cmp = { text: g.describe({ id: 'now', label: 'ตอนนี้', t: Date.now(), version: self.NINO_VERSION, bundle: O() && O().native ? O().running().id : '', dom: d }), a: null, b: null, px: null }; renderGodview(); }),
        gv.b || gv.a ? button('ลบที่เลือก', 'dng sm', function () { [gv.a, gv.b].forEach(function (i) { if (i) g.remove(i); }); gv.a = gv.b = ''; gv.cmp = null; renderGodview(); }) : null])]));
    if (gv.cmp) {
      var c = gv.cmp, kids = [];
      if (c.a && c.b && (c.a.url || c.b.url)) {
        var pa = h('div', { class: 'p' }, [c.a.url ? h('img', { src: c.a.url, alt: 'ก่อน' }) : null, h('div', { class: 'nc-muted', text: 'ก่อน · ' + (c.a.label || c.a.id) })]);
        var pb = h('div', { class: 'p' }, [c.b.url ? h('img', { src: c.b.url, alt: 'หลัง' }) : null, h('div', { class: 'nc-muted', text: 'หลัง · ' + (c.b.label || c.b.id) })]);
        if (gv.heat && c.px) pb.appendChild(heatCanvas(c.px));
        kids.push(h('div', { class: 'nc-cmp' }, [pa, pb]));
        if (c.px) kids.push(h('div', { class: 'nc-row', style: 'margin-top:8px' }, [button(gv.heat ? 'ซ่อน heatmap' : 'แสดง heatmap ส่วนที่เปลี่ยน', 'sm', function () { gv.heat = !gv.heat; renderGodview(); })]));
        if (c.b.url) kids.push(h('div', { class: 'nc-row', style: 'margin-top:6px' }, [button('ส่งภาพ "หลัง" ให้ AI ในข้อความถัดไป', 'sm', function () { return g.attachToChat(c.b.id).then(function () { say('แนบภาพแล้ว — พิมพ์ข้อความถึง NINO ได้เลย'); }); })]));
      }
      kids.push(h('pre', { class: 'nc-pre', text: c.text }));
      P.appendChild(card('ผลวิเคราะห์', kids));
    }
  }

  /* ---------- Logs ---------- */
  async function renderLogs() {
    var P = panes.logs;
    if (!P._built) {
      P._built = true;
      P.appendChild(h('div', { id: 'nc-crash' }));
      var lvl = h('select', { class: 'nc-sel', id: 'nc-lvl' }, ['D', 'I', 'W', 'E'].map(function (x) { return h('option', { value: x, text: { D: 'ทั้งหมด', I: 'info+', W: 'เตือน+', E: 'error' }[x] }); }));
      lvl.value = 'I'; lvl.addEventListener('change', renderLogs);
      P.appendChild(h('div', { class: 'nc-row', style: 'margin-bottom:8px' }, [lvl, button('รีเฟรช', 'sm', renderLogs), button('คัดลอกรายงานวินิจฉัย', 'sm pri', async function () { var t = await window.ninoObs.report(); try { await navigator.clipboard.writeText(t); say('คัดลอกแล้ว — วางให้ AI ได้เลย'); } catch (e) { say('คัดลอกไม่ได้ ใช้ nino diag ในเทอร์มินัลแทน', 'err'); } })]));
      P.appendChild(card('ตัวชี้วัด', [h('div', { id: 'nc-met', class: 'nc-pre', text: '…' })]));
      P.appendChild(card('Log เนทีฟ + JS', [h('div', { id: 'nc-lg', class: 'nc-lg', text: '…' })]));
    }
    if (!N) { P.querySelector('#nc-lg').textContent = 'ไม่มี log เนทีฟในเบราว์เซอร์ — แสดง error ของหน้าเว็บแทน\n' + window.ninoObs.ring().slice(-60).map(function (x) { return new Date(x.t).toISOString().slice(11, 19) + ' ' + safeLog(x.l, 8) + '/' + safeLog(x.tag, 64) + ': ' + safeLog(x.msg, 700).split(' ⏎ ')[0]; }).join('\n'); return; }
    var level = P.querySelector('#nc-lvl').value;
    try {
      var lg = await N.call('log.tail', { n: 150, level: level }), box = P.querySelector('#nc-lg'); box.textContent = '';
      lg.lines.forEach(function (x) { box.appendChild(h('div', { class: safeLog(x.l, 8), text: new Date(x.t).toISOString().slice(11, 19) + ' ' + safeLog(x.l, 8) + '/' + safeLog(x.tag, 64) + ': ' + safeLog(x.msg, 1500) })); });
      if (!lg.lines.length) box.textContent = '(ว่าง)';
      var m = (await N.call('metrics')).metrics, c = m.counters || {};
      P.querySelector('#nc-met').textContent = 'เปิดมาแล้ว ' + m.uptimeSec + ' วิ · JVM ' + m.jvmUsedMb + '/' + m.jvmMaxMb + ' MB · native heap ' + m.nativeHeapMb + ' MB · RAM เครื่องว่าง ' + m.deviceAvailMb + ' MB' + (m.deviceLowMemory ? ' (ใกล้เต็ม!)' : '') + '\nbundle ' + m.activeBundle + ' · เก็บ ' + mb(m.bundleBytes) + ' · ' + (m.webview || '') + '\n' + Object.keys(c).sort().map(function (k) { return k + '=' + c[k]; }).join('  ');
      var cr = (await N.call('log.crash')).crash, cb = P.querySelector('#nc-crash'); cb.textContent = '';
      if (cr) cb.appendChild(card('แอปเคยแครชครั้งก่อน', [h('pre', { class: 'nc-pre', text: safeLog(cr, 1800) }), h('div', { class: 'nc-row', style: 'margin-top:6px' }, [
        button('คัดลอกทั้งฉบับ', 'sm', async function () { await navigator.clipboard.writeText(safeLog(cr, 1800)); say('คัดลอกแล้ว'); }), button('ล้างรายงาน', 'sm', async function () { await N.call('log.clearCrash'); renderLogs(); })])]));
    } catch (e) { P.querySelector('#nc-lg').textContent = 'อ่าน log ไม่ได้: ' + safeLog(e.message, 300); }
  }

  /* ---------- เอกสารภาพรวมระบบ (สำเนา) ----------
     ต้นฉบับแก้ได้ใน Claude Doc. วิธีซิงก์: คัดลอกเนื้อหาจาก Doc มาวางใน DOC_LINES แล้วเปลี่ยน DOC_SYNC.
     บรรทัดที่ขึ้นต้น "@ " เป็นหมวด "# " เป็นหัวเรื่อง "## " เป็นบท (ขึ้นในสารบัญ) "- " เป็นรายการ "1. " เป็นรายการลำดับ ที่เหลือเป็นย่อหน้า */
  var DOC_SYNC = '2026-12-01';
  var DOC_LIVE = 'https://claude.ai/artifact/Mm3DUxkAsRLcTGUR1eboZi';
  var DOC_LINES = [
    '# NINO: ภาพรวมระบบทั้งหมด',
    'วันที่ 2026-12-01',
    '@ หมวดที่ 1 · ภาพรวม',
    '## ภาพรวมและทิศทางปัจจุบัน',
    'NINO คือแอปแชทที่รวมหลายเกมไว้ในที่เดียว ตัวแอปเป็นหน้าเว็บหน้าเดียว (index.html) ห่อด้วย Android WebView เป็น APK และรับอัปเดตผ่าน OTA จากรีโป NINO/NINO บน GitHub',
    'รุ่นกำเนิดคือ Gen 2 เลขเวอร์ชันเว็บคือ 1.0.0 และ bridge API คือ 2 ตามไฟล์ version.js',
    'ทิศทางที่เจ้าของแอปบอกไว้: อนาคตแอปอาจขยายเป็นแอปแก้ไขเกมด้วย คอนโซล UI และระบบจะถูกอัปเกรดให้สวยและฉลาดขึ้น โดยรีโนเวทแบบไม่กระทบของเดิม เอกสารนี้ยังไม่ตัดสินทิศทางนั้น',
    '## โครงสร้างแอป',
    'ชั้นบนสุดคือ APK ที่มี WebView เปิด index.html ซึ่งเป็นหน้าเดียวของแอป ชั้นนี้ไม่มีการแยกเฟรมเวิร์ก ไฟล์ถูกโหลดเป็นแท็ก script ตามลำดับใน index.html (ลำดับจริงอยู่ในหัวข้อลำดับโหลดของ NOW.md)',
    '1. ชั้นเริ่มต้นและระบบ: version.js, js/obs.js, lock.js, self-upgrade.js, nino-agent.js, github-agent.js, revive.js',
    '2. ชั้นข้อมูลและโมเดล: js/config.js, js/memory.js, js/llm-providers.js, js/local-llm.js, local-ai/ (จุดเชื่อม Local AI)',
    '3. ชั้นหน้าจอและอินพุต: js/ui-render.js, js/ui-input.js, js/ui-tools.js, js/ui-dock.js, app.js (จุดรวมที่ผูกปุ่มเข้ากับโมดูลอื่นและโหลดสุดท้ายก่อน drawer-orbit.js กับ llm-hub.js)',
    '4. ชั้นเกมและโหมด: js/outlaw.js, js/amongai.js, js/scenes.js, js/roleplay.js, js/classroom.js, games/nds, games/outlaw',
    '5. ชั้นเอนจินแชทภาษาไทย: โฟลเดอร์ mim/ (ตัวค้นคืน ความตั้งใจ การเรียบเรียงประโยค และแหล่งข้อมูล)',
    '6. ชั้นอัปเดตและแจ้งเตือน: js/ota.js, update-notifier.js, js/native-bridge.js',
    'แอป Android อยู่ในโฟลเดอร์ android/ โดย OtaCore.java ดึงไฟล์เว็บจาก GitHub Release และ BundleStore.java เก็บรุ่นย้อนกลับได้ ตัวตรวจทั้งหมดอยู่ใน tools/ ไฟล์ป้องกันที่ AI แก้เองไม่ได้ (ล็อก) มีรายการเต็มใน NOW.md',
    '@ หมวดที่ 2 · เกมและโหมด',
    '## เกมและโหมดในแอปแชท',
    'แอปนี้เป็นแชทที่เปิดโหมดต่างๆ ได้ โดยเกมที่ใช้แล้วคือ Outlaw และ AmongAI',
    '- Outlaw (games/outlaw): เกมเบราว์เซอร์มีเสียงและบรรยากาศ มีระบบเสียง Web Audio และตัวสังเคราะห์เสียงของเกม ขณะนี้มีปัญหาเสียงเล็กและเฟรมหลุดตามการวัดของบางเครื่อง ยังอยู่ระหว่างการวิเคราะห์',
    '- AmongAI (js/amongai.js, js/amongai-core.js): กติกาของเกมยังไม่ได้ตรวจในรอบนี้',
    '- โหมดอื่นที่มีไฟล์เฉพาะ (เท่าที่ปรากฏในลำดับโหลด): scenes.js (ฉาก), roleplay.js (สวมบท), classroom.js (ห้องเรียน), workshop.js, research.js, learn.js',
    '- ห้องสมุด (js/shelf.js) เก็บสกิลและเล่ม มีหน้าตามหมวด เช่น งานโค้ด และอื่นๆที่จัดเป็นชั้นไม้แบบมีมิติ สันหนังสือแบ่งตามสี (แดง เหลือง เขียว)',
    'รายชื่อนี้มาจากลำดับโหลดและชื่อหมวดสกิล ยังไม่ได้ทดสอบทุกโหมดในรอบนี้',
    '@ หมวดที่ 3 · ระบบและการทำงาน',
    '## คอนโซล ระบบ OTA และ APK',
    'คอนโซล (แท็บ Terminal, Versions, Godview, Logs, เอกสาร) เปิดจากปุ่ม #nd-console โค้ดอยู่ใน js/console-ui.js ซึ่งมี CSS เป็นสตริงฝังอยู่ในไฟล์เดียวกัน สถานะใน main ยังเป็นแบบราบ ไม่มีเอฟเฟกต์ตกแต่ง',
    'OTA (อัปเดตไม่ต้องติดตั้ง APK ใหม่): แอปดึงไฟล์เว็บจาก GitHub Release ชื่อ web-latest และตรวจเวอร์ชันด้วยเลข run ของ CI ไม่ใช่เลขเวอร์ชัน เก็บเวอร์ชันของแอปไว้สูงสุด 12 ชุด สามารถย้อนกลับได้เมื่อชุดใหม่ล้ม',
    'APK: แอปฝังเว็บทั้งชุดไว้ในตัวเอง (ประมาณ 19.8 MB ในนั้น games/outlaw เป็น 15.9 MB) รหัส OTA ถูกฝังตอน build จาก BuildConfig.NINO_REPO ซึ่งตรึงกับรีโปที่ build',
    'สิ่งที่ค้างอยู่: รีลีสเก่า 24 รายการยังคงอยู่ ยังไม่ได้ลบ รอการตัดสินใจจากเจ้าของ และรีโปต้องมีการอนุมัติ Gate ของ OTA และ APK ต้องตัดสินก่อนการลบ',
    '## โมเดล LLM และการค้นหาโมเดล',
    'ผู้ให้บริการโมเดล 3 เจ้าคือ Gemini (ค่าเริ่มต้น), Local AI (OpenAI-compatible บนเครื่องหรือเครือข่าย), และ 9arm',
    '- 9arm: ใช้ gateway.9arm.co โมเดลเริ่มต้น qwen3.8-27b-fp8',
    '- โมเดลในเครื่อง (ตัวเลือกในแอป): Gemma 3 270M IT (IQ2_XXS) ขนาด 180 MB, Qwen2.5 0.5B Instruct (Q2_K) ขนาด 415 MB และ SakThai Coder 1.5B (Q4_K_M) ขนาด 1.1 GB มีสวิตช์เปิด/ปิดการใช้โมเดลในแท็บ LLM (ค่าเริ่มต้นเปิด) ไม่มีปุ่มรวมกับมิ้มแล้ว',
    '- เทอร์มินัล (>_): คำสั่ง agent <ข้อความ> ให้เอเจนต์เสนอคำสั่งเป็นปุ่ม รันเฉพาะเมื่อกดยืนยัน (คำสั่งอันตรายต้องกดสองครั้ง) คำสั่งที่ออกนอกพื้นที่ของแอปถูกปฏิเสธ',
    '- หน้าตั้งค่า ตั้ง API คีย์ได้ที่หน้าตั้งค่า (เก็บในเครื่องโดยไม่ส่งคีย์กลับหรือเปิดเผยในแชท)',
    'หน้า “ค้นหาโมเดล” ในการตั้งค่ามีปุ่ม “ค้นหา + ทดสอบโมเดล” และช่อง Model Pool เก็บรายชื่อโมเดล เป็นข้อความที่ผู้ใช้ต้องการให้ระบบทำงานเองเบื้องหลังโดยไม่ต้องกดติดต่อกันทุกครั้ง แต่ยังไม่ได้ตรวจในรอบนี้ว่าทำได้แล้วหรือยัง',
    '## ห้องสมุด ความจำ และ UI',
    '- ห้องสมุด NINO (js/shelf.js) แสดงสกิลเป็นสันหนังสือ 37 เล่ม ทุกเล่มอยู่ระดับสีเขียว (ตาม nino lib ในเทอร์มินัล)',
    '- ความจำ (js/memory.js, js/chat-memory.js, js/threads.js, js/notes.js) แยกตามหัวข้อ: ความจำของแชท เธรด โน้ต และสถานะของความจำแต่ละอัน ยังไม่ได้ตรวจประสิทธิภาพในรอบนี้',
    '- หน้าตั้งค่า (ตั้งโมเดล คีย์ API) เป็นโมดัลแยกต่างหาก เปิดด้วยปุ่ม ตั้งค่า และความสวยงามของแต่ละหน้าจะต่างกัน (แชทหลัก คอนโซลคอมมาตรฐานร่วมกันชัด)',
    '- การวัดภาพล่าสุด (วันที่ 1 ธันวาคม 2026, 390 px): ห้องสมุดมีเงา 136 จุดและไล่สี 97 จุด ส่วนหน้าตั้งค่าและคอนโซลไม่มีเลย ความสวยงามของหน้าตั้งค่าไม่ได้วัดเป็นความสวยตามความพอใจผู้ใช้',
    '@ หมวดที่ 4 · การตรวจและความเสี่ยง',
    '## การตรวจและเครื่องมือ CI',
    'ด่านก่อนส่งงานต้องรันผ่านทุกครั้ง และรายงานผลจริง (รันบนสาขา console-3d ที่ยังไม่ push; บน main a31b371 check --strict ผ่าน 669 เหมือนกัน)',
    '- node tools/check.js --strict: ผ่าน 669 จาก 669 (ด่านสถิต)',
    '- tools/ci-gate.sh: ผ่าน 42 ไม่ผ่าน 0',
    '- tools/verify-all.sh: ALL GREEN, ผ่าน 204 ล้ม 0',
    '- tools/test/drawer-orbit.test.js: ผ่าน 32 ล้ม 0',
    'การสร้างและตรวจแมนิเฟสต์: หลังแก้ไฟล์รันไปบางตัว ต้องรัน node tools/make-now.js และ python3 tools/make-manifests.py (เคยพลาดมาแล้วผ่านสถานะต่ำกว่า)',
    'GitHub Actions (.github/workflows): android.yml (ตรวจ → แผน → เว็บ/OTA → APK), unpack-zip.yml (แตก NINO.zip ลงรีโป, รันด่านก่อน), android-keystore.yml, nds-room-tests.yml, nds-wasm.yml สำเนาของ workflow อยู่ที่ android/ci/ ด้วย',
    'ไฟล์ป้องกัน (ล็อก) แก้ไขได้แต่ต้องรอการอนุมัติจากผู้ใช้ในแอป ได้แก่ service-worker.js, js/ota.js, tools/check.js, tools/test/, .github/, android/, tools/ci/',
    '## สิ่งที่ยังไม่ทำและความเสี่ยง',
    '- เสียง Outlaw ที่เคยพบบนมือถือ (เฟรมตกและสุดชะงักของขั้นอัปเดต ราว 2.3 ถึง 2.4 วินาที) ยังหาต้นเหตุไม่พบ รอบที่ -19 ต้องใช้ล็อกจากเครื่องจริง',
    '- ของรีโปที่เก่า: 24 รีลีสยังไม่ถูกลบ ลบไม่ได้จากสิทธิ์เซสชันนี้ ต้องรอการตัดสินจากเจ้าของคือลบด้วยมือหรือสร้าง workflow ชั่วคราวที่ต้องอนุมัติ',
    '- คำถามค้าง: แอป APK ควรมีเว็บเต็มรวม outlaw (15.9 MB) หรือย้ายออกจาก APK ไม่เป็นที่ผู้ใช้ตัดสินใจแล้ว',
    '- การเชื่อม GitHub แบบอัปเดตต่อเนื่อง (GitHub App): ยังไม่ได้ทำ รอการอนุมัติสำรองของคุณ',
    '- การสำรองรีโป (มิรร์ NINO-mirror และ bundle ขนาด 38.6 MiB) อยู่ในโฟลเดอร์ scratchpad ของ session เก่า ไม่ใช่ที่ถาวร',
    '- คอนโซลมีหลายจุดตัวอักษรความคมชัดต่ำ และเป้าหมายเล็ก ยังไม่ได้แก้ไขบนเครื่องจริง',
    '- การค้นหาโมเดลแบบอัตโนมัติเบื้องหลัง: ตามคำขอของเจ้าของ ยังไม่ได้ยืนยันว่าทำแล้วหรือยัง',
    '- ทิศทางในอนาคต: แอปอาจขยายไปเป็นแอปแก้ไขเกมด้วย แต่เจ้าของยังไม่ตัดสินทิศทางนี้',
    '@ หมวดที่ 5 · แหล่งอ้างอิง',
    '## แหล่งอ้างอิงในรีโป',
    'รีโป: github.com/NINO-MARIO/NINO ที่ main คือ a31b371 (ไม่รวมคอมมิตที่ยังไม่ push)',
    '- NOW.md: สถานะสดของโปรเจกต์ สร้างอัตโนมัติจากโค้ด (ลำดับโหลด แผนที่ไฟล์ ด่าน เครื่องมือ)',
    '- README.md: แนะนำโปรเจกต์และวิธีติดตั้งใช้',
    '- DECISIONS.md: เหตุผลของการตัดสินเชิงสถาปัตยกรรม',
    '- CHANGES.md: ประวัติการเปลี่ยนแปลง',
    '- HANDOFF.md: ส่งต่องานสำหรับ AI รอบถัดไป',
    '- Skill.md: กติกาที่ไม่เปลี่ยนของ NINO',
    '- llms.txt: ทางเข้าสำหรับ AI ภายนอก',
    '- tools/file-roles.json: บทบาทของแต่ละไฟล์',
    'อ่าน NOW.md ก่อนเป็นอันแรกของสรุปนี้เสมอ ถ้าต้องการรายละเอียดมากขึ้น ให้เทียบกับโค้ดจริงในรีโป'
  ];
  /* ---------- บ้านของ Claude: อ่าน house/state.json อย่างเดียว (สร้างด้วย node house/build.js --write) ---------- */
  var HOUSE_SEV = { high: ['สูง', '#FF6B8A'], med: ['กลาง', '#F5C451'], low: ['ต่ำ', '#6FF3E6'], info: ['ข้อมูล', '#A79BB3'] };
  function renderHouse() {
    var P = panes.house; P.textContent = '';
    P.appendChild(card('บ้านของ Claude', [h('div', { text: 'กำลังโหลด…' })]));
    fetch('house/state.json', { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (s) {
      P.textContent = '';
      P.appendChild(houseView(s));
    }).catch(function () {
      P.textContent = '';
      P.appendChild(card('บ้านของ Claude', [h('div', { text: 'ยังไม่มี house/state.json ในรีโป: รัน node house/build.js --write แล้ว commit' })]));
    });
  }
  function houseView(s) {
    var wrap = h('div', { class: 'nc-house', style: 'word-break:break-word;overflow-wrap:anywhere' });
    var ageDays = (Date.now() - Date.parse(s.generatedAt)) / 86400000;
    var stale = !(ageDays <= 1);
    wrap.appendChild(card('ภาพรวม', [h('div', { text: 'อัปเดตล่าสุด ' + when(s.generatedAt) }),
      stale ? h('div', { text: 'ภาพนี้เก่าเกินหนึ่งวัน รัน node house/build.js --write แล้ว commit ใหม่', style: 'color:#F5C451' }) : null]));
    if (s.sources) wrap.appendChild(card('แหล่งข้อมูล', [h('div', { text: 'git: ' + s.sources.git + ' · ls-remote: ' + s.sources.lsRemote + ' · GitHub: ' + s.sources.github })]));
    var al = s.alerts || [];
    wrap.appendChild(card('การแจ้งเตือน (' + al.length + ')', al.length ? al.map(function (a) {
      var sv = HOUSE_SEV[a.sev] || [a.sev, '#A79BB3'];
      return h('div', { style: 'border-left:3px solid ' + sv[1] + ';padding:4px 8px;margin:6px 0' }, [
        h('b', { text: '[' + sv[0] + '] ', style: 'color:' + sv[1] }), h('span', { text: a.title }),
        a.detail ? h('div', { class: 'nc-note', text: a.detail }) : null]);
    }) : [h('div', { text: 'ไม่มีการแจ้งเตือน' })]));
    if (s.git) {
      var up = s.git.upstream ? 'upstream ' + s.git.upstream + (s.git.ahead != null ? ' · ยังไม่ push ' + s.git.ahead : '') : 'ยังไม่ได้ตั้ง upstream';
      wrap.appendChild(card('Git', [h('div', { text: 'สาขา ' + s.git.branch + ' · ' + s.git.head.sha + ' ' + s.git.head.subject }), h('div', { class: 'nc-note', text: up })]));
    }
    if (s.gh) {
      var pulls = s.gh.openPulls || [];
      var kids = [];
      if (!s.gh.ok) kids.push(h('div', { text: 'อ่าน GitHub ไม่ได้: ' + (s.gh.error || '') }));
      kids.push(h('div', { text: 'PR เปิดอยู่ ' + pulls.length + ' รายการ' }));
      pulls.slice(0, 5).forEach(function (p) { kids.push(h('div', { class: 'nc-note' }, [h('a', { href: p.url, target: '_blank', rel: 'noopener', text: '#' + p.number + ' ' + p.title })])); });
      (s.gh.mainRuns || []).forEach(function (r) { kids.push(h('div', { class: 'nc-note', text: 'CI ' + r.name + ' · ' + (r.conclusion || r.status) + ' · ' + r.event })); });
      wrap.appendChild(card('GitHub', kids));
    }
    if (s.context) {
      wrap.appendChild(card('บริบทเซสชัน (ค่าประมาณ)', [h('div', { text: Number(s.context.tokens).toLocaleString('en-US') + ' โทเค็น · ' + (s.context.model || '?') }),
        h('div', { class: 'nc-note', text: 'ล่าสุด ' + when(s.context.at) })]));
    } else {
      wrap.appendChild(card('บริบทเซสชัน', [h('div', { text: 'ไม่มีข้อมูลบนเครื่องนี้' })]));
    }
    if (s.inbox) {
      var items = s.inbox.open.length ? s.inbox.open.map(function (t) { return h('div', { text: '○ ' + t }); }) : [h('div', { text: 'ไม่มีคิวค้าง' })];
      items.push(h('div', { class: 'nc-note', text: 'ทำเสร็จแล้ว ' + s.inbox.done + ' ข้อ' }));
      wrap.appendChild(card('คิวจากคุณ', items));
    }
    // Reuse the existing Terminal Agent / RepoScout surface; House never dispatches tools itself.
    var ghAgent = window.ninoGH;
    var terminalReady = !!(ghAgent && typeof ghAgent.configured === 'function' &&
      ghAgent.configured() && typeof ghAgent.run === 'function');
    var terminalKids = [
      h('div', { text: terminalReady
        ? 'พร้อมใช้ Terminal Agent เพื่อสำรวจ Repository ผ่าน GitHub'
        : 'ยังไม่พร้อม: ตั้งค่า GitHub ในแอปก่อนใช้การอ่าน Repository' }),
      h('div', { class: 'nc-note', text: 'ใช้ allowlist แบบอ่านอย่างเดียวของ Terminal Agent: gh_tree, gh_outline, gh_read, gh_grep, gh_history, gh_multi_read, gh_read_func และ gh_diagnose. บ้านไม่เรียกเครื่องมือหรือส่งคำสั่งแทนคุณ' }),
      h('div', { class: 'nc-row', style: 'margin-top:8px' }, [
        h('button', { class: 'nc-btn pri', type: 'button', text: 'เปิด Terminal Agent', onclick: function () {
          if (window.ninoConsole && typeof window.ninoConsole.open === 'function') window.ninoConsole.open('terminal');
        } })
      ])
    ];
    wrap.appendChild(card('Terminal Agent · RepoScout', terminalKids));
    return wrap;
  }

  function renderDoc() {
    var P = panes.doc; P.textContent = '';
    P.appendChild(card('เอกสารภาพรวมระบบ', [
      h('div', { text: 'สำเนาซิงก์ล่าสุด ' + DOC_SYNC + ' · ต้นฉบับแก้ได้ใน Claude Doc' }),
      h('div', { class: 'nc-row', style: 'margin-top:8px' }, [h('a', { class: 'nc-btn pri', href: DOC_LIVE, target: '_blank', rel: 'noopener', text: 'เปิดเอกสารตัวจริง (claude.ai)' })])
    ]));
    /* สารบัญแบบหนังสือ: หมวด (@ ) > บท (## ) ; บทแต่ละบทมี id เพื่อเลื่อนไปหา */
    var cats = [], cat = null, chapters = 0;
    DOC_LINES.forEach(function (ln) {
      var t = ln.trim();
      if (t.indexOf('@ ') === 0) { cat = { name: t.slice(2), items: [] }; cats.push(cat); }
      else if (t.indexOf('## ') === 0) { chapters++; if (cat) cat.items.push({ no: chapters, title: t.slice(3) }); }
    });
    var toc = card('สารบัญ', []);
    cats.forEach(function (c) {
      toc.appendChild(h('h4', { text: c.name }));
      var list = h('ol', { class: 'nc-toc' });
      c.items.forEach(function (it) {
        var a = h('a', { href: '#doc-ch-' + it.no, text: 'บทที่ ' + it.no + ' · ' + it.title });
        a.addEventListener('click', function (e) { e.preventDefault(); var el = document.getElementById('doc-ch-' + it.no); if (el) el.scrollIntoView({ block: 'start' }); });
        list.appendChild(h('li', null, [a]));
      });
      toc.appendChild(list);
    });
    P.appendChild(toc);
    var body = card('', []); P.appendChild(body);
    var ul = null, ol = null, ch = 0;
    DOC_LINES.forEach(function (ln) {
      var t = ln.trim(), m = /^(\d+)\. (.*)$/.exec(t);
      if (!t) { ul = ol = null; return; }
      if (t.indexOf('@ ') === 0) { body.appendChild(h('h4', { class: 'nc-cat', text: t.slice(2) })); ul = ol = null; }
      else if (t.indexOf('# ') === 0) { body.appendChild(h('h4', { text: t.slice(2) })); ul = ol = null; }
      else if (t.indexOf('## ') === 0) { ch++; body.appendChild(h('h4', { id: 'doc-ch-' + ch, text: 'บทที่ ' + ch + ' · ' + t.slice(3) })); ul = ol = null; }
      else if (t.indexOf('- ') === 0) { if (!ul) { ul = h('ul'); body.appendChild(ul); } ul.appendChild(h('li', { text: t.slice(2) })); ol = null; }
      else if (m) { if (!ol) { ol = h('ol'); body.appendChild(ol); } ol.appendChild(h('li', { text: m[2] })); ul = null; }
      else { body.appendChild(h('p', { text: t })); ul = ol = null; }
    });
  }

  /* ---------- shell ---------- */
  function render() {
    if (!root || scheduled) return;
    scheduled = true;
    requestAnimationFrame(function () {
      scheduled = false;
      if (cur === 'versions') renderVersions().catch(function (e) { say('✗ ' + e.message, 'err'); }); else if (cur === 'godview') renderGodview();
    });
  }

  function setTab(t) {
    cur = t;
    Object.keys(tabs).forEach(function (k) { tabs[k].classList.toggle('on', k === t); panes[k].classList.toggle('on', k === t); });
    clearInterval(logTimer); logTimer = null;
    if (t === 'terminal') { if (!termView) termView = window.ninoTerm.mount(panes.terminal); setTimeout(function () { termView.focus(); }, 60); }
    else if (t === 'doc') { renderDoc(); }
    else if (t === 'house') { renderHouse(); }
    else if (t === 'logs') { renderLogs(); logTimer = setInterval(function () { if (root.classList.contains('on') && !root.classList.contains('peek')) renderLogs(); }, 3000); }
    else { if (t === 'versions' && O() && O().native) O().refresh().catch(function () {}); render(); }
  }

  // ธีม "ห้องควบคุมยานจิ๋ว" ระดับ 3 มิติ
  // ฉาก 3 มิติทั้งหมดวาดด้วยเชเดอร์ WebGL ภาพเดียว (ดาวเคราะห์ วงแหวน พื้นกริด ดาว)
  // - ไม่มีอนุภาค DOM และไม่มีแอนิเมชัน CSS วนลูป
  // - หยุดวาดเมื่อปิดคอนโซล และพักชั่วคราวระหว่างเลื่อนหรือสัมผัส เพื่อไม่แย่งเฟรม
  // - จำกัดประมาณ 30 เฟรมต่อวินาที และใช้ความละเอียดต่ำกว่าจอ (ภาพนุ่มพอ ค่าใช้จ่ายต่ำ)
  // - ถ้าเครื่องไม่รองรับ WebGL จะซ่อนฉากและใช้พื้นหลังไล่สีแทน
  var SCENE_VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  var SCENE_FS = [
    'precision mediump float;',
    'uniform vec2 r;uniform float t;',
    'float hh(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453);}',
    'void main(){',
    ' vec2 uv=(gl_FragCoord.xy-0.5*r)/r.y+vec2(0.,0.55);',
    ' float a=t*0.07;',
    ' vec3 ro=vec3(sin(a)*3.4,0.8+0.4*sin(t*0.13),-cos(a)*3.4);',
    ' vec3 ww=normalize(-ro);',
    ' vec3 uu=normalize(cross(vec3(0.,1.,0.),ww));',
    ' vec3 vv=cross(ww,uu);',
    ' vec3 rd=normalize(uv.x*uu+uv.y*vv+1.5*ww);',
    ' vec3 col=mix(vec3(0.03,0.015,0.08),vec3(0.16,0.08,0.26),clamp(rd.y*1.6+0.5,0.,1.));',
    ' vec2 sp=vec2(atan(rd.z,rd.x),asin(clamp(rd.y,-1.,1.)))*48.;',
    ' vec2 ci=floor(sp);',
    ' float st=step(0.9,hh(ci));',
    ' col+=vec3(1.,0.85,0.95)*st*smoothstep(0.14,0.,length(fract(sp)-0.5))*0.85;',
    ' float b=dot(ro,rd);',
    ' float disc=b*b-(dot(ro,ro)-1.);',
    ' if(disc>0.){',
    '   float tt=-b-sqrt(disc);',
    '   vec3 n=normalize(ro+rd*tt);',
    '   float li=max(dot(n,normalize(vec3(0.6,0.5,-0.4))),0.);',
    '   float band=0.5+0.5*sin(n.y*16.+t*0.35);',
    '   vec3 base=mix(vec3(0.95,0.35,0.7),vec3(0.5,0.22,0.95),band);',
    '   col=base*(0.1+0.95*li)+vec3(1.,0.6,0.85)*pow(1.-max(dot(n,-rd),0.),3.)*0.7;',
    ' }',
    ' if(abs(rd.y)>1e-4){',
    '   float tr=-ro.y/rd.y;',
    '   if(tr>0.){',
    '     float rr=length((ro+rd*tr).xz);',
    '     if(rr>1.35&&rr<2.2){',
    '       float rings=0.6+0.4*sin(rr*38.);',
    '       float edge=smoothstep(1.35,1.45,rr)*smoothstep(2.2,2.05,rr);',
    '       col=mix(col,vec3(0.55,1.,0.92),0.6*rings*edge);',
    '     }',
    '   }',
    ' }',
    ' if(rd.y<-1e-3){',
    '   float tg=(-1.25-ro.y)/rd.y;',
    '   if(tg>0.){',
    '     vec2 q=(ro+rd*tg).xz*1.4;',
    '     vec2 g=abs(fract(q)-0.5);',
    '     float line=1.-smoothstep(0.,0.05,min(g.x,g.y));',
    '     col+=vec3(0.45,0.95,0.9)*line*exp(-tg*0.2)*0.6;',
    '   }',
    ' }',
    ' gl_FragColor=vec4(col,1.);',
    '}'
  ].join('\n');
  var gl = null, glU = null, glCanvas = null, glRaf = 0, glT0 = 0, glLast = 0, glBusyUntil = 0, glSize = '';
  function glInit(canvas) {
    var g = null;
    try { g = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' }) || canvas.getContext('experimental-webgl'); } catch (e) { g = null; }
    if (!g) return null;
    function sh(type, src) { var s = g.createShader(type); g.shaderSource(s, src); g.compileShader(s); return g.getShaderParameter(s, g.COMPILE_STATUS) ? s : null; }
    var vs = sh(g.VERTEX_SHADER, SCENE_VS), fs = sh(g.FRAGMENT_SHADER, SCENE_FS);
    if (!vs || !fs) return null;
    var pr = g.createProgram(); g.attachShader(pr, vs); g.attachShader(pr, fs); g.linkProgram(pr);
    if (!g.getProgramParameter(pr, g.LINK_STATUS)) return null;
    g.useProgram(pr);
    var buf = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, buf);
    g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
    var loc = g.getAttribLocation(pr, 'p'); g.enableVertexAttribArray(loc); g.vertexAttribPointer(loc, 2, g.FLOAT, false, 0, 0);
    glU = { r: g.getUniformLocation(pr, 'r'), t: g.getUniformLocation(pr, 't') };
    return g;
  }
  function glFrame(now) {
    glRaf = 0;
    if (!gl || !root || !root.classList.contains('on')) return;
    if (now < glBusyUntil || now - glLast < 33) { glRaf = requestAnimationFrame(glFrame); return; }
    glLast = now;
    var w = Math.max(2, Math.round(root.clientWidth * 0.5)), hgt = Math.max(2, Math.round(root.clientHeight * 0.5));
    if (glSize !== w + 'x' + hgt) { glSize = w + 'x' + hgt; glCanvas.width = w; glCanvas.height = hgt; gl.viewport(0, 0, w, hgt); }
    gl.uniform2f(glU.r, w, hgt); gl.uniform1f(glU.t, (now - glT0) / 1000);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    glRaf = requestAnimationFrame(glFrame);
  }
  function glKick() { if (gl && !glRaf) { glT0 = glT0 || performance.now(); glRaf = requestAnimationFrame(glFrame); } }
  function glBusy() { glBusyUntil = performance.now() + 260; }
  var CSS_THEME =
    '#nino-console{background:radial-gradient(120% 70% at 50% -15%,#2E1D55 0%,transparent 60%),radial-gradient(90% 55% at 50% 115%,#0B3A44 0%,transparent 60%),#0A0716;color:#FFF7FB;font-family:ui-rounded,"SF Pro Rounded","Noto Sans Thai",system-ui,-apple-system,sans-serif;overflow:hidden;animation:ncWarp .42s cubic-bezier(.2,.9,.25,1.12) both}' +
    '#nino-console .nc-gl{position:absolute;inset:0;width:100%;height:100%;z-index:0;pointer-events:none;display:block}' +
    '#nino-console::before{content:"";position:absolute;inset:0;z-index:50;pointer-events:none;background:radial-gradient(ellipse at center,transparent 60%,rgba(0,0,0,.4) 100%),repeating-linear-gradient(0deg,rgba(255,255,255,.025) 0 1px,transparent 1px 3px)}' +
    '#nino-console .nc-top,#nino-console .nc-tabs,#nino-console .nc-body{position:relative;z-index:1}' +
    '#nino-console .nc-top{padding:10px 12px;gap:10px;border-bottom:1px solid rgba(255,140,198,.28);background:linear-gradient(180deg,rgba(46,29,85,.96),rgba(27,20,51,.94));box-shadow:0 10px 28px -12px rgba(255,140,198,.45),inset 0 1px 0 rgba(255,255,255,.06)}' +
    '#nino-console .nc-top::before{content:"";flex:0 0 22px;width:22px;height:22px;border-radius:50%;background:radial-gradient(circle at 34% 30%,#FFF7FB 0 10%,#FF8CC6 38%,#6A34C9 82%);box-shadow:0 0 16px rgba(255,140,198,.75),inset -3px -5px 7px rgba(0,0,0,.35)}' +
    '#nino-console .nc-top b{font-size:17px;font-weight:800;letter-spacing:.2px;color:#FFE3F1;text-shadow:0 0 14px rgba(255,140,198,.65)}' +
    '#nino-console .nc-chip{border-color:rgba(111,243,230,.5);color:#CFFBF5;background:rgba(111,243,230,.08);box-shadow:0 0 12px -4px rgba(111,243,230,.6)}' +
    '#nino-console .nc-x{border-radius:999px;border:1px solid rgba(255,140,198,.45);background:linear-gradient(180deg,#3A2766,#241A45);color:#FFF7FB;box-shadow:0 3px 0 #120B24,0 0 14px -6px rgba(255,140,198,.8);font-weight:700}' +
    '#nino-console .nc-x:active{transform:translateY(2px);box-shadow:0 1px 0 #120B24}' +
    '#nino-console .nc-tabs{gap:6px;padding:8px 6px;background:rgba(14,10,28,.55);border-bottom:1px solid rgba(255,140,198,.18);overflow-x:auto;scrollbar-width:none}' +
    '#nino-console .nc-tabs::-webkit-scrollbar{display:none}' +
    '#nino-console .nc-tabs button{flex:0 0 auto;padding:8px 14px;border-radius:999px;border:1px solid rgba(255,140,198,.28);background:rgba(27,20,51,.82);color:#CDBFE0;font-size:13px;font-weight:700;box-shadow:0 3px 0 #120B24}' +
    '#nino-console .nc-tabs button:active{transform:translateY(2px);box-shadow:0 1px 0 #120B24}' +
    '#nino-console .nc-tabs button.on{background:linear-gradient(135deg,#FF9CCF,#B57BFF);color:#1A0B2E;border-color:#FFC2E2;box-shadow:0 0 20px -2px rgba(255,140,198,.75),0 3px 0 #5A2A9E}' +
    '#nino-console .nc-body{background:transparent;perspective:900px}' +
    '#nino-console .nc-pane{padding:12px;background:transparent;will-change:transform}' +
    '#nino-console .nc-pane.on{animation:ncPane .34s cubic-bezier(.2,.8,.2,1) both}' +
    '#nino-console .nc-card{background:linear-gradient(160deg,rgba(46,31,84,.72),rgba(24,18,46,.78));border:1px solid rgba(255,140,198,.22);border-radius:18px;padding:12px;margin-bottom:12px;box-shadow:inset 0 1px 0 rgba(255,255,255,.06),0 12px 22px -14px rgba(0,0,0,.95)}' +
    '#nino-console .nc-card h4{color:#6FF3E6;font-size:14px;font-weight:800;letter-spacing:.1px;text-shadow:0 0 10px rgba(111,243,230,.35)}' +
    '#nino-console .nc-card h4::before{content:"✦ ";color:#FF8CC6;text-shadow:0 0 8px rgba(255,140,198,.9)}' +
    '#nino-console .nc-btn{border-radius:14px;border:1px solid rgba(255,140,198,.32);background:linear-gradient(180deg,#3A2A66,#281D4A);color:#FFF7FB;font-weight:700;box-shadow:0 4px 0 #120B24}' +
    '#nino-console .nc-btn:active{transform:translateY(3px);box-shadow:0 1px 0 #120B24}' +
    '#nino-console .nc-btn:disabled{opacity:.5}' +
    '#nino-console .nc-btn.pri{background:linear-gradient(180deg,#FF9CCF,#E0609F);color:#2A0B20;border-color:#FFC2E2;box-shadow:0 4px 0 #8E2F62}' +
    '#nino-console .nc-btn.warn{background:linear-gradient(180deg,#FFE6A8,#F2B94E);color:#2A1A00;border-color:#FFE6A8;box-shadow:0 4px 0 #8A5A10}' +
    '#nino-console .nc-btn.dng{background:linear-gradient(180deg,#FF9AB0,#FF6B8B);color:#2A0010;border-color:#FFC2CE;box-shadow:0 4px 0 #8A2339}' +
    '#nino-console .nc-badge{border-color:rgba(255,140,198,.35);color:#CDBFE0}' +
    '#nino-console .nc-badge.ok{color:#8BF5B4;border-color:rgba(139,245,180,.6)}' +
    '#nino-console .nc-badge.bad{color:#FFB1B1;border-color:rgba(255,130,130,.6)}' +
    '#nino-console .nc-out,#nino-console .nc-pre,#nino-console .nc-sel,#nino-console .nc-ver,#nino-console .nc-th,#nino-console .nc-cmp img{background:rgba(7,5,15,.88);border-color:rgba(111,243,230,.2);border-radius:14px}' +
    '#nino-console .nc-ver.act{border-color:#FF8CC6}' +
    '#nino-console .nc-keys,#nino-console .nc-in{background:rgba(14,10,28,.88);border-color:rgba(255,140,198,.2)}' +
    '#nino-console .nc-keys button,#nino-console .nc-in button{border-radius:12px;background:linear-gradient(180deg,#3A2A66,#281D4A);color:#FFF7FB;border-color:rgba(255,140,198,.3);box-shadow:0 3px 0 #120B24}' +
    '#nino-console .nc-in input{background:rgba(7,5,15,.9);color:#FFF7FB;border-color:rgba(111,243,230,.35);border-radius:12px}' +
    '#nino-console .nc-term .nc-out{background:#05070A;border:1px solid #1F2933;border-radius:4px;color:#D7E0EA;font:12px/1.45 ui-monospace,Menlo,Consolas,monospace;overflow-wrap:anywhere}' +
    '#nino-console .nc-term .nc-l.nc-cmd{color:#58A6FF}' +
    '#nino-console .nc-term .nc-keys,#nino-console .nc-term .nc-in{background:#0B0F14;border:1px solid #1F2933;border-radius:4px}' +
    '#nino-console .nc-term .nc-keys button,#nino-console .nc-term .nc-in button{border-radius:3px;background:#161B22;color:#D7E0EA;border:1px solid #30363D;box-shadow:none;font:12px ui-monospace,Menlo,monospace}' +
    '#nino-console .nc-term .nc-in input{background:#05070A;color:#D7E0EA;border:1px solid #30363D;border-radius:3px;font:13px ui-monospace,Menlo,monospace}' +
    '#nino-console .nc-term .nc-in .nc-ps{color:#3FB950;font:13px ui-monospace,Menlo,monospace}' +
    '#nino-console .nc-term .nc-agent{color:#E6EDF3}' +
    '#nino-console .nc-term .nc-agent-btns{display:flex;gap:6px;margin:4px 0 6px}' +
    '#nino-console .nc-term .nc-agent-btns button{border-radius:3px;background:#1F6FEB;color:#fff;border:1px solid #388BFD;padding:4px 10px;font:12px ui-monospace,Menlo,monospace}' +
    '#nino-console .nc-term .nc-agent-btns button:disabled{background:#161B22;color:#6E7681;border-color:#30363D}' +
    '#nino-console .nc-term .nc-agent-face{display:flex;align-items:center;gap:10px;margin:6px 0}' +
    '#nino-console .nc-term .nc-agent-face img{width:72px;height:72px;image-rendering:pixelated;object-fit:contain;flex:none}' +
    '#nino-console .nc-term .nc-agent-face span{color:#E6EDF3;font:12px ui-monospace,Menlo,monospace}' +
    '#nino-console .nc-term .nc-agent-smash{animation:nc-agent-smash .4s ease-out 1}' +
    '@keyframes nc-agent-smash{0%{transform:translateY(-14px) rotate(-12deg)}55%{transform:translateY(4px) rotate(6deg)}100%{transform:none}}' +
    '#nino-console .nc-term .nc-agent-explain{color:#C9D1D9;white-space:pre-wrap;margin:4px 0}' +
    '#nino-console .nc-term .nc-help{display:grid;grid-template-columns:minmax(0,max-content) minmax(0,1fr);column-gap:10px;align-items:start;white-space:normal}' +
    '#nino-console .nc-term .nc-help-cmd{color:#79C0FF;white-space:pre-wrap}' +
    '#nino-console .nc-term .nc-help-desc{color:#C9D1D9}' +
    '#nino-console .nc-term .nc-agent-chip{display:inline-block;border:1px solid #30363D;border-radius:3px;padding:1px 6px;margin:0 4px 4px 0;color:#8B949E;font:11px ui-monospace,Menlo,monospace}' +
    '#nino-console .nc-term .nc-agent-tag{color:#F85149;border:1px solid #F85149;border-radius:3px;padding:3px 8px;font:12px ui-monospace,Menlo,monospace}' +
    '#nino-console .nc-muted,#nino-console .nc-st .d{color:#CDBFE0}' +
    '#nino-console .nc-toc a{color:#FFC2E2}' +
    '#nino-console :focus-visible{outline:2px solid #6FF3E6;outline-offset:2px}' +
    '#nino-console .nc-top{border-bottom:1px solid rgba(111,243,230,.45)}' +
    '#nino-console .nc-chip{font-family:ui-monospace,Menlo,monospace;letter-spacing:.3px}' +
    '#nino-console .nc-chip::before{content:"\u25CF ";color:#8BF5B4;text-shadow:0 0 6px #8BF5B4}' +
    '#nino-console .nc-tabs button{clip-path:polygon(9px 0,100% 0,100% calc(100% - 9px),calc(100% - 9px) 100%,0 100%,0 9px);border-radius:0;border-color:rgba(111,243,230,.35)}' +
    '#nino-console .nc-tabs button.on{border-color:#6FF3E6}' +
    '#nino-console .nc-card{position:relative;border-color:rgba(111,243,230,.3)}' +
    '#nino-console .nc-card::before,#nino-console .nc-card::after{content:"";position:absolute;width:16px;height:16px;border:0 solid #6FF3E6;pointer-events:none}' +
    '#nino-console .nc-card::before{top:-1px;left:-1px;border-top-width:2px;border-left-width:2px;border-top-left-radius:18px}' +
    '#nino-console .nc-card::after{bottom:-1px;right:-1px;border-bottom-width:2px;border-right-width:2px;border-bottom-right-radius:18px}' +
    '#nino-console .nc-body::after{content:"";position:absolute;left:0;right:0;top:0;bottom:0;pointer-events:none;z-index:3;background:linear-gradient(180deg,transparent 44%,rgba(111,243,230,.16) 50%,transparent 56%);transform:translateY(-100%);opacity:0}' +
    '#nino-console.on .nc-body::after{animation:ncSweep .9s cubic-bezier(.3,.1,.3,1) .05s both}' +
    '@keyframes ncSweep{0%{opacity:1;transform:translateY(-100%)}100%{opacity:1;transform:translateY(100%)}}' +
    '@keyframes ncWarp{from{opacity:0;transform:perspective(900px) rotateX(9deg) scale(.96)}to{opacity:1;transform:none}}' +
    '@keyframes ncPane{from{opacity:0;transform:rotateY(-9deg) translateZ(-60px)}to{opacity:1;transform:none}}' +
    '@media (prefers-reduced-motion:reduce){#nino-console,#nino-console *{animation:none!important;transition:none!important}#nino-console .nc-gl{display:none}}';
  // ไอคอนผีแบบเส้นเรียบ (ใช้สีตามข้อความปุ่ม) ข้อความคงที่ในโค้ด ไม่มาจากผู้ใช้
  var GHOST_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" style="vertical-align:-2px"><path fill="currentColor" d="M12 2.5a7.5 7.5 0 0 0-7.5 7.5v11.2l2.6-2 2.4 2 2.5-2 2.5 2 2.4-2 2.6 2V10A7.5 7.5 0 0 0 12 2.5zM9.2 10.2a1.4 1.4 0 1 1 0 2.8 1.4 1.4 0 0 1 0-2.8zm5.6 0a1.4 1.4 0 1 1 0 2.8 1.4 1.4 0 0 1 0-2.8z"/></svg>';
  function build() {
    var st = document.createElement('style'); st.id = 'nino-console-css'; st.textContent = CSS + CSS_THEME; document.head.appendChild(st);
    var chip = h('span', { class: 'nc-chip', id: 'nc-chip', text: '…' });
    root = h('div', { id: 'nino-console', role: 'dialog', 'aria-label': 'NINO Console' }, [h('canvas', { class: 'nc-gl', 'aria-hidden': 'true' }),
      h('div', { class: 'nc-top' }, [h('b', { text: 'NINO Console' }), chip, h('button', { class: 'nc-x', type: 'button', text: 'ปิด', 'aria-label': 'ปิด', onclick: function () { close(); } })]),
      h('div', { class: 'nc-tabs' }), h('div', { class: 'nc-body' })]);
    [['terminal', 'Terminal'], ['versions', 'Versions'], ['godview', 'Godview'], ['house', 'บ้าน'], ['logs', 'Logs'], ['doc', 'เอกสาร']].forEach(function (x) {
      var b = h('button', { type: 'button', text: x[1] });
      b.addEventListener('click', function () { setTab(x[0]); });
      root.querySelector('.nc-tabs').appendChild(b); tabs[x[0]] = b;
      var p = h('div', { class: 'nc-pane', id: 'nc-p-' + x[0] }); root.querySelector('.nc-body').appendChild(p); panes[x[0]] = p;
    });
    glCanvas = root.querySelector('.nc-gl'); gl = glInit(glCanvas); if (!gl) glCanvas.parentNode.removeChild(glCanvas);
    ['pointerdown', 'touchstart', 'wheel', 'scroll'].forEach(function (ev) { root.addEventListener(ev, glBusy, { passive: true, capture: true }); });
    document.body.appendChild(root);
    if (O()) O().on(function () { updateChip(); render(); });
    if (S()) S().on(function () { render(); });
    updateChip();
  }
  function updateChip() {
    var c = document.getElementById('nc-chip'); if (!c) return;
    var r = O() && O().native && O().state() ? O().running() : null;
    c.textContent = r ? (r.builtin ? 'builtin' : r.id) + ' · v' + (r.version || '?') : 'v' + (self.NINO_VERSION || '?') + (N ? '' : ' · เบราว์เซอร์');
  }

  function open(tab) {
    if (!root) build();
    root.classList.add('on'); root.classList.remove('peek');
    glKick();
    document.documentElement.style.overflow = 'hidden';
    if (!pushed) { try { history.pushState({ ninoConsole: 1 }, ''); pushed = true; } catch (e) {} }
    setTab(tab || cur);
  }
  function hide() { if (!root) return; root.classList.remove('on'); document.documentElement.style.overflow = ''; clearInterval(logTimer); logTimer = null; }
  function close() { hide(); if (pushed) { pushed = false; ignorePop = true; try { history.back(); } catch (e) { ignorePop = false; } } }
  window.addEventListener('popstate', function () { if (ignorePop) { ignorePop = false; return; } if (pushed) { pushed = false; hide(); } });

  function addDrawerButton(tries) {
    var b = document.getElementById('nd-build');
    if (!b || !b.parentNode) { if (tries < 20) setTimeout(function () { addDrawerButton(tries + 1); }, 300); return; }
    if (document.getElementById('nd-console')) return;
    var btn = document.createElement('button'); btn.className = 'nd-b'; btn.id = 'nd-console'; btn.textContent = 'Console · Terminal / Build / Godview';
    btn.addEventListener('click', function () { open(); });
    b.parentNode.parentNode.insertBefore(btn, b.parentNode);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { addDrawerButton(0); }); else addDrawerButton(0);

  window.ninoConsole = { open: open, close: close, isOpen: function () { return !!root && root.classList.contains('on'); }, tab: function () { return cur; },
    peek: function (v) { if (!root) return; root.classList.toggle('peek', !!v); document.documentElement.style.overflow = (!v && root.classList.contains('on')) ? 'hidden' : ''; } };
})();
