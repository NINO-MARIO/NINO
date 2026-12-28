#!/usr/bin/env bash
set -euo pipefail
DEST="${1:?destination web root}"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
CRATE="$ROOT/mim/rust"
OUT="$DEST/mim/rust-core"
mkdir -p "$OUT"
rustup target add wasm32-unknown-unknown
cargo build --manifest-path "$CRATE/Cargo.toml" --target wasm32-unknown-unknown --release --lib
if ! command -v wasm-bindgen >/dev/null 2>&1; then cargo install wasm-bindgen-cli --version 0.2.105 --locked; fi
wasm-bindgen --target web --no-typescript --out-dir "$OUT" --out-name mim_rust "$CRATE/target/wasm32-unknown-unknown/release/nino_mim_rust.wasm"
test -s "$OUT/mim_rust.js" && test -s "$OUT/mim_rust_bg.wasm"
mv "$OUT/mim_rust.js" "$OUT/mim_rust.mjs"
echo "MiM Rust WASM ready: $(wc -c < "$OUT/mim_rust_bg.wasm") bytes"
