#!/usr/bin/env bash
# Validate install-relevant package metadata before publishing an APK.
# Usage: AAPT=/path/to/aapt bash tools/ci/check-apk-compat.sh path/to/NINO.apk
set -euo pipefail

APK="${1:?usage: check-apk-compat.sh APK}"
AAPT="${AAPT:-}"
if [ -z "$AAPT" ]; then
  SDK_ROOT="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
  if [ -n "$SDK_ROOT" ] && [ -d "$SDK_ROOT/build-tools" ]; then
    AAPT=$(find "$SDK_ROOT/build-tools" -type f -name aapt | sort -V | tail -n 1)
  fi
fi
if [ ! -x "$AAPT" ]; then
  echo "::error::aapt not found; set AAPT to Android build-tools aapt"
  exit 1
fi
command -v unzip >/dev/null 2>&1 || { echo "::error::unzip not found"; exit 1; }

BADGING=$("$AAPT" dump badging "$APK")
PACKAGE=$(printf '%s\n' "$BADGING" | awk -F"'" '/^package: name=/ {print $2; exit}')
MIN_SDK=$(printf '%s\n' "$BADGING" | awk -F"'" '/^sdkVersion:/ {print $2; exit}')
TARGET_SDK=$(printf '%s\n' "$BADGING" | awk -F"'" '/^targetSdkVersion:/ {print $2; exit}')
ABIS=$(unzip -Z1 "$APK" | awk -F/ '$1 == "lib" && $3 ~ /[.]so$/ {print $2}' | sort -u | paste -sd, -)

[ "$PACKAGE" = "app.nino" ] || { echo "::error::Unexpected applicationId: ${PACKAGE:-missing}; expected app.nino"; exit 1; }
[[ "$MIN_SDK" =~ ^[0-9]+$ ]] || { echo "::error::APK minSdk could not be read"; exit 1; }
[[ "$TARGET_SDK" =~ ^[0-9]+$ ]] || { echo "::error::APK targetSdk could not be read"; exit 1; }
[ "$MIN_SDK" -le 30 ] || { echo "::error::APK requires API $MIN_SDK; Android 11 is API 30"; exit 1; }
case ",$ABIS," in
  *,arm64-v8a,*) ;;
  *) echo "::error::APK does not contain the required arm64-v8a native library (found: ${ABIS:-none})"; exit 1 ;;
esac

{
  echo "NINO_APK_PACKAGE=$PACKAGE"
  echo "NINO_APK_MIN_SDK=$MIN_SDK"
  echo "NINO_APK_TARGET_SDK=$TARGET_SDK"
  echo "NINO_APK_NATIVE_ABIS=$ABIS"
} >> "${GITHUB_ENV:-/dev/null}"

{
  echo "### ตรวจความเข้ากันได้ของ APK"
  echo "- applicationId: $PACKAGE"
  echo "- minSdk: API $MIN_SDK (Android 11 = API 30)"
  echo "- targetSdk: API $TARGET_SDK"
  echo "- native ABIs: $ABIS"
  echo "- Android 11 install-level checks: ผ่าน"
  echo "- หมายเหตุ: ยังไม่ใช่การทดสอบติดตั้งบน OPPO เครื่องจริง"
} >> "${GITHUB_STEP_SUMMARY:-/dev/null}"

printf 'APK compatibility: package=%s minSdk=%s targetSdk=%s nativeAbis=%s\n' "$PACKAGE" "$MIN_SDK" "$TARGET_SDK" "$ABIS"
