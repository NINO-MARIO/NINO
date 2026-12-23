'use strict';

// Optional stdin/stdout entry point for producing a read-only live Council report.
// Input is one checkpoint JSON document. Secrets are read only from the environment.
const fs = require('fs');
const collector = require('./repo-work-council-github-evidence.js');

const MAX_INPUT_BYTES = 1024 * 1024;

function parseRequiredJobs(raw) {
  if (raw === undefined || raw === '') return {};
  const value = JSON.parse(raw);
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('NINO_COUNCIL_REQUIRED_JOBS_JSON must be a JSON object');
  }
  return value;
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
  let requiredJobsByRun;
  try {
    checkpoint = JSON.parse(input);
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
  const exitCode = ready && result.collection && result.collection.complete ? 0 :
    (state.status === 'blocked' || state.status === 'needs_owner' ? 4 : 3);
  return {
    exitCode,
    output: {
      ok: ready && result.collection.complete === true,
      collection: result.collection,
      report: result.report,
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
