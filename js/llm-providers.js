'use strict';
const GEMINI_HOST = 'generativelanguage.googleapis.com';
const GEMINI_VERSIONS = ['v1beta', 'v1'];
const SAFETY_SETTINGS = [
    { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_NONE' }, { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_NONE' }, { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_NONE' }, { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_NONE' }
];
let _lastFinishReason = null;
const GEMINI_FALLBACK = ['gemini-2.0-flash', 'gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-flash-latest', 'gemini-1.5-flash', 'gemini-1.5-pro'];
const CHAIN_CONTINUE_MAX = 40;
const INTERRUPT_CONTINUE_MAX = 4;

function finishNeedsContinue(r) {
    return r === 'MAX_TOKENS' || r === 'INTERRUPTED';
}
// ไม่มีการแบนโมเดลถาวรแล้ว: ล้างค่าที่เคยบันทึกไว้ในเครื่องรุ่นเก่าครั้งเดียว
try {
    localStorage.removeItem('nino-invalid-models');
}
catch { }
// สถานะโมเดลอยู่ในหน่วยความจำของแท็บนี้เท่านั้น ไม่บันทึกลงเครื่อง และไม่มีการแบนถาวร
const OK_MODELS = new Map(); // โมเดลที่ผ่านการทดสอบหรือเคยตอบได้ล่าสุด: model -> เวลา
const BENCHED = new Set(); // โมเดลที่หมดโควตาหรือไม่พบแล้ว: ไม่เรียกจนกว่าการค้นหาโมเดลจะทดสอบผ่านอีกครั้ง
let _activeModel = null; // โมเดลที่ตอบได้ล่าสุดในแท็บนี้ ใช้เป็นตัวแรกของ pool
const MODEL_ERR = new Map(); // โมเดล -> ผลผิดพลาดล่าสุดจาก API (ใช้แสดงเหตุผลและวินิจฉัย)
const RETRY_UNTIL = new Map(); // โมเดลที่โควตาต่อนาที: ข้ามได้ถึงเวลาที่ Google บอกผ่าน retryDelay เท่านั้น ไม่พัก และไม่ตั้งเวลาเอง
const ERR_TH = { key: 'คีย์ไม่ถูกต้องหรือไม่มีสิทธิ์', quota: 'โควตาหมดหรือเรียกถี่เกินไป', notfound: 'ไม่พบโมเดลนี้หรือไม่รองรับ', busy: 'เซิร์ฟเวอร์ไม่ว่างชั่วคราว', badreq: 'คำขอไม่ถูกต้อง', network: 'เครือข่ายขัดข้องหรือหมดเวลา', empty: 'ตอบว่างหรือสตรีมขาด', other: 'ข้อผิดพลาดอื่น' };
function classifyErr(status, errStatus, msg) {
    const m = String(msg || ''), es = String(errStatus || '');
    if (status === 429 || es === 'RESOURCE_EXHAUSTED' || /quota|rate limit|too many requests/i.test(m)) return 'quota';
    if (status === 401 || status === 403 || es === 'PERMISSION_DENIED' || es === 'UNAUTHENTICATED' || /api key|api_key|permission denied|unauthenticated/i.test(m)) return 'key';
    if (status === 404 || es === 'NOT_FOUND' || /not found|not supported/i.test(m)) return 'notfound';
    if (status === 500 || status === 503 || status === 504 || es === 'UNAVAILABLE' || es === 'INTERNAL' || es === 'DEADLINE_EXCEEDED') return 'busy';
    if (status === 400 || es === 'INVALID_ARGUMENT') return 'badreq';
    if (!status && /abort|timeout|network|fetch|failed|load/i.test(m)) return 'network';
    return 'other';
}
// อ่านรายละเอียดโควตาจาก error.details ของ Google: QuotaFailure (quotaId, quotaValue) และ RetryInfo (retryDelay)
// qk: 'day' รายวัน | 'minute' รายนาที | 'zero' โควตาเป็น 0 | '' ไม่ทราบชนิด (ไม่มีรายละเอียด)
function parseQuotaDetails(details) {
    const q = { qk: '', quotaId: '', quotaValue: '', retryMs: 0 };
    if (!Array.isArray(details)) return q;
    details.forEach(d => {
        if (!d || typeof d !== 'object') return;
        const items = Array.isArray(d.violations) ? d.violations : [d];
        items.forEach(v => {
            if (!q.quotaId && v && v.quotaId) { q.quotaId = String(v.quotaId); q.quotaValue = v.quotaValue === undefined ? '' : String(v.quotaValue); }
        });
        if (!q.retryMs && d.retryDelay) { const sec = parseFloat(String(d.retryDelay)); if (isFinite(sec) && sec > 0) q.retryMs = Math.round(sec * 1000); }
    });
    if (/PerDay/i.test(q.quotaId)) q.qk = 'day';
    else if (/PerMinute/i.test(q.quotaId)) q.qk = 'minute';
    if (q.quotaId && q.quotaValue === '0') q.qk = 'zero';
    return q;
}
function quotaLabel(e) {
    if (!e || e.code !== 'quota') return ERR_TH[e && e.code] || ERR_TH.other;
    if (e.qk === 'zero') return 'โควตาเป็น 0 ในโปรเจกต์นี้ ต้องตรวจ billing หรือโปรเจกต์';
    if (e.qk === 'day') return 'โควตาต่อวันหมด รีเซ็ตตามรอบของ Google';
    if (e.qk === 'minute') return 'เรียกถี่เกินต่อนาที รอ ' + Math.ceil((e.retryMs || 0) / 1000) + ' วินาที';
    return ERR_TH.quota;
}
function quotaHeadline(rows) {
    const kinds = new Set(rows.map(r => r.qk));
    if (kinds.size === 1) {
        const k = [...kinds][0];
        if (k === 'zero') return 'โควตาเป็น 0 ทุกโมเดลที่ทดสอบ · ต้องตรวจ billing หรือโปรเจกต์ใน Google AI Studio';
        if (k === 'day') return 'โควตาต่อวันหมดทุกโมเดลที่ทดสอบ · รีเซ็ตตามรอบของ Google';
        if (k === 'minute') return 'เรียกถี่เกินต่อนาที · ลองใหม่เมื่อครบเวลารอ';
    }
    return 'โควตาหมดทุกโมเดลที่ทดสอบ';
}
function noteModelErr(model, status, errStatus, msg, forceCode, details) {
    if (!model) return;
    const code = forceCode || classifyErr(status, errStatus, msg);
    const q = code === 'quota' ? parseQuotaDetails(details) : parseQuotaDetails(null);
    MODEL_ERR.set(model, { code, status: Number(status) || 0, errStatus: String(errStatus || ''), msg: String(msg || '').slice(0, 200), at: Date.now(), qk: q.qk, quotaId: q.quotaId, quotaValue: q.quotaValue, retryMs: q.retryMs });
    if (code === 'key') { OK_MODELS.clear(); saveModelState(); } // คีย์ที่ถูกปฏิเสธใช้กับทุกโมเดลไม่ได้ ผลตรวจ OK เดิมจึงไม่น่าเชื่อถืออีก
}
function inRetryWindow(m) { const t = RETRY_UNTIL.get(m); return !!t && t > Date.now(); }
// ผลโควตาหมด: รายนาทีที่มี retryDelay จาก Google = ข้ามชั่วคราว, อย่างอื่น = พักจนกว่าจะทดสอบใหม่
function applyQuotaState(model) {
    const e = MODEL_ERR.get(model);
    if (e && e.code === 'quota' && e.qk === 'minute' && e.retryMs > 0) {
        OK_MODELS.delete(model);
        if (_activeModel === model) _activeModel = null;
        RETRY_UNTIL.set(model, Date.now() + e.retryMs);
        saveModelState();
        return;
    }
    markModelFailed(model);
}
function diagnoseModels() {
    const cfg = getCfg();
    const now = Date.now();
    const rows = [...MODEL_ERR].filter(([, e]) => now - e.at < 10 * 60 * 1000).map(([model, e]) => ({ model, code: e.code, th: quotaLabel(e), qk: e.qk || '', quotaId: e.quotaId || '', quotaValue: e.quotaValue || '', retryMs: e.retryMs || 0, status: e.status, errStatus: e.errStatus, msg: e.msg, at: e.at, benched: BENCHED.has(model) }));
    const counts = {};
    rows.forEach(r => { counts[r.code] = (counts[r.code] || 0) + 1; });
    const ok = [...OK_MODELS.keys()].filter(m => !BENCHED.has(m));
    let headline;
    if (!cfg.apiKey) headline = 'ยังไม่ได้ใส่คีย์ API';
    else if (ok.length) headline = 'มีโมเดลใช้ได้ ' + ok.length + ' ตัว';
    else if (counts.key) headline = 'คีย์ไม่ถูกต้องหรือไม่มีสิทธิ์ (ตรวจคีย์ในหน้าตั้งค่า)';
    else if (rows.length && rows.every(r => r.code === 'quota')) headline = quotaHeadline(rows);
    else if (rows.length) headline = 'ล้มเหลวหลายสาเหตุ ดูรายการด้านล่าง';
    else headline = 'ยังไม่มีผลการทดสอบ';
    return { headline, ok, benched: [...BENCHED], counts, rows, pool: getModelPool() };
}
function failReason() {
    const d = diagnoseModels();
    const latest = d.rows.slice().sort((a, b) => b.at - a.at)[0];
    if (!latest) return d.headline;
    return d.headline + ' · ล่าสุด: ' + latest.th + (latest.status ? ' (' + latest.status + ')' : '') + (latest.msg ? ' — ' + latest.msg.slice(0, 90) : '');
}
const STATE_KEY = 'nino-model-state-v2';
function loadModelState() {
    try {
        const st = JSON.parse(localStorage.getItem(STATE_KEY) || 'null');
        if (!st || typeof st !== 'object')
            return;
        Object.entries(st.ok || {}).forEach(([m, t]) => { if (m) OK_MODELS.set(m, Number(t) || 0); });
        Object.entries(st.red || {}).forEach(([m, e]) => { if (m && e) { BENCHED.add(m); MODEL_ERR.set(m, e); } });
    }
    catch (e) { /* ไม่มีผลค้างที่อ่านได้ เริ่มใหม่ */ }
}
function saveModelState() {
    try {
        const red = {};
        BENCHED.forEach(m => { red[m] = MODEL_ERR.get(m) || { code: 'other', status: 0, errStatus: '', msg: '', at: Date.now() }; });
        localStorage.setItem(STATE_KEY, JSON.stringify({ v: 2, ok: Object.fromEntries(OK_MODELS), red }));
    }
    catch (e) { /* เก็บไม่ได้ก็ยังทำงานต่อในหน่วยความจำ */ }
}
function markModelOk(m) { if (!m) return; OK_MODELS.set(m, Date.now()); BENCHED.delete(m); MODEL_ERR.delete(m); RETRY_UNTIL.delete(m); saveModelState(); }
function markModelFailed(m) { if (!m) return; OK_MODELS.delete(m); BENCHED.add(m); if (_activeModel === m) _activeModel = null; saveModelState(); }
const FETCH_TIMEOUT = 45000;

