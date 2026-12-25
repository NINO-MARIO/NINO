#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
source "$ROOT/tools/ci/lib/adb-guard.sh"
WORKFLOW="$ROOT/.github/workflows/android-sim.yml"
grep -q 'source tools/ci/lib/adb-guard.sh' "$WORKFLOW" || { echo "Android-Sim workflow does not source the ADB guard"; exit 1; }
grep -q "bash -c" "$WORKFLOW" || { echo "Android-Sim workflow must run the guard and simulator in one Bash process"; exit 1; }
grep -q 'nino_adb_guard_init' "$WORKFLOW" || { echo "Android-Sim workflow does not initialize the ADB guard"; exit 1; }
grep -q 'nino_adb_wait_for_device' "$WORKFLOW" || { echo "Android-Sim workflow must wait for a fully booted emulator before sim-test"; exit 1; }
grep -q 'set +e' "$WORKFLOW" || { echo "Android-Sim workflow must preserve sim-test.sh failure aggregation semantics"; exit 1; }
grep -q 'trap nino_adb_guard_cleanup EXIT' "$WORKFLOW" || { echo "Android-Sim workflow must clean up shared ADB state"; exit 1; }
grep -q 'source tools/ci/sim-test.sh' "$WORKFLOW" || { echo "Android-Sim workflow does not run sim-test in the guarded shell"; exit 1; }

TMP="$(mktemp -d)"
trap 'nino_adb_guard_cleanup; rm -rf "$TMP"' EXIT

# Resolve the real adb executable, not the shell function defined by this guard.
mkdir -p "$TMP/path-bin"
cat > "$TMP/path-bin/adb" <<'SH'
#!/usr/bin/env bash
exit 0
SH
chmod +x "$TMP/path-bin/adb"
ORIGINAL_PATH="$PATH"
PATH="$TMP/path-bin:$PATH"
unset NINO_ADB_BIN ADB_BIN
nino_adb_guard_init
[ "$NINO_ADB_BIN" = "$TMP/path-bin/adb" ] || { echo "ADB resolver selected a shell function or wrong executable: $NINO_ADB_BIN"; exit 1; }
PATH="$ORIGINAL_PATH"

# Timeout configuration is bounded; invalid or excessive values use the safe default.
ADB_COMMAND_TIMEOUT=0
export ADB_COMMAND_TIMEOUT
nino_adb_guard_init
[ "$NINO_ADB_COMMAND_TIMEOUT" = "20" ] || { echo "zero timeout was not rejected"; exit 1; }
ADB_COMMAND_TIMEOUT=121
nino_adb_guard_init
[ "$NINO_ADB_COMMAND_TIMEOUT" = "20" ] || { echo "excessive timeout was not capped"; exit 1; }
ADB_COMMAND_TIMEOUT=2
nino_adb_guard_init
[ "$NINO_ADB_COMMAND_TIMEOUT" = "2" ] || { echo "valid timeout was not retained"; exit 1; }

# A transient offline state during startup is tolerated only within a bounded boot window.
cat > "$TMP/adb-boot" <<SH
#!/usr/bin/env bash
count=\$(cat "$TMP/boot-count" 2>/dev/null || echo 0)
count=\$((count + 1))
printf '%s' "\$count" > "$TMP/boot-count"
if [ "\$count" -eq 1 ]; then
  echo "adb: device offline" >&2
  exit 1
elif [ "\$count" -eq 2 ]; then
  printf '0\\n'
else
  printf '1\\n'
fi
SH
chmod +x "$TMP/adb-boot"
NINO_ADB_BIN="$TMP/adb-boot"
ADB_BOOT_TIMEOUT=8
ADB_COMMAND_TIMEOUT=2
ANDROID_SERIAL=emulator-5554
export NINO_ADB_BIN ADB_BOOT_TIMEOUT ADB_COMMAND_TIMEOUT ANDROID_SERIAL
nino_adb_guard_init
nino_adb_wait_for_device
[ "$(cat "$TMP/boot-count")" -eq 3 ] || { echo "boot readiness did not tolerate transient offline state"; exit 1; }
[ "$NINO_ADB_UNAVAILABLE" -eq 0 ] || { echo "transient boot offline state poisoned the ADB guard"; exit 1; }

