#!/usr/bin/env bash
# Bound every ADB call and stop issuing commands after a confirmed disconnect.
# Source this file from a CI script, then call nino_adb_guard_init.
nino_adb_guard_cleanup() {
  local activity_failed=0
  if [ -n "${NINO_ADB_STATE_FILE:-}" ] && [ -f "$NINO_ADB_STATE_FILE" ] &&
     grep -q '^activity_snapshot_failed

nino_adb_guard_init() {
  nino_adb_guard_cleanup
  NINO_ADB_STATE_FILE="$(mktemp "${TMPDIR:-/tmp}/nino-adb-guard.XXXXXX")" || {
    echo "::error::Could not create ADB guard state file" >&2
    return 1
  }
  printf 'available\n' > "$NINO_ADB_STATE_FILE" || {
    nino_adb_guard_cleanup
    echo "::error::Could not initialize ADB guard state file" >&2
    return 1
  }

  NINO_ADB_BIN="${NINO_ADB_BIN:-${ADB_BIN:-$(type -P adb || true)}}"
  local requested_timeout="${ADB_COMMAND_TIMEOUT:-20}"
  if [[ "$requested_timeout" =~ ^[1-9][0-9]{0,2}$ ]] && [ "$requested_timeout" -le 120 ]; then
    NINO_ADB_COMMAND_TIMEOUT="$requested_timeout"
  else
    NINO_ADB_COMMAND_TIMEOUT=20
    echo "::warning::ADB_COMMAND_TIMEOUT must be an integer from 1 to 120; using the safe 20s default" >&2
  fi
  NINO_ADB_UNAVAILABLE=0
}

nino_adb_is_unavailable() {
  if [ "${NINO_ADB_UNAVAILABLE:-0}" -eq 1 ]; then
    return 0
  fi
  if [ -n "${NINO_ADB_STATE_FILE:-}" ] &&
     [ -f "$NINO_ADB_STATE_FILE" ] &&
     grep -q '^unavailable$' "$NINO_ADB_STATE_FILE"; then
    NINO_ADB_UNAVAILABLE=1
    return 0
  fi
  return 1
}


nino_adb_wait_for_device() {
  if nino_adb_is_unavailable; then
    echo "::error::ADB guard is already in the unavailable state before emulator boot" >&2
    return 125
  fi
  if [ -z "${NINO_ADB_BIN:-}" ] || [ ! -x "$NINO_ADB_BIN" ]; then
    NINO_ADB_UNAVAILABLE=1
    [ -n "${NINO_ADB_STATE_FILE:-}" ] && printf 'unavailable\n' > "$NINO_ADB_STATE_FILE" 2>/dev/null || true
    echo "::error::ADB executable is unavailable during boot readiness check" >&2
    return 127
  fi

  local boot_timeout="${ADB_BOOT_TIMEOUT:-60}" deadline stderr_file state rc
  if [[ ! "$boot_timeout" =~ ^[1-9][0-9]{0,2}$ ]] || [ "$boot_timeout" -gt 180 ]; then
    boot_timeout=60
    echo "::warning::ADB_BOOT_TIMEOUT must be an integer from 1 to 180; using the safe 60s default" >&2
  fi
  deadline=$((SECONDS + boot_timeout))
  while [ "$SECONDS" -lt "$deadline" ]; do
    stderr_file=$(mktemp) || return 125
    if [ -n "${ANDROID_SERIAL:-}" ]; then
      if state=$(timeout --foreground --signal=TERM --kill-after=3s 5s "$NINO_ADB_BIN" -s "$ANDROID_SERIAL" shell getprop sys.boot_completed 2>"$stderr_file"); then
        rc=0
      else
        rc=$?
      fi
    else
      if state=$(timeout --foreground --signal=TERM --kill-after=3s 5s "$NINO_ADB_BIN" shell getprop sys.boot_completed 2>"$stderr_file"); then
        rc=0
      else
        rc=$?
      fi
    fi
    if [ "$rc" -eq 0 ] && [ "$state" = "1" ]; then
      rm -f "$stderr_file"
      echo "ADB emulator boot readiness: complete"
      return 0
    fi
    if [ -s "$stderr_file" ] &&
       ! grep -Eqi "device .*(not found|offline)|no devices/emulators found|cannot connect to daemon|connection reset|transport.*closed" "$stderr_file" &&
       [ "$rc" -ne 124 ] && [ "$rc" -ne 137 ]; then
      cat "$stderr_file" >&2
      rm -f "$stderr_file"
      NINO_ADB_UNAVAILABLE=1
      printf 'unavailable\n' > "$NINO_ADB_STATE_FILE" 2>/dev/null || true
      echo "::error::ADB boot readiness probe failed with a non-recoverable error" >&2
      return "$rc"
    fi
    rm -f "$stderr_file"
    sleep 1
  done

  NINO_ADB_UNAVAILABLE=1
  printf 'unavailable\n' > "$NINO_ADB_STATE_FILE" 2>/dev/null || true
  echo "::error::Emulator did not reach sys.boot_completed=1 within ${boot_timeout}s; subsequent ADB calls are suppressed" >&2
  return 124
}

adb() {
  if nino_adb_is_unavailable; then
    echo "::warning::ADB is unavailable; skipped: adb $*" >&2
    return 125
  fi
  if [ -z "${NINO_ADB_BIN:-}" ] || [ ! -x "$NINO_ADB_BIN" ]; then
    NINO_ADB_UNAVAILABLE=1
    [ -n "${NINO_ADB_STATE_FILE:-}" ] && printf 'unavailable\n' > "$NINO_ADB_STATE_FILE" 2>/dev/null || true
    echo "::error::ADB executable is unavailable" >&2
    return 127
  fi

  local stderr_file rc snapshot
  stderr_file=$(mktemp) || return 125

  # Activity snapshots drive a negative assertion in sim-test.sh: an empty or
  # failed snapshot must never be interpreted as proof that MainActivity exited.
  if [ "$#" -ge 4 ] && [ "$1" = "shell" ] && [ "$2" = "dumpsys" ] &&
     [ "$3" = "activity" ] && [ "$4" = "activities" ]; then
    if snapshot=$(timeout --foreground --signal=TERM --kill-after=3s "${NINO_ADB_COMMAND_TIMEOUT}s" "$NINO_ADB_BIN" "$@" 2>"$stderr_file"); then
      if [ -s "$stderr_file" ]; then cat "$stderr_file" >&2; fi
      rm -f "$stderr_file"
      if ! grep -q 'topResumedActivity' <<< "$snapshot"; then
        NINO_ADB_UNAVAILABLE=1
        [ -n "${NINO_ADB_STATE_FILE:-}" ] && printf 'unavailable\nactivity_snapshot_failed\n' > "$NINO_ADB_STATE_FILE" 2>/dev/null || true
        echo "::error::ADB activity snapshot succeeded without topResumedActivity; simulator result is not trustworthy" >&2
        return 1
      fi
      printf '%s\n' "$snapshot"
      return 0
    else
      rc=$?
      [ -s "$stderr_file" ] && cat "$stderr_file" >&2
      if [ "$rc" -eq 124 ] || [ "$rc" -eq 137 ] ||
         grep -Eqi "device .*(not found|offline)|no devices/emulators found|cannot connect to daemon|connection reset|transport.*closed" "$stderr_file"; then
        NINO_ADB_UNAVAILABLE=1
        printf 'unavailable\n' > "$NINO_ADB_STATE_FILE" 2>/dev/null || true
      fi
      rm -f "$stderr_file"
      NINO_ADB_UNAVAILABLE=1
      [ -n "${NINO_ADB_STATE_FILE:-}" ] && printf 'unavailable\nactivity_snapshot_failed\n' > "$NINO_ADB_STATE_FILE" 2>/dev/null || true
      echo "::error::ADB activity snapshot command failed; simulator result is not trustworthy" >&2
      return "$rc"
    fi
  fi

  timeout --foreground --signal=TERM --kill-after=3s "${NINO_ADB_COMMAND_TIMEOUT}s" "$NINO_ADB_BIN" "$@" 2>"$stderr_file"
  rc=$?
  if [ -s "$stderr_file" ]; then cat "$stderr_file" >&2; fi
  if [ "$rc" -eq 124 ] || [ "$rc" -eq 137 ] ||
     grep -Eqi "device .*(not found|offline)|no devices/emulators found|cannot connect to daemon|connection reset|transport.*closed" "$stderr_file"; then
    NINO_ADB_UNAVAILABLE=1
    printf 'unavailable\n' > "$NINO_ADB_STATE_FILE" 2>/dev/null || true
    echo "::error::ADB command failed or timed out; subsequent ADB calls are suppressed to preserve diagnostics" >&2
    [ "$rc" -ne 0 ] || rc=1
  fi
  rm -f "$stderr_file"
  return "$rc"
}
 "$NINO_ADB_STATE_FILE"; then
    activity_failed=1
  fi
  if [ -n "${NINO_ADB_STATE_FILE:-}" ]; then
    rm -f "$NINO_ADB_STATE_FILE"
    unset NINO_ADB_STATE_FILE
  fi
  if [ "$activity_failed" -eq 1 ]; then
    echo "::error::An ADB activity snapshot was unavailable; refusing a false simulator handoff pass" >&2
    exit 1
  fi
}

