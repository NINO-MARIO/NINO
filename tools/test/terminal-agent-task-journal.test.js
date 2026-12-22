'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createTaskJournal } = require('../terminal-agent-task-journal');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nino-task-journal-'));
try {
  const journal = createTaskJournal(path.join(root, 'journal'));
  const first = {
    taskId: 'NINO-RESUME-001', objective: 'Persist candidate work across process restarts',
    acceptanceCriteria: ['Verify exact SHA', 'Reject corrupt journal'], allowedPaths: ['tools/'],
    requiredGates: ['static'], targetBranch: 'main', baseSha: 'a'.repeat(40),
    riskTier: 'tier1', maxRepairAttempts: 3, repairAttempts: 0,
    candidateBranch: null, headSha: null, diffDigest: null, prNumber: null,
    state: 'planned', history: [{ event: 'task_created', at: '2026-12-22T00:00:00.000Z', detail: { state: 'planned' } }],
    privateDebugNote: 'must not be persisted',
  };
  const record1 = journal.append(first, 'task_created', '2026-12-22T00:00:00.000Z');
  assert.strictEqual(record1.sequence, 1);
  assert.strictEqual(record1.previousHash, '0'.repeat(64));
  assert.strictEqual(Object.prototype.hasOwnProperty.call(record1.snapshot, 'privateDebugNote'), false);

  const second = { ...first, state: 'workspace_ready', candidateBranch: 'candidate/terminal-agent/resume-001',
    history: [...first.history, { event: 'workspace_created', at: '2026-12-22T00:01:00.000Z', detail: { state: 'workspace_ready' } }] };
  const record2 = journal.append(second, 'workspace_created', '2026-12-22T00:01:00.000Z');
  assert.strictEqual(record2.sequence, 2);
  assert.strictEqual(record2.previousHash, record1.hash);
  assert.strictEqual(journal.load().length, 2);
  assert.strictEqual(journal.resume('NINO-RESUME-001').task.state, 'workspace_ready');
  assert.strictEqual(journal.list()[0].headSha, null);
  assert.strictEqual(createTaskJournal(path.join(root, 'journal')).resume('NINO-RESUME-001').task.candidateBranch,
    'candidate/terminal-agent/resume-001');

  assert.throws(() => journal.append({ ...first, taskId: '../escape' }, 'task_created'), /taskId/);
  assert.throws(() => journal.append({ ...first, history: [{ event: 'debug', detail: { apiToken: 'not-allowed' } }] }, 'task_created'), /forbidden sensitive/);
  assert.throws(() => journal.append(first, 'bad event'), /event name/);

  const lockPath = path.join(root, 'journal', 'tasks.lock');
  fs.writeFileSync(lockPath, 'held');
  assert.throws(() => journal.append(first, 'task_created'), /writer lock exists/);
  fs.unlinkSync(lockPath);

  const tamperedDir = path.join(root, 'tampered');
  const tampered = createTaskJournal(tamperedDir);
  tampered.append(first, 'task_created', '2026-12-22T00:00:00.000Z');
  const tamperedFile = path.join(tamperedDir, 'tasks.jsonl');
  const original = fs.readFileSync(tamperedFile, 'utf8');
  fs.writeFileSync(tamperedFile, original.replace('"state":"planned"', '"state":"merged"'));
  assert.throws(() => tampered.load(), /hash or task identity mismatch/);

  const partialDir = path.join(root, 'partial');
  const partial = createTaskJournal(partialDir);
  partial.append(first, 'task_created', '2026-12-22T00:00:00.000Z');
  fs.appendFileSync(path.join(partialDir, 'tasks.jsonl'), '{"incomplete":true}');
  assert.throws(() => partial.load(), /incomplete trailing record/);

  const linkDir = path.join(root, 'symlink');
  fs.mkdirSync(linkDir);
  fs.symlinkSync(tamperedFile, path.join(linkDir, 'tasks.jsonl'));
  assert.throws(() => createTaskJournal(linkDir).load(), /regular file, not a symlink/);

  console.log('PASS durable task journal: append/reload, hash chain, task resume, lock isolation, sensitive-field rejection, tamper/torn-write/symlink fail-closed checks');
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
