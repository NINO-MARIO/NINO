#!/usr/bin/env bash
# Flux-Sim (ระยะ A4): ติดตั้ง app.nino.sim บน emulator แล้วตรวจว่าแอปเปิดขึ้น ไม่มี crash และเก็บภาพหน้าจอ
# รันโดย reactivecircus/android-emulator-runner หลัง emulator บูตเสร็จ ผลอยู่ใน $OUT/result.json
set -uo pipefail
OUT="${SIM_OUT:-sim-out}"
PKG="app.nino.sim"
mkdir -p "$OUT/screenshots"
RESULT="$OUT/result.json"
FAIL=0
check() { # check <ชื่อ> <0 ถ้าผ่าน>
  if [ "$2" -eq 0 ]; then echo "ผ่าน: $1"; else echo "ไม่ผ่าน: $1"; FAIL=1; fi
  echo "$1=$([ "$2" -eq 0 ] && echo true || echo false)" >> "$OUT/checks.txt"
}
: > "$OUT/checks.txt"

APK=$(find android/app/build/outputs/apk/sim -name '*.apk' 2>/dev/null | head -n 1)
if [ -z "$APK" ]; then echo "ไม่พบ APK ของ sim"; exit 1; fi
echo "APK: $APK"

adb wait-for-device
adb logcat -c
adb install -r "$APK" > "$OUT/install.txt" 2>&1
check "ติดตั้ง $PKG สำเร็จ" $?

adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 > "$OUT/launch.txt" 2>&1
sleep 25

adb shell ps -A | grep -q "$PKG"
check "กระบวนการ $PKG ยังทำงานหลังเปิด 25 วินาที" $?

adb shell dumpsys activity activities | grep -q "$PKG"
check "หน้าของ $PKG อยู่ในสแต็กกิจกรรม" $?

adb exec-out screencap -p > "$OUT/screenshots/01-launch.png"
check "ถ่ายภาพหน้าจอได้" $?

CRASHES=$(adb logcat -d 2>/dev/null | grep -c "Process: $PKG" || true)
[ "${CRASHES:-0}" -eq 0 ]
check "ไม่มี FATAL EXCEPTION ของ $PKG ใน logcat" $?
adb logcat -d > "$OUT/logcat.txt" 2>/dev/null || true

adb shell am force-stop "$PKG" >/dev/null 2>&1 || true

{
  echo "{"
  echo "  \"package\": \"$PKG\","
  echo "  \"pass\": $([ "$FAIL" -eq 0 ] && echo true || echo false),"
  echo "  \"checks\": {"
  awk -F= 'NR>1{print ","} {printf "    \"%s\": %s", $1, $2}' "$OUT/checks.txt"
  echo ""
  echo "  }"
  echo "}"
} > "$RESULT"
cat "$RESULT"
exit "$FAIL"