async function _fetchWithTimeout(url, options, timeoutMs) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs || FETCH_TIMEOUT);
    try {
        return await geminiFetch(url, { ...options, signal: controller.signal });
    }
    finally {
        clearTimeout(timeoutId);
    }
}

async function mapLimit(items, limit, worker) {
    const results = new Array(items.length);
    let i = 0;
    async function run() {
        while (i < items.length) {
            const idx = i++;
            results[idx] = await worker(items[idx], idx);
        }
    }
    const runners = [];
    for (let k = 0; k < Math.min(limit, items.length); k++)
        runners.push(run());
    await Promise.all(runners);
    return results;
}

function getModelPool() {
    const cfg = getCfg();
    const pool = [];
    const add = m => {
        if (m && !BENCHED.has(m) && !inRetryWindow(m) && !pool.includes(m))
            pool.push(m);
    };
    add(cfg.preferredModel);
    add(_activeModel);
    add(cfg.model);
    [...OK_MODELS.keys()].forEach(add); // ทุกโมเดลที่ผ่านการค้นหาในรอบนี้ใช้ได้ทันที ไม่ต้องรอให้อยู่ในรายการที่บันทึก
    (cfg.modelList || []).forEach(add);
    // ติดตั้งใหม่ยังไม่รู้จักโมเดลเลย: ใช้รายการสำรองก่อน แต่ถ้ามีโมเดลถูกพักแล้ว ไม่สลับเงียบๆ (ให้ตอบว่ากดค้นหา)
    if (!pool.length && !BENCHED.size) GEMINI_FALLBACK.forEach(add);
    return pool;
}

const TEST_TIMEOUT = 9000;

async function _probeModelVersion(apiKey, model, ver) {
    try {
        const res = await _fetchWithTimeout(`https://${GEMINI_HOST}/${ver}/models/${model}:generateContent`, {
            method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey }, body: JSON.stringify({ contents: [{ parts: [{ text: 'hi' }] }], generationConfig: { maxOutputTokens: 1 } })
        }, TEST_TIMEOUT);
        if (!res.ok) {
            const ed = await res.json().catch(() => ({}));
            const msg = ed.error?.message || '';
            noteModelErr(model, res.status, ed.error?.status, msg, undefined, ed.error?.details);
            if (/not found|not supported|is not supported/i.test(msg))
                return { ok: false, invalid: true };
            if (res.status === 429 || ed.error?.status === 'RESOURCE_EXHAUSTED')
                return { ok: false, quota: true };
            if (MODEL_ERR.get(model)?.code === 'key')
                return { ok: false, key: true };
            return { ok: false };
        }
        const data = await res.json();
        if (data.candidates)
            return { ok: true, version: ver };
        noteModelErr(model, 0, '', 'ไม่มี candidates ในผลตอบ', 'empty');
        return { ok: false };
    }
    catch (e) {
        noteModelErr(model, 0, '', e && e.message || String(e));
        return { ok: false };
    }
}

// ทดสอบทีละเวอร์ชัน (ประหยัดโควตา): ลองเวอร์ชันถัดไปเฉพาะเมื่อผิดที่ความไม่รองรับของเวอร์ชันนั้น
// ถ้าโควตาหมดหรือคีย์ไม่ถูกต้อง ไม่ต้องลองต่อ เพราะจะได้ผลเดิม
async function testModel(apiKey, model) {
    if (OK_MODELS.has(model))
        return { ok: true, cached: true };
    let last = { ok: false };
    for (const ver of GEMINI_VERSIONS) {
        last = await _probeModelVersion(apiKey, model, ver);
        if (last.ok) {
            markModelOk(model);
            return last;
        }
        if (last.quota || last.key)
            break;
    }
    if (last.invalid)
        markModelFailed(model);
    else if (last.quota)
        applyQuotaState(model);
    if (last.key) {
        OK_MODELS.clear();
        saveModelState();
    }
    return last.invalid || last.quota || last.key ? last : { ok: false };
}

// คีย์ 9arm อยู่ในตู้นิรภัยชื่อ ninearm_key (Bearer) เมื่อค่าเป็นตัวแทน
const NINEARM_KEY = { vault: 'ninearm_key', bearer: true };
async function _ninearmFetch(url, options, timeoutMs, value) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs || FETCH_TIMEOUT);
    try {
        return await keyedFetch(url, { ...options, signal: controller.signal }, value, NINEARM_KEY);
    }
    finally {
        clearTimeout(timeoutId);
    }
}

