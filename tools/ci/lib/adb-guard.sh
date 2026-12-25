#!/usr/bin/env bash
# Bound every ADB call and stop issuing commands after a confirmed disconnect.
# Source this file from a CI script, then call nino_adb_guard_init.
nino_adb_guard_init() {
  NINO_ADB_BIN="${NINO_ADB_BIN:-${ADB_BIN:-$(command -v adb || true)}}"
  local requested_timeout="${ADB_COMMAND_TIMEOUT:-20}"
  if [[ "$requested_timeout" =~ ^[1-9][0-9]{0,2}$ ]] && [ "$requested_timeout" -le 120 ]; then
    NINO_ADB_COMMAND_TIMEOUT="$requested_timeout"
  else
    NINO_ADB_COMMAND_TIMEOUT=20
    echo "::warning::ADB_COMMAND_TIMEOUT must be an integer from 1 to 120; using the safe 20s default" >&2
  fi
  NINO_ADB_UNAVAILABLE=0
}

adb() {
  if [ "${NINO_ADB_UNAVAILABLE:-0}" -eq 1 ]; then
    echo "::warning::ADB is unavailable; skipped: adb $*" >&2
    return 125
  fi
  if [ -z "${NINO_ADB_BIN:-}" ] || [ ! -x "$NINO_ADB_BIN" ]; then
    echo "::error::ADB executable is unavailable" >&2
    NINO_ADB_UNAVAILABLE=1
    return 127
  fi

  local stderr_file rc
  stderr_file=$(mktemp)
  timeout --foreground --signal=TERM --kill-after=3s "${NINO_ADB_COMMAND_TIMEOUT}s" "$NINO_ADB_BIN" "$@" 2>"$stderr_file"
  rc=$?
  if [ -s "$stderr_file" ]; then
    cat "$stderr_file" >&2
  fi

  if [ "$rc" -eq 124 ] || [ "$rc" -eq 137 ] || grep -Eqi "device .*(not found|offline)|no devices/emulators found|cannot connect to daemon|connection reset|transport.*closed" "$stderr_file"; then
    NINO_ADB_UNAVAILABLE=1
    echo "::error::ADB command failed or timed out; subsequent ADB calls are suppressed to preserve diagnostics" >&2
  fi
  rm -f "$stderr_file"
  return "$rc"
}
