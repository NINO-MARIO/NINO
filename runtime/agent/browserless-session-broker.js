'use strict';

const crypto = require('node:crypto');
const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{2,127}$/;
const ALLOWED = new Set(['version', 'browser', 'capabilities', 'snapshot', 'getTabs']);
const MAX_RESULT_BYTES = 24 * 1024;

function createBrowserlessSessionBroker(options = {}) {
  const token = options.token;
  const WebSocketImpl = options.WebSocket || globalThis.WebSocket;
  const maxSessions = options.maxSessions === undefined ? 1 : options.maxSessions;
  const ttlMs = options.sessionTtlMs === undefined ? 240000 : options.sessionTtlMs;
  const connectTimeoutMs = options.connectTimeoutMs === undefined ? 8000 : options.connectTimeoutMs;
  const commandTimeoutMs = options.commandTimeoutMs === undefined ? 10000 : options.commandTimeoutMs;
  let origin;
  try {
    const parsed = new URL(options.baseUrl);
    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password ||
        parsed.pathname !== '/' || parsed.search || parsed.hash) throw new Error('invalid origin');
    origin = parsed.origin;
  } catch (_) { throw new Error('Browserless URL must be a plain HTTP(S) origin'); }
  if (typeof token !== 'string' || token.length < 24) throw new Error('Browserless token must contain at least 24 characters');
  if (typeof WebSocketImpl !== 'function') throw new Error('Node.js 22 or later WebSocket support is required');
  if (!Number.isInteger(maxSessions) || maxSessions < 1 || maxSessions > 4 ||
      !Number.isInteger(ttlMs) || ttlMs < 10000 || ttlMs > 300000 ||
      !Number.isInteger(connectTimeoutMs) || connectTimeoutMs < 500 || connectTimeoutMs > 15000 ||
      !Number.isInteger(commandTimeoutMs) || commandTimeoutMs < 500 || commandTimeoutMs > 30000) {
    throw new Error('Browserless session broker limits are invalid');
  }

  const sessions = new Map();
  const onEvent = typeof options.onEvent === 'function' ? options.onEvent : () => {};
  let shuttingDown = false;
  function emit(type, details = {}) {
    try { onEvent({ type: 'runtime.cloud-browser.session.' + type, at: new Date().toISOString(), ...details }); }
    catch (_) { /* LOGS must never interrupt browser lifecycle */ }
  }
  function fail(message) { return new Error(message); }
  function remove(session, reason) {
    if (!sessions.has(session.id)) return;
    sessions.delete(session.id);
    for (const pending of session.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(fail(reason || 'Browserless session closed'));
    }
    session.pending.clear();
  }

  async function open(ownerId, signal) {
    if (shuttingDown) throw fail('Browserless session broker is shutting down');
    if (!ID_RE.test(ownerId || '')) throw fail('Browserless session owner identity is invalid');
    if (signal && signal.aborted) throw signal.reason || fail('Browserless session open cancelled');
    if (sessions.size >= maxSessions) throw fail('Browserless session capacity is full');
    const scheme = origin.startsWith('https:') ? 'wss:' : 'ws:';
    const url = new URL('/chromium/agent', origin.replace(/^https?:/, scheme));
    url.searchParams.set('token', token);
    url.searchParams.set('timeout', String(ttlMs));
    const socket = new WebSocketImpl(url.toString());
    const session = {
      id: crypto.randomUUID(), ownerId, socket, pending: new Map(),
      nextId: 1, expiresAt: Date.now() + ttlMs, connected: false,
    };
    sessions.set(session.id, session);
    try {
      await new Promise((resolve, reject) => {
        let settled = false;
        const timer = setTimeout(() => finish(reject, fail('Browserless WebSocket connection timed out')), connectTimeoutMs);
        const onAbort = () => finish(reject, signal.reason || fail('Browserless session open cancelled'));
        function finish(fn, value) {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          if (signal) signal.removeEventListener('abort', onAbort);
          fn(value);
        }
        socket.addEventListener('open', () => { session.connected = true; finish(resolve); }, { once: true });
        socket.addEventListener('error', () => finish(reject, fail('Browserless WebSocket connection failed')), { once: true });
        socket.addEventListener('close', () => finish(reject, fail('Browserless WebSocket closed during connect')), { once: true });
        if (signal) signal.addEventListener('abort', onAbort, { once: true });
      });
      socket.addEventListener('message', event => {
        let message;
        try {
          const raw = typeof event.data === 'string' ? event.data : String(event.data);
          if (Buffer.byteLength(raw, 'utf8') > MAX_RESULT_BYTES) throw new Error('large frame');
          message = JSON.parse(raw);
        } catch (_) {
          remove(session, 'Browserless returned an invalid or oversized frame');
          try { socket.close(1008, 'invalid frame'); } catch (_) {}
          return;
        }
        const pending = session.pending.get(message.id);
        if (!pending) return;
        session.pending.delete(message.id);
        clearTimeout(pending.timer);
        if (message.error) pending.reject(fail('Browserless command failed: ' + String(message.error.code || 'REMOTE_ERROR').slice(0, 40)));
        else {
          try {
            const raw = JSON.stringify(message.result === undefined ? null : message.result);
            if (Buffer.byteLength(raw, 'utf8') > MAX_RESULT_BYTES) throw new Error('large result');
            pending.resolve(JSON.parse(raw));
          } catch (_) { pending.reject(fail('Browserless command result exceeded the size limit')); }
        }
      });
      socket.addEventListener('close', () => remove(session, 'Browserless session disconnected'));
      socket.addEventListener('error', () => remove(session, 'Browserless session failed'));
      emit('opened', { owner_id: ownerId, expires_at: new Date(session.expiresAt).toISOString() });
      return Object.freeze({
        session_id: session.id, owner_id: ownerId, provider: 'browserless',
        expires_at: new Date(session.expiresAt).toISOString(),
        available_methods: Array.from(ALLOWED),
      });
    } catch (error) {
      remove(session, 'Browserless session could not be opened');
      try { socket.close(1000, 'setup failed'); } catch (_) {}
      throw error;
    }
  }

  async function command(ownerId, sessionId, method, params = {}) {
    if (!ID_RE.test(ownerId || '') || typeof sessionId !== 'string') throw fail('Browserless session identity is invalid');
    const session = sessions.get(sessionId);
    if (!session || session.ownerId !== ownerId) throw fail('Browserless session was not found for this owner');
    if (!session.connected || Date.now() >= session.expiresAt) {
      remove(session, 'Browserless session expired');
      try { session.socket.close(1000, 'expired'); } catch (_) {}
      throw fail('Browserless session expired or disconnected');
    }
    if (!ALLOWED.has(method)) throw fail('Browserless method is not in the read-only allowlist');
    if (!params || typeof params !== 'object' || Array.isArray(params) ||
        Object.keys(params).some(key => key !== 'maxElements')) throw fail('Browserless read-only parameters are invalid');
    const safeParams = method === 'snapshot'
      ? { maxElements: Math.min(100, Math.max(1, Number.isInteger(params.maxElements) ? params.maxElements : 100)) }
      : {};
    emit('command_requested', { owner_id: ownerId, method });
    const id = session.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        session.pending.delete(id);
        reject(fail('Browserless command timed out'));
      }, commandTimeoutMs);
      session.pending.set(id, { resolve, reject, timer });
      try { session.socket.send(JSON.stringify({ id, method, params: safeParams })); }
      catch (_) {
        clearTimeout(timer);
        session.pending.delete(id);
        reject(fail('Browserless command could not be sent'));
      }
    });
  }

  async function close(ownerId, sessionId) {
    const session = sessions.get(sessionId);
    if (!session) return { closed: true, already_closed: true };
    if (session.ownerId !== ownerId) throw fail('Browserless session was not found for this owner');
    remove(session, 'Browserless session closed by its owner');
    emit('closed', { owner_id: ownerId, reason: 'owner_request' });
    try { session.socket.close(1000, 'owner closed session'); } catch (_) {}
    return { closed: true, already_closed: false };
  }

  async function closeAll() {
    shuttingDown = true;
    for (const session of Array.from(sessions.values())) {
      remove(session, 'Browserless session broker is shutting down');
      emit('closed', { owner_id: session.ownerId, reason: 'runtime_shutdown' });
      try { session.socket.close(1001, 'runtime shutdown'); } catch (_) {}
    }
    clearInterval(sweeper);
    return { closed: true };
  }

  const sweeper = setInterval(() => {
    for (const session of Array.from(sessions.values())) {
      if (Date.now() >= session.expiresAt) {
        remove(session, 'Browserless session expired');
        emit('expired', { owner_id: session.ownerId });
        try { session.socket.close(1000, 'expired'); } catch (_) {}
      }
    }
  }, 5000);
  if (typeof sweeper.unref === 'function') sweeper.unref();

  return Object.freeze({
    open, command, close, closeAll,
    status: () => Object.freeze({ active_sessions: sessions.size, max_sessions: maxSessions, shutting_down: shuttingDown }),
  });
}

module.exports = { createBrowserlessSessionBroker };
