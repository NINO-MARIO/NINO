#!/usr/bin/env bash
# Build the Rust NDS WebAssembly core into the prepared web tree.
# The browser never falls back to the old Go test stub or an unverified core.
set -euo pipefail
DEST="${1:?destination web root}"
REPO="$(pwd)"
bash "$REPO/tools/nds-rust/build-web.sh" "$DEST"
