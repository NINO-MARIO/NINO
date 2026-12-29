#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
# The emulator runner starts its default AVD on port 5554. Export its serial to
# the ADB guard so a transient offline/closed transport can be recovered.
RUNNER_CONFIG="$(grep -A 16 -F '      - name: Run Flux-Sim on Android API' "$ROOT/.github/workflows/android-sim.yml")"
if ! grep -Fxq '          ANDROID_SERIAL: emulator-5554' <<< "$RUNNER_CONFIG" || ! grep -Fxq '          emulator-port: 5554' <<< "$RUNNER_CONFIG"; then
  echo "Flux-Sim workflow must bind ANDROID_SERIAL to the explicit emulator port for bounded ADB recovery" >&2
  exit 1
fi
if ! grep -Fxq '          ANDROID_I_WANT_MY_TCG: "yes"' <<< "$RUNNER_CONFIG" || ! grep -Fxq '          disable-linux-hw-accel: true' <<< "$RUNNER_CONFIG"; then
  echo "Linux software CPU emulation must explicitly opt in to TCG when the runner disables hardware acceleration" >&2
  exit 1
fi
if ! grep -Fxq '          disable-animations: false' <<< "$RUNNER_CONFIG"; then
  echo "Flux-Sim must skip the runner's unguarded animation ADB calls and let the guarded test poll Activity handoff" >&2
  exit 1
fi
if ! grep -Fxq '          emulator-boot-timeout: 1500' <<< "$RUNNER_CONFIG"; then
  echo "Flux-Sim must allow a bounded 25-minute boot window for software CPU emulation" >&2
  exit 1
fi
if ! grep -Fq '          emulator-options: -no-window -gpu software' <<< "$RUNNER_CONFIG"; then
  echo "Flux-Sim must use the supported software renderer rather than deprecated swiftshader_indirect" >&2
  exit 1
fi
SIM_TEST_SOURCE="$ROOT/tools/ci/sim-test.sh"
if ! grep -Fq 'NINO_ADB_COMMAND_TIMEOUT=300 adb install -r "$APK"' "$SIM_TEST_SOURCE"; then
  echo "Flux-Sim APK installation must have a bounded 300s install-only timeout; other ADB command limits remain unchanged" >&2
  exit 1
fi
if ! grep -Fq 'adb shell pm path "$PKG" > "$OUT/package-path.txt" 2>&1' "$SIM_TEST_SOURCE" || ! grep -Fq "grep -q '^package:'" "$SIM_TEST_SOURCE"; then
  echo "Flux-Sim must verify Package Manager sees the installed package before launching Activities" >&2
  exit 1
fi
if ! grep -Fq 'elapsed_seconds=%s' "$SIM_TEST_SOURCE" || ! grep -Fq 'install-metadata.txt' "$SIM_TEST_SOURCE"; then
  echo "Flux-Sim must record the bounded APK installation duration in its evidence artifact" >&2
  exit 1
fi
if ! grep -Fq 'ADB_ACTIVITY_TIMEOUT=30' "$SIM_TEST_SOURCE" ||
   ! grep -Fq 'NINO_ADB_COMMAND_TIMEOUT=60 adb shell am start -n "$PKG/app.nino.SimHomeActivity"' "$SIM_TEST_SOURCE" ||
   ! grep -Fq 'NINO_ADB_COMMAND_TIMEOUT=60 adb shell am start -n "$PKG/app.nino.MainActivity"' "$SIM_TEST_SOURCE" ||
   ! grep -Fq 'NINO_ADB_COMMAND_TIMEOUT=60 adb shell uiautomator dump' "$SIM_TEST_SOURCE" ||
   ! grep -Fq 'capture_ui_dump()' "$SIM_TEST_SOURCE"; then
  echo "Flux-Sim must use bounded TCG-aware Activity starts and fail-fast UI evidence capture" >&2
  exit 1
fi
if grep -Fq 'am start -W' "$SIM_TEST_SOURCE" ||
   grep -Fq 'launch-$_try.txt' "$SIM_TEST_SOURCE" ||
   grep -Fq 'for t in 1 2 3; do' "$SIM_TEST_SOURCE"; then
  echo "Flux-Sim must avoid idle-wait launch timeouts and must not replay uncertain Activity starts or taps" >&2
  exit 1
