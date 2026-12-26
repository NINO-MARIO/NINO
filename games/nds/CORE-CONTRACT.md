# NDS core contract (Rust/WASM ↔ browser room)

The active browser emulator is the Rust core built from `tools/nds-rust`. The room loads `games/nds/rust-core/nds_rust.js` and its paired `nds_rust_bg.wasm`; it does not load a Go runtime.

## Required exports

| Export | Type | Purpose |
|---|---|---|
| `version` | string property | Core build identity |
| `loadBios(name, bytes)` | function | Compatibility shim; Rust HLE BIOS means external BIOS is not required |
| `loadRom(bytes)` | function | Validates and loads a user-provided NDS cartridge |
| `runFrame()` | function | Advances both CPUs and renders one frame |
| `framebuffer()` | function | Returns RGBA bytes for two 256×192 screens stacked vertically |

## Optional exports

`status`, `setKeys(mask)`, `audioBuffer()`, `reset()`, `setTouch(x,y,down)`, `saveData()`, `loadSaveData(bytes)`, `saveState()`, `loadState(bytes)`, and `skipBios(on)`.

The Rust core currently returns an empty audio buffer. The UI reports audio as unavailable and disables the volume control rather than implying that sound works. External BIOS/Firmware uploads are not needed by this HLE implementation; the obsolete BIOS cabinet and FreeBIOS action are removed.

## Input

`setKeys(mask)` uses active-high KEYINPUT bits: A=0, B=1, SELECT=2, START=3, RIGHT=4, LEFT=5, UP=6, DOWN=7, R=8, L=9, X=10, Y=11. `setTouch` receives lower-screen coordinates (x 0..255, y 0..191). The browser splits the canonical 256×384 framebuffer into two independent 256×192 canvases; the player can stack them or place them side by side. Pointer input on the lower canvas is the real stylus surface. Virtual DS buttons, remappable keyboard controls, and standard Gamepad API input feed the same key mask.

## Compatibility and validation

The core has a working ROM-load/frame-render/input/save API path, but broad gameplay compatibility is not yet verified in NINO. Audio output is absent and some 2D/3D effects and texture formats are incomplete. The player UI includes pause/resume, reset, fullscreen, screenshot, FPS display, saved control/layout preferences, cartridge save-RAM autosave, and explicit savestate save/load. Passing the API contract or compiling WASM is not proof that a commercial title plays correctly. Keep compatibility claims tied to named ROM test results; physical-device validation must be recorded separately.