async function testNinearm(cfg) {
    const pf = compatProfile(cfg);
    if (!pf.key)
        return { ok: false, error: 'ยังไม่ได้ใส่ API Key' };
    try {
        const res = await _ninearmFetch(`${pf.base}/chat/completions`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model: pf.models[0], messages: [{ role: 'user', content: 'hi' }], max_tokens: 1 })
        }, TEST_TIMEOUT, pf.key);
        if (!res.ok) {
            const ed = await res.json().catch(() => ({}));
            return { ok: false, error: (ed.error && (ed.error.message || ed.error)) || ('HTTP ' + res.status) };
        }
        return { ok: true };
    }
    catch (e) {
        return { ok: false, error: String(e && e.message || e) };
    }
}

async function compatOnce(pf, model, o) {
    const body = { model, messages: o.messages, temperature: o.temp, stream: !!o.onChunk };
    if (o.jsonMode)
        body.response_format = { type: 'json_object' };
    let res;
    for (let attempt = 0; attempt < 2; attempt++) {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), Math.max(FETCH_TIMEOUT, 90000));
        if (o.signal) {
            if (o.signal.aborted)
                controller.abort();
            else
                o.signal.addEventListener('abort', () => controller.abort(), { once: true });
        }
        try {
            setStatus('busy', `${pf.label} (${model})`);
            res = await keyedFetch(`${pf.base}/chat/completions`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: controller.signal
            }, pf.key, NINEARM_KEY);
        }
        catch (e) {
            if (e.name === 'AbortError' && !(o.signal && o.signal.aborted))
                throw new Error(model + ': timeout');
            throw e;
        }
        finally {
            clearTimeout(timeoutId);
        }
        if (res.ok)
            break;
        const ed = await res.json().catch(() => ({}));
        const msg = (ed.error && (ed.error.message || ed.error)) || `${pf.label} HTTP ${res.status}`;
        if (attempt === 0 && body.response_format && res.status === 400 && /response_format|json/i.test(String(msg))) {
            delete body.response_format;
            continue;
        }
        _lastFinishReason = null;
        const e = new Error(`${model}: ${String(msg).slice(0, 160)}`);
        if (res.status === 401 || res.status === 403)
            e.noFallback = true;
        throw e;
    }
    if (!o.onChunk) {
        const data = await res.json();
        const ch = data.choices && data.choices[0];
        const text = (ch && ch.message && ch.message.content) || '';
        _lastFinishReason = ch && ch.finish_reason === 'length' ? 'MAX_TOKENS' : null;
        if (window.ninoPC && data.usage)
            window.ninoPC.usage(data.usage);
        if (o.onTokenUsage && data.usage && data.usage.completion_tokens != null)
            o.onTokenUsage(data.usage.completion_tokens, 65536);
        if (!text)
            throw new Error(model + ': empty response');
        setStatus('on', `พร้อม (${model})`);
        updateModelBadge(model);
        return cleanResponse(text);
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '', fullText = '', lastLen = 0, streamFinish = null, streamBlock = '', _lastChunkT = 0, streamErr = null;
    const handleLine = (line) => {
        if (!line.startsWith('data:'))
            return;
        const js = line.slice(5).trim();
        if (!js || js === '[DONE]')
            return;
        try {
            const d = JSON.parse(js);
            const c0 = d.choices && d.choices[0];
            const chunk = (c0 && c0.delta && c0.delta.content) || '';
            if (c0 && c0.finish_reason)
                streamFinish = c0.finish_reason;
            if (d.usage && window.ninoPC)
                window.ninoPC.usage(d.usage);
            if (d.usage && d.usage.completion_tokens != null && o.onTokenUsage)
                o.onTokenUsage(d.usage.completion_tokens, 65536);
            fullText += chunk;
            const cleaned = cleanResponse(fullText);
            if (cleaned.length > lastLen) {
                const _now = performance.now();
                if (_now - _lastChunkT > 80) {
                    o.onChunk(cleaned.slice(lastLen));
                    lastLen = cleaned.length;
                    _lastChunkT = _now;
                }
            }
        }
        catch (_) { }
    };
    try {
        while (true) {
            const { done, value } = await reader.read();
            if (done)
                break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() || '';
            lines.forEach(handleLine);
        }
        if (buffer.trim())
            handleLine(buffer.trim());
    }
    catch (se) {
        if (se && se.name === 'AbortError')
            throw se;
        streamErr = se;
    }
    if (!fullText)
        throw streamErr || new Error(model + ': stream ended without content');
    {
        const _fin = cleanResponse(fullText);
        if (_fin.length > lastLen)
            o.onChunk(_fin.slice(lastLen));
    }
    _lastFinishReason = streamErr ? 'INTERRUPTED' : (streamFinish === 'length' ? 'MAX_TOKENS' : null);
    setStatus('on', `พร้อม (${model})`);
    updateModelBadge(model);
    return cleanResponse(fullText);
}

async function _imagesToCaptionText(messages, signal) {
    const out = [];
    for (const m of messages) {
        if (!Array.isArray(m.content)) {
            out.push(m);
            continue;
        }
        const text = m.content.filter(x => x.type === 'text').map(x => x.text).join('');
        const urls = m.content.filter(x => x.type === 'image_url').map(x => x.image_url && x.image_url.url).filter(Boolean);
        let addon = '';
        try {
            if (window.ninoImg && window.ninoImg.captionAddonFor)
                addon = await window.ninoImg.captionAddonFor(urls, signal);
        }
        catch (_) { }
        out.push({ role: m.role, content: text + (addon ? '\n\n' + addon : '\n\n[ผู้ใช้แนบรูปมา แต่โมเดลนี้อ่านรูปไม่ได้และไม่มีตาช่วย — บอกผู้ใช้ตรงๆ]') });
    }
    return out;
}

async function compatGenerate({ systemInstruction, contents, jsonMode = false, onChunk = null, onTokenUsage = null, signal = null, temperature = null }) {
    const cfg = getCfg();
    const pf = compatProfile(cfg);
    if (!pf.key)
        throw new Error('ยังไม่ได้ตั้งค่า ' + pf.label + ' API Key');
    let messages = [];
    let hasImg = false;
    if (systemInstruction)
        messages.push({ role: 'system', content: systemInstruction });
    for (const c of contents || []) {
        const ps = c.parts || [];
        const imgs = c.role === 'model' ? [] : ps.filter(p => p && p.inlineData && p.inlineData.data);
        const txt = ps.map(p => p.text || '').join('');
        if (imgs.length) {
            hasImg = true;
            const arr = [{ type: 'text', text: txt }];
            imgs.forEach(p => arr.push({ type: 'image_url', image_url: { url: 'data:' + (p.inlineData.mimeType || 'image/jpeg') + ';base64,' + p.inlineData.data } }));
            messages.push({ role: 'user', content: arr });
        }
        else
            messages.push({ role: c.role === 'model' ? 'assistant' : 'user', content: txt });
    }
    const temp = temperature != null ? temperature : pf.temp;
    let lastErr = null;
    for (const model of pf.models) {
        if (signal && signal.aborted)
            throw Object.assign(new Error('aborted'), { name: 'AbortError' });
        for (let attempt = 0; attempt < 2; attempt++) {
            if (signal && signal.aborted)
                throw Object.assign(new Error('aborted'), { name: 'AbortError' });
            try {
                return await compatOnce(pf, model, { messages, temp, jsonMode, onChunk, onTokenUsage, signal });
            }
            catch (err) {
                if (signal && signal.aborted)
                    throw err;
                lastErr = err;
                if (hasImg && /image|vision|multimodal|multi-modal|content.*(type|array)|expected.*string|unsupported.*(input|modal)/i.test(String(err && err.message || ''))) {
                    hasImg = false;
                    try {
                        if (window.ninoImg && window.ninoImg.markNoVision)
                            window.ninoImg.markNoVision(model);
                    }
                    catch (_) { }
                    messages = await _imagesToCaptionText(messages, signal);
                    continue;
                }
                if (err.noFallback)
                    break;
                if (attempt === 0)
                    await new Promise(r => setTimeout(r, 2000));
            }
        }
    }
    setStatus('err', String(lastErr && lastErr.message || 'ล้มเหลว').slice(0, 80));
    throw lastErr || new Error(pf.label + ' ล้มเหลว');
}

