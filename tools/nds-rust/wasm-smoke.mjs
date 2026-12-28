import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';


/* Reproducible original homebrew diagnostic cartridge; no commercial game data or BIOS.
 * ARM9 reads active-low KEYINPUT (0x04000130): released=green, A=red, RIGHT=blue. */
function makeSelfTestRom() {
  const rom = new Uint8Array(0x10000);
  const view = new DataView(rom.buffer);
  rom.set(new TextEncoder().encode('NINO TEST   '), 0);
  rom.set(new TextEncoder().encode('NST1'), 12);
  const headerWords = [
    [0x20, 0x8000], [0x24, 0x02000000], [0x28, 0x02000000], [0x2c, 0x1000],
    [0x30, 0x6000], [0x34, 0x02380000], [0x38, 0x02380000], [0x3c, 0x0800]
  ];
  for (const [offset, value] of headerWords) view.setUint32(offset, value, true);
  const arm9 = [
    0xE3A00404, // MOV R0, #0x04000000
    0xE3A01801, // MOV R1, #0x00010000
    0xE5801000, // STR R1, [R0]
    0xE3A02405, // MOV R2, #0x05000000
    0xE3A04404, // MOV R4, #0x04000000
    0xE2844F4C, // ADD R4, R4, #0x130 (KEYINPUT)
    0xE1D450B0, // LDRH R5, [R4]
    0xE3A03E3E, // MOV R3, #0x03E0 (green / released)
    0xE3150001, // TST R5, #1 (A)
    0x03A0301F, // MOVEQ R3, #0x001F (red / A pressed)
    0xE3150010, // TST R5, #0x10 (RIGHT)
    0x03A03C7C, // MOVEQ R3, #0x7C00 (blue / RIGHT pressed)
    0xE1C230B0, // STRH R3, [R2]
    0xEAFFFFF5  // Branch back to KEYINPUT polling
  ];
  const arm7 = [0xEAFFFFFE]; // Stable idle loop; HLE BIOS path is used.
  arm9.forEach((word, index) => view.setUint32(0x8000 + index * 4, word, true));
  arm7.forEach((word, index) => view.setUint32(0x6000 + index * 4, word, true));
  return rom;
}

const [modulePath, romPath] = process.argv.slice(2);
if (modulePath === '--write-rom') {
  assert(romPath, 'usage: node wasm-smoke.mjs --write-rom OUTPUT.nds');
  const outputPath = path.resolve(romPath);
  const output = makeSelfTestRom();
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, output);
  console.log(`Wrote original NINO self-test ROM: ${outputPath} (${output.length} bytes)`);
  process.exit(0);
}
assert(modulePath, 'usage: node wasm-smoke.mjs NODE_MODULE [SELF_TEST_ROM]');
const require = createRequire(import.meta.url);
const { NdsCore } = require(path.resolve(modulePath));
assert.equal(typeof NdsCore, 'function', 'Node WASM binding must export NdsCore');

const core = new NdsCore();
const generatedRom = makeSelfTestRom();
const rom = romPath ? new Uint8Array(fs.readFileSync(path.resolve(romPath))) : generatedRom;
assert.deepEqual(rom, generatedRom, 'committed self-test ROM must match its deterministic source generator');
const loaded = core.loadRom(rom);
assert.equal(loaded.ok, true, loaded.msg || 'Rust core rejected the generated NINO self-test cartridge');
const cleanTitle = loaded.title.replace(/\0/g, '').trim();
assert.equal(cleanTitle, 'NINO TEST', 'generated cartridge title must survive header parsing');
assert.equal(loaded.code, 'NST1', 'generated cartridge code must survive header parsing');
assert.equal(typeof core.setKeys, 'function', 'Rust WASM core must expose key injection');
assert.equal(typeof core.setTouch, 'function', 'Rust WASM core must expose stylus injection');

