'use strict';

// Transactional PostgreSQL task store for multi-process / multi-host Runtime workers.
// Every claim is one atomic UPDATE ... FOR UPDATE SKIP LOCKED statement. No handler code
// or task-supplied SQL is ever executed by this adapter.
const { isDeepStrictEqual } = require('node:util');

const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{2,127}$/;
const TYPE_RE = /^[a-z][a-z0-9]*(?:[.-][a-z0-9]+){0,7}$/;
const MAX_PAYLOAD_BYTES = 32768;
const MAX_RESULT_BYTES = 32768;
const SCHEMA_VERSION = 1;

function isObject(value) { return !!value && typeof value === 'object' && !Array.isArray(value); }
function jsonText(value, maxBytes, label) {
  let raw;
  try { raw = JSON.stringify(value); }
  catch (_) { throw new Error(label + ' must be JSON serializable'); }
  if (typeof raw !== 'string' || Buffer.byteLength(raw, 'utf8') > maxBytes) {
    throw new Error(label + ' exceeds the size limit');
  }
  return raw;
}
function iso(value) {
  if (value instanceof Date) return value.toISOString();
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) throw new Error('PostgreSQL returned an invalid timestamp');
  return date.toISOString();
}
function number(value) {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0) throw new Error('PostgreSQL returned an invalid integer');
  return parsed;
}
function normalizeInput(input) {
  if (!isObject(input) || !ID_RE.test(input.task_id || '') || !TYPE_RE.test(input.task_type || '')) {
    throw new Error('task_id or task_type is invalid');
  }
  if (!isObject(input.payload)) throw new Error('task payload must be a JSON object');
  const payloadText = jsonText(input.payload, MAX_PAYLOAD_BYTES, 'task payload');
  const maxAttempts = input.max_attempts === undefined ? 3 : input.max_attempts;
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 5) throw new Error('max_attempts must be 1–5');
  const idempotencyKey = input.idempotency_key === undefined ? null : input.idempotency_key;
  if (idempotencyKey !== null && (typeof idempotencyKey !== 'string' || !ID_RE.test(idempotencyKey))) {
    throw new Error('idempotency_key is invalid');
  }
  return {
    taskId: input.task_id,
    taskType: input.task_type,
    payload: JSON.parse(payloadText),
    payloadText,
    maxAttempts,
    idempotencyKey,
  };
}
function mapTask(row) {
  if (!row) return null;
  const state = row.state;
  return {
    task_id: row.task_id,
    task_type: row.task_type,
    payload: row.payload,
    idempotency_key: row.idempotency_key,
    state,
    attempts: number(row.attempts),
    max_attempts: number(row.max_attempts),
    fencing_token: number(row.fencing_token),
    created_at: iso(row.created_at),
    updated_at: iso(row.updated_at),
    available_at: iso(row.available_at),
    lease: state === 'running' ? {
      owner_id: row.lease_owner_id,
      fencing_token: number(row.fencing_token),
      heartbeat_at: iso(row.lease_heartbeat_at),
      expires_at: iso(row.lease_expires_at),
    } : null,
    result: row.result === undefined ? null : row.result,
    last_error: row.last_error === undefined ? null : row.last_error,
  };
}
function leaseLost() {
  return new Error('task lease is no longer valid for this runtime (expired or stale fencing token)');
}

