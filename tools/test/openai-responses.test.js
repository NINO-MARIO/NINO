'use strict';
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const ROOT = path.resolve(__dirname, '../..');
const store = new Map();
const calls = [];
const localStorage = {
  getItem: k => store.has(k) ? store.get(k) : null,
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k)
};
const response = (payload, status = 200) => ({
  ok: status >= 200 && status < 300, status,
  json: async () => payload,
  body: null
});
const ctx = {
  window: {
    addEventListener() {},
    ninoNative: { keyVault: true, bridgeLevel: 9 },
    ninoFetch: async (url, options) => {
      calls.push({ url, options });
      return response({ output_text: 'OK', usage: { output_tokens: 1 } });
    }
  },
  localStorage, URL, Promise, JSON, Math, Set, Map, Array, Object, Number, String, Error,
  TextDecoder, performance: { now: () => 100 },
  setStatus() {}, updateModelBadge() {}, cleanResponse: s => String(s || '').trim(),
  _lastFinishReason: null, DEFAULT_CFG: null
};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/config.js'), 'utf8'), ctx);
ctx.DEFAULT_CFG = vm.runInContext('DEFAULT_CFG', ctx);
ctx.cleanResponse = s => String(s || '').trim();
vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/openai-responses.js'), 'utf8'), ctx);
let pass = 0, fail = 0;
function check(name, ok) { if (ok) pass++; else { fail++; console.error('FAIL ' + name); } }
(async () => {
  check('Responses output_text extraction', vm.runInContext("openaiResponseText({output_text:'OK'})", ctx) === 'OK');
  check('OpenAI readiness requires native vault placeholder', vm.runInContext("openaiReady({openaiApiKey:'••••(ตู้นิรภัย)'})", ctx));
  const valid = vm.runInContext("validateProviderEndpoint('openaiBaseUrl','https://api.openai.com/v1')", ctx);
  check('exact OpenAI endpoint accepted', valid.ok && valid.url === 'https://api.openai.com/v1');
  const denied = vm.runInContext("validateProviderEndpoint('openaiBaseUrl','https://api.openai.com.attacker.example/v1')", ctx);
  check('lookalike host rejected', !denied.ok);
  const cfg = {
    provider: 'openai', openaiApiKey: '••••(ตู้นิรภัย)',
    openaiBaseUrl: 'https://api.openai.com/v1', openaiModel: 'test-model'
  };
  ctx.getCfg = () => cfg;
  ctx.KEY_PH = '••••(ตู้นิรภัย)';
  ctx.setStatus = () => {};
  ctx.updateModelBadge = () => {};
  ctx.onTokenUsage = () => {};
  const result = await vm.runInContext("testOpenAI()", ctx).catch(() => ({ok:false}));
  check('testOpenAI uses a vaulted request', result.ok && calls.length === 1 &&
    calls[0].url === 'https://api.openai.com/v1/responses' &&
    calls[0].options.authVault === 'openai_key' &&
    !calls[0].options.authHeader && !calls[0].options.authQuery);
  check('request does not contain Authorization header', !Object.keys(calls[0]?.options.headers || {}).some(k => /^authorization$/i.test(k)));
  const rawKeyDenied = await vm.runInContext("keyedFetch('https://api.openai.com/v1/responses', {}, 'RAW-SECRET', {vault:'openai_key',bearer:true}).then(()=>false,()=>true)", ctx);
  check('raw OpenAI credential is rejected by JS transport', rawKeyDenied);
  const sseText = [
    { type: 'response.output_text.delta', delta: 'Hello' },
    { type: 'response.output_text.delta', delta: ' world' },
    { type: 'response.completed', response: { usage: { output_tokens: 3 } } }
  ].map(event => 'data: ' + JSON.stringify(event) + '\n\n').join('');
  const sseBytes = new TextEncoder().encode(sseText);
  const streamFrames = [sseBytes.slice(0, 13), sseBytes.slice(13, 57), sseBytes.slice(57)];
  let frameIndex = 0;
  ctx.window.__openaiChunks = [];
  ctx.window.__openaiUsage = null;
  ctx.window.ninoFetch = async (url, options) => {
    calls.push({ url, options });
    return {
      ok: true,
      status: 200,
      body: {
        getReader: () => ({
          read: async () => frameIndex < streamFrames.length
            ? { done: false, value: streamFrames[frameIndex++] }
            : { done: true, value: undefined }
        })
      }
    };
  };
  const streamed = await vm.runInContext(
    "openaiGenerate({ contents: [{role:'user',parts:[{text:'hello'}]}], onChunk: chunk => window.__openaiChunks.push(chunk), onTokenUsage: (count, limit) => window.__openaiUsage = [count, limit] })",
    ctx
  );
  const streamCall = calls[calls.length - 1];
  check('Responses SSE parses fragmented frames and emits safe deltas',
    streamed === 'Hello world' && ctx.window.__openaiChunks.join('') === 'Hello world');
  check('Responses SSE reports usage and routes only through Native Vault',
    ctx.window.__openaiUsage?.[0] === 3 &&
    streamCall.url === 'https://api.openai.com/v1/responses' &&
    streamCall.options.authVault === 'openai_key' &&
    JSON.parse(streamCall.options.body).stream === true);
  const otherOpenAiPathDenied = await vm.runInContext("keyedFetch('https://api.openai.com/v1/models', {}, KEY_PH, {vault:'openai_key',bearer:true}).then(()=>false,()=>true)", ctx);
  check('OpenAI vault rejects non-Responses API paths', otherOpenAiPathDenied);
  const traversalPathDenied = await vm.runInContext("keyedFetch('https://api.openai.com/v1/responses/../keys', {}, KEY_PH, {vault:'openai_key',bearer:true}).then(()=>false,()=>true)", ctx);
  check('OpenAI vault rejects path traversal outside Responses endpoint', traversalPathDenied);
  console.log('openai-responses-test: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(error => { console.error(error); process.exit(1); });
