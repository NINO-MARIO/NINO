#!/usr/bin/env bash
# Build MiM's bounded Blood WASM preflight into the same web tree used by OTA and the APK.
set -euo pipefail
DEST="${1:?destination web root}"
mkdir -p "$DEST"
DEST="$(cd "$DEST" && pwd)"
REPO="$(cd "$(dirname "$0")/../.." && pwd)"
VERSION="0.0.25"
INSTALLER_COMMIT="427981f4d5a53da52eaa1f70b75170bd23c2de46"
BLOOD_HOME="${RUNNER_TEMP:-/tmp}/nino-blood-home"
INSTALLER="${RUNNER_TEMP:-/tmp}/nino-blood-install.sh"
BLOOD_BIN="$BLOOD_HOME/toolchains/v$VERSION/blood"
BLOOD_SRC="$REPO/mim/blood-core"
OUT="$DEST/mim/blood-core/mim_blood.wasm"

# Blood's installer verifies the exact release archive against its published SHA256SUMS
# before extracting it. Pin the installer source to the immutable v0.0.25 commit.
curl --fail --silent --show-error --location --retry 2 --retry-all-errors --proto '=https' --proto-redir '=https' \
  --tlsv1.2 --connect-timeout 30 --max-time 120 \
  "https://raw.githubusercontent.com/anomalyco/blood/$INSTALLER_COMMIT/tools/install/install.sh" \
  --output "$INSTALLER"
sh "$INSTALLER" --version "$VERSION" --root "$BLOOD_HOME" --no-default
test -x "$BLOOD_BIN" || { echo "::error::Pinned Blood compiler was not installed"; exit 1; }
"$BLOOD_BIN" --version | grep -F "$VERSION" >/dev/null

if ! command -v clang >/dev/null 2>&1 || ! command -v wasm-ld >/dev/null 2>&1; then
  sudo apt-get update
  sudo apt-get install -y clang lld
fi
export BLOOD_CC="$(command -v clang)"
export BLOOD_WASM_LD="$(command -v wasm-ld)"
export BLOOD_CACHE_DIR="${RUNNER_TEMP:-/tmp}/nino-blood-cache"
export BLOOD_DB="${RUNNER_TEMP:-/tmp}/nino-blood-db"

mkdir -p "$(dirname "$OUT")"
(
  cd "$BLOOD_SRC"
  "$BLOOD_BIN" check .
  "$BLOOD_BIN" lint .
  "$BLOOD_BIN" build mim.blood.main -o "$OUT" --emit cdylib --target wasm32-unknown-unknown
)
node "$REPO/tools/test/mim-blood-wasm.test.mjs" "$OUT"
# Only the compiled module is shipped; compiler sources and manifests stay in the repository.
rm -f "$DEST/mim/blood-core/main.blood" "$DEST/mim/blood-core/package.blood" "$DEST/mim/blood-core/README.md"
echo "MiM Blood WASM ready: $OUT"
