'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const shards = require('../registry-shards.js');
const codemap = require('../gen-codemap.js');


function makeTempRepo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nino-shards-'));
  fs.mkdirSync(path.join(dir, 'tools'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'tools', 'file-roles.json'), JSON.stringify({
    'README.md': 'root readme',
  }, null, 2));
  fs.writeFileSync(path.join(dir, 'tools', 'script-admission.json'), JSON.stringify({
    schema_version: 1,
    policy_base_ref: 'main',
    entries: [
      {
        path: 'tools/check.js',
        change: 'M',
        purpose: 'Static repository check gate.',
        rationale: 'Keep baseline validation working across all pull requests.',
        reuse_check: 'Existing static check gate.',
        tests: ['tools/check.js'],
      },
    ],
  }, null, 2));
  return dir;
}

// 1. Base-only mode (no .d/ directories) behaves identically.
{
  const dir = makeTempRepo();
  const baseRoles = shards.loadFileRoles(dir);
  assert.strictEqual(Object.getPrototypeOf(baseRoles), null);
  assert.deepStrictEqual({ ...baseRoles }, { 'README.md': 'root readme' });
  const ad = shards.loadScriptAdmissions(dir);
  assert.strictEqual(ad.schema_version, 1);
  assert.strictEqual(ad.policy_base_ref, 'main');
  assert.strictEqual(ad.entries.length, 1);
  fs.rmSync(dir, { recursive: true, force: true });
}

// 2. Multiple shards merge cleanly in sorted order; non-json files ignored.
{
  const dir = makeTempRepo();
  fs.mkdirSync(path.join(dir, 'tools', 'file-roles.d'));
  fs.writeFileSync(path.join(dir, 'tools', 'file-roles.d', 'README.md'), 'ignore me');
  fs.writeFileSync(path.join(dir, 'tools', 'file-roles.d', 'pr-b.json'), JSON.stringify({ 'b.js': 'feature B' }));
  fs.writeFileSync(path.join(dir, 'tools', 'file-roles.d', '..leading.json'), JSON.stringify(JSON.parse(
    '{"..leading.js":"valid filename beginning with two dots","__proto__":"prototype-safe role","constructor":"constructor-safe role"}'
  )));
  fs.writeFileSync(path.join(dir, 'tools', 'file-roles.d', 'pr-a.json'), JSON.stringify({ 'a.js': 'feature A' }));
  const roles = shards.loadFileRoles(dir);
  assert.deepStrictEqual(Object.keys(roles), ['README.md', '..leading.js', '__proto__', 'constructor', 'a.js', 'b.js']);
  assert.strictEqual(Object.getPrototypeOf(roles), null);
  assert.strictEqual(roles['__proto__'], 'prototype-safe role');
  assert.strictEqual(roles.constructor, 'constructor-safe role');

  fs.mkdirSync(path.join(dir, 'tools', 'script-admission.d'));
  fs.writeFileSync(path.join(dir, 'tools', 'script-admission.d', 'README.md'), 'ignore me');
  fs.writeFileSync(path.join(dir, 'tools', 'script-admission.d', 'pr-a.json'), JSON.stringify({
    schema_version: 1,
    policy_base_ref: 'main',
    entries: [{ path: 'a.js', change: 'A' }],
  }));
  fs.writeFileSync(path.join(dir, 'tools', 'script-admission.d', 'pr-b.json'), JSON.stringify({
    schema_version: 1,
    policy_base_ref: 'main',
    entries: [{ path: 'b.js', change: 'A' }],
  }));
  const ad = shards.loadScriptAdmissions(dir);
  assert.deepStrictEqual(ad.entries.map(e => e.path), ['tools/check.js', 'a.js', 'b.js']);
  fs.rmSync(dir, { recursive: true, force: true });
}