# A device that never finishes booting is bounded by ADB_BOOT_TIMEOUT.
cat > "$TMP/adb-booting" <<'SH'
#!/usr/bin/env bash
printf '0\\n'
SH
chmod +x "$TMP/adb-booting"
NINO_ADB_BIN="$TMP/adb-booting"
ADB_BOOT_TIMEOUT=2
nino_adb_guard_init
START=$SECONDS
if nino_adb_wait_for_device; then echo "unbooted emulator unexpectedly passed readiness"; exit 1; fi
ELAPSED=$((SECONDS - START))
[ "$ELAPSED" -le 4 ] || { echo "boot readiness exceeded its configured bound: ${ELAPSED}s"; exit 1; }
[ "$NINO_ADB_UNAVAILABLE" -eq 1 ] || { echo "boot readiness timeout did not poison the ADB guard"; exit 1; }

# Successful commands preserve stdout byte-for-byte (including binary screencaps).
cat > "$TMP/adb-ok" <<'SH'
#!/usr/bin/env bash
printf '\000\377'
SH
chmod +x "$TMP/adb-ok"
NINO_ADB_BIN="$TMP/adb-ok" ADB_COMMAND_TIMEOUT=2
export NINO_ADB_BIN ADB_COMMAND_TIMEOUT
nino_adb_guard_init
OUTPUT="$(adb version | od -An -tx1 | tr -d ' \n')"
[ "$OUTPUT" = "00ff" ] || { echo "binary stdout was not preserved: $OUTPUT"; exit 1; }

# Activity snapshots must fail closed: empty output and failed commands may not
# be interpreted by the simulator as proof that MainActivity is no longer resumed.
cat > "$TMP/adb-activity-empty" <<'SH'
#!/usr/bin/env bash
printf 'activity manager response unavailable\n'
SH
chmod +x "$TMP/adb-activity-empty"
NINO_ADB_BIN="$TMP/adb-activity-empty"
nino_adb_guard_init
if ACT_OUT="$(adb shell dumpsys activity activities 2>&1)"; then
  echo "empty activity snapshot unexpectedly passed"
  exit 1
fi
[ "$NINO_ADB_UNAVAILABLE" -eq 1 ] || { echo "empty activity snapshot did not poison the ADB guard"; exit 1; }
grep -q '^activity_snapshot_failed
! grep -q 'topResumedActivity' <<< "$ACT_OUT" || { echo "empty snapshot fabricated a resumed activity"; exit 1; }
sed -i '/^activity_snapshot_failed$/d' "$NINO_ADB_STATE_FILE"
nino_adb_guard_cleanup

cat > "$TMP/adb-activity-error" <<'SH'
#!/usr/bin/env bash
printf 'topResumedActivity=app.nino/.MainActivity\n'
echo 'transport error' >&2
exit 1
SH
chmod +x "$TMP/adb-activity-error"
NINO_ADB_BIN="$TMP/adb-activity-error"
nino_adb_guard_init
FAIL=0
if ACT_OUT="$(adb shell dumpsys activity activities 2>&1)"; then
  echo "failed activity snapshot unexpectedly passed"
  exit 1
fi
[ "$NINO_ADB_UNAVAILABLE" -eq 1 ] || { echo "failed activity snapshot did not poison the ADB guard"; exit 1; }
grep -q '^activity_snapshot_failed
! grep -q 'topResumedActivity' <<< "$ACT_OUT" || { echo "failed command leaked an untrusted partial activity snapshot"; exit 1; }
sed -i '/^activity_snapshot_failed$/d' "$NINO_ADB_STATE_FILE"
nino_adb_guard_cleanup

cat > "$TMP/adb-activity-ok" <<'SH'
#!/usr/bin/env bash
printf 'topResumedActivity=app.nino/.HomeActivity\n'
SH
chmod +x "$TMP/adb-activity-ok"
NINO_ADB_BIN="$TMP/adb-activity-ok"
nino_adb_guard_init
ACT_OUT="$(adb shell dumpsys activity activities)"
[ "$FAIL" -eq 0 ] || { echo "valid activity snapshot poisoned the simulator result"; exit 1; }
grep -q 'topResumedActivity=app.nino/.HomeActivity' <<< "$ACT_OUT" || { echo "valid activity snapshot was not preserved"; exit 1; }

