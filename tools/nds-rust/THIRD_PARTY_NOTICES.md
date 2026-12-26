# Third-party notices

The Rust Nintendo DS emulation source in this directory is based on **x0cero/nds** by **0arch**, licensed under the MIT License. Upstream: https://github.com/x0cero/nds. The exact upstream license is reproduced in `LICENSE-MIT`. NINO-specific changes include the browser WebAssembly adapter, input/framebuffer/save bridges, and a deterministic browser RTC seed.

The upstream project documents that audio is not implemented yet and that some graphics features remain incomplete (including compressed 4×4 textures, toon/highlight shading, shadow volumes, affine/bitmap backgrounds, and per-scanline effects). Its RTC protocol is also incomplete. These are compatibility limitations, not claims that all NDS titles are supported.
