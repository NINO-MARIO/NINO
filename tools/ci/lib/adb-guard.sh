#!/usr/bin/env bash
# Bound every ADB call and stop issuing commands after a confirmed disconnect.
# Source this file from a CI script, then call nino_adb_guard_init.
# Persist diagnostics in the simulator artifact because callers may suppress stderr
# while extracting a top-activity snapshot.
nino_adb_log() {
  local message="$*"
  if [ -n "${SIM_OUT:-}" ]; then
    mkdir -p "$SIM_OUT" 2>/dev/null || true
    printf '%s\n' "$message" >> "$SIM_OUT/adb-guard.log" 2>/dev/null || true
  fi
  printf '%s\n' "$message" >&2
}
nino_adb_guard_cleanup() {
  local activity_failed=0
  if [ -n "${NINO_ADB_STATE_FILE:-}" ] && [ -f "$NINO_ADB_STATE_FILE" ] &&
     grep -Fxq activity_snapshot_failed "$NINO_ADB_STATE_FILE"; then
    activity_failed=1
  fi
  if [ -n "${NINO_ADB_STATE_FILE:-}" ]; then
    rm -f "$NINO_ADB_STATE_FILE"
    unset NINO_ADB_STATE_FILE
  fi
  if [ -n "${NINO_ADB_TAP_LEDGER_FILE:-}" ]; then
    rm -f "$NINO_ADB_TAP_LEDGER_FILE"
    unset NINO_ADB_TAP_LEDGER_FILE
  fi
  if [ "$activity_failed" -eq 1 ]; then
    nino_adb_log "::error::An ADB activity snapshot was unavailable; refusing a false simulator handoff pass"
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
  NINO_ADB_TAP_LEDGER_FILE="$(mktemp "${TMPDIR:-/tmp}/nino-adb-taps.XXXXXX")" || {
    nino_adb_guard_cleanup
    echo "::error::Could not create ADB tap replay ledger" >&2
    return 1
  }

  NINO_ADB_BIN="${NINO_ADB_BIN:-${ADB_BIN:-$(type -P adb || true)}}"
  local requested_timeout="${ADB_COMMAND_TIMEOUT:-20}"
  local requested_activity_timeout="${ADB_ACTIVITY_TIMEOUT:-12}"
  if [[ "$requested_timeout" =~ ^[1-9][0-9]{0,2}$ ]] && [ "$requested_timeout" -le 120 ]; then
    NINO_ADB_COMMAND_TIMEOUT="$requested_timeout"
  else
    NINO_ADB_COMMAND_TIMEOUT=20
    echo "::warning::ADB_COMMAND_TIMEOUT must be an integer from 1 to 120; using the safe 20s default" >&2
  fi
  if [[ "$requested_activity_timeout" =~ ^[1-9][0-9]{0,2}$ ]] && [ "$requested_activity_timeout" -le 60 ]; then
    NINO_ADB_ACTIVITY_TIMEOUT="$requested_activity_timeout"
  else
    NINO_ADB_ACTIVITY_TIMEOUT=12
    nino_adb_log "::warning::ADB_ACTIVITY_TIMEOUT must be an integer from 1 to 60; using the safe 12s default"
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



# Resolve the single emulator managed by the Android runner. The runner may not
# export ANDROID_SERIAL even though it starts emulator-5554; without this value,
# bounded offline recovery cannot target the device. Ambiguous inventories fail
# closed instead of guessing or sending commands to an arbitrary device.
nino_adb_select_serial() {
  if [ -n "${ANDROID_SERIAL:-}" ]; then
    if [[ "$ANDROID_SERIAL" =~ ^emulator-[0-9]+$ ]]; then
      nino_adb_log "::notice::Using explicitly configured emulator serial: $ANDROID_SERIAL"
      return 0
    fi
    nino_adb_log "::error::ANDROID_SERIAL must identify an emulator (emulator-N); refusing an ambiguous target"
    return 2
  fi

  local devices_file
  devices_file=$(mktemp) || {
    nino_adb_log "::error::Could not create temporary ADB device inventory"
    return 1
  }
  if ! timeout --foreground --signal=TERM --kill-after=1s 5s "$NINO_ADB_BIN" devices >"$devices_file" 2>&1; then
    nino_adb_log "::error::Could not read the ADB device inventory; emulator serial remains unknown"
    rm -f "$devices_file"
    return 1
  fi

  local -a serials=()
  mapfile -t serials < <(awk '$1 ~ /^emulator-[0-9]+$/ && $2 ~ /^(device|offline|unauthorized)$/{print $1}' "$devices_file" | sort -u)
  rm -f "$devices_file"

  if [ "${#serials[@]}" -ne 1 ]; then
    if [ "${#serials[@]}" -eq 0 ]; then
      nino_adb_log "::error::ADB inventory contains no emulator serial; refusing recovery without a verified target"
    else
      nino_adb_log "::error::ADB inventory contains multiple emulators; set ANDROID_SERIAL explicitly instead of guessing"
    fi
    return 1
  fi

  ANDROID_SERIAL="${serials[0]}"
  export ANDROID_SERIAL
  nino_adb_log "::notice::Selected the only emulator in the ADB inventory: $ANDROID_SERIAL"
  return 0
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
       ! grep -Eqi "(^|[[:space:]])error: closed([[:space:]]|$)|device .*(not found|offline)|no devices/emulators found|cannot connect to daemon|connection reset|transport.*closed" "$stderr_file" &&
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


# Recover only a transient offline emulator transport. Recovery is bounded and
# must prove the selected emulator is booted before any command is retried.
nino_adb_recover_offline() {
  local serial="${ANDROID_SERIAL:-}" state
  [ -n "$serial" ] || {
    nino_adb_log "::warning::ADB transport recovery unavailable because ANDROID_SERIAL is not set"
    return 1
  }
  nino_adb_log "::notice::Starting bounded ADB transport recovery"
  timeout --foreground --signal=TERM --kill-after=1s 5s "$NINO_ADB_BIN" start-server >/dev/null 2>&1 || true
  timeout --foreground --signal=TERM --kill-after=1s 5s "$NINO_ADB_BIN" reconnect offline >/dev/null 2>&1 || true
  if ! timeout --foreground --signal=TERM --kill-after=1s 12s "$NINO_ADB_BIN" -s "$serial" wait-for-device >/dev/null 2>&1; then
    nino_adb_log "::warning::ADB recovery did not reattach the emulator within 12s"
    return 1
  fi
  state=$(timeout --foreground --signal=TERM --kill-after=1s 8s "$NINO_ADB_BIN" -s "$serial" shell getprop sys.boot_completed 2>/dev/null) || {
    nino_adb_log "::warning::ADB recovery reattached the emulator but could not verify boot readiness"
    return 1
  }
  if [ "$state" != "1" ]; then
    nino_adb_log "::warning::ADB recovery did not verify sys.boot_completed=1"
    return 1
  fi
  nino_adb_log "::notice::ADB transport recovery confirmed emulator boot readiness"
  return 0
}

adb() {
  if nino_adb_is_unavailable; then
    echo "::warning::ADB is unavailable; skipped: adb $*" >&2
    return 125
  fi
  if [ -z "$NINO_ADB_BIN" ] || [ ! -x "$NINO_ADB_BIN" ]; then
    NINO_ADB_UNAVAILABLE=1
    [ -n "$NINO_ADB_STATE_FILE" ] && printf 'unavailable\n' > "$NINO_ADB_STATE_FILE" 2>/dev/null || true
    echo "::error::ADB executable is unavailable" >&2
    return 127
  fi
  local stderr_file rc snapshot tap_key
  if [ "${NINO_ADB_NO_REPLAY_TAPS:-0}" = "1" ] && [ "$#" -ge 5 ] &&
     [ "$1" = "shell" ] && [ "$2" = "input" ] && [ "$3" = "tap" ]; then
    if [ -z "${NINO_ADB_TAP_LEDGER_FILE:-}" ] || [ ! -f "$NINO_ADB_TAP_LEDGER_FILE" ]; then
      nino_adb_log "::error::Tap replay protection is enabled but its ledger is unavailable; refusing the tap"
      return 125
    fi
    tap_key="tap:$4:$5"
    if grep -Fxq "$tap_key" "$NINO_ADB_TAP_LEDGER_FILE"; then
      nino_adb_log "::warning::Duplicate state-changing tap suppressed; the original dispatch is never replayed ($4,$5)"
      return 125
    fi
    printf '%s\n' "$tap_key" >> "$NINO_ADB_TAP_LEDGER_FILE" || {
      nino_adb_log "::error::Could not persist tap replay guard; refusing the tap"
      return 125
    }
  fi
  stderr_file=$(mktemp) || return 125
  if [ "$#" -ge 4 ] && [ "$1" = "shell" ] && [ "$2" = "dumpsys" ] &&
     [ "$3" = "activity" ] && [ "$4" = "activities" ]; then
    local attempt
    for attempt in 1 2 3; do
      : > "$stderr_file"
      if snapshot=$(timeout --foreground --signal=TERM --kill-after=3s "$NINO_ADB_ACTIVITY_TIMEOUT"s "$NINO_ADB_BIN" "$@" 2>"$stderr_file"); then
        if grep -q topResumedActivity <<< "$snapshot"; then
          [ -s "$stderr_file" ] && cat "$stderr_file" >&2
          # A later trustworthy snapshot clears any earlier read-only inspection failure.
          printf 'available\n' > "$NINO_ADB_STATE_FILE" 2>/dev/null || true
          rm -f "$stderr_file"
          printf '%s\n' "$snapshot"
          return 0
        fi
        [ -s "$stderr_file" ] && cat "$stderr_file" >&2
        if [ "$attempt" -lt 3 ]; then
          nino_adb_log "::warning::ADB activity snapshot is incomplete (attempt $attempt/3); retrying inspection without disabling transport"
          sleep 1
          continue
        fi
        printf 'available\nactivity_snapshot_failed\n' > "$NINO_ADB_STATE_FILE" 2>/dev/null || true
        nino_adb_log "::error::ADB activity snapshot remained incomplete after 3 attempts; transport remains available but simulator evidence is untrusted"
        rm -f "$stderr_file"
        return 1
      else
        rc=$?
        [ -s "$stderr_file" ] && cat "$stderr_file" >&2
        # A read-only Activity snapshot timeout is not proof that the ADB
        # transport is dead. Keep transport available for bounded later retries.
        if [ "$rc" -eq 124 ] || [ "$rc" -eq 137 ]; then
          printf 'available\nactivity_snapshot_failed\n' > "$NINO_ADB_STATE_FILE" 2>/dev/null || true
          nino_adb_log "::warning::ADB activity snapshot timed out after ${NINO_ADB_ACTIVITY_TIMEOUT}s; transport remains available for a later read-only retry"
          rm -f "$stderr_file"
          return "$rc"
        fi
        local transport_detail
        if grep -Eqi "(^|[[:space:]])error: closed([[:space:]]|$)|device .*(not found|offline)|no devices/emulators found|cannot connect to daemon|connection reset|transport.*closed" "$stderr_file"; then
          transport_detail="$(tr '\n' ' ' < "$stderr_file" | cut -c1-400)"
          if nino_adb_recover_offline; then
            nino_adb_log "::warning::ADB transport recovered after a transient Activity inspection transport error; retrying read-only snapshot. Detail: $transport_detail"
            rm -f "$stderr_file"
            continue
          fi
          NINO_ADB_UNAVAILABLE=1
          printf 'unavailable\nactivity_snapshot_failed\n' > "$NINO_ADB_STATE_FILE" 2>/dev/null || true
          nino_adb_log "::error::ADB transport recovery failed during Activity inspection; subsequent calls are suppressed. Detail: $transport_detail"
          rm -f "$stderr_file"
          return "$rc"
        fi
        if [ "$attempt" -lt 3 ]; then
          nino_adb_log "::warning::ADB activity inspection failed without a confirmed transport failure (attempt $attempt/3); retrying"
          sleep 1
          continue
        fi
        printf 'available\nactivity_snapshot_failed\n' > "$NINO_ADB_STATE_FILE" 2>/dev/null || true
        nino_adb_log "::error::ADB activity inspection failed after 3 attempts; transport remains available for diagnostics"
        rm -f "$stderr_file"
        return "$rc"
      fi
    done
  fi
  timeout --foreground --signal=TERM --kill-after=3s "$NINO_ADB_COMMAND_TIMEOUT"s "$NINO_ADB_BIN" "$@" 2>"$stderr_file"
  rc=$?
  if [ -s "$stderr_file" ]; then cat "$stderr_file" >&2; fi
  # Recover recognized transport errors for subsequent diagnostics, but never replay
  # the original command: taps and other state-changing operations may already have
  # reached the device even when ADB reports a transport failure.
  local transport_detail
  if [ "$rc" -ne 124 ] && [ "$rc" -ne 137 ] &&
     grep -Eqi "(^|[[:space:]])error: closed([[:space:]]|$)|device .*(not found|offline)|no devices/emulators found|cannot connect to daemon|connection reset|transport.*closed" "$stderr_file"; then
    transport_detail="$(tr '\n' ' ' < "$stderr_file" | cut -c1-400)"
    if nino_adb_recover_offline; then
      nino_adb_log "::warning::ADB transport recovered after a transport error; original command remains failed and was not replayed. Detail: $transport_detail"
      rm -f "$stderr_file"
      [ "$rc" -ne 0 ] || rc=1
      return "$rc"
    fi
    NINO_ADB_UNAVAILABLE=1
    printf 'unavailable\n' > "$NINO_ADB_STATE_FILE" 2>/dev/null || true
    nino_adb_log "::error::ADB transport recovery failed; subsequent calls are suppressed and the original command was not replayed. Detail: $transport_detail"
    rm -f "$stderr_file"
    [ "$rc" -ne 0 ] || rc=1
    return "$rc"
  fi
  if [ "$rc" -eq 124 ] || [ "$rc" -eq 137 ]; then
    # The original command may already have reached Android. Never replay it;
    # recover only the transport so later diagnostics can still run.
    if nino_adb_recover_offline; then
      nino_adb_log "::warning::ADB command timed out; bounded recovery restored transport for subsequent calls; original command was not replayed"
      rm -f "$stderr_file"
      [ "$rc" -ne 0 ] || rc=1
      return "$rc"
    fi
    NINO_ADB_UNAVAILABLE=1
    printf 'unavailable\n' > "$NINO_ADB_STATE_FILE" 2>/dev/null || true
    nino_adb_log "::error::ADB command timed out and bounded transport recovery failed; subsequent ADB calls are suppressed"
    [ "$rc" -ne 0 ] || rc=1
  fi
  rm -f "$stderr_file"
  return "$rc"
}