# A disconnected emulator is recorded once; subsequent commands are skipped.
cat > "$TMP/adb-offline" <<SH
#!/usr/bin/env bash
echo called >> "$TMP/offline-count"
echo "error: device 'emulator-5554' not found" >&2
exit 1
SH
chmod +x "$TMP/adb-offline"
NINO_ADB_BIN="$TMP/adb-offline"
nino_adb_guard_init
# The simulator uses command substitutions and pipelines; the shared state file
# must propagate disconnect state out of those subshells.
if OUTPUT="$(adb shell getprop 2>&1 | cat)"; then echo "offline ADB unexpectedly passed"; exit 1; fi
grep -q "device 'emulator-5554' not found" <<< "$OUTPUT" || { echo "disconnect diagnostic was lost"; exit 1; }
[ "$(cat "$NINO_ADB_STATE_FILE")" = "unavailable" ] || { echo "disconnect state did not persist across the pipeline"; exit 1; }
if adb shell logcat; then echo "second offline ADB unexpectedly passed"; exit 1; fi
[ "$(wc -l < "$TMP/offline-count")" -eq 1 ] || { echo "ADB commands were not suppressed after disconnect"; exit 1; }
[ "$NINO_ADB_UNAVAILABLE" -eq 1 ] || { echo "parent shell did not observe persisted disconnect state"; exit 1; }

# A hung ADB process is terminated within the configured bound and suppresses later calls.
cat > "$TMP/adb-slow" <<'SH'
#!/usr/bin/env bash
sleep 10
SH
chmod +x "$TMP/adb-slow"
NINO_ADB_BIN="$TMP/adb-slow"
ADB_COMMAND_TIMEOUT=1
nino_adb_guard_init
START=$SECONDS
if adb devices; then echo "timed-out ADB unexpectedly passed"; exit 1; fi
ELAPSED=$((SECONDS - START))
[ "$ELAPSED" -le 6 ] || { echo "ADB timeout exceeded bound: ${ELAPSED}s"; exit 1; }
[ "$NINO_ADB_UNAVAILABLE" -eq 1 ]
STATE_FILE="$NINO_ADB_STATE_FILE"
nino_adb_guard_cleanup
[ ! -e "$STATE_FILE" ] || { echo "ADB guard state file was not cleaned up"; exit 1; }
echo "Flux-Sim ADB guard tests: PASS"
 "$NINO_ADB_STATE_FILE" || { echo "empty activity snapshot failure was not persisted"; exit 1; }
! grep -q 'topResumedActivity' <<< "$ACT_OUT" || { echo "empty snapshot fabricated a resumed activity"; exit 1; }

cat > "$TMP/adb-activity-error" <<'SH'
#!/usr/bin/env bash
printf 'topResumedActivity=app.nino/.MainActivity\n'
echo 'transport error' >&2
exit 1
SH
chmod +x "$TMP/adb-activity-error"
NINO_ADB_BIN="$TMP/adb-activity-error"
nino_adb_guard_init
FAIL=0
if ACT_OUT="$(adb shell dumpsys activity activities 2>&1)"; then
  echo "failed activity snapshot unexpectedly passed"
  exit 1
fi
[ "$FAIL" -eq 1 ] || { echo "failed activity snapshot did not fail the simulator run"; exit 1; }
! grep -q 'topResumedActivity' <<< "$ACT_OUT" || { echo "failed command leaked an untrusted partial activity snapshot"; exit 1; }

cat > "$TMP/adb-activity-ok" <<'SH'
#!/usr/bin/env bash
printf 'topResumedActivity=app.nino/.HomeActivity\n'
SH
chmod +x "$TMP/adb-activity-ok"
NINO_ADB_BIN="$TMP/adb-activity-ok"
nino_adb_guard_init
FAIL=0
ACT_OUT="$(adb shell dumpsys activity activities)"
[ "$FAIL" -eq 0 ] || { echo "valid activity snapshot poisoned the simulator result"; exit 1; }
grep -q 'topResumedActivity=app.nino/.HomeActivity' <<< "$ACT_OUT" || { echo "valid activity snapshot was not preserved"; exit 1; }

# A disconnected emulator is recorded once; subsequent commands are skipped.
cat > "$TMP/adb-offline" <<SH
#!/usr/bin/env bash
echo called >> "$TMP/offline-count"
echo "error: device 'emulator-5554' not found" >&2
exit 1
SH
chmod +x "$TMP/adb-offline"
NINO_ADB_BIN="$TMP/adb-offline"
nino_adb_guard_init
# The simulator uses command substitutions and pipelines; the shared state file
# must propagate disconnect state out of those subshells.
if OUTPUT="$(adb shell getprop 2>&1 | cat)"; then echo "offline ADB unexpectedly passed"; exit 1; fi
grep -q "device 'emulator-5554' not found" <<< "$OUTPUT" || { echo "disconnect diagnostic was lost"; exit 1; }
[ "$(cat "$NINO_ADB_STATE_FILE")" = "unavailable" ] || { echo "disconnect state did not persist across the pipeline"; exit 1; }
if adb shell logcat; then echo "second offline ADB unexpectedly passed"; exit 1; fi
[ "$(wc -l < "$TMP/offline-count")" -eq 1 ] || { echo "ADB commands were not suppressed after disconnect"; exit 1; }
[ "$NINO_ADB_UNAVAILABLE" -eq 1 ] || { echo "parent shell did not observe persisted disconnect state"; exit 1; }