fi
if ! grep -Fq 'package_state()' "$SIM_TEST_SOURCE" ||
   ! grep -Fq 'PACKAGE_STATE=absent' "$SIM_TEST_SOURCE" ||
   ! grep -Fq 'INSTALL_ATTEMPTS' "$SIM_TEST_SOURCE" ||
   ! grep -Fq 'refusing to replay install' "$SIM_TEST_SOURCE"; then
  echo "Flux-Sim install retry must require a verified absent package and refuse unknown state" >&2
  exit 1
fi
if grep -Fq 'launch-$_try.txt' "$SIM_TEST_SOURCE" || grep -Fq 'for t in 1 2 3; do' "$SIM_TEST_SOURCE"; then
  echo "Flux-Sim must not replay an Activity launch or NINO tap after an uncertain ADB result" >&2
  exit 1
fi
source "$ROOT/tools/ci/lib/adb-guard.sh"
# These tests use only fake adb executables; no emulator or Android API matrix is launched.
TMP="$(mktemp -d)"
trap 'nino_adb_guard_cleanup; rm -rf "$TMP"' EXIT
SIM_OUT="$TMP/sim-out"
export SIM_OUT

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

# Only adb install may use a command-scoped 300s timeout; all other commands retain the session default.
cat > "$TMP/adb-command-timeout" <<'SH'
#!/usr/bin/env bash
case "$1" in
  install|devices) sleep 2 ;;
esac
exit 0
SH
chmod +x "$TMP/adb-command-timeout"
NINO_ADB_BIN="$TMP/adb-command-timeout"
ADB_COMMAND_TIMEOUT=1
export NINO_ADB_BIN ADB_COMMAND_TIMEOUT
nino_adb_guard_init
NINO_ADB_COMMAND_TIMEOUT=300 adb install -r "$TMP/test.apk" || { echo "bounded 300s install timeout was not accepted"; exit 1; }
nino_adb_guard_cleanup
nino_adb_guard_init
if NINO_ADB_COMMAND_TIMEOUT=300 adb devices; then
  echo "extended install timeout was accepted for a non-install ADB command"
  exit 1
fi
nino_adb_guard_cleanup || true
nino_adb_guard_init
if NINO_ADB_COMMAND_TIMEOUT=301 adb install -r "$TMP/test.apk"; then
  echo "install timeout above 300s was not rejected"
  exit 1
fi
nino_adb_guard_cleanup || true
ADB_COMMAND_TIMEOUT=2
export ADB_COMMAND_TIMEOUT
nino_adb_guard_init

# The install state machine must wait for Package Manager and retry only after
# a read-only query positively confirms the package is absent.
if ! grep -Fq 'cmd package list packages "$PKG"' "$SIM_TEST_SOURCE" ||
   ! grep -Fq 'Package Manager service พร้อมตอบสนอง' "$SIM_TEST_SOURCE" ||
   ! grep -Fq 'PACKAGE_STATE=installed' "$SIM_TEST_SOURCE"; then
  echo "Flux-Sim must verify Package Manager readiness and package state before any install retry" >&2
  exit 1
fi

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

# A transient empty Activity snapshot is retried and can recover without poisoning transport.
cat > "$TMP/adb-activity-transient" <<SH
#!/usr/bin/env bash
if [ "\$1 \$2 \$3 \$4" = "shell dumpsys activity activities" ]; then
  count=\$(cat "$TMP/activity-count" 2>/dev/null || echo 0)
  count=\$((count + 1))
  printf '%s' "\$count" > "$TMP/activity-count"
  if [ "\$count" -eq 1 ]; then
    printf 'activity transition in progress\\n'
  else
    printf 'topResumedActivity=app.nino/.HomeActivity\\n'
  fi
else
  printf 'List of devices attached\\nemulator-5554 device\\n'
fi
SH
chmod +x "$TMP/adb-activity-transient"
NINO_ADB_BIN="$TMP/adb-activity-transient"
nino_adb_guard_init
ACT_OUT="$(adb shell dumpsys activity activities)"
[ "$(cat "$TMP/activity-count")" -eq 2 ] || { echo "transient Activity snapshot was not retried exactly once"; exit 1; }
[ "$NINO_ADB_UNAVAILABLE" -eq 0 ] || { echo "recovered Activity snapshot poisoned ADB transport"; exit 1; }
! grep -Fxq activity_snapshot_failed "$NINO_ADB_STATE_FILE" || { echo "recovered Activity snapshot retained a failure marker"; exit 1; }
grep -q 'topResumedActivity=app.nino/.HomeActivity' <<< "$ACT_OUT" || { echo "recovered Activity snapshot was not returned"; exit 1; }
nino_adb_guard_cleanup

