#!/usr/bin/env bash
# ใช้: bash tools/merge-guard.sh <เลข PR>   (ต้องมี gh ที่ล็อกอินแล้ว)
# ตรวจ check-runs ของ head commit ของ PR ก่อนรวมทุกครั้ง ถ้าไม่ผ่านให้ไม่รวม
set -eu
PR="${1:?ใช้: merge-guard.sh <เลข PR>}"
REPO="${REPO:-NINO-MARIO/NINO}"
SHA=$(gh api "repos/$REPO/pulls/$PR" --jq '.head.sha')
echo "PR #$PR head=${SHA:0:10}"
gh api "repos/$REPO/commits/$SHA/check-runs?per_page=100" | node "$(dirname "$0")/merge-guard.js"
