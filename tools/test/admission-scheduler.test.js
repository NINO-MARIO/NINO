'use strict';

const assert = require('assert');
const { GATE_NAMES, summarize } = require('../admission-scheduler');

assert.strictEqual(GATE_NAMES.length, 4);
const passing = GATE_NAMES.map((name) => ({ name, status: 'pass' }));
assert.strictEqual(summarize(passing).accepted, true);
assert.deepStrictEqual(summarize(passing).problems, []);

const skipped = passing.map((gate) => gate.name === 'android-unit' ? { ...gate, status: 'skipped' } : gate);
assert.strictEqual(summarize(skipped).accepted, false);
assert.deepStrictEqual(summarize(skipped).problems, ['gate not passed: android-unit']);

const missing = passing.filter((gate) => gate.name !== 'trusted-water-treatment');
assert.strictEqual(summarize(missing).accepted, false);
assert(summarize(missing).problems.includes('gate not passed: trusted-water-treatment'));

const failed = passing.map((gate) => gate.name === 'repository-static-and-core' ? { ...gate, status: 'fail' } : gate);
assert.strictEqual(summarize(failed).accepted, false);

console.log('admission-scheduler: 8 assertions passed');
