#!/usr/bin/env bash
# ใช้: bash tools/merge-guard.sh <เลข PR>   (ต้องมี gh ที่ล็อกอินแล้ว)
# ตรวจ PR ที่เปิดและไม่ใช่ Draft, มี diff, base=main ล่าสุด (behind_by=0) และ check-runs ของ head SHA ก่อนรวม
set -eu
PR="${1:?ใช้: merge-guard.sh <เลข PR>}"
REPO="${REPO:-NINO-MARIO/NINO}"
META=$(gh api "repos/$REPO/pulls/$PR" --jq '[.state, (.draft|tostring), (.changed_files|tostring), .base.ref, .head.sha] | @tsv')
IFS=$'\t' read -r STATE DRAFT CHANGED BASE SHA <<< "$META"
BEHIND=$(gh api "repos/$REPO/compare/$BASE...$SHA" --jq '.behind_by')
echo "PR #$PR head=${SHA:0:10} base=$BASE state=$STATE draft=$DRAFT changed_files=$CHANGED behind_by=$BEHIND"
gh api "repos/$REPO/commits/$SHA/check-runs?per_page=100" | node "$(dirname "$0")/merge-guard.js" "--base=$BASE" "--state=$STATE" "--draft=$DRAFT" "--changed-files=$CHANGED" "--behind-by=$BEHIND"
