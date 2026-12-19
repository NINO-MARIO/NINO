#!/usr/bin/env bash
# Validate the install-relevant package metadata before publishing an APK.
# Usage: AAPT=/path/to/aapt bash tools/ci/check-apk-compat.sh path/to/NINO.apk
set -euo pipefail

APK="${1:?usage: check-apk-compat.sh APK}"
AAPT="${AAPT:-}"
if [ -z "$AAPT" ] && [ -n "${ANDROID_HOME:-}" ]; then
  AAPT="$ANDROID_HOME/build-tools/34.0.0/aapt"
fi
if [ ! -x "$AAPT" ]; then
  echo "::error::aapt not found; set AAPT to Android build-tools aapt"
  exit 1
fi
command -v unzip >/dev/null 2>&1 || { echo "::error::unzip not found"; exit 1; }

BADGING=$("$AAPT" dump badging "$APK")
PACKAGE=$(printf '%s\n' "$BADGING" | sed -n "s/^package: name='\\([^']*\\)'.*/\\1/p" | head -n 1)
MIN_SDK=$(printf '%s\n' "$BADGING" | sed -n "s/^sdkVersion:'\\([0-9]*\\)'.*/\\1/p" | head -n 1)
TARGET_SDK=$(printf '%s\n' "$BADGING" | sed -n "s/^targetSdkVersion:'\\([0-9]*\\)'.*/\\1/p" | head -n 1)
ABIS=$(unzip -Z1 "$APK" | sed -nE 's#^lib/([^/]+)/[^/]+\\.so$#\\1#p' | sort -u | paste -sd, -)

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
  echo "- applicationId: `$PACKAGE`"
  echo "- minSdk: API $MIN_SDK (Android 11 = API 30)"
  echo "- targetSdk: API $TARGET_SDK"
  echo "- native ABIs: `$ABIS`"
  echo "- Android 11 install-level checks: ผ่าน"
  echo "- หมายเหตุ: ยังไม่ใช่การทดสอบติดตั้งบน OPPO เครื่องจริง"
} >> "${GITHUB_STEP_SUMMARY:-/dev/null}"

printf 'APK compatibility: package=%s minSdk=%s targetSdk=%s nativeAbis=%s\n' "$PACKAGE" "$MIN_SDK" "$TARGET_SDK" "$ABIS"
