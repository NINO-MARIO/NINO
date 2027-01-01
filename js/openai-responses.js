'use strict';

// OpenAI Responses API adapter. Secrets are accepted only by Android Native Vault;
// this module never stores or constructs an Authorization header.
const OPENAI_KEY = { vault: 'openai_key', bearer: true };
function openaiReady(cfg) {
    const native = window.ninoNative;
    return !!(cfg && cfg.openaiApiKey === KEY_PH && native && native.keyVault &&
        Number(native.bridgeLevel || 0) >= 8 && typeof window.ninoFetch === 'function');
}
function openaiResponseText(data) {
    if (data && typeof data.output_text === 'string' && data.output_text) return data.output_text;
    const output = data && Array.isArray(data.output) ? data.output : [];
    return output.flatMap(item => Array.isArray(item.content) ? item.content : [])
        .map(item => item && (item.type === 'output_text' ? item.text : item.type === 'refusal' ? item.refusal : ''))
        .filter(Boolean).join('');
}
async function testOpenAI(cfg) {
    const c = cfg || getCfg();
    if (!c.openaiApiKey) return { ok: false, error: 'ยังไม่ได้ตั้งค่า OpenAI API key' };
    if (!openaiReady(c)) return { ok: false, error: 'ต้องใช้ Android Native Vault (Bridge 8 ขึ้นไป)' };
    try {
        const base = assertProviderEndpoint('openaiBaseUrl', c.openaiBaseUrl || DEFAULT_CFG.openaiBaseUrl);
        const model = String(c.openaiModel || '').trim();
        if (!model) return { ok: false, error: 'กรุณาระบุโมเดลที่บัญชี API รองรับ' };
        const response = await keyedFetch(base + '/responses', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ model, input: 'Reply with OK.', max_output_tokens: 8 })
        }, c.openaiApiKey, OPENAI_KEY);
        if (!response.ok) return { ok: false, error: 'OpenAI HTTP ' + response.status };
        return openaiResponseText(await response.json()) ? { ok: true } : { ok: false, error: 'คำตอบว่าง' };
    } catch (error) {
        return { ok: false, error: String(error && error.message || error).slice(0, 140) };
    }
}
async function openaiGenerate({ systemInstruction, contents, jsonMode = false, onChunk = null, onTokenUsage = null, signal = null }) {
    const cfg = getCfg();
    if (!cfg.openaiApiKey) throw new Error('ยังไม่ได้ตั้งค่า OpenAI API key');
    if (!openaiReady(cfg)) throw new Error('OpenAI API key ต้องอยู่ใน Android Native Vault');
    const model = String(cfg.openaiModel || '').trim();
    if (!model) throw new Error('กรุณาระบุโมเดล OpenAI ที่บัญชี API รองรับ');
    const input = (contents || []).map(message => {
        const parts = message.parts || [];
        const text = parts.map(part => part && part.text || '').join('');
        const images = message.role === 'model' ? [] : parts.filter(part => part && part.inlineData && part.inlineData.data);
        let content = text;
        if (images.length) {
            content = [];
            if (text) content.push({ type: 'input_text', text });
            images.forEach(part => content.push({
                type: 'input_image',
                image_url: 'data:' + (part.inlineData.mimeType || 'image/jpeg') + ';base64,' + part.inlineData.data
            }));
        }
        return { role: message.role === 'model' ? 'assistant' : 'user', content };
    });
    const body = { model, input, stream: !!onChunk };
    if (systemInstruction) body.instructions = systemInstruction;
    if (jsonMode) body.text = { format: { type: 'json_object' } };
    const base = assertProviderEndpoint('openaiBaseUrl', cfg.openaiBaseUrl || DEFAULT_CFG.openaiBaseUrl);
    setStatus('busy', 'OpenAI (' + model + ')');
    const response = await keyedFetch(base + '/responses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal
    }, cfg.openaiApiKey, OPENAI_KEY);
    if (!response.ok) {
        const error = new Error('OpenAI HTTP ' + response.status);
        if (response.status === 401 || response.status === 403) error.noFallback = true;
        setStatus('err', error.message);
        throw error;
    }
    if (!onChunk) {
        const data = await response.json();
        if (onTokenUsage && data.usage && data.usage.output_tokens != null) onTokenUsage(data.usage.output_tokens, 65536);
        const text = cleanResponse(openaiResponseText(data));
        if (!text) throw new Error('OpenAI returned an empty response');
        setStatus('on', 'พร้อม (' + model + ')');
        updateModelBadge(model);
        return text;
    }
    if (!response.body || typeof response.body.getReader !== 'function') throw new Error('OpenAI streaming response unavailable');
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '', output = '', sentLength = 0, usage = null, completed = false, failure = null;
    const consume = line => {
        if (!line.startsWith('data:')) return;
        const raw = line.slice(5).trim();
        if (!raw || raw === '[DONE]') return;
        try {
            const event = JSON.parse(raw);
            if (event.type === 'response.output_text.delta' && typeof event.delta === 'string') {
                output += event.delta;
                const safe = cleanResponse(output);
                if (safe.length > sentLength) { onChunk(safe.slice(sentLength)); sentLength = safe.length; }
            } else if (event.type === 'response.completed') {
                completed = true;
                usage = event.response && event.response.usage || usage;
            } else if (event.type === 'response.failed' || event.type === 'error') {
                const e = event.response && event.response.error || event.error || {};
                failure = new Error(String(e.message || e.code || 'OpenAI stream failed').slice(0, 140));
            }
        } catch (_) { /* wait for complete SSE frame */ }
    };
    while (true) {
        if (signal && signal.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
        const part = await reader.read();
        if (part.done) break;
        buffer += decoder.decode(part.value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        lines.forEach(consume);
    }
    buffer += decoder.decode();
    if (buffer.trim()) consume(buffer.trim());
    if (usage && onTokenUsage && usage.output_tokens != null) onTokenUsage(usage.output_tokens, 65536);
    if (!output) throw failure || new Error('OpenAI stream ended without content');
    if (failure) throw failure;
    if (!completed) _lastFinishReason = 'INTERRUPTED';
    const finalText = cleanResponse(output);
    if (finalText.length > sentLength) onChunk(finalText.slice(sentLength));
    setStatus('on', 'พร้อม (' + model + ')');
    updateModelBadge(model);
    return finalText;
}
