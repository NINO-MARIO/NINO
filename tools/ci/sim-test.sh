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
# เช็กตอนยังอยู่ในอินโทร: อินโทรส่งตัวเองกลับหน้าโฮมเมื่อครบ 15 วินาที (js/intro-lobby.js OVERALL_TIMEOUT_MS)
# แล้ว MainActivity จะปิดตัวตามที่ออกแบบ จึงต้องเช็กภายในช่วงนั้น และพิมพ์ผลลงล็อกเสมอ
sleep 3
ACT_OK=1
for _w in 1 2 3 4; do
  ACT_OUT=$(adb shell dumpsys activity activities 2>&1)
  if grep -q "$PKG" <<< "$ACT_OUT"; then ACT_OK=0; break; fi
  sleep 2
done
echo "--- dumpsys activity ยาว ${#ACT_OUT} ตัวอักษร; บรรทัดของ $PKG:"
grep "$PKG" <<< "$ACT_OUT" | head -3 | cut -c1-200
[ "$ACT_OK" -ne 0 ] && { echo "--- ไม่พบ $PKG ต้นของผล:"; head -c 400 <<< "$ACT_OUT"; echo; }
check "หน้าของ $PKG อยู่ในสแต็กกิจกรรม" $ACT_OK
sleep 25

# ใช้ตัวแปรแทนการต่อท่อ: grep -q ปิดท่อก่อนกำหนดทำให้ pipefail นับเป็นล้มเหลวทั้งที่เจอแล้ว
PS_OUT=$(adb shell ps -A 2>/dev/null)
grep -q "$PKG" <<< "$PS_OUT"
check "กระบวนการ $PKG ยังทำงานหลังเปิด 25 วินาที" $?


adb exec-out screencap -p > "$OUT/screenshots/01-launch.png"
check "ถ่ายภาพหน้าจอได้" $?

# หน้าโฮม: ตั้ง HomeActivity เป็นหน้าแรกชั่วคราวบน emulator (ไม่ใช่เครื่องผู้ใช้) แล้วกดโฮม
adb shell cmd package set-home-activity "$PKG/app.nino.HomeActivity" > "$OUT/home-set-early.txt" 2>&1
adb shell input keyevent KEYCODE_HOME
sleep 6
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
# รอให้หน้าโฮมเป็นหน้าบนสุดและมีโฟกัสก่อนแตะ (ไม่งั้นการแตะอาจหายไป)
for i in $(seq 1 12); do TOP=$(topname); grep -q "HomeActivity" <<< "$TOP" && break; sleep 5; done
sleep 3
TAPS=0
for t in 1 2 3; do
  [ "${TX:-0}" -gt 0 ] || break
  adb shell input tap "$TX" "$TY"; TAPS=$t
  sleep 12
  TOP=$(topname); grep -q "MainActivity" <<< "$TOP" && break
done
echo "แตะที่ x=$TX y=$TY จำนวนครั้งที่แตะ=$TAPS"
sleep 3
adb shell dumpsys activity activities > "$OUT/activities.txt" 2>&1
echo "tap_attempts=$TAPS" >> "$OUT/checks.txt"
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