// 3. Fail closed on duplicate keys/paths, unsafe paths, bad schemas, mismatched baselines, and empty descriptions.
{
  const dir = makeTempRepo();
  fs.mkdirSync(path.join(dir, 'tools', 'file-roles.d'));
  fs.writeFileSync(path.join(dir, 'tools', 'file-roles.d', 'dup-base.json'), JSON.stringify({ 'README.md': 'override attempt' }));
  assert.throws(() => shards.loadFileRoles(dir), /duplicate file-role key/);

  fs.unlinkSync(path.join(dir, 'tools', 'file-roles.d', 'dup-base.json'));
  fs.writeFileSync(path.join(dir, 'tools', 'file-roles.d', 'one.json'), JSON.stringify({ 'x.js': 'first' }));
  fs.writeFileSync(path.join(dir, 'tools', 'file-roles.d', 'two.json'), JSON.stringify({ 'x.js': 'second' }));
  assert.throws(() => shards.loadFileRoles(dir), /duplicate file-role key/);

  fs.unlinkSync(path.join(dir, 'tools', 'file-roles.d', 'two.json'));
  fs.writeFileSync(path.join(dir, 'tools', 'file-roles.d', 'empty.json'), JSON.stringify({ 'y.js': '   ' }));
  assert.throws(() => shards.loadFileRoles(dir), /non-empty string/);

  fs.unlinkSync(path.join(dir, 'tools', 'file-roles.d', 'empty.json'));
  fs.writeFileSync(path.join(dir, 'tools', 'file-roles.json'), JSON.stringify({ 'README.md': '   ' }));
  assert.throws(() => shards.loadFileRoles(dir), /non-empty string/);
  fs.writeFileSync(path.join(dir, 'tools', 'file-roles.json'), JSON.stringify({ 'README.md': 'root readme' }));

  fs.writeFileSync(path.join(dir, 'tools', 'file-roles.d', 'unsafe-path.json'), JSON.stringify({ '../escape.js': 'unsafe path' }));
  assert.throws(() => shards.loadFileRoles(dir), /unsafe file-role path/);
  fs.unlinkSync(path.join(dir, 'tools', 'file-roles.d', 'unsafe-path.json'));

  const baseAdmissionPath = path.join(dir, 'tools', 'script-admission.json');
  const validAdmission = JSON.parse(fs.readFileSync(baseAdmissionPath, 'utf8'));
  validAdmission.entries[0].path = '../escape.js';
  fs.writeFileSync(baseAdmissionPath, JSON.stringify(validAdmission));
  assert.throws(() => shards.loadScriptAdmissions(dir), /unsafe entry path/);
  validAdmission.entries[0].path = 'tools/check.js';
  fs.writeFileSync(baseAdmissionPath, JSON.stringify(validAdmission));

  fs.mkdirSync(path.join(dir, 'tools', 'script-admission.d'));
  fs.writeFileSync(path.join(dir, 'tools', 'script-admission.d', 'unsafe.json'), JSON.stringify({
    schema_version: 1,
    policy_base_ref: 'main',
    entries: [{ path: '../escape.js', change: 'A' }],
  }));
  assert.throws(() => shards.loadScriptAdmissions(dir), /unsafe entry path/);
  fs.unlinkSync(path.join(dir, 'tools', 'script-admission.d', 'unsafe.json'));
  fs.writeFileSync(path.join(dir, 'tools', 'script-admission.d', 'dup.json'), JSON.stringify({
    schema_version: 1,
    policy_base_ref: 'main',
    entries: [{ path: 'tools/check.js', change: 'M' }],
  }));
  assert.throws(() => shards.loadScriptAdmissions(dir), /duplicate admission path/);

  fs.unlinkSync(path.join(dir, 'tools', 'script-admission.d', 'dup.json'));
  fs.writeFileSync(path.join(dir, 'tools', 'script-admission.d', 'bad-base.json'), JSON.stringify({
    schema_version: 1,
    policy_base_ref: 'retired-feature',
    entries: [],
  }));
  assert.throws(() => shards.loadScriptAdmissions(dir), /policy_base_ref/);

  fs.unlinkSync(path.join(dir, 'tools', 'script-admission.d', 'bad-base.json'));
  fs.writeFileSync(path.join(dir, 'tools', 'script-admission.d', 'bad-ver.json'), JSON.stringify({
    schema_version: 2,
    entries: [],
  }));
  assert.throws(() => shards.loadScriptAdmissions(dir), /schema_version:1/);
  fs.rmSync(dir, { recursive: true, force: true });
}

