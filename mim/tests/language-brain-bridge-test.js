// NINO | MiM Language Brain Bridge contract tests (offline, isolated VM)
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.resolve(__dirname, '..', '..');
const streamSource = fs.readFileSync(path.join(ROOT, 'js/answer-stream.js'), 'utf8');
const languageSource = fs.readFileSync(path.join(ROOT, 'mim/engine/73-language-brain-bridge.js'), 'utf8');
const source = fs.readFileSync(path.join(ROOT, 'mim/engine/74-specialist-chat-bridge.js'), 'utf8');
function harness(dispatch, localLLM, confirm) {
  const handlers = new Map();
  const streamEvents = [];
  const bus = {
    on(topic, fn) { if (!handlers.has(topic)) handlers.set(topic, []); handlers.get(topic).push(fn); return () => handlers.set(topic, (handlers.get(topic) || []).filter(x => x !== fn)); },
    emit(topic, value) { (handlers.get(topic) || []).slice().forEach(fn => fn(value)); }
  };
  class ChatNode {
    constructor() { this.bus = bus; this._cancel = false; this.replies = []; this.turns = []; this.legacyCalls = 0; this.bus.on('chat.cancel', () => { this._cancel = true; }); }
    handleLive(raw) { this.legacyCalls++; return Promise.resolve('legacy:' + raw); }
    send(topic, payload) { bus.emit(topic, payload); }
    reply(kind, text, meta) { this.replies.push({ kind, text, meta }); this.turns.push({ asked: this._asked || '', kind, text }); }
    recentTurns() { return this.turns.slice(); }
  }
  bus.on('chat.llm.stream', event => streamEvents.push(event));
  const ctx = { NINO: { ChatNode, SpecialistDispatcher: { dispatch: dispatch || (() => Promise.resolve({ status: 'chat' })), cancel: () => true } }, NINOLocalLLM: localLLM, confirm: confirm || (() => true), AbortController, Promise, Map, Set, Object, Array, Number, String };
  ctx.globalThis = ctx; vm.createContext(ctx);
  vm.runInContext('globalThis.window = globalThis;', ctx);
  vm.runInContext(streamSource, ctx, { filename: 'answer-stream.js' });
  vm.runInContext(languageSource, ctx, { filename: '73-language-brain-bridge.js' });
  vm.runInContext(source, ctx, { filename: '74-specialist-chat-bridge.js' });
  return { node: new ctx.NINO.ChatNode(), bus, NINO: ctx.NINO, AnswerStream: vm.runInContext('globalThis.NINOAnswerStream', ctx), streamEvents };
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
  const ordinaryCalls = [];
  const ordinaryLLM = {
    MODEL: { name: 'Gemma 3 270M IT QAT', bytes: 185000000, license: 'Gemma Terms of Use' },
    enabled: () => true, isReady: () => true, canAutoLoad: () => true,
    ensureReady: async () => true, subscribe: () => () => {}, status: () => ({ state: 'ready' }),
    generate: async options => { ordinaryCalls.push(options); return 'คำตอบจาก MiM'; }
  };
  const ordinary = harness(() => Promise.resolve({ status: 'chat' }), ordinaryLLM);
  await ordinary.node.handleLive('สวัสดี');
  assert.strictEqual(ordinary.node.legacyCalls, 0, 'ordinary chat no longer falls through to legacy knowledge chat');
  assert.strictEqual(ordinary.node.replies[0].kind, 'answer', 'ordinary chat is answered by the local Language Brain');
  assert.strictEqual(ordinary.node.replies[0].text, 'คำตอบจาก MiM');
  assert.strictEqual(ordinaryCalls[0].purpose, 'mim', 'MiM uses the conversation-purpose prompt path');
  assert.strictEqual(ordinaryCalls[0].contents[ordinaryCalls[0].contents.length - 1].parts[0].text, 'สวัสดี');

  const streamLLM = Object.assign({}, ordinaryLLM, {
    generate: async options => {
      const id = 'mim-stream-test';
      const events = [
        { requestId: id, seq: 1, type: 'answer.start', payload: { source: 'local-native', mode: 'provisional' } },
        { requestId: id, seq: 2, type: 'answer.chunk', payload: { text: 'สวัส' } },
        { requestId: id, seq: 3, type: 'answer.chunk', payload: { text: 'ดี' } },
        { requestId: id, seq: 4, type: 'answer.replace', payload: { text: 'สวัสดี', reason: 'validated-final' } },
        { requestId: id, seq: 5, type: 'answer.complete', payload: { finishReason: 'stop' } }
      ];
      events.forEach(event => options.onStreamEvent(event));
      return 'สวัสดี';
    }
  });
  const streamed = harness(() => Promise.resolve({ status: 'chat' }), streamLLM);
  await streamed.node.handleLive('ทดสอบสตรีมจริง');
  assert.strictEqual(streamed.streamEvents.length, 5, 'real model stream events reach the chat bus');
  assert.strictEqual(streamed.streamEvents[0].type, 'answer.start');
  assert.strictEqual(streamed.streamEvents[1].payload.text, 'สวัส');
  assert.strictEqual(streamed.streamEvents[4].type, 'answer.complete');
  assert.strictEqual(streamed.node.replies[0].text, 'สวัสดี', 'validated final answer remains the canonical chat reply');
  const visibleSnapshots = [];
  const consumer = streamed.AnswerStream.createConsumer(snapshot => visibleSnapshots.push(snapshot));
  streamed.streamEvents.forEach(event => assert.strictEqual(consumer.accept(event), true, 'ordered local stream event is accepted'));
  assert.strictEqual(consumer.snapshot().state, 'complete', 'stream consumer reaches complete only after validated replacement');
  assert.strictEqual(consumer.snapshot().text, 'สวัสดี', 'stream consumer exposes the validated final answer');
  assert.ok(visibleSnapshots.some(snapshot => snapshot.state === 'provisional' && snapshot.text.length > 0),
    'grapheme-safe provisional output becomes visible before final validation');
  const gapConsumer = streamed.AnswerStream.createConsumer(() => {});
  assert.strictEqual(gapConsumer.accept({
    requestId: 'stream-gap-test', seq: 1, type: 'answer.start',
    payload: { source: 'local-native', mode: 'provisional' }
  }), true);
  assert.strictEqual(gapConsumer.accept({
    requestId: 'stream-gap-test', seq: 3, type: 'answer.chunk', payload: { text: 'out of order' }
  }), false, 'out-of-order chunks are rejected');
  assert.strictEqual(gapConsumer.snapshot().state, 'invalid', 'a sequence gap invalidates the stream instead of showing corrupted text');


  let confirmed = 0, ensureArg = null;
  const firstRunLLM = Object.assign({}, ordinaryLLM, {
    isReady: () => false, canAutoLoad: () => false,
    ensureReady: async value => { ensureArg = value; return true; },
    generate: async () => 'เริ่มคุยได้แล้ว'
  });
  const firstRun = harness(() => Promise.resolve({ status: 'chat' }), firstRunLLM, () => { confirmed++; return true; });
  await firstRun.node.handleLive('เริ่มต้น');
  assert.strictEqual(confirmed, 1, 'first run asks for model provisioning consent once');
  assert.strictEqual(ensureArg, true, 'model provisioning starts only after explicit consent');

  let deniedGenerate = 0;
  const deniedLLM = Object.assign({}, firstRunLLM, { generate: async () => { deniedGenerate++; return 'ไม่ควรเกิด'; } });
  const denied = harness(() => Promise.resolve({ status: 'chat' }), deniedLLM, () => false);
  await denied.node.handleLive('ยังไม่อนุญาต');
  assert.strictEqual(deniedGenerate, 0, 'declining first-run consent never invokes the model');
  assert.strictEqual(denied.node.replies[0].kind, 'model', 'declined consent is explained in the chat');

  const pendingAnswers = [];
  const staleLLM = Object.assign({}, ordinaryLLM, {
    generate: options => new Promise(resolve => pendingAnswers.push({ options, resolve }))
  });
  const staleLanguage = harness(() => Promise.resolve({ status: 'chat' }), staleLLM);
  const firstLanguage = staleLanguage.node.handleLive('คำถามเก่า');
  await new Promise(resolve => setTimeout(resolve, 0));
  const secondLanguage = staleLanguage.node.handleLive('คำถามใหม่');
  await new Promise(resolve => setTimeout(resolve, 0));
  pendingAnswers[1].resolve('คำตอบใหม่'); await secondLanguage;
  pendingAnswers[0].resolve('คำตอบเก่า'); await firstLanguage;
  assert.strictEqual(staleLanguage.node.replies.length, 1, 'stale language generation cannot overwrite the latest turn');
  assert.strictEqual(staleLanguage.node.replies[0].text, 'คำตอบใหม่');

  const crossPending = [];
  const crossLLM = Object.assign({}, ordinaryLLM, {
    generate: options => new Promise(resolve => crossPending.push({ options, resolve }))
  });
  const crossBrain = harness(text => Promise.resolve(
    text.includes('คำนวณ') ? mathOutcome('3 × 3 เท่ากับ 9 ค่ะ', 9) : { status: 'chat' }
  ), crossLLM);
  const oldLanguageTurn = crossBrain.node.handleLive('ช่วยเล่าเรื่องสั้น');
  await new Promise(resolve => setTimeout(resolve, 0));
  const newMathTurn = crossBrain.node.handleLive('ช่วยคำนวณ 3 × 3');
  await newMathTurn;
  crossPending[0].resolve('คำตอบสนทนาที่เก่ากว่า'); await oldLanguageTurn;
  assert.strictEqual(crossBrain.node.replies.length, 1, 'a newer specialist turn invalidates an in-flight language generation');
  assert.ok(crossBrain.node.replies[0].text.includes('9'), 'the specialist result owns the latest turn');
  assert.ok(crossBrain.node.replies[0].meta.includes('Math Brain'));

  console.log('MiM Language Brain Bridge: Math/YES-NO evidence gates, local LLM-first ordinary chat, first-run consent, cross-brain stale-turn, and cancel contracts passed.');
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
  console.log('MiM Language Brain Bridge: Math Brain and evidence gate reach existing chat.out; ordinary chat, stale-turn, and cancel behavior preserved.');
}
main().catch(error => { console.error(error); process.exit(1); });
