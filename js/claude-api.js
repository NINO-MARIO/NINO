'use strict';
/* Claude เป็น API ของ NINO ผ่าน proxy ของเจ้าของ (tools/claude-proxy/server.js)
   - ตัวเลือก "Claude" ซ่อนอยู่ จนกว่าจะปลดล็อกด้วยรหัสในหน้าตั้งค่า (เก็บในเครื่อง)
   - การซ่อนนี้เป็นแค่การไม่แสดงให้ผู้ใช้เห็น ไม่ใช่ความปลอดภัย: ความปลอดภัยจริงคือ PROXY_TOKEN ฝั่งเซิร์ฟเวอร์
   - แอปไม่เก็บ Anthropic key เลย แอปถือแค่ URL ของ proxy กับรหัส proxy
   - ไม่ใช้ stream: ได้คำตอบทั้งก้อนแล้วเรียก onChunk ครั้งเดียว */
const CLAUDE_UNLOCK_HASH = 931211268; // รหัสปลดล็อกผ่าน claudeHash() (ไม่ใช่การเข้ารหัส)
const CLAUDE_UNLOCK_KEY = 'nino.claude.unlocked';
const CLAUDE_DEFAULT_MODEL = 'claude-haiku-5-5';
const CLAUDE_MAX_TOKENS = 8192;
const CLAUDE_TIMEOUT = 90000;

function claudeHash(s) {
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h >>> 0;
}

function claudeIsUnlocked() {
    try { return localStorage.getItem(CLAUDE_UNLOCK_KEY) === '1'; }
    catch (_) { return false; }
}

function claudeTryUnlock(code) {
    const ok = claudeHash(String(code || '').trim()) === CLAUDE_UNLOCK_HASH;
    if (ok) {
        try { localStorage.setItem(CLAUDE_UNLOCK_KEY, '1'); }
        catch (_) { /* ปลดล็อกได้เฉพาะรอบนี้ */ }
    }
    return ok;
}

// แปลง contents ของ Gemini เป็นรูปแบบ messages ของ Claude: รวมข้อความ role เดียวกันติดกัน และต้องเริ่มด้วย user
function claudeMessages(contents) {
    const out = [];
    for (const c of contents || []) {
        const role = c.role === 'model' ? 'assistant' : 'user';
        const blocks = [];
        for (const p of c.parts || []) {
            if (p && p.text)
                blocks.push({ type: 'text', text: p.text });
            if (p && p.inlineData && p.inlineData.data && role === 'user')
                blocks.push({ type: 'image', source: { type: 'base64', media_type: p.inlineData.mimeType || 'image/jpeg', data: p.inlineData.data } });
        }
        if (!blocks.length)
            continue;
        const last = out[out.length - 1];
        if (last && last.role === role)
            last.content.push(...blocks);
        else
            out.push({ role, content: blocks });
    }
    if (!out.length || out[0].role !== 'user')
        out.unshift({ role: 'user', content: [{ type: 'text', text: '(เริ่มบทสนทนา)' }] });
    return out;
}

async function claudeGenerate({ systemInstruction, contents, jsonMode = false, onChunk = null, onTokenUsage = null, signal = null, temperature = null }) {
    const cfg = getCfg();
    const rawUrl = String(cfg.claudeProxyUrl || '').trim().replace(/\/+$/, '');
    const token = String(cfg.claudeProxyToken || '').trim();
    if (!rawUrl || !token)
        throw new Error('ยังไม่ได้ตั้งค่า Claude proxy (URL และรหัส)');
    const url = assertProviderEndpoint('claudeProxyUrl', rawUrl);
    const model = String(cfg.claudeModel || '').trim() || CLAUDE_DEFAULT_MODEL;
    const system = (systemInstruction || '') + (jsonMode ? '\nตอบเป็น JSON เท่านั้น' : '');
    const t = temperature != null ? temperature : (Number(cfg.temperature) || 0.7);
    const body = {
        model, max_tokens: CLAUDE_MAX_TOKENS, messages: claudeMessages(contents), temperature: Math.min(1, Math.max(0, t))
    };
    if (system.trim())
        body.system = system;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), CLAUDE_TIMEOUT);
    if (signal) {
        if (signal.aborted)
            controller.abort();
        else
            signal.addEventListener('abort', () => controller.abort(), { once: true });
    }
    let res;
    try {
        setStatus('busy', 'Claude (' + model + ')');
        res = await keyedFetch(url + '/v1/messages', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: controller.signal
        }, token, { vault: 'claude_proxy_token', bearer: true });
    }
    catch (e) {
        if (e.name === 'AbortError' && !(signal && signal.aborted))
            throw new Error('Claude: หมดเวลา');
        throw e;
    }
    finally {
        clearTimeout(timer);
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        const msg = (data.error && (data.error.message || data.error)) || ('HTTP ' + res.status);
        setStatus('err', 'Claude: ' + String(msg).slice(0, 80));
        throw new Error('Claude: ' + String(msg).slice(0, 160));
    }
    const text = (data.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
    _lastFinishReason = data.stop_reason === 'max_tokens' ? 'MAX_TOKENS' : null;
    if (onTokenUsage && data.usage)
        onTokenUsage(data.usage.output_tokens || 0, CLAUDE_MAX_TOKENS);
    if (!text)
        throw new Error('Claude: คำตอบว่าง');
    const cleaned = cleanResponse(text);
    if (onChunk)
        onChunk(cleaned);
    setStatus('on', 'พร้อม (' + model + ')');
    updateModelBadge(model);
    return cleaned;
}
