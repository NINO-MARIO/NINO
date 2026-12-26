# Third-party notices

## Active emulator core

NINO uses **dsemu-core 0.1.2** from https://github.com/emuforge/dsemu, pinned to commit `d47c81078941e28e1b31a9e1d7a4258f2014f2cd`. It is licensed under **GPL-3.0-or-later** and is a Rust-derived work of melonDS (copyright 2016–2026 melonDS team, Arisotura and contributors). dsemu's upstream `ATTRIBUTION.md` records the ported hardware subsystems and excluded code. The complete GPL license text is included in `games/nds/NOTICE.txt` for app distributions.

The dsemu core incorporates the Rust-generated FreeBIOS implementation based on Gilead Kutnick (Exophase)'s FreeBIOS work, licensed under BSD-2-Clause. The full BSD notice is also included in `games/nds/NOTICE.txt`.

## Retained historical source

The earlier **x0cero/nds** source by 0arch remains in `src/bus.rs`, `src/cpu.rs`, `src/ppu.rs` and related files for provenance only. It is no longer compiled into or called by the active NDS runtime. Its MIT license is preserved in `LICENSE-MIT`.

## Other assets and references

- Fusion Pixel fonts: SIL Open Font License; see `games/nds/fonts/OFL-fusion-pixel.txt`.
- GBATEK (Martin Korth) and ARM architecture reference materials informed hardware semantics; they are documentation references, not bundled code.
- No commercial ROMs, proprietary Nintendo BIOS/Firmware images, or game data are included. Users must supply game files they are authorized to use.
