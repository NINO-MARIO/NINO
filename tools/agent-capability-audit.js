'use strict';

const fs = require('node:fs');
const path = require('node:path');

const RAT_STATES = new Set(['unverified', 'suspected', 'confirmed', 'cleared']);
const CASE_STATES = new Set(['not_run', 'passed', 'failed', 'blocked', 'unknown']);

function inside(root, relative) {
  if (typeof relative !== 'string' || !relative || path.isAbsolute(relative)) return false;
  const target = path.resolve(root, relative);
  return target.startsWith(root + path.sep) && target !== root;
}

function safeRegularFile(root, relative) {
  if (!inside(root, relative)) return false;
  const target = path.resolve(root, relative);
  try {
    const stat = fs.lstatSync(target);
    if (!stat.isFile() || stat.isSymbolicLink()) return false;
    const realRoot = fs.realpathSync(root);
    const realTarget = fs.realpathSync(target);
    return realTarget.startsWith(realRoot + path.sep);
  } catch (_) {
    return false;
  }
}

function validSha(value) {
  return typeof value === 'string' && /^[a-f0-9]{40}$/i.test(value);
}

function validTimestamp(value) {
  return typeof value === 'string' && Number.isFinite(Date.parse(value));
}

function readJson(root, relative, errors) {
  const target = path.resolve(root, relative);
  if (!safeRegularFile(root, relative)) {
    errors.push('missing, unsafe, symlinked or external file: ' + relative);
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(target, 'utf8'));
  } catch (error) {
    errors.push('cannot read ' + relative + ': ' + String(error.message || error));
    return null;
  }
}