function sampleTopPixel() {
  const pixels = core.framebuffer();
  assert.equal(pixels.length, 256 * 384 * 4, 'expected two stacked 256x192 RGBA screens');
  const offset = (100 * 256 + 100) * 4;
  return Array.from(pixels.slice(offset, offset + 4));
}
function expectTopColor(pixel, channel, label) {
  assert(pixel[channel] > 240, `${label}: expected bright channel, got ${pixel.join(',')}`);
  for (let i = 0; i < 3; i++) if (i !== channel) {
    assert(pixel[i] < 12, `${label}: expected other color channels near zero, got ${pixel.join(',')}`);
  }
  assert.equal(pixel[3], 0xff, `${label}: expected opaque framebuffer pixel`);
}

core.setKeys(0);
for (let frame = 0; frame < 2; frame++) core.runFrame();
expectTopColor(sampleTopPixel(), 1, 'released keys render green');

core.setKeys(1 << 0);
for (let frame = 0; frame < 2; frame++) core.runFrame();
expectTopColor(sampleTopPixel(), 0, 'A reaches ARM9 KEYINPUT and renders red');

core.setKeys(1 << 4);
for (let frame = 0; frame < 2; frame++) core.runFrame();
expectTopColor(sampleTopPixel(), 2, 'RIGHT reaches ARM9 KEYINPUT and renders blue');

core.setKeys(0);
for (let frame = 0; frame < 2; frame++) core.runFrame();
expectTopColor(sampleTopPixel(), 1, 'releasing buttons restores the green backdrop');

// Exercise Rust stylus API injection, release and coordinate clamping.
// This checks frontend-to-core injection, not game-side SPI polling.
core.setTouch(128, 96, true);
core.runFrame();
core.setTouch(999, 999, true);
core.runFrame();
core.setTouch(128, 96, false);
core.runFrame();

const save = core.saveData();
assert.equal(core.loadSaveData(save), true, 'backup RAM import API should accept the cartridge save payload');
const state = core.saveState();
assert(state.length > 12, 'full-machine savestate should contain a payload');
core.runFrame();
assert.equal(core.loadState(state), true, 'full-machine savestate should restore');
const beforeRejectedState = Array.from(core.saveState());
assert.equal(core.loadState(new Uint8Array([1, 2, 3])), false, 'truncated savestate should be rejected');
assert.deepEqual(Array.from(core.saveState()), beforeRejectedState, 'rejected savestate must not corrupt the running machine');

// The frontend consumes interleaved stereo Int16 samples at 48 kHz. This test ROM is silent.
core.runFrame();
const audio = core.audioBuffer();
assert(audio.length >= 1500 && audio.length <= 1700, `expected one frame of 48 kHz stereo samples, got ${audio.length}`);
assert.equal(audio.length % 2, 0, 'stereo audio must contain left/right sample pairs');
let audioPeak = 0;
for (const sample of audio) audioPeak = Math.max(audioPeak, Math.abs(sample));
assert(audioPeak <= 32768, 'audio samples must stay inside signed 16-bit range');

// A malformed ROM must not replace the currently loaded diagnostic cartridge.
const rejectedRom = core.loadRom(new Uint8Array([1, 2, 3]));
assert.equal(rejectedRom.ok, false, 'truncated ROM must be rejected');
core.runFrame();
expectTopColor(sampleTopPixel(), 1, 'rejected ROM leaves the active cartridge intact');

// Non-gating timing sample for trend observation; hosted runner speed is not a phone benchmark.
for (let i = 0; i < 10; i++) core.runFrame();
const frameTimes = [];
for (let i = 0; i < 30; i++) {
  const start = performance.now();
  core.runFrame();
  frameTimes.push(performance.now() - start);
}
frameTimes.sort((a, b) => a - b);
const avgFrameMs = frameTimes.reduce((sum, value) => sum + value, 0) / frameTimes.length;
const p95FrameMs = frameTimes[Math.min(frameTimes.length - 1, Math.ceil(frameTimes.length * 0.95) - 1)];
console.log(`Rust WASM self-test passed: ${cleanTitle} / ${loaded.code}; KEYINPUT A/RIGHT/release; stylus API; dual-screen framebuffer; audio API ${audio.length} samples (peak ${audioPeak}); save ${save.length} bytes; state ${state.length} bytes; frame avg ${avgFrameMs.toFixed(2)} ms / p95 ${p95FrameMs.toFixed(2)} ms (diagnostic only).`);