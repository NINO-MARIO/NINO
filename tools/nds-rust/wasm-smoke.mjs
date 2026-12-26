import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';

const [modulePath] = process.argv.slice(2);
assert(modulePath, 'usage: node wasm-smoke.mjs NODE_MODULE');
const require = createRequire(import.meta.url);
const { NdsCore } = require(path.resolve(modulePath));
assert.equal(typeof NdsCore, 'function', 'Node WASM binding must export NdsCore');

function makeBootableTestNds() {
  const rom = new Uint8Array(0x10000);
  const view = new DataView(rom.buffer);
  rom.set(new TextEncoder().encode('DSEMU TEST  '), 0);
  rom.set(new TextEncoder().encode('####'), 12);
  const words = [
    [0x20, 0x8000], [0x24, 0x02000000], [0x28, 0x02000000], [0x2c, 0x1000],
    [0x30, 0x6000], [0x34, 0x02380000], [0x38, 0x02380000], [0x3c, 0x0800]
  ];
  for (const [offset, value] of words) view.setUint32(offset, value, true);
  const arm9 = [0xE3A00404, 0xE3A01801, 0xE5801000, 0xE3A02405, 0xE3A03E3E, 0xE1C230B0, 0xEAFFFFFE];
  const arm7 = [0xE3A00404, 0xE3A01C05, 0xE2800F60, 0xE1C010B0, 0xEAFFFFFE];
  arm9.forEach((word, i) => view.setUint32(0x8000 + i * 4, word, true));
  arm7.forEach((word, i) => view.setUint32(0x6000 + i * 4, word, true));
  return rom;
}

const core = new NdsCore();
const rom = makeBootableTestNds();
const loaded = core.loadRom(rom);
assert.equal(loaded.ok, true, loaded.msg || 'Rust core rejected the synthetic homebrew test cartridge');
core.setKeys(1 << 0);
core.setTouch(128, 96, true);
for (let frame = 0; frame < 2; frame++) core.runFrame();
const pixels = core.framebuffer();
assert.equal(pixels.length, 256 * 384 * 4, 'expected two stacked 256x192 RGBA screens');
const greenPixel = (100 * 256 + 100) * 4;
assert.equal(pixels[greenPixel], 0, 'top screen red channel');
assert.equal(pixels[greenPixel + 1], 0xfb, 'top screen green channel');
assert.equal(pixels[greenPixel + 2], 0, 'top screen blue channel');
assert.equal(pixels[greenPixel + 3], 0xff, 'top screen alpha channel');
const save = core.saveData();
assert.equal(core.loadSaveData(save), true, 'backup RAM import API should accept the cartridge save payload');
const state = core.saveState();
assert(state.length > 12, 'full-machine savestate should contain a payload');
core.runFrame();
assert.equal(core.loadState(state), true, 'full-machine savestate should restore');
const beforeRejectedState = Array.from(core.saveState());
assert.equal(core.loadState(new Uint8Array([1, 2, 3])), false, 'truncated savestate should be rejected');
assert.deepEqual(Array.from(core.saveState()), beforeRejectedState, 'rejected savestate must not corrupt the running machine');
// Loading and rolling back a savestate resets transient audio samples; advance one frame to verify sound resumes.
core.runFrame();
const audio = core.audioBuffer();
assert(audio.length >= 1500 && audio.length <= 1700, `expected one frame of 48 kHz stereo samples, got ${audio.length}`);
console.log(`Rust WASM smoke passed: ${loaded.title} / ${loaded.code}, two screens, ${audio.length} audio samples, ${save.length} save bytes, ${state.length} state bytes.`);