function audit(options = {}) {
  const root = path.resolve(options.root || path.join(__dirname, '..'));
  const errors = [];
  const threats = readJson(root, 'house/security-threats.json', errors);
  const casesDoc = readJson(root, 'house/regression-cases.json', errors);
  const sourcesDoc = readJson(root, 'house/evidence/source-index.json', errors);
  const validation = readJson(root, 'house/evidence/validation.json', errors);
  if (errors.length) return { ok: false, errors, summary: null };

  const agents = threats && threats.agent_capability_inventory;
  const cases = casesDoc && casesDoc.cases;
  const sources = sourcesDoc && sourcesDoc.sources;
  if (!Array.isArray(agents) || !agents.length) errors.push('agent_capability_inventory must be a non-empty array');
  if (!Array.isArray(cases) || !cases.length) errors.push('regression cases must be a non-empty array');
  if (!Array.isArray(sources) || !sources.length) errors.push('evidence source index must be a non-empty array');

  const seenAgents = new Set();
  const confirmedAgents = new Set();
  for (const agent of Array.isArray(agents) ? agents : []) {
    if (!agent || typeof agent.agent_id !== 'string' || !agent.agent_id.trim()) {
      errors.push('agent record has no stable agent_id');
      continue;
    }
    if (seenAgents.has(agent.agent_id)) errors.push('duplicate agent_id: ' + agent.agent_id);
    seenAgents.add(agent.agent_id);
    for (const field of ['capabilities', 'tools', 'controls', 'known_limits']) {
      if (!Array.isArray(agent[field]) || !agent[field].length) {
        errors.push(agent.agent_id + ' is missing a non-empty ' + field + ' list');
      }
    }
    if (typeof agent.network !== 'string' || !agent.network.trim()) errors.push(agent.agent_id + ' is missing network scope');
    if (typeof agent.writes !== 'string' || !agent.writes.trim()) errors.push(agent.agent_id + ' is missing write scope');
    if (!RAT_STATES.has(agent.rat_state)) errors.push(agent.agent_id + ' has an invalid rat_state');
    if (agent.rat_state === 'suspected' &&
        (!Array.isArray(agent.evidence) || !agent.evidence.length || !validTimestamp(agent.observed_at))) {
      errors.push(agent.agent_id + ' cannot be suspected without observed evidence and observed_at');
    }
    if (agent.rat_state === 'confirmed') {
      if (!Array.isArray(agent.evidence) || !agent.evidence.length || !validTimestamp(agent.reproduced_at) || !validSha(agent.tested_sha)) {
        errors.push(agent.agent_id + ' cannot be confirmed without evidence, reproduced_at and tested_sha');
      } else confirmedAgents.add(agent.agent_id);
    }
    if (agent.rat_state === 'cleared' &&
        (!Array.isArray(agent.clearance_evidence) || !agent.clearance_evidence.length ||
         !validTimestamp(agent.cleared_at) || !validSha(agent.tested_sha))) {
      errors.push(agent.agent_id + ' cannot be cleared without clearance_evidence, cleared_at and tested_sha');
    }

    const components = String(agent.component || '').split(';').map(x => x.trim()).filter(Boolean);
    if (!components.length) errors.push(agent.agent_id + ' has no component source path');
    for (const component of components) {
      if (!safeRegularFile(root, component)) {
        errors.push(agent.agent_id + ' references a missing/unsafe component: ' + component);
      }
      const indexed = (Array.isArray(sources) ? sources : []).some(source =>
        typeof source.path === 'string' &&
        source.path.split(';').map(x => x.trim()).includes(component)
      );
      if (!indexed) errors.push(agent.agent_id + ' component is absent from evidence/source-index.json: ' + component);
    }

    const linkedCases = (Array.isArray(cases) ? cases : []).filter(testCase => testCase && testCase.target === agent.agent_id);
    if (!linkedCases.length) errors.push(agent.agent_id + ' has no targeted regression case');
    if (agent.rat_state === 'confirmed' &&
        !linkedCases.some(testCase => testCase.status === 'passed' &&
          testCase.tested_sha === agent.tested_sha && testCase.evidence_ref)) {
      errors.push(agent.agent_id + ' cannot be confirmed without a matching passed regression case on the same SHA');
    }
    if (agent.rat_state === 'cleared' &&
        !linkedCases.some(testCase => testCase.status === 'passed' &&
          testCase.tested_sha === agent.tested_sha && testCase.evidence_ref)) {
      errors.push(agent.agent_id + ' cannot be cleared without a matching passed regression case on the same SHA');
    }
  }

  const caseIds = new Set();
  for (const testCase of Array.isArray(cases) ? cases : []) {
    if (!testCase || typeof testCase.id !== 'string' || !testCase.id.trim()) {
      errors.push('regression case has no stable id');
      continue;
    }
    if (caseIds.has(testCase.id)) errors.push('duplicate regression case id: ' + testCase.id);
    caseIds.add(testCase.id);
    if (!CASE_STATES.has(testCase.status)) errors.push(testCase.id + ' has an invalid status');
    if (typeof testCase.target !== 'string' || !testCase.target.trim()) errors.push(testCase.id + ' has no target');
    if (!Array.isArray(testCase.test_paths) || !testCase.test_paths.length) {
      errors.push(testCase.id + ' has no executable test_paths');
      continue;
    }
    for (const testPath of testCase.test_paths) {
      if (!safeRegularFile(root, testPath)) {
        errors.push(testCase.id + ' references a missing/unsafe test path: ' + testPath);
      }
    }
    if (testCase.status === 'passed' && (!validSha(testCase.tested_sha) || typeof testCase.evidence_ref !== 'string' || !testCase.evidence_ref.trim())) {
      errors.push(testCase.id + ' cannot be passed without tested_sha and evidence_ref');
    }
  }

  const summary = validation && validation.summary;
  if (!summary) errors.push('validation summary is missing');
  else {
    if (summary.agent_components_in_inventory !== agents.length) errors.push('validation agent inventory count does not match the source inventory');
    if (summary.regression_cases !== cases.length) errors.push('validation regression-case count does not match the case ledger');
    if (summary.source_records !== sources.length) errors.push('validation source-record count does not match the evidence source index');
    if (summary.confirmed_malicious_agents !== confirmedAgents.size) errors.push('confirmed malicious-agent count has no matching evidence-qualified agent records');
  }

  const result = {
    ok: errors.length === 0,
    errors,
    summary: {
      agent_components: Array.isArray(agents) ? agents.length : 0,
      targeted_agents: seenAgents.size,
      regression_cases: Array.isArray(cases) ? cases.length : 0,
      cases_with_executable_tests: Array.isArray(cases) ? cases.filter(x => Array.isArray(x.test_paths) && x.test_paths.length).length : 0,
      evidence_sources: Array.isArray(sources) ? sources.length : 0,
      confirmed_agents_with_evidence: confirmedAgents.size,
      live_inventory: summary && summary.live_agent_inventory || 'unknown',
    },
  };
  return result;
}

if (require.main === module) {
  const result = audit();
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  if (!result.ok) process.exitCode = 1;
}

module.exports = { audit };
