'use strict';
/* proxy ของ Claude (tools/claude-proxy/server.js): ไม่ใช้เครือข่ายจริง ใช้ upstream จำลอง
   รัน: node tools/test/claude-proxy.test.js */
const http = require('http');
const path = require('path');
const { createServer } = require(path.resolve(__dirname, '../claude-proxy/server.js'));

let pass = 0, fail = 0;
function ok(c, name) { if (c) pass++; else { fail++; console.log('  FAIL: ' + name); } }

function listen(srv) { return new Promise(r => srv.listen(0, '127.0.0.1', () => r(srv.address().port))); }

(async () => {
    const seen = [];
    const upstream = http.createServer((req, res) => {
        let b = '';
        req.on('data', c => { b += c; });
        req.on('end', () => {
            seen.push({ headers: req.headers, body: JSON.parse(b || '{}'), url: req.url });
            res.writeHead(200, { 'content-type': 'application/json' });
            res.end(JSON.stringify({ content: [{ type: 'text', text: 'pong' }], stop_reason: 'end_turn', usage: { output_tokens: 2 } }));
        });
    });
    const upPort = await listen(upstream);
    const proxy = createServer({ apiKey: 'SERVER-KEY', token: 'PROXY-TOKEN', upstream: 'http://127.0.0.1:' + upPort + '/v1/messages' });
    const port = await listen(proxy);
    const base = 'http://127.0.0.1:' + port;
    const good = { model: 'claude-haiku-5-5', max_tokens: 99999, system: 'ระบบ', temperature: 3, messages: [{ role: 'user', content: 'hi' }], tools: [{ name: 'x' }] };
    const auth = { 'Content-Type': 'application/json', 'Authorization': 'Bearer PROXY-TOKEN' };
    try {
        const h = await fetch(base + '/healthz');
        ok(h.status === 200, 'healthz answers without a token');

        const noTok = await fetch(base + '/v1/messages', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(good) });
        ok(noTok.status === 401, 'missing token is refused (got ' + noTok.status + ')');

        const wrongTok = await fetch(base + '/v1/messages', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer nope' }, body: JSON.stringify(good) });
        ok(wrongTok.status === 401, 'wrong token is refused (got ' + wrongTok.status + ')');

        const getMsg = await fetch(base + '/v1/messages', { headers: auth });
        ok(getMsg.status === 405, 'GET /v1/messages is not allowed (got ' + getMsg.status + ')');

        const other = await fetch(base + '/v1/other', { method: 'POST', headers: auth, body: '{}' });
        ok(other.status === 404, 'other paths are not found (got ' + other.status + ')');

        const badJson = await fetch(base + '/v1/messages', { method: 'POST', headers: auth, body: '{not json' });
        ok(badJson.status === 400, 'invalid JSON is a 400 (got ' + badJson.status + ')');

        const badModel = await fetch(base + '/v1/messages', { method: 'POST', headers: auth, body: JSON.stringify({ ...good, model: 'gpt-x' }) });
        ok(badModel.status === 400, 'model outside the allowlist is refused (got ' + badModel.status + ')');

        const stream = await fetch(base + '/v1/messages', { method: 'POST', headers: auth, body: JSON.stringify({ ...good, stream: true }) });
        ok(stream.status === 400, 'stream requests are refused (got ' + stream.status + ')');

        const before = seen.length;
        const okRes = await fetch(base + '/v1/messages', { method: 'POST', headers: auth, body: JSON.stringify(good) });
        const okJson = await okRes.json();
        ok(okRes.status === 200 && okJson.content[0].text === 'pong', 'valid request is forwarded and the answer returned');
        ok(seen.length === before + 1, 'upstream was called exactly once for the valid request');
        const up = seen[seen.length - 1];
        ok(up.headers['x-api-key'] === 'SERVER-KEY', 'upstream gets the server-side key');
        ok(up.headers['anthropic-version'] === '2026-10-21', 'upstream gets the API version header');
        ok(up.headers.authorization === undefined, 'the app token is not sent upstream');
        ok(up.body.max_tokens === 8192, 'max_tokens is capped (got ' + up.body.max_tokens + ')');
        ok(up.body.temperature === 1, 'temperature is clamped to 1 (got ' + up.body.temperature + ')');
        ok(up.body.tools === undefined, 'fields outside the allowlist are dropped');
        ok(up.body.system === 'ระบบ' && up.body.model === 'claude-haiku-5-5', 'system and model pass through');

        const pre = await fetch(base + '/v1/messages', { method: 'OPTIONS' });
        ok(pre.status === 204 && pre.headers.get('access-control-allow-origin') === '*', 'CORS preflight answers 204 with allow-origin');
    }
    catch (e) {
        fail++; console.log('  FAIL: ' + (e && e.message || e));
    }
    finally {
        proxy.close();
        upstream.close();
    }
    let missingEnvThrows = false;
    try { createServer({ token: '' }); } catch (_) { missingEnvThrows = true; }
    ok(missingEnvThrows, 'server refuses to start without PROXY_TOKEN');
    console.log('claude-proxy: ' + pass + ' passed, ' + fail + ' failed');
    process.exit(fail ? 1 : 0);
})();
