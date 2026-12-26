import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [modulePath, wasmPath, romPath] = process.argv.slice(2);
assert(modulePath && wasmPath && romPath, 'usage: node wasm-smoke.mjs MODULE WASM ROM');
const { default: init, NdsCore } = await import(pathToFileURL(path.resolve(modulePath)).href);
await init({ module_or_path: new Uint8Array(await readFile(wasmPath)) });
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
assert(save.length > 0, 'backup RAM export should not be empty');
assert.equal(core.loadSaveData(save), true, 'backup RAM import should succeed');
const state = core.saveState();
assert(state.length > 12, 'full-machine savestate should contain a payload');
core.runFrame();
assert.equal(core.loadState(state), true, 'full-machine savestate should restore');
assert.equal(core.audioBuffer().length, 0, 'current documented audio limitation should remain explicit');
console.log(`Rust WASM boot smoke passed: ${loaded.title} / ${loaded.code}, ${litPixels} lit pixels, ${save.length} save bytes, ${state.length} state bytes; audio not implemented.`);
