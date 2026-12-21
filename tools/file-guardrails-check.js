'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const guardrails = require('./file-guardrails.js');
const ROOT = path.resolve(__dirname, '..');

function audit() {
  const result = guardrails.load(ROOT);
  if (result.errors.length) {
    result.errors.forEach(e => console.error('FAIL ' + e));
    return 1;
  }
  console.log('PASS file guardrails policy and existing protected-path gate');
  return 0;
}
function changed(base) {
  if (!base || base.startsWith('-')) throw new Error('--base requires a Git ref');
  const output = execFileSync('git', ['-C', ROOT, 'diff', '--name-only', base + '...HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  return output.split(/\r?\n/).filter(Boolean);
}
function main(args) {
  if (args.includes('--self-test')) {
    console.log(guardrails.selfTest());
    return 0;
  }
  const loaded = guardrails.load(ROOT);
  if (loaded.errors.length) {
    loaded.errors.forEach(e => console.error('FAIL ' + e));
    return 1;
  }
  if (args.includes('--audit')) return audit();
  const at = args.indexOf('--base');
  if (at < 0 || !args[at + 1]) {
    console.error('Usage: node tools/file-guardrails-check.js --audit | --self-test | --base <git-ref>');
    return 2;
  }
  let files;
  try { files = changed(args[at + 1]); }
  catch (error) { console.error('FAIL unable to inspect diff; fail closed (' + error.message + ')'); return 2; }
  const rows = guardrails.classify(loaded.policy, files);
  rows.forEach(row => console.log(row.class.toUpperCase() + ' ' + row.file + ' -> ' + row.action));
  const unknown = rows.filter(row => row.class === 'unknown').length;
  const protectedFiles = rows.filter(row => row.class === 'protected').length;
  const immutable = rows.filter(row => row.class === 'immutable').length;
  if (unknown || protectedFiles || immutable) {
    console.error('STOP: review required; this report never grants approval');
    return 1;
  }
  console.log('PASS: no unknown, protected, or immutable paths; critical/generated rules still apply');
  return 0;
}
if (require.main === module) process.exit(main(process.argv.slice(2)));
module.exports = { main };
