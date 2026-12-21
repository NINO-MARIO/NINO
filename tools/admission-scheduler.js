#!/usr/bin/env node
'use strict';

// Trusted parallel admission runner. This module is executed from the trusted
// main checkout; candidate paths are data and candidate commands are explicit
// test targets. It never promotes refs or grants write permissions.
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

async function runParallel(gateFactories) {
  if (!Array.isArray(gateFactories) || gateFactories.length === 0 ||
      gateFactories.some((factory) => typeof factory !== 'function')) {
    throw new Error('runParallel requires a non-empty array of gate functions');
  }
  return Promise.all(gateFactories.map((factory) =>
    Promise.resolve().then(factory).catch((error) => ({
      name: 'unknown',
      status: 'fail',
      error: error && error.message ? error.message : String(error),
    }))
  ));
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

function isCleanWorktree(status) {
  return typeof status === 'string' && status.length === 0;
}

function canonicalizePath(target) {
  const absolute = path.resolve(target);
  const root = path.parse(absolute).root;
  const segments = absolute.slice(root.length).split(path.sep).filter(Boolean);
  let current = root;
  let missing = false;
  for (const segment of segments) {
    current = path.join(current, segment);
    if (missing) continue;
    let stat;
    try {
      stat = fs.lstatSync(current);
    } catch (error) {
      if (error && error.code === 'ENOENT') {
        missing = true;
        continue;
      }
      throw error;
    }
    if (stat.isSymbolicLink()) {
      throw new Error('symbolic links are not allowed in evidence output paths');
    }
  }

  let existing = absolute;
  const suffix = [];
  while (true) {
    try {
      fs.lstatSync(existing);
      break;
    } catch (error) {
      if (!error || error.code !== 'ENOENT') throw error;
      const parent = path.dirname(existing);
      if (parent === existing) throw new Error('unable to resolve an existing parent for output path');
      suffix.unshift(path.basename(existing));
      existing = parent;
    }
  }
  return path.resolve(fs.realpathSync(existing), ...suffix);
}

function isWithin(root, target) {
  const relative = path.relative(root, target);
  return relative === '' || (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative));
}

function summarize(gates, required = GATE_NAMES) {
  const byName = Object.create(null);
  const counts = Object.create(null);
  const problems = [];
  for (const gate of Array.isArray(gates) ? gates : []) {
    if (!gate || typeof gate.name !== 'string' || typeof gate.status !== 'string') {
      problems.push('malformed gate result');
      continue;
    }
    counts[gate.name] = (counts[gate.name] || 0) + 1;
    byName[gate.name] = gate.status;
  }
  for (const name of required) {
    if (counts[name] !== 1) {
      problems.push(counts[name] ? 'duplicate gate result: ' + name : 'gate not passed: ' + name);
    } else if (byName[name] !== 'pass') {
      problems.push('gate not passed: ' + name);
    }
  }
  return { accepted: problems.length === 0, problems, gates: byName };
}

