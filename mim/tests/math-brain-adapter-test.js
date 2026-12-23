// NINO | deterministic Math Brain adapter tests (offline, isolated VM)
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.resolve(__dirname, '..', '..');
const ctx = { console, Date, setTimeout, clearTimeout, Promise, Map, Set, Object, Array, Number, String, TypeError, Error, Math };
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

const N = ctx.NINO;
const Registry = N.BrainRegistry;
const descriptor = Registry.get('math.calculate');
assert.ok(descriptor, 'Math Brain registers when the existing Skills parser is loaded');
assert.strictEqual(descriptor.kind, 'deterministic');
assert.strictEqual(descriptor.privacy, 'local-only');
assert.deepStrictEqual(Array.from(descriptor.capabilities), ['math.calculate']);

function request(expression, requestId) {
  return {
    requestId: requestId || 'math-test',
    task: 'math.calculate',
    input: { expression },
    policy: { network: 'local-only' }
  };
}

async function main() {
  const cases = [
    ['addition', '2 บวก 3 เท่ากับเท่าไร', 5],
    ['subtraction', '10 ลบ 4', 6],
    ['multiplication symbol', '6*7=', 42],
    ['division decimal', '7 หาร 2', 3.5],
    ['negative operands', '-5+2', -3],
    ['decimal operands', '1.25+2.5', 3.75]
  ];
  for (const [name, expression, expected] of cases) {
    const result = await Registry.invoke('math.calculate', request(expression, name));
    assert.strictEqual(result.status, 'ok', name + ' should succeed');
    assert.strictEqual(result.value.result, expected, name + ' result');
    assert.ok(result.evidence.some(x => x.sourceId === 'mim/engine/53-skills.js'));
  }

  const sync = Registry.invokeSync('math.calculate', request('8*8', 'math-sync'));
  assert.strictEqual(sync.status, 'ok', 'explicit synchronous adapter path works');
  assert.strictEqual(sync.value.result, 64);

  const divideByZero = await Registry.invoke('math.calculate', request('5/0', 'math-zero'));
  assert.strictEqual(divideByZero.status, 'error');
  assert.strictEqual(divideByZero.errorCode, 'DIVIDE_BY_ZERO');

  const outOfRange = await Registry.invoke('math.calculate', request('9999999999999+1', 'math-range'));
  assert.strictEqual(outOfRange.status, 'error');
  assert.strictEqual(outOfRange.errorCode, 'NUMBER_OUT_OF_RANGE');

  const malformed = await Registry.invoke('math.calculate', request('2+(', 'math-malformed'));
  assert.strictEqual(malformed.status, 'abstain', 'unsupported syntax abstains instead of guessing');

  const oversized = await Registry.invoke('math.calculate', request('1+'.repeat(130) + '1', 'math-long'));
  assert.strictEqual(oversized.status, 'error');
  assert.strictEqual(oversized.errorCode, 'INVALID_MATH_INPUT');

  const invalidType = await Registry.invoke('math.calculate', {
    requestId: 'math-type', task: 'math.calculate', input: { expression: 123 }
  });
  assert.strictEqual(invalidType.status, 'error');
  assert.strictEqual(invalidType.errorCode, 'INVALID_MATH_INPUT');

  console.log('Math Brain adapter: 6 arithmetic cases, sync path, divide-by-zero, range, abstention, and input bounds passed.');
}
main().catch(error => { console.error(error); process.exit(1); });
