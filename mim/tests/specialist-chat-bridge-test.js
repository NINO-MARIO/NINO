// NINO | Specialist Chat Bridge contract tests (offline, isolated VM)
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.resolve(__dirname, '..', '..');
const source = fs.readFileSync(path.join(ROOT, 'mim/engine/74-specialist-chat-bridge.js'), 'utf8');
function harness(dispatch) {
  const handlers = new Map();
  const bus = {
    on(topic, fn) { if (!handlers.has(topic)) handlers.set(topic, []); handlers.get(topic).push(fn); return () => handlers.set(topic, (handlers.get(topic) || []).filter(x => x !== fn)); },
    emit(topic, value) { (handlers.get(topic) || []).slice().forEach(fn => fn(value)); }
  };
  class ChatNode {
    constructor() { this.bus = bus; this._cancel = false; this.replies = []; this.legacyCalls = 0; this.bus.on('chat.cancel', () => { this._cancel = true; }); }
    handleLive(raw) { this.legacyCalls++; return Promise.resolve('legacy:' + raw); }
    reply(kind, text, meta) { this.replies.push({ kind, text, meta }); }
  }
  const ctx = { NINO: { ChatNode, SpecialistDispatcher: { dispatch: dispatch || (() => Promise.resolve({ status: 'chat' })), cancel: () => true } }, Promise, Map, Set, Object, Array, Number, String };
  ctx.globalThis = ctx; vm.createContext(ctx); vm.runInContext(source, ctx, { filename: '74-specialist-chat-bridge.js' });
  return { node: new ctx.NINO.ChatNode(), bus, NINO: ctx.NINO };
}
function mathOutcome(text, result) {
  return { status: 'completed', result: { status: 'single_result', task: 'math.calculate', provenance: { invokedBrainIds: ['math.calculate'] }, modelRoom: { results: [{ status: 'ok', value: { result, text }, evidence: [{ sourceId: 'mim/engine/53-skills.js', type: 'deterministic-parser' }] }] } } };
}
async function main() {
  const math = harness(() => Promise.resolve(mathOutcome('12 × 3 เท่ากับ 36 ค่ะ', 36)));
  await math.node.handleLive('ช่วยคำนวณ 12 × 3 เท่าไหร่');
  assert.strictEqual(math.node.legacyCalls, 0, 'exact math is intercepted before legacy chat');
  assert.ok(math.node.replies[0].text.includes('36')); assert.ok(math.node.replies[0].meta.includes('Math Brain'));
  const evidence = harness(() => Promise.resolve({ status: 'evidence_required', errorCode: null }));
  await evidence.node.handleLive('ข่าวนี้จริงไหม');
  assert.ok(evidence.node.replies[0].text.includes('ต้องมีหลักฐานประกอบ'));
  assert.strictEqual(evidence.node.legacyCalls, 0, 'factual yes/no must not fall through and invent a verdict');
  const ordinary = harness(() => Promise.resolve({ status: 'chat' }));
  await ordinary.node.handleLive('สวัสดี');
  assert.strictEqual(ordinary.node.legacyCalls, 1, 'ordinary chat retains the original ChatNode path');
  const pending = [];
  const stale = harness((text, opts) => new Promise(resolve => pending.push({ text, opts, resolve })));
  const first = stale.node.handleLive('ช่วยคำนวณ 1 + 1'), second = stale.node.handleLive('ช่วยคำนวณ 2 + 2');
  pending[1].resolve(mathOutcome('2 + 2 เท่ากับ 4 ค่ะ', 4)); await second;
  pending[0].resolve(mathOutcome('1 + 1 เท่ากับ 2 ค่ะ', 2)); await first;
  assert.strictEqual(stale.node.replies.length, 1, 'a stale earlier turn cannot overwrite a newer result');
  assert.ok(stale.node.replies[0].text.includes('4'));
  let finish, cancelledId = '';
  const cancel = harness(() => new Promise(resolve => { finish = resolve; }));
  cancel.NINO.SpecialistDispatcher.cancel = id => { cancelledId = id; return true; };
  const active = cancel.node.handleLive('ช่วยคำนวณ 5 × 5'); cancel.bus.emit('chat.cancel'); finish({ status: 'cancelled' }); await active;
  assert.ok(cancelledId, 'stop event cancels the active specialist request');
  assert.strictEqual(cancel.node.replies[0].kind, 'cancelled');
  console.log('Specialist Chat Bridge: Math Brain and evidence gate reach existing chat.out; ordinary chat, stale-turn, and cancel behavior preserved.');
}
main().catch(error => { console.error(error); process.exit(1); });