function createPostgresStore(options = {}) {
  const pool = options.pool;
  const ownsPool = options.ownsPool === true;
  const clock = options.clock || Date.now;
  if (!pool || typeof pool.query !== 'function') throw new Error('a PostgreSQL-compatible query pool is required');
  let opened = false;
  let closing = false;

  function requireOpen() {
    if (!opened || closing) throw new Error('PostgreSQL runtime store is not open or is closing');
  }

  async function recoverExpired() {
    requireOpen();
    const result = await pool.query(String.raw`
      UPDATE nino_runtime.tasks
      SET state = CASE WHEN attempts >= max_attempts THEN 'failed' ELSE 'queued' END,
          last_error = 'worker lease expired; task recovered after runtime interruption',
          available_at = clock_timestamp(),
          lease_owner_id = NULL,
          lease_heartbeat_at = NULL,
          lease_expires_at = NULL,
          updated_at = clock_timestamp()
      WHERE state = 'running' AND lease_expires_at <= clock_timestamp()
      RETURNING task_id
    `);
    return (result.rowCount || (result.rows || []).length) > 0;
  }

  return {
    storeType: 'postgres',
    async open() {
      if (opened) return;
      let result;
      try {
        result = await pool.query('SELECT version FROM nino_runtime.schema_version WHERE singleton = TRUE');
      } catch (error) {
        const code = String(error && error.code || 'UNKNOWN').slice(0, 40);
        if (code === '42P01' || code === '3F000') {
          throw new Error('NINO PostgreSQL schema is not installed; apply runtime/agent/migrations/001_runtime_tasks.sql first');
        }
        throw new Error('NINO PostgreSQL schema check failed (database error ' + code + ')');
      }
      if (!result.rows || result.rows.length !== 1 || Number(result.rows[0].version) !== SCHEMA_VERSION) {
        throw new Error('NINO PostgreSQL schema version is missing or unsupported; expected version 1');
      }
      opened = true;
      closing = false;
    },
    async close() {
      // Agent stop/restart is an in-process recovery path; keep the pool reusable.
      closing = true;
      opened = false;
      closing = false;
    },
    async destroy() {
      closing = true;
      opened = false;
      if (ownsPool && typeof pool.end === 'function') await pool.end();
      closing = false;
    },
    async enqueue(raw) {
      requireOpen();
      const input = normalizeInput(raw);
      const inserted = await pool.query(String.raw`
        INSERT INTO nino_runtime.tasks
          (task_id, task_type, payload, idempotency_key, max_attempts)
        VALUES ($1, $2, $3::jsonb, $4, $5)
        ON CONFLICT DO NOTHING
        RETURNING *
      `, [input.taskId, input.taskType, input.payloadText, input.idempotencyKey, input.maxAttempts]);
      if (inserted.rows && inserted.rows.length) {
        return { accepted: true, duplicate: false, task: mapTask(inserted.rows[0]) };
      }
      const existingResult = await pool.query(String.raw`
        SELECT * FROM nino_runtime.tasks
        WHERE task_id = $1 OR ($2::text IS NOT NULL AND idempotency_key = $2)
        ORDER BY (task_id = $1) DESC
        LIMIT 1
      `, [input.taskId, input.idempotencyKey]);
      const existing = existingResult.rows && existingResult.rows[0];
      if (!existing) throw new Error('task enqueue conflicted but the existing record could not be reconciled');
      if (existing.task_id !== input.taskId && input.idempotencyKey && existing.idempotency_key === input.idempotencyKey) {
        return { accepted: false, duplicate: true, task: mapTask(existing) };
      }
      if (existing.task_id === input.taskId && existing.task_type === input.taskType &&
          isDeepStrictEqual(existing.payload, input.payload)) {
        return { accepted: false, duplicate: true, task: mapTask(existing) };
      }
      throw new Error('task_id already exists with different content');
    },
    async claimNext(ownerId, leaseMs, allowedTypes) {
      requireOpen();
      if (!ID_RE.test(ownerId || '') || !Number.isInteger(leaseMs) || leaseMs < 1000 || leaseMs > 3600000) {
        throw new Error('owner_id or lease duration is invalid');
      }
      if (allowedTypes !== undefined && allowedTypes !== null &&
          (!Array.isArray(allowedTypes) || allowedTypes.some(type => !TYPE_RE.test(type)))) {
        throw new Error('allowed task types must be a list of valid task type names');
      }
      await recoverExpired();
      const result = await pool.query(String.raw`
        WITH candidate AS (
          SELECT task_id
          FROM nino_runtime.tasks
          WHERE state = 'queued'
            AND available_at <= clock_timestamp()
            AND ($3::text[] IS NULL OR task_type = ANY($3::text[]))
          ORDER BY available_at, created_at, task_id
          FOR UPDATE SKIP LOCKED
          LIMIT 1
        )
        UPDATE nino_runtime.tasks AS task
        SET state = 'running',
            attempts = task.attempts + 1,
            fencing_token = task.fencing_token + 1,
            lease_owner_id = $1,
            lease_heartbeat_at = clock_timestamp(),
            lease_expires_at = clock_timestamp() + ($2::double precision * INTERVAL '1 millisecond'),
            updated_at = clock_timestamp()
        FROM candidate
        WHERE task.task_id = candidate.task_id
        RETURNING task.*
      `, [ownerId, leaseMs, allowedTypes === undefined || allowedTypes === null ? null : allowedTypes]);
      return result.rows && result.rows.length ? mapTask(result.rows[0]) : null;
    },
    async heartbeat(taskId, ownerId, fencingToken, leaseMs) {
      requireOpen();
      if (!Number.isInteger(leaseMs) || leaseMs < 1000 || leaseMs > 3600000) throw new Error('lease duration is invalid');
      const result = await pool.query(String.raw`
        UPDATE nino_runtime.tasks
        SET lease_heartbeat_at = clock_timestamp(),
            lease_expires_at = clock_timestamp() + ($4::double precision * INTERVAL '1 millisecond'),
            updated_at = clock_timestamp()
        WHERE task_id = $1 AND state = 'running' AND lease_owner_id = $2
          AND fencing_token = $3 AND lease_expires_at > clock_timestamp()
        RETURNING lease_heartbeat_at, lease_expires_at
      `, [taskId, ownerId, fencingToken, leaseMs]);
      if (!result.rows || !result.rows.length) throw leaseLost();
      return { heartbeat_at: iso(result.rows[0].lease_heartbeat_at), expires_at: iso(result.rows[0].lease_expires_at) };
    },
    async complete(taskId, ownerId, fencingToken, value) {
      requireOpen();
      const resultText = jsonText(value === undefined ? null : value, MAX_RESULT_BYTES, 'task result');
      const result = await pool.query(String.raw`
        UPDATE nino_runtime.tasks
        SET state = 'completed', result = $4::jsonb, last_error = NULL,
            lease_owner_id = NULL, lease_heartbeat_at = NULL, lease_expires_at = NULL,
            updated_at = clock_timestamp()
        WHERE task_id = $1 AND state = 'running' AND lease_owner_id = $2
          AND fencing_token = $3 AND lease_expires_at > clock_timestamp()
        RETURNING *
      `, [taskId, ownerId, fencingToken, resultText]);
      if (!result.rows || !result.rows.length) throw leaseLost();
      return mapTask(result.rows[0]);
    },
    async fail(taskId, ownerId, fencingToken, error) {
      requireOpen();
      const message = String(error && error.message ? error.message : error || 'task failed').slice(0, 1000);
      const result = await pool.query(String.raw`
        UPDATE nino_runtime.tasks
        SET state = CASE WHEN attempts < max_attempts THEN 'queued' ELSE 'failed' END,
            available_at = CASE WHEN attempts < max_attempts
              THEN clock_timestamp() + (LEAST(60000::double precision,
                1000::double precision * power(2::double precision, GREATEST(0, attempts - 1))) * INTERVAL '1 millisecond')
              ELSE available_at END,
            last_error = $4,
            lease_owner_id = NULL, lease_heartbeat_at = NULL, lease_expires_at = NULL,
            updated_at = clock_timestamp()
        WHERE task_id = $1 AND state = 'running' AND lease_owner_id = $2
          AND fencing_token = $3 AND lease_expires_at > clock_timestamp()
        RETURNING *
      `, [taskId, ownerId, fencingToken, message]);
      if (!result.rows || !result.rows.length) throw leaseLost();
      return mapTask(result.rows[0]);
    },
    async getTask(taskId) {
      requireOpen();
      const result = await pool.query('SELECT * FROM nino_runtime.tasks WHERE task_id = $1', [taskId]);
      return result.rows && result.rows.length ? mapTask(result.rows[0]) : null;
    },
    async stats() {
      requireOpen();
      const result = await pool.query(String.raw`
        SELECT COUNT(*)::integer AS total,
          COUNT(*) FILTER (WHERE state = 'queued')::integer AS queued,
          COUNT(*) FILTER (WHERE state = 'running')::integer AS running,
          COUNT(*) FILTER (WHERE state = 'completed')::integer AS completed,
          COUNT(*) FILTER (WHERE state = 'failed')::integer AS failed,
          MIN(created_at) FILTER (WHERE state = 'queued') AS oldest_queued_at
        FROM nino_runtime.tasks
      `);
      const row = result.rows[0] || {};
      return {
        total: number(row.total || 0), queued: number(row.queued || 0),
        running: number(row.running || 0), completed: number(row.completed || 0),
        failed: number(row.failed || 0),
        oldest_queued_at: row.oldest_queued_at ? iso(row.oldest_queued_at) : null,
      };
    },
    async snapshot() {
      requireOpen();
      const result = await pool.query('SELECT * FROM nino_runtime.tasks ORDER BY created_at, task_id');
      return { schema_version: SCHEMA_VERSION, updated_at: new Date(clock()).toISOString(), tasks: (result.rows || []).map(mapTask) };
    },
    recoverExpired,
  };
}

module.exports = { SCHEMA_VERSION, createPostgresStore, normalizeInput, mapTask };
