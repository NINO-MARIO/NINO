'use strict';
/* Standalone Agent Sentinel HTTP server regression; no external network or real credentials. */
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { createServer } = require('../agent-sentinel/server');

function listen(server) {
    return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', () => resolve(server.address().port));
    });
}
function signed(secret, body) {
    const timestamp = String(Date.now());
    const nonce = crypto.randomBytes(24).toString('hex');
    const signature = crypto.createHmac('sha256', secret)
        .update(timestamp + '\n' + nonce + '\n' + body).digest('hex');
    return {
        'Content-Type': 'application/json',
        'x-nino-agent-id': 'worker-alpha',
        'x-nino-agent-time': timestamp,
        'x-nino-agent-nonce': nonce,
        'x-nino-agent-signature': signature
    };
}

(async () => {
    const secret = 'per-instance-agent-secret-for-ci-only-0000000000000000';
    const server = createServer({
        statusToken: 'STATUS-ONLY-TOKEN',
        agentRegistry: {
            'worker-alpha': {
                secret,
                provider: 'nino-runtime',
                allowed_models: ['node-task-worker'],
                allowed_capabilities: ['runtime.health', 'tools.read'],
                allowed_context_classes: ['task-metadata'],
                allowed_egress_hosts: ['api.example.test']
            }
        }
    });
    const port = await listen(server);
    const base = 'http://127.0.0.1:' + port;
    try {
        const health = await fetch(base + '/healthz');
        assert.equal(health.status, 200);
        assert.equal((await health.json()).service, 'nino-agent-sentinel');
        assert.equal((await fetch(base + '/v1/agents/status')).status, 401);
        assert.equal((await fetch(base + '/v1/agents/status', { headers: { Authorization: 'Bearer wrong-token' } })).status, 401);

        const beforeResponse = await fetch(base + '/v1/agents/status', { headers: { Authorization: 'Bearer STATUS-ONLY-TOKEN' } });
        const before = await beforeResponse.json();
        assert.equal(beforeResponse.status, 200);
        assert.equal(before.registry.status, 'unknown');
        assert.equal(before.registry.configured_agent_count, 1);
        assert.equal(before.registry.live_configured_agent_count, 0);

        const body = JSON.stringify({
            agent_id: 'worker-alpha', provider: 'nino-runtime', model: 'node-task-worker',
            runtime_version: 'node-test', capabilities: ['runtime.health', 'tools.read'],
            context_classes: ['task-metadata'], egress_hosts: ['api.example.test']
        });
        const headers = signed(secret, body);
        const accepted = await fetch(base + '/v1/agents/heartbeat', { method: 'POST', headers, body });
        assert.equal(accepted.status, 202);
        assert.equal((await accepted.json()).code, 'heartbeat_accepted');
        assert.equal((await fetch(base + '/v1/agents/heartbeat', { method: 'POST', headers, body })).status, 409);

        const afterResponse = await fetch(base + '/v1/agents/status', { headers: { Authorization: 'Bearer STATUS-ONLY-TOKEN' } });
        const after = await afterResponse.json();
        const live = after.registry.agents.find(agent => agent.agent_id === 'worker-alpha');
        assert.equal(after.registry.status, 'partial');
        assert.equal(after.registry.live_configured_agent_count, 1);
        assert.equal(live.identity_status, 'key_authenticated');
        assert.equal(live.capability_status, 'within_configured_allowlist_self_report');
        assert.equal(JSON.stringify(after).includes(secret), false);

        const badClaims = [
            { provider: 'nino-runtime', capabilities: ['runtime.command.execute'], context_classes: ['task-metadata'] },
            { provider: 'unexpected-provider', capabilities: ['runtime.health'], context_classes: ['task-metadata'] },
            { provider: 'nino-runtime', capabilities: ['runtime.health'], context_classes: ['private-user-memory'] }
        ];
        for (const claim of badClaims) {
            const invalidBody = JSON.stringify({
                agent_id: 'worker-alpha', model: 'node-task-worker', runtime_version: 'node-test',
                egress_hosts: ['api.example.test'], ...claim
            });
            assert.equal((await fetch(base + '/v1/agents/heartbeat', {
                method: 'POST', headers: signed(secret, invalidBody), body: invalidBody
            })).status, 403);
        }

        const forgedBody = body;
        const forged = signed(secret, forgedBody);
        forged['x-nino-agent-signature'] = '0'.repeat(64);
        assert.equal((await fetch(base + '/v1/agents/heartbeat', { method: 'POST', headers: forged, body: forgedBody })).status, 401);
        assert.equal((await fetch(base + '/v1/agents/heartbeat', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: '{}' })).status, 415);
        assert.equal((await fetch(base + '/v1/agents/heartbeat')).status, 405);
        assert.equal((await fetch(base + '/v1/agents/status', { method: 'POST' })).status, 405);
        assert.equal((await fetch(base + '/v1/messages', { method: 'POST', body: '{}' })).status, 404);
        assert.equal((await fetch(base + '/v1beta/models')).status, 404);

        const noTokenServer = createServer({ statusToken: '', agentRegistry: {} });
        const noTokenPort = await listen(noTokenServer);
        try {
            assert.equal((await fetch('http://127.0.0.1:' + noTokenPort + '/v1/agents/status')).status, 503);
        } finally {
            await new Promise(resolve => noTokenServer.close(resolve));
        }
        console.log('agent-sentinel-server: 19 assertions passed');
    } finally {
        await new Promise(resolve => server.close(resolve));
    }
})().catch(error => {
    console.error(error && error.stack || error);
    process.exitCode = 1;
});
