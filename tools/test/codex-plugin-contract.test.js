const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

const marketplace = JSON.parse(read('.agents/plugins/marketplace.json'));
assert.equal(marketplace.name, 'nino-local');

const entry = marketplace.plugins.find((p) => p.name === 'nino');
assert.ok(entry, 'NINO plugin must be discoverable in the local marketplace');
assert.equal(entry.source.source, 'local');
assert.equal(entry.source.path, './plugins/nino');
assert.equal(entry.policy.installation, 'AVAILABLE');

const pluginRoot = path.join(ROOT, entry.source.path);
const manifest = JSON.parse(read('plugins/nino/.codex-plugin/plugin.json'));
assert.equal(manifest.name, 'nino');
assert.equal(manifest.version, '1.0.0');
assert.equal(manifest.skills, './skills/');

const skillPath = 'plugins/nino/skills/nino-repository-engineering/SKILL.md';
const skill = read(skillPath);
const frontmatter = skill.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
assert.ok(frontmatter, 'Codex skill must have YAML frontmatter');
assert.match(frontmatter[1], /(?:^|\n)name:\s*nino-repository-engineering(?:\n|$)/);
assert.match(frontmatter[1], /(?:^|\n)description:\s*Use when working in the NINO-MARIO\/NINO repository/);

for (const required of [
  'AGENTS.md',
  'docs/HUMAN_FOUNDATION_AND_EMPLOYEE_ID_POLICY.md',
  'docs/EMPLOYEE_OPERATING_POLICY.md',
  'docs/AGENT_AND_SKILL_ARCHITECTURE_POLICY.md',
  'docs/MAIN_ANCHORED_CHECKPOINT_POLICY.md',
  'docs/EXTERNAL_INFRASTRUCTURE_BOUNDARY_POLICY.md',
  'skills/_gates.md'
]) {
  assert.ok(fs.existsSync(path.join(ROOT, required)), 'missing canonical NINO source: ' + required);
  assert.ok(skill.includes(required), 'Codex skill must route to ' + required);
}

assert.ok(fs.existsSync(path.join(pluginRoot, 'README.md')));
assert.ok(!fs.existsSync(path.join(pluginRoot, '.mcp.json')), 'plugin must not add an unreviewed MCP server');
assert.ok(!fs.existsSync(path.join(pluginRoot, '.app.json')), 'plugin must not add an unreviewed ChatGPT app connector');
assert.ok(!/sk-[A-Za-z0-9]{12,}/.test(skill + read('plugins/nino/.codex-plugin/plugin.json')));
assert.ok(/skill-only Codex plugin/i.test(read('plugins/nino/README.md')));

console.log('codex-plugin-contract: PASS');
