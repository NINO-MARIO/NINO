#!/usr/bin/env node
'use strict';

// Trusted parallel admission runner. Run this copy from the trusted main checkout;
// all candidate paths are data and candidate commands are invoked only as explicit test targets.
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const crypto = require('node:crypto');
const path = require('node:path');

const GATE_NAMES = Object.freeze([
  'trusted-water-treatment',
  'candidate-syntax-and-unit',
  'repository-static-and-core',
  'android-unit',
]);

function execute(command, args, cwd) {
  return new Promise((resolve) => {
    const child = spawn(command, args, { cwd, env: process.env, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.on('error', (error) => resolve({ status: 'fail', code: null, stdout, stderr: stderr + error.message }));
    child.on('close', (code) => resolve({ status: code === 0 ? 'pass' : 'fail', code, stdout, stderr }));
  });
}

async function runSequence(commands, cwd) {
  const output = [];
  for (const [command, args] of commands) {
    const result = await execute(command, args, cwd);
    output.push({ command, args, ...result });
    if (result.status !== 'pass') break;
  }
  return output;
}

async function runGate(name, commands, cwd) {
  const startedAt = new Date().toISOString();
  const steps = await runSequence(commands, cwd);
  return {
    name,
    status: steps.length === commands.length && steps.every((step) => step.status === 'pass') ? 'pass' : 'fail',
    startedAt,
    finishedAt: new Date().toISOString(),
    steps,
  };
}

function git(root, args) {
  const result = spawnSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (result.status !== 0) throw new Error((result.stderr || 'git command failed').trim());
  return result.stdout;
}

function diffDigest(root, baseSha, headSha) {
  const patch = git(root, ['diff', '--binary', '--no-ext-diff', baseSha + '...' + headSha, '--']);
  return crypto.createHash('sha256').update(patch, 'utf8').digest('hex');
}

function summarize(gates, required = GATE_NAMES) {
  const byName = Object.fromEntries(gates.map((gate) => [gate.name, gate.status]));
  const problems = required.filter((name) => byName[name] !== 'pass').map((name) => 'gate not passed: ' + name);
  return { accepted: problems.length === 0, problems, gates: byName };
}

async function main(argv) {
  const options = {};
  for (let i = 0; i < argv.length; i += 1) {
    const match = argv[i].match(/^--([a-z-]+)=(.*)$/);
    if (!match) throw new Error('expected --name=value arguments');
    options[match[1]] = match[2];
  }
  const candidateRoot = path.resolve(options['candidate-root'] || '');
  const trustedRoot = path.resolve(options['trusted-root'] || '');
  const baseSha = options['base-sha'];
  const mainSha = options['main-sha'];
  const outputPath = options.output ? path.resolve(options.output) : '';
  if (!options['candidate-root'] || !options['trusted-root'] || !/^[a-f0-9]{40}$/i.test(baseSha || '') ||
      !/^[a-f0-9]{40}$/i.test(mainSha || '') || !outputPath) {
    throw new Error('candidate-root, trusted-root, full base-sha, full main-sha, and output are required');
  }
  const headSha = git(candidateRoot, ['rev-parse', 'HEAD']).trim();
  const currentTrustedSha = git(trustedRoot, ['rev-parse', 'HEAD']).trim();
  if (currentTrustedSha !== mainSha || baseSha !== mainSha) {
    throw new Error('trusted main, candidate base, and expected main SHA must match exactly');
  }
  const mergeBase = git(candidateRoot, ['merge-base', baseSha, headSha]).trim();
  if (mergeBase !== baseSha) throw new Error('candidate is not a descendant of its exact trusted base');
  const common = process.execPath;
  const gates = [
    runGate('trusted-water-treatment', [[common, [
      path.join(trustedRoot, 'tools/script-filter.js'),
      '--root=' + candidateRoot,
      '--trusted-workflow-root=' + trustedRoot,
      '--base=' + baseSha,
    ]]], trustedRoot),
    runGate('candidate-syntax-and-unit', [
      [common, ['--check', 'tools/script-filter.js']],
      [common, ['--check', 'tools/admission-policy.js']],
      ['bash', ['-n', 'tools/terminal-agent-workspace.sh']],
      [common, ['tools/script-filter.test.js']],
      [common, ['tools/test/admission-policy.test.js']],
      [common, ['tools/test/terminal-agent-workspace.test.js']],
    ], candidateRoot),
    runGate('repository-static-and-core', [
      [common, ['tools/check.js', '--strict']],
      ['bash', ['tools/ci-gate.sh']],
      ['bash', ['android/core-tests/run.sh']],
    ], candidateRoot),
    runGate('android-unit', [
      ['gradle', ['-p', 'android', ':app:testDebugUnitTest', '--stacktrace', '--console=plain']],
    ], candidateRoot),
  ];
  const results = await Promise.all(gates);
  const decision = summarize(results);
  const evidence = {
    schemaVersion: 1,
    policy: 'nino-admission-parallel-gates-v1',
    baseSha,
    expectedBaseSha: mainSha,
    headSha,
    currentHeadSha: git(candidateRoot, ['rev-parse', 'HEAD']).trim(),
    mainSha: git(trustedRoot, ['rev-parse', 'HEAD']).trim(),
    diffDigest: diffDigest(candidateRoot, baseSha, headSha),
    requiredGates: [...GATE_NAMES],
    gates: decision.gates,
    accepted: decision.accepted,
    problems: decision.problems,
    results,
    generatedAt: new Date().toISOString(),
  };
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, JSON.stringify(evidence, null, 2) + '\n', { flag: 'w' });
  process.stdout.write(JSON.stringify({ accepted: evidence.accepted, problems: evidence.problems, output: outputPath }, null, 2) + '\n');
  if (!evidence.accepted) process.exitCode = 1;
}

if (require.main === module) {
  main(process.argv.slice(2)).catch((error) => {
    process.stderr.write('admission-scheduler: ' + error.message + '\n');
    process.exitCode = 1;
  });
}

module.exports = { GATE_NAMES, diffDigest, summarize, runGate };
