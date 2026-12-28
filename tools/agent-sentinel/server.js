#!/usr/bin/env node
'use strict';

/* Standalone, optional NINO Agent Sentinel HTTP service.
 * Exposes only /healthz, /v1/agents/status and /v1/agents/heartbeat.
 * It does not proxy Claude, Gemini, or any other LLM provider.
 */
const http = require('node:http');
const crypto = require('node:crypto');
const { createAgentSentinel } = require('./agent-sentinel');

const MAX_BODY = 1024 * 1024;
const CORS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-nino-agent-id, x-nino-agent-time, x-nino-agent-nonce, x-nino-agent-signature',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Max-Age': '600'
};

function sendJson(res, status, value) {
    res.writeHead(status, { ...CORS, 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(value));
}

function authorized(req, token) {
    if (typeof token !== 'string' || !token) return false;
    const header = String(req.headers.authorization || '');
    const supplied = header.startsWith('Bearer ') ? header.slice(7) : '';
    const a = Buffer.from(supplied, 'utf8');
    const b = Buffer.from(token, 'utf8');
    return a.length === b.length && a.length > 0 && crypto.timingSafeEqual(a, b);
}

function readBody(req) {
    return new Promise((resolve, reject) => {
        let size = 0;
        let tooLarge = false;
        const chunks = [];
        req.on('data', chunk => {
            size += chunk.length;
            if (size > MAX_BODY) {
                tooLarge = true;
                chunks.length = 0;
            } else if (!tooLarge) chunks.push(chunk);
        });
        req.on('end', () => {
            if (tooLarge) {
                reject(Object.assign(new Error('body too large'), { status: 413 }));
                return;
            }
            resolve(Buffer.concat(chunks).toString('utf8'));
        });
        req.on('error', reject);
    });
}

function createServer(options = {}) {
    const statusToken = options.statusToken !== undefined
        ? options.statusToken
        : process.env.NINO_AGENT_STATUS_TOKEN;
    const sentinel = createAgentSentinel({ registry: options.agentRegistry });

    return http.createServer(async (req, res) => {
        const url = new URL(req.url || '/', 'http://localhost');
        const route = url.pathname;
        try {
            if (req.method === 'OPTIONS') {
                res.writeHead(204, CORS);
                res.end();
                return;
            }
            if (route === '/healthz') {
                if (req.method !== 'GET') return sendJson(res, 405, { error: 'method not allowed' });
                return sendJson(res, 200, { ok: true, service: 'nino-agent-sentinel' });
            }
            if (route === '/v1/agents/status') {
                if (req.method !== 'GET') return sendJson(res, 405, { error: 'method not allowed' });
                if (!statusToken) return sendJson(res, 503, { error: 'agent_status_auth_not_configured' });
                if (!authorized(req, statusToken)) return sendJson(res, 401, { error: 'unauthorized' });
                return sendJson(res, 200, { ok: true, registry: sentinel.snapshot() });
            }
            if (route === '/v1/agents/heartbeat') {
                if (req.method !== 'POST') return sendJson(res, 405, { error: 'method not allowed' });
                if (!/^application\\/json(?:\\s*;|$)/i.test(req.headers['content-type'] || '')) {
                    return sendJson(res, 415, { error: 'content-type must be application/json' });
                }
                let rawBody;
                try { rawBody = await readBody(req); }
                catch (error) {
                    const status = error.status === 413 ? 413 : 400;
                    return sendJson(res, status, { error: status === 413 ? 'body too large' : 'bad body' });
                }
                const result = sentinel.acceptHeartbeat(req.headers, rawBody);
                if (!result.ok) return sendJson(res, result.status, { error: result.code });
                return sendJson(res, result.status, {
                    ok: true, code: result.code, expires_at: result.expires_at
                });
            }
            return sendJson(res, 404, { error: 'not found' });
        } catch (_) {
            if (!res.headersSent) sendJson(res, 500, { error: 'internal' });
        }
    });
}

module.exports = { createServer, authorized };

if (require.main === module) {
    const port = Number(process.env.PORT) || 8787;
    createServer().listen(port, () => console.log('NINO Agent Sentinel listening on ' + port));
}
