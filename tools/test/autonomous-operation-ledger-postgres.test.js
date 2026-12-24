'use strict';
const assert = require('node:assert/strict');
const { createPostgresOperationLedger } = require('../autonomous-operation-ledger-postgres');

function makePool() {
  const operations = new Map();
  const queue = new Map();
  const pool = {
    operations, queue,
    async connect() {
      return {
        async query(sql, params = []) {
          if (/^(BEGIN|COMMIT|ROLLBACK)$/.test(sql.trim())) return { rows: [] };
          if (sql.includes('INSERT INTO nino_operation_ledger')) {
            const [key, fingerprint, authority, request] = params;
            if (operations.has(key)) return { rows: [] };
            const row = { operation_key:key, request_fingerprint:fingerprint, state:'claimed', revision:1, authority, request, result:null, retryable:false };
            operations.set(key,row); return { rows:[row] };
          }
          if (sql.includes('SELECT * FROM nino_operation_ledger') && sql.includes('FOR UPDATE')) {
            const row=operations.get(params[0]); return { rows:row?[row]:[] };
          }
          if (sql.includes('UPDATE nino_operation_ledger')) {
            const [key, revision, result, retryable] = params;
            const row=operations.get(key);
            if (!row || row.revision!==revision) return { rows:[] };
            if (sql.includes("state = 'claimed'")) {
              if (row.state !== 'failed' || row.retryable !== true) return { rows:[] };
              Object.assign(row,{state:'claimed',revision:row.revision+1,result:null,retryable:false});
              return { rows:[row] };
            }
            if (!['claimed','running'].includes(row.state)) return { rows:[] };
            Object.assign(row,{state:sql.includes("state = 'succeeded'")?'succeeded':'failed',revision:row.revision+1,result,retryable:retryable===true});
            return { rows:[row] };
          }
          if (sql.includes('INSERT INTO nino_operation_recheck_queue')) {
            const [key,kind,payload]=params;
            if (queue.has(key)) return { rows:[] };
            queue.set(key,{dedupe_key:key,kind,payload}); return { rows:[{dedupe_key:key}] };
          }
          throw new Error('unexpected SQL: '+sql);
        },
        release() {},
      };
    },
    async query(sql,params=[]) {
      if (sql.includes('SELECT * FROM nino_operation_ledger')) {
        const row=operations.get(params[0]); return {rows:row?[row]:[]};
      }
      if (sql.includes('INSERT INTO nino_operation_recheck_queue')) {
        const [key,kind,payload]=params;
        if (queue.has(key)) return {rows:[]};
        queue.set(key,{dedupe_key:key,kind,payload});
        return {rows:[{dedupe_key:key}]};
      }
      throw new Error('unexpected pool SQL: '+sql);
    },
  };
  return pool;
}

(async()=>{
  const pool=makePool();
  const ledger=createPostgresOperationLedger(pool);
  const first=await ledger.claim({operationKey:'op-1',requestFingerprint:'fp-1',authority:{policyId:'p'},prNumber:42});
  assert.equal(first.state,'claimed');
  assert.equal(first.revision,1);
  assert.equal((await ledger.claim({operationKey:'op-1',requestFingerprint:'fp-1'})).state,'reconcile_inflight');
  assert.equal((await ledger.claim({operationKey:'op-1',requestFingerprint:'different'})).state,'idempotency_conflict');
  const completed=await ledger.complete('op-1',{merged:true},1);
  assert.equal(completed.state,'succeeded');
  assert.equal(completed.record.revision,2);
  assert.equal((await ledger.claim({operationKey:'op-1',requestFingerprint:'fp-1'})).state,'succeeded');
  assert.equal((await ledger.fail('op-1',{},true,1)).state,'revision_conflict');
  const queued=await ledger.enqueueRecheck({dedupeKey:'op-1:42:pending',kind:'post_action_reconcile'});
  assert.equal(queued.queued,true);
  assert.equal((await ledger.enqueueRecheck({dedupeKey:'op-1:42:pending',kind:'post_action_reconcile'})).deduplicated,true);
  assert.equal((await ledger.get('op-1')).state,'succeeded');
  const retryClaim=await ledger.claim({operationKey:'op-retry',requestFingerprint:'fp-retry'});
  assert.equal(retryClaim.state,'claimed');
  assert.equal((await ledger.fail('op-retry',{temporary:true},true,retryClaim.revision)).state,'failed');
  const recovered=await ledger.claim({operationKey:'op-retry',requestFingerprint:'fp-retry'});
  assert.equal(recovered.state,'claimed');
  assert.equal(recovered.revision,3);
  process.stdout.write('autonomous-operation-ledger-postgres: ok\\n');
})().catch(error=>{process.stderr.write(String(error.stack||error)+'\\n');process.exitCode=1;});
