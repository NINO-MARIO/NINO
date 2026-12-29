// NINO | Historical system registry archive integrity tests
'use strict';
const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const readJson = p => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const registry = readJson('house/NINO_SYSTEM_REGISTRY.json');
const baseline = readJson('tools/baselines/pr205-tree.json');
const capabilityMap = readJson('house/pr205-capability-test-map.json');
const skillManifest = readJson('skills/manifest.json');
const gitBlobSha = p => {
  const bytes = fs.readFileSync(path.join(ROOT, p));
  return crypto.createHash('sha1').update(Buffer.concat([Buffer.from('blob ' + bytes.length), Buffer.from([0]), bytes])).digest('hex');
};

assert.strictEqual(registry.kind, 'nino-historical-system-registry-archive');
assert.strictEqual(registry.status, 'archive-only');
assert.strictEqual(registry.operational_policy.base_ref, 'main');
assert.strictEqual(registry.operational_policy.historical_ancestor_authoritative, false);
assert.strictEqual(registry.operational_policy.stale_historical_snapshot_blocks_merge, false);
assert.strictEqual(registry.snapshot.ancestor_merge_commit, 'f562900cbbc67c802f9220d23c72e933d97a62ba');
assert.strictEqual(registry.snapshot.ancestor_tree_sha, baseline.ancestor.tree_sha);
assert.strictEqual(registry.snapshot.ancestor_file_count, baseline.file_count);
assert.strictEqual(registry.files.length, baseline.files.length);
assert.strictEqual(registry.snapshot.main_delta_path_count, 448);
assert.strictEqual(registry.main_delta.length, 448);
assert.strictEqual(registry.snapshot.current_main_commit, '0856f585e49a36917e1ba92c633a76fbe981bfb4');
assert.strictEqual(registry.snapshot.main_delta_added_count, 309);
assert.strictEqual(registry.snapshot.main_delta_modified_count, 135);
assert.strictEqual(registry.snapshot.main_delta_deleted_count, 4);
assert.strictEqual(registry.preservation.archive_ref, 'archive/pr205-immutable-ancestor');
assert.ok(registry.preservation.private_mim_memory.includes('Never commit'));

const byPath = new Map(registry.files.map(f => [f.path, f]));
assert.strictEqual(byPath.size, baseline.files.length, 'ancestor paths must be unique');
for (const original of baseline.files) {
  const actual = byPath.get(original.path);
  assert.ok(actual, 'missing ancestral path: ' + original.path);
  assert.strictEqual(actual.mode, original.mode, original.path + ' mode changed in registry');
  assert.strictEqual(actual.size_bytes, original.size, original.path + ' size changed in registry');
  assert.strictEqual(actual.ancestor_blob_sha, original.sha, original.path + ' blob provenance changed');
  assert.ok(['unchanged', 'modified', 'deleted'].includes(actual.current_main_status));
  if (actual.current_main_status === 'deleted') assert.strictEqual(actual.current_main_blob_sha, null);
  else {
    assert.ok(/^[a-f0-9]{40}$/.test(actual.current_main_blob_sha));
    if (actual.current_main_status === 'unchanged') assert.strictEqual(actual.current_main_blob_sha, original.sha);
  }
}

const deltaByPath = new Map(registry.main_delta.map(x => [x.path, x]));
assert.strictEqual(deltaByPath.size, registry.main_delta.length, 'main delta paths must be unique');
for (const d of registry.main_delta) {
  assert.ok(['added', 'modified', 'deleted'].includes(d.status), d.path + ' has an unsupported delta status');
  const old = byPath.get(d.path);
  if (d.status === 'added') {
    assert.ok(/^[a-f0-9]{40}$/.test(d.current_main_blob_sha), d.path + ' needs a current-main blob SHA');
    assert.strictEqual(old, undefined, d.path + ' is not a true addition');
    assert.strictEqual(d.ancestor_blob_sha, null);
  } else if (d.status === 'modified') {
    assert.ok(/^[a-f0-9]{40}$/.test(d.current_main_blob_sha), d.path + ' needs a current-main blob SHA');
    assert.ok(old, d.path + ' modified path must exist in ancestor inventory');
    assert.strictEqual(old.current_main_status, 'modified');
    assert.strictEqual(old.current_main_blob_sha, d.current_main_blob_sha);
    assert.strictEqual(old.ancestor_blob_sha, d.ancestor_blob_sha);
  } else {
    assert.strictEqual(d.current_main_blob_sha, null);
    assert.ok(old, d.path + ' deleted path must exist in ancestor inventory');
    assert.strictEqual(old.current_main_status, 'deleted');
    assert.strictEqual(old.current_main_blob_sha, null);
    assert.strictEqual(old.ancestor_blob_sha, d.ancestor_blob_sha);
  }
}
for (const f of registry.files) {
  if (f.current_main_status !== 'unchanged') assert.ok(deltaByPath.has(f.path), f.current_main_status + ' file absent from delta: ' + f.path);
}