# A hung ADB process is terminated within the configured bound and suppresses later calls.
cat > "$TMP/adb-slow" <<'SH'
#!/usr/bin/env bash
sleep 10
SH
chmod +x "$TMP/adb-slow"
NINO_ADB_BIN="$TMP/adb-slow"
ADB_COMMAND_TIMEOUT=1
nino_adb_guard_init
START=$SECONDS
if adb devices; then echo "timed-out ADB unexpectedly passed"; exit 1; fi
ELAPSED=$((SECONDS - START))
[ "$ELAPSED" -le 6 ] || { echo "ADB timeout exceeded bound: ${ELAPSED}s"; exit 1; }
[ "$NINO_ADB_UNAVAILABLE" -eq 1 ]
STATE_FILE="$NINO_ADB_STATE_FILE"
nino_adb_guard_cleanup
[ ! -e "$STATE_FILE" ] || { echo "ADB guard state file was not cleaned up"; exit 1; }
echo "Flux-Sim ADB guard tests: PASS"
 "$NINO_ADB_STATE_FILE" || { echo "failed activity snapshot failure was not persisted"; exit 1; }
! grep -q 'topResumedActivity' <<< "$ACT_OUT" || { echo "failed command leaked an untrusted partial activity snapshot"; exit 1; }

cat > "$TMP/adb-activity-ok" <<'SH'
#!/usr/bin/env bash
printf 'topResumedActivity=app.nino/.HomeActivity\n'
SH
chmod +x "$TMP/adb-activity-ok"
NINO_ADB_BIN="$TMP/adb-activity-ok"
nino_adb_guard_init
FAIL=0
ACT_OUT="$(adb shell dumpsys activity activities)"
[ "$FAIL" -eq 0 ] || { echo "valid activity snapshot poisoned the simulator result"; exit 1; }
grep -q 'topResumedActivity=app.nino/.HomeActivity' <<< "$ACT_OUT" || { echo "valid activity snapshot was not preserved"; exit 1; }

# A disconnected emulator is recorded once; subsequent commands are skipped.
cat > "$TMP/adb-offline" <<SH
#!/usr/bin/env bash
echo called >> "$TMP/offline-count"
echo "error: device 'emulator-5554' not found" >&2
exit 1
SH
chmod +x "$TMP/adb-offline"
NINO_ADB_BIN="$TMP/adb-offline"
nino_adb_guard_init
# The simulator uses command substitutions and pipelines; the shared state file
# must propagate disconnect state out of those subshells.
if OUTPUT="$(adb shell getprop 2>&1 | cat)"; then echo "offline ADB unexpectedly passed"; exit 1; fi
grep -q "device 'emulator-5554' not found" <<< "$OUTPUT" || { echo "disconnect diagnostic was lost"; exit 1; }
[ "$(cat "$NINO_ADB_STATE_FILE")" = "unavailable" ] || { echo "disconnect state did not persist across the pipeline"; exit 1; }
if adb shell logcat; then echo "second offline ADB unexpectedly passed"; exit 1; fi
[ "$(wc -l < "$TMP/offline-count")" -eq 1 ] || { echo "ADB commands were not suppressed after disconnect"; exit 1; }
[ "$NINO_ADB_UNAVAILABLE" -eq 1 ] || { echo "parent shell did not observe persisted disconnect state"; exit 1; }

# A hung ADB process is terminated within the configured bound and suppresses later calls.
cat > "$TMP/adb-slow" <<'SH'
#!/usr/bin/env bash
sleep 10
SH
chmod +x "$TMP/adb-slow"
NINO_ADB_BIN="$TMP/adb-slow"
ADB_COMMAND_TIMEOUT=1
nino_adb_guard_init
START=$SECONDS
if adb devices; then echo "timed-out ADB unexpectedly passed"; exit 1; fi
ELAPSED=$((SECONDS - START))
[ "$ELAPSED" -le 6 ] || { echo "ADB timeout exceeded bound: ${ELAPSED}s"; exit 1; }
[ "$NINO_ADB_UNAVAILABLE" -eq 1 ]
STATE_FILE="$NINO_ADB_STATE_FILE"
nino_adb_guard_cleanup
[ ! -e "$STATE_FILE" ] || { echo "ADB guard state file was not cleaned up"; exit 1; }
echo "Flux-Sim ADB guard tests: PASS"
 "$NINO_ADB_STATE_FILE" || { echo "empty activity snapshot failure was not persisted"; exit 1; }
