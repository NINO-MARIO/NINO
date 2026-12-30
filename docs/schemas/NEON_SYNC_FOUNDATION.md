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

The table `public.nino_sync_items` stores:
- authenticated owner UUID;
- isolated namespace and record type;
- stable local record ID;
- AES-GCM ciphertext and 96-bit nonce;
- key version and monotonic record revision;
- timestamps and a deletion tombstone.

The database rejects oversized payloads and malformed identifiers. The unique key is `(owner_id, namespace, record_id)`.

Row-level security is enabled and forced. Every database transaction must set the verified identity with a transaction-local setting:

```sql
SELECT set_config('nino.user_id', '<verified-neon-auth-user-uuid>', true);
```

The value must come from a verified Neon Auth JWT, never from an untrusted request body or client-supplied owner field. The transaction-local setting must be set before any row query or mutation. If it is absent, the policy returns no rows and rejects writes.

## Security boundary

- Never put `DATABASE_URL`, database passwords, server keys, or admin credentials in browser code, WebView assets, or APKs.
- The application must verify Neon Auth sessions and use a server-side API before accessing sync rows.
- Do not expose direct database access or enable Data API for this feature as a shortcut.
- AES-GCM encryption/decryption must happen on the client. The encryption key must not be stored in Neon or derived from the account password without a reviewed key-management design.
- A new device must not silently gain decryption capability merely by signing in. Recovery/key transfer needs an explicit user-approved design.
- No raw chat transcripts, raw LOGS, prompts, model traces, API keys, provider credentials, or embeddings are eligible for sync in v1.
- Do not enable production trusted origins, production auth, or production data migration from this preview PR.

## Rollout gates

1. Apply the migration to the isolated preview branch and verify table constraints and RLS.
2. Implement and test JWT verification and transaction-scoped owner isolation in a Neon Function.
3. Implement client-side encryption, key recovery, conflict handling, tombstones, and user consent UI.
4. Test offline behavior and ensure sync failures never block local reads/writes.
5. Review privacy/security and run exact-head CI.
6. Only then consider production deployment as a separately reviewed operation.

## Known limits

- This PR establishes the database envelope only; it does not claim cross-device sync is implemented.
- The preview Neon Auth configuration has no trusted production origins.
- No user memory has been uploaded.
- RLS protects database rows only when the API verifies the JWT and sets the transaction-local identity correctly.
