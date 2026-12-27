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

# Flux-Sim home: ตรวจว่าหน้า launcher ใหม่แสดงข้อมูลจำลองครบและเปิด NINO ได้จริง
adb shell am start -W -n "$PKG/app.nino.SimHomeActivity" > "$OUT/sim-home-launch.txt" 2>&1
grep -q "Status: ok" "$OUT/sim-home-launch.txt"
check "เปิด Flux-Sim home ได้" $?
sleep 3
adb shell uiautomator dump /sdcard/ui-sim-home.xml > /dev/null 2>&1
adb pull /sdcard/ui-sim-home.xml "$OUT/ui-sim-home.xml" > /dev/null 2>&1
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

# เปิดหน้า NINO (MainActivity) ตรงๆ: มี LAUNCHER หลายตัว (ตั้งค่า, ร้านแอป) จึงไม่ใช้ monkey
# อีมูเลเตอร์เพิ่งบูตเสร็จอาจยังไม่รับคำสั่ง จึงลองซ้ำได้ไม่เกิน 3 ครั้ง
# -W รอจนระบบรายงานผล (Status: ok) เก็บผลทุกรอบไว้ตรวจย้อนหลังใน launch-N.txt
for _try in 1 2 3; do
  adb shell am start -W -n "$PKG/app.nino.MainActivity" > "$OUT/launch-$_try.txt" 2>&1
  cat "$OUT/launch-$_try.txt" >> "$OUT/launch.txt"
  grep -q "Status: ok" "$OUT/launch-$_try.txt" && break
  sleep 10
done
# วินิจฉัย: พิมพ์ผล am start และเหตุการณ์ของ ActivityManager ลงล็อก (ไฟล์ใน sim-out ดาวน์โหลดไม่ได้จากภายนอก)
echo "--- am start ครั้งสุดท้าย:"; head -20 "$OUT/launch-$_try.txt" 2>/dev/null
echo "--- ActivityManager/เหตุการณ์ของ $PKG:"; adb logcat -d 2>/dev/null | grep -i "$PKG" | grep -i "start\|crash\|died\|finish\|denied\|error\|kill" | tail -25 | cut -c1-220
echo "--- ps ของ nino:"; adb shell ps -A 2>/dev/null | grep -i nino | head -5
# การเปิดแอปสำเร็จ: am start -W ต้องตอบ Status: ok (ลองซ้ำได้สูงสุด 3 ครั้งด้านบน)
grep -q "Status: ok" "$OUT/launch-$_try.txt" 2>/dev/null
check "เปิด $PKG/MainActivity สำเร็จ (am start -W ตอบ Status: ok)" $?

# CI ปิดแอนิเมชัน ทำให้ WebView เปิดการลดการเคลื่อนไหว อินโทรจึงข้ามไปหน้าโฮมทันทีตามที่ออกแบบ
# (MainActivity จะปิดตัวเมื่อรับ nino://home) จึงเช็กว่าการข้ามเกิดจริง คือ MainActivity ไม่อยู่บนสุด
sleep 5
ACT_OUT=$(adb shell dumpsys activity activities 2>&1)
TOP_NOW=$(grep "topResumedActivity" <<< "$ACT_OUT" | head -1)
if grep -q "$PKG/app.nino.MainActivity" <<< "$TOP_NOW"; then HANDOFF=1; else HANDOFF=0; fi
check "อินโทรข้ามไปหน้าโฮมตามการลดการเคลื่อนไหว (MainActivity ไม่อยู่บนสุด)" $HANDOFF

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
  adb shell uiautomator dump /sdcard/ui-overlay.xml > /dev/null 2>&1
  adb pull /sdcard/ui-overlay.xml "$OUT/ui-overlay.xml" > /dev/null 2>&1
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
    sleep 2
  else
    break
  fi
done
# หาไอคอน NINO จาก uiautomator แล้วแตะกลางไอคอน
TX=0; TY=0
for _dump in 1 2 3; do
adb shell uiautomator dump /sdcard/ui-home.xml > /dev/null 2>&1
adb pull /sdcard/ui-home.xml "$OUT/ui-home.xml" > /dev/null 2>&1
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
# Poll only read-only activity state. Stop immediately when the guard confirms a lost transport.
for i in $(seq 1 12); do
  TOP=$(topname)
  grep -q "HomeActivity" <<< "$TOP" && break
  nino_adb_is_unavailable && break
  sleep 5
