#!/usr/bin/env bash
# Flux-Sim (ระยะ A4): ติดตั้ง app.nino.sim บน emulator แล้วตรวจว่าแอปเปิดขึ้น ไม่มี crash และเก็บภาพหน้าจอ
# รันโดย reactivecircus/android-emulator-runner หลัง emulator บูตเสร็จ ผลอยู่ใน $OUT/result.json
set -uo pipefail
# Route every ADB command through the bounded, no-replay transport guard.
# This keeps a transient disconnect from turning an uncertain tap into a false pass.
source "$(dirname "$0")/lib/adb-guard.sh"
# TCG can make read-only Activity snapshots slower; keep this bounded by the guard's 60s maximum.
ADB_ACTIVITY_TIMEOUT=30
export ADB_ACTIVITY_TIMEOUT
nino_adb_guard_init
trap nino_adb_guard_cleanup EXIT
if ! nino_adb_wait_for_device; then
  echo "::error::Flux-Sim emulator did not become ready; refusing to run UI checks"
  exit 1
fi
OUT="${SIM_OUT:-sim-out}"
PKG="app.nino.sim"
mkdir -p "$OUT/screenshots"
RESULT="$OUT/result.json"
FAIL=0
check() { # check <ชื่อ> <0 ถ้าผ่าน>
  if [ "$2" -eq 0 ]; then echo "ผ่าน: $1"; else echo "ไม่ผ่าน: $1"; FAIL=1; fi
  echo "$1=$([ "$2" -eq 0 ] && echo true || echo false)" >> "$OUT/checks.txt"
}

# Query package state only through read-only Package Manager calls. Unknown is not
# treated as absent, so an install is never replayed while its outcome is uncertain.
package_state() {
  PACKAGE_STATE=unknown
  local _try
  for _try in 1 2 3 4 5 6; do
    NINO_ADB_COMMAND_TIMEOUT=30 adb shell cmd package list packages "$PKG" > "$OUT/package-state.txt" 2>&1
    PACKAGE_STATE_RC=$?
    if [ "$PACKAGE_STATE_RC" -eq 0 ] && ! grep -Eqi "Failure calling service package|Broken pipe" "$OUT/package-state.txt"; then
      if grep -Fxq "package:$PKG" "$OUT/package-state.txt"; then
        PACKAGE_STATE=installed
      else
        PACKAGE_STATE=absent
      fi
      return 0
    fi
    sleep 5
  done
  return 1
}

# Capture UI XML with explicit command bounds and fail before parsers can read a
# missing file. UI dumps are read-only/idempotent; failed dumps are never replayed.
capture_ui_dump() {
  local remote_path="$1" local_path="$2" log_path="$3" label="$4"
  NINO_ADB_COMMAND_TIMEOUT=60 adb shell uiautomator dump "$remote_path" > "$log_path" 2>&1
  local dump_rc=$?
  if [ "$dump_rc" -ne 0 ]; then
    check "$label" 1
    echo "::error::UIAutomator dump failed; refusing to parse missing UI evidence"
    return 1
  fi
  adb pull "$remote_path" "$local_path" >> "$log_path" 2>&1
  local pull_rc=$?
  if [ "$pull_rc" -ne 0 ] || [ ! -s "$local_path" ]; then
    check "$label" 1
    echo "::error::UIAutomator evidence could not be retrieved as a non-empty file"
    return 1
  fi
  return 0
}

collect_start_diagnostics() {
  adb logcat -d -v time > "$OUT/start-failure-logcat.txt" 2>&1 || true
  adb shell dumpsys activity activities > "$OUT/start-failure-activities.txt" 2>&1 || true
  adb shell ps -A > "$OUT/start-failure-processes.txt" 2>&1 || true
}
: > "$OUT/checks.txt"

APK=$(find android/app/build/outputs/apk/sim -name '*.apk' 2>/dev/null | head -n 1)
if [ -z "$APK" ]; then echo "ไม่พบ APK ของ sim"; exit 1; fi
echo "APK: $APK"

adb logcat -c
# The 68MB sim APK can take several minutes to install on the software-emulated TCG device.
# The guard permits a 300s command-scoped bound only for adb install; other ADB calls retain the session default.
# Wait for Package Manager to respond before changing package state.
if ! package_state; then
  check "Package Manager service พร้อมตอบสนอง" 1
  echo "::error::Package Manager did not become responsive; refusing to install into an unknown state"
  collect_start_diagnostics
  exit 1
