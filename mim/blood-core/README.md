# MiM Blood core

This package compiles with the pinned Blood v0.0.25 toolchain to a freestanding
`wasm32-unknown-unknown` module that is bundled with the web assets used by both
the OTA bundle and production Android APK.

The first production responsibility is a bounded ASCII arithmetic-shape
preflight used by MiM's existing task classifier. It only recognizes a narrow
numeric expression shape; it does not calculate an answer, decide truth, access
memory, or call a model. The existing JavaScript classifier remains the fallback
for Thai operators, unsupported syntax, missing WASM, and older WebViews.

The module has no host imports. Its C-ABI input is capped at 256 bytes. The
classifier uses Blood only as a positive fast-path hint; all other inputs continue
through the existing JavaScript rules.

Blood is pre-alpha. This package deliberately avoids Blood cryptography, TLS,
network access, persistent state, and privileged native operations. Rust remains
the Android native transport and MiM lexicon implementation.
