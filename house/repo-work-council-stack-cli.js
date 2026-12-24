'use strict';

// Read-only CLI for a live five-role Council PR-stack readiness report.
const fs = require('fs');
const collector = require('./repo-work-council-stack-github.js');
const MAX_INPUT_BYTES = 64 * 1024;

async function run(options) {
  const opts = options || {};
  const input = opts.input;
  const env = opts.env || {};
  const collect = opts.collector || collector;
  if (typeof input !== 'string' || !input || Buffer.byteLength(input, 'utf8') > MAX_INPUT_BYTES) {
    return { exitCode: 2, output: { ok: false, error: 'stack_request_missing_or_too_large' } };
  }
  let request;
  try { request = JSON.parse(input); } catch (_) {
    return { exitCode: 2, output: { ok: false, error: 'invalid_stack_request_json' } };
  }
  let result;
  try {
    result = await collect.collectStackSnapshot(request, {
      token: env.GITHUB_TOKEN,
      fetchImpl: opts.fetchImpl,
      now: opts.now,
    });
  } catch (_) {
    return { exitCode: 3, output: { ok: false, error: 'stack_evidence_collection_failed' } };
  }
  if (!result || !result.ok || !result.report) {
    return { exitCode: 3, output: { ok: false, errors: result && result.errors ? result.errors : ['stack_report_unavailable'] } };
  }
  const ready = result.report.synthesis.ready_to_retarget === true;
  return {
    exitCode: ready ? 0 : 4,
    output: { ok: ready, report: result.report, snapshot: result.snapshot },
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
      tooLarge = true; input = ''; return;
    }
    input += chunk;
  });
  process.stdin.on('end', async () => {
    const result = tooLarge
      ? { exitCode: 2, output: { ok: false, error: 'stack_request_missing_or_too_large' } }
      : await run({ input, env: process.env });
    process.stdout.write(JSON.stringify(result.output, null, 2) + '\n');
    process.exitCode = result.exitCode;
  });
}