// OpenAI Responses API: the API key is only read by the Android Native Vault bridge.
// A browser-only build is intentionally refused so a raw key is never kept in WebView localStorage.
const OPENAI_KEY = { vault: 'openai_key', bearer: true };
async function openaiFetch(url, options, timeoutMs, value) {
    const controller = new AbortController();
    const externalSignal = options && options.signal;
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs || FETCH_TIMEOUT);
    const abort = () => controller.abort();
    if (externalSignal) {
        if (externalSignal.aborted) controller.abort();
        else externalSignal.addEventListener('abort', abort, { once: true });
    }
    try {
        return await keyedFetch(url, { ...options, signal: controller.signal }, value, OPENAI_KEY);
    }
    finally {
        clearTimeout(timeoutId);
        if (externalSignal) externalSignal.removeEventListener('abort', abort);
    }
}
function openaiResponseText(data) {
    if (data && typeof data.output_text === 'string' && data.output_text) return data.output_text;
    const out = data && Array.isArray(data.output) ? data.output : [];
    return out.flatMap(item => Array.isArray(item.content) ? item.content : [])
        .map(item => item && (item.type === 'output_text' ? item.text : item.type === 'refusal' ? item.refusal : ''))
        .filter(Boolean).join('');
}
function openaiUsage(usage, onTokenUsage) {
    if (!usage) return;
    if (window.ninoPC && typeof window.ninoPC.usage === 'function') window.ninoPC.usage(usage);
    if (onTokenUsage && usage.output_tokens != null) onTokenUsage(usage.output_tokens, 65536);
}
function openaiReady(cfg) {
    const key = cfg.openaiApiKey || '';
    const native = window.ninoNative;
    return !!(key === KEY_PH && native && native.keyVault && Number(native.bridgeLevel || 0) >= 8 && typeof window.ninoFetch === 'function');
}
async function testOpenAI(cfg) {
    const c = cfg || getCfg();
    if (!c.openaiApiKey) return { ok: false, error: 'ยังไม่ได้ใส่ OpenAI API key' };
    if (!openaiReady(c)) return { ok: false, error: 'ต้องบันทึก API key ใน Native Vault ของแอป Android ก่อน (Bridge 8 ขึ้นไป)' };
    try {
        const base = assertProviderEndpoint('openaiBaseUrl', c.openaiBaseUrl || DEFAULT_CFG.openaiBaseUrl);
        const model = String(c.openaiModel || 'gpt-6-luna').trim();
        const res = await openaiFetch(base + '/responses', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ model, input: 'Reply with OK.', max_output_tokens: 8 })
        }, TEST_TIMEOUT, c.openaiApiKey);
        if (!res.ok) {
            const body = await res.json().catch(() => ({}));
            const msg = body.error && (body.error.message || body.error) || 'HTTP ' + res.status;
            return { ok: false, error: String(msg).slice(0, 160) };
        }
        const data = await res.json();
        return openaiResponseText(data) ? { ok: true } : { ok: false, error: 'คำตอบว่าง' };
    }
    catch (e) {
        return { ok: false, error: String(e && e.message || e).slice(0, 160) };
    }
}
async function openaiGenerate({ systemInstruction, contents, jsonMode = false, onChunk = null, onTokenUsage = null, signal = null }) {
    const cfg = getCfg();
    const model = String(cfg.openaiModel || 'gpt-6-luna').trim();
    const key = cfg.openaiApiKey || '';
    if (!key) throw new Error('ยังไม่ได้ตั้งค่า OpenAI API key');
    if (!openaiReady(cfg)) throw new Error('OpenAI API key ต้องอยู่ใน Native Vault ของแอป Android (Bridge 8 ขึ้นไป)');
    const input = [];
    for (const c of contents || []) {
        const parts = c.parts || [];
        const text = parts.map(p => p && p.text || '').join('');
        const images = c.role === 'model' ? [] : parts.filter(p => p && p.inlineData && p.inlineData.data);
        let content = text;
        if (images.length) {
            content = [];
            if (text) content.push({ type: 'input_text', text });
            images.forEach(p => content.push({
                type: 'input_image',
                image_url: 'data:' + (p.inlineData.mimeType || 'image/jpeg') + ';base64,' + p.inlineData.data
            }));
        }
        input.push({ role: c.role === 'model' ? 'assistant' : 'user', content });
    }
    const body = { model, input, stream: !!onChunk };
    if (systemInstruction) body.instructions = systemInstruction;
    if (jsonMode) body.text = { format: { type: 'json_object' } };
    // GPT-6 models use their supported defaults; do not send a legacy temperature parameter.
    const base = assertProviderEndpoint('openaiBaseUrl', cfg.openaiBaseUrl || DEFAULT_CFG.openaiBaseUrl);
    setStatus('busy', 'OpenAI (' + model + ')');
    _lastFinishReason = null;
    const res = await openaiFetch(base + '/responses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal
    }, Math.max(FETCH_TIMEOUT, 90000), key);
    if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        const msg = data.error && (data.error.message || data.error) || 'HTTP ' + res.status;
        const err = new Error(String(msg).slice(0, 180));
        if (res.status === 401 || res.status === 403) err.noFallback = true;
        setStatus('err', 'OpenAI ล้มเหลว: ' + err.message.slice(0, 70));
        throw err;
    }
    if (!onChunk) {
        const data = await res.json();
        openaiUsage(data.usage, onTokenUsage);
        const text = openaiResponseText(data);
        if (!text) throw new Error('OpenAI: empty response');
        setStatus('on', 'พร้อม (' + model + ')');
        updateModelBadge(model);
        return cleanResponse(text);
    }
    if (!res.body || typeof res.body.getReader !== 'function') throw new Error('OpenAI: streaming response is unavailable');
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '', fullText = '', lastLen = 0, streamErr = null, usage = null, lastChunkT = 0, completed = false, incompleteReason = '';
    const handleLine = line => {
        if (!line.startsWith('data:')) return;
        const raw = line.slice(5).trim();
        if (!raw || raw === '[DONE]') return;
        try {
            const event = JSON.parse(raw);
            if (event.type === 'response.output_text.delta' && typeof event.delta === 'string') {
                fullText += event.delta;
                const cleaned = cleanResponse(fullText);
                if (cleaned.length > lastLen && performance.now() - lastChunkT > 60) {
                    onChunk(cleaned.slice(lastLen));
                    lastLen = cleaned.length;
                    lastChunkT = performance.now();
                }
            } else if (event.type === 'response.completed') {
                completed = true;
                usage = event.response && event.response.usage || usage;
                if (!fullText && event.response) fullText = openaiResponseText(event.response);
            } else if (event.type === 'response.incomplete') {
                incompleteReason = event.response && event.response.incomplete_details && event.response.incomplete_details.reason || '';
            } else if (event.type === 'response.failed' || event.type === 'error') {
                const e = event.response && event.response.error || event.error || {};
                streamErr = new Error(String(e.message || e.code || 'OpenAI stream failed').slice(0, 160));
            }
        } catch (_) { /* ignore incomplete SSE frames */ }
    };
    try {
        while (true) {
            if (signal && signal.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
            const part = await reader.read();
            if (part.done) break;
            buffer += decoder.decode(part.value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() || '';
            lines.forEach(handleLine);
        }
        buffer += decoder.decode();
        if (buffer.trim()) handleLine(buffer.trim());
    } catch (e) {
        if (e && e.name === 'AbortError') throw e;
        streamErr = e;
    }
    openaiUsage(usage, onTokenUsage);
    if (!fullText) throw streamErr || new Error('OpenAI: stream ended without content');
    _lastFinishReason = incompleteReason === 'max_output_tokens' ? 'MAX_TOKENS' : (streamErr || !completed ? 'INTERRUPTED' : null);
    const finalText = cleanResponse(fullText);
    if (finalText.length > lastLen) onChunk(finalText.slice(lastLen));
    setStatus('on', 'พร้อม (' + model + ')');
    updateModelBadge(model);
    return finalText;
}

async function healthCheck() {
    const cfg = getCfg();
    if (cfg.provider === 'openai') {
        if (!providerHasKey(cfg)) return false;
        const t = await testOpenAI(cfg);
        if (t.ok) {
            updateModelBadge(activeModelName(cfg));
            setStatus('on', 'พร้อม');
            return true;
        }
        setStatus('err', 'OpenAI ล้มเหลว' + (t.error ? ': ' + t.error : ''));
        return false;
    }
    if (cfg.provider === 'claude' || cfg.provider === 'gemini-proxy')
        return providerHasKey(cfg);
    if (isCompat(cfg.provider)) {
        if (!providerHasKey(cfg))
            return false;
        const t = await testNinearm(cfg);
        if (t.ok) {
            updateModelBadge(activeModelName(cfg));
            setStatus('on', 'พร้อม');
            return true;
        }
        setStatus('err', providerLabel(cfg.provider) + ' ล้มเหลว' + (t.error ? ': ' + t.error : ''));
        return false;
    }
    if (!cfg.apiKey)
        return false;
    const pool = getModelPool();
    for (const model of pool) {
        const test = await testModel(cfg.apiKey, model);
        if (test.ok) {
            _activeModel = model;
            updateModelBadge(model);
            return true;
        }
    }
    setStatus('err', failReason());
    return false;
}

let _bgSearchKey = null;
async function listGeminiModels(apiKey) {
    const verTries = GEMINI_VERSIONS.map(ver => _fetchWithTimeout(`https://${GEMINI_HOST}/${ver}/models`, { headers: { 'x-goog-api-key': apiKey } }, TEST_TIMEOUT).then(res => res.ok ? res.json() : null).catch(() => null));
    const verResults = await Promise.all(verTries);
    for (const data of verResults) {
        if (data && data.models) {
            const found = data.models.filter(m => m.name.includes('gemini') && m.supportedGenerationMethods?.includes('generateContent')).map(m => m.name.replace('models/', ''));
            if (found.length)
                return found;
            break;
        }
    }
    return [];
}
// งานอัตโนมัติพื้นหลัง: รอบเดียวต่อคีย์ต่อการเปิดแอป
// 1) ลองใหม่เฉพาะโมเดลที่โควตาหมด (เท่านั้นที่กลับมาได้เอง) 2) ทดสอบเฉพาะโมเดลที่ยังไม่รู้ผล
// โมเดลที่ผ่านแล้วไม่ถูกเรียกซ้ำ และไม่มีการเขียนทับรายการที่บันทึกไว้
async function ensureModelPool() {
    const cfg = getCfg();
    if (isCompat(cfg.provider) || cfg.provider === 'gemini-proxy' || !cfg.apiKey)
        return;
    if (_bgSearchKey === cfg.apiKey)
        return;
    _bgSearchKey = cfg.apiKey;
    const quotaRetry = [...BENCHED].filter(m => MODEL_ERR.get(m)?.code === 'quota' && MODEL_ERR.get(m)?.qk !== 'zero');
    const listed = await listGeminiModels(cfg.apiKey);
    const unknown = listed.filter(m => !OK_MODELS.has(m) && !BENCHED.has(m) && !inRetryWindow(m));
    const toTest = [...new Set([...quotaRetry, ...unknown])];
    for (const model of toTest) // ทีละตัว ไม่ยิงขนาน
        await testModel(cfg.apiKey, model);
}

function cleanResponse(raw) {
    if (!raw)
        return '';
    let c = raw.replace(/<think>[\s\S]*?(?:<\/think>|$)/gi, '').replace(/^```(?:html|javascript|json|css)?\s*/i, '').replace(/\s*```$/i, '').trim();
    c = c.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img src="$2" alt="$1">');
    return c;
}

async function geminiGenerate({ systemInstruction, contents, jsonMode = false, onChunk = null, onTokenUsage = null, signal = null, temperature = null, localOk = false, noLocal = false }) {
    const cfg = getCfg();
    if (cfg.provider === 'openai')
        return openaiGenerate({ systemInstruction, contents, jsonMode, onChunk, onTokenUsage, signal });
    if (isCompat(cfg.provider))
        return compatGenerate({ systemInstruction, contents, jsonMode, onChunk, onTokenUsage, signal, temperature });
    if (cfg.provider === 'claude')
        return claudeGenerate({ systemInstruction, contents, jsonMode, onChunk, onTokenUsage, signal, temperature });
    if (cfg.provider === 'gemini-proxy')
        return gpGenerate({ systemInstruction, contents, jsonMode, onChunk, onTokenUsage, signal, temperature });
    if (!cfg.apiKey) {
        // ไม่มี API Key: ใช้โมเดลในเครื่องถ้าเปิดไว้ (แชตโค้ดและโรลเพลย์เท่านั้น ผู้เรียกที่ส่ง noLocal จะไม่ใช้)
        const L = window.NINOLocalLLM;
        // โมเดลในเครื่องใช้ได้เฉพาะแชตโค้ดและโรลเพลย์ที่ส่ง localOk มาเอง (งานเสริม เช่น ตั้งชื่อหัวข้อ สรุปโน้ต ไม่ใช้)
        if (localOk && !noLocal && L && L.enabled()) {
            if (L.isReady())
                return L.generate({ systemInstruction, contents, onChunk, signal, temperature });
            if (L.canAutoLoad() && L.status().state !== 'downloading')
                L.load().catch(() => { /* สถานะแสดงในแท็บ LLM ของคอนโซล */ });
            if (!L.consented() || L.interrupted()) L.panel();
        }
        throw new Error(localOk && !noLocal && L && L.canAutoLoad() ? 'กำลังเตรียมโมเดลในเครื่อง ลองอีกครั้งเมื่อโหลดเสร็จ' : 'ยังไม่ได้ตั้งค่า API Key');
    }
    const pool = getModelPool();
    if (!pool.length)
        throw new Error('ตอนนี้ไม่มีโมเดลที่ใช้ได้ (ถูกพักเพราะโควตาหรือไม่พบ) กดค้นหาโมเดลเพื่อทดสอบใหม่ · ' + diagnoseModels().headline + nextRetryHint());
    _lastFinishReason = null;
    let lastErr = null;
    modelLoop: for (const model of pool) {
        const maxOut = MAX_OUTPUT_BY_MODEL[model] || MAX_OUTPUT_BY_MODEL.default;
        const generationConfig = { maxOutputTokens: maxOut, temperature: temperature != null ? temperature : (Number(cfg.temperature) || 0.7), topP: 0.9 };
        if (/gemini-2\.5-flash/.test(model))
            generationConfig.thinkingConfig = { thinkingBudget: 0 };
        if (jsonMode)
            generationConfig.responseMimeType = 'application/json';
        const bodyBase = {
            contents, systemInstruction: { parts: [{ text: systemInstruction }] }, generationConfig, safetySettings: SAFETY_SETTINGS
        };
        for (const ver of GEMINI_VERSIONS) {
            const MAX_ATTEMPTS = 2;
            for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
                try {
                    setStatus('busy', `${model} (${ver})`);
                    const endpoint = onChunk ? 'streamGenerateContent' : 'generateContent';
                    const url = `https://${GEMINI_HOST}/${ver}/models/${model}:${endpoint}${onChunk ? '?alt=sse' : ''}`;
                    const controller = new AbortController();
                    const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT);
                    const combinedSignal = signal;
                    if (combinedSignal) {
                        if (combinedSignal.aborted)
                            controller.abort();
                        else
                            combinedSignal.addEventListener('abort', () => controller.abort(), { once: true });
                    }
                    let res;
                    try {
                        res = await geminiFetch(url, {
                            method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cfg.apiKey }, body: JSON.stringify(bodyBase), signal: controller.signal
                        });
                    }
                    finally {
                        clearTimeout(timeoutId);
                    }
                    if (!res.ok) {
                        const ed = await res.json().catch(() => ({}));
                        const errStatus = ed.error?.status;
                        const msg = ed.error?.message || `HTTP ${res.status}`;
                        noteModelErr(model, res.status, errStatus, msg, undefined, ed.error?.details);
                        if (res.status === 404 || errStatus === 'NOT_FOUND' || /not found|not supported|is not supported/i.test(msg)) {
                            markModelFailed(model);
                            lastErr = new Error(msg);
                            break;
                        }
                        const qe = MODEL_ERR.get(model);
                        if (qe && qe.code === 'quota' && qe.qk) { // โควตาที่รู้ชนิดแล้ว: ลองซ้ำหรือลองเวอร์ชันอื่นในรอบนี้ไม่มีประโยชน์
                            applyQuotaState(model);
                            lastErr = new Error(msg);
                            continue modelLoop;
                        }
                        if (errStatus === 'RESOURCE_EXHAUSTED' || errStatus === 'UNAVAILABLE' || res.status === 429 || res.status === 503) {
                            lastErr = new Error(errStatus || msg);
                            if (attempt < MAX_ATTEMPTS) {
                                await new Promise(r => setTimeout(r, Math.min(5000, 200 * Math.pow(2, attempt - 1))));
                                continue;
                            }
                            if (errStatus === 'RESOURCE_EXHAUSTED' || res.status === 429)
                                applyQuotaState(model); // โควตาหมด (ชนิดไม่ทราบ): พักจนกว่าจะค้นหาโมเดลใหม่
                            break;
                        }
                        throw new Error(msg);
                    }
                    if (!onChunk) {
                        const data = await res.json();
                        const text = data.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
                        _lastFinishReason = data.candidates?.[0]?.finishReason || (data.promptFeedback?.blockReason ? 'PROMPT_BLOCKED_' + data.promptFeedback.blockReason : null);
                        if (window.ninoPC && data.usageMetadata)
                            window.ninoPC.usage(data.usageMetadata);
                        if (onTokenUsage && data.usageMetadata?.candidatesTokenCount != null)
                            onTokenUsage(data.usageMetadata.candidatesTokenCount, maxOut);
                        setStatus('on', `พร้อม (${model})`);
                        updateModelBadge(model);
                        _activeModel = model;
                        markModelOk(model);
                        return cleanResponse(text);
                    }
                    const reader = res.body.getReader();
                    const decoder = new TextDecoder();
                    let buffer = '', fullText = '', lastLen = 0, streamFinish = null, streamBlock = '', streamErr = null;
                    const handleLine = (line) => {
                        if (!line.startsWith('data:'))
                            return;
                        const js = line.slice(5).trim();
                        if (!js || js === '[DONE]')
                            return;
                        try {
                            const d = JSON.parse(js);
                            const chunk = (d.candidates?.[0]?.content?.parts || []).map(p => (p && !p.thought && p.text) || '').join('');
                            if (d.candidates?.[0]?.finishReason)
                                streamFinish = d.candidates[0].finishReason;
                            if (d.promptFeedback?.blockReason)
                                streamBlock = d.promptFeedback.blockReason;
                            if (d.usageMetadata && window.ninoPC)
                                window.ninoPC.usage(d.usageMetadata);
                            if (d.usageMetadata?.candidatesTokenCount != null && onTokenUsage)
                                onTokenUsage(d.usageMetadata.candidatesTokenCount, maxOut);
                            fullText += chunk;
                            const cleaned = cleanResponse(fullText);
                            if (cleaned.length > lastLen) {
                                onChunk(cleaned.slice(lastLen));
                                lastLen = cleaned.length;
                            }
                        }
                        catch (_) { }
                    };
                    try {
                        while (true) {
                            const { done, value } = await reader.read();
                            if (done)
                                break;
                            buffer += decoder.decode(value, { stream: true });
                            const lines = buffer.split('\n');
                            buffer = lines.pop() || '';
                            lines.forEach(handleLine);
                        }
                        if (buffer.trim())
                            handleLine(buffer.trim());
                    }
                    catch (se) {
                        if (se && se.name === 'AbortError')
                            throw se;
                        streamErr = se;
                    }
                    if (!fullText) {
                        noteModelErr(model, 0, '', streamErr ? (streamErr.message || String(streamErr)) : 'Stream ended without content', streamErr ? undefined : 'empty');
                        lastErr = streamErr || new Error('Stream ended without content');
                        if (attempt < MAX_ATTEMPTS) {
                            await new Promise(r => setTimeout(r, 1000));
                            continue;
                        }
                        break;
                    }
                    _lastFinishReason = streamErr ? 'INTERRUPTED' : (streamBlock && !streamFinish ? 'PROMPT_BLOCKED_' + streamBlock : (streamFinish || 'INTERRUPTED'));
                    setStatus('on', `พร้อม (${model})`);
                    updateModelBadge(model);
                    _activeModel = model;
                    markModelOk(model);
                    return cleanResponse(fullText);
                }
                catch (e) {
                    if (e.name === 'AbortError')
                        throw e;
                    noteModelErr(model, 0, '', e && e.message || String(e));
                    lastErr = e;
                    if (attempt < MAX_ATTEMPTS) {
                        await new Promise(r => setTimeout(r, Math.min(5000, 200 * Math.pow(2, attempt - 1))));
                        continue;
                    }
                    break;
                }
            }
        }
    }
    const why = failReason();
    setStatus('err', why);
    throw new Error(why);
}

