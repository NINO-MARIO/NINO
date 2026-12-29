// MiM | ตรวจเส้นทางโหลดโมดูลจริงจาก chat.html และรายการ precache ของ Service Worker
// Run: node mim/tests/loader-order-test.js
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { spawnSync } = require('child_process');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..', '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const html = read('chat.html');
const sw = read('service-worker.js');
const mimRuntime = read('mim/mim.js');

const bloodBuild = read('tools/ci/build-mim-blood.sh');
const mimBuild = read('tools/ci/build-mim.sh');
const webPrepare = read('tools/ci/prepare-web.sh');
assert.ok(bloodBuild.includes('"$BLOOD_BIN" build mim.blood.main -o "$OUT" --emit cdylib --target wasm32-unknown-unknown'),
  'Blood builder emits the pinned WASM target with the pinned compiler');
assert.ok(bloodBuild.includes('node "$REPO/tools/test/mim-blood-wasm.test.mjs" "$OUT"'),
  'Blood build runs its ABI and arithmetic regression against the compiled WASM');
assert.ok(mimBuild.includes('tools/ci/build-mim-blood.sh') && webPrepare.includes('tools/ci/build-mim.sh'),
  'the normal web/APK preparation path includes Blood compilation and its regression');


const classifierContext = {
  NINO: { BloodCore: { isAsciiMathCandidate: value => value === '7/2' } }
};
vm.runInNewContext(read('mim/engine/71-task-classifier.js'), classifierContext, {
  filename: 'mim/engine/71-task-classifier.js'
});
const TaskClassifier = classifierContext.NINO.TaskClassifier;
assert.strictEqual(TaskClassifier.classify('ช่วยคำนวณ 12 × 3 เท่าไหร่').task, 'math.calculate',
  'Thai arithmetic keeps the JavaScript classifier path');
assert.strictEqual(TaskClassifier.classify('7/2').task, 'math.calculate',
  'Blood may provide a positive ASCII arithmetic preflight hint');
const factual = TaskClassifier.classify('ข่าวนี้จริงไหม');
assert.strictEqual(factual.kind, 'evidence_required', 'factual yes/no questions require evidence');
assert.deepStrictEqual(JSON.parse(JSON.stringify(factual.input.evidence)), [],
  'an evidence-required route must not invent evidence');
assert.strictEqual(TaskClassifier.classify('คุณเป็น AI ใช่ไหม').kind, 'chat',
  'generic yes/no chat remains ordinary chat');
assert.strictEqual(TaskClassifier.classify('ฉันชอบเลข 12 และ 3').kind, 'chat',
  'ambiguous numbers must not trigger specialist routing');

const warmupAt = mimRuntime.indexOf('function warmRustCore()');
const bootAt = mimRuntime.indexOf('function boot() {');
const retryGuardAt = mimRuntime.indexOf('if (state.booted) return Promise.resolve(true);', bootAt);
const warmupCallAt = mimRuntime.indexOf('warmRustCore();', bootAt);
assert.ok(warmupAt >= 0 && bootAt > warmupAt, 'MiM has a shared Rust warmup function');
assert.ok(warmupCallAt >= bootAt && retryGuardAt > warmupCallAt, 'Rust warmup runs even when MiM engine is already booted');
assert.ok(mimRuntime.includes('state.rustReady = !!runtime;'), 'Rust is marked ready only after a runtime loads successfully');
assert.ok(mimRuntime.includes('loader.load()'), 'MiM uses the local Rust loader without blocking engine boot');
const loaderSource = read('mim/rust-core-loader.js');
assert.ok(loaderSource.includes('nino-retry=') && loaderSource.includes('retry += 1;'), 'failed module imports use a fresh URL on retry');
assert.ok(sw.includes("path.indexOf('/mim/rust-core/')>=0") && sw.includes('ignoreSearch:true'), 'query-busted Rust modules resolve to the same offline precache entry');
assert.ok(sw.includes("path.indexOf('/mim/blood-core/')>=0"), 'Blood module paths share the local WASM cache policy');
assert.ok(sw.includes("'./mim/blood-core/mim_blood.wasm'"), 'Blood WASM is included in the offline base cache');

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
before('mim/rust-core-loader.js', 'mim/blood-core-loader.js');
before('mim/blood-core-loader.js', 'mim/engine/71-task-classifier.js');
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
before('mim/engine/73-atomic.js', 'mim/engine/73-language-brain-bridge.js');
before('js/local-llm.js', 'mim/engine/73-language-brain-bridge.js');
before('mim/engine/73-language-brain-bridge.js', 'mim/engine/74-experimental-body.js');
before('mim/engine/73-language-brain-bridge.js', 'mim/engine/74-specialist-chat-bridge.js');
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
assert.ok(swAssets.has('mim/engine/73-language-brain-bridge.js'), 'local Language Brain is in the chat script asset set');

