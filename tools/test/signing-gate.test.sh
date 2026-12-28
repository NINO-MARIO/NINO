#!/usr/bin/env bash
# Unit tests for the production signing gate; uses a fake keytool and no real secrets.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
SCRIPT="$ROOT/tools/ci/require-signing-key.sh"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
mkdir -p "$TMP/bin"
FP="0123456789ABCDEF0123456789ABCDEF0123456789ABCDEF0123456789ABCDEF"
cat > "$TMP/bin/keytool" <<EOF
#!/usr/bin/env bash
echo "SHA256: $FP"
EOF
chmod +x "$TMP/bin/keytool"
printf 'fake-keystore-bytes' > "$TMP/keystore"
: > "$TMP/env"
run_fail() {
  if "$@" >"$TMP/out" 2>&1; then
    echo "expected signing gate to reject invalid configuration" >&2
    exit 1
  fi
}
run_fail env -u SIGNED -u NINO_KEYSTORE -u SIGN_PASS PATH="$TMP/bin:$PATH" GITHUB_ENV="$TMP/env" bash "$SCRIPT"
run_fail env SIGNED=0 NINO_KEYSTORE="$TMP/keystore" SIGN_PASS=secret PATH="$TMP/bin:$PATH" GITHUB_ENV="$TMP/env" bash "$SCRIPT"
run_fail env SIGNED=1 NINO_KEYSTORE="$TMP/missing" SIGN_PASS=secret PATH="$TMP/bin:$PATH" GITHUB_ENV="$TMP/env" bash "$SCRIPT"
run_fail env SIGNED=1 NINO_KEYSTORE="$TMP/keystore" SIGN_PASS= PATH="$TMP/bin:$PATH" GITHUB_ENV="$TMP/env" bash "$SCRIPT"
cat > "$TMP/bin/keytool" <<'EOF'
#!/usr/bin/env bash
echo "SHA256: invalid"
EOF
chmod +x "$TMP/bin/keytool"
run_fail env SIGNED=1 NINO_KEYSTORE="$TMP/keystore" SIGN_PASS=secret PATH="$TMP/bin:$PATH" GITHUB_ENV="$TMP/env" bash "$SCRIPT"
cat > "$TMP/bin/keytool" <<EOF
#!/usr/bin/env bash
echo "SHA256: $FP"
EOF
chmod +x "$TMP/bin/keytool"
: > "$TMP/env"
env SIGNED=1 NINO_KEYSTORE="$TMP/keystore" SIGN_PASS=secret PATH="$TMP/bin:$PATH" GITHUB_ENV="$TMP/env" bash "$SCRIPT" >/dev/null
grep -q "^NINO_EXPECTED_SIGNER_SHA256=$FP$" "$TMP/env"
for workflow in "$ROOT/.github/workflows/android.yml" "$ROOT/android/ci/android.yml"; do
  awk '
    /- name: Build APK/ { in_build=1; next }
    in_build && /- name:/ { in_build=0 }
    in_build && /NINO_KEY_ALIAS: nino/ { found=1 }
    END { exit !found }
  ' "$workflow" || {
    echo "Build APK must pass NINO_KEY_ALIAS=nino to Gradle: $workflow" >&2
    exit 1
  }
done
echo "Production signing gate tests passed."
