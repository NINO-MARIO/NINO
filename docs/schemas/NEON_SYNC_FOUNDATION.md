# NINO × Neon — Sync Foundation v1

**Status:** Preview-only foundation; not production-enabled.  
**Source of truth:** NINO's existing local stores remain authoritative.  
**External resource:** Neon project `nino-production`, preview branch `nino-neon-sync-pr-2026-12-30`.

## Decision

Neon is an optional sync service, not a replacement for NINO's local memory.

- Existing IndexedDB stores (`sessions`, `episodic`, `vectors`, `characters`, `character-chats`) remain unchanged.
- Existing chat-memory summarization, MiM state, knowledge library, and local files remain local.
- Sync is opt-in and must be disabled by default.
- Only records explicitly selected by the user may be synchronized.
- Sync envelopes contain client-side encrypted bytes, not plaintext.
- Personal memory, MiM memory, knowledge, and settings use separate namespaces.
- A local-only user must retain the existing experience without signing in or reaching Neon.

## Database contract

Migration: `docs/schemas/neon-sync-v1.sql`

The table `public.nino_sync_items` stores authenticated owner UUID, isolated namespace and record type, stable local record ID, AES-GCM ciphertext and 96-bit nonce, key version, revision, timestamps and a deletion tombstone.

Row-level security is enabled and forced. The policy checks the transaction-local `nino.user_id` setting. That value must come from a verified Neon Auth JWT, never from an untrusted request body or client-supplied owner field.

## Restricted database role

The preview branch has a dedicated `nino_sync_api` role provisioned through Neon Management with `NOLOGIN`, `NOSUPERUSER`, and `NOBYPASSRLS`. It is a member granted to `nino_owner` so the Function can switch roles within each transaction. The actual transaction was tested: `current_user=nino_sync_api`, `rolbypassrls=false`, and no identity means zero visible rows. The preview role was initially provisioned using Neon’s `read_write` preset, which also grants physical DELETE; the API itself uses tombstones and never needs DELETE. The grant contract now explicitly revokes DELETE, and that SQL must be applied and verified before any Function deployment.

Grant contract: `docs/schemas/neon-sync-v2-role-grants.sql`. The owner role name is preview-specific; production role provisioning is not performed.

## Function API

Source: `functions/neon-sync/index.mjs`. It verifies Neon Managed Auth EdDSA JWT signatures against the injected JWKS, checks issuer/audience/expiry/subject, derives owner identity only from verified `sub`, and runs SQL using parameterized values after `SET LOCAL ROLE nino_sync_api`. It exposes bounded read, optimistic upsert, and tombstone routes. Tests cover JWT verification, envelope bounds, origin checks, transaction role setup, rollback, and parameterized writes.

The Function source and focused Node 24 test/bundle workflow are in this PR. **It has not been deployed**. No trusted browser origins are configured, and the app does not call it yet.

## Security boundary

- Never put `DATABASE_URL`, database passwords, server keys, or admin credentials in browser code, WebView assets, or APKs.
- AES-GCM encryption/decryption must happen on the client. The encryption key must not be stored in Neon or derived from the account password without a reviewed key-management design.
- A new device must not silently gain decryption capability merely by signing in. Recovery/key transfer needs an explicit user-approved design.
- No raw chat transcripts, raw LOGS, prompts, model traces, API keys, provider credentials, or embeddings are eligible for sync in v1.
- Browser origins are denied unless an exact `NINO_ALLOWED_ORIGINS` allowlist is configured. No preview origin is configured.
- Keep existing local memory as the offline source of truth; sync failures must never block local reads/writes.

## Rollout gates

1. Preview-only schema and role isolation are verified.
2. Function source passes exact-head tests and bundle build; deploy only after explicit preview deployment approval.
3. Integrate the existing client-side encryption helper into an explicitly consented sync flow; design key recovery, conflict handling, tombstones, and consent UI.
4. Test offline behavior and ensure sync failures never block local reads/writes.
5. Review privacy/security and run exact-head CI.
6. Only then consider production deployment as a separately reviewed operation.

No user memory has been uploaded. Cross-device sync is not yet implemented.


## Client-side encryption helper

Runtime helper: `js/neon-sync-crypto.js`, loaded by `chat.html`. It uses the platform Web Crypto API only; no network calls, external library, LLM provider, or API key are required.

- Derive a non-extractable AES-256-GCM key from a separate user-chosen sync passphrase using PBKDF2-HMAC-SHA-256 (600,000 iterations) and a per-account domain-separated salt.
- Generate a fresh 96-bit random nonce for every record encryption.
- Authenticate account UUID, namespace, record type, record ID, and key version as AES-GCM additional authenticated data.
- Enforce bounded plaintext/ciphertext sizes and reject malformed envelopes.
- Keep the passphrase and key out of localStorage, IndexedDB, logs, and the server. The key exists only in the caller's memory.
- The same separate passphrase can derive the same key on another device for the same account. A lost passphrase cannot be recovered by NINO or Neon; users must not use their Neon login password as the sync passphrase.

The helper is loaded but not yet called by the app. No consent UI, sign-in flow, passphrase entry/recovery UI, background sync, or upload of local memories has been implemented. Sync remains inactive and offline memory behavior is unchanged.