fi
check "Package Manager service พร้อมตอบสนอง" 0

: > "$OUT/install-metadata.txt"
INSTALL_ATTEMPTS=0
run_install() {
  INSTALL_ATTEMPTS=$((INSTALL_ATTEMPTS + 1))
  local install_output="$OUT/install.txt"
  [ "$INSTALL_ATTEMPTS" -eq 1 ] || install_output="$OUT/install-retry.txt"
  local install_started=$SECONDS
  NINO_ADB_COMMAND_TIMEOUT=300 adb install -r "$APK" > "$install_output" 2>&1
  INSTALL_RC=$?
  INSTALL_ELAPSED=$((SECONDS - install_started))
  printf 'attempt=%s\nrc=%s\nelapsed_seconds=%s\n' "$INSTALL_ATTEMPTS" "$INSTALL_RC" "$INSTALL_ELAPSED" >> "$OUT/install-metadata.txt"
}

# The guard never replays install. A single script-level retry is allowed only
# after Package Manager positively confirms the package is absent.
run_install
if ! package_state; then
  check "Package Manager ยืนยันสถานะแพ็กเกจได้" 1
  echo "::error::Install result is uncertain because Package Manager state is unavailable; refusing to replay install"
  collect_start_diagnostics
  exit 1
fi
if [ "$PACKAGE_STATE" = "absent" ] && [ "$INSTALL_ATTEMPTS" -eq 1 ]; then
  echo "::warning::Package Manager confirms $PKG is absent after the first install attempt; one verified retry is allowed"
  run_install
  if ! package_state; then
    check "Package Manager ยืนยันสถานะแพ็กเกจหลัง retry ได้" 1
    echo "::error::Package Manager state is unknown after the verified retry; refusing further install attempts"
    collect_start_diagnostics
    exit 1
  fi
fi
if [ "$PACKAGE_STATE" = "installed" ]; then
  check "Package Manager ยืนยันว่าติดตั้ง $PKG แล้ว" 0
  if [ "$INSTALL_RC" -ne 0 ]; then
    echo "::warning::adb install returned $INSTALL_RC, but Package Manager confirms the package is installed; continuing from verified state"
  fi
else
  check "Package Manager ยืนยันว่าติดตั้ง $PKG แล้ว" 1
  echo "::error::Package Manager confirms $PKG is absent after the bounded install attempt"
  collect_start_diagnostics
  exit 1
fi

NINO_ADB_COMMAND_TIMEOUT=30 adb shell pm path "$PKG" > "$OUT/package-path.txt" 2>&1
PACKAGE_PATH_RC=$?
if [ "$PACKAGE_PATH_RC" -eq 0 ] && grep -q '^package:' "$OUT/package-path.txt"; then
  check "Package Manager คืน path ของ $PKG ได้" 0
else
  check "Package Manager คืน path ของ $PKG ได้" 1
  echo "::error::Package Manager did not return an installed APK path"
  collect_start_diagnostics
  exit 1
fi

# Flux-Sim home: start once, then verify the real resumed Activity with read-only snapshots.
NINO_ADB_COMMAND_TIMEOUT=60 adb shell am start -n "$PKG/app.nino.SimHomeActivity" > "$OUT/sim-home-launch.txt" 2>&1
SIM_HOME_RC=$?
if [ "$SIM_HOME_RC" -ne 0 ]; then
  check "ส่งคำสั่งเปิด Flux-Sim home ได้" 1
  echo "::error::SimHomeActivity start command failed"
  collect_start_diagnostics
  exit 1
fi
check "ส่งคำสั่งเปิด Flux-Sim home ได้" 0
SIM_HOME_TOP=1
for _try in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15; do
  ACT_OUT=$(adb shell dumpsys activity activities 2>&1)
  TOP_NOW=$(grep "topResumedActivity" <<< "$ACT_OUT" | head -1)
  if grep -Fq "$PKG/" <<< "$TOP_NOW" && grep -q "SimHomeActivity" <<< "$TOP_NOW"; then
    SIM_HOME_TOP=0
    break
  fi
  sleep 2
