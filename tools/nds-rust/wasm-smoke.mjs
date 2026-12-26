import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const [modulePath, romPath] = process.argv.slice(2);
assert(modulePath && romPath, 'usage: node wasm-smoke.mjs NODE_MODULE ROM');
const require = createRequire(import.meta.url);
const { NdsCore } = require(path.resolve(modulePath));
assert.equal(typeof NdsCore, 'function', 'Node WASM binding must export NdsCore');
const core = new NdsCore();
const rom = new Uint8Array(await readFile(romPath));
const loaded = core.loadRom(rom);
assert.equal(loaded.ok, true, loaded.msg || 'Rust core rejected the repository test cartridge');
core.setKeys(1 << 0);
core.setTouch(128, 96, true);
for (let frame = 0; frame < 3; frame++) core.runFrame();
const pixels = core.framebuffer();
assert.equal(pixels.length, 256 * 384 * 4, 'expected two stacked 256x192 RGBA screens');
let litPixels = 0;
for (let i = 0; i < pixels.length; i += 4) {
  if (pixels[i] || pixels[i + 1] || pixels[i + 2]) litPixels++;
}
assert(litPixels > 0, 'test cartridge should produce visible RGB pixels');
const save = core.saveData();
assert.equal(core.loadSaveData(save), true, 'backup RAM import API should accept the cartridge save payload');
const state = core.saveState();
assert(state.length > 12, 'full-machine savestate should contain a payload');
core.runFrame();
assert.equal(core.loadState(state), true, 'full-machine savestate should restore');
const audio = core.audioBuffer();
assert(audio.length >= 1500 && audio.length <= 1700, `expected one frame of 48 kHz stereo samples, got ${audio.length}`);
console.log(`Rust WASM boot smoke passed: ${loaded.title} / ${loaded.code}, ${litPixels} lit pixels, ${audio.length} audio samples, ${save.length} save bytes, ${state.length} state bytes.`);
