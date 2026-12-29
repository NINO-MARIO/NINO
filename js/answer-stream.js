(function (root) {
  'use strict';
  var MAX_EVENT_CHARS = 8192;
  var MAX_TOTAL_CHARS = 262144;
  var TYPES = ['answer.start', 'answer.chunk', 'answer.replace', 'answer.complete', 'answer.error', 'answer.cancelled'];
  function segments(value) {
    if (typeof Intl !== 'undefined' && Intl.Segmenter) {
      try { return Array.from(new Intl.Segmenter('th', { granularity: 'grapheme' }).segment(value), function (item) { return item.segment; }); }
      catch (_) { /* fallback */ }
    }
    var out = [];
    Array.from(value).forEach(function (part) {
      if (out.length && /[\u0E31-\u0E3A\u0E47-\u0E4E\u0300-\u036F\uFE00-\uFE0F]/.test(part)) out[out.length - 1] += part;
      else out.push(part);
    });
    return out;
  }
  function createConsumer(onUpdate) {
    var requestId = null, lastSeq = 0, state = 'idle', text = '', carry = '', committed = false, closed = false;
    function snapshot() { return { requestId: requestId, seq: lastSeq, state: state, text: text, committed: committed, closed: closed }; }
    function notify() { if (typeof onUpdate === 'function') { try { onUpdate(snapshot()); } catch (_) { /* isolate renderer */ } } }
    function invalidate() { state = 'invalid'; text = ''; carry = ''; closed = true; notify(); return false; }
    function appendGraphemes(chunk) {
      var parts = segments(carry + chunk);
      if (!parts.length) return;
      carry = parts.pop();
      text += parts.join('');
    }
    function accept(event) {
      if (closed || !event || typeof event !== 'object' || Array.isArray(event)) return false;
      if (typeof event.requestId !== 'string' || !event.requestId || event.requestId.length > 128 ||
          !Number.isSafeInteger(event.seq) || event.seq < 1 || TYPES.indexOf(event.type) < 0 ||
          !event.payload || typeof event.payload !== 'object' || Array.isArray(event.payload)) return invalidate();
      if (state === 'idle') {
        if (event.type !== 'answer.start' || event.seq !== 1 ||
            !['local-native', 'local-wllama'].includes(event.payload.source) || event.payload.mode !== 'provisional') return invalidate();
        requestId = event.requestId; lastSeq = 1; state = 'provisional'; notify(); return true;
      }
      if (event.requestId !== requestId) return false;
      if (event.seq <= lastSeq) return false;
      if (event.seq !== lastSeq + 1) return invalidate();
      if (event.type === 'answer.start') return invalidate();
      if (event.type === 'answer.chunk') {
        if (committed || typeof event.payload.text !== 'string' || event.payload.text.length > MAX_EVENT_CHARS ||
            text.length + carry.length + event.payload.text.length > MAX_TOTAL_CHARS) return invalidate();
        appendGraphemes(event.payload.text); state = 'provisional';
      } else if (event.type === 'answer.replace') {
        if (committed || event.payload.reason !== 'validated-final' || typeof event.payload.text !== 'string' ||
            event.payload.text.length > MAX_TOTAL_CHARS) return invalidate();
        text = event.payload.text; carry = ''; committed = true; state = 'validated';
      } else if (event.type === 'answer.complete') {
        if (!committed || carry) return invalidate();
        state = 'complete'; closed = true;
      } else if (event.type === 'answer.error' || event.type === 'answer.cancelled') {
        text = ''; carry = ''; state = event.type === 'answer.error' ? 'error' : 'cancelled'; closed = true;
      } else return invalidate();
      lastSeq = event.seq; notify(); return true;
    }
    return { accept: accept, snapshot: snapshot };
  }
  root.NINOAnswerStream = { createConsumer: createConsumer, maxEventChars: MAX_EVENT_CHARS, maxTotalChars: MAX_TOTAL_CHARS };
})(typeof window !== 'undefined' ? window : this);
