#!/usr/bin/env bash
# Use: bash tools/merge-guard.sh <PR number>
# Proves current-base ancestry, fetches every exact-head check page, and rechecks snapshots.
set -euo pipefail
PR="${1:?ใช้: merge-guard.sh <เลข PR>}"
REPO="${REPO:-NINO-MARIO/NINO}"

read_meta() {
  gh api "repos/$REPO/pulls/$PR" --jq '[.state, (.draft|tostring), (.changed_files|tostring), .base.ref, .base.sha, .head.sha, (.mergeable|tostring)] | @tsv'
}
read_compare() {
  gh api "repos/$REPO/compare/$BASE...$SHA" --jq '[.ahead_by|tostring, .behind_by|tostring, .merge_base_commit.sha] | @tsv'
}
read_checks() {
  gh api --paginate --slurp "repos/$REPO/commits/$SHA/check-runs?per_page=100" |
    jq '{total_count: (map(.total_count) | max), check_runs: [.[] | .check_runs[]]}'
}

META="$(read_meta)"
IFS=
if [ "$BASE" != "main" ]; then
  echo "FAIL  PR base=$BASE; only main is an allowed base"
  exit 1
fi

COMPARE="$(read_compare)"
IFS=$'\t' read -r AHEAD BEHIND MERGE_BASE_SHA <<< "$COMPARE"
if [ "$AHEAD" -lt 1 ] || [ "$BEHIND" -ne 0 ] || [ "$MERGE_BASE_SHA" != "$BASE_SHA" ]; then
  echo "FAIL  ancestry not proven: ahead_by=$AHEAD behind_by=$BEHIND merge_base=${MERGE_BASE_SHA:0:10} base=${BASE_SHA:0:10}"
  exit 1
fi

FILES="$(gh api --paginate "repos/$REPO/pulls/$PR/files" --jq '.[].filename')"
FILE_COUNT="$(printf '%s\n' "$FILES" | awk 'NF {n++} END {print n+0}')"
if [ "$FILE_COUNT" -ne "$CHANGED" ]; then
  echo "FAIL  PR file list is incomplete: got $FILE_COUNT, GitHub reports $CHANGED"
  exit 1
fi