nino_adb_guard_init() {
  nino_adb_guard_cleanup
  NINO_ADB_STATE_FILE="$(mktemp "${TMPDIR:-/tmp}/nino-adb-guard.XXXXXX")" || {
    echo "::error::Could not create ADB guard state file" >&2
    return 1
  }
  printf 'available\n' > "$NINO_ADB_STATE_FILE" || {
    nino_adb_guard_cleanup
    echo "::error::Could not initialize ADB guard state file" >&2
    return 1
  }

  NINO_ADB_BIN="${NINO_ADB_BIN:-${ADB_BIN:-$(type -P adb || true)}}"
  local requested_timeout="${ADB_COMMAND_TIMEOUT:-20}"
  if [[ "$requested_timeout" =~ ^[1-9][0-9]{0,2}$ ]] && [ "$requested_timeout" -le 120 ]; then
    NINO_ADB_COMMAND_TIMEOUT="$requested_timeout"
  else
    NINO_ADB_COMMAND_TIMEOUT=20
    echo "::warning::ADB_COMMAND_TIMEOUT must be an integer from 1 to 120; using the safe 20s default" >&2
  fi
  NINO_ADB_UNAVAILABLE=0
}

nino_adb_is_unavailable() {
  if [ "${NINO_ADB_UNAVAILABLE:-0}" -eq 1 ]; then
    return 0
  fi
  if [ -n "${NINO_ADB_STATE_FILE:-}" ] &&
     [ -f "$NINO_ADB_STATE_FILE" ] &&
     grep -q '^unavailable$' "$NINO_ADB_STATE_FILE"; then
    NINO_ADB_UNAVAILABLE=1
    return 0
  fi
  return 1
}


