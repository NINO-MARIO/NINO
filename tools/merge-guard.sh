#!/usr/bin/env bash
# ใช้: bash tools/merge-guard.sh <เลข PR>   (ต้องมี gh ที่ล็อกอินแล้ว)
# ตรวจ check-runs ของ head commit และฐานของ PR (ต้องเป็น main) ก่อนรวมทุกครั้ง ถ้าไม่ผ่านให้ไม่รวม
set -eu
PR="${1:?ใช้: merge-guard.sh <เลข PR>}"
REPO="${REPO:-NINO-MARIO/NINO}"
META=$(gh api "repos/$REPO/pulls/$PR" --jq '[.state, (.draft|tostring), (.changed_files|tostring), .base.ref, .head.sha] | @tsv')
IFS=$'\t' read -r STATE DRAFT CHANGED BASE SHA <<< "$META"
echo "PR #$PR head=${SHA:0:10} base=$BASE state=$STATE draft=$DRAFT changed_files=$CHANGED"
gh api "repos/$REPO/commits/$SHA/check-runs?per_page=100" | node "$(dirname "$0")/merge-guard.js" "--base=$BASE" "--state=$STATE" "--draft=$DRAFT" "--changed-files=$CHANGED"
