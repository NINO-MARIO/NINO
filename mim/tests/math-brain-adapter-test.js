// NINO | deterministic Math Brain adapter contract tests
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.resolve(__dirname, '..', '..');

const ctx = {
  console, Date, setTimeout, clearTimeout, Promise, Map, Set,
  Object, Array, Number, String, TypeError, Error, Math, RegExp
};
ctx.globalThis = ctx;
vm.createContext(ctx);

for (const file of [
  'mim/engine/00-core.js',
  'mim/engine/02-brain-registry.js',
  'mim/engine/10-text.js',
  'mim/engine/53-skills.js',
  'mim/engine/63-adapters.js'
]) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), ctx, { filename: file });
}

async function main() {
  const R = ctx.NINO.BrainRegistry;
  const meta = R.get('math.calculate');
  assert.ok(meta, 'Math Brain adapter registers when the deterministic Skills parser is loaded');
  assert.strictEqual(meta.kind, 'deterministic');
  assert.strictEqual(meta.privacy, 'local-only');
  assert.deepStrictEqual(Array.from(meta.capabilities), ['math.calculate']);
  assert.strictEqual(meta.run, undefined, 'public Registry metadata must not expose implementation');

  const request = expression => ({
    requestId: 'math-contract',
    task: 'math.calculate',
    input: { expression },
    policy: { network: 'local-only' }
  });

  const sum = await R.invoke('math.calculate', request('12 + 3'));
  assert.strictEqual(sum.status, 'ok');
  assert.strictEqual(sum.value.result, 15);
  assert.strictEqual(sum.confidence, 1);
  assert.strictEqual(sum.evidence[0].sourceId, 'mim/engine/53-skills.js');

  const product = R.invokeSync('math.calculate', request('7 × 6'));
  assert.strictEqual(product.status, 'ok', 'Thinker synchronous path can call the same parser');
  assert.strictEqual(product.value.result, 42);

  const division = await R.invoke('math.calculate', request('9 / 3'));
  assert.strictEqual(division.status, 'ok');
  assert.strictEqual(division.value.result, 3);

  const zero = await R.invoke('math.calculate', request('5 / 0'));
  assert.strictEqual(zero.status, 'error');
  assert.strictEqual(zero.errorCode, 'DIVIDE_BY_ZERO');

  const tooLargeOperand = await R.invoke('math.calculate', request('1000000000001 + 1'));
  assert.strictEqual(tooLargeOperand.status, 'error');
  assert.strictEqual(tooLargeOperand.errorCode, 'NUMBER_OUT_OF_RANGE');

  const tooLargeResult = await R.invoke('math.calculate', request('1000000000000 × 1000000000000'));
  assert.strictEqual(tooLargeResult.status, 'error');
  assert.strictEqual(tooLargeResult.errorCode, 'RESULT_OUT_OF_RANGE');

  const unsupported = await R.invoke('math.calculate', request('sqrt(9)'));
  assert.strictEqual(unsupported.status, 'abstain');
  assert.strictEqual(unsupported.value, null);

  const invalidType = await R.invoke('math.calculate', {
    requestId: 'math-invalid-type', task: 'math.calculate', input: { expression: 42 }
  });
  assert.strictEqual(invalidType.status, 'error');
  assert.strictEqual(invalidType.errorCode, 'INVALID_MATH_INPUT');

  const oversized = await R.invoke('math.calculate', request('1+'.repeat(129)));
  assert.strictEqual(oversized.status, 'error');
  assert.strictEqual(oversized.errorCode, 'INVALID_MATH_INPUT');

  const malformedSync = R.invokeSync('math.calculate', request('sqrt(9)'));
  assert.strictEqual(malformedSync.status, 'abstain');

  console.log('Math Brain adapter: arithmetic, sync path, provenance, bounds, divide-by-zero, and abstention passed.');
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