done
check "Flux-Sim home เป็น Activity ที่กำลังแสดง" "$SIM_HOME_TOP"
if [ "$SIM_HOME_TOP" -ne 0 ]; then
  echo "::error::SimHomeActivity did not become the resumed Activity within 30s"
  collect_start_diagnostics
  exit 1
fi
sleep 3
if ! capture_ui_dump /sdcard/ui-sim-home.xml "$OUT/ui-sim-home.xml" "$OUT/ui-sim-home-dump.txt" "อ่าน UI Flux-Sim home ได้"; then
  exit 1
fi
python3 - "$OUT/ui-sim-home.xml" <<'PY'
import re, sys
s = open(sys.argv[1], encoding="utf-8").read()
checks = {
    "แบรนด์ NINO แสดงบนหน้า Sim": 'text="NINO"' in s,
    "ป้าย SIMULATION HOME แสดง": 'SIMULATION HOME' in s,
    "สถานะ TEST BUILD และ OTA OFF แสดง": 'TEST BUILD' in s and 'OTA OFF' in s,
    "ปุ่มเปิด NINO เข้าถึงได้": 'content-desc="เปิด NINO"' in s,
}
m = re.search(r'content-desc="เปิด NINO"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', s)
if not m:
    m = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"[^>]*content-desc="เปิด NINO"', s)
with open(sys.argv[1] + ".tap", "w", encoding="utf-8") as f:
    if m:
        x1, y1, x2, y2 = map(int, m.groups())
        f.write(f"{(x1+x2)//2} {(y1+y2)//2}\n")
with open(sys.argv[1] + ".checks", "w", encoding="utf-8") as f:
    for name, ok in checks.items():
        print(("ผ่าน: " if ok else "ไม่ผ่าน: ") + name)
        f.write(name + "=" + ("true" if ok else "false") + "\n")
sys.exit(0 if all(checks.values()) and m else 1)
PY
check "Flux-Sim home แสดงองค์ประกอบหลักครบ" $?
adb exec-out screencap -p > "$OUT/screenshots/00-sim-home.png"
check "บันทึกภาพหน้า Flux-Sim home ได้" $?
read -r SX SY < "$OUT/ui-sim-home.xml.tap"
adb shell input tap "$SX" "$SY"
# Activity transitions can take a few seconds on a cold emulator. Poll the actual
# resumed activity instead of making one timing-sensitive snapshot.
SIM_OPEN=1
for _try in 1 2 3 4 5 6; do
  SIM_TOP=$(adb shell dumpsys activity activities 2>&1 | grep "topResumedActivity" | head -1)
  echo "หลังแตะการ์ด NINO (ครั้งที่ $_try): $SIM_TOP"
  if grep -Eq "$PKG/app.nino.(MainActivity|HomeActivity)" <<< "$SIM_TOP"; then
    SIM_OPEN=0
    break
  fi
  sleep 2
done
check "แตะการ์ด NINO จากหน้า Sim แล้วเข้าสู่แอป NINO ได้" "$SIM_OPEN"

# Start MainActivity once without -W; verify the actual resumed Activity instead of waiting for idle.
NINO_ADB_COMMAND_TIMEOUT=60 adb shell am start -n "$PKG/app.nino.MainActivity" > "$OUT/launch.txt" 2>&1
LAUNCH_RC=$?
if [ "$LAUNCH_RC" -ne 0 ]; then
  check "ส่งคำสั่งเปิด MainActivity ได้" 1
  echo "::error::MainActivity start command failed; refusing to replay an uncertain Activity start"
  collect_start_diagnostics
  exit 1
fi
check "ส่งคำสั่งเปิด MainActivity ได้" 0

NINO_VISIBLE=1
for _try in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15; do
  ACT_OUT=$(adb shell dumpsys activity activities 2>&1)
  TOP_NOW=$(grep "topResumedActivity" <<< "$ACT_OUT" | head -1)
  if grep -Fq "$PKG/" <<< "$TOP_NOW" && { grep -q "MainActivity" <<< "$TOP_NOW" || grep -q "HomeActivity" <<< "$TOP_NOW"; }; then
    NINO_VISIBLE=0
    break
  fi
  sleep 2
