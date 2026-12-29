#!/usr/bin/env bash
set -euo pipefail
DEST="${1:?destination web root}"
REPO="$(cd "$(dirname "$0")/../.." && pwd)"
bash "$REPO/tools/mim-rust/build-web.sh" "$DEST"
bash "$REPO/tools/ci/build-mim-blood.sh" "$DEST"