async function discoverModelsUI(apiKey) {
    const cfg0 = getCfg();
    if (isCompat(cfg0.provider)) {
        const c = document.getElementById('model-list-container');
        const pf = compatProfile(cfg0);
        if (c)
            c.innerHTML = '<div class="model-item pending">กำลังทดสอบ ' + pf.label + '...</div>';
        const good = [];
        const rows = await mapLimit(pf.models, 3, async (m) => {
            const t = await testNinearm({ ...cfg0, ninearmModel: m });
            if (t.ok)
                good.push(m);
            return `<div class="model-item ${t.ok ? 'active' : 'failed'}">${t.ok ? '[OK]' : '[FAIL]'} ${m}</div>`;
        });
        if (c)
            c.innerHTML = rows.join('');
        return good;
    }
    MODEL_ERR.clear(); // การค้นหาแต่ละครั้งวินิจฉัยใหม่ ไม่ใช้ผลเก่า
    const container = document.getElementById('model-list-container');
    if (container)
        container.innerHTML = '<div class="model-item pending">กำลังค้นหา...</div>';
    const verTries = GEMINI_VERSIONS.map(ver => _fetchWithTimeout(`https://${GEMINI_HOST}/${ver}/models`, { headers: { 'x-goog-api-key': apiKey } }, TEST_TIMEOUT).then(res => res.ok ? res.json() : null).catch(() => null));
    const verResults = await Promise.all(verTries);
    let discovered = null;
    for (const data of verResults) {
        if (data && data.models) {
            discovered = data.models.filter(m => m.name.includes('gemini') && m.supportedGenerationMethods?.includes('generateContent')).map(m => m.name.replace('models/', ''));
            break;
        }
    }
    if (!discovered || !discovered.length) {
        discovered = [];
        if (container)
            container.innerHTML = '<div class="model-item failed">ไม่พบโมเดล — ใช้ fallback</div>';
    }
    if (container)
        container.innerHTML = '';
    const board = makeModelBoard(container, apiKey);
    const itemMap = new Map();
    _modelItemEls = [];
    for (const model of discovered) {
        const item = document.createElement('div');
        item._model = model;
        buildCard(item, 'pending', model, null, 'กำลังทดสอบ...');
        item._state = 'pending';
        board.green.appendChild(item);
        itemMap.set(model, item);
        _modelItemEls.push(item);
    }
    const cfg = getCfg();
    const tested = await mapLimit(discovered, 6, async (model) => {
        const t0 = performance.now();
        const result = await testModel(apiKey, model);
        const ms = Math.round(performance.now() - t0);
        const item = itemMap.get(model);
        if (result.ok) {
            if (item)
                showModelOk(item, model, ms, board);
            return model;
        }
        if (item)
            showModelFail(item, model, ms, board, apiKey);
        return null;
    });
    const results = tested.filter(Boolean);
    const diag = diagnoseModels();
    if (container) {
        const h = document.createElement('div');
        h.className = 'nmb-sum ' + (results.length ? 'ok' : 'fail');
        h.textContent = 'สรุป: ' + diag.headline;
        container.insertBefore(h, container.firstChild);
    }
    if (!results.length)
        setStatus('err', failReason());
    if (results.length) {
        document.getElementById('cfg-model-list').value = results.join(', ');
        updateModelSelectionUI(container, cfg.model);
    }
    return results;
}

