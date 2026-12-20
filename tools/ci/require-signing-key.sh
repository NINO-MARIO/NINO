#!/usr/bin/env bash
# Fail closed before any production APK or OTA publication.
# env: SIGNED, NINO_KEYSTORE, SIGN_PASS, GITHUB_ENV
set -euo pipefail
fail() { echo "::error::$*" >&2; exit 1; }
[ "${SIGNED:-0}" = "1" ] || fail "Production release requires the encrypted project signing key and NINO_SIGN_PASS."
[ -n "${NINO_KEYSTORE:-}" ] && [ -s "$NINO_KEYSTORE" ] || fail "Project keystore is missing or empty."
[ -n "${SIGN_PASS:-}" ] || fail "NINO_SIGN_PASS is unavailable."
command -v keytool >/dev/null 2>&1 || fail "keytool is unavailable; cannot verify project certificate."
FP=$(keytool -list -v -keystore "$NINO_KEYSTORE" -storepass:env SIGN_PASS -alias nino 2>/dev/null | sed -n 's/.*SHA256: //p' | head -n 1 | tr -d ':' | tr '[:lower:]' '[:upper:]')
[[ "$FP" =~ ^[A-F0-9]{64}$ ]] || fail "Project keystore certificate fingerprint could not be verified."
if [ -n "${GITHUB_ENV:-}" ]; then
  echo "NINO_EXPECTED_SIGNER_SHA256=$FP" >> "$GITHUB_ENV"
fi
echo "Project signing key verified (SHA-256 fingerprint recorded)."
