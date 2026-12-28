'use strict';

const assert = require('assert');
const { inspectStackEvidence } = require('../github-stack-evidence');

const repo = { full_name: 'NINO-MARIO/NINO' };
const parent = {
  number: 392,
  head: { ref: 'feat/topology', sha: 'a'.repeat(40), repo },
};
const child = {
  number: 393,
  base: { ref: 'feat/topology', sha: 'a'.repeat(40), repo },
};

const native = inspectStackEvidence({
  pullRequest: { ...child, stack: { number: 4, size: 3, position: 3, base: 'main' } },
  defaultBranch: 'main',
});
assert.strictEqual(native.classification, 'native_stack');
assert.strictEqual(native.nativeStack, true);
assert.strictEqual(native.mutationAllowed, false);

const manual = inspectStackEvidence({
  pullRequest: child,
  basePullRequest: parent,
  defaultBranch: 'main',
});
assert.strictEqual(manual.classification, 'manual_base_chain');
assert.strictEqual(manual.nativeStack, false);
assert.strictEqual(manual.evidence.parentPullRequestNumber, 392);

const differentRepo = inspectStackEvidence({
  pullRequest: child,
  basePullRequest: { ...parent, head: { ...parent.head, repo: { full_name: 'someone/fork' } } },
  defaultBranch: 'main',
});
assert.strictEqual(differentRepo.classification, 'unknown');

const staleParent = inspectStackEvidence({
  pullRequest: child,
  basePullRequest: { ...parent, head: { ...parent.head, sha: 'b'.repeat(40) } },
  defaultBranch: 'main',
});
assert.strictEqual(staleParent.classification, 'unknown');

const ordinary = inspectStackEvidence({
  pullRequest: { number: 7, base: { ref: 'main' } },
  defaultBranch: 'main',
});
assert.strictEqual(ordinary.classification, 'not_stacked');

const missingParent = inspectStackEvidence({
  pullRequest: { number: 8, base: { ref: 'feature/unknown' } },
  defaultBranch: 'main',
});
assert.strictEqual(missingParent.classification, 'unknown');

const malformed = inspectStackEvidence({
  pullRequest: { number: 9, base: { ref: 'main' }, stack: [] },
  defaultBranch: 'main',
});
assert.strictEqual(malformed.classification, 'unknown');
const emptyStack = inspectStackEvidence({
  pullRequest: { number: 10, base: { ref: 'main' }, stack: {} },
  defaultBranch: 'main',
});
assert.strictEqual(emptyStack.classification, 'unknown');

assert.throws(() => inspectStackEvidence(null), /input is required/);
assert.throws(() => inspectStackEvidence({}), /pullRequest/);

console.log('github-stack-evidence: native metadata, manual base chain and unknown-state assertions passed');