// บอร์ดสองคอลัมน์ สไตล์ไซไฟ-เรโทร: ซ้ายเขียว ONLINE = ใช้ได้, ขวาแดง OFFLINE = ใช้ไม่ได้/พัก (มีปุ่มทดสอบอีกครั้ง)
let _modelItemEls = [];
function makeHead(title) {
    const h = document.createElement('div');
    h.className = 'nmb-head';
    const t = document.createElement('span');
    t.textContent = title;
    const c = document.createElement('span');
    c.className = 'nmb-count';
    c.textContent = '00';
    h.appendChild(t);
    h.appendChild(c);
    h._count = c;
    return h;
}
function refreshBoardCount(board) {
    if (!board)
        return;
    const okN = _modelItemEls.filter(it => it._state === 'ok').length;
    const failN = _modelItemEls.filter(it => it._state === 'fail').length;
    if (board.gCount)
        board.gCount.textContent = String(okN).padStart(2, '0');
    if (board.rCount)
        board.rCount.textContent = String(failN).padStart(2, '0');
    if (board.swOk && board.swOk.setAttribute) board.swOk.setAttribute('data-n', String(okN));
    if (board.swFail && board.swFail.setAttribute) board.swFail.setAttribute('data-n', String(failN));
}
function makeModelBoard(container, apiKey) {
    _rings = [];
    if (_boardTimer && typeof clearInterval === 'function') { clearInterval(_boardTimer); _boardTimer = null; }
    const board = { container, green: null, red: null, apiKey, gCount: null, rCount: null };
    const wrap = document.createElement('div');
    wrap.className = 'nmb';
    const green = document.createElement('div');
    green.className = 'nmb-col col-ok';
    const red = document.createElement('div');
    red.className = 'nmb-col col-fail';
    const gh = makeHead('▮ ONLINE · ใช้ได้');
    const rh = makeHead('▮ OFFLINE · ใช้ไม่ได้');
    board.gCount = gh._count;
    board.rall = null;
    board.rCount = rh._count;
    green.appendChild(gh);
    const rall = document.createElement('button');
    rall.className = 'nmb-btn';
    rall.textContent = 'ทดสอบแดงทั้งหมด';
    red.appendChild(rh);
    red.appendChild(rall);
    board.rall = rall;
    // สองจอ: จอเขียว (ใช้ได้) และจอแดง (ใช้ไม่ได้) สลับด้วยปุ่ม ทั้งสองคอลัมน์ยังอยู่ใน DOM
    const sw = document.createElement('div');
    sw.className = 'nmb-switch';
    const swOk = document.createElement('button');
    swOk.type = 'button'; swOk.className = 'nmb-sw col-ok'; swOk.textContent = 'ใช้ได้ · ONLINE';
    const swFail = document.createElement('button');
    swFail.type = 'button'; swFail.className = 'nmb-sw col-fail'; swFail.textContent = 'ใช้ไม่ได้ · OFFLINE';
    const setAttr = (el, k, v) => { if (el && el.setAttribute) el.setAttribute(k, v); };
    const setView = (v) => {
        setAttr(wrap, 'data-view', v);
        setAttr(swOk, 'aria-selected', String(v === 'ok'));
        setAttr(swFail, 'aria-selected', String(v === 'fail'));
    };
    swOk.onclick = () => setView('ok');
    swFail.onclick = () => setView('fail');
    sw.appendChild(swOk); sw.appendChild(swFail);
    board.swOk = swOk; board.swFail = swFail;
    setView('ok');
    wrap.appendChild(green);
    wrap.appendChild(red);
    wrap.appendChild(sw);
    if (container)
        container.appendChild(wrap);
    board.green = green;
    board.red = red;
    rall.onclick = async () => {
        const reds = _modelItemEls.filter(it => it._state === 'fail');
        await mapLimit(reds, 6, async (it) => retestModelItem(it, board));
        refreshBoardCount(board);
    };
    refreshBoardCount(board);
    return board;
}
// การ์ดหนึ่งใบ = แผ่นโฮโลแกรม: สถานะ ms เหตุผล (ตัวอักษรทุกตัวใส่ด้วย textContent ไม่ใช้ innerHTML)
// ทุกเอฟเฟกต์มาจากข้อมูลจริงเท่านั้น: แท่งความหน่วงมาจาก ms, วงนับถอยหลังและข้อความเหตุผลมาจาก retryDelay ของ Google
// ไม่มีการเรียก API จากเอฟเฟกต์ใดๆ และตัวนับหยุดเองเมื่อไม่มีวงที่กำลังนับ
let _rings = [];
let _boardTimer = null;
function latencyLevel(ms) {
    if (ms == null) return 0;
    if (ms < 400) return 5;
    if (ms < 800) return 4;
    if (ms < 1500) return 3;
    if (ms < 3000) return 2;
    return 1;
}
function buildLatencyBars(ms) {
    const wrap = document.createElement('span');
    wrap.className = 'nmb-lat';
    const lvl = latencyLevel(ms);
    for (let i = 1; i <= 5; i++) {
        const b = document.createElement('span');
        b.className = 'nmb-bar' + (i <= lvl ? ' on' : '');
        b.style.cssText = 'height:' + (4 + i * 2) + 'px;';
        wrap.appendChild(b);
    }
    return wrap;
}
function buildRing(model, whyEl) {
    const e = MODEL_ERR.get(model);
    const t = RETRY_UNTIL.get(model);
    if (!e || !t || !e.retryMs) return null;
    const ring = document.createElement('span');
    ring.className = 'nmb-ring';
    const txt = document.createElement('span');
    txt.className = 'nmb-ring-txt';
    ring.appendChild(txt);
    ring._model = model;
    ring._total = e.retryMs;
    ring._txt = txt;
    ring._why = whyEl || null;
    _rings.push(ring);
    tickRings();
    if (!_boardTimer && _rings.length && typeof setInterval === 'function')
        _boardTimer = setInterval(tickRings, 1000);
    return ring;
}
// ทุกวินาที: อัปเดตวงและข้อความเหตุผลให้ตรงกับเวลาที่เหลือจริง แล้วทิ้งวงที่หมดเวลาหรือถูกลบออกจากหน้าจอ
function tickRings() {
    const now = Date.now();
    _rings = _rings.filter(r => {
        if (r.isConnected === false) return false; // การ์ดถูกแทนที่หรือหน้าค้นหาถูกล้างแล้ว
        const left = Math.max(0, (RETRY_UNTIL.get(r._model) || 0) - now);
        const p = r._total ? left / r._total : 0;
        r.style.cssText = '--p:' + p.toFixed(3) + ';';
        if (left > 0) {
            r._txt.textContent = Math.ceil(left / 1000) + 's';
            r.className = 'nmb-ring';
            if (r._why) r._why.textContent = 'เรียกถี่เกินต่อนาที รอ ' + Math.ceil(left / 1000) + ' วินาที';
            return true;
        }
        r._txt.textContent = 'พร้อม';
        r.className = 'nmb-ring ready';
        if (r._why) r._why.textContent = 'พ้นช่วงรอของ Google แล้ว · กดทดสอบอีกครั้งได้';
        return false; // หมดเวลาแล้ว ไม่ต้องนับต่อ
    });
    if (!_rings.length && _boardTimer && typeof clearInterval === 'function') {
        clearInterval(_boardTimer);
        _boardTimer = null;
    }
}
// ข้อความบอกเวลารอของโมเดลที่จะพร้อมเร็วที่สุด ใช้ในข้อความ error เมื่อไม่มีโมเดลให้เรียก
function nextRetryHint() {
    const now = Date.now();
    const waits = [...RETRY_UNTIL.values()].filter(t => t > now).map(t => t - now);
    if (!waits.length) return '';
    return ' · โมเดลที่เร็วที่สุดจะพร้อมใน ' + Math.ceil(Math.min(...waits) / 1000) + ' วินาที';
}
function holoTilt(card, ev) {
    if (ev && ev.pointerType && ev.pointerType !== 'mouse') return; // จอสัมผัส: ไม่เอียงตามนิ้วที่กำลังลากเลื่อนหน้า
    const r = card.getBoundingClientRect ? card.getBoundingClientRect() : null;
    if (!r || !r.width || !r.height || !card.style || !card.style.setProperty) return;
    const x = Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width));
    const y = Math.min(1, Math.max(0, (ev.clientY - r.top) / r.height));
    card.style.setProperty('--rx', (x - 0.5).toFixed(3));
    card.style.setProperty('--ry', (y - 0.5).toFixed(3));
    card.style.setProperty('--sx', (x * 100).toFixed(1) + '%');
    card.style.setProperty('--sy', (y * 100).toFixed(1) + '%');
}
function holoReset(card) {
    if (!card.style || !card.style.setProperty) return;
    card.style.setProperty('--rx', '0');
    card.style.setProperty('--ry', '0');
}
function buildCard(item, state, model, ms, reason) {
    const wasSel = (item.className || '').split(' ').includes('sel');
    item.className = 'nmb-card ' + state + (wasSel ? ' sel' : '');
    item.textContent = '';
    item.onpointermove = (ev) => holoTilt(item, ev);
    item.onpointerleave = () => holoReset(item);
    item.onkeydown = null; // การ์ดที่ไม่ใช่เขียวต้องไม่รับคีย์บอร์ดเลือกโมเดล
    if (typeof item.removeAttribute === 'function') { item.removeAttribute('role'); item.removeAttribute('tabindex'); }
    const sheen = document.createElement('span');
    sheen.className = 'nmb-sheen';
    item.appendChild(sheen);
    const top = document.createElement('div');
    top.className = 'nmb-top';
    const tag = document.createElement('span');
    tag.textContent = state === 'ok' ? '◉ ONLINE' : state === 'fail' ? '⚠ OFFLINE' : '◌ SCAN';
    const msEl = document.createElement('span');
    msEl.textContent = ms != null ? ms + 'ms' : '';
    top.appendChild(tag);
    top.appendChild(msEl);
    const name = document.createElement('div');
    name.className = 'nmb-name';
    name.textContent = model;
    item.appendChild(top);
    item.appendChild(name);
    if (state === 'ok' && ms != null)
        item.appendChild(buildLatencyBars(ms));
    let why = null;
    if (reason) {
        why = document.createElement('div');
        why.className = 'nmb-why';
        why.textContent = reason;
        item.appendChild(why);
    }
    if (state === 'fail') {
        const ring = buildRing(model, why);
        if (ring)
            item.appendChild(ring);
    }
    return item;
}
// การ์ดเขียวใช้คีย์บอร์ดได้: โฟกัสด้วย Tab และเลือกด้วย Enter หรือ Space
function makeKeyboardCard(item, onActivate) {
    item.onclick = onActivate;
    if (typeof item.setAttribute === 'function') {
        item.setAttribute('role', 'button');
        item.setAttribute('tabindex', '0');
    }
    item.onkeydown = (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
            ev.preventDefault();
            onActivate();
        }
    };
}
function showModelOk(item, model, ms, board) {
    item._state = 'ok';
    buildCard(item, 'ok', model, ms, '');
    makeKeyboardCard(item, () => {
        document.getElementById('cfg-model').value = model;
        updateModelSelectionUI(board.container, model);
    });
    board.green.appendChild(item);
    refreshBoardCount(board);
}
function showModelFail(item, model, ms, board, apiKey) {
    item._state = 'fail';
    item.onclick = null;
    const e = MODEL_ERR.get(model);
    const why = e ? quotaLabel(e) + (e.status ? ' · HTTP ' + e.status : '') : 'ไม่ทราบสาเหตุ';
    buildCard(item, 'fail', model, ms, why);
    const rb = document.createElement('button');
    rb.className = 'nmb-btn';
    rb.textContent = 'ทดสอบอีกครั้ง';
    rb.onclick = (ev) => { if (ev && ev.stopPropagation) ev.stopPropagation(); return retestModelItem(item, board); };
    item.appendChild(rb);
    if (board.rall && board.rall.parentNode === board.red && board.red.insertBefore)
        board.red.insertBefore(item, board.rall);
    else
        board.red.appendChild(item);
    refreshBoardCount(board);
}
async function retestModelItem(item, board) {
    const model = item._model;
    item._state = 'pending';
    item.onclick = null;
    buildCard(item, 'pending', model, null, 'ทดสอบอีกครั้ง...');
    const t0 = performance.now();
    const r = await testModel(board.apiKey, model);
    const ms = Math.round(performance.now() - t0);
    if (r.ok)
        showModelOk(item, model, ms, board);
    else
        showModelFail(item, model, ms, board, board.apiKey);
    return r.ok;
}
function updateModelSelectionUI(container, selected) {
    if (!container)
        return;
    _modelItemEls.forEach(el => {
        const cls = (el.className || '').split(' ').filter(c => c && c !== 'sel');
        if (el._model === selected && el._state === 'ok')
            cls.push('sel');
        el.className = cls.join(' ');
    });
}

