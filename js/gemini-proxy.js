'use strict';
/* Gemini ผ่าน proxy ของเจ้าของ (tools/claude-proxy/server.js) — โค้ดใหม่แยกจาก Gemini เดิม ไม่แก้ของเดิม
   - ตัวเลือก "Gemini (ผ่าน proxy)" ซ่อนอยู่ จนปลดล็อกด้วยรหัสเดียวกับ Claude (js/claude-api.js)
   - คีย์ Gemini อยู่บนเซิร์ฟเวอร์ แอปถือแค่ URL กับรหัส proxy
   - Pool แบบเดียวกับของเดิม: โมเดลที่ใช้ได้เป็นเขียว ที่ล้มเหลวย้ายไปแดง
     ตอนค้นหาและทดสอบ โมเดลแดงและโมเดลใหม่จะถูกทดสอบทีละตัว โมเดลเขียวไม่ถูกทดสอบซ้ำ */

function gpPatch(obj) {
    const c = getCfg();
    Object.assign(c, obj);
    return setCfg(c);
}

// URL ของ Render เครื่องเดิมในสิงคโปร์ถูกลบแล้ว ค่าที่บันทึกไว้จึงเปลี่ยนไปใช้ URL ใหม่ให้อัตโนมัติ
const GP_OLD_URL = 'https://nino-claude-proxy.onrender.com';
function gpBase() {
    const u = String(getCfg().gpUrl || DEFAULT_CFG.gpUrl).trim().replace(/\/+$/, '');
    return assertProviderEndpoint('gpUrl', u === GP_OLD_URL ? DEFAULT_CFG.gpUrl : u);
}

function gpToken() {
    return String(getCfg().gpToken || '').trim();
}

async function gpFetch(url, init, timeoutMs) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const signal = init && init.signal ? init.signal : null;
    if (signal) {
        if (signal.aborted)
            controller.abort();
        else
            signal.addEventListener('abort', () => controller.abort(), { once: true });
    }
    try {
        return await keyedFetch(url, { ...init, signal: controller.signal }, gpToken(), { vault: 'gp_token', query: 'key' });
    }
    finally {
        clearTimeout(timer);
    }
}

function gpText(data) {
    const c = data && data.candidates && data.candidates[0];
    return c && c.content && c.content.parts ? c.content.parts.map(p => p.text || '').join('') : '';
}

async function gpCallModel(model, body, signal, timeoutMs = 90000) {
    const base = gpBase();
    const url = base + '/v1beta/models/' + encodeURIComponent(model) + ':generateContent';
    const r = await gpFetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal }, timeoutMs);
    const data = await r.json().catch(() => ({}));
    const msg = String((data.error && (data.error.message || data.error)) || ('HTTP ' + r.status)).slice(0, 160);
    return { ok: r.ok, status: r.status, data, msg };
}

