# Archived Go NDS core

<badge>Historical archive — not used by the NDS app</badge>

This directory is retained only as historical source material for the protected PR #205 baseline. It is **not** the maintained NDS emulator.

The active NDS implementation is:
- Emulator source: `tools/nds-rust/` (Rust).
- Browser runtime: `games/nds/rust-core/nds_rust.js` and its WASM module, generated during packaging.
- Active build path: `tools/ci/build-nds.sh` → `tools/nds-rust/build-web.sh`.
- Active verification: the Rust native/WASM workflow and NDS browser regression suite.

The Go sources, Go modules, and scripts in this directory are not imported by the NDS page, not invoked by the active build, not run by CI, and are excluded from packaged web/Android assets. Do not use these archived scripts to build the app.

No Go emulator binary or external Nintendo BIOS/Firmware file is shipped.
