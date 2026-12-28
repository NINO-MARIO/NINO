// MiM | ตรวจเส้นทางโหลดโมดูลจริงจาก chat.html และรายการ precache ของ Service Worker
// Run: node mim/tests/loader-order-test.js
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.resolve(__dirname, '..', '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const html = read('chat.html');
const sw = read('service-worker.js');
const mimRuntime = read('mim/mim.js');
assert.ok(mimRuntime.includes('state.rustReady = true;') && mimRuntime.includes('loader.load()'), 'MiM starts the local Rust loader during first open');
assert.ok(!mimRuntime.includes('return state.rustPromise;'), 'MiM boot must not block on optional Rust WASM initialization');

const srcs = [...html.matchAll(/<script[^>]+src=["']([^"']+)["']/gi)]
  .map(m => m[1])
  .filter(src => !/^(https?:)?\/\//i.test(src))
  .map(src => src.replace(/^\.\//, ''));
const index = new Map();
srcs.forEach((src, i) => {
  assert.ok(!index.has(src), 'script appears more than once: ' + src);
  index.set(src, i);
  assert.ok(fs.existsSync(path.join(ROOT, src)), 'script path does not exist: ' + src);
});

const engineDir = path.join(ROOT, 'mim', 'engine');
const engineFiles = fs.readdirSync(engineDir)
  .filter(name => name.endsWith('.js'))
  .map(name => 'mim/engine/' + name);
const missing = engineFiles.filter(file => !index.has(file));
assert.deepStrictEqual(missing, [], 'every engine module must be referenced by chat.html');

const at = file => {
  assert.ok(index.has(file), 'required script missing: ' + file);
  return index.get(file);
};
const before = (a, b) => assert.ok(at(a) < at(b), a + ' must load before ' + b);

before('mim/engine/00-core.js', 'mim/engine/02-brain-registry.js');
before('mim/engine/00-core.js', 'mim/rust-core-loader.js');
before('mim/rust-core-loader.js', 'mim/engine/35-lexicon.js');
before('mim/engine/02-brain-registry.js', 'mim/engine/10-text.js');
before('mim/engine/10-text.js', 'mim/engine/20-store.js');
before('mim/engine/20-store.js', 'mim/engine/30-retrieval.js');
before('mim/engine/30-retrieval.js', 'mim/engine/37-thinker.js');
before('mim/engine/40-language.js', 'mim/engine/37-thinker.js');
before('mim/engine/59-brain-stats.js', 'mim/engine/60-brain-policy.js');
before('mim/engine/60-brain-policy.js', 'mim/engine/61-spiking.js');
before('mim/engine/61-spiking.js', 'mim/engine/63-adapters.js');
before('mim/engine/53-skills.js', 'mim/engine/63-adapters.js');
before('mim/engine/57-primary.js', 'mim/engine/63-adapters.js');
before('mim/engine/58-suggest.js', 'mim/engine/63-adapters.js');
before('mim/engine/63-adapters.js', 'mim/engine/64-brain-router.js');
before('mim/engine/64-brain-router.js', 'mim/engine/65-model-room.js');
before('mim/engine/65-model-room.js', 'mim/engine/66-multi-brain-pipeline.js');
before('mim/engine/66-multi-brain-pipeline.js', 'mim/engine/67-tool-brain.js');
before('mim/engine/67-tool-brain.js', 'mim/engine/68-primary-fallback.js');
before('mim/engine/68-primary-fallback.js', 'mim/engine/69-web-unit.js');
before('mim/engine/69-web-unit.js', 'mim/engine/70-yes-no-brain.js');
before('mim/engine/69-web-unit.js', 'mim/engine/74-experimental-body.js');
before('mim/engine/74-experimental-body.js', 'mim/engine/74-specialist-chat-bridge.js');
before('mim/engine/70-yes-no-brain.js', 'mim/engine/71-task-classifier.js');
before('mim/engine/71-task-classifier.js', 'mim/engine/72-specialist-dispatcher.js');
before('mim/engine/50-chat.js', 'mim/engine/74-specialist-chat-bridge.js');
before('mim/engine/72-specialist-dispatcher.js', 'mim/engine/74-specialist-chat-bridge.js');
before('mim/engine/73-atomic.js', 'mim/engine/74-specialist-chat-bridge.js');
before('mim/engine/74-specialist-chat-bridge.js', 'mim/mim.js');
before('mim/engine/50-chat.js', 'mim/mim.js');
before('mim/mim.js', 'app.js');

// Service Worker discovers script assets from both HTML pages using this same src pattern.
assert.ok(sw.includes('const re = /<script[^>]+src='), 'service worker must keep script-src discovery');
const swAssets = new Set(srcs);
assert.ok(swAssets.has('mim/engine/00-core.js'), 'core module is in the chat script asset set');
assert.ok(swAssets.has('mim/engine/61-spiking.js'), 'Spiking module is in the chat script asset set');
assert.ok(swAssets.has('mim/engine/63-adapters.js'), 'Registry adapters are in the chat script asset set');
assert.ok(swAssets.has('mim/engine/64-brain-router.js'), 'Brain Router is in the chat script asset set');
assert.ok(swAssets.has('mim/engine/65-model-room.js'), 'Model Room is in the chat script asset set');
assert.ok(swAssets.has('mim/engine/66-multi-brain-pipeline.js'), 'Multi-Brain Pipeline is in the chat script asset set');
assert.ok(swAssets.has('mim/engine/67-tool-brain.js'), 'Tool Brain is in the chat script asset set');
assert.ok(swAssets.has('mim/engine/68-primary-fallback.js'), 'Primary Fallback is in the chat script asset set');
assert.ok(swAssets.has('mim/engine/69-web-unit.js'), 'Web Unit is in the chat script asset set');
assert.ok(swAssets.has('mim/engine/74-experimental-body.js'), 'Experimental Body is in the chat script asset set');
assert.ok(swAssets.has('mim/engine/70-yes-no-brain.js'), 'YES/NO Brain is in the chat script asset set');
assert.ok(swAssets.has('mim/engine/71-task-classifier.js'), 'Task Classifier is in the chat script asset set');
assert.ok(swAssets.has('mim/engine/72-specialist-dispatcher.js'), 'Specialist Dispatcher is in the chat script asset set');

// The large model weights are intentionally lazy-loaded by MiM on first open, not at app startup.
for (const file of [
  'mim/charlm-weights.js', 'mim/clustlm-weights.js', 'mim/ngramlm-weights.js',
  'mim/transformer-weights.js', 'mim/transformer-big-weights.js'
]) assert.ok(fs.existsSync(path.join(ROOT, file)), 'lazy model-weight file missing: ' + file);

console.log('MiM loader order: ' + engineFiles.length + ' engine modules referenced; script paths and critical dependency order passed.');