done
check "Activity ของ NINO ขึ้นเป็นหน้าบนสุดหลังเปิด MainActivity" "$NINO_VISIBLE"
if [ "$NINO_VISIBLE" -ne 0 ]; then
  echo "::error::Neither MainActivity nor HomeActivity became resumed within 30s"
  collect_start_diagnostics
  exit 1
fi

HANDOFF=1
for _try in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15; do
  ACT_OUT=$(adb shell dumpsys activity activities 2>&1)
  TOP_NOW=$(grep "topResumedActivity" <<< "$ACT_OUT" | head -1)
  if grep -Fq "$PKG/" <<< "$TOP_NOW" && grep -q "HomeActivity" <<< "$TOP_NOW"; then
    HANDOFF=0
    break
  fi
  sleep 2
done
check "MainActivity ส่งต่อไป HomeActivity" "$HANDOFF"
if [ "$HANDOFF" -ne 0 ]; then
  echo "::error::HomeActivity did not become resumed after MainActivity start"
  collect_start_diagnostics
  exit 1
fi

sleep 20


adb exec-out screencap -p > "$OUT/screenshots/01-launch.png"
check "ถ่ายภาพหน้าจอได้" $?

# หน้าโฮม: ตั้ง HomeActivity เป็นหน้าแรกชั่วคราวบน emulator (ไม่ใช่เครื่องผู้ใช้) แล้วกดโฮม
adb shell cmd package set-home-activity "$PKG/app.nino.HomeActivity" > "$OUT/home-set-early.txt" 2>&1
adb shell input keyevent KEYCODE_HOME
sleep 6
# Android 15 may show a system immersive-mode confirmation over the launcher.
# Dismiss only that exact system overlay before inspecting the NINO launcher icon.
for _overlay in 1 2 3; do
  if ! capture_ui_dump /sdcard/ui-overlay.xml "$OUT/ui-overlay.xml" "$OUT/ui-overlay-dump.txt" "อ่าน UI overlay ได้"; then exit 1; fi
  read -r OX OY < <(python3 - "$OUT/ui-overlay.xml" <<'PY'
import re, sys
s = open(sys.argv[1], encoding="utf-8").read()
if 'Viewing full screen' not in s or 'Got it' not in s:
    print("0 0")
else:
    bounds = r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"'
    m = re.search(r'text="Got it"[^>]*' + bounds, s) or re.search(bounds + r'[^>]*text="Got it"', s)
    if not m:
        print("0 0")
    else:
        x1, y1, x2, y2 = map(int, m.groups())
        print((x1 + x2) // 2, (y1 + y2) // 2)
PY
)
  if [ "${OX:-0}" -gt 0 ] && [ "${OY:-0}" -gt 0 ]; then
    echo "ปิด Android immersive confirmation overlay ที่ x=$OX y=$OY"
    adb shell input tap "$OX" "$OY"
    OVERLAY_TAP_RC=$?
    if [ "$OVERLAY_TAP_RC" -ne 0 ]; then
      echo "::warning::Overlay tap result uncertain; refusing to replay it"
      break
    fi
    sleep 2
  else
    break
  fi
done
# หาไอคอน NINO จาก uiautomator แล้วแตะกลางไอคอน
TX=0; TY=0
for _dump in 1 2 3; do
if ! capture_ui_dump /sdcard/ui-home.xml "$OUT/ui-home.xml" "$OUT/ui-home-dump.txt" "อ่าน UI หน้าโฮมได้"; then exit 1; fi
read -r TX TY < <(python3 - "$OUT/ui-home.xml" <<'PY'
import re, sys
s = open(sys.argv[1], encoding="utf-8").read()
m = re.search(r'text="NINO"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', s) \
    or re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"[^>]*text="NINO"', s)
if not m:
    print("0 0")
else:
    x1, y1, x2, y2 = map(int, m.groups())
    print((x1 + x2) // 2, (y1 + y2) // 2)
PY
)
  [ "${TX:-0}" -gt 0 ] && [ "${TY:-0}" -gt 0 ] && break
  sleep 5
done
[ "${TX:-0}" -gt 0 ] && [ "${TY:-0}" -gt 0 ]
check "หาไอคอน NINO บนหน้าโฮมได้" $?
topname() { adb shell dumpsys activity activities 2>/dev/null | grep "topResumedActivity" | head -1; }
# รอให้หน้าโฮมเป็นหน้าบนสุดและมีโฟกัสก่อนแตะ (ไม่งั้นการแตะอาจหายไป)
for i in $(seq 1 12); do TOP=$(topname); grep -q "HomeActivity" <<< "$TOP" && break; sleep 5; done
sleep 3
TAPS=0
TAP_RC=1
if [ "${TX:-0}" -gt 0 ] && [ "${TY:-0}" -gt 0 ]; then
  adb shell input tap "$TX" "$TY"
  TAP_RC=$?
  TAPS=1
fi
if [ "$TAP_RC" -eq 0 ]; then TAP_OK=0; else TAP_OK=1; fi
check "ส่งคำสั่งแตะไอคอน NINO เพียงครั้งเดียวสำเร็จ" "$TAP_OK"
# Observe the result of that single tap; never issue another tap after an uncertain result.
for i in $(seq 1 12); do
  TOP=$(topname)
  grep -q "MainActivity" <<< "$TOP" && break
  sleep 5
done
echo "แตะที่ x=$TX y=$TY จำนวนครั้งที่แตะ=$TAPS"
sleep 3
adb shell dumpsys activity activities > "$OUT/activities.txt" 2>&1
echo "tap_attempts=$TAPS" >> "$OUT/checks.txt"
if ! capture_ui_dump /sdcard/ui-after.xml "$OUT/ui-after-tap.xml" "$OUT/ui-after-tap-dump.txt" "อ่าน UI หลังแตะ NINO ได้"; then exit 1; fi
echo "--- หลังแตะ: กิจกรรมที่กำลังทำงาน"
grep -E "mResumedActivity|topResumedActivity" "$OUT/activities.txt" | cut -c1-220 || true
echo "--- หลังแตะ: ข้อความบนหน้าจอ"
python3 - "$OUT/ui-after-tap.xml" <<'PY' || true
import re, sys
s = open(sys.argv[1], encoding="utf-8").read()
print(" | ".join(t for t in re.findall(r'text="([^"]+)"', s) if t)[:600])
PY
grep -q "MainActivity" <(grep -E "mResumedActivity|topResumedActivity" "$OUT/activities.txt")
check "แตะไอคอน NINO แล้วหน้า NINO (MainActivity) ขึ้นเป็นหน้าบนสุด" $?
adb exec-out screencap -p > "$OUT/screenshots/02-nino.png"
# หน้า NINO ต้องโหลดจริง: มี WebView และไม่มีหน้าแจ้งข้อผิดพลาดของ WebView
PAGE_ERR=$(grep -c "Webpage not available\|ERR_" "$OUT/ui-after-tap.xml" 2>/dev/null || true)
WV=$(grep -c "android.webkit.WebView" "$OUT/ui-after-tap.xml" 2>/dev/null || true)
[ "${PAGE_ERR:-1}" -eq 0 ] && [ "${WV:-0}" -gt 0 ]
check "หน้า NINO โหลดได้ (มี WebView และไม่มีหน้าข้อผิดพลาด)" $?

# A6 หน้าแรก: ตั้งหน้าโฮมของ NINO (HomeActivity, H2a) เป็นหน้าแรกชั่วคราวบน emulator (ไม่ใช่เครื่องผู้ใช้) แล้วเปิดหน้าอื่นก่อน
# จากนั้นกดโฮมต้องพากลับมาที่ NINO เป็นหน้าบนสุด
adb shell cmd package set-home-activity "$PKG/app.nino.HomeActivity" > "$OUT/home-set.txt" 2>&1
adb shell am start -a android.settings.SETTINGS > /dev/null 2>&1
sleep 4
adb shell input keyevent KEYCODE_HOME
sleep 6
adb shell dumpsys activity activities > "$OUT/activities-home.txt" 2>&1
grep -E "topResumedActivity" "$OUT/activities-home.txt" | head -1 | cut -c1-220 || true
grep -q "$PKG/app.nino.HomeActivity" <(grep -E "topResumedActivity" "$OUT/activities-home.txt")
check "กดโฮมแล้วหน้าโฮมของ NINO (HomeActivity) กลับมาเป็นหน้าบนสุด" $?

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