# A read-only Activity snapshot timeout must not poison transport. A later
# successful snapshot clears the temporary inspection failure. Diagnostics remain
# in the artifact even when the caller suppresses stderr while parsing the snapshot.
cat > "$TMP/adb-activity-timeout-recover" <<SH
#!/usr/bin/env bash
if [ "\$1 \$2 \$3 \$4" = "shell dumpsys activity activities" ]; then
  count=\$(cat "$TMP/activity-timeout-count" 2>/dev/null || echo 0)
  count=\$((count + 1))
  printf '%s' "\$count" > "$TMP/activity-timeout-count"
  if [ "\$count" -le 1 ]; then
    sleep 3
  else
    printf 'topResumedActivity=app.nino/.HomeActivity\\n'
  fi
else
  printf 'List of devices attached\\nemulator-5554 device\\n'
fi
SH
chmod +x "$TMP/adb-activity-timeout-recover"
NINO_ADB_BIN="$TMP/adb-activity-timeout-recover"
ADB_COMMAND_TIMEOUT=20
ADB_ACTIVITY_TIMEOUT=1
export NINO_ADB_BIN ADB_COMMAND_TIMEOUT ADB_ACTIVITY_TIMEOUT
nino_adb_guard_init
if adb shell dumpsys activity activities 2>/dev/null; then
  echo "timed-out Activity snapshot unexpectedly passed"
  exit 1
fi
[ "$NINO_ADB_UNAVAILABLE" -eq 0 ] || { echo "read-only Activity timeout incorrectly disabled ADB transport"; exit 1; }
grep -Fxq available "$NINO_ADB_STATE_FILE" || { echo "Activity timeout incorrectly marked transport unavailable"; exit 1; }
grep -Fxq activity_snapshot_failed "$NINO_ADB_STATE_FILE" || { echo "Activity timeout was not retained for final validation"; exit 1; }
adb devices >/dev/null || { echo "transport was not usable after a read-only Activity timeout"; exit 1; }
grep -q 'activity snapshot timed out after 1s' "$SIM_OUT/adb-guard.log" || { echo "suppressed stderr hid the timeout from the artifact diagnostic log"; exit 1; }
ACT_OUT="$(adb shell dumpsys activity activities 2>/dev/null)"
grep -q 'topResumedActivity=app.nino/.HomeActivity' <<< "$ACT_OUT" || { echo "later Activity snapshot did not recover"; exit 1; }
! grep -Fxq activity_snapshot_failed "$NINO_ADB_STATE_FILE" || { echo "successful later snapshot did not clear the failure marker"; exit 1; }
nino_adb_guard_cleanup

# An incomplete Activity snapshot is an inspection failure, not a transport failure.
# A later ADB command must still run so the simulator can retry during Activity transitions.
cat > "$TMP/adb-activity-empty" <<'SH'
#!/usr/bin/env bash
if [ "$1 $2 $3 $4" = "shell dumpsys activity activities" ]; then
  printf 'activity manager response unavailable\\n'
else
  printf 'List of devices attached\\nemulator-5554 device\\n'
fi
SH
chmod +x "$TMP/adb-activity-empty"
NINO_ADB_BIN="$TMP/adb-activity-empty"
nino_adb_guard_init
if ACT_OUT="$(adb shell dumpsys activity activities 2>&1)"; then
  echo "empty activity snapshot unexpectedly passed"
  exit 1
fi
! grep -q 'topResumedActivity=' <<< "$ACT_OUT" || { echo "empty snapshot fabricated a resumed activity"; exit 1; }
[ "$NINO_ADB_UNAVAILABLE" -eq 0 ] || { echo "empty activity snapshot incorrectly disabled ADB transport"; exit 1; }
grep -Fxq available "$NINO_ADB_STATE_FILE" || { echo "empty activity snapshot changed transport state"; exit 1; }
grep -Fxq activity_snapshot_failed "$NINO_ADB_STATE_FILE" || { echo "empty activity inspection failure was not retained for final validation"; exit 1; }
adb devices >/dev/null || { echo "ADB transport was not usable after an incomplete Activity snapshot"; exit 1; }
if (nino_adb_guard_cleanup); then echo "cleanup accepted an unverified Activity snapshot"; exit 1; fi

# A non-transport command error also remains an inspection-only failure.
cat > "$TMP/adb-activity-error" <<'SH'
#!/usr/bin/env bash
if [ "$1 $2 $3 $4" = "shell dumpsys activity activities" ]; then
  printf 'topResumedActivity=app.nino/.MainActivity\\n'
  echo 'activity inspection failed' >&2
  exit 1
