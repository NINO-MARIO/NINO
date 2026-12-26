# NINO Rust NDS core

This directory contains the Rust NDS emulator core and its WebAssembly adapter. The emulation source is based on **x0cero/nds**, licensed under MIT; see `LICENSE-MIT` and `THIRD_PARTY_NOTICES.md`. NINO's adapter and browser RTC seed are local changes.

## Build

- WebAssembly: `bash tools/nds-rust/build-web.sh DEST` builds `DEST/games/nds/rust-core/`.
- Native core tests: `cargo test --manifest-path tools/nds-rust/Cargo.toml`.
- WebAssembly compile: `cargo build --manifest-path tools/nds-rust/Cargo.toml --target wasm32-unknown-unknown --release --lib`.

No commercial ROMs, Nintendo BIOS images, or firmware images are included. The core implements the BIOS services it needs in Rust and synthesizes user settings. Only load ROMs you are authorized to use.

## Compatibility boundary

This is a playable early NTR implementation with two ARM CPUs, cartridge boot, touchscreen input, 2D text backgrounds, 3D geometry/rasterization, and backup saves. It is not feature-complete: audio output is not implemented, and some 2D/3D effects and texture formats remain incomplete. The browser adapter exports an empty audio buffer; it does not claim full commercial-game compatibility. Keep the previous engine available until browser and device validation prove this core is a safe replacement.
