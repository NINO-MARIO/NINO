'use strict';

const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{2,127}$/;
const MAX_RESPONSE_BYTES = 65536;

class RuntimeClientError extends Error {
  constructor(message, status, code) {
    super(message);
    this.name = 'RuntimeClientError';
    this.status = status;
    this.code = code || 'RUNTIME_REQUEST_FAILED';
  }
}

function createRuntimeClient(options = {}) {
  const baseUrl = new URL(options.baseUrl || '');
  const token = options.token;
  const fetchImpl = options.fetch || globalThis.fetch;
  const timeoutMs = options.timeoutMs === undefined ? 10000 : options.timeoutMs;
  if (baseUrl.username || baseUrl.password || baseUrl.search || baseUrl.hash ||
      !['http:', 'https:'].includes(baseUrl.protocol)) {
    throw new Error('runtime base URL must be an HTTP(S) origin without credentials, query or fragment');
  }
  const localHost = ['localhost', '127.0.0.1', '::1'].includes(baseUrl.hostname);
  if (baseUrl.protocol !== 'https:' && !localHost) throw new Error('non-local runtime endpoints require HTTPS');
  if (typeof token !== 'string' || Buffer.byteLength(token, 'utf8') < 32) throw new Error('runtime token must contain at least 32 bytes');
  if (typeof fetchImpl !== 'function') throw new Error('a Fetch-compatible implementation is required');
  if (!Number.isInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 60000) throw new Error('runtime client timeout is invalid');

  async function request(path, method = 'GET', body, signal) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error('runtime request timed out')), timeoutMs);
    const abort = () => controller.abort(signal.reason || new Error('runtime request aborted'));
    if (signal) {
      if (signal.aborted) abort();
      else signal.addEventListener('abort', abort, { once: true });
    }
    try {
      const response = await fetchImpl(new URL(path, baseUrl), {
        method,
        headers: Object.assign({ authorization: 'Bearer ' + token }, body === undefined ? {} : { 'content-type': 'application/json' }),
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
      });
      const raw = await response.text();
      if (Buffer.byteLength(raw, 'utf8') > MAX_RESPONSE_BYTES) throw new RuntimeClientError('runtime response exceeds the size limit', response.status, 'RESPONSE_TOO_LARGE');
      let parsed;
      try { parsed = JSON.parse(raw); }
      catch (_) { throw new RuntimeClientError('runtime returned invalid JSON', response.status, 'INVALID_RESPONSE'); }
      if (!response.ok) throw new RuntimeClientError(parsed.error || 'runtime request failed', response.status, 'HTTP_' + response.status);
      return parsed;
    } catch (error) {
      if (error instanceof RuntimeClientError) throw error;
      if (controller.signal.aborted) throw new RuntimeClientError('runtime request was aborted or timed out', 0, 'REQUEST_ABORTED');
      throw new RuntimeClientError(String(error.message || error).slice(0, 300), 0, 'NETWORK_ERROR');
    } finally {
      clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', abort);
    }
  }

  async function health() {
    const response = await fetchImpl(new URL('/health', baseUrl), { method: 'GET' });
    const raw = await response.text();
    if (Buffer.byteLength(raw, 'utf8') > MAX_RESPONSE_BYTES) throw new RuntimeClientError('runtime response exceeds the size limit', response.status, 'RESPONSE_TOO_LARGE');
    let parsed;
    try { parsed = JSON.parse(raw); } catch (_) { throw new RuntimeClientError('runtime returned invalid JSON', response.status, 'INVALID_RESPONSE'); }
    if (!response.ok) throw new RuntimeClientError(parsed.error || 'runtime health check failed', response.status, 'HTTP_' + response.status);
    return parsed;
  }

  return Object.freeze({
    health,
    status: () => request('/v1/status'),
    enqueue: task => request('/v1/tasks', 'POST', task),
    async getTask(taskId) {
      if (!ID_RE.test(taskId || '')) throw new Error('task id is invalid');
      const result = await request('/v1/tasks/' + encodeURIComponent(taskId));
      return result.task;
    },
    async waitForTask(taskId, options = {}) {
      if (!ID_RE.test(taskId || '')) throw new Error('task id is invalid');
      const waitMs = options.timeoutMs === undefined ? 30000 : options.timeoutMs;
      const pollMs = options.pollMs === undefined ? 500 : options.pollMs;
      if (!Number.isInteger(waitMs) || waitMs < 100 || waitMs > 300000 ||
          !Number.isInteger(pollMs) || pollMs < 100 || pollMs > 10000) throw new Error('task polling bounds are invalid');
      const deadline = Date.now() + waitMs;
      while (Date.now() < deadline) {
        const task = await this.getTask(taskId);
        if (task.state === 'completed' || task.state === 'failed') return task;
        await new Promise(resolve => setTimeout(resolve, Math.min(pollMs, Math.max(0, deadline - Date.now()))));
      }
      throw new RuntimeClientError('timed out waiting for task ' + taskId, 0, 'TASK_WAIT_TIMEOUT');
    },
  });
}

module.exports = { createRuntimeClient, RuntimeClientError };
