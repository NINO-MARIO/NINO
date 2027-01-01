-- NINO Persistent Runtime PostgreSQL schema v1.
-- Apply once with a migration-capable direct connection. Runtime startup never migrates.
BEGIN;
CREATE SCHEMA IF NOT EXISTS nino_runtime;

CREATE TABLE IF NOT EXISTS nino_runtime.schema_version (
  singleton boolean PRIMARY KEY DEFAULT TRUE CHECK (singleton = TRUE),
  version integer NOT NULL CHECK (version > 0),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

INSERT INTO nino_runtime.schema_version (singleton, version)
VALUES (TRUE, 1)
ON CONFLICT (singleton) DO NOTHING;

CREATE TABLE IF NOT EXISTS nino_runtime.tasks (
  task_id varchar(128) PRIMARY KEY CHECK (task_id ~ '^[A-Za-z0-9][A-Za-z0-9._:-]{2,127}$'),
  task_type varchar(128) NOT NULL CHECK (task_type ~ '^[a-z][a-z0-9]*(?:[.-][a-z0-9]+){0,7}$'),
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object' AND octet_length(payload::text) <= 65536),
  idempotency_key varchar(128) UNIQUE CHECK (idempotency_key IS NULL OR idempotency_key ~ '^[A-Za-z0-9][A-Za-z0-9._:-]{2,127}$'),
  state text NOT NULL DEFAULT 'queued' CHECK (state IN ('queued', 'running', 'completed', 'failed')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0 AND attempts <= 5),
  max_attempts integer NOT NULL DEFAULT 3 CHECK (max_attempts BETWEEN 1 AND 5),
  fencing_token bigint NOT NULL DEFAULT 0 CHECK (fencing_token >= attempts AND fencing_token >= 0),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  available_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  lease_owner_id varchar(128),
  lease_heartbeat_at timestamptz,
  lease_expires_at timestamptz,
  result jsonb,
  last_error varchar(1000),
  CONSTRAINT nino_runtime_task_lease_state CHECK (
    (state = 'running' AND lease_owner_id IS NOT NULL AND lease_heartbeat_at IS NOT NULL AND lease_expires_at IS NOT NULL)
    OR (state <> 'running' AND lease_owner_id IS NULL AND lease_heartbeat_at IS NULL AND lease_expires_at IS NULL)
  ),
  CONSTRAINT nino_runtime_task_lease_time CHECK (state <> 'running' OR lease_expires_at > lease_heartbeat_at),
  CONSTRAINT nino_runtime_task_result_state CHECK (state = 'completed' OR result IS NULL),
  CONSTRAINT nino_runtime_task_result_size CHECK (result IS NULL OR octet_length(result::text) <= 65536),
  CONSTRAINT nino_runtime_task_attempts CHECK (attempts <= max_attempts)
);

CREATE INDEX IF NOT EXISTS nino_runtime_tasks_claim_idx
  ON nino_runtime.tasks (available_at, created_at, task_id)
  WHERE state = 'queued';

CREATE INDEX IF NOT EXISTS nino_runtime_tasks_expired_lease_idx
  ON nino_runtime.tasks (lease_expires_at, task_id)
  WHERE state = 'running';

CREATE INDEX IF NOT EXISTS nino_runtime_tasks_created_idx
  ON nino_runtime.tasks (created_at, task_id);

CREATE INDEX IF NOT EXISTS nino_runtime_tasks_queued_created_idx
  ON nino_runtime.tasks (created_at)
  WHERE state = 'queued';

COMMIT;
