#!/usr/bin/env bash
set -euo pipefail
DEST="${1:?destination web root}"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
CRATE="$ROOT/tools/nds-rust"
OUT="$DEST/games/nds/rust-core"
mkdir -p "$OUT"
rustup target add wasm32-unknown-unknown
cargo build --manifest-path "$CRATE/Cargo.toml" --target wasm32-unknown-unknown --release --lib
if ! command -v wasm-bindgen >/dev/null 2>&1; then cargo install wasm-bindgen-cli --version 0.2.105 --locked; fi
wasm-bindgen --target web --no-typescript --out-dir "$OUT" --out-name nds_rust "$CRATE/target/wasm32-unknown-unknown/release/nds_rust_core.wasm"
test -s "$OUT/nds_rust.js" && test -s "$OUT/nds_rust_bg.wasm"
echo "Rust NDS WASM ready: $(wc -c < "$OUT/nds_rust_bg.wasm") bytes"
