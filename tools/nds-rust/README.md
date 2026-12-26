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


## Reproducible self-test and evidence limits

The repository includes an original, synthetic NDS homebrew diagnostic cartridge at `tools/test/fixtures/nino-self-test.nds`. Regenerate it with:

```sh
node tools/nds-rust/wasm-smoke.mjs --write-rom tools/test/fixtures/nino-self-test.nds
```

The ROM contains no commercial game data, Nintendo BIOS or proprietary firmware. Its ARM9 program reads the real emulated `KEYINPUT` register and changes the top-screen backdrop when A or RIGHT is pressed. The WebAssembly smoke test compares the committed ROM byte-for-byte with its deterministic generator and executes that exact file using the Rust WASM core.

The smoke test also checks the dual-screen framebuffer contract, exercises the Rust stylus injection and release API (including coordinate clamping), validates the 48 kHz interleaved stereo sample-buffer shape and signed-16-bit range, round-trips save data and savestates, verifies that a rejected truncated savestate does not corrupt the machine, and confirms that a rejected truncated ROM does not replace the running cartridge. It prints a WASM frame-time measurement for trend observation only; hosted-runner timing is not a pass/fail performance threshold.

**Evidence boundaries:** this cartridge tests a simple 2D backdrop and CPU key polling. It does not yet prove game-side touchscreen SPI polling, audible output from a physical speaker (the diagnostic ROM is intentionally silent), microphone, Wi-Fi, DSi/Slot-2 behavior, all 2D effects, 3D rendering, or compatibility with commercial titles. The Playwright `nds-rust-playtest` is a separate UI-wiring test that uses a painter stub; it is not gameplay or emulator-core evidence.

For compatibility records, keep ROM bytes private and record only the title/build identifier, SHA-1 of the exact ROM file, NINO release/core version, device model/Android version, and separate outcomes for boot, sustained running, controls, stylus, audio, 2D/3D, and save persistence. Use only ROM files you have the right to test. Keep **booted**, **running**, and **playable** as distinct outcomes; one successful title or hosted WASM smoke test must never be generalized to all games.

## Physical Android acceptance

A hosted build cannot prove behavior on a particular phone. A physical-device pass still requires installing the signed NINO APK and checking: home-screen launch and in-app launch, both screens in stacked and side-by-side layouts, A/B and D-pad input, lower-screen stylus response, audible output, save persistence after fully closing and reopening the app, stable near-60 Hz pacing, and heat/performance during sustained play. Record any failure against the exact APK release and device instead of marking it as a generic emulator failure.
