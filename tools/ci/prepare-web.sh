#!/usr/bin/env bash
# Copies the web UI into DEST (outside the repo tree), builds Tailwind locally (no CDN), writes build-info.json
# and runs the static gate on the result. Used by both the OTA bundle job and the APK job so they ship identical files.
# usage: tools/ci/prepare-web.sh DEST
set -euo pipefail
DEST="${1:?destination dir}"
REPO="$(pwd)"
# generated docs/manifests are rebuilt from the code being shipped, so the bundle never carries a stale NOW.md or file list
node "$REPO/tools/make-now.js" || echo "::warning::could not refresh NOW.md"
python3 "$REPO/tools/make-manifests.py" > /dev/null || echo "::warning::could not refresh manifests"
rm -rf "$DEST"; mkdir -p "$DEST"
tar -cf - --exclude=./android --exclude=./.git --exclude=./.github --exclude=./tools --exclude=./legacy --exclude=./dist --exclude=./packs \
  --exclude='*.zip' --exclude=./.gitignore --exclude=./.nojekyll . | tar -xf - -C "$DEST"
[ -f "$DEST/index.html" ] || { echo "::error::index.html is missing from the web tree"; exit 1; }
[ -f "$DEST/chat.html" ] || { echo "::error::chat.html is missing from the web tree"; exit 1; }

# Tailwind is a pinned build-time dependency. A failed download, checksum or CSS build aborts packaging;
# never ship a runtime CDN fallback. The SHA-256 is independently pinned from the
# cashapp/hermit-packages manifest for this exact upstream release asset.
(
  set -euo pipefail
  cd "$DEST"
  TW_DIR="${RUNNER_TEMP:-/tmp}/nino-tailwind"
  mkdir -p "$TW_DIR"
  TW="$TW_DIR/tailwindcss-3.4.17-linux-x64"
  TW_TMP="${TW}.part"
  TW_URL="https://github.com/tailwindlabs/tailwindcss/releases/download/v3.4.17/tailwindcss-linux-x64"
  TW_SHA256="7d24f7fa191d2193b78cd5f5a42a6093e14409521908529f42d80b11fde1f1d4"
  trap 'rm -f "$TW_TMP"' EXIT
  curl --fail --silent --show-error --location --proto '=https' --proto-redir '=https' \
    --retry 2 --retry-all-errors --max-filesize 60000000 --output "$TW_TMP" "$TW_URL"
  printf '%s  %s\n' "$TW_SHA256" "$TW_TMP" | sha256sum --check --status || {
    echo "::error::Tailwind binary SHA-256 mismatch; refusing to execute downloaded content"
    exit 1
  }
  mv "$TW_TMP" "$TW"
  chmod 0555 "$TW"
  printf '@tailwind base;\n@tailwind components;\n@tailwind utilities;\n' > "${RUNNER_TEMP:-/tmp}/in.css"
  "$TW" -i "${RUNNER_TEMP:-/tmp}/in.css" -o tailwind.css --minify --content "./index.html,./chat.html,./*.js,./js/**/*.js,./local-ai/*.js"
  SIZE=$(wc -c < tailwind.css)
  [ "$SIZE" -gt 10000 ] || {
    echo "::error::Tailwind CSS output is missing or unexpectedly small; refusing CDN fallback"
    exit 1
  }
  sed -E -i 's#<script[[:space:]]+src="https://cdn[.]tailwindcss[.]com"[^>]*></script>#<link rel="stylesheet" href="./tailwind.css">#g' index.html chat.html
  if grep -q 'cdn.tailwindcss.com' index.html chat.html; then
    echo "::error::runtime Tailwind CDN reference remains in the packaged web tree"
    exit 1
  fi
  echo "Tailwind CSS built and remote script removed ($SIZE bytes)"
)
bash "$REPO/tools/ci/build-nds.sh" "$DEST"
cargo test --manifest-path "$REPO/mim/rust/Cargo.toml"
bash "$REPO/tools/ci/build-mim.sh" "$DEST"
node "$DEST/mim/tests/rust-lexicon-parity-test.mjs"

# Rust WASM is generated after the source tree is copied; regenerate the shipped
# offline manifests so both the JS loader and its .wasm payload are precached.
(
  cd "$DEST"
  python3 "$REPO/tools/make-manifests.py" > /dev/null
)

# identity of this build: the app reads it to know what it is running (and what counts as "newer")
VERSION=$(sed -n "s/.*NINO_VERSION='\([0-9][0-9.]*\)'.*/\1/p" "$DEST/version.js" | head -1)
python3 - "$DEST/build-info.json" "$VERSION" <<'PY'
import json, os, sys, datetime
out, version = sys.argv[1], sys.argv[2]
json.dump({
    "commit": os.environ.get("GITHUB_SHA", ""),
    "run": int(os.environ.get("GITHUB_RUN_NUMBER", "0") or 0),
    "repo": os.environ.get("GITHUB_REPOSITORY", ""),
    "branch": os.environ.get("GITHUB_REF_NAME", "main"),
    "version": version,
    "builtAt": datetime.datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ"),
}, open(out, "w"), indent=1)
PY

# The wasm-bindgen browser glue is an ES module. Validate it as ESM, then
# temporarily hide only that generated file from the legacy CommonJS syntax
# scanner; restore it even if the packaged-tree check fails.
RUST_GLUE="$DEST/games/nds/rust-core/nds_rust.js"
if [ -f "$RUST_GLUE" ]; then
  node --input-type=module --check < "$RUST_GLUE"
  mv "$RUST_GLUE" "$RUST_GLUE.mjs"
  restore_rust_glue() {
    if [ -f "$RUST_GLUE.mjs" ]; then mv "$RUST_GLUE.mjs" "$RUST_GLUE"; fi
  }
  trap restore_rust_glue EXIT
fi

# last line of defence: the tree we are about to ship must pass the same static checks as the repo
node "$REPO/tools/check.js" --root "$DEST"
if [ -f "$RUST_GLUE.mjs" ]; then
  restore_rust_glue
  if [ ! -f "$RUST_GLUE" ] || [ -e "$RUST_GLUE.mjs" ]; then
    echo "::error::Could not restore the generated Rust/WASM browser glue; refusing to package an incomplete web tree" >&2
    exit 1
  fi
  trap - EXIT
fi
echo "web tree ready: $(find "$DEST" -type f | wc -l) files, $(du -sh "$DEST" | cut -f1)"