const historicalMappedCapabilities = capabilityMap.capabilities.filter(c => c.origin !== 'current-main-extension');
assert.strictEqual(registry.capabilities.filter(c => c.evidence_level === 'ancestor-map-direct').length, historicalMappedCapabilities.length);
for (const extension of capabilityMap.capabilities.filter(c => c.origin === 'current-main-extension')) {
  const recorded = registry.capabilities.find(c => c.id === extension.id);
  assert.ok(recorded, 'missing current-main capability registry record: ' + extension.id);
  assert.strictEqual(recorded.evidence_level, extension.evidence_level);
  assert.deepStrictEqual(recorded.source_paths, extension.source_paths);
  assert.deepStrictEqual(recorded.test_paths, extension.tests.map(t => t.path));
}
const expected = {
 'MIM-BRAIN-ROUTER':['mim/engine/64-brain-router.js','mim/tests/brain-router-test.js'],
 'MIM-MODEL-ROOM':['mim/engine/65-model-room.js','mim/tests/model-room-test.js'],
 'MIM-MULTI-BRAIN-PIPELINE':['mim/engine/66-multi-brain-pipeline.js','mim/tests/multi-brain-pipeline-test.js'],
 'MIM-TOOL-BRAIN':['mim/engine/67-tool-brain.js','mim/tests/tool-brain-test.js'],
 'MIM-PRIMARY-FALLBACK':['mim/engine/68-primary-fallback.js','mim/tests/primary-fallback-test.js']
};
for (const [id, paths] of Object.entries(expected)) {
  const c = registry.capabilities.find(x => x.id === id);
  assert.ok(c, 'missing capability ' + id);
  for (const p of paths) assert.ok(fs.existsSync(path.join(ROOT, p)), 'missing source/test ' + p);
}
const chat = fs.readFileSync(path.join(ROOT, 'chat.html'), 'utf8');
const loader = fs.readFileSync(path.join(ROOT, 'mim/tests/loader-order-test.js'), 'utf8');
for (const p of Object.values(expected).map(x => x[0])) {
  assert.ok(chat.includes('./' + p), p + ' must be included in the real chat script list');
  assert.ok(loader.includes(p), p + ' must be covered by loader-order-test');
}
const toolBrain = registry.capabilities.find(x => x.id === 'MIM-TOOL-BRAIN');
assert.ok(toolBrain.limits.some(x => x.includes('executionAuthority=false')));
assert.ok(registry.capabilities.find(x => x.id === 'MIM-PRIMARY-FALLBACK').limits.some(x => x.includes('Unknown or unverified results abstain')));
assert.ok(registry.systems.some(x => x.id === 'skills-library'));
assert.ok(registry.systems.some(x => x.id === 'mim-personal-knowledge'));

const historicalSkillManifest = readJson('tools/baselines/pr205-skill-manifest.json');
assert.strictEqual(historicalSkillManifest.length, registry.skill_inventory.manifest_path_count);
assert.strictEqual(new Set(historicalSkillManifest).size, historicalSkillManifest.length, 'historical manifest paths must be unique');
assert.strictEqual(gitBlobSha('tools/baselines/pr205-skill-manifest.json'), registry.skill_inventory.manifest_blob_sha);
assert.ok(historicalSkillManifest.every(p => skillManifest.includes(p)), 'current manifest must retain every PR205 historical skill path');
assert.strictEqual(new Set(skillManifest).size, skillManifest.length, 'current skill manifest paths must be unique');
assert.strictEqual(registry.skill_inventory.skill_definition_count, 39);
assert.strictEqual(registry.skill_inventory.skills.length, 39);
assert.strictEqual(gitBlobSha('tools/baselines/pr205-root-policy.md'), registry.skill_inventory.root_policy_blob_sha, 'immutable PR205 root-policy provenance must be checked against its preserved fixture, not the evolving live Skill.md');
const manifestSet = new Set(skillManifest);
const liveSystemMap = require('../gen-codemap').buildGraph(ROOT);
const liveSkills = liveSystemMap.nodes.filter(n => n.type === 'skill');
const currentSkillCount = skillManifest.filter(p => p.endsWith('/Skill.md') && p.split('/').length === 5).length;
assert.strictEqual(liveSkills.length, currentSkillCount, 'live System Map must index every current Skill book');
const ninoEntpPath = 'skills/system/repo-self/nino-entp/Skill.md';
assert.ok(liveSkills.some(n => n.id === 'skill:' + ninoEntpPath), 'live System Map must index NINO-ENTP');
assert.ok(liveSystemMap.edges.some(e => e.type === 'routes_to' && e.to === 'skill:' + ninoEntpPath),
  'live System Map must route product strategy tasks to NINO-ENTP');
const skillIds = new Set();
for (const skill of registry.skill_inventory.skills) {
  assert.ok(!skillIds.has(skill.id), 'duplicate skill id: ' + skill.id);
  skillIds.add(skill.id);
  assert.ok(manifestSet.has(skill.path), 'skill is absent from manifest: ' + skill.path);
  // Keep the PR205 ancestor SHA immutable while allowing a candidate branch to record its explicitly reviewed current revision.
  const currentBlobSha = skill.current_blob_sha || skill.blob_sha;
  assert.strictEqual(gitBlobSha(skill.path), currentBlobSha, skill.path + ' current blob SHA mismatch');
  const ancestral = byPath.get(skill.path);
  assert.ok(ancestral, 'skill is absent from PR205 ancestor: ' + skill.path);
  assert.strictEqual(ancestral.ancestor_blob_sha, skill.blob_sha, skill.path + ' ancestor SHA mismatch');
  if (!skill.current_blob_sha) assert.strictEqual(ancestral.current_main_blob_sha, skill.blob_sha, skill.path + ' unexpectedly changed on main snapshot');
}
console.log('Historical system registry archive: ' + registry.files.length + ' preserved files, ' + registry.main_delta.length + ' archived delta paths, and ' + registry.capabilities.length + ' capability records verified; archive has no authority over live main or Merge eligibility.');