// 4. Fail closed on symlinks inside shard directories or symlinked shard directory.
{
  const dir = makeTempRepo();
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'nino-outside-'));
  const target = path.join(outside, 'evil.json');
  fs.writeFileSync(target, JSON.stringify({ 'evil.js': 'escaped' }));
  fs.mkdirSync(path.join(dir, 'tools', 'file-roles.d'));
  fs.symlinkSync(target, path.join(dir, 'tools', 'file-roles.d', 'link.json'));
  assert.throws(() => shards.loadFileRoles(dir), /symlink disallowed/);
  fs.rmSync(dir, { recursive: true, force: true });

  const dirSymlink = makeTempRepo();
  fs.symlinkSync(outside, path.join(dirSymlink, 'tools', 'file-roles.d'), 'dir');
  assert.throws(() => shards.loadFileRoles(dirSymlink), /shard directory must be a real non-symlink directory/);
  fs.rmSync(dirSymlink, { recursive: true, force: true });

  const baseSymlink = makeTempRepo();
  fs.unlinkSync(path.join(baseSymlink, 'tools', 'file-roles.json'));
  fs.symlinkSync(target, path.join(baseSymlink, 'tools', 'file-roles.json'));
  assert.throws(() => shards.loadFileRoles(baseSymlink), /expected regular non-symlink file/);
  fs.rmSync(baseSymlink, { recursive: true, force: true });
  fs.rmSync(outside, { recursive: true, force: true });
}

// 5. Real repository compatibility check.
{
  const repoRoot = path.resolve(__dirname, '../..');
  const roles = shards.loadFileRoles(repoRoot);
  assert.ok(typeof roles['README.md'] === 'string');
  const ad = shards.loadScriptAdmissions(repoRoot);
  assert.strictEqual(ad.schema_version, 1);
  assert.strictEqual(ad.policy_base_ref, 'main');
  assert.ok(ad.entries.length > 0);
}

// 6. CODEMAP and source graph consume the same merged, symlink-safe role registry.
{
  const dir = makeTempRepo();
  fs.mkdirSync(path.join(dir, 'tools', 'file-roles.d'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'js'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'mim'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'house'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'android', 'app', 'src', 'main', 'java'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'skills'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'tools', 'file-roles.d', 'codemap.json'), JSON.stringify({
    'js/sharded.js': 'role from a file-role shard',
  }));
  fs.writeFileSync(path.join(dir, 'tools', 'lanes.json'), JSON.stringify({ lanes: {} }));
  fs.writeFileSync(path.join(dir, 'skills', 'manifest.json'), JSON.stringify([]));
  fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><script src="js/sharded.js"></script>');
  fs.writeFileSync(path.join(dir, 'js', 'sharded.js'), 'const shardedRoleFixture = true;\\n');
  const markdown = codemap.build(dir);
  assert.ok(markdown.includes('| `js/sharded.js` | role from a file-role shard |'),
    'CODEMAP must resolve roles from sharded registries');
  const graph = codemap.buildGraph(dir);
  const node = graph.nodes.find(item => item.path === 'js/sharded.js');
  assert.ok(node, 'source graph must include the fixture JavaScript file');
  assert.strictEqual(node.role, 'role from a file-role shard',
    'source graph must resolve roles from sharded registries');
  fs.rmSync(dir, { recursive: true, force: true });
}

console.log('PASS registry-shards regression suite (6 groups)');
