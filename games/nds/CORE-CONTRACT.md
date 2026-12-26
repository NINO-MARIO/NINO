# NDS core contract (Rust/WASM ↔ browser room)

The active browser emulator is the pinned safe-Rust `dsemu-core` engine, adapted by `tools/nds-rust/src/wasm.rs`. The browser loads `games/nds/rust-core/nds_rust.js` and its paired `nds_rust_bg.wasm`; no Go runtime or external Nintendo BIOS/Firmware is used.

## Required exports

| Export | Type | Purpose |
|---|---|---|
| `version` | string property | Core build identity (`nino-dsemu-0.1.2`) |
| `loadBios(name, bytes)` | function | Compatibility shim; dsemu generates its FreeBIOS replacement in Rust |
| `loadRom(bytes)` | function | Validates and loads a user-provided NDS cartridge |
| `runFrame()` | function | Advances the dual-CPU DS machine by one frame |
| `framebuffer()` | function | Returns RGBA bytes for two 256×192 screens stacked vertically |

## Runtime capabilities

The adapter also exports active-high `setKeys(mask)`, lower-screen `setTouch(x,y,down)`, `audioBuffer()` as interleaved stereo `Int16Array` samples at 48,000 Hz. The shared contract's legacy default is 32,768 Hz; after the Rust core passes validation, `games/nds/app.js` sets `NDS_CORE.AUDIO_RATE = 48000` before exposing the core to the player, so the existing Web Audio pipeline uses the dsemu rate.  `saveData()`, `loadSaveData(bytes)`, `saveState()`, `loadState(bytes)`, `reset()`, `status()`, and the compatibility shim `skipBios(on)`.

NINO's existing player remains responsible for the library, import/export, controls, layouts, screenshots, pause/resume, autosave and savestate UI. Audio samples are queued through the existing Web Audio player path. The dsemu core's save chip is cartridge-specific; games without battery-backed save memory may correctly return an empty save payload.

## Input and display

NINO's key mask is active-high and is converted to the DS active-low KEYINPUT mask at the adapter boundary. The lower-screen stylus coordinates are clamped to x=0..255 and y=0..191; releasing the pointer calls the core's stylus-release API. The canonical framebuffer remains two stacked 256×192 screens, which the current player can display stacked or side by side.

## Compatibility and validation

The upstream dsemu 0.1.2 status documents both ARM CPUs, 2D/3D software rendering, the 16-channel SPU, Slot-1 save hardware, SPI/touch/RTC, and versioned savestates. It also documents gaps: no live host microphone capture, no local/online Wi-Fi, no DSi extensions, no Slot-2 GBA and no NAND-save cartridge support. The upstream compatibility database's "lasted" state is not equivalent to "playable"; NINO must report only its own named-ROM test evidence. CI smoke tests use the repository's synthetic homebrew test cartridge, not commercial ROMs. Physical Android device performance and compatibility remain unverified until tested on-device.