fi
printf 'List of devices attached\\nemulator-5554 device\\n'
SH
chmod +x "$TMP/adb-activity-error"
NINO_ADB_BIN="$TMP/adb-activity-error"
nino_adb_guard_init
if ACT_OUT="$(adb shell dumpsys activity activities 2>&1)"; then
  echo "failed activity snapshot unexpectedly passed"
  exit 1
fi
! grep -q 'topResumedActivity=' <<< "$ACT_OUT" || { echo "failed command leaked an untrusted partial activity snapshot"; exit 1; }
[ "$NINO_ADB_UNAVAILABLE" -eq 0 ] || { echo "inspection-only command error incorrectly disabled ADB transport"; exit 1; }
grep -Fxq activity_snapshot_failed "$NINO_ADB_STATE_FILE" || { echo "failed Activity inspection was not retained for final validation"; exit 1; }
adb devices >/dev/null || { echo "ADB transport was not usable after an inspection-only command error"; exit 1; }
if (nino_adb_guard_cleanup); then echo "cleanup accepted a failed Activity inspection"; exit 1; fi

# A non-literal transport diagnostic (no devices/emulators found) also
# receives bounded recovery; only the read-only Activity query is retried.
cat > "$TMP/adb-no-devices-recover" <<SH
#!/usr/bin/env bash
if [ "\$1" = "start-server" ] || [ "\$1" = "reconnect" ]; then exit 0; fi
if [ "\$1" = "-s" ] && [ "\$3" = "wait-for-device" ]; then exit 0; fi
if [ "\$1" = "-s" ] && [ "\$3" = "shell" ] && [ "\$4" = "getprop" ]; then echo 1; exit 0; fi
if [ "\$1 \$2 \$3 \$4" = "shell dumpsys activity activities" ]; then
  count=\$(cat "$TMP/no-devices-count" 2>/dev/null || echo 0)
  count=\$((count + 1))
  printf '%s' "\$count" > "$TMP/no-devices-count"
  if [ "\$count" -eq 1 ]; then
    echo "error: no devices/emulators found" >&2
    exit 1
  fi
  printf 'topResumedActivity=app.nino/.HomeActivity\\n'
  exit 0
fi
if [ "\$1" = "devices" ]; then
  printf 'List of devices attached\\nemulator-5554 device\\n'
  exit 0
fi
echo "unexpected fake ADB command: \$*" >&2
exit 2
SH
chmod +x "$TMP/adb-no-devices-recover"
NINO_ADB_BIN="$TMP/adb-no-devices-recover"
ANDROID_SERIAL=emulator-5554
export NINO_ADB_BIN ANDROID_SERIAL
nino_adb_guard_init
ACT_OUT="$(adb shell dumpsys activity activities)"
[ "$(cat "$TMP/no-devices-count")" -eq 2 ] || { echo "non-literal transport error was not recovered and retried"; exit 1; }
[ "$NINO_ADB_UNAVAILABLE" -eq 0 ] || { echo "recovered no-devices transport remained unavailable"; exit 1; }
grep -q 'topResumedActivity=app.nino/.HomeActivity' <<< "$ACT_OUT" || { echo "read-only Activity retry did not return a verified snapshot"; exit 1; }
grep -q 'no devices/emulators found' "$SIM_OUT/adb-guard.log" || { echo "original transport diagnostic was not preserved"; exit 1; }
grep -q 'transport recovered after a transient Activity inspection transport error' "$SIM_OUT/adb-guard.log" || { echo "bounded recovery event was not preserved"; exit 1; }
nino_adb_guard_cleanup
unset ANDROID_SERIAL

# A transient offline emulator is reconnected within a bounded window and
# the Activity inspection is retried only after boot readiness is proven.
cat > "$TMP/adb-activity-recover" <<SH
#!/usr/bin/env bash
if [ "\$1" = "start-server" ] || [ "\$1" = "reconnect" ]; then exit 0; fi
if [ "\$1" = "-s" ] && [ "\$3" = "wait-for-device" ]; then exit 0; fi
if [ "\$1" = "-s" ] && [ "\$3" = "shell" ] && [ "\$4" = "getprop" ]; then echo 1; exit 0; fi
if [ "\$1 \$2 \$3 \$4" = "shell dumpsys activity activities" ]; then
  count=\$(cat "$TMP/recover-count" 2>/dev/null || echo 0)
  count=\$((count + 1))
  printf '%s' "\$count" > "$TMP/recover-count"
  if [ "\$count" -eq 1 ]; then echo "adb: device offline" >&2; exit 1; fi
  printf 'topResumedActivity=app.nino/.HomeActivity\\n'
  exit 0
