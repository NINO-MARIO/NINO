'use strict';

// PostgreSQL-backed durable ledger. Supply a pg-compatible pool; this module does not
// create credentials or silently fall back to process memory.
function requirePool(pool) {
  if (!pool || typeof pool.connect !== 'function') throw new TypeError('a PostgreSQL pool with connect() is required');
}
function json(value) { return JSON.stringify(value === undefined ? null : value); }
function decode(value) {
  if (value == null) return null;
  if (typeof value === 'string') { try { return JSON.parse(value); } catch (_) { return value; } }
  return value;
}
async function transaction(pool, work) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch (_) { /* retain original error */ }
    throw error;
  } finally {
    client.release();
  }
}
function rowToRecord(row) {
  if (!row) return null;
  return {
    operationKey: row.operation_key,
    requestFingerprint: row.request_fingerprint,
    state: row.state,
    revision: Number(row.revision),
    authority: decode(row.authority),
    request: decode(row.request),
    result: decode(row.result),
    retryable: row.retryable === true,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function createPostgresOperationLedger(pool) {
  requirePool(pool);
  return {
    async claim(input) {
      if (!input || !input.operationKey || !input.requestFingerprint) throw new TypeError('operationKey and requestFingerprint are required');
      return transaction(pool, async client => {
        const inserted = await client.query(
          `INSERT INTO nino_operation_ledger
             (operation_key, request_fingerprint, state, revision, authority, request, retryable)
           VALUES ($1, $2, 'claimed', 1, $3::jsonb, $4::jsonb, false)
           ON CONFLICT (operation_key) DO NOTHING
           RETURNING *`,
          [input.operationKey, input.requestFingerprint, json(input.authority), json(input)],
        );
        if (inserted.rows && inserted.rows[0]) return { state: 'claimed', record: rowToRecord(inserted.rows[0]), revision: 1 };

        const selected = await client.query(
          'SELECT * FROM nino_operation_ledger WHERE operation_key = $1 FOR UPDATE',
          [input.operationKey],
        );
        const existing = rowToRecord(selected.rows && selected.rows[0]);
        if (!existing) return { state: 'unknown', reason: 'operation disappeared during claim' };
        if (existing.requestFingerprint !== input.requestFingerprint) return { state: 'idempotency_conflict', existing };
        if (existing.state === 'succeeded') return { state: 'succeeded', record: existing, result: existing.result };
        if (existing.state === 'claimed' || existing.state === 'running') {
          return { state: 'reconcile_inflight', record: existing, revision: existing.revision };
        }
        if (existing.state !== 'failed' || existing.retryable !== true) return { state: 'blocked', record: existing };
        const retried = await client.query(
          `UPDATE nino_operation_ledger
              SET state = 'claimed', revision = revision + 1, result = NULL,
                  retryable = false, updated_at = now()
            WHERE operation_key = $1 AND revision = $2 AND state = 'failed' AND retryable = true
            RETURNING *`,
          [input.operationKey, existing.revision],
        );
        if (!retried.rows || !retried.rows[0]) return { state: 'reconcile_inflight', record: existing };
        const record = rowToRecord(retried.rows[0]);
        return { state: 'claimed', record, revision: record.revision };
      });
    },

    async complete(operationKey, result, expectedRevision) {
      return transaction(pool, async client => {
        const updated = await client.query(
          `UPDATE nino_operation_ledger
              SET state = 'succeeded', result = $3::jsonb, retryable = false,
                  revision = revision + 1, updated_at = now()
            WHERE operation_key = $1 AND revision = $2 AND state IN ('claimed', 'running')
            RETURNING *`,
          [operationKey, expectedRevision, json(result)],
        );
        if (!updated.rows || !updated.rows[0]) return { state: 'revision_conflict' };
        return { state: 'succeeded', record: rowToRecord(updated.rows[0]) };
      });
    },

    async fail(operationKey, result, retryable, expectedRevision) {
      return transaction(pool, async client => {
        const updated = await client.query(
          `UPDATE nino_operation_ledger
              SET state = 'failed', result = $3::jsonb, retryable = $4,
                  revision = revision + 1, updated_at = now()
            WHERE operation_key = $1 AND revision = $2 AND state IN ('claimed', 'running')
            RETURNING *`,
          [operationKey, expectedRevision, json(result), retryable === true],
        );
        if (!updated.rows || !updated.rows[0]) return { state: 'revision_conflict' };
        return { state: 'failed', record: rowToRecord(updated.rows[0]) };
      });
    },

    async get(operationKey) {
      const result = await pool.query('SELECT * FROM nino_operation_ledger WHERE operation_key = $1', [operationKey]);
      return rowToRecord(result.rows && result.rows[0]);
    },

    async enqueueRecheck(item) {
      if (!item || !item.dedupeKey || !item.kind) throw new TypeError('recheck item requires dedupeKey and kind');
      const result = await pool.query(
        `INSERT INTO nino_operation_recheck_queue (dedupe_key, kind, payload, state)
         VALUES ($1, $2, $3::jsonb, 'queued')
         ON CONFLICT (dedupe_key) DO NOTHING
         RETURNING dedupe_key`,
        [item.dedupeKey, item.kind, json(item)],
      );
      return { queued: Boolean(result.rows && result.rows[0]), deduplicated: !(result.rows && result.rows[0]) };
    },
  };
}

module.exports = { createPostgresOperationLedger, transaction };
