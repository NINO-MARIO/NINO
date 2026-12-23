// NINO | YES/NO/UNKNOWN evidence-summary brain contract tests
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.resolve(__dirname, '..', '..');
const ctx = {
  console, Date, setTimeout, clearTimeout, Promise, Map, Set,
  Object, Array, Number, String, TypeError, Error, Math, RegExp
};
ctx.globalThis = ctx;
vm.createContext(ctx);
for (const file of [
  'mim/engine/00-core.js',
  'mim/engine/02-brain-registry.js',
  'mim/engine/10-text.js',
  'mim/engine/53-skills.js',
  'mim/engine/63-adapters.js',
  'mim/engine/70-yes-no-brain.js'
]) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), ctx, { filename: file });
}

async function main() {
  const R = ctx.NINO.BrainRegistry;
  const meta = R.get('decision.yes-no');
  assert.ok(meta, 'YES/NO Brain registers when Registry is available');
  assert.strictEqual(meta.kind, 'decision');
  assert.strictEqual(meta.privacy, 'local-only');
  assert.deepStrictEqual(Array.from(meta.capabilities), ['decision.yes-no']);
  assert.strictEqual(meta.run, undefined, 'Registry public metadata does not expose implementation');

  const evidence = (stance, sourceId, type) => ({
    sourceId, type: type || 'document', stance, summary: 'Structured evidence statement.'
  });
  const request = list => ({
    requestId: 'yes-no-contract',
    task: 'decision.yes-no',
    input: { proposition: 'The supplied evidence supports the claim.', evidence: list },
    policy: { network: 'local-only' }
  });

  const yes = await R.invoke('decision.yes-no', request([
    evidence('YES', 'report-A'),
    evidence('YES', 'test-B', 'test')
  ]));
  assert.strictEqual(yes.status, 'ok');
  assert.strictEqual(yes.value.verdict, 'YES');
  assert.strictEqual(yes.value.sourceCount, 2);
  assert.strictEqual(yes.value.verification, 'not-performed');
  assert.strictEqual(yes.confidence, null, 'the brain must not invent calibrated confidence');
  assert.strictEqual(yes.evidence.length, 2);

  const no = await R.invoke('decision.yes-no', request([
    evidence('NO', 'report-C'),
    evidence('NO', 'measurement-D', 'measurement')
  ]));
  assert.strictEqual(no.status, 'ok');
  assert.strictEqual(no.value.verdict, 'NO');

  const empty = await R.invoke('decision.yes-no', request([]));
  assert.strictEqual(empty.status, 'abstain');
  assert.strictEqual(empty.value.verdict, 'UNKNOWN');
  assert.strictEqual(empty.value.reasonCode, 'NO_EVIDENCE');

  const single = await R.invoke('decision.yes-no', request([evidence('YES', 'only-one')]));
  assert.strictEqual(single.status, 'abstain');
  assert.strictEqual(single.value.reasonCode, 'INSUFFICIENT_INDEPENDENT_SOURCES');

  const duplicate = await R.invoke('decision.yes-no', request([
    evidence('YES', 'same-source'),
    evidence('YES', 'same-source')
  ]));
  assert.strictEqual(duplicate.status, 'abstain');
  assert.strictEqual(duplicate.value.reasonCode, 'INSUFFICIENT_INDEPENDENT_SOURCES');

  const conflict = await R.invoke('decision.yes-no', request([
    evidence('YES', 'source-yes'),
    evidence('NO', 'source-no')
  ]));
  assert.strictEqual(conflict.status, 'abstain');
  assert.strictEqual(conflict.value.verdict, 'UNKNOWN');
  assert.strictEqual(conflict.value.reasonCode, 'CONFLICTING_EVIDENCE');

  const malformed = await R.invoke('decision.yes-no', request([
    evidence('YES', 'source-yes'),
    { sourceId: 'bad-source', type: 'unknown-type', stance: 'YES', summary: 'Bad type.' }
  ]));
  assert.strictEqual(malformed.status, 'abstain');
  assert.strictEqual(malformed.value.reasonCode, 'MALFORMED_EVIDENCE');

  const tooMany = await R.invoke('decision.yes-no', request(
    Array.from({ length: 33 }, (_, i) => evidence('YES', 'source-' + i))
  ));
  assert.strictEqual(tooMany.status, 'abstain');
  assert.strictEqual(tooMany.value.reasonCode, 'EVIDENCE_LIMIT');

  const badClaim = await R.invoke('decision.yes-no', {
    requestId: 'bad-claim', task: 'decision.yes-no',
    input: { proposition: ' ', evidence: [] }
  });
  assert.strictEqual(badClaim.status, 'error');
  assert.strictEqual(badClaim.errorCode, 'INVALID_PROPOSITION');

  const badList = await R.invoke('decision.yes-no', {
    requestId: 'bad-list', task: 'decision.yes-no',
    input: { proposition: 'A claim', evidence: null }
  });
  assert.strictEqual(badList.status, 'error');
  assert.strictEqual(badList.errorCode, 'INVALID_EVIDENCE_LIST');

  const sync = R.invokeSync('decision.yes-no', request([
    evidence('NO', 'sync-A'), evidence('NO', 'sync-B')
  ]));
  assert.strictEqual(sync.status, 'ok');
  assert.strictEqual(sync.value.verdict, 'NO');

  console.log('YES/NO Brain: evidence-only verdicts, UNKNOWN paths, bounds, provenance, and sync contract passed.');
}
main().catch(error => { console.error(error); process.exit(1); });
