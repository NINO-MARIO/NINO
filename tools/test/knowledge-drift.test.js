'use strict';
const assert = require('node:assert/strict');
const { matchesPath, assessKnowledgeImpact } = require('../ci/knowledge-drift.js');
const map = {
  version: 1,
  entries: [
    { id: 'brain', sourcePaths: ['mim/engine/**'], knowledgePaths: ['docs/MULTI_BRAIN_ARCHITECTURE.md'], ownerLane: 'nino-core' },
    { id: 'watchdog', sourcePaths: ['tools/ci/pr-freshness.js'], knowledgePaths: ['docs/PR_LANE_GOVERNANCE.md'], ownerLane: 'knowledge-governance' },
    { id: 'logs', sourcePaths: ['js/obs.js', 'js/console-ui.js', 'android/app/src/main/java/app/nino/core/RingLog.java'], knowledgePaths: ['docs/LOGS_ARCHITECTURE.md'], ownerLane: 'nino-core' }
  ]
};
let passed = 0;
function check(name, fn) { fn(); passed += 1; console.log('ok   ' + name); }
check('directory prefix matches nested files only', () => {
  assert.equal(matchesPath('mim/engine/**', 'mim/engine/63-adapters.js'), true);
  assert.equal(matchesPath('mim/engine/**', 'mim/other/file.js'), false);
});
check('single-segment wildcard matches expected path', () => {
  assert.equal(matchesPath('house/repo-work-council-*.js', 'house/repo-work-council-cli.js'), true);
  assert.equal(matchesPath('house/repo-work-council-*.js', 'house/other.js'), false);
  assert.equal(matchesPath('house/repo-work-council-*.js', 'house/repo-work-council-nested/file.js'), false);
});
check('source-only change identifies missing knowledge update', () => {
  const result = assessKnowledgeImpact({ files: ['mim/engine/63-adapters.js'], map });
  assert.equal(result.status, 'update-required');
  assert.deepEqual(result.impacts[0].expectedKnowledge, ['docs/MULTI_BRAIN_ARCHITECTURE.md']);
});
check('source and related manual changed is acknowledged', () => {
  const result = assessKnowledgeImpact({ files: ['mim/engine/63-adapters.js', 'docs/MULTI_BRAIN_ARCHITECTURE.md'], map });
  assert.equal(result.status, 'knowledge-updated');
  assert.deepEqual(result.impacts[0].changedKnowledge, ['docs/MULTI_BRAIN_ARCHITECTURE.md']);
});
check('LOGS runtime changes identify their authoritative privacy and retention manual', () => {
  const missing = assessKnowledgeImpact({ files: ['js/obs.js'], map });
  assert.equal(missing.status, 'update-required');
  assert.deepEqual(missing.impacts[0].expectedKnowledge, ['docs/LOGS_ARCHITECTURE.md']);
  const updated = assessKnowledgeImpact({ files: ['js/obs.js', 'docs/LOGS_ARCHITECTURE.md'], map });
  assert.equal(updated.status, 'knowledge-updated');
  const nativeMissing = assessKnowledgeImpact({ files: ['android/app/src/main/java/app/nino/core/RingLog.java'], map });
  assert.equal(nativeMissing.status, 'update-required');
  const nativeUpdated = assessKnowledgeImpact({ files: ['android/app/src/main/java/app/nino/core/RingLog.java', 'docs/LOGS_ARCHITECTURE.md'], map });
  assert.equal(nativeUpdated.status, 'knowledge-updated');
});
check('unmapped code change is not presented as globally current', () => {
  const result = assessKnowledgeImpact({ files: ['app.js'], map });
  assert.equal(result.status, 'no-mapped-impact');
  assert.match(result.reason, /not a global freshness guarantee/);
});
check('multiple impacted relationships report missing ones', () => {
  const result = assessKnowledgeImpact({ files: ['mim/engine/x.js', 'tools/ci/pr-freshness.js', 'docs/MULTI_BRAIN_ARCHITECTURE.md'], map });
  assert.equal(result.status, 'update-required');
  assert.equal(result.impacts.length, 2);
});
check('missing, empty, or malformed evidence fails closed', () => {
  assert.equal(assessKnowledgeImpact({ files: [], map }).status, 'unknown');
  assert.equal(assessKnowledgeImpact({ files: [null], map }).status, 'unknown');
  assert.equal(assessKnowledgeImpact({ files: ['a.js'], map: null }).status, 'unknown');
});
check('duplicate and malformed map relationships fail closed', () => {
  assert.equal(assessKnowledgeImpact({ files: ['a.js'], map: { version: 1, entries: [{ id: 'x', sourcePaths: ['a.js'], knowledgePaths: ['a.md'] }, { id: 'x', sourcePaths: ['b.js'], knowledgePaths: ['b.md'] }] } }).status, 'unknown');
  assert.equal(assessKnowledgeImpact({ files: ['a.js'], map: { version: 2, entries: [] } }).status, 'unknown');
});
console.log('Knowledge drift tests: ' + passed + ' passed');
