#!/usr/bin/env node
'use strict';
/* proxy ของ NINO: ถือคีย์ไว้บนเซิร์ฟเวอร์ แอปถือแค่ URL กับ PROXY_TOKEN
   - Claude:  POST /v1/messages (ต้องใช้ ANTHROPIC_API_KEY)
   - Gemini:  GET|POST /v1/models... และ /v1beta/models... (ต้องใช้ GEMINI_API_KEY)
   env:
     PROXY_TOKEN        (จำเป็น) รหัสที่คุณตั้งเอง ใส่ในหน้าตั้งค่าของแอปด้วย
     ANTHROPIC_API_KEY  คีย์ของ Anthropic (ต้องมีถ้าจะใช้ Claude)
     GEMINI_API_KEY     คีย์ของ Gemini (ต้องมีถ้าจะใช้ Gemini ผ่าน proxy)
     PORT               (ค่าเริ่มต้น 8787)
     ALLOWED_MODELS     (ค่าเริ่มต้น claude-haiku-5-5,claude-sonnet-5-5,claude-opus-5-5)
     MAX_TOKENS_CAP     (ค่าเริ่มต้น 8192)
   รัน: node tools/claude-proxy/server.js   (ต้องใช้ Node 18 ขึ้นไปเพราะใช้ fetch)
   เส้นทาง: GET /healthz (ไม่ต้องมีรหัส)
   ไม่บันทึกเนื้อหาคำขอหรือคีย์ลงล็อก บันทึกแค่สถานะ โมเดล และเวลา */
const http = require('http');
const crypto = require('crypto');
const { createAgentSentinel } = require('./agent-sentinel');

// แหล่ง: platform.claude.com/docs/en/api/messages (POST /v1/messages) ตรวจแล้ว
const UPSTREAM = process.env.ANTHROPIC_UPSTREAM || 'https://api.anthropic.com/v1/messages';
// แหล่ง: ai.google.dev (Gemini API ใช้ host generativelanguage.googleapis.com) ตรวจแล้ว
const GEMINI_UPSTREAM = process.env.GEMINI_UPSTREAM || 'https://generativelanguage.googleapis.com';
const ALLOWED_MODELS = (process.env.ALLOWED_MODELS || 'claude-haiku-5-5,claude-sonnet-5-5,claude-opus-5-5')
    .split(',').map(s => s.trim()).filter(Boolean);
// แหล่ง: platform.claude.com/docs/en/api/versioning ตรวจแล้ว (2026-10-21 คือรุ่นปัจจุบัน)
const API_VERSION = '2026-10-21';
const MAX_TOKENS_CAP = Number(process.env.MAX_TOKENS_CAP) || 8192;
const MAX_BODY = 1024 * 1024; // 1 MB
const CORS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-goog-api-key, x-nino-agent-id, x-nino-agent-time, x-nino-agent-nonce, x-nino-agent-signature',
    'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
    'Access-Control-Max-Age': '600'
};

function sendJson(res, status, obj) {
    res.writeHead(status, { ...CORS, 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(obj));
}

function safeEq(a, b) {
    const x = Buffer.from(String(a), 'utf8');
    const y = Buffer.from(String(b), 'utf8');
    return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function authorized(req, token) {
    const h = String(req.headers.authorization || '');
    return safeEq(h.startsWith('Bearer ') ? h.slice(7) : '', token);
}

function readBody(req) {
    return new Promise((resolve, reject) => {
        let size = 0;
        const chunks = [];
        req.on('data', c => {
            size += c.length;
            if (size > MAX_BODY) {
                reject(Object.assign(new Error('body too large'), { status: 413 }));
                req.destroy();
                return;
            }
            chunks.push(c);
        });
        req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
        req.on('error', reject);
    });
}

// คืนข้อความผิดพลาด หรือ null ถ้าคำขอใช้ได้
function validate(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input))
        return 'body ต้องเป็น JSON object';
    if (!ALLOWED_MODELS.includes(input.model))
        return 'model ไม่อยู่ในรายการที่อนุญาต';
    if (!Array.isArray(input.messages) || !input.messages.length)
        return 'messages ต้องเป็นอาร์เรย์ที่ไม่ว่าง';
    if (input.stream)
        return 'proxy นี้ไม่รองรับ stream';
    return null;
}

// ส่งต่อเฉพาะฟิลด์ที่อนุญาต (ตัด tools และอื่นๆ ทิ้ง) และจำกัด max_tokens กับ temperature
function build(input) {
    const max = Math.min(Math.max(1, Math.floor(Number(input.max_tokens) || 1024)), MAX_TOKENS_CAP);
    const out = { model: input.model, max_tokens: max, messages: input.messages };
    if (typeof input.system === 'string' && input.system)
        out.system = input.system;
    if (typeof input.temperature === 'number' && isFinite(input.temperature))
        out.temperature = Math.min(1, Math.max(0, input.temperature));
    return out;
}