nino_adb_wait_for_device() {
  if nino_adb_is_unavailable; then
    echo "::error::ADB guard is already in the unavailable state before emulator boot" >&2
    return 125
  fi
  if [ -z "${NINO_ADB_BIN:-}" ] || [ ! -x "$NINO_ADB_BIN" ]; then
    NINO_ADB_UNAVAILABLE=1
    [ -n "${NINO_ADB_STATE_FILE:-}" ] && printf 'unavailable\n' > "$NINO_ADB_STATE_FILE" 2>/dev/null || true
    echo "::error::ADB executable is unavailable during boot readiness check" >&2
    return 127
  fi

  local boot_timeout="${ADB_BOOT_TIMEOUT:-60}" deadline stderr_file state rc
  if [[ ! "$boot_timeout" =~ ^[1-9][0-9]{0,2}$ ]] || [ "$boot_timeout" -gt 180 ]; then
    boot_timeout=60
    echo "::warning::ADB_BOOT_TIMEOUT must be an integer from 1 to 180; using the safe 60s default" >&2
  fi
  deadline=$((SECONDS + boot_timeout))
  while [ "$SECONDS" -lt "$deadline" ]; do
    stderr_file=$(mktemp) || return 125
    if [ -n "${ANDROID_SERIAL:-}" ]; then
      if state=$(timeout --foreground --signal=TERM --kill-after=3s 5s "$NINO_ADB_BIN" -s "$ANDROID_SERIAL" shell getprop sys.boot_completed 2>"$stderr_file"); then
        rc=0
      else
        rc=$?
      fi
    else
      if state=$(timeout --foreground --signal=TERM --kill-after=3s 5s "$NINO_ADB_BIN" shell getprop sys.boot_completed 2>"$stderr_file"); then
        rc=0
      else
        rc=$?
      fi
    fi
    if [ "$rc" -eq 0 ] && [ "$state" = "1" ]; then
      rm -f "$stderr_file"
      echo "ADB emulator boot readiness: complete"
      return 0
    fi
    if [ -s "$stderr_file" ] &&
       ! grep -Eqi "device .*(not found|offline)|no devices/emulators found|cannot connect to daemon|connection reset|transport.*closed" "$stderr_file" &&
       [ "$rc" -ne 124 ] && [ "$rc" -ne 137 ]; then
      cat "$stderr_file" >&2
      rm -f "$stderr_file"
      NINO_ADB_UNAVAILABLE=1
      printf 'unavailable\n' > "$NINO_ADB_STATE_FILE" 2>/dev/null || true
      echo "::error::ADB boot readiness probe failed with a non-recoverable error" >&2
      return "$rc"
    fi
    rm -f "$stderr_file"
    sleep 1
  done

  NINO_ADB_UNAVAILABLE=1
  printf 'unavailable\n' > "$NINO_ADB_STATE_FILE" 2>/dev/null || true
  echo "::error::Emulator did not reach sys.boot_completed=1 within ${boot_timeout}s; subsequent ADB calls are suppressed" >&2
  return 124
}

