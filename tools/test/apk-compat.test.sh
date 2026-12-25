#!/usr/bin/env bash
# Unit tests for the install-metadata gate; no Android SDK or real APK required.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

cat > "$TMP/aapt" <<'AAPT'
#!/usr/bin/env bash
cat <<OUT
package: name='${FAKE_PACKAGE:-app.nino}' versionCode='4001' versionName='1.0.0'
sdkVersion:'${FAKE_MIN_SDK:-26}'
targetSdkVersion:'${FAKE_TARGET_SDK:-34}'
OUT
AAPT
chmod +x "$TMP/aapt"

make_apk() {
  local name="$1" abi="$2"
  mkdir -p "$TMP/$name/lib/$abi"
  : > "$TMP/$name/lib/$abi/libadtra_inference.so"
  (cd "$TMP/$name" && zip -qr "$TMP/$name.apk" .)
}
make_apk good arm64-v8a
make_apk wrong-abi armeabi-v7a

run_ok() {
  AAPT="$TMP/aapt" GITHUB_ENV="$TMP/env" GITHUB_STEP_SUMMARY="$TMP/summary" \
    bash "$ROOT/tools/ci/check-apk-compat.sh" "$1" >/dev/null
}
run_fail() {
  if AAPT="$TMP/aapt" GITHUB_ENV="$TMP/env" GITHUB_STEP_SUMMARY="$TMP/summary" \
      FAKE_PACKAGE="${FAKE_PACKAGE:-app.nino}" FAKE_MIN_SDK="${FAKE_MIN_SDK:-26}" \
      bash "$ROOT/tools/ci/check-apk-compat.sh" "$1" >"$TMP/fail.log" 2>&1; then
    echo "expected APK compatibility check to fail" >&2
    exit 1
  fi
}

run_ok "$TMP/good.apk"
grep -q '^NINO_APK_PACKAGE=app.nino$' "$TMP/env"
grep -q '^NINO_APK_MIN_SDK=26$' "$TMP/env"
grep -q '^NINO_APK_NATIVE_ABIS=arm64-v8a$' "$TMP/env"

FAKE_PACKAGE=wrong run_fail "$TMP/good.apk"
grep -q 'Unexpected applicationId' "$TMP/fail.log"
FAKE_MIN_SDK=31 run_fail "$TMP/good.apk"
grep -q 'requires API 31' "$TMP/fail.log"
run_fail "$TMP/wrong-abi.apk"
grep -q 'required arm64-v8a' "$TMP/fail.log"

echo "APK compatibility checker tests passed (valid package, minSdk, and ABI; rejects invalid cases)."

# The trusted Android-Sim workflow already invokes this entrypoint. Keep the
# new ADB guard regression behind this established, main-trusted test path.
bash "$ROOT/tools/test/sim-test-adb-guard.test.sh"