! grep -q 'topResumedActivity' <<< "$ACT_OUT" || { echo "empty snapshot fabricated a resumed activity"; exit 1; }

cat > "$TMP/adb-activity-error" <<'SH'
#!/usr/bin/env bash
printf 'topResumedActivity=app.nino/.MainActivity\n'
echo 'transport error' >&2
exit 1
SH
chmod +x "$TMP/adb-activity-error"
NINO_ADB_BIN="$TMP/adb-activity-error"
nino_adb_guard_init
FAIL=0
if ACT_OUT="$(adb shell dumpsys activity activities 2>&1)"; then
  echo "failed activity snapshot unexpectedly passed"
  exit 1
fi
[ "$FAIL" -eq 1 ] || { echo "failed activity snapshot did not fail the simulator run"; exit 1; }
! grep -q 'topResumedActivity' <<< "$ACT_OUT" || { echo "failed command leaked an untrusted partial activity snapshot"; exit 1; }

cat > "$TMP/adb-activity-ok" <<'SH'
#!/usr/bin/env bash
printf 'topResumedActivity=app.nino/.HomeActivity\n'
SH
chmod +x "$TMP/adb-activity-ok"
NINO_ADB_BIN="$TMP/adb-activity-ok"
nino_adb_guard_init
FAIL=0
ACT_OUT="$(adb shell dumpsys activity activities)"
[ "$FAIL" -eq 0 ] || { echo "valid activity snapshot poisoned the simulator result"; exit 1; }
grep -q 'topResumedActivity=app.nino/.HomeActivity' <<< "$ACT_OUT" || { echo "valid activity snapshot was not preserved"; exit 1; }

# A disconnected emulator is recorded once; subsequent commands are skipped.
cat > "$TMP/adb-offline" <<SH
#!/usr/bin/env bash
echo called >> "$TMP/offline-count"
echo "error: device 'emulator-5554' not found" >&2
exit 1
SH
chmod +x "$TMP/adb-offline"
NINO_ADB_BIN="$TMP/adb-offline"
nino_adb_guard_init
# The simulator uses command substitutions and pipelines; the shared state file
# must propagate disconnect state out of those subshells.
if OUTPUT="$(adb shell getprop 2>&1 | cat)"; then echo "offline ADB unexpectedly passed"; exit 1; fi
grep -q "device 'emulator-5554' not found" <<< "$OUTPUT" || { echo "disconnect diagnostic was lost"; exit 1; }
[ "$(cat "$NINO_ADB_STATE_FILE")" = "unavailable" ] || { echo "disconnect state did not persist across the pipeline"; exit 1; }
if adb shell logcat; then echo "second offline ADB unexpectedly passed"; exit 1; fi
[ "$(wc -l < "$TMP/offline-count")" -eq 1 ] || { echo "ADB commands were not suppressed after disconnect"; exit 1; }
[ "$NINO_ADB_UNAVAILABLE" -eq 1 ] || { echo "parent shell did not observe persisted disconnect state"; exit 1; }

# A hung ADB process is terminated within the configured bound and suppresses later calls.
cat > "$TMP/adb-slow" <<'SH'
#!/usr/bin/env bash
sleep 10
SH
chmod +x "$TMP/adb-slow"
NINO_ADB_BIN="$TMP/adb-slow"
ADB_COMMAND_TIMEOUT=1
nino_adb_guard_init
START=$SECONDS
if adb devices; then echo "timed-out ADB unexpectedly passed"; exit 1; fi
ELAPSED=$((SECONDS - START))
[ "$ELAPSED" -le 6 ] || { echo "ADB timeout exceeded bound: ${ELAPSED}s"; exit 1; }
[ "$NINO_ADB_UNAVAILABLE" -eq 1 ]
STATE_FILE="$NINO_ADB_STATE_FILE"
nino_adb_guard_cleanup
[ ! -e "$STATE_FILE" ] || { echo "ADB guard state file was not cleaned up"; exit 1; }
echo "Flux-Sim ADB guard tests: PASS"
