#!/usr/bin/env node
'use strict';

// Trusted post-metadata scheduler. This file must be executed from the trusted
// main checkout; candidate code is only invoked as fixed test commands.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const crypto = require('node:crypto');
const path = require('node:path');

const { isGateAuthorityPath } = require('./admission-policy');

const GATE_NAMES = Object.freeze([
  'repository-static-and-core',
  'android-unit',
]);

const GENERATED_PATHS = new Set([
  'NOW.md',
  'home.json',
  'skills/manifest.json',
  'ai/manifest.json',
  'games/outlaw/offline-files.json',
  'games/168ro/offline-files.json',
  'games/zombie-warehouse/offline-files.json',
  'house/state.json',
]);

const MAX_OUTPUT_BYTES = 4 * 1024 * 1024;
const GATE_TIMEOUT_MS = 20 * 60 * 1000;

function git(root, args) {
  const result = require('node:child_process').spawnSync('git', args, {
    cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error((result.stderr || 'git command failed').trim());
  return result.stdout;
}

function isWithin(root, target) {
  const relative = path.relative(root, target);
  return relative === '' || (!relative.startsWith('..' + path.sep) &&
    relative !== '..' && !path.isAbsolute(relative));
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

function worktreeSnapshot(root) {
  const status = git(root, [
    'status', '--porcelain=v1', '--untracked-files=all', '--ignore-submodules=none',
  ]);
  const tracked = git(root, ['diff', '--name-only', 'HEAD', '--'])
    .split(/\r?\n/).filter(Boolean).sort();
  const untracked = git(root, ['ls-files', '--others', '--exclude-standard'])
    .split(/\r?\n/).filter(Boolean).sort();
  const patch = git(root, ['diff', '--binary', '--no-ext-diff', 'HEAD', '--']);
  const digest = crypto.createHash('sha256').update(status + patch, 'utf8').digest('hex');
  return { status, tracked, untracked, digest };
}

function validateGeneratedWorkspace(snapshot) {
  if (!snapshot || !Array.isArray(snapshot.tracked) || !Array.isArray(snapshot.untracked)) {
    return { ok: false, errors: ['malformed candidate worktree snapshot'] };
  }
  if (snapshot.untracked.length) {
    return { ok: false, errors: ['unexpected untracked candidate files: ' + snapshot.untracked.join(', ')] };
  }
  const unexpected = snapshot.tracked.filter(file => !GENERATED_PATHS.has(file));
  if (unexpected.length) {
    return { ok: false, errors: ['candidate worktree contains non-generated changes: ' + unexpected.join(', ')] };
  }
  return { ok: true, errors: [] };
}

function diffDigest(root, baseSha, headSha) {
  const patch = git(root, ['diff', '--binary', '--no-ext-diff', baseSha + '...' + headSha, '--']);
  return crypto.createHash('sha256').update(patch, 'utf8').digest('hex');
}

function execute(command, args, cwd, timeoutMs = GATE_TIMEOUT_MS) {
  return new Promise(resolve => {
    const child = spawn(command, args, {
      cwd, env: process.env, stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    let bytes = 0;
    let timedOut = false;
    let overflow = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGTERM');
    }, timeoutMs);
    const capture = (target, chunk) => {
      bytes += chunk.length;
      if (bytes > MAX_OUTPUT_BYTES) {
        overflow = true;
        child.kill('SIGTERM');
        return;
      }
      if (target === 'stdout') stdout += chunk.toString('utf8');
      else stderr += chunk.toString('utf8');
    };
    child.stdout.on('data', chunk => capture('stdout', chunk));
    child.stderr.on('data', chunk => capture('stderr', chunk));
    child.on('error', error => {
      clearTimeout(timer);
      resolve({ status: 'fail', code: null, stdout, stderr: stderr + error.message, timedOut, overflow });
    });
    child.on('close', code => {
      clearTimeout(timer);
      resolve({
        status: code === 0 && !timedOut && !overflow ? 'pass' : 'fail',
        code, stdout, stderr, timedOut, overflow,
      });
    });
  });
}

async function runGate(name, commands, cwd) {
  const startedAt = new Date().toISOString();
  const steps = [];
  for (const [command, args] of commands) {
    const result = await execute(command, args, cwd);
    steps.push({ command, args, ...result });
    if (result.status !== 'pass') break;
  }
  return {
    name,
    status: steps.length === commands.length && steps.every(step => step.status === 'pass') ? 'pass' : 'fail',
    startedAt,
    finishedAt: new Date().toISOString(),
    steps,
  };
}

async function runParallel(gateFactories) {
  if (!Array.isArray(gateFactories) || gateFactories.length === 0 ||
      gateFactories.some(factory => typeof factory !== 'function')) {
    throw new Error('runParallel requires a non-empty array of gate functions');
  }
  return Promise.all(gateFactories.map(factory =>
    Promise.resolve().then(factory).catch(error => ({
      name: 'unknown',
      status: 'fail',
      error: error && error.message ? error.message : String(error),
    }))
  ));
}

function summarize(gates, required = GATE_NAMES) {
  const counts = Object.create(null);
  const statuses = Object.create(null);
  const problems = [];
  for (const gate of Array.isArray(gates) ? gates : []) {
    if (!gate || typeof gate.name !== 'string' || typeof gate.status !== 'string') {
      problems.push('malformed gate result');
      continue;
    }
    counts[gate.name] = (counts[gate.name] || 0) + 1;
    statuses[gate.name] = gate.status;
  }
  for (const name of required) {
    if (counts[name] !== 1) problems.push(counts[name] ? 'duplicate gate result: ' + name : 'gate not passed: ' + name);
    else if (statuses[name] !== 'pass') problems.push('gate not passed: ' + name);
  }
  return { accepted: problems.length === 0, problems, gates: statuses };
}

function parseArgs(argv) {
  const options = {};
  const allowed = new Set(['candidate-root', 'trusted-root', 'base-sha', 'main-sha', 'output', 'focused-tests', 'water-treatment']);
  for (const arg of argv) {
    const match = arg.match(/^--([a-z-]+)=(.*)$/);
    if (!match) throw new Error('expected --name=value arguments');
    if (!allowed.has(match[1])) throw new Error('unknown option: --' + match[1]);
    if (Object.prototype.hasOwnProperty.call(options, match[1])) {
      throw new Error('duplicate option: --' + match[1]);
    }
    options[match[1]] = match[2];
  }
  return options;
}

async function main(argv) {
  const options = parseArgs(argv);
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
  if (options['focused-tests'] !== 'success' || options['water-treatment'] !== 'success') {
    throw new Error('trusted focused tests and Water Treatment must both report success before final gates');
  }

  const canonicalCandidateRoot = fs.realpathSync(candidateRoot);
  const canonicalTrustedRoot = fs.realpathSync(trustedRoot);
  const candidateHead = git(canonicalCandidateRoot, ['rev-parse', 'HEAD']).trim();
  const currentMain = git(canonicalTrustedRoot, ['rev-parse', 'HEAD']).trim();
  if (currentMain !== mainSha || baseSha !== mainSha) {
    throw new Error('trusted main, candidate base, and expected main SHA must match exactly');
  }
  const mergeBase = git(canonicalCandidateRoot, ['merge-base', baseSha, candidateHead]).trim();
  if (mergeBase !== baseSha) throw new Error('candidate is not a descendant of its exact trusted base');

  const canonicalOutputPath = canonicalizePath(outputPath);
  if (isWithin(canonicalCandidateRoot, canonicalOutputPath) ||
      isWithin(canonicalTrustedRoot, canonicalOutputPath)) {
    throw new Error('evidence output must resolve outside candidate and trusted worktrees');
  }

  const changedPaths = git(canonicalCandidateRoot, ['diff', '--name-only', baseSha + '...' + candidateHead, '--'])
    .split(/\r?\n/).filter(Boolean);
  const gatePaths = changedPaths.filter(isGateAuthorityPath);
  if (gatePaths.length) {
    throw new Error('candidate modifies gate-authority files; admission refused before running gates: ' + gatePaths.join(', '));
  }

  const candidateBefore = worktreeSnapshot(canonicalCandidateRoot);
  const workspaceCheck = validateGeneratedWorkspace(candidateBefore);
  if (!workspaceCheck.ok) throw new Error(workspaceCheck.errors.join('; '));
  const trustedBefore = worktreeSnapshot(canonicalTrustedRoot);
  if (trustedBefore.status !== '') throw new Error('trusted main worktree must be clean before final gates');
  const initialDiffDigest = diffDigest(canonicalCandidateRoot, baseSha, candidateHead);
  const initialStatusDigest = candidateBefore.digest;

  const common = process.execPath;
  const results = await runParallel([
    () => runGate('repository-static-and-core', [
      ...repositoryGateCommands(common, canonicalTrustedRoot, canonicalCandidateRoot),
    ], canonicalCandidateRoot),
    () => runGate('android-unit', [
      ['gradle', ['-p', 'android', ':app:testDebugUnitTest', '--stacktrace', '--console=plain']],
    ], canonicalCandidateRoot),
  ]);

  const decision = summarize(results);
  const finalHead = git(canonicalCandidateRoot, ['rev-parse', 'HEAD']).trim();
  const finalMain = git(canonicalTrustedRoot, ['rev-parse', 'HEAD']).trim();
  const candidateAfter = worktreeSnapshot(canonicalCandidateRoot);
  const trustedAfter = worktreeSnapshot(canonicalTrustedRoot);
  const finalDiffDigest = diffDigest(canonicalCandidateRoot, baseSha, candidateHead);
  const finalStatusDigest = candidateAfter.digest;
  const problems = [...decision.problems];
  if (finalHead !== candidateHead) problems.push('candidate HEAD changed while final gates were running');
  if (finalMain !== mainSha) problems.push('trusted main HEAD changed while final gates were running');
  if (finalDiffDigest !== initialDiffDigest) problems.push('candidate commit diff digest changed while final gates were running');
  if (finalStatusDigest !== initialStatusDigest) problems.push('candidate worktree changed while final gates were running');
  if (trustedAfter.status !== '') problems.push('trusted main worktree changed while final gates were running');

  const evidence = {
    schemaVersion: 2,
    policy: 'nino-trusted-post-metadata-parallel-gates-v1',
    baseSha,
    mainSha,
    headSha: candidateHead,
    currentHeadSha: finalHead,
    diffDigest: initialDiffDigest,
    preflight: {
      focusedTests: options['focused-tests'],
      waterTreatment: options['water-treatment'],
    },
    generatedMetadataPaths: candidateBefore.tracked,
    generatedMetadataStatusSha256: initialStatusDigest,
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
  main(process.argv.slice(2)).catch(error => {
    process.stderr.write('admission-scheduler: ' + error.message + '\n');
    process.exitCode = 1;
  });
}

// The repository checker is always the trusted main copy, judging the candidate as data via
// --root. Shell and Gradle gates run candidate files, which is only safe because the
// scheduler refuses candidates that modify gate-authority paths (see admission-policy.js).
function repositoryGateCommands(common, trustedRoot, candidateRoot) {
  return [
    [common, [path.join(trustedRoot, 'tools', 'check.js'), '--strict', '--root', candidateRoot]],
    ['bash', ['tools/ci-gate.sh']],
    ['bash', ['android/core-tests/run.sh']],
  ];
}

module.exports = {
  repositoryGateCommands,
  GATE_NAMES, GENERATED_PATHS, canonicalizePath, isWithin,
  worktreeSnapshot, validateGeneratedWorkspace, diffDigest,
  runGate, runParallel, summarize, parseArgs,
};
