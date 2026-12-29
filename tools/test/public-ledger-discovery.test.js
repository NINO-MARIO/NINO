'use strict';

// Public, unauthenticated discovery smoke test. This proves that another client
// can retrieve the repository entry point and machine-readable ledger by SHA;
// it does not claim that a third-party AI model has interpreted them correctly.
const assert = require('node:assert/strict');

async function read(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(15000), redirect: 'follow' });
  if (!response.ok) throw new Error('Public fetch failed (' + response.status + '): ' + url);
  return response.text();
}

async function main() {
  const sha = process.env.GITHUB_SHA;
  if (!/^[0-9a-f]{40}$/i.test(sha || '')) throw new Error('GITHUB_SHA must be an exact 40-character commit SHA');
  const root = 'https://raw.githubusercontent.com/NINO-MARIO/NINO/' + sha + '/';
  const [index, ledgerText, policy] = await Promise.all([
    read(root + 'llms.txt'),
    read(root + 'house/bugs-worms.json'),
    read(root + 'docs/UNIVERSAL_STATUS_COMMAND_POLICY.md')
  ]);
  const ledger = JSON.parse(ledgerText);
  for (const target of ['house/BUGS-WORMS.md', 'house/bugs-worms.json', 'docs/AGENT_SENTINEL.md', 'docs/UNIVERSAL_STATUS_COMMAND_POLICY.md']) {
    assert.ok(index.includes(target), 'llms.txt must expose ' + target);
  }
  assert.ok(index.includes('รายงานความคืบหน้า') && index.includes('สเตตัส'), 'entry point must define both read-only status commands');
  assert.ok(policy.includes('read-only') || policy.includes('อ่านอย่างเดียว'), 'status policy must explicitly preserve read-only semantics');
  for (const key of ['active_bugs', 'active_worms', 'resolved_bugs', 'resolved_worms']) {
    assert.ok(Array.isArray(ledger[key]), 'ledger collection missing: ' + key);
  }
  const required = ledger.record_schema.required;
  const all = [...ledger.active_bugs, ...ledger.active_worms, ...ledger.resolved_bugs, ...ledger.resolved_worms];
  const ids = new Set();
  for (const item of all) {
    for (const field of required) assert.ok(item[field] !== undefined && item[field] !== null && item[field] !== '', item.id + ' missing ' + field);
    assert.ok(!ids.has(item.id), 'duplicate ledger ID: ' + item.id);
    ids.add(item.id);
  }
  assert.ok(!/gh[pousr]_[A-Za-z0-9]{20,}|Bearer\\s+[A-Za-z0-9._-]{20,}/i.test(ledgerText), 'public ledger must not contain credentials');
  console.log('PASS public cross-client discovery: exact-SHA llms.txt, status policy and machine-readable ledger are anonymously retrievable and structurally valid.');
  console.log('LIMIT: this verifies public retrieval, not interpretation by an independent AI provider.');
}

main().catch(error => { process.stderr.write(error.stack + '\\n'); process.exitCode = 1; });
