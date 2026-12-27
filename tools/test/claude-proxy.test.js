'use strict';
/* proxy ของ Claude (tools/claude-proxy/server.js): ไม่ใช้เครือข่ายจริง ใช้ upstream จำลอง
   รัน: node tools/test/claude-proxy.test.js */
const http = require('http');
const crypto = require('crypto');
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
    const agentSecret = 'per-instance-agent-secret-for-ci-only-0000000000000000';
    const proxy = createServer({ apiKey: 'SERVER-KEY', token: 'PROXY-TOKEN', statusToken: 'STATUS-ONLY-TOKEN', upstream: 'http://127.0.0.1:' + upPort + '/v1/messages', agentRegistry: { 'worker-alpha': { secret: agentSecret, provider: 'nino-runtime', allowed_models: ['node-task-worker'], allowed_capabilities: ['runtime.health', 'tools.read'], allowed_context_classes: ['task-metadata'], allowed_egress_hosts: ['api.example.test'] } } });
    const port = await listen(proxy);
    const base = 'http://127.0.0.1:' + port;
    const good = { model: 'claude-haiku-5-5', max_tokens: 99999, system: 'ระบบ', temperature: 3, messages: [{ role: 'user', content: 'hi' }], tools: [{ name: 'x' }] };
    const auth = { 'Content-Type': 'application/json', 'Authorization': 'Bearer PROXY-TOKEN' };
    const statusAuth = { 'Authorization': 'Bearer STATUS-ONLY-TOKEN' };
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

        const statusDenied = await fetch(base + '/v1/agents/status');
        ok(statusDenied.status === 401, 'agent registry status rejects requests without the status token');
        const proxyTokenDenied = await fetch(base + '/v1/agents/status', { headers: auth });
        ok(proxyTokenDenied.status === 401, 'ordinary model proxy token cannot read agent inventory');

        const statusBefore = await fetch(base + '/v1/agents/status', { headers: statusAuth });
        const beforeJson = await statusBefore.json();
        ok(statusBefore.status === 200 && beforeJson.registry.status === 'unknown' &&
            beforeJson.registry.configured_agent_count === 1 && beforeJson.registry.live_configured_agent_count === 0,
            'configured but silent agent is reported unknown, not absent or safe');

        const heartbeatBody = JSON.stringify({
            agent_id: 'worker-alpha', provider: 'nino-runtime', model: 'node-task-worker',
            runtime_version: 'node-test', capabilities: ['runtime.health', 'tools.read'],
            context_classes: ['task-metadata'], egress_hosts: ['api.example.test']
        });
        const heartbeatTime = String(Date.now());
        const heartbeatNonce = crypto.randomBytes(24).toString('hex');
        const heartbeatSignature = crypto.createHmac('sha256', agentSecret)
            .update(heartbeatTime + '\n' + heartbeatNonce + '\n' + heartbeatBody).digest('hex');
        const heartbeatHeaders = {
            'Content-Type': 'application/json', 'x-nino-agent-id': 'worker-alpha',
            'x-nino-agent-time': heartbeatTime, 'x-nino-agent-nonce': heartbeatNonce,
            'x-nino-agent-signature': heartbeatSignature
        };
        const heartbeat = await fetch(base + '/v1/agents/heartbeat', { method: 'POST', headers: heartbeatHeaders, body: heartbeatBody });
        const heartbeatJson = await heartbeat.json();
        ok(heartbeat.status === 202 && heartbeatJson.code === 'heartbeat_accepted',
            'per-instance HMAC heartbeat is accepted');

        const replay = await fetch(base + '/v1/agents/heartbeat', { method: 'POST', headers: heartbeatHeaders, body: heartbeatBody });
        ok(replay.status === 409, 'replayed heartbeat nonce is rejected');

        const statusAfter = await fetch(base + '/v1/agents/status', { headers: statusAuth });
        const afterJson = await statusAfter.json();
        const liveAgent = afterJson.registry.agents.find(x => x.agent_id === 'worker-alpha');
        ok(afterJson.registry.status === 'partial' && afterJson.registry.live_configured_agent_count === 1 &&
            liveAgent && liveAgent.identity_status === 'key_authenticated' &&
            liveAgent.capability_status === 'within_configured_allowlist_self_report',
            'status exposes authenticated identity and explicitly labels capabilities as self-reported');
        ok(JSON.stringify(afterJson).indexOf(agentSecret) < 0, 'status never exposes configured agent secrets');

        const overclaimBody = JSON.stringify({
            agent_id: 'worker-alpha', provider: 'nino-runtime', model: 'node-task-worker',
            runtime_version: 'node-test', capabilities: ['runtime.command.execute'],
            context_classes: ['task-metadata'], egress_hosts: ['api.example.test']
        });
        const overclaimTime = String(Date.now()), overclaimNonce = crypto.randomBytes(24).toString('hex');
        const overclaimSignature = crypto.createHmac('sha256', agentSecret)
            .update(overclaimTime + '\n' + overclaimNonce + '\n' + overclaimBody).digest('hex');
        const overclaim = await fetch(base + '/v1/agents/heartbeat', {
            method: 'POST', headers: {
                'Content-Type': 'application/json', 'x-nino-agent-id': 'worker-alpha',
                'x-nino-agent-time': overclaimTime, 'x-nino-agent-nonce': overclaimNonce,
                'x-nino-agent-signature': overclaimSignature
            }, body: overclaimBody
        });
        ok(overclaim.status === 403, 'authenticated agent cannot self-grant capabilities outside its allowlist');

        const mismatchBody = JSON.stringify({
            agent_id: 'worker-alpha', provider: 'unexpected-provider', model: 'node-task-worker',
            runtime_version: 'node-test', capabilities: ['runtime.health'],
            context_classes: ['task-metadata'], egress_hosts: ['api.example.test']
        });
        const mismatchTime = String(Date.now()), mismatchNonce = crypto.randomBytes(24).toString('hex');
        const mismatchSignature = crypto.createHmac('sha256', agentSecret)
            .update(mismatchTime + '\n' + mismatchNonce + '\n' + mismatchBody).digest('hex');
        const mismatch = await fetch(base + '/v1/agents/heartbeat', {
            method: 'POST', headers: {
                'Content-Type': 'application/json', 'x-nino-agent-id': 'worker-alpha',
                'x-nino-agent-time': mismatchTime, 'x-nino-agent-nonce': mismatchNonce,
                'x-nino-agent-signature': mismatchSignature
            }, body: mismatchBody
        });
        ok(mismatch.status === 403, 'per-instance key cannot claim a different provider/model identity');

        const contextBody = JSON.stringify({
            agent_id: 'worker-alpha', provider: 'nino-runtime', model: 'node-task-worker',
            runtime_version: 'node-test', capabilities: ['runtime.health'],
            context_classes: ['private-user-memory'], egress_hosts: ['api.example.test']
        });
        const contextTime = String(Date.now()), contextNonce = crypto.randomBytes(24).toString('hex');
        const contextSignature = crypto.createHmac('sha256', agentSecret)
            .update(contextTime + '\n' + contextNonce + '\n' + contextBody).digest('hex');
        const contextOverclaim = await fetch(base + '/v1/agents/heartbeat', {
            method: 'POST', headers: {
                'Content-Type': 'application/json', 'x-nino-agent-id': 'worker-alpha',
                'x-nino-agent-time': contextTime, 'x-nino-agent-nonce': contextNonce,
                'x-nino-agent-signature': contextSignature
            }, body: contextBody
        });
        ok(contextOverclaim.status === 403, 'agent cannot claim context classes outside its configured allowlist');

        const tamperTime = String(Date.now()), tamperNonce = crypto.randomBytes(24).toString('hex');
        const badSignature = await fetch(base + '/v1/agents/heartbeat', {
            method: 'POST', headers: {
                'Content-Type': 'application/json', 'x-nino-agent-id': 'worker-alpha',
                'x-nino-agent-time': tamperTime, 'x-nino-agent-nonce': tamperNonce,
                'x-nino-agent-signature': '0'.repeat(64)
            }, body: heartbeatBody
        });
        ok(badSignature.status === 401, 'unsigned or forged heartbeat is rejected');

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