adb() {
  if nino_adb_is_unavailable; then
    echo "::warning::ADB is unavailable; skipped: adb $*" >&2
    return 125
  fi
  if [ -z "${NINO_ADB_BIN:-}" ] || [ ! -x "$NINO_ADB_BIN" ]; then
    NINO_ADB_UNAVAILABLE=1
    [ -n "${NINO_ADB_STATE_FILE:-}" ] && printf 'unavailable\n' > "$NINO_ADB_STATE_FILE" 2>/dev/null || true
    echo "::error::ADB executable is unavailable" >&2
    return 127
  fi

  local stderr_file rc snapshot
  stderr_file=$(mktemp) || return 125

  # Activity snapshots drive a negative assertion in sim-test.sh: an empty or
  # failed snapshot must never be interpreted as proof that MainActivity exited.
  if [ "$#" -ge 4 ] && [ "$1" = "shell" ] && [ "$2" = "dumpsys" ] &&
     [ "$3" = "activity" ] && [ "$4" = "activities" ]; then
    if snapshot=$(timeout --foreground --signal=TERM --kill-after=3s "${NINO_ADB_COMMAND_TIMEOUT}s" "$NINO_ADB_BIN" "$@" 2>"$stderr_file"); then
      if [ -s "$stderr_file" ]; then cat "$stderr_file" >&2; fi
      rm -f "$stderr_file"
      if ! grep -q 'topResumedActivity' <<< "$snapshot"; then
        FAIL=1
        echo "::error::ADB activity snapshot succeeded without topResumedActivity; simulator result is not trustworthy" >&2
        return 1
      fi
      printf '%s\n' "$snapshot"
      return 0
    else
      rc=$?
      [ -s "$stderr_file" ] && cat "$stderr_file" >&2
      if [ "$rc" -eq 124 ] || [ "$rc" -eq 137 ] ||
         grep -Eqi "device .*(not found|offline)|no devices/emulators found|cannot connect to daemon|connection reset|transport.*closed" "$stderr_file"; then
        NINO_ADB_UNAVAILABLE=1
        printf 'unavailable\n' > "$NINO_ADB_STATE_FILE" 2>/dev/null || true
      fi
      rm -f "$stderr_file"
      FAIL=1
      echo "::error::ADB activity snapshot command failed; simulator result is not trustworthy" >&2
      return "$rc"
    fi
  fi

  timeout --foreground --signal=TERM --kill-after=3s "${NINO_ADB_COMMAND_TIMEOUT}s" "$NINO_ADB_BIN" "$@" 2>"$stderr_file"
  rc=$?
  if [ -s "$stderr_file" ]; then cat "$stderr_file" >&2; fi
  if [ "$rc" -eq 124 ] || [ "$rc" -eq 137 ] ||
     grep -Eqi "device .*(not found|offline)|no devices/emulators found|cannot connect to daemon|connection reset|transport.*closed" "$stderr_file"; then
    NINO_ADB_UNAVAILABLE=1
    printf 'unavailable\n' > "$NINO_ADB_STATE_FILE" 2>/dev/null || true
    echo "::error::ADB command failed or timed out; subsequent ADB calls are suppressed to preserve diagnostics" >&2
    [ "$rc" -ne 0 ] || rc=1
  fi
  rm -f "$stderr_file"
  return "$rc"
}
