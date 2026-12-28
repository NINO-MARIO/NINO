import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const path = process.argv[2];
assert.ok(path, 'usage: node mim-blood-wasm.test.mjs path/to/mim_blood.wasm');
const bytes = readFileSync(path);
assert.ok(WebAssembly.validate(bytes), 'Blood output is not valid WebAssembly');

const module = await WebAssembly.compile(bytes);
assert.deepEqual(WebAssembly.Module.imports(module), [], 'MiM Blood module must not import host capabilities');
const instance = await WebAssembly.instantiate(module, {});
const ex = instance.exports;
assert.ok(ex.memory instanceof WebAssembly.Memory, 'Blood module must export memory');
assert.equal(typeof ex.blood_alloc, 'function', 'Blood allocator export is missing');
assert.equal(typeof ex.blood_free, 'function', 'Blood deallocator export is missing');
assert.equal(typeof ex.nino_mim_math_candidate, 'function', 'MiM classifier export is missing');

function candidate(text) {
  const input = Buffer.from(text, 'utf8');
  if (!input.length || input.length > 256) return false;
  const ptr = Number(ex.blood_alloc(input.length, 16)) >>> 0;
  assert.ok(ptr > 0, 'Blood allocator returned a null pointer');
  try {
    new Uint8Array(ex.memory.buffer, ptr, input.length).set(input);
    return (Number(ex.nino_mim_math_candidate(ptr, input.length)) >>> 0) === 1;
  } finally {
    ex.blood_free(ptr, input.length);
  }
}

for (const value of ['12 + 3', '-1.5 * 2', '3/4', '8x9', '5 - -2', '1+2=?']) {
  assert.equal(candidate(value), true, `expected arithmetic candidate: ${value}`);
}
for (const value of ['', '1+', 'a+2', '1 + 2 + 3', '1..2 + 3', '1 + 2xyz', '1 +', '+1+2']) {
  assert.equal(candidate(value), false, `expected non-candidate: ${value}`);
}
assert.equal(candidate('1'.repeat(257)), false, 'oversized input must be rejected');
console.log('MiM Blood WASM ABI and arithmetic preflight: PASS');
