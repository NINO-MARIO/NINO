#!/usr/bin/env bash
# ใช้: bash tools/merge-guard.sh <เลข PR>   (ต้องมี gh ที่ล็อกอินแล้ว)
# ตรวจ PR ที่เปิดและไม่ใช่ Draft, มี diff, base=main ล่าสุด (behind_by=0) และ check-runs ของ head SHA ก่อนรวม
set -eu
PR="${1:?ใช้: merge-guard.sh <เลข PR>}"
REPO="${REPO:-NINO-MARIO/NINO}"
META=$(gh api "repos/$REPO/pulls/$PR" --jq '[.state, (.draft|tostring), (.changed_files|tostring), .base.ref, .head.sha] | @tsv')
IFS=$'\t' read -r STATE DRAFT CHANGED BASE SHA <<< "$META"
BEHIND=$(gh api "repos/$REPO/compare/$BASE...$SHA" --jq '.behind_by')
FILES=$(gh api --paginate "repos/$REPO/pulls/$PR/files" --jq '.[].filename')
FILE_COUNT=$(printf '%s\\n' "$FILES" | awk 'NF {n++} END {print n+0}')
if [ "$FILE_COUNT" -ne "$CHANGED" ]; then
  echo "FAIL  อ่านรายการไฟล์ PR ได้ $FILE_COUNT รายการ แต่ GitHub ระบุ changed_files=$CHANGED; ปฏิเสธการตรวจแบบไม่ครบ"
  exit 1
fi
REQUIRE_FLUX_SIM=false
while IFS= read -r path; do
  case "$path" in
    android/*|js/*|github-agent.js|chat.html|index.html|mim/*|tools/ci/prepare-web.sh|tools/ci/sim-test.sh|tools/ci/check-apk-compat.sh|tools/test/apk-compat.test.sh|.github/workflows/android-sim.yml)
      REQUIRE_FLUX_SIM=true ;;
  esac
done <<< "$FILES"
echo "PR #$PR head=${SHA:0:10} base=$BASE state=$STATE draft=$DRAFT changed_files=$CHANGED behind_by=$BEHIND flux_sim_required=$REQUIRE_FLUX_SIM"
gh api "repos/$REPO/commits/$SHA/check-runs?per_page=100" | node "$(dirname "$0")/merge-guard.js" "--base=$BASE" "--state=$STATE" "--draft=$DRAFT" "--changed-files=$CHANGED" "--behind-by=$BEHIND" "--require-flux-sim=$REQUIRE_FLUX_SIM"