done
sleep 3
TAPS=0
# A tap is state-changing: dispatch it once only. An ambiguous transport result is never replayed.
if [ "${TX:-0}" -gt 0 ] && ! nino_adb_is_unavailable; then
  if adb shell input tap "$TX" "$TY"; then
    TAPS=1
  else
    echo "::error::NINO icon tap failed or became ambiguous; the tap will not be replayed"
  fi
fi
if [ "$TAPS" -eq 1 ] && ! nino_adb_is_unavailable; then
  for i in $(seq 1 12); do
    sleep 5
    TOP=$(topname)
    grep -q "MainActivity" <<< "$TOP" && break
    nino_adb_is_unavailable && break
  done
fi
echo "แตะที่ x=$TX y=$TY จำนวนครั้งที่ส่งสำเร็จ=$TAPS"
echo "tap_attempts=$TAPS" >> "$OUT/checks.txt"

if nino_adb_is_unavailable; then
  echo "::error::ADB transport unavailable; follow-up device assertions are unverified"
  : > "$OUT/activities.txt"
  : > "$OUT/ui-after-tap.xml"
  : > "$OUT/screenshots/02-nino.png"
  : > "$OUT/home-set.txt"
  : > "$OUT/activities-home.txt"
  check "แตะไอคอน NINO แล้วหน้า NINO (MainActivity) ขึ้นเป็นหน้าบนสุด" 1
  check "หน้า NINO โหลดได้ (มี WebView และไม่มีหน้าข้อผิดพลาด)" 1
  check "กดโฮมแล้วหน้าโฮมของ NINO (HomeActivity) กลับมาเป็นหน้าบนสุด" 1
else
  sleep 3
  adb shell dumpsys activity activities > "$OUT/activities.txt" 2>&1
  adb shell uiautomator dump /sdcard/ui-after.xml > /dev/null 2>&1
  adb pull /sdcard/ui-after.xml "$OUT/ui-after-tap.xml" > /dev/null 2>&1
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
  PAGE_ERR=$(grep -c "Webpage not available\\|ERR_" "$OUT/ui-after-tap.xml" 2>/dev/null || true)
  WV=$(grep -c "android.webkit.WebView" "$OUT/ui-after-tap.xml" 2>/dev/null || true)
  [ "${PAGE_ERR:-1}" -eq 0 ] && [ "${WV:-0}" -gt 0 ]
  check "หน้า NINO โหลดได้ (มี WebView และไม่มีหน้าข้อผิดพลาด)" $?

  # A6 หน้าแรก: ตั้งหน้าโฮมของ NINO เป็นหน้าแรกชั่วคราวบน emulator แล้วเปิดหน้าอื่นก่อน
  adb shell cmd package set-home-activity "$PKG/app.nino.HomeActivity" > "$OUT/home-set.txt" 2>&1
  adb shell am start -a android.settings.SETTINGS > /dev/null 2>&1
  sleep 4
  adb shell input keyevent KEYCODE_HOME
  sleep 6
  adb shell dumpsys activity activities > "$OUT/activities-home.txt" 2>&1
  grep -E "topResumedActivity" "$OUT/activities-home.txt" | head -1 | cut -c1-220 || true
  grep -q "$PKG/app.nino.HomeActivity" <(grep -E "topResumedActivity" "$OUT/activities-home.txt")
  check "กดโฮมแล้วหน้าโฮมของ NINO (HomeActivity) กลับมาเป็นหน้าบนสุด" $?
fi

if nino_adb_is_unavailable; then
  check "ไม่มี FATAL EXCEPTION ของ $PKG ใน logcat" 1
  : > "$OUT/logcat.txt"
else
  CRASHES=$(adb logcat -d 2>/dev/null | grep -c "Process: $PKG" || true)
  [ "${CRASHES:-0}" -eq 0 ]
  check "ไม่มี FATAL EXCEPTION ของ $PKG ใน logcat" $?
  adb logcat -d > "$OUT/logcat.txt" 2>/dev/null || true
  adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
fi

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