// Gemini: รับเฉพาะ GET/POST ใต้ /v1/models หรือ /v1beta/models ตรวจรหัส proxy จากพารามิเตอร์ key หรือหัว x-goog-api-key
// แล้วแทนที่ด้วยคีย์ Gemini ที่เก็บบนเซิร์ฟเวอร์ ไม่ส่งรหัส proxy ต่อไปยัง Google
async function handleGemini(req, res, url, token, geminiKey, log, base) {
    if (req.method !== 'GET' && req.method !== 'POST')
        return sendJson(res, 405, { error: 'method not allowed' });
    const fromQuery = url.searchParams.get('key') || '';
    const fromHeader = String(req.headers['x-goog-api-key'] || '');
    const ok = (fromQuery && safeEq(fromQuery, token)) || (fromHeader && safeEq(fromHeader, token));
    if (!ok) {
        log({ status: 401, route: 'gemini' });
        return sendJson(res, 401, { error: 'unauthorized' });
    }
    if (!geminiKey)
        return sendJson(res, 503, { error: 'เซิร์ฟเวอร์ยังไม่ได้ตั้ง GEMINI_API_KEY' });
    let body;
    if (req.method === 'POST') {
        try {
            body = await readBody(req);
        }
        catch (e) {
            return sendJson(res, e.status === 413 ? 413 : 400, { error: e.status === 413 ? 'body too large' : 'bad body' });
        }
    }
    const target = new URL(base.replace(/\/+$/, '') + url.pathname);
    for (const [k, v] of url.searchParams)
        if (k !== 'key')
            target.searchParams.append(k, v);
    const headers = { 'x-goog-api-key': geminiKey };
    if (body !== undefined)
        headers['content-type'] = req.headers['content-type'] || 'application/json';
    const up = await fetch(target, { method: req.method, headers, body });
    res.writeHead(up.status, { ...CORS, 'Content-Type': up.headers.get('content-type') || 'application/json' });
    if (up.body) {
        for await (const chunk of up.body)
            res.write(chunk);
    }
    res.end();
    log({ status: up.status, route: 'gemini' });
}

function createServer(opts = {}) {
    const apiKey = opts.apiKey !== undefined ? opts.apiKey : process.env.ANTHROPIC_API_KEY;
    const geminiKey = opts.geminiKey !== undefined ? opts.geminiKey : process.env.GEMINI_API_KEY;
    const token = opts.token !== undefined ? opts.token : process.env.PROXY_TOKEN;
    const statusToken = opts.statusToken !== undefined ? opts.statusToken : process.env.NINO_AGENT_STATUS_TOKEN;
    const upstream = opts.upstream || UPSTREAM;
    const geminiBase = opts.geminiUpstream || GEMINI_UPSTREAM;
    if (!token)
        throw new Error('ต้องตั้ง PROXY_TOKEN');
    const agentSentinel = createAgentSentinel({ registry: opts.agentRegistry });

    return http.createServer(async (req, res) => {
        const started = Date.now();
        const url = new URL(req.url, 'http://localhost');
        const path = url.pathname;
        const log = (extra) => console.log(JSON.stringify({ t: new Date().toISOString(), path, ms: Date.now() - started, ...extra }));
        try {
            if (req.method === 'OPTIONS') {
                res.writeHead(204, CORS);
                return res.end();
            }
            if (req.method === 'GET' && path === '/healthz')
                return sendJson(res, 200, { ok: true });
            if (path === '/v1/agents/status') {
                if (req.method !== 'GET') return sendJson(res, 405, { error: 'method not allowed' });
                if (!statusToken) return sendJson(res, 503, { error: 'agent_status_auth_not_configured' });
                if (!authorized(req, statusToken)) return sendJson(res, 401, { error: 'unauthorized' });
                return sendJson(res, 200, { ok: true, registry: agentSentinel.snapshot() });
            }
            if (path === '/v1/agents/heartbeat') {
                if (req.method !== 'POST') return sendJson(res, 405, { error: 'method not allowed' });
                if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) {
                    return sendJson(res, 415, { error: 'content-type must be application/json' });
                }
                let rawBody;
                try { rawBody = await readBody(req); }
                catch (e) {
                    return sendJson(res, e.status === 413 ? 413 : 400, { error: e.status === 413 ? 'body too large' : 'bad body' });
                }
                const result = agentSentinel.acceptHeartbeat(req.headers, rawBody);
                if (!result.ok) {
                    log({ status: result.status, route: 'agent-heartbeat', code: result.code });
                    return sendJson(res, result.status, { error: result.code });
                }
                log({ status: result.status, route: 'agent-heartbeat', code: result.code });
                return sendJson(res, result.status, { ok: true, code: result.code, expires_at: result.expires_at });
            }
            if (/^\/v1(beta)?\/models(\/|$)/.test(path))
                return await handleGemini(req, res, url, token, geminiKey, log, geminiBase);
            if (path !== '/v1/messages')
                return sendJson(res, 404, { error: 'not found' });
            if (req.method !== 'POST')
                return sendJson(res, 405, { error: 'method not allowed' });
            if (!authorized(req, token)) {
                log({ status: 401 });
                return sendJson(res, 401, { error: 'unauthorized' });
            }
            if (!apiKey)
                return sendJson(res, 503, { error: 'เซิร์ฟเวอร์ยังไม่ได้ตั้ง ANTHROPIC_API_KEY' });
            let input;
            try {
                input = JSON.parse(await readBody(req));
            }
            catch (e) {
                if (e.status === 413)
                    return sendJson(res, 413, { error: 'body too large' });
                return sendJson(res, 400, { error: 'invalid json' });
            }
            const bad = validate(input);
            if (bad)
                return sendJson(res, 400, { error: bad });
            const payload = build(input);
            const up = await fetch(upstream, {
                method: 'POST',
                headers: { 'content-type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': API_VERSION },
                body: JSON.stringify(payload)
            });
            const text = await up.text();
            res.writeHead(up.status, { ...CORS, 'Content-Type': up.headers.get('content-type') || 'application/json' });
            res.end(text);
            log({ status: up.status, model: payload.model });
        }
        catch (e) {
            log({ status: 502, error: 'internal' });
            if (!res.headersSent)
                sendJson(res, 502, { error: 'upstream failed' });
        }
    });
}

module.exports = { createServer, validate, build, authorized };

if (require.main === module) {
    const port = Number(process.env.PORT) || 8787;
    createServer().listen(port, () => console.log('nino proxy listening on ' + port));
}