fi
echo "unexpected fake ADB command: \$*" >&2
exit 2
SH
chmod +x "$TMP/adb-activity-recover"
NINO_ADB_BIN="$TMP/adb-activity-recover"
ANDROID_SERIAL=emulator-5554
nino_adb_guard_init
ACT_OUT="$(adb shell dumpsys activity activities)"
[ "$(cat "$TMP/recover-count")" -eq 2 ] || { echo "offline Activity inspection was not retried after recovery"; exit 1; }
[ "$NINO_ADB_UNAVAILABLE" -eq 0 ] || { echo "recovered offline transport remained unavailable"; exit 1; }
grep -q 'topResumedActivity=app.nino/.HomeActivity' <<< "$ACT_OUT" || { echo "recovered Activity snapshot was not returned"; exit 1; }
nino_adb_guard_cleanup
unset ANDROID_SERIAL

# An explicit transport diagnostic during an Activity snapshot still disables ADB.
cat > "$TMP/adb-activity-offline" <<'SH'
#!/usr/bin/env bash
if [ "$1 $2 $3 $4" = "shell dumpsys activity activities" ]; then
  echo "adb: device offline" >&2
  exit 1
fi
printf 'List of devices attached\\nemulator-5554 device\\n'
SH
chmod +x "$TMP/adb-activity-offline"
NINO_ADB_BIN="$TMP/adb-activity-offline"
nino_adb_guard_init
if adb shell dumpsys activity activities; then
  echo "offline Activity snapshot unexpectedly passed"
  exit 1
fi
[ "$NINO_ADB_UNAVAILABLE" -eq 1 ] || { echo "explicit Activity transport failure did not disable ADB"; exit 1; }
if adb devices; then echo "ADB command ran after explicit transport failure"; exit 1; fi
if (nino_adb_guard_cleanup); then echo "cleanup accepted an unavailable Activity transport"; exit 1; fi

cat > "$TMP/adb-activity-ok" <<'SH'
#!/usr/bin/env bash
printf 'topResumedActivity=app.nino/.HomeActivity\n'
SH
chmod +x "$TMP/adb-activity-ok"
NINO_ADB_BIN="$TMP/adb-activity-ok"
nino_adb_guard_init
ACT_OUT="$(adb shell dumpsys activity activities)"
[ "$NINO_ADB_UNAVAILABLE" -eq 0 ] || { echo "valid activity snapshot poisoned the simulator result"; exit 1; }
grep -q 'topResumedActivity=app.nino/.HomeActivity' <<< "$ACT_OUT" || { echo "valid activity snapshot was not preserved"; exit 1; }

# A generic command's explicit offline response can recover transport, but
# the original (potentially state-changing) command is never replayed.
cat > "$TMP/adb-command-recover" <<SH
#!/usr/bin/env bash
printf '%s\n' "\$*" >> "$TMP/command-recover-log"
if [ "\$1" = "start-server" ] || [ "\$1" = "reconnect" ]; then exit 0; fi
if [ "\$1" = "-s" ] && [ "\$3" = "wait-for-device" ]; then exit 0; fi
if [ "\$1" = "-s" ] && [ "\$3" = "shell" ] && [ "\$4" = "getprop" ]; then echo 1; exit 0; fi
if [ "\$1 \$2 \$3" = "shell input tap" ]; then echo "adb: device offline" >&2; exit 1; fi
if [ "\$1" = "devices" ]; then printf 'List of devices attached\nemulator-5554 device\n'; exit 0; fi
echo "unexpected fake ADB command: \$*" >&2
exit 2
SH
chmod +x "$TMP/adb-command-recover"
NINO_ADB_BIN="$TMP/adb-command-recover"
ANDROID_SERIAL=emulator-5554
export ANDROID_SERIAL
nino_adb_guard_init
if adb shell input tap 31 94; then echo "offline tap unexpectedly passed"; exit 1; fi
[ "$NINO_ADB_UNAVAILABLE" -eq 0 ] || { echo "recoverable offline command poisoned transport"; exit 1; }
[ "$(grep -Fxc "shell input tap 31 94" "$TMP/command-recover-log")" -eq 1 ] || { echo "state-changing command was replayed"; exit 1; }
adb devices >/dev/null || { echo "transport was not usable after bounded offline recovery"; exit 1; }
nino_adb_guard_cleanup
unset ANDROID_SERIAL

