'use strict';

const assert = require('assert');
const dashboard = require('./status-dashboard-svg.js');

const valid = {
  title: 'NINO status',
  subtitle: 'PR evidence snapshot',
  revision: '0123456789abcdef',
  metrics: [{ label: 'Checks', status: 'failed', detail: '2 failing' }],
  findings: [{ label: 'Merge gate', status: 'blocked', detail: 'required checks incomplete' }],
  evidence: [{ label: 'CI run', status: 'verified', url: 'https://github.com/example/repo/actions/runs/1' }],
};

let count = 0;
function check(name, fn) { fn(); count++; console.log('ok   status-dashboard-svg: ' + name); }

check('generates deterministic SVG source in source mode', () => {
  const a = dashboard.renderDashboard(valid, { mode: 'source' });
  const b = dashboard.renderDashboard(valid, { mode: 'source' });
  assert.strictEqual(a.ok, true);
  assert.strictEqual(a.mode, 'source');
  assert.strictEqual(a.svg, b.svg);
  assert.ok(a.svg.startsWith('<svg '));
  assert.ok(a.svg.endsWith('</svg>'));
});
check('supports rendered, source, and combined delivery modes without changing source', () => {
  const source = dashboard.renderDashboard(valid, { mode: 'source' });
  for (const mode of ['rendered', 'both']) {
    const result = dashboard.renderDashboard(valid, { mode });
    assert.strictEqual(result.ok, true);
    assert.strictEqual(result.svg, source.svg);
    assert.strictEqual(result.source_available, true);
  }
});
check('escapes hostile XML text and rejects non-http links', () => {
  const model = Object.assign({}, valid, {
    title: '<script>alert("x")</script>',
    evidence: [{ label: 'unsafe', status: 'verified', url: 'javascript:alert(1)' }],
  });
  const result = dashboard.renderDashboard(model);
  assert.strictEqual(result.ok, true);
  assert.ok(result.svg.includes('&lt;script&gt;'));
  assert.ok(!result.svg.includes('<script>'));
  assert.ok(!result.svg.includes('javascript:'));
});
check('fails closed for malformed statuses and oversized collections', () => {
  assert.strictEqual(dashboard.renderDashboard(Object.assign({}, valid, {
    findings: [{ label: 'unknown state', status: 'green' }],
  })).ok, false);
  assert.strictEqual(dashboard.renderDashboard(Object.assign({}, valid, {
    metrics: Array(25).fill({ label: 'too many', status: 'unknown' }),
  })).ok, false);
});
check('keeps missing evidence explicit rather than synthesizing claims', () => {
  const result = dashboard.renderDashboard({ title: 'Empty evidence' });
  assert.strictEqual(result.ok, true);
  assert.ok(result.svg.includes('No evidence references supplied'));
  assert.ok(result.svg.includes('REVISION NOT PROVIDED'));
});
check('does not accept non-object models', () => {
  assert.strictEqual(dashboard.validateModel(null).ok, false);
  assert.strictEqual(dashboard.renderDashboard([]).ok, false);
});


check('removes XML-invalid control characters from all user text', () => {
  const model = Object.assign({}, valid, {
    title: 'safe\\u0001title',
    findings: [{ label: 'check\\u0007label', status: 'passed', detail: 'detail\\u001ftext' }],
  });
  const result = dashboard.renderDashboard(model);
  assert.strictEqual(result.ok, true);
  assert.ok(!/[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F]/.test(result.svg));
  assert.ok(result.svg.includes('safetitle'));
  assert.ok(result.svg.includes('checklabel'));
});

console.log('PASS ' + count + ' status dashboard SVG checks');
