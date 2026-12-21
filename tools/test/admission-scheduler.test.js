'use strict';

const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
  GATE_NAMES, canonicalizePath, isWithin, validateGeneratedWorkspace,
  summarize, runParallel, parseArgs,
} = require('../admission-scheduler');

async function run() {
  let assertions = 0;
  const equal = (actual, expected, message) => {
    assert.strictEqual(actual, expected, message);
    assertions += 1;
  };
  const truth = (value, message) => {
    assert.ok(value, message);
    assertions += 1;
  };
  const throws = (fn, pattern, message) => {
    assert.throws(fn, pattern, message);
    assertions += 1;
  };

  equal(GATE_NAMES.length, 2, 'only independent post-metadata gate groups are scheduled');
  equal(GATE_NAMES[0], 'repository-static-and-core');
  equal(GATE_NAMES[1], 'android-unit');
  equal(isWithin('/repo/candidate', '/repo/candidate/out.json'), true);
  equal(isWithin('/repo/candidate', '/repo-other/out.json'), false);

  truth(validateGeneratedWorkspace({ tracked: ['NOW.md'], untracked: [] }).ok,
    'trusted generated metadata path is allowed');
  truth(validateGeneratedWorkspace({
    tracked: ['NOW.md', 'house/state.json'], untracked: [],
  }).ok, 'all known generated paths are allowed');
  equal(validateGeneratedWorkspace({ tracked: ['tools/check.js'], untracked: [] }).ok, false,
    'non-generated tracked changes are rejected');
  equal(validateGeneratedWorkspace({ tracked: [], untracked: ['new.js'] }).ok, false,
    'untracked candidate files are rejected');
  equal(validateGeneratedWorkspace(null).ok, false, 'malformed snapshot is rejected');

  const passing = GATE_NAMES.map(name => ({ name, status: 'pass' }));
  truth(summarize(passing).accepted, 'both required post-metadata gates pass');
  equal(summarize(passing).problems.length, 0);
  const skipped = passing.map(gate => gate.name === 'android-unit' ? { ...gate, status: 'skipped' } : gate);
  equal(summarize(skipped).accepted, false, 'skipped gates fail closed');
  const failed = passing.map(gate => gate.name === 'android-unit' ? { ...gate, status: 'fail' } : gate);
  equal(summarize(failed).accepted, false, 'failed gates fail closed');
  equal(summarize(passing.filter(gate => gate.name !== 'android-unit')).accepted, false,
    'missing required gates fail closed');
  equal(summarize([...passing, { name: 'android-unit', status: 'pass' }]).accepted, false,
    'duplicate required gates fail closed');
  equal(summarize([{ name: 'android-unit' }, ...passing]).accepted, false,
    'malformed evidence fails closed');

  let started = 0;
  let release;
  const barrier = new Promise(resolve => { release = resolve; });
  const factories = GATE_NAMES.map(name => () => {
    started += 1;
    if (started === GATE_NAMES.length) release();
    return barrier.then(() => ({ name, status: 'pass' }));
  });
  const parallelPromise = runParallel(factories);
  await Promise.resolve();
  equal(started, GATE_NAMES.length, 'independent final gates start before any is awaited');
  truth(summarize(await parallelPromise).accepted, 'parallel gate results are preserved');

  const rejected = await runParallel([
    () => Promise.resolve({ name: 'one', status: 'pass' }),
    () => Promise.reject(new Error('simulated gate failure')),
  ]);
  equal(rejected[1].status, 'fail', 'rejected gate promises become failed evidence');
  truth(rejected[1].error.includes('simulated gate failure'));
  await assert.rejects(runParallel([]), /non-empty array/);
  assertions += 1;
  await assert.rejects(runParallel([null]), /gate functions/);
  assertions += 1;

  const parsed = parseArgs(['--base-sha=' + 'a'.repeat(40), '--output=/tmp/evidence.json']);
  equal(parsed['base-sha'], 'a'.repeat(40));
  throws(() => parseArgs(['--output=a', '--output=b']), /duplicate option/);
  throws(() => parseArgs(['unexpected']), /expected --name=value/);
  throws(() => parseArgs(['--skip-android-unit=true']), /unknown option/);

  const workflowPath = path.join(__dirname, '../../.github/workflows/terminal-agent-candidate-admission.yml');
  const workflow = fs.readFileSync(workflowPath, 'utf8');
  const focusedAt = workflow.indexOf('- name: Run focused candidate unit tests');
  const waterTreatmentAt = workflow.indexOf('- name: Run trusted-base Script Water Treatment against candidate');
  const generatedAt = workflow.indexOf('- name: Regenerate metadata with trusted source scripts');
  const schedulerAt = workflow.indexOf('- name: Run trusted parallel post-metadata admission gates');
  truth(focusedAt >= 0 && focusedAt < waterTreatmentAt,
    'focused tests must precede Water Treatment');
  truth(waterTreatmentAt < generatedAt && generatedAt < schedulerAt,
    'Water Treatment and metadata generation must precede parallel final gates');
  truth(workflow.slice(schedulerAt).includes('working-directory: trusted') &&
    workflow.slice(schedulerAt).includes('node tools/admission-scheduler.js'),
    'trusted workflow must execute the scheduler from the trusted checkout');
  equal(workflow.includes('- name: Run strict repository static and non-browser CI gates'), false,
    'strict/core gates must not remain duplicated as a serial step');
  equal(workflow.includes('- name: Run Android local unit tests'), false,
    'Android unit tests must run through the parallel scheduler');

  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'nino-trusted-admission-'));
  try {
    const candidate = path.join(tempRoot, 'candidate');
    const outside = path.join(tempRoot, 'outside');
    fs.mkdirSync(candidate);
    fs.mkdirSync(outside);
    const safe = canonicalizePath(path.join(outside, 'evidence.json'));
    equal(isWithin(fs.realpathSync(candidate), safe), false,
      'genuine external output remains outside candidate');

    const parentAlias = path.join(tempRoot, 'candidate-alias');
    fs.symlinkSync(candidate, parentAlias, 'dir');
    throws(() => canonicalizePath(path.join(parentAlias, 'evidence.json')),
      /symbolic links are not allowed/, 'symlinked parent is rejected');

    const danglingAlias = path.join(tempRoot, 'dangling-evidence.json');
    fs.symlinkSync(path.join(candidate, 'missing', 'evidence.json'), danglingAlias, 'file');
    throws(() => canonicalizePath(danglingAlias),
      /symbolic links are not allowed/, 'dangling final-component symlink is rejected');
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }

  console.log('admission-scheduler: ' + assertions + ' assertions passed');
}

if (require.main === module) run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

module.exports = { run };
