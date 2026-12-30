// NINO answer-stream consumer + focus-chat integration (pure Node, no network or browser).
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..', '..');
const source = fs.readFileSync(path.join(ROOT, 'js/answer-stream.js'), 'utf8');
const ctx = { Intl, Array, Object, Number, String, Math, JSON };
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(source, ctx, { filename: 'js/answer-stream.js' });
const api = ctx.NINOAnswerStream;
assert(api && typeof api.createConsumer === 'function', 'public consumer API exists');
function ev(requestId, seq, type, payload) { return { requestId, seq, type, payload }; }
{
  const seen = [], c = api.createConsumer(s => seen.push(s));
  assert(c.accept(ev('req-a', 1, 'answer.start', { source: 'local-native', mode: 'provisional' })));
  assert(c.accept(ev('req-a', 2, 'answer.chunk', { text: 'สวัส' })));
  assert(c.accept(ev('req-a', 3, 'answer.chunk', { text: 'ดีครับ' })));
  const preview = c.snapshot().text;
  assert(preview.length > 0 && !preview.endsWith('ครับ'), 'Thai final grapheme is held until the next chunk');
  assert(!c.accept(ev('req-old', 4, 'answer.chunk', { text: 'stale' })), 'events from another request are ignored');
  assert(c.accept(ev('req-a', 4, 'answer.replace', { text: 'สวัสดีครับ', reason: 'validated-final' })));
  assert.strictEqual(c.snapshot().text, 'สวัสดีครับ', 'validated canonical answer replaces provisional preview');
  assert(c.accept(ev('req-a', 5, 'answer.complete', { finishReason: 'stop' })));
  assert.strictEqual(c.snapshot().state, 'complete');
  assert.strictEqual(c.snapshot().closed, true);
  assert(!c.accept(ev('req-a', 6, 'answer.chunk', { text: 'late' })), 'post-terminal chunks are ignored');
  assert(seen.some(s => s.state === 'provisional') && seen.some(s => s.state === 'validated'));
}
{
  const c = api.createConsumer();
  assert(c.accept(ev('req-w', 1, 'answer.start', { source: 'local-wllama', mode: 'provisional' })));
  assert(c.accept(ev('req-w', 2, 'answer.chunk', { text: 'streamed' })));
  assert(c.accept(ev('req-w', 3, 'answer.replace', { text: 'streamed answer', reason: 'validated-final' })));
  assert(c.accept(ev('req-w', 4, 'answer.complete', { finishReason: 'stop' })));
  assert.strictEqual(c.snapshot().text, 'streamed answer', 'web GGUF stream uses the same validated event contract');
}
{
  const c = api.createConsumer();
  assert(c.accept(ev('req-b', 1, 'answer.start', { source: 'local-native', mode: 'provisional' })));
  assert(c.accept(ev('req-b', 2, 'answer.chunk', { text: 'preview' })));
  assert(!c.accept(ev('req-b', 4, 'answer.replace', { text: 'final', reason: 'validated-final' })));
  assert.strictEqual(c.snapshot().state, 'invalid', 'sequence gap fails closed');
  assert.strictEqual(c.snapshot().text, '', 'invalid stream preview is discarded');
}
{
  for (const terminal of ['answer.error', 'answer.cancelled']) {
    const c = api.createConsumer();
    assert(c.accept(ev('req-c', 1, 'answer.start', { source: 'local-native', mode: 'provisional' })));
    assert(c.accept(ev('req-c', 2, 'answer.chunk', { text: 'unverified' })));
    assert(c.accept(ev('req-c', 3, terminal, { code: 'test' })));
    assert.strictEqual(c.snapshot().text, '', terminal + ' clears provisional content');
    assert.strictEqual(c.snapshot().state, terminal === 'answer.error' ? 'error' : 'cancelled');
  }
}
{
  const c = api.createConsumer();
  assert(c.accept(ev('req-d', 1, 'answer.start', { source: 'local-native', mode: 'provisional' })));
  assert(!c.accept(ev('req-d', 2, 'answer.chunk', { text: 'x'.repeat(api.maxEventChars + 1) })));
  assert.strictEqual(c.snapshot().state, 'invalid', 'oversized chunk is rejected');
}
{
  const c = api.createConsumer();
  assert(c.accept(ev('req-e', 1, 'answer.start', { source: 'local-native', mode: 'provisional' })));
  assert(c.accept(ev('req-e', 2, 'answer.chunk', { text: 'first' })));
  assert(!c.accept(ev('req-e', 2, 'answer.chunk', { text: 'duplicate' })), 'duplicate sequence is ignored');
  assert.strictEqual(c.snapshot().text, 'firs', 'duplicate event does not change preview');
}
async function testFocusChat() {
  const snapshots = [], session = { messages: [], phase: 'chat', currentFile: '' }, win = { NINOAnswerStream: api };
  let mode = 'native';
  const context = {
    window: win,
    localStorage: { getItem: key => key === 'nino.focus' ? 'c' : null },
    session,
    setTimeout, clearTimeout, Promise, Math, String,
    console: { log() {}, warn() {}, error() {} },
    renderMessages() {
      const m = session.messages.find(x => x.streaming);
      if (m) snapshots.push({ reply: m.reply, status: m.streamStatus || '' });
    },
    geminiGenerate: async function (options) {
      if (mode === 'native') {
        const id = 'native-req';
        options.onStreamEvent(ev(id, 1, 'answer.start', { source: 'local-native', mode: 'provisional' }));
        options.onStreamEvent(ev(id, 2, 'answer.chunk', { text: 'สวัสดี' }));
        await new Promise(resolve => setTimeout(resolve, 150));
        options.onStreamEvent(ev(id, 3, 'answer.chunk', { text: 'ครับ' }));
        await new Promise(resolve => setTimeout(resolve, 150));
        options.onStreamEvent(ev(id, 4, 'answer.replace', { text: 'สวัสดีครับ', reason: 'validated-final' }));
        await new Promise(resolve => setTimeout(resolve, 150));
        options.onStreamEvent(ev(id, 5, 'answer.complete', { finishReason: 'stop' }));
        if (options.onChunk) options.onChunk('สวัสดีครับ');
        return 'สวัสดีครับ';
      }
      if (options.onChunk) options.onChunk('legacy reply');
      await new Promise(resolve => setTimeout(resolve, 150));
      return 'legacy reply';
    }
  };
  win.window = win;
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/focus-chat.js'), 'utf8'), context, { filename: 'js/focus-chat.js' });
  const native = await win.ninoFocusChat.chatTurn('ทดสอบสตรีม');
  assert.strictEqual(native.reply, 'สวัสดีครับ', 'focus-chat returns the validated final answer');
  assert(snapshots.some(s => s.status === 'provisional' && s.reply.length > 0), 'bubble displays provisional chunks with an explicit provisional state');
  assert(snapshots.some(s => s.status === 'validated' && s.reply === 'สวัสดีครับ'), 'bubble replaces preview with validated canonical answer');
  assert(!snapshots.some(s => s.reply === 'สวัสดีครับสวัสดีครับ'), 'legacy onChunk does not duplicate the streamed final');
  mode = 'legacy'; snapshots.length = 0;
  const legacy = await win.ninoFocusChat.chatTurn('ทดสอบ callback เดิม');
  assert.strictEqual(legacy.reply, 'legacy reply', 'legacy one-shot onChunk remains compatible');
  assert(snapshots.some(s => s.reply === 'legacy reply'), 'legacy callback still updates the bubble');
  mode = 'roster'; snapshots.length = 0;
  win.ninoRoster = {
    hasRoute: () => true,
    generate: async function (role, options) {
      const id = 'roster-native';
      options.onStreamEvent(ev(id, 1, 'answer.start', { source: 'local-native', mode: 'provisional' }));
      options.onStreamEvent(ev(id, 2, 'answer.chunk', { text: 'ผ่านทาง' }));
      await new Promise(resolve => setTimeout(resolve, 150));
      options.onStreamEvent(ev(id, 3, 'answer.replace', { text: 'ผ่านทาง roster', reason: 'validated-final' }));
      await new Promise(resolve => setTimeout(resolve, 150));
      options.onStreamEvent(ev(id, 4, 'answer.complete', { finishReason: 'stop' }));
      options.onChunk('ผ่านทาง roster');
      return { text: 'ผ่านทาง roster' };
    }
  };
  context.ninoRoster = win.ninoRoster;
  const roster = await win.ninoFocusChat.chatTurn('ทดสอบ roster route');
  assert.strictEqual(roster.reply, 'ผ่านทาง roster', 'roster route returns the validated native answer');
  assert(snapshots.some(s => s.status === 'provisional'), 'roster route forwards provisional events to the bubble');
  assert(snapshots.some(s => s.status === 'validated' && s.reply === 'ผ่านทาง roster'), 'roster route forwards validated replacement');
  assert(!snapshots.some(s => s.reply === 'ผ่านทาง rosterผ่านทาง roster'), 'roster native onChunk does not duplicate stream replacement');
}
testFocusChat().then(() => console.log('answer-stream: consumer and focus-chat integration passed'))
  .catch(error => { console.error(error && error.stack || error); process.exitCode = 1; });
