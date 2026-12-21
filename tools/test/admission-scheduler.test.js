'use strict';

const assert = require('assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { GATE_NAMES, canonicalizePath, isCleanWorktree, isWithin, summarize, runParallel } = require('../admission-scheduler');

async function run() {
  assert.strictEqual(GATE_NAMES.length, 4);
  assert.strictEqual(isCleanWorktree(''), true, 'empty porcelain status is clean');
  assert.strictEqual(isCleanWorktree(' M tracked.js\n'), false, 'tracked modifications are rejected');
  assert.strictEqual(isCleanWorktree('?? untracked.js\n'), false, 'untracked files are rejected');
  assert.strictEqual(isCleanWorktree(null), false, 'malformed worktree status is rejected');
  assert.strictEqual(isWithin('/repo/candidate', '/repo/candidate/evidence.json'), true);
  assert.strictEqual(isWithin('/repo/candidate', '/tmp/evidence.json'), false);
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'nino-admission-symlink-'));
  try {
    const worktree = path.join(tempRoot, 'candidate');
    const outside = path.join(tempRoot, 'outside');
    fs.mkdirSync(worktree);
    fs.mkdirSync(outside);
    const alias = path.join(tempRoot, 'outside-alias');
    fs.symlinkSync(worktree, alias, 'dir');
    assert.throws(() => canonicalizePath(path.join(alias, 'evidence.json')), /symbolic links are not allowed/,
      'output reached through a symlinked parent must be rejected');

    const danglingAlias = path.join(tempRoot, 'dangling-output.json');
    fs.symlinkSync(path.join(worktree, 'not-created', 'evidence.json'), danglingAlias, 'file');
    assert.throws(() => canonicalizePath(danglingAlias), /symbolic links are not allowed/,
      'dangling output symlinks must be rejected rather than treated as missing files');

    const safeOutput = canonicalizePath(path.join(outside, 'evidence.json'));
    assert.strictEqual(isWithin(fs.realpathSync(worktree), safeOutput), false,
      'genuine external output remains outside candidate');
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
  const passing = GATE_NAMES.map((name) => ({ name, status: 'pass' }));
  assert.strictEqual(summarize(passing).accepted, true);
  assert.deepStrictEqual(summarize(passing).problems, []);

  const skipped = passing.map((gate) => gate.name === 'android-unit' ? { ...gate, status: 'skipped' } : gate);
  assert.strictEqual(summarize(skipped).accepted, false);
  assert(summarize(skipped).problems.includes('gate not passed: android-unit'));

  const missing = passing.filter((gate) => gate.name !== 'trusted-water-treatment');
  assert.strictEqual(summarize(missing).accepted, false);
  assert(summarize(missing).problems.includes('gate not passed: trusted-water-treatment'));

  const failed = passing.map((gate) => gate.name === 'repository-static-and-core' ? { ...gate, status: 'fail' } : gate);
  assert.strictEqual(summarize(failed).accepted, false);
  assert(summarize(failed).problems.includes('gate not passed: repository-static-and-core'));

  const duplicate = [...passing, { name: 'android-unit', status: 'pass' }];
  assert.strictEqual(summarize(duplicate).accepted, false);
  assert(summarize(duplicate).problems.includes('duplicate gate result: android-unit'));

  assert.strictEqual(summarize([{ name: 'android-unit' }, ...passing]).accepted, false,
    'malformed gate evidence must fail closed');

  let started = 0;
  let release;
  const barrier = new Promise((resolve) => { release = resolve; });
  const factories = GATE_NAMES.map((name) => () => {
    started += 1;
    if (started === GATE_NAMES.length) release();
    return barrier.then(() => ({ name, status: 'pass' }));
  });
  const parallelPromise = runParallel(factories);
  await Promise.resolve();
  assert.strictEqual(started, GATE_NAMES.length, 'all independent gates must start before any is awaited');
  const parallelResults = await parallelPromise;
  assert.strictEqual(summarize(parallelResults).accepted, true);

  const rejected = await runParallel([
    () => Promise.resolve({ name: 'one', status: 'pass' }),
    () => Promise.reject(new Error('simulated gate failure')),
  ]);
  assert.strictEqual(rejected[1].status, 'fail');
  assert.match(rejected[1].error, /simulated gate failure/);

  await assert.rejects(runParallel([]), /non-empty array/);
  await assert.rejects(runParallel([null]), /gate functions/);

  console.log('admission-scheduler: 26 assertions passed');
}

if (require.main === module) run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

module.exports = { run };
