#!/usr/bin/env bash
# Build the Rust NDS WebAssembly core into the prepared web tree.
# The NDS room and package build use only this Rust core.
set -euo pipefail
DEST="${1:?destination web root}"
REPO="$(pwd)"
bash "$REPO/tools/nds-rust/build-web.sh" "$DEST"
