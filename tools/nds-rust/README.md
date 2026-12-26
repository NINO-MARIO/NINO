# NINO Rust NDS core

The active NINO Nintendo DS runtime is a WebAssembly adapter over **emuforge/dsemu-core 0.1.2**, pinned to commit `d47c81078941e28e1b31a9e1d7a4258f2014f2cd`. The upstream core is a safe-Rust port of melonDS under GPL-3.0-or-later. The previous x0cero/nds MIT implementation remains in this directory for provenance but is no longer compiled or used by the active runtime; its original license is retained in `LICENSE-MIT`.

## Build

- WebAssembly: `bash tools/nds-rust/build-web.sh DEST` builds `DEST/games/nds/rust-core/`.
- Native core tests: `cargo test --manifest-path tools/nds-rust/Cargo.toml`.
- WebAssembly compile: `cargo build --manifest-path tools/nds-rust/Cargo.toml --target wasm32-unknown-unknown --release --lib`.

No commercial ROMs, Nintendo BIOS images, firmware images or proprietary game data are included. dsemu generates its FreeBIOS replacement in Rust. Only load ROMs you are authorized to use.

## Active runtime

The adapter drives both ARM9 and ARM7 CPUs through dsemu's scheduler, exposes both 256×192 framebuffers, sends DS key and stylus input, returns interleaved 48 kHz stereo audio samples, and bridges cartridge save RAM and full-machine savestates. The existing NINO library and player UI are retained, including ROM import/export, stacked/side-by-side displays, touch controls, remappable keyboard, Gamepad API, pause/reset/fullscreen/screenshot, FPS, automatic save persistence and manual savestate controls.

## Upstream scope and limitations

The pinned upstream status documents 2D/3D rendering, a 16-channel SPU, Slot-1 EEPROM/Flash/FRAM saves, SPI, touchscreen, RTC and versioned savestates. It does not implement live host microphone capture, local/online Wi-Fi, Nintendo DSi extensions, Slot-2 GBA cartridges or NAND-save cartridges. Its compatibility database distinguishes "lasted" from "playable"; do not describe every tested or still-running title as fully playable. NINO's own CI uses only a synthetic homebrew cartridge. A successful build or smoke test does not establish compatibility with all games or performance on a physical Android phone.

See `THIRD_PARTY_NOTICES.md` and `games/nds/NOTICE.txt` for attribution and license texts.
