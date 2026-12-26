import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/* Original NINO NDS diagnostic cartridge. No commercial game data or BIOS.
 * ARM9 reads KEYINPUT (0x04000130) and updates BG palette entry 0:
 * released = green, A = red, RIGHT = blue. */
export function makeSelfTestRom() {
  const rom = new Uint8Array(0x10000);
  const view = new DataView(rom.buffer);
  rom.set(new TextEncoder().encode('NINO TEST   '), 0);
  rom.set(new TextEncoder().encode('NST1'), 12);
  const headerWords = [
    [0x20, 0x8000], [0x24, 0x02000000], [0x28, 0x02000000], [0x2c, 0x1000],
    [0x30, 0x6000], [0x34, 0x02380000], [0x38, 0x02380000], [0x3c, 0x0800]
  ];
  for (const [offset, value] of headerWords) view.setUint32(offset, value, true);

  // ARM9: initialize graphics, poll active-low KEYINPUT, write RGB555 backdrop colour.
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

const invokedPath = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : '';
if (import.meta.url === invokedPath) {
  const outputPath = process.argv[2];
  if (!outputPath) {
    console.error('usage: node make-self-test-rom.mjs OUTPUT.nds');
    process.exitCode = 2;
  } else {
    const rom = makeSelfTestRom();
    fs.mkdirSync(path.dirname(path.resolve(outputPath)), { recursive: true });
    fs.writeFileSync(outputPath, rom);
    console.log(`Wrote original NINO self-test ROM: ${path.resolve(outputPath)} (${rom.length} bytes)`);
  }
}
