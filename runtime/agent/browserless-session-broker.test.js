'use strict';
const assert = require('node:assert/strict');
const { createBrowserlessSessionBroker } = require('./browserless-session-broker');

class FakeWebSocket {
  constructor(url) {
    this.url = url;
    this.listeners = new Map();
    this.sent = [];
    queueMicrotask(() => this.emit('open', {}));
  }
  addEventListener(name, callback) {
    const list = this.listeners.get(name) || [];
    list.push(callback);
    this.listeners.set(name, list);
  }
  emit(name, event) { for (const callback of this.listeners.get(name) || []) callback(event); }
  send(raw) {
    const command = JSON.parse(raw);
    this.sent.push(command);
    queueMicrotask(() => this.emit('message', {
      data: JSON.stringify({ id: command.id, result: { ok: true, method: command.method } }),
    }));
  }
  close() { this.emit('close', {}); }
}

async function run() {
  const sockets = [];
  class TrackingSocket extends FakeWebSocket {
    constructor(url) { super(url); sockets.push(this); }
  }
  const broker = createBrowserlessSessionBroker({
    baseUrl: 'http://nino-browserless:3000', allowInsecureHttp: true, token: 'session-broker-test-token-long-enough',
    WebSocket: TrackingSocket, maxSessions: 1, sessionTtlMs: 30000,
  });
  assert.throws(() => createBrowserlessSessionBroker({ baseUrl: 'http://nino-browserless:3000', token: 'session-broker-test-token-long-enough', WebSocket: TrackingSocket }), /explicitly enabled/);
  assert.throws(() => createBrowserlessSessionBroker({ baseUrl: 'http://example.com', allowInsecureHttp: true, token: 'session-broker-test-token-long-enough', WebSocket: TrackingSocket }), /nino-browserless Compose service/);
  assert.throws(() => createBrowserlessSessionBroker({ baseUrl: 'https://user:pass@nino-browserless:3000', token: 'session-broker-test-token-long-enough', WebSocket: TrackingSocket }), /plain HTTP/);
  const opened = await broker.open('trusted-owner-01');
  assert.equal(opened.provider, 'browserless');
  assert.match(opened.session_id, /^[0-9a-f-]{36}$/);
  assert.deepEqual(opened.available_methods, ['version', 'browser', 'capabilities', 'snapshot', 'getTabs']);
  assert.match(sockets[0].url, /^ws:\/\/nino-browserless:3000\/chromium\/agent\?/);
  assert.match(sockets[0].url, /token=session-broker-test-token-long-enough/);
  await assert.rejects(broker.open('another-owner-02'), /capacity is full/);
  await assert.rejects(broker.command('different-owner-02', opened.session_id, 'getTabs'), /not found for this owner/);
  await assert.rejects(broker.command('trusted-owner-01', opened.session_id, 'goto', { url: 'https://example.com' }), /read-only allowlist/);
  await assert.rejects(broker.command('trusted-owner-01', opened.session_id, 'snapshot', { selector: 'body' }), /parameters are invalid/);
  assert.deepEqual(await broker.command('trusted-owner-01', opened.session_id, 'getTabs'), { ok: true, method: 'getTabs' });
  await broker.command('trusted-owner-01', opened.session_id, 'snapshot', { maxElements: 900 });
  assert.equal(sockets[0].sent.at(-1).params.maxElements, 100);
  assert.equal(broker.status().active_sessions, 1);
  await assert.rejects(broker.close('different-owner-02', opened.session_id), /not found for this owner/);
  assert.deepEqual(await broker.close('trusted-owner-01', opened.session_id), { closed: true, already_closed: false });
  assert.equal(broker.status().active_sessions, 0);
  assert.deepEqual(await broker.close('trusted-owner-01', opened.session_id), { closed: true, already_closed: true });
  await broker.open('trusted-owner-01');
  await broker.closeAll();
  assert.equal(broker.status().shutting_down, true);
  assert.equal(broker.status().active_sessions, 0);
  await assert.rejects(broker.open('trusted-owner-01'), /shutting down/);
  console.log('Browserless session broker: ownership, capacity, read-only protocol, bounds and cleanup passed');
}
if (require.main === module) run().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = { run };
