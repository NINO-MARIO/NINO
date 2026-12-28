#!/usr/bin/env bash
# ดาวน์โหลดเว็บ zombie-warehouse.onrender.com เก็บไว้ใน games/zombie-warehouse/ เพื่อเปิดในแอป NINO ได้โดยไม่มีเน็ต
#
# รันบนเครื่องที่มีอินเทอร์เน็ต (ต้องมี wget):
#   bash tools/mirror-zombie-warehouse.sh
#
# ถ้าเว็บต้องล็อกอิน: ส่งออกคุกกี้ของเว็บเป็นไฟล์ cookies.txt (รูปแบบ Netscape)
# จากส่วนขยาย "cookies.txt" ของเบราว์เซอร์ แล้วรัน:
#   COOKIES=cookies.txt bash tools/mirror-zombie-warehouse.sh
# สคริปต์นี้ไม่เก็บรหัสผ่านไว้ที่ใดเลย
#
# ถ้าดาวน์โหลดล้มเหลว โฟลเดอร์เดิมจะไม่ถูกแตะ
set -eu
cd "$(dirname "$0")/.."

SITE="${SITE:-https://zombie-warehouse.onrender.com/}"
DEST="games/zombie-warehouse"
HOST="zombie-warehouse.onrender.com"
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

ARGS=(
  --recursive --level=5 --page-requisites --convert-links --adjust-extension
  --no-parent --restrict-file-names=windows
  --domains="$HOST" --https-only --max-redirect=0 --quota=250m --wait=0.3 --random-wait --timeout=30 --tries=2
  --directory-prefix="$TMP" --no-verbose
)
if [ -n "${COOKIES:-}" ]; then
  [ -f "$COOKIES" ] || { echo "ไม่พบไฟล์คุกกี้: $COOKIES"; exit 1; }
  ARGS+=(--load-cookies "$COOKIES")
fi

case "$SITE" in
  "https://zombie-warehouse.onrender.com/"|"https://zombie-warehouse.onrender.com/"*) ;;
  *) echo "::error::SITE must stay on the exact HTTPS host zombie-warehouse.onrender.com"; exit 1 ;;
esac
echo "กำลังดาวน์โหลด $SITE ..."
if ! wget "${ARGS[@]}" "$SITE"; then
  echo "::error::download failed; existing mirror remains untouched"
  exit 1
fi

# wget ตั้งชื่อโฟลเดอร์ตามโฮสต์ (มีพอร์ตจะเปลี่ยนเป็น + ) จึงหาโฟลเดอร์ที่สร้างขึ้นจริง
SRC=$(find "$TMP" -mindepth 1 -maxdepth 1 -type d | head -1)
if [ -z "$SRC" ] || [ ! -f "$SRC/index.html" ]; then
  echo "ไม่ได้ไฟล์หน้าหลัก index.html ยกเลิก ไม่แตะสำเนาเดิม"
  exit 1
fi

# สลับโฟลเดอร์แบบทั้งก้อน: เขียนลง .new ก่อน แล้วค่อยแทนที่
rm -rf "$DEST.new"
mkdir -p "$DEST.new"
cp -R "$SRC/." "$DEST.new/"
rm -rf "$DEST"
mv "$DEST.new" "$DEST"

python3 tools/make-manifests.py >/dev/null
echo "เสร็จแล้ว: $(find "$DEST" -type f ! -name offline-files.json | wc -l) ไฟล์ใน $DEST"
echo "ถ้าเว็บมีไฟล์จากโดเมนอื่น (เช่น CDN) ไฟล์เหล่านั้นจะไม่ถูกเก็บ"
echo "ต่อไป: อัปเดตแอป NINO ให้มีไฟล์นี้ แล้วเปิดแอปออนไลน์หนึ่งครั้งเพื่อให้เก็บลงเครื่อง"