# The Android runner sometimes closes its ADB transport with the literal "error: closed".
# Recover the connection for later diagnostics, but never replay the original input tap.
cat > "$TMP/adb-command-closed-recover" <<SH
#!/usr/bin/env bash
printf '%s\n' "\$*" >> "$TMP/closed-command-log"
if [ "\$1" = "start-server" ] || [ "\$1" = "reconnect" ]; then exit 0; fi
if [ "\$1" = "-s" ] && [ "\$3" = "wait-for-device" ]; then exit 0; fi
if [ "\$1" = "-s" ] && [ "\$3" = "shell" ] && [ "\$4" = "getprop" ]; then echo 1; exit 0; fi
if [ "\$1 \$2 \$3" = "shell input tap" ]; then echo "error: closed" >&2; exit 1; fi
if [ "\$1" = "devices" ]; then printf 'List of devices attached\nemulator-5554 device\n'; exit 0; fi
echo "unexpected fake ADB command: \$*" >&2
exit 2
SH
chmod +x "$TMP/adb-command-closed-recover"
NINO_ADB_BIN="$TMP/adb-command-closed-recover"
ANDROID_SERIAL=emulator-5554
NINO_ADB_NO_REPLAY_TAPS=1
export ANDROID_SERIAL NINO_ADB_NO_REPLAY_TAPS
nino_adb_guard_init
if adb shell input tap 31 94; then echo "closed-transport tap unexpectedly passed"; exit 1; fi
if adb shell input tap 31 94; then echo "duplicate state-changing tap unexpectedly passed"; exit 1; fi
[ "$(grep -Fxc "shell input tap 31 94" "$TMP/closed-command-log")" -eq 1 ] || { echo "closed-transport tap was replayed"; exit 1; }
[ "$NINO_ADB_UNAVAILABLE" -eq 0 ] || { echo "recoverable error: closed transport remained unavailable"; exit 1; }
grep -q 'transport recovered after a transport error' "$SIM_OUT/adb-guard.log" || { echo "error: closed did not trigger bounded ADB recovery"; exit 1; }
adb devices >/dev/null || { echo "ADB transport was not usable after error: closed recovery"; exit 1; }
nino_adb_guard_cleanup
unset ANDROID_SERIAL NINO_ADB_NO_REPLAY_TAPS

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
# A timed-out UI command can recover transport for later diagnostics, but is never replayed.
cat > "$TMP/adb-timeout-recover" <<'SH'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "$NINO_ADB_FAKE_LOG"
case "$*" in
  "shell uiautomator dump /sdcard/ui-home.xml") exec sleep 10 ;;
  "start-server"|"reconnect offline") exit 0 ;;
  "-s emulator-5554 wait-for-device") exit 0 ;;
  "-s emulator-5554 shell getprop sys.boot_completed") echo 1; exit 0 ;;
  "devices") printf 'List of devices attached\nemulator-5554 device\n'; exit 0 ;;
esac
echo "unexpected fake ADB command: $*" >&2
exit 2
SH
chmod +x "$TMP/adb-timeout-recover"
NINO_ADB_BIN="$TMP/adb-timeout-recover"
NINO_ADB_FAKE_LOG="$TMP/timeout-recover-log"
ADB_COMMAND_TIMEOUT=1
ANDROID_SERIAL=emulator-5554
export NINO_ADB_BIN NINO_ADB_FAKE_LOG ADB_COMMAND_TIMEOUT ANDROID_SERIAL
nino_adb_guard_init
if adb shell uiautomator dump /sdcard/ui-home.xml; then
  echo "timed-out UI command unexpectedly passed"
  exit 1
fi
[ "$NINO_ADB_UNAVAILABLE" -eq 0 ] || { echo "bounded timeout recovery disabled a responsive emulator"; exit 1; }
[ "$(grep -Fxc "shell uiautomator dump /sdcard/ui-home.xml" "$NINO_ADB_FAKE_LOG")" -eq 1 ] || { echo "timed-out UI command was replayed"; exit 1; }
adb devices >/dev/null || { echo "ADB diagnostics did not resume after timeout recovery"; exit 1; }
nino_adb_guard_cleanup
unset ANDROID_SERIAL NINO_ADB_FAKE_LOG

echo "Flux-Sim ADB guard tests: PASS"