async function gpListNames() {
    if (!gpBase() || !gpToken())
        throw new Error('ยังไม่ได้ตั้งค่า Gemini proxy (URL และรหัส)');
    const r = await gpFetch(gpBase() + '/v1beta/models', { method: 'GET' }, 30000);
    const d = await r.json().catch(() => ({}));
    if (!r.ok)
        throw new Error('Gemini proxy: ' + String((d.error && (d.error.message || d.error)) || ('HTTP ' + r.status)).slice(0, 160));
    return (d.models || [])
        .filter(m => (m.supportedGenerationMethods || []).includes('generateContent') && /gemini/i.test(m.name || ''))
        .map(m => String(m.name).replace(/^models\//, ''));
}

// ทดสอบหนึ่งโมเดล: ไม่ให้โมเดลที่ค้างดึงการค้นหาไว้นานเกิน 25 วินาที
async function gpTestOne(model) {
    try {
        const r = await gpCallModel(model, { contents: [{ role: 'user', parts: [{ text: 'ok' }] }], generationConfig: { maxOutputTokens: 8 } }, null, 25000);
        return r.ok && gpText(r.data).length > 0;
    }
    catch (_) {
        return false;
    }
}

// ค้นหาและทดสอบ: เขียวคงไว้ ไม่ทดสอบซ้ำ แดงทดสอบทีละตัว โมเดลใหม่ทดสอบพร้อมกันได้ 3 ตัว
const GP_NEW_CONCURRENCY = 3;
async function gpPool(items, n, fn) {
    let i = 0;
    const worker = async () => { while (i < items.length) { const it = items[i++]; await fn(it); } };
    await Promise.all(Array.from({ length: Math.min(n, items.length) }, worker));
}

async function gpDiscover(onProgress, onResult, opts = {}) {
    const names = await gpListNames();
    const cur = getCfg();
    const greens = (cur.gpModels || []).filter(m => names.includes(m));
    const reds = (cur.gpBad || []).filter(m => names.includes(m) && !greens.includes(m));
    const fresh = opts.onlyRed ? [] : names.filter(m => !greens.includes(m) && !reds.includes(m));
    const ok = [...greens];
    const bad = [];
    const step = async (m) => {
        if (onProgress)
            onProgress(m);
        const good = await gpTestOne(m);
        (good ? ok : bad).push(m);
        if (onResult)
            onResult(m, good);
    };
    if (onResult)
        greens.forEach(m => onResult(m, true));
    for (const m of reds)
        await step(m);
    await gpPool(fresh, GP_NEW_CONCURRENCY, step);
    gpPatch({ gpModels: ok, gpBad: bad });
    return { ok, bad };
}

function gpMoveToRed(model) {
    const c = getCfg();
    const ok = (c.gpModels || []).filter(x => x !== model);
    const bad = Array.from(new Set([...(c.gpBad || []), model]));
    gpPatch({ gpModels: ok, gpBad: bad });
}

async function gpGenerate({ systemInstruction, contents, jsonMode = false, onChunk = null, onTokenUsage = null, signal = null, temperature = null }) {
    const cfg = getCfg();
    const pool = (cfg.gpModels || []).slice();
    if (!pool.length)
        throw new Error('ยังไม่มีโมเดลที่ใช้ได้ กดค้นหาและทดสอบโมเดลก่อน');
    if (cfg.gpModel && pool.includes(cfg.gpModel))
        pool.unshift(...pool.splice(pool.indexOf(cfg.gpModel), 1));
    const t = temperature != null ? temperature : (Number(cfg.temperature) || 0.7);
    const body = { contents: contents || [], generationConfig: { temperature: Math.min(1, Math.max(0, t)), maxOutputTokens: 8192 } };
    if (systemInstruction)
        body.systemInstruction = { parts: [{ text: systemInstruction }] };
    if (jsonMode)
        body.generationConfig.responseMimeType = 'application/json';
    let lastErr = '';
    for (const model of pool) {
        setStatus('busy', 'Gemini proxy (' + model + ')');
        let res;
        try {
            res = await gpCallModel(model, body, signal);
        }
        catch (e) {
            if (e.name === 'AbortError' && signal && signal.aborted)
                throw e;
            lastErr = e.message;
            continue;
        }
        if (res.ok && gpText(res.data)) {
            const cleaned = cleanResponse(gpText(res.data));
            if (onChunk)
                onChunk(cleaned);
            setStatus('on', 'พร้อม (' + model + ')');
            updateModelBadge(model);
            return cleaned;
        }
        lastErr = res.msg || 'คำตอบว่าง';
        // รหัสผิดหรือ proxy ยังไม่พร้อม ไม่ใช่ปัญหาของโมเดล จึงไม่ย้ายโมเดลเป็นแดง
        if (res.status === 401 || res.status === 403 || res.status === 503) {
            setStatus('err', 'Gemini proxy: ' + lastErr.slice(0, 80));
            throw new Error('Gemini proxy: ' + lastErr);
        }
        // โควตาเต็มชั่วคราว: ข้ามไปตัวถัดไป แต่ไม่ย้ายโมเดลเป็นแดง
        if (res.status === 429)
            continue;
        gpMoveToRed(model);
    }
    setStatus('err', 'ไม่มีโมเดลใช้ได้');
    throw new Error('Gemini proxy: ไม่มีโมเดลที่ใช้ได้ตอนนี้ (' + lastErr.slice(0, 120) + ')');
}

// ---- หน้าตั้งค่า ----
function gpAddOption() {
    const sel = document.getElementById('cfg-provider');
    if (!sel || sel.querySelector('option[value="gemini-proxy"]'))
        return;
    const o = document.createElement('option');
    o.value = 'gemini-proxy';
    o.textContent = 'Gemini (ผ่าน proxy)';
    sel.appendChild(o);
}

function gpLoadFields() {
    const c = getCfg();
    const set = (id, v) => { const e = document.getElementById(id); if (e) e.value = v; };
    set('cfg-gp-url', gpBase());
    set('cfg-gp-token', c.gpToken || '');
    set('cfg-gp-model', c.gpModel || '');
    const st = document.getElementById('gp-status');
    if (st)
        st.textContent = 'ใช้ได้ ' + (c.gpModels || []).length + ' · แดง ' + (c.gpBad || []).length;
}

async function gpSaveFields() {
    const g = id => String((document.getElementById(id) || {}).value || '').trim();
    try {
        const gpUrl = assertProviderEndpoint('gpUrl', g('cfg-gp-url') || DEFAULT_CFG.gpUrl);
        await gpPatch({ gpUrl, gpToken: g('cfg-gp-token'), gpModel: g('cfg-gp-model') });
    } catch (e) {
        toast('บันทึก Gemini proxy ไม่สำเร็จ: ' + String(e && e.message || e).slice(0, 140));
        throw e;
    }
}

// บอร์ดแบบเดียวกับโมเดลเดิม: การ์ดเขียว/แดงแยกคอลัมน์ การ์ดกำลังทดสอบอยู่ด้านบน แตะการ์ดเขียวเพื่อเลือกโมเดลหลัก
let gpLastBoard = null;
let gpBusy = false;

function gpSelect(model) {
    const cur = getCfg().gpModel === model ? '' : model;
    gpPatch({ gpModel: cur });
    const input = document.getElementById('cfg-gp-model');
    if (input)
        input.value = cur;
    if (gpLastBoard)
        gpBoardRender(gpLastBoard);
}

function gpBoardRender(board) {
    gpLastBoard = board;
    const el = document.getElementById('gp-board');
    if (!el)
        return;
    el.textContent = '';
    const chosen = getCfg().gpModel;
    const col = (title, models, state) => {
        const c = document.createElement('div');
        c.style.cssText = 'margin-bottom:8px;';
        const h = document.createElement('div');
        h.style.cssText = 'font-size:11px;color:#A79BB3;padding:2px 4px;';
        h.textContent = title + ' (' + models.length + ')';
        c.appendChild(h);
        for (const m of models) {
            const item = document.createElement('div');
            buildCard(item, state, m, null, state === 'ok' ? (m === chosen ? 'โมเดลหลักที่เลือก · แตะเพื่อยกเลิก' : 'แตะเพื่อใช้เป็นโมเดลหลัก') : 'ใช้ไม่ได้');
            if (state === 'ok') {
                item.style.cursor = 'pointer';
                if (m === chosen)
                    item.className += ' sel';
                item.onclick = () => gpSelect(m);
            }
            c.appendChild(item);
        }
        return c;
    };
    for (const m of board.pending) {
        const item = document.createElement('div');
        buildCard(item, 'pending', m, null, 'กำลังทดสอบ');
        el.appendChild(item);
    }
    el.appendChild(col('ใช้ได้ · ONLINE', board.ok, 'ok'));
    el.appendChild(col('ใช้ไม่ได้ · OFFLINE', board.bad, 'fail'));
}

// เปิดแอป: ทดสอบเฉพาะโมเดลแดงใหม่ทีละตัวแบบเงียบ ไม่ทดสอบโมเดลใหม่และไม่ทดสอบโมเดลเขียวซ้ำ
async function gpRetestRed() {
    const c = getCfg();
    if (gpBusy || !gpBase() || !gpToken() || !(c.gpBad || []).length)
        return null;
    gpBusy = true;
    const st = document.getElementById('gp-status');
    try {
        if (st) st.textContent = 'ทดสอบโมเดลแดงใหม่ ...';
        const r = await gpDiscover(null, null, { onlyRed: true });
        if (st) st.textContent = 'ใช้ได้ ' + r.ok.length + ' · แดง ' + r.bad.length;
        return r;
    }
    catch (_) {
        if (st) st.textContent = 'ทดสอบโมเดลแดงใหม่ไม่สำเร็จ';
        return null;
    }
    finally {
        gpBusy = false;
    }
}

// ค้นหาและทดสอบจากหน้าตั้งค่า: กันการกดซ้ำ อัปเดตบรรทัดสถานะและบอร์ดระหว่างทำงาน
async function gpDiscoverUI() {
    if (gpBusy)
        return;
    gpBusy = true;
    const btn = document.getElementById('cfg-gp-discover');
    if (btn)
        btn.disabled = true;
    const st = document.getElementById('gp-status');
    const setSt = (text, color) => { if (st) { st.style.color = color; st.textContent = text; } };
    const c0 = getCfg();
    const board = { ok: [...(c0.gpModels || [])], bad: [...(c0.gpBad || [])], pending: [] };
    const drop = (list, m) => { const i = list.indexOf(m); if (i >= 0) list.splice(i, 1); };
    try {
        await gpSaveFields();
        gpBoardRender(board);
        setSt('กำลังค้นหา...', '#A79BB3');
        const r = await gpDiscover(
            m => {
                drop(board.ok, m); drop(board.bad, m); board.pending.push(m);
                setSt('กำลังทดสอบ ' + board.pending.join(', ') + ' ...', '#A79BB3');
                gpBoardRender(board);
            },
            (m, good) => {
                drop(board.pending, m); drop(board.ok, m); drop(board.bad, m);
                (good ? board.ok : board.bad).push(m);
                gpBoardRender(board);
            }
        );
        setSt('ใช้ได้ ' + r.ok.length + ' · แดง ' + r.bad.length, '#8FD3B0');
        return r;
    }
    catch (e) {
        board.pending = [];
        gpBoardRender(board);
        setSt('✗ ' + (e.message || 'ล้มเหลว'), '#F26D78');
        throw e;
    }
    finally {
        gpBusy = false;
        if (btn)
            btn.disabled = false;
    }
}

function gpToggle(provider) {
    const f = document.getElementById('cfg-gp-fields');
    if (f)
        f.style.display = provider === 'gemini-proxy' ? '' : 'none';
}
