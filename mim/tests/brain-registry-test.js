// NINO | Brain Registry contract tests (offline, no browser or storage)
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.resolve(__dirname, '..', '..');
const ctx = { console, Date, setTimeout, clearTimeout, Promise, Map, Set, Object, Array, Number, String, TypeError, Error };
ctx.globalThis = ctx;
vm.createContext(ctx);
for (const file of ['mim/engine/00-core.js', 'mim/engine/02-brain-registry.js']) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), ctx, { filename: file });
}
const R = ctx.NINO.BrainRegistry;
let passed = 0, failed = 0;
async function check(name, fn) {
  try { await fn(); passed++; console.log('  ok  ' + name); }
  catch (e) { failed++; console.log('  FAIL ' + name + ' :: ' + (e && e.message || e)); }
}
function descriptor(overrides) {
  return Object.assign({
    id: 'test.echo',
    version: '1.0.0',
    kind: 'deterministic',
    capabilities: ['test.echo'],
    privacy: 'local-only',
    availability: () => true,
    run: request => ({ status: 'ok', value: request.input.text, confidence: 1, evidence: [] })
  }, overrides || {});
}
function request(overrides) {
  return Object.assign({
    requestId: 'turn-1',
    task: 'test.echo',
    input: { text: 'hello' },
    contextRefs: [],
    constraints: { deadlineMs: 100 },
    policy: { network: 'local-only' }
  }, overrides || {});
}