REQUIRE_FLUX_SIM=false
REQUIRE_NDS_BROWSER=false
while IFS= read -r path; do
  case "$path" in
    android/*|chat.html|index.html|github-agent.js|js/native-bridge.js|js/ota.js|js/boot.js|js/intro-lobby.js|js/term.js|js/agent-launch.js|.github/workflows/android-sim.yml|tools/ci/prepare-web.sh|tools/ci/sim-test.sh|tools/ci/check-apk-compat.sh|tools/test/apk-compat.test.sh|tools/ci/lib/adb-guard.sh)
      REQUIRE_FLUX_SIM=true ;;
  esac
  # Mirror the existing NDS browser workflow's pull_request path filter.
  case "$path" in
    games/nds/*|tools/test/nds-*.test.js|tools/nds-rust/*|android/*|js/*|mim/*|.github/workflows/nds-room-tests.yml|tools/file-roles.json|docs/CI_EXTENDED_TOOLCHAIN.md)
      REQUIRE_NDS_BROWSER=true ;;
  esac
done <<< "$FILES"

echo "PR #$PR head=${SHA:0:10} base=$BASE base_sha=${BASE_SHA:0:10} merge_base=${MERGE_BASE_SHA:0:10} ahead_by=$AHEAD behind_by=$BEHIND changed_files=$CHANGED flux_sim_required=$REQUIRE_FLUX_SIM nds_browser_required=$REQUIRE_NDS_BROWSER mergeable=$MERGEABLE"

CHECKS="$(read_checks)"
TOTAL_CHECKS="$(printf '%s' "$CHECKS" | jq -r '.total_count')"
RETURNED_CHECKS="$(printf '%s' "$CHECKS" | jq -r '.check_runs | length')"
if [ "$TOTAL_CHECKS" -ne "$RETURNED_CHECKS" ]; then
  echo "FAIL  check-run pagination incomplete: expected $TOTAL_CHECKS, received $RETURNED_CHECKS"
  exit 1
fi
node tools/merge-guard.js --base="$BASE" --state="$STATE" --draft="$DRAFT" --mergeable="$MERGEABLE" \
  --changed-files="$CHANGED" --ahead-by="$AHEAD" --behind-by="$BEHIND" \
  --base-sha="$BASE_SHA" --merge-base-sha="$MERGE_BASE_SHA" \
  --require-flux-sim="$REQUIRE_FLUX_SIM" --require-nds-browser="$REQUIRE_NDS_BROWSER" <<< "$CHECKS"

# Close the time-of-check/time-of-use window: PR metadata, ancestry and all check-runs must stay fixed.
LATEST_META="$(read_meta)"
if [ "$LATEST_META" != "$META" ]; then
  echo "FAIL  PR head/base/state changed during review; rerun the guard"
  exit 1
fi
LATEST_COMPARE="$(read_compare)"
IFS=$'\t' read -r LATEST_AHEAD LATEST_BEHIND LATEST_MERGE_BASE <<< "$LATEST_COMPARE"
if [ "$LATEST_AHEAD" -lt 1 ] || [ "$LATEST_BEHIND" -ne 0 ] || [ "$LATEST_MERGE_BASE" != "$BASE_SHA" ]; then
  echo "FAIL  current base ancestry changed during review"
  exit 1
fi

LATEST_CHECKS="$(read_checks)"
LATEST_TOTAL="$(printf '%s' "$LATEST_CHECKS" | jq -r '.total_count')"
LATEST_RETURNED="$(printf '%s' "$LATEST_CHECKS" | jq -r '.check_runs | length')"
if [ "$LATEST_TOTAL" -ne "$LATEST_RETURNED" ]; then
  echo "FAIL  second check-run pagination incomplete: expected $LATEST_TOTAL, received $LATEST_RETURNED"
  exit 1
fi
CHECK_SIGNATURE="$(printf '%s' "$CHECKS" | jq -cS '[.check_runs[] | {id,name,status,conclusion,started_at,completed_at}] | sort_by(.id)')"
LATEST_SIGNATURE="$(printf '%s' "$LATEST_CHECKS" | jq -cS '[.check_runs[] | {id,name,status,conclusion,started_at,completed_at}] | sort_by(.id)')"
if [ "$LATEST_TOTAL" -ne "$TOTAL_CHECKS" ] || [ "$LATEST_SIGNATURE" != "$CHECK_SIGNATURE" ]; then
  echo "FAIL  exact-head check-run snapshot changed during review; rerun the guard"
  exit 1
fi
echo "PASS  PR metadata, current-base ancestry and every exact-head check-run stayed unchanged"
\t' read -r STATE DRAFT CHANGED BASE BASE_SHA SHA MERGEABLE <<< "$META"
if [ "$BASE" != "main" ]; then
  echo "FAIL  PR base=$BASE; only main is an allowed base"
  exit 1
fi

COMPARE="$(read_compare)"
IFS=$'\t' read -r AHEAD BEHIND MERGE_BASE_SHA <<< "$COMPARE"
if [ "$AHEAD" -lt 1 ] || [ "$BEHIND" -ne 0 ] || [ "$MERGE_BASE_SHA" != "$BASE_SHA" ]; then
  echo "FAIL  ancestry not proven: ahead_by=$AHEAD behind_by=$BEHIND merge_base=${MERGE_BASE_SHA:0:10} base=${BASE_SHA:0:10}"
  exit 1
fi

FILES="$(gh api --paginate "repos/$REPO/pulls/$PR/files" --jq '.[].filename')"
FILE_COUNT="$(printf '%s\n' "$FILES" | awk 'NF {n++} END {print n+0}')"
if [ "$FILE_COUNT" -ne "$CHANGED" ]; then
  echo "FAIL  PR file list is incomplete: got $FILE_COUNT, GitHub reports $CHANGED"
  exit 1
fi

REQUIRE_FLUX_SIM=false
while IFS= read -r path; do
  case "$path" in
    android/*|chat.html|index.html|github-agent.js|js/native-bridge.js|js/ota.js|js/boot.js|js/intro-lobby.js|js/term.js|js/agent-launch.js|.github/workflows/android-sim.yml|tools/ci/prepare-web.sh|tools/ci/sim-test.sh|tools/ci/check-apk-compat.sh|tools/test/apk-compat.test.sh|tools/ci/lib/adb-guard.sh)
      REQUIRE_FLUX_SIM=true ;;
  esac
done <<< "$FILES"

echo "PR #$PR head=${SHA:0:10} base=$BASE base_sha=${BASE_SHA:0:10} merge_base=${MERGE_BASE_SHA:0:10} ahead_by=$AHEAD behind_by=$BEHIND changed_files=$CHANGED flux_sim_required=$REQUIRE_FLUX_SIM"

CHECKS="$(read_checks)"
TOTAL_CHECKS="$(printf '%s' "$CHECKS" | jq -r '.total_count')"
RETURNED_CHECKS="$(printf '%s' "$CHECKS" | jq -r '.check_runs | length')"
if [ "$TOTAL_CHECKS" -ne "$RETURNED_CHECKS" ]; then
  echo "FAIL  check-run pagination incomplete: expected $TOTAL_CHECKS, received $RETURNED_CHECKS"
  exit 1
fi
node tools/merge-guard.js --base="$BASE" --state="$STATE" --draft="$DRAFT" \
  --changed-files="$CHANGED" --ahead-by="$AHEAD" --behind-by="$BEHIND" \
  --base-sha="$BASE_SHA" --merge-base-sha="$MERGE_BASE_SHA" \
  --require-flux-sim="$REQUIRE_FLUX_SIM" <<< "$CHECKS"

# Close the time-of-check/time-of-use window: PR metadata, ancestry and all check-runs must stay fixed.
LATEST_META="$(read_meta)"
if [ "$LATEST_META" != "$META" ]; then
  echo "FAIL  PR head/base/state changed during review; rerun the guard"
  exit 1
fi
LATEST_COMPARE="$(read_compare)"
IFS=$'\t' read -r LATEST_AHEAD LATEST_BEHIND LATEST_MERGE_BASE <<< "$LATEST_COMPARE"
if [ "$LATEST_AHEAD" -lt 1 ] || [ "$LATEST_BEHIND" -ne 0 ] || [ "$LATEST_MERGE_BASE" != "$BASE_SHA" ]; then
  echo "FAIL  current base ancestry changed during review"
  exit 1
fi

LATEST_CHECKS="$(read_checks)"
LATEST_TOTAL="$(printf '%s' "$LATEST_CHECKS" | jq -r '.total_count')"
LATEST_RETURNED="$(printf '%s' "$LATEST_CHECKS" | jq -r '.check_runs | length')"
if [ "$LATEST_TOTAL" -ne "$LATEST_RETURNED" ]; then
  echo "FAIL  second check-run pagination incomplete: expected $LATEST_TOTAL, received $LATEST_RETURNED"
  exit 1
fi
CHECK_SIGNATURE="$(printf '%s' "$CHECKS" | jq -cS '[.check_runs[] | {id,name,status,conclusion,started_at,completed_at}] | sort_by(.id)')"
LATEST_SIGNATURE="$(printf '%s' "$LATEST_CHECKS" | jq -cS '[.check_runs[] | {id,name,status,conclusion,started_at,completed_at}] | sort_by(.id)')"
if [ "$LATEST_TOTAL" -ne "$TOTAL_CHECKS" ] || [ "$LATEST_SIGNATURE" != "$CHECK_SIGNATURE" ]; then
  echo "FAIL  exact-head check-run snapshot changed during review; rerun the guard"
  exit 1
fi
echo "PASS  PR metadata, current-base ancestry and every exact-head check-run stayed unchanged"
