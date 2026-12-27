'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { audit } = require('./agent-capability-audit');

function write(root, relative, value) {
  const target = path.join(root, relative);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, typeof value === 'string' ? value : JSON.stringify(value, null, 2));
}

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nino-agent-capability-'));
try {
  write(root, 'src/worker.js', 'module.exports = true;');
  write(root, 'tests/worker.test.js', '/* fixture test */');
  write(root, 'house/security-threats.json', {
    agent_capability_inventory: [{
      agent_id: 'example-agent', component: 'src/worker.js',
      capabilities: ['read-status'], tools: ['status'],
      network: 'none', writes: 'none',
      controls: ['read-only'], known_limits: ['fixture only'],
      confidence: 'source_review', rat_state: 'unverified',
    }],
  });
  write(root, 'house/regression-cases.json', {
    cases: [{ id: 'EXAMPLE-001', target: 'example-agent', status: 'not_run', test_paths: ['tests/worker.test.js'] }],
  });
  write(root, 'house/evidence/source-index.json', {
    sources: [{ id: 'SRC-001', path: 'src/worker.js' }],
  });
  write(root, 'house/evidence/validation.json', {
    summary: {
      agent_components_in_inventory: 1, regression_cases: 1,
      source_records: 1, confirmed_malicious_agents: 0,
      live_agent_inventory: 'unknown',
    },
  });

  const clean = audit({ root });
  assert.equal(clean.ok, true, clean.errors.join('; '));
  assert.equal(clean.summary.targeted_agents, 1);
  assert.equal(clean.summary.cases_with_executable_tests, 1);

  const casesPath = path.join(root, 'house/regression-cases.json');
  let cases = JSON.parse(fs.readFileSync(casesPath, 'utf8'));
  cases.cases[0].test_paths = ['tests/missing.test.js'];
  write(root, 'house/regression-cases.json', cases);
  const missingTest = audit({ root });
  assert.equal(missingTest.ok, false);
  assert.ok(missingTest.errors.some(x => x.includes('missing/unsafe test path')));

  cases.cases[0].test_paths = ['tests/worker.test.js'];
  cases.cases[0].status = 'passed';
  write(root, 'house/regression-cases.json', cases);
  const unsupportedPass = audit({ root });
  assert.equal(unsupportedPass.ok, false);
  assert.ok(unsupportedPass.errors.some(x => x.includes('cannot be passed without tested_sha')));

  cases.cases[0].tested_sha = '0123456789abcdef0123456789abcdef01234567';
  cases.cases[0].evidence_ref = 'fixture://exact-test-run';
  write(root, 'house/regression-cases.json', cases);
  assert.equal(audit({ root }).ok, true, 'a passed case requires and accepts revision-bound evidence');

  console.log('agent capability audit: 9 assertions passed');
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
