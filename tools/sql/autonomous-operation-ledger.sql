-- Apply once to the dedicated NINO operations PostgreSQL database.
-- Keep this store separate from user MiM memory and application content.
CREATE TABLE IF NOT EXISTS nino_operation_ledger (
  operation_key text PRIMARY KEY,
  request_fingerprint text NOT NULL,
  state text NOT NULL CHECK (state IN ('claimed', 'running', 'succeeded', 'failed')),
  revision bigint NOT NULL DEFAULT 1 CHECK (revision > 0),
  authority jsonb NOT NULL,
  request jsonb NOT NULL,
  result jsonb,
  retryable boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS nino_operation_ledger_state_updated_idx
  ON nino_operation_ledger (state, updated_at);

CREATE TABLE IF NOT EXISTS nino_operation_recheck_queue (
  dedupe_key text PRIMARY KEY,
  kind text NOT NULL,
  payload jsonb NOT NULL,
  state text NOT NULL DEFAULT 'queued' CHECK (state IN ('queued', 'running', 'done', 'failed')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  available_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS nino_operation_recheck_ready_idx
  ON nino_operation_recheck_queue (state, available_at, created_at);
