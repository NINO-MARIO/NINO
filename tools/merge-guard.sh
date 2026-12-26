#!/usr/bin/env bash
# ใช้: bash tools/merge-guard.sh <เลข PR>   (ต้องมี gh ที่ล็อกอินแล้ว)
# ตรวจ exact head/base SHA, explicit required checks, PR metadata และ Flux-Sim เฉพาะ path ที่ต้องใช้
set -euo pipefail
PR="${1:?ใช้: merge-guard.sh <เลข PR>}"
REPO="${REPO:-NINO-MARIO/NINO}"
read_meta() {
  gh api "repos/$REPO/pulls/$PR" --jq '[.state, (.draft|tostring), (.changed_files|tostring), .base.ref, .base.sha, .head.sha] | @tsv'
}
META="$(read_meta)"
IFS=$'\t' read -r STATE DRAFT CHANGED BASE BASE_SHA SHA <<< "$META"
BEHIND="$(gh api "repos/$REPO/compare/$BASE...$SHA" --jq '.behind_by')"
FILES="$(gh api --paginate "repos/$REPO/pulls/$PR/files" --jq '.[].filename')"
FILE_COUNT="$(printf '%s\n' "$FILES" | awk 'NF {n++} END {print n+0}')"
if [ "$FILE_COUNT" -ne "$CHANGED" ]; then
  echo "FAIL  อ่านรายการไฟล์ PR ได้ $FILE_COUNT รายการ แต่ GitHub ระบุ changed_files=$CHANGED; ปฏิเสธการตรวจแบบไม่ครบ"
  exit 1
fi
REQUIRE_FLUX_SIM=false
REQUIRE_TRUSTED_PR_SCRIPT_ADMISSION=true
# Bootstrap exception: PR #291 introduces this pull_request_target workflow, so it cannot run from its own base.
if [ "$PR" = "291" ]; then REQUIRE_TRUSTED_PR_SCRIPT_ADMISSION=false; fi
while IFS= read -r path; do
  case "$path" in
    android/*|js/*|github-agent.js|chat.html|index.html|mim/*|tools/ci/prepare-web.sh|tools/ci/sim-test.sh|tools/ci/check-apk-compat.sh|tools/test/apk-compat.test.sh|.github/workflows/android-sim.yml)
      REQUIRE_FLUX_SIM=true ;;
  esac
done <<< "$FILES"
echo "PR #$PR head=${SHA:0:10} base=$BASE base_sha=${BASE_SHA:0:10} state=$STATE draft=$DRAFT changed_files=$CHANGED behind_by=$BEHIND flux_sim_required=$REQUIRE_FLUX_SIM trusted_pr_script_admission_required=$REQUIRE_TRUSTED_PR_SCRIPT_ADMISSION"

CHECKS="$(gh api "repos/$REPO/commits/$SHA/check-runs?per_page=100")"
TOTAL_CHECKS="$(printf '%s' "$CHECKS" | jq -r '.total_count')"
RETURNED_CHECKS="$(printf '%s' "$CHECKS" | jq -r '.check_runs | length')"
if [ "$TOTAL_CHECKS" -ne "$RETURNED_CHECKS" ]; then
  echo "FAIL  check-runs มี $TOTAL_CHECKS รายการ แต่ดึงมาได้ $RETURNED_CHECKS; ปฏิเสธผลตรวจที่อาจไม่ครบ"
  exit 1
fi
printf '%s' "$CHECKS" | node "$(dirname "$0")/merge-guard.js" \
  "--base=$BASE" "--state=$STATE" "--draft=$DRAFT" \
  "--changed-files=$CHANGED" "--behind-by=$BEHIND" \
  "--require-flux-sim=$REQUIRE_FLUX_SIM" "--require-trusted-pr-script-admission=$REQUIRE_TRUSTED_PR_SCRIPT_ADMISSION"

# Close the time-of-check/time-of-use window: PR metadata and check-run state must not move during review.
LATEST_META="$(read_meta)"
if [ "$LATEST_META" != "$META" ]; then
  echo "FAIL  PR head/base/state เปลี่ยนระหว่างตรวจ; กรุณารัน merge guard ใหม่"
  exit 1
fi
LATEST_BEHIND="$(gh api "repos/$REPO/compare/$BASE...$SHA" --jq '.behind_by')"
if [ "$LATEST_BEHIND" -ne 0 ]; then
  echo "FAIL  base เปลี่ยนหรือ PR ตาม main ไม่ทันระหว่างตรวจ (behind_by=$LATEST_BEHIND)"
  exit 1
fi
LATEST_CHECKS="$(gh api "repos/$REPO/commits/$SHA/check-runs?per_page=100")"
LATEST_TOTAL="$(printf '%s' "$LATEST_CHECKS" | jq -r '.total_count')"
LATEST_RETURNED="$(printf '%s' "$LATEST_CHECKS" | jq -r '.check_runs | length')"
if [ "$LATEST_TOTAL" -ne "$LATEST_RETURNED" ]; then
  echo "FAIL  check-runs รอบยืนยันมี $LATEST_TOTAL รายการ แต่ดึงมาได้ $LATEST_RETURNED; ปฏิเสธผลตรวจที่อาจไม่ครบ"
  exit 1
fi
CHECK_SIGNATURE="$(printf '%s' "$CHECKS" | jq -cS '[.check_runs[] | {id,name,status,conclusion,started_at,completed_at}] | sort_by(.id)')"
LATEST_SIGNATURE="$(printf '%s' "$LATEST_CHECKS" | jq -cS '[.check_runs[] | {id,name,status,conclusion,started_at,completed_at}] | sort_by(.id)')"
if [ "$LATEST_TOTAL" -ne "$TOTAL_CHECKS" ] || [ "$LATEST_SIGNATURE" != "$CHECK_SIGNATURE" ]; then
  echo "FAIL  check-run snapshot เปลี่ยนระหว่างตรวจ (มี rerun หรือผลกำลังเปลี่ยน); กรุณารัน merge guard ใหม่"
  exit 1
fi
echo "PASS  PR head/base และ check-run snapshot คงเดิมตลอดการตรวจ และ PR ยังตาม main ทัน"