// The large model weights are intentionally lazy-loaded by MiM on first open, not at app startup.
for (const file of [
  'mim/charlm-weights.js', 'mim/clustlm-weights.js', 'mim/ngramlm-weights.js',
  'mim/transformer-weights.js', 'mim/transformer-big-weights.js'
]) assert.ok(fs.existsSync(path.join(ROOT, file)), 'lazy model-weight file missing: ' + file);

console.log('MiM loader order: ' + engineFiles.length + ' engine modules referenced; script paths and critical dependency order passed.');
async function verifyMiMWarmupRetry() {
  const match = mimRuntime.match(/function warmRustCore\(\) \{[\s\S]*?\n  \}/);
  assert.ok(match, 'MiM warm-up function can be extracted for behavioral testing');
  let calls = 0;
  const runtime = { version: 'test-runtime' };
  const state = { rustReady: false, rustPromise: null };
  const context = {
    state,
    E: () => ({ RustCoreLoader: {
      load: () => Promise.resolve(++calls === 1 ? null : runtime)
    } })
  };
  const warmRustCore = vm.runInNewContext('(' + match[0] + ')', context);
  assert.strictEqual(await warmRustCore(), null, 'first warm-up failure remains optional');
  assert.strictEqual(state.rustReady, false, 'failed warm-up must not mark Rust ready');
  assert.strictEqual(state.rustPromise, null, 'failed warm-up releases the shared promise');
  assert.strictEqual(await warmRustCore(), runtime, 'next warm-up retries and recovers');
  assert.strictEqual(state.rustReady, true, 'only a loaded runtime marks Rust ready');
  assert.strictEqual(await warmRustCore(), true, 'subsequent calls reuse the ready state');
  assert.strictEqual(calls, 2, 'warm-up performs one retry, not repeated loads after success');
}
async function verifyRustServiceWorkerRetryCache() {
  const match = sw.match(/^function gameLookup\(req\)\{[^\n]*\}/m);
  assert.ok(match, 'Service Worker cache lookup helper exists');
  const gameLookup = vm.runInNewContext('(' + match[0] + ')', { URL });
  const lookup = gameLookup({ url: 'https://nino.invalid/mim/rust-core/mim_rust.mjs?nino-retry=1' });
  assert.ok(lookup && lookup.ignoreSearch === true, 'retry URL resolves to the precached Rust module');
  assert.strictEqual(gameLookup({ url: 'https://nino.invalid/js/app.js' }), undefined,
    'unrelated assets keep their normal cache matching behavior');
}
async function verifyRustLoaderRetry() {
  const tempRoot = fs.mkdtempSync(path.join(require('os').tmpdir(), 'nino-rust-loader-'));
  const loaderPath = path.join(tempRoot, 'rust-core-loader.js');
  const wasmDir = path.join(tempRoot, 'mim', 'rust-core');
  fs.writeFileSync(loaderPath, read('mim/rust-core-loader.js'));
  const previousNino = globalThis.NINO;
  try {
    globalThis.NINO = {};
    delete require.cache[loaderPath];
    require(loaderPath);
    const loader = globalThis.NINO.RustCoreLoader;
    assert.ok(loader && typeof loader.load === 'function', 'Rust loader API is available');
    assert.strictEqual(await loader.load(), null, 'missing WASM module should use the optional fallback');

    fs.mkdirSync(wasmDir, { recursive: true });
    fs.writeFileSync(path.join(wasmDir, 'mim_rust.mjs'),
      'export default async function init() {}\nexport class RustLexicon {}\n');
    const runtime = await loader.load();
    assert.ok(runtime && runtime.version === '0.1.0', 'a later load retries after the missing module is restored');
    assert.ok(runtime.createLexicon() instanceof Object, 'successful retry exposes a usable Rust lexicon factory');
    assert.strictEqual(await loader.load(), runtime, 'successful runtime is cached');
  } finally {
    if (previousNino === undefined) delete globalThis.NINO;
    else globalThis.NINO = previousNino;
    delete require.cache[loaderPath];
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
}
async function verifySpecialistChatBridge() {
  const result = spawnSync(process.execPath, [path.join(__dirname, 'language-brain-bridge-test.js')], { encoding: 'utf8' });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  assert.strictEqual(result.status, 0, 'local Language Brain and specialist bridge regression test must pass');
}
async function verifyResearchWorkspace() {
  const result = spawnSync('python3', ['-I', '-B', path.join(ROOT, 'research/llm/test_workspace.py')], { cwd: ROOT, encoding: 'utf8' });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  assert.strictEqual(result.status, 0, 'local training workspace integrity tests must pass');
}
Promise.all([verifyRustLoaderRetry(), verifyMiMWarmupRetry(), verifyRustServiceWorkerRetryCache(), verifySpecialistChatBridge(), verifyResearchWorkspace()]).then(
  () => console.log('MiM Rust retry and local Language Brain: loader recovery, warm-up, offline cache, and specialist routing passed.'),
  error => { console.error(error); process.exitCode = 1; }
);

