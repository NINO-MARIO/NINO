# NINO Rust NDS core

This directory contains the Rust NDS emulator core and its WebAssembly adapter. The emulation source is based on **x0cero/nds** by 0arch under MIT; see `LICENSE-MIT` and `THIRD_PARTY_NOTICES.md`. NINO-specific changes provide the browser adapter, direct ROM boot, dual-screen RGBA output, lower-screen stylus input, key/gamepad input, cartridge backup-save and savestate bridges.

## Build

- WebAssembly: `bash tools/nds-rust/build-web.sh DEST` builds `DEST/games/nds/rust-core/`.
- Native core tests: `cargo test --manifest-path tools/nds-rust/Cargo.toml`.
- WebAssembly compile: `cargo build --manifest-path tools/nds-rust/Cargo.toml --target wasm32-unknown-unknown --release --lib`.

No commercial ROMs, Nintendo BIOS images, or firmware images are included. The Rust core implements the BIOS services it needs and synthesizes firmware settings. Only load ROMs you are authorized to use.

## Implemented baseline

The upstream project documents successful boot and gameplay through the opening sequence into the 3D overworld of its target title, dual ARM cores, dual-engine 2D video, 3D geometry/rasterization, touchscreen, cartridge saves, and savestates. This is a real emulator core, not a UI-only test stub; that upstream report is not a NINO commercial-ROM validation result. The NINO player presents both 256×192 displays independently with stacked/side-by-side layout, direct stylus input on the lower screen, virtual DS controls, remappable keyboard, Gamepad API, pause/reset/fullscreen/screenshot, FPS, automatic cartridge-save persistence and manual savestate controls. No external BIOS or firmware is required by the HLE path.

## Known compatibility limits

Audio is not implemented, so the current browser adapter returns an empty audio buffer; the player reports audio unavailable and disables its volume slider instead of implying that sound is active. Compressed 4×4 textures, toon/highlight shading, shadow volumes, affine and bitmap backgrounds, per-scanline effects, and the real-time clock protocol are incomplete. Some titles will render incorrectly or fail to progress. The current CI build proves compilation and API wiring only; do not claim broad compatibility until named game tests and device runs are recorded.

The legacy Go emulator source tree is retained only as an inert historical archive for the protected PR #205 baseline. It is not imported by the NDS page, not called by the web/Android build, not run by CI, and is excluded from the packaged web bundle. The maintained NDS runtime and active build pipeline are Rust/WASM only.