let _lastStatusText = '';
function setStatus(state, text) {
    _lastStatusText = text || _lastStatusText;
    const dot = document.getElementById('status-dot');
    const ind = document.getElementById('status-indicator');
    if (dot)
        dot.className = state === 'on' ? 'on' : state === 'busy' ? 'busy' : state === 'err' ? 'err' : '';
    if (ind && text)
        ind.textContent = text;
}

function updateModelBadge(model) {
    const b = document.getElementById('model-badge');
    if (!b)
        return;
    const cfg = getCfg();
    if (cfg.provider === 'openai') {
        b.textContent = 'OpenAI · ' + String(model || activeModelName(cfg)).split('/').pop();
        b.style.background = 'rgba(16,163,127,0.2)';
        b.style.color = '#8BE0C2';
        b.style.borderColor = 'rgba(16,163,127,0.4)';
    }
    else if (isCompat(cfg.provider)) {
        b.textContent = providerLabel(cfg.provider) + ' · ' + String(model || activeModelName(cfg)).split('/').pop();
        b.style.background = 'rgba(137,87,229,0.2)';
        b.style.color = '#C9A8F5';
        b.style.borderColor = 'rgba(137,87,229,0.4)';
    }
    else {
        b.textContent = model || 'gemini';
        b.style.background = 'rgba(31,111,235,0.2)';
        b.style.color = '#F28AB2';
        b.style.borderColor = 'rgba(31,111,235,0.4)';
    }
}

loadModelState();
window.ninoDiagnose = () => diagnoseModels();
window.ninoFailReason = () => failReason();
window.ninoModelStatus = () => _lastStatusText;
// ตัวอ่านอย่างเดียวสำหรับแผงเลือกโมเดล (ไม่เปลี่ยนการทำงานของ pool)
window.ninoModels = {
    candidates: () => [...OK_MODELS.keys()].filter(m => !BENCHED.has(m)),
};
