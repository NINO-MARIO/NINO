'use strict';

// Optional stdin/stdout entry point for producing a read-only live Council report.
// Input is one checkpoint JSON document. Secrets are read only from the environment.
const fs = require('fs');
const collector = require('./repo-work-council-github-evidence.js');
const stackCollector = require('./repo-work-council-stack-github.js');

const MAX_INPUT_BYTES = 1024 * 1024;

function parseRequiredJobs(raw) {
  if (raw === undefined || raw === '') return {};
  const value = JSON.parse(raw);
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('NINO_COUNCIL_REQUIRED_JOBS_JSON must be a JSON object');
  }
  return value;
}

function checkpointRepositoryMatches(checkpoint, stackReview) {
  return !!checkpoint && typeof checkpoint === 'object' && !Array.isArray(checkpoint) &&
    typeof checkpoint.repository === 'string' &&
    stackReview.repository === checkpoint.repository;
}

async function run(options) {
  const opts = options || {};
  const input = opts.input;
  const env = opts.env || {};
  const collect = opts.collector || collector;
  if (typeof input !== 'string' || input.length === 0 || Buffer.byteLength(input, 'utf8') > MAX_INPUT_BYTES) {
    return { exitCode: 2, output: { ok: false, error: 'checkpoint_input_missing_or_too_large' } };
  }
  let checkpoint;
  let stackReview = null;
  let requiredJobsByRun;
  try {
    const parsedInput = JSON.parse(input);
    if (parsedInput && typeof parsedInput === 'object' && !Array.isArray(parsedInput) &&
        (Object.prototype.hasOwnProperty.call(parsedInput, 'checkpoint') ||
         Object.prototype.hasOwnProperty.call(parsedInput, 'stack_review'))) {
      if (Object.keys(parsedInput).length !== 2 ||
          !Object.prototype.hasOwnProperty.call(parsedInput, 'checkpoint') ||
          !Object.prototype.hasOwnProperty.call(parsedInput, 'stack_review') ||
          !parsedInput.stack_review || typeof parsedInput.stack_review !== 'object' ||
          Array.isArray(parsedInput.stack_review) ||
          !checkpointRepositoryMatches(parsedInput.checkpoint, parsedInput.stack_review)) {
        return { exitCode: 2, output: { ok: false, error: 'invalid_checkpoint_stack_review_envelope' } };
      }
      checkpoint = parsedInput.checkpoint;
      stackReview = parsedInput.stack_review;
    } else {
      checkpoint = parsedInput;
    }
    requiredJobsByRun = parseRequiredJobs(env.NINO_COUNCIL_REQUIRED_JOBS_JSON);
  } catch (error) {
    return { exitCode: 2, output: { ok: false, error: error.message === 'Unexpected end of JSON input' ? 'invalid_checkpoint_json' : 'invalid_checkpoint_or_required_jobs_json' } };
  }
  let result;
  try {
    result = await collect.collectAndBuildReport(checkpoint, {
      token: env.GITHUB_TOKEN,
      requiredJobsByRun,
      fetchImpl: opts.fetchImpl,
      now: opts.now,
    });
  } catch (_) {
    return { exitCode: 3, output: { ok: false, error: 'evidence_collection_failed' } };
  }
  if (!result || !result.report) {
    return {
      exitCode: 2,
      output: { ok: false, errors: result && result.errors ? result.errors : ['report_generation_failed'] },
    };
  }
  const state = result.report.effective_state || {};
  const ready = state.can_continue === true || state.can_mark_complete === true;
  const checkpointReady = ready && result.collection && result.collection.complete === true;
  let report = result.report;
  let exitCode = checkpointReady ? 0 : (state.status === 'blocked' || state.status === 'needs_owner' ? 4 : 3);
  let stackCollection = null;
  if (stackReview) {
    let stackResult;
    try {
      const collectStack = opts.stackCollector || stackCollector;
      stackResult = await collectStack.collectStackSnapshot(stackReview, {
        token: env.GITHUB_TOKEN,
        fetchImpl: opts.fetchImpl,
        now: opts.now,
      });
    } catch (_) {
      return { exitCode: 3, output: { ok: false, error: 'stack_evidence_collection_failed', collection: result.collection, report } };
    }
    if (!stackResult || !stackResult.ok || !stackResult.report || !stackResult.snapshot ||
        typeof stackResult.snapshot.observed_at !== 'string') {
      return {
        exitCode: 3,
        output: { ok: false, error: 'stack_evidence_collection_incomplete', errors: stackResult && stackResult.errors || [],
          collection: result.collection, report },
      };
    }
    stackCollection = {
      complete: true,
      issues: [],
      observed_at: stackResult.snapshot.observed_at,
      snapshot: stackResult.snapshot,
    };
    report = Object.assign({}, report, { stack_readiness: stackResult.report });
    const stackReady = stackResult.report.synthesis &&
      (stackResult.report.synthesis.ready_to_retarget === true || stackResult.report.synthesis.decision === 'keep_base');
    if (checkpointReady && !stackReady) exitCode = 4;
  }
  return {
    exitCode,
    output: {
      ok: checkpointReady && (!stackReview || (report.stack_readiness.synthesis.ready_to_retarget === true ||
        report.stack_readiness.synthesis.decision === 'keep_base')),
      collection: result.collection,
      stack_collection: stackCollection,
      report,
    },
  };
}

module.exports = Object.freeze({ run, MAX_INPUT_BYTES });

if (require.main === module) {
  let input = '';
  let tooLarge = false;
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', chunk => {
    if (tooLarge) return;
    if (Buffer.byteLength(input + chunk, 'utf8') > MAX_INPUT_BYTES) {
      tooLarge = true;
      input = '';
      return;
    }
    input += chunk;
  });
  process.stdin.on('end', async () => {
    if (tooLarge) {
      process.stdout.write(JSON.stringify({ ok: false, error: 'checkpoint_input_missing_or_too_large' }) + '\n');
      process.exitCode = 2;
      return;
    }
    const result = await run({ input, env: process.env });
    process.stdout.write(JSON.stringify(result.output, null, 2) + '\n');
    process.exitCode = result.exitCode;
  });
};