async function main(argv) {
  const options = {};
  for (const arg of argv) {
    const match = arg.match(/^--([a-z-]+)=(.*)$/);
    if (!match) throw new Error('expected --name=value arguments');
    options[match[1]] = match[2];
  }
  const candidateRoot = path.resolve(options['candidate-root'] || '');
  const trustedRoot = path.resolve(options['trusted-root'] || '');
  const baseSha = options['base-sha'];
  const mainSha = options['main-sha'];
  const outputPath = options.output ? path.resolve(options.output) : '';
  if (!options['candidate-root'] || !options['trusted-root'] ||
      !/^[a-f0-9]{40}$/i.test(baseSha || '') ||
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

  const canonicalCandidateRoot = fs.realpathSync(candidateRoot);
  const canonicalTrustedRoot = fs.realpathSync(trustedRoot);
  const canonicalOutputPath = canonicalizePath(outputPath);
  if (isWithin(canonicalCandidateRoot, canonicalOutputPath) || isWithin(canonicalTrustedRoot, canonicalOutputPath)) {
    throw new Error('evidence output must resolve outside candidate and trusted worktrees');
  }
  const candidateStatusBefore = git(candidateRoot, ['status', '--porcelain=v1', '--untracked-files=all', '--ignore-submodules=none']);
  const trustedStatusBefore = git(trustedRoot, ['status', '--porcelain=v1', '--untracked-files=all', '--ignore-submodules=none']);
  if (!isCleanWorktree(candidateStatusBefore) || !isCleanWorktree(trustedStatusBefore)) {
    throw new Error('candidate and trusted worktrees must be clean before gates start');
  }
  const initialDiffDigest = diffDigest(candidateRoot, baseSha, headSha);

  const common = process.execPath;
  const gates = [
    () => runGate('trusted-water-treatment', [[common, [
      path.join(trustedRoot, 'tools/script-filter.js'),
      '--root=' + candidateRoot,
      '--trusted-workflow-root=' + trustedRoot,
      '--base=' + baseSha,
    ]]], trustedRoot),
    () => runGate('candidate-syntax-and-unit', [
      [common, ['--check', 'tools/script-filter.js']],
      [common, ['--check', 'tools/admission-policy.js']],
      [common, ['--check', 'tools/admission-scheduler.js']],
      ['bash', ['-n', 'tools/terminal-agent-workspace.sh']],
      [common, ['tools/script-filter.test.js']],
      [common, ['tools/test/admission-policy.test.js']],
      [common, ['tools/test/terminal-agent-workspace.test.js']],
      [common, ['tools/test/admission-scheduler.test.js']],
    ], candidateRoot),
    () => runGate('repository-static-and-core', [
      [common, ['tools/check.js', '--strict']],
      ['bash', ['tools/ci-gate.sh']],
      ['bash', ['android/core-tests/run.sh']],
    ], candidateRoot),
    () => runGate('android-unit', [
      ['gradle', ['-p', 'android', ':app:testDebugUnitTest', '--stacktrace', '--console=plain']],
    ], candidateRoot),
  ];
  const results = await runParallel(gates);
  const decision = summarize(results);
  const finalHeadSha = git(candidateRoot, ['rev-parse', 'HEAD']).trim();
  const finalMainSha = git(trustedRoot, ['rev-parse', 'HEAD']).trim();
  const candidateStatusAfter = git(candidateRoot, ['status', '--porcelain=v1', '--untracked-files=all', '--ignore-submodules=none']);
  const trustedStatusAfter = git(trustedRoot, ['status', '--porcelain=v1', '--untracked-files=all', '--ignore-submodules=none']);
  const finalDiffDigest = diffDigest(candidateRoot, baseSha, headSha);
  const identityProblems = [];
  if (finalHeadSha !== headSha) identityProblems.push('candidate HEAD changed while gates were running');
  if (finalMainSha !== mainSha) identityProblems.push('trusted main HEAD changed while gates were running');
  if (!isCleanWorktree(candidateStatusAfter)) identityProblems.push('candidate worktree changed while gates were running');
  if (!isCleanWorktree(trustedStatusAfter)) identityProblems.push('trusted worktree changed while gates were running');
  if (finalDiffDigest !== initialDiffDigest) identityProblems.push('candidate diff digest changed while gates were running');
  const problems = [...decision.problems, ...identityProblems];
  const evidence = {
    schemaVersion: 1,
    policy: 'nino-admission-parallel-gates-v1',
    baseSha,
    expectedBaseSha: mainSha,
    headSha,
    currentHeadSha: finalHeadSha,
    mainSha: finalMainSha,
    diffDigest: initialDiffDigest,
    finalDiffDigest,
    requiredGates: [...GATE_NAMES],
    gates: decision.gates,
    accepted: problems.length === 0,
    problems,
    results,
    generatedAt: new Date().toISOString(),
  };
  fs.mkdirSync(path.dirname(canonicalOutputPath), { recursive: true });
  const finalOutputPath = canonicalizePath(canonicalOutputPath);
  if (finalOutputPath !== canonicalOutputPath ||
      isWithin(canonicalCandidateRoot, finalOutputPath) ||
      isWithin(canonicalTrustedRoot, finalOutputPath)) {
    throw new Error('evidence output path changed or resolves inside a protected worktree');
  }
  const noFollow = fs.constants.O_NOFOLLOW || 0;
  const outputFd = fs.openSync(finalOutputPath,
    fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL | noFollow, 0o600);
  try {
    fs.writeFileSync(outputFd, JSON.stringify(evidence, null, 2) + '\n');
  } finally {
    fs.closeSync(outputFd);
  }
  process.stdout.write(JSON.stringify({
    accepted: evidence.accepted,
    problems: evidence.problems,
    headSha: evidence.headSha,
    diffDigest: evidence.diffDigest,
    output: finalOutputPath,
  }, null, 2) + '\n');
  if (!evidence.accepted) process.exitCode = 1;
}

if (require.main === module) {
  main(process.argv.slice(2)).catch((error) => {
    process.stderr.write('admission-scheduler: ' + error.message + '\n');
    process.exitCode = 1;
  });
}

module.exports = { GATE_NAMES, canonicalizePath, diffDigest, isCleanWorktree, isWithin, summarize, runGate, runParallel };
