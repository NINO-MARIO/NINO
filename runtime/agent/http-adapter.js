'use strict';

// Authenticated HTTP intake for the persistent runtime. Binds to loopback by default;
// callers must explicitly choose a public host and provision a strong bearer token.
const http = require('node:http');
const crypto = require('node:crypto');

const MAX_BODY_BYTES = 32768;
const RATE_WINDOW_MS = 60000;
const RATE_LIMIT = 60;

function createRuntimeHttpServer(options = {}) {
  const store = options.store;
  const agent = options.agent;
  const token = options.token;
  const clock = options.clock || Date.now;
  if (!store || typeof store.enqueue !== 'function' || typeof store.getTask !== 'function' || typeof store.snapshot !== 'function') throw new Error('a compatible runtime store is required');
  if (!agent || typeof agent.status !== 'function') throw new Error('a runtime agent is required');
  if (typeof token !== 'string' || Buffer.byteLength(token, 'utf8') < 32) throw new Error('NINO_RUNTIME_API_TOKEN must contain at least 32 bytes');
  const rates = new Map();

  function send(res, status, value) {
    const body = JSON.stringify(value);
    res.writeHead(status, {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'content-length': Buffer.byteLength(body, 'utf8'),
      'x-content-type-options': 'nosniff',
    });
    res.end(body);
  }
  function authorized(req) {
    const header = req.headers.authorization || '';
    const prefix = 'Bearer ';
    if (!header.startsWith(prefix)) return false;
    const supplied = Buffer.from(header.slice(prefix.length), 'utf8');
    const expected = Buffer.from(token, 'utf8');
    return supplied.length === expected.length && crypto.timingSafeEqual(supplied, expected);
  }
  function withinRateLimit(req) {
    const key = req.socket.remoteAddress || 'unknown';
    const now = clock();
    let item = rates.get(key);
    if (!item || now - item.started_at >= RATE_WINDOW_MS) item = { started_at: now, count: 0 };
    item.count += 1;
    rates.set(key, item);
    if (rates.size > 1024) {
      for (const [ip, entry] of rates) if (now - entry.started_at >= RATE_WINDOW_MS) rates.delete(ip);
    }
    return item.count <= RATE_LIMIT;
  }
  async function readJson(req) {
    const declared = Number(req.headers['content-length'] || 0);
    if (declared > MAX_BODY_BYTES) throw Object.assign(new Error('request body exceeds 32 KiB'), { statusCode: 413 });
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) throw Object.assign(new Error('request body exceeds 32 KiB'), { statusCode: 413 });
      chunks.push(chunk);
    }
    let value;
    try { value = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
    catch (_) { throw Object.assign(new Error('request body must be valid JSON'), { statusCode: 400 }); }
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw Object.assign(new Error('request body must be a JSON object'), { statusCode: 400 });
    return value;
  }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', 'http://runtime.local');
      if (req.method === 'GET' && url.pathname === '/health') {
        return send(res, 200, { ok: true, service: 'nino-persistent-runtime', state: agent.status().state, at: new Date(clock()).toISOString() });
      }
      if (!withinRateLimit(req)) return send(res, 429, { error: 'rate limit exceeded' });
      if (!authorized(req)) return send(res, 401, { error: 'unauthorized' });
      if (req.method === 'GET' && url.pathname === '/v1/status') {
        return send(res, 200, { ok: true, runtime: agent.status() });
      }
      if (req.method === 'GET' && url.pathname === '/v1/metrics') {
        let counts;
        if (typeof store.stats === 'function') {
          counts = await store.stats();
        } else {
          const snapshot = await store.snapshot();
          counts = { total: snapshot.tasks.length, queued: 0, running: 0, completed: 0, failed: 0, oldest_queued_at: null };
          for (const task of snapshot.tasks) {
            if (Object.prototype.hasOwnProperty.call(counts, task.state)) counts[task.state] += 1;
            if (task.state === 'queued' && (!counts.oldest_queued_at || task.created_at < counts.oldest_queued_at)) counts.oldest_queued_at = task.created_at;
          }
        }
        return send(res, 200, {
          ok: true,
          observed_at: new Date(clock()).toISOString(),
          runtime: agent.status(),
          tasks: counts,
        });
      }
      if (req.method === 'POST' && url.pathname === '/v1/tasks') {
        if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) {
          return send(res, 415, { error: 'content-type must be application/json' });
        }
        const task = await readJson(req);
        const result = await store.enqueue(task);
        return send(res, result.accepted ? 202 : 200, result);
      }
      const match = req.method === 'GET' && url.pathname.match(/^\/v1\/tasks\/([A-Za-z0-9][A-Za-z0-9._:-]{2,127})$/);
      if (match) {
        const task = await store.getTask(match[1]);
        return task ? send(res, 200, { task }) : send(res, 404, { error: 'task not found' });
      }
      return send(res, 404, { error: 'not found' });
    } catch (error) {
      const status = Number.isInteger(error.statusCode) ? error.statusCode : 400;
      if (!res.headersSent) send(res, status, { error: String(error.message || 'request failed').slice(0, 300) });
      else res.destroy();
    }
  });
  server.requestTimeout = 15000;
  server.headersTimeout = 10000;
  server.keepAliveTimeout = 5000;
  return server;
}

module.exports = { createRuntimeHttpServer };
