-- NINO sync foundation v1
-- Store only client-encrypted, explicitly selected records. Never store plaintext chat or raw memory here.
-- Apply to an isolated Neon preview branch first; production promotion is a separate reviewed step.

CREATE TABLE IF NOT EXISTS public.nino_sync_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES neon_auth."user"(id) ON DELETE CASCADE,
  namespace text NOT NULL CHECK (namespace ~ '^[a-z][a-z0-9_-]{0,31}$'),
  record_type text NOT NULL CHECK (record_type ~ '^[a-z][a-z0-9_-]{0,31}$'),
  record_id text NOT NULL CHECK (length(record_id) BETWEEN 1 AND 200),
  ciphertext bytea NOT NULL CHECK (octet_length(ciphertext) BETWEEN 1 AND 262144),
  nonce bytea NOT NULL CHECK (octet_length(nonce) = 12),
  key_version smallint NOT NULL DEFAULT 1 CHECK (key_version > 0),
  revision bigint NOT NULL DEFAULT 1 CHECK (revision > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT nino_sync_items_owner_record_unique UNIQUE (owner_id, namespace, record_id)
);

CREATE INDEX IF NOT EXISTS nino_sync_items_owner_updated_idx
  ON public.nino_sync_items (owner_id, updated_at, record_id);

ALTER TABLE public.nino_sync_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nino_sync_items FORCE ROW LEVEL SECURITY;

DO $nino$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'nino_sync_items'
      AND policyname = 'nino_sync_items_owner_isolation'
  ) THEN
    CREATE POLICY nino_sync_items_owner_isolation
      ON public.nino_sync_items
      USING (owner_id = NULLIF(current_setting('nino.user_id', true), '')::uuid)
      WITH CHECK (owner_id = NULLIF(current_setting('nino.user_id', true), '')::uuid);
  END IF;
END
$nino$;

COMMENT ON TABLE public.nino_sync_items IS
  'NINO opt-in sync envelope. Payload is client-encrypted ciphertext only; local memory remains authoritative.';
COMMENT ON COLUMN public.nino_sync_items.owner_id IS
  'Neon Auth user UUID. RLS isolates every row by the verified request identity.';
COMMENT ON COLUMN public.nino_sync_items.namespace IS
  'Independent memory domain; do not merge personal, MiM, knowledge, or settings namespaces.';
COMMENT ON COLUMN public.nino_sync_items.ciphertext IS
  'Client-side AES-GCM ciphertext. Plaintext chat, logs, embeddings, and secrets are prohibited.';
COMMENT ON COLUMN public.nino_sync_items.nonce IS
  'Unique 96-bit AES-GCM nonce for this encrypted record version.';
COMMENT ON COLUMN public.nino_sync_items.deleted_at IS
  'Tombstone for cross-device deletion propagation; do not physically delete during normal sync.';
