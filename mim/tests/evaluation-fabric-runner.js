/* NINO Evaluation Fabric v1
 * รวมชุดประเมินออฟไลน์ที่มีอยู่ให้รันซ้ำได้จากจุดเดียว
 * Run: node mim/tests/evaluation-fabric-runner.js [--json]
 * No network, provider calls, app writes, or production integration.
 */
'use strict';

const { spawnSync } = require('child_process');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const TESTS = [
  { id: 'retrieval', file: 'mim/tests/eval-retrieval.js', args: ['--json'], kind: 'evaluation' },
  { id: 'followup', file: 'mim/tests/followup-eval.js', args: [], kind: 'evaluation' },
  { id: 'brain-policy', file: 'mim/tests/brain-policy-test.js', args: [], kind: 'evaluation' },
  { id: 'brain-refs', file: 'mim/tests/brain-refs-test.js', args: [], kind: 'evaluation' },
  { id: 'flybrain-stats', file: 'mim/tests/flybrain-stats-test.js', args: [], kind: 'evaluation' },
  { id: 'brain-registry', file: 'mim/tests/brain-registry-test.js', args: [], kind: 'contract' },
  { id: 'brain-registry-adapters', file: 'mim/tests/brain-registry-adapters-test.js', args: [], kind: 'contract' },
  { id: 'tool-brain', file: 'mim/tests/tool-brain-test.js', args: [], kind: 'contract' },
  { id: 'brain-router', file: 'mim/tests/brain-router-test.js', args: [], kind: 'contract' },
  { id: 'model-room', file: 'mim/tests/model-room-test.js', args: [], kind: 'contract' },
  { id: 'multi-brain-pipeline', file: 'mim/tests/multi-brain-pipeline-test.js', args: [], kind: 'contract' },
  { id: 'loader-order', file: 'mim/tests/loader-order-test.js', args: [], kind: 'contract' }
];

function runOne(test) {
  const started = Date.now();
  const file = path.join(ROOT, test.file);
  const child = spawnSync(process.execPath, [file, ...test.args], {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 120000,
    maxBuffer: 8 * 1024 * 1024,
    windowsHide: true
  });
  const durationMs = Date.now() - started;
  const stdout = child.stdout || '';
  const stderr = child.stderr || '';
  let metrics = null;
  let parseError = null;

  if (test.id === 'retrieval' && child.status === 0) {
    try {
      metrics = JSON.parse(stdout);
    } catch (error) {
      parseError = 'retrieval JSON output could not be parsed: ' + error.message;
    }
  }

  const passed = child.status === 0 && !child.error && !parseError;
  return {
    id: test.id,
    kind: test.kind,
    file: test.file,
    passed,
    exitCode: child.status === null ? null : child.status,
    durationMs,
    timedOut: !!(child.error && child.error.code === 'ETIMEDOUT'),
    error: child.error ? child.error.message : parseError,
    metrics,
    output: stdout.trim(),
    diagnostic: stderr.trim()
  };
}

function main() {
  const json = process.argv.includes('--json');
  const results = TESTS.map(runOne);
  const passed = results.filter(result => result.passed).length;
  const report = {
    schema: 'nino.evaluation-fabric.v1',
    mode: 'offline-read-only',
    networkAccess: false,
    productionIntegration: false,
    total: results.length,
    passed,
    failed: results.length - passed,
    results
  };

  if (json) {
    process.stdout.write(JSON.stringify(report, null, 2) + '\n');
  } else {
    console.log('NINO Evaluation Fabric v1 | offline / read-only');
    for (const result of results) {
      console.log((result.passed ? 'PASS ' : 'FAIL ') + result.id +
        ' (' + result.durationMs + ' ms)');
      if (result.error) console.log('  error: ' + result.error);
      if (result.output) {
        const lines = result.output.split('\n');
        for (const line of lines.slice(-4)) console.log('  ' + line);
      }
      if (result.diagnostic) console.log('  stderr: ' + result.diagnostic.slice(0, 1200));
    }
    console.log('\nผ่าน ' + passed + '/' + results.length +
      ' | ไม่ผ่าน ' + (results.length - passed));
  }

  if (report.failed) process.exitCode = 1;
}

main();
