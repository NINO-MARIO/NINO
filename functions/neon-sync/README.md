# NINO Neon Sync Function

Preview-only API for explicitly selected, client-encrypted sync envelopes. It is not wired into NINO's UI and is not deployed to production.

## Security contract

- Verify Neon Managed Auth EdDSA JWT signatures against the injected JWKS URL.
- Require matching issuer and audience, valid expiry/not-before, and a UUID `sub`.
- Never accept a caller-provided owner ID.
- Every database operation starts a transaction, switches to `nino_sync_api` (NOLOGIN, NOSUPERUSER, NOBYPASSRLS), then sets `nino.user_id` from the verified JWT subject with a transaction-local setting.
- The intended role contract grants only SELECT, INSERT and UPDATE on the sync table; physical DELETE is revoked because the API uses revisioned tombstones. The preview role was initially provisioned with DELETE through Neon’s `read_write` preset; apply `docs/schemas/neon-sync-v2-role-grants.sql` and verify DELETE is false before deploying any Function.
- Use parameterized SQL and optimistic revisions. Invalid auth fails before database access.
- Payloads are opaque ciphertext; this API does not encrypt or decrypt. The client-side AES-GCM helper exists and is loaded by the chat page, but it is not wired into sign-in, consent, or sync. Key recovery remains unimplemented.
- Browser origins are denied unless an exact comma-separated origin is supplied in `NINO_ALLOWED_ORIGINS`. The preview has no browser origins configured.
- No chat transcripts, raw LOGS, prompts, model traces, embeddings, credentials, or personal memory are uploaded.

## Routes

- `GET /health`: public liveness response; no database access.
- `GET /v1/items?namespace=<name>&limit=1..100`: authenticated, namespace-scoped read with optional `afterUpdatedAt` and `afterRecordId` cursor.
- `POST /v1/items`: authenticated upsert with namespace, recordType, recordId, base64 ciphertext, 12-byte base64 nonce, keyVersion, and expectedRevision (0 for insert; current revision for update).
- `POST /v1/items/tombstone`: authenticated tombstone update with namespace, recordId, and expectedRevision.

All `/v1/items` routes require `Authorization: Bearer <Neon Auth JWT>`. Conflicts return 409; database errors fail closed with 503.

## Preview role

The preview branch has a non-login `nino_sync_api` role with no BYPASSRLS and membership granted to `nino_owner` so the Function can use `SET LOCAL ROLE`. The role was provisioned and verified on the isolated preview branch. `role-grants.sql` records the grant contract. Production role creation/grants were not performed.

## Validation

`npm install --no-package-lock --ignore-scripts --no-audit --no-fund` then `npm test`. Deployment remains separate until the client encryption/key recovery and consent design is complete and a precise preview-origin allowlist is approved.


## Client-side encryption

NINO now includes `js/neon-sync-crypto.js`, a browser Web Crypto helper using PBKDF2-HMAC-SHA-256 and AES-256-GCM. It has no network or LLM dependency and does not persist the passphrase/key. A separate user-chosen sync passphrase is required on each device; losing it means the encrypted data cannot be recovered. The helper is loaded by the chat page but not yet wired to sign-in, consent, or sync operations.