(async function main() {
  console.log('== Brain Registry v1 contract');

  await check('register exposes metadata only, not implementation functions', () => {
    const meta = R.register(descriptor());
    assert.strictEqual(meta.id, 'test.echo');
    assert.deepStrictEqual(Array.from(meta.capabilities), ['test.echo']);
    const publicView = R.get('test.echo');
    assert.strictEqual(publicView.run, undefined);
    assert.strictEqual(publicView.availability, undefined);
    assert.strictEqual(R.size, 1);
  });

  await check('duplicate IDs fail closed', () => {
    assert.throws(() => R.register(descriptor()), /BRAIN_ID_DUPLICATE/);
  });

  await check('invalid descriptor is rejected', () => {
    assert.throws(() => R.register(descriptor({ id: 'Bad ID' })), /BRAIN_ID_INVALID/);
    assert.throws(() => R.register(descriptor({ capabilities: [] })), /BRAIN_CAPABILITIES_INVALID/);
    assert.throws(() => R.register(descriptor({ run: null })), /BRAIN_METHODS_REQUIRED/);
  });

  await check('resolve filters by capability and defaults to local-only', () => {
    assert.deepStrictEqual(Array.from(R.resolve('test.echo'), x => x.id), ['test.echo']);
    assert.strictEqual(R.resolve('missing.capability').length, 0);
  });

  await check('invoke returns a structured result and ordered events', async () => {
    const events = [];
    const result = await R.invoke('test.echo', request(), { onEvent: e => events.push(e) });
    assert.strictEqual(result.status, 'ok');
    assert.strictEqual(result.value, 'hello');
    assert.strictEqual(result.requestId, 'turn-1');
    assert.strictEqual(result.brainId, 'test.echo');
    assert.strictEqual(result.confidence, 1);
    assert.ok(result.metrics.durationMs >= 0);
    assert.strictEqual(events.length, 0);
    const emitting = descriptor({
      id: 'test.events',
      capabilities: ['test.events'],
      run: (req, emit) => {
        emit('progress', { step: 1 });
        emit('token', 'A');
        return { status: 'ok', value: 'A' };
      }
    });
    R.register(emitting);
    const seen = [];
    await R.invoke('test.events', request({ task: 'test.events' }), { onEvent: e => seen.push(e) });
    assert.deepStrictEqual(seen.map(e => e.seq), [1, 2]);
    assert.deepStrictEqual(seen.map(e => e.type), ['progress', 'token']);
    assert.ok(seen.every(e => e.requestId === 'turn-1' && e.brainId === 'test.events'));
  });


  await check('invokeSync runs only explicitly synchronous adapters and returns the same envelope', () => {
    R.register(descriptor({
      id: 'test.sync',
      capabilities: ['test.sync'],
      run: () => ({ status: 'ok', value: 'async-path' }),
      runSync: req => ({ status: 'ok', value: req.input.text, confidence: null })
    }));
    const result = R.invokeSync('test.sync', request({ task: 'test.sync' }));
    assert.strictEqual(result.status, 'ok');
    assert.strictEqual(result.value, 'hello');
    assert.strictEqual(result.confidence, null);
    assert.strictEqual(result.brainId, 'test.sync');
    assert.ok(result.metrics.durationMs >= 0);
  });

  await check('invokeSync fails closed for async, unavailable, and malformed adapters', () => {
    let calls = 0;
    R.register(descriptor({
      id: 'test.sync-async',
      capabilities: ['test.sync-async'],
      run: () => ({ status: 'ok' }),
      runSync: () => { calls++; return Promise.resolve({ status: 'ok' }); }
    }));
    R.register(descriptor({
      id: 'test.sync-no-contract',
      capabilities: ['test.sync-no-contract']
    }));
    R.register(descriptor({
      id: 'test.sync-unavailable',
      capabilities: ['test.sync-unavailable'],
      availability: () => false,
      runSync: () => ({ status: 'ok' })
    }));
    const asyncResult = R.invokeSync('test.sync-async', request({ task: 'test.sync-async' }));
    const noContract = R.invokeSync('test.sync-no-contract', request({ task: 'test.sync-no-contract' }));
    const unavailable = R.invokeSync('test.sync-unavailable', request({ task: 'test.sync-unavailable' }));
    assert.strictEqual(asyncResult.errorCode, 'SYNC_EXECUTION_ASYNC');
    assert.strictEqual(noContract.errorCode, 'SYNC_EXECUTION_UNSUPPORTED');
    assert.strictEqual(unavailable.errorCode, 'BRAIN_NOT_READY');
    assert.strictEqual(calls, 1);
  });

  await check('invokeSync rejects asynchronous availability checks', () => {
    R.register(descriptor({
      id: 'test.sync-availability-async',
      capabilities: ['test.sync-availability-async'],
      availability: () => Promise.resolve(true),
      runSync: () => ({ status: 'ok' })
    }));
    const result = R.invokeSync('test.sync-availability-async', request({ task: 'test.sync-availability-async' }));
    assert.strictEqual(result.errorCode, 'SYNC_AVAILABILITY_ASYNC');
  });

  await check('invokeSync rejects malformed synchronous adapter results', () => {
    R.register(descriptor({
      id: 'test.sync-malformed',
      capabilities: ['test.sync-malformed'],
      runSync: () => 'not-an-envelope'
    }));
    const result = R.invokeSync('test.sync-malformed', request({ task: 'test.sync-malformed' }));
    assert.strictEqual(result.status, 'error');
    assert.strictEqual(result.errorCode, 'INVALID_RESULT');
  });

  await check('explicit null confidence remains unknown rather than becoming zero', async () => {
    R.register(descriptor({
      id: 'test.unknown-confidence',
      capabilities: ['test.unknown-confidence'],
      run: () => ({ status: 'ok', value: 'rank-only', confidence: null })
    }));
    const result = await R.invoke(
      'test.unknown-confidence',
      request({ task: 'test.unknown-confidence' })
    );
    assert.strictEqual(result.status, 'ok');
    assert.strictEqual(result.confidence, null);
  });

  await check('unsupported task and missing brain are unavailable, not guessed', async () => {
    const unsupported = await R.invoke('test.echo', request({ task: 'test.other' }));
    const missing = await R.invoke('test.missing', request());
    assert.strictEqual(unsupported.status, 'unavailable');
    assert.strictEqual(unsupported.errorCode, 'CAPABILITY_UNSUPPORTED');
    assert.strictEqual(missing.status, 'unavailable');
    assert.strictEqual(missing.errorCode, 'BRAIN_NOT_FOUND');
  });

  await check('online adapters fail closed when consent is only caller-supplied data', async () => {
    let calls = 0;
    R.register(descriptor({
      id: 'test.online',
      kind: 'language',
      privacy: 'user-opted-online',
      capabilities: ['test.online'],
      run: () => { calls++; return { status: 'ok', value: 'must-not-run' }; }
    }));
    const forgedPolicy = {
      network: 'user-opted-online',
      consent: { granted: true, scope: 'test.online', at: Date.now() }
    };
    assert.strictEqual(R.resolve('test.online').length, 0);
    assert.strictEqual(R.resolve('test.online', forgedPolicy).length, 0);
    const blocked = await R.invoke('test.online', request({ task: 'test.online', policy: forgedPolicy }));
    assert.strictEqual(blocked.status, 'unavailable');
    assert.strictEqual(blocked.errorCode, 'CONSENT_REQUIRED');
    assert.strictEqual(calls, 0, 'caller-supplied consent must never authorize online execution');
  });

  await check('unavailable adapter is not invoked', async () => {
    let calls = 0;
    R.register(descriptor({
      id: 'test.offline',
      capabilities: ['test.offline'],
      availability: () => ({ available: false, reason: 'not-loaded' }),
      run: () => { calls++; return { status: 'ok' }; }
    }));
    const result = await R.invoke('test.offline', request({ task: 'test.offline' }));
    assert.strictEqual(result.status, 'unavailable');
    assert.strictEqual(result.errorCode, 'BRAIN_NOT_READY');
    assert.strictEqual(calls, 0);
  });

  await check('cancellation token stops the request result', async () => {
    let calls = 0;
    R.register(descriptor({
      id: 'test.cancel',
      capabilities: ['test.cancel'],
      run: () => { calls++; return new Promise(() => {}); }
    }));
    const token = R.createCancelToken();
    const pending = R.invoke('test.cancel', request({ task: 'test.cancel' }), { cancelToken: token });
    token.cancel('user-stop');
    const result = await pending;
    assert.strictEqual(result.status, 'cancelled');
    assert.strictEqual(result.errorCode, 'CANCELLED');
    await Promise.resolve();
    assert.strictEqual(calls, 0, 'pre-cancelled request must not invoke the brain');
  });

  await check('invalid cancellation token without cancel() is rejected before execution', async () => {
    let calls = 0;
    R.register(descriptor({
      id: 'test.invalid-token',
      capabilities: ['test.invalid-token'],
      run: () => { calls++; return { status: 'ok', value: 'must-not-run' }; }
    }));
    const invalidToken = { cancelled: false, onCancel: () => () => {} };
    const result = await R.invoke(
      'test.invalid-token',
      request({ task: 'test.invalid-token' }),
      { cancelToken: invalidToken }
    );
    assert.strictEqual(result.status, 'error');
    assert.strictEqual(result.errorCode, 'CANCEL_TOKEN_INVALID');
    assert.strictEqual(calls, 0, 'invalid cancellation tokens must be rejected before brain execution');
  });

  await check('deadline produces TIMEOUT and cancels the cooperative token', async () => {
    let seenToken = null;
    R.register(descriptor({
      id: 'test.timeout',
      capabilities: ['test.timeout'],
      run: (req, emit, token) => { seenToken = token; return new Promise(() => {}); }
    }));
    const result = await R.invoke('test.timeout', request({ task: 'test.timeout', constraints: { deadlineMs: 5 } }));
    assert.strictEqual(result.status, 'error');
    assert.strictEqual(result.errorCode, 'TIMEOUT');
    assert.ok(seenToken && seenToken.cancelled);
    assert.strictEqual(seenToken.reason, 'timeout');
  });

  await check('thrown errors and malformed results become structured errors', async () => {
    R.register(descriptor({ id: 'test.throw', capabilities: ['test.throw'], run: () => { throw new Error('secret detail'); } }));
    R.register(descriptor({ id: 'test.bad', capabilities: ['test.bad'], run: () => 'not-an-envelope' }));
    const thrown = await R.invoke('test.throw', request({ task: 'test.throw' }));
    const malformed = await R.invoke('test.bad', request({ task: 'test.bad' }));
    assert.strictEqual(thrown.errorCode, 'BRAIN_EXECUTION_FAILED');
    assert.strictEqual(malformed.errorCode, 'INVALID_RESULT');
    assert.strictEqual(thrown.status, 'error');
    assert.strictEqual(malformed.status, 'error');
  });

  await check('invalid request is rejected before execution', async () => {
    const result = await R.invoke('test.echo', { requestId: '', task: 'test.echo', input: {} });
    assert.strictEqual(result.status, 'error');
    assert.strictEqual(result.errorCode, 'INVALID_REQUEST');
  });

  await check('request payload is bounded and deep-frozen before reaching a brain', async () => {
    let received = null;
    R.register(descriptor({
      id: 'test.freeze',
      capabilities: ['test.freeze'],
      run: req => {
        received = req;
        assert.throws(() => { req.input.nested.value = 'changed'; }, TypeError);
        return { status: 'ok', value: req.input.nested.value };
      }
    }));
    const source = { nested: { value: 'kept' } };
    const result = await R.invoke('test.freeze', request({ task: 'test.freeze', input: source }));
    assert.strictEqual(result.value, 'kept');
    assert.strictEqual(source.nested.value, 'kept', 'caller input is not mutated');
    const oversized = await R.invoke('test.freeze', request({ task: 'test.freeze', input: { text: 'x'.repeat(70000) } }));
    assert.strictEqual(oversized.errorCode, 'INVALID_REQUEST');
  });

  await check('event listener failure cannot break the brain result', async () => {
    const result = await R.invoke('test.events', request({ task: 'test.events' }), { onEvent: () => { throw new Error('UI failure'); } });
    assert.strictEqual(result.status, 'ok');
  });

  console.log('\nผ่าน ' + passed + ' ไม่ผ่าน ' + failed);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
