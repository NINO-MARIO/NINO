'use strict';

// NINO Data Observatory: read-only metadata graph, contract checks and provenance summary.
// No network, writes, third-party packages, or execution of repository-provided commands.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DEFAULT_CONTRACT = 'house/data-observatory.json';
const HASH_LIMIT = 1024 * 1024;

function safePath(value) {
  return typeof value === 'string' && value.length > 0 &&
    !value.includes('\\') && !value.includes('\0') && !value.startsWith('/') &&
    value.split('/').every(part => part && part !== '.' && part !== '..');
}

function resolveInside(root, relative) {
  if (!safePath(relative)) return { ok: false, reason: 'unsafe relative path' };
  const absolute = path.resolve(root, ...relative.split('/'));
  const rel = path.relative(root, absolute);
  if (!rel || rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel)) {
    return { ok: false, reason: 'path escapes repository root' };
  }
  let current = root;
  for (const part of relative.split('/')) {
    current = path.join(current, part);
    try {
      const stat = fs.lstatSync(current);
      if (stat.isSymbolicLink()) return { ok: false, reason: 'symlink path component' };
    } catch (error) {
      if (error.code === 'ENOENT') return { ok: false, missing: true, reason: 'missing path' };
      return { ok: false, reason: error.message };
    }
  }
  try {
    const real = fs.realpathSync(absolute);
    const realRel = path.relative(root, real);
    if (realRel === '..' || realRel.startsWith('..' + path.sep) || path.isAbsolute(realRel)) {
      return { ok: false, reason: 'resolved path escapes repository root' };
    }
    return { ok: true, absolute, stat: fs.statSync(real) };
  } catch (error) {
    return { ok: false, reason: error.message };
  }
}

function stable(value) {
  if (Array.isArray(value)) return '[' + value.map(stable).join(',') + ']';
  if (value && typeof value === 'object') {
    return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + stable(value[key])).join(',') + '}';
  }
  return JSON.stringify(value);
}

function scan(repositoryRoot, options) {
  const opts = options || {};
  const root = fs.realpathSync(repositoryRoot || path.resolve(__dirname, '..'));
  const findings = [];
  const nodes = new Map();
  const edges = [];
  const edgeKeys = new Set();
  const counters = { registries: 0, manifests: 0, manifestReferences: 0, generatedArtifacts: 0,
    admittedScripts: 0, capabilityRecords: 0, workflows: 0 };
  const addFinding = (code, severity, message, pathValue) =>
    findings.push({ code, severity, message, path: pathValue || null });
  function node(relative, kind, authority) {
    if (!safePath(relative)) {
      addFinding('unsafe-path', 'error', 'A repository path is not safe.', String(relative));
      return null;
    }
    if (!nodes.has(relative)) {
      const resolved = resolveInside(root, relative);
      const item = { id: relative, path: relative, kind: kind || 'file',
        authority: authority || 'observed', exists: resolved.ok };
      if (resolved.ok) {
        item.bytes = resolved.stat.isFile() ? resolved.stat.size : null;
        if (['canonical', 'generated', 'source'].includes(authority) && resolved.stat.isFile() && resolved.stat.size <= HASH_LIMIT) {
          item.sha256 = crypto.createHash('sha256').update(fs.readFileSync(resolved.absolute)).digest('hex');
        }
      }
      nodes.set(relative, item);
    } else {
      const item = nodes.get(relative);
      if (kind && item.kind === 'file') item.kind = kind;
      if (authority === 'canonical') item.authority = authority;
    }
    return nodes.get(relative);
  }
  function edge(from, to, type) {
    if (!safePath(from) || !safePath(to)) return;
    const key = from + '|' + type + '|' + to;
    if (!edgeKeys.has(key)) {
      edgeKeys.add(key);
      edges.push({ from, to, type });
    }
  }
  function readText(relative, severity) {
    const resolved = resolveInside(root, relative);
    if (!resolved.ok) {
      addFinding('required-source-missing', severity || 'error',
        relative + ': ' + resolved.reason, relative);
      return null;
    }
    if (!resolved.stat.isFile()) {
      addFinding('source-not-file', severity || 'error', relative + ' is not a regular file.', relative);
      return null;
    }
    node(relative, 'registry', 'canonical');
    return fs.readFileSync(resolved.absolute, 'utf8');
  }
  function readJson(relative) {
    const source = readText(relative, 'error');
    if (source === null) return null;
    try { return JSON.parse(source); }
    catch (error) {
      addFinding('invalid-json', 'error', relative + ': ' + error.message, relative);
      return null;
    }
  }
  function checkReference(relative, source, severity) {
    counters.manifestReferences++;
    const target = node(relative, 'asset', 'referenced');
    if (!target || !target.exists) {
      addFinding('manifest-path-missing', severity || 'error',
        source + ' references a missing or unsafe path: ' + relative, source);
      return false;
    }
    edge(source, relative, 'references');
    return true;
  }

  const contract = readJson(opts.contractPath || DEFAULT_CONTRACT);
  if (!contract || contract.schema_version !== 1 ||
      contract.kind !== 'nino-data-observatory-contract' ||
      !Array.isArray(contract.sources) || !Array.isArray(contract.manifests) ||
      !Array.isArray(contract.generated)) {
    addFinding('contract-invalid', 'error', 'Data Observatory contract schema is invalid.',
      opts.contractPath || DEFAULT_CONTRACT);
  }

  const sourceData = {};
  if (contract && Array.isArray(contract.sources)) {
    for (const source of contract.sources) {
      if (!source || typeof source.id !== 'string' || !safePath(source.path) ||
          sourceData[source.id] !== undefined) {
        addFinding('source-contract-invalid', 'error', 'Invalid or duplicate registry declaration.');
        continue;
      }
      const value = readJson(source.path);
      sourceData[source.id] = value;
      counters.registries++;
      if (value !== null) {
        node(source.path, 'registry', 'canonical');
        if (source.authority === 'canonical') node(source.path, 'registry', 'canonical');
      }
    }
  }

  const roles = sourceData.file_roles;
  if (roles && (typeof roles !== 'object' || Array.isArray(roles))) {
    addFinding('file-roles-invalid', 'error', 'File-role registry must be a JSON object.', 'tools/file-roles.json');
  } else if (roles) {
    for (const relative of Object.keys(roles)) {
      if (relative.endsWith('/')) continue;
      if (!safePath(relative)) addFinding('role-path-unsafe', 'error', 'Unsafe file-role path.', relative);
      else {
        node(relative, 'asset', 'role-indexed');
        edge('tools/file-roles.json', relative, 'describes');
      }
    }
  }

  const guardrails = sourceData.file_guardrails;
  if (guardrails && typeof guardrails === 'object') {
    for (const field of ['critical_paths', 'generated_paths', 'immutable_paths', 'protected_paths']) {
      const list = guardrails[field];
      if (list === undefined) continue;
      if (!Array.isArray(list)) {
        addFinding('guardrail-list-invalid', 'error', 'Guardrail field must be an array: ' + field,
          'tools/file-guardrails.json');
        continue;
      }
      for (const relative of list) {
        if (typeof relative !== 'string' || !safePath(relative.replace(/\/$/, ''))) {
          addFinding('guardrail-path-unsafe', 'error', 'Unsafe guardrail path.', String(relative));
          continue;
        }
        const clean = relative.replace(/\/$/, '');
        const found = node(clean, field === 'generated_paths' ? 'generated-artifact' : 'guardrail-target',
          field === 'immutable_paths' ? 'immutable-policy' : 'guardrail');
        if (!found || !found.exists) {
          addFinding('guardrail-target-missing', 'warning',
            field + ' points to a missing path: ' + clean, clean);
        }
        edge('tools/file-guardrails.json', clean, field.replace(/_paths$/, ''));
      }
    }
  }

  if (contract && Array.isArray(contract.manifests)) {
    const manifestSeen = new Map();
    for (const manifest of contract.manifests) {
      if (!manifest || !safePath(manifest.path) ||
          !['paths', 'files'].includes(manifest.format)) {
        addFinding('manifest-contract-invalid', 'error', 'Invalid manifest declaration.');
        continue;
      }
      const data = readJson(manifest.path);
      counters.manifests++;
      if (data === null) continue;
      let refs;
      if (manifest.format === 'paths') {
        refs = Array.isArray(data) ? data : null;
      } else {
        refs = data && Array.isArray(data.files) ? data.files.map(item => item && item.path) : null;
      }
      if (!refs) {
        addFinding('manifest-schema-invalid', 'error',
          manifest.path + ' does not match its declared format.', manifest.path);
        continue;
      }
      const seenReferences = new Set();
      for (const relative of refs) {
        if (typeof relative !== 'string' || !safePath(relative)) {
          addFinding('manifest-reference-invalid', 'error',
            manifest.path + ' contains an unsafe or malformed path.', manifest.path);
          continue;
        }
        if (seenReferences.has(relative)) {
          addFinding('manifest-reference-duplicate', 'warning',
            manifest.path + ' repeats the same reference: ' + relative, manifest.path);
        }
        seenReferences.add(relative);
        checkReference(relative, manifest.path, 'error');
      }
    }
  }

  if (contract && Array.isArray(contract.generated)) {
    const generatedOutputs = new Set();
    for (const artifact of contract.generated) {
      if (!artifact || !safePath(artifact.path) || !safePath(artifact.generator)) {
        addFinding('generated-contract-invalid', 'error', 'Invalid generated-artifact declaration.');
        continue;
      }
      counters.generatedArtifacts++;
      if (generatedOutputs.has(artifact.path)) {
        addFinding('generated-output-duplicate', 'error',
          'More than one contract entry declares the same generated output: ' + artifact.path,
          artifact.path);
      }
      generatedOutputs.add(artifact.path);
      if (artifact.path === artifact.generator) {
        addFinding('generated-self-cycle', 'error',
          'A generated artifact cannot be its own generator: ' + artifact.path, artifact.path);
      }
      const output = node(artifact.path, 'generated-artifact', 'generated');
      const generator = node(artifact.generator, 'generator', 'source');
      if (!output || !output.exists) addFinding('generated-output-missing', 'error',
        'Generated output is missing: ' + artifact.path, artifact.path);
      if (!generator || !generator.exists) addFinding('generator-missing', 'error',
        'Declared generator is missing: ' + artifact.generator, artifact.generator);
      edge(artifact.generator, artifact.path, 'generates');
    }
  }

  const admission = sourceData.script_admission;
  if (admission && Array.isArray(admission.entries)) {
    const seen = new Set();
    for (const entry of admission.entries) {
      if (!entry || !safePath(entry.path) || seen.has(entry.path)) {
        addFinding('admission-entry-invalid', 'error', 'Invalid or duplicate script-admission entry.');
        continue;
      }
      seen.add(entry.path);
      const script = node(entry.path, 'script', 'admitted');
      if (entry.change === 'D') {
        if (script && script.exists) addFinding('retired-script-present', 'warning',
          'A retired script path still exists: ' + entry.path, entry.path);
        continue;
      }
      counters.admittedScripts++;
      if (!script || !script.exists) addFinding('admitted-script-missing', 'warning',
        'An admitted script is missing: ' + entry.path, entry.path);
      if (!Array.isArray(entry.tests)) {
        addFinding('admission-tests-invalid', 'warning',
          'Admission entry has no test-path array: ' + entry.path, entry.path);
        continue;
      }
      for (const testPath of entry.tests) {
        if (!safePath(testPath)) {
          addFinding('admission-test-path-invalid', 'warning',
            'Admission test path is unsafe: ' + entry.path, entry.path);
          continue;
        }
        const test = node(testPath, 'test', 'regression-evidence');
        if (!test || !test.exists) addFinding('admission-test-missing', 'warning',
          'Regression test is missing: ' + testPath, testPath);
        edge(entry.path, testPath, 'tested-by');
      }
    }
  } else if (admission) {
    addFinding('admission-schema-invalid', 'error', 'Script-admission entries are missing.',
      'tools/script-admission.json');
  }

  const capabilityMap = sourceData.capability_map;
  if (capabilityMap && Array.isArray(capabilityMap.capabilities)) {
    const ids = new Set();
    for (const capability of capabilityMap.capabilities) {
      if (!capability || typeof capability.id !== 'string' || ids.has(capability.id)) {
        addFinding('capability-id-invalid', 'error', 'Capability map contains a missing or duplicate ID.',
          'house/pr205-capability-test-map.json');
        continue;
      }
      ids.add(capability.id);
      counters.capabilityRecords++;
      for (const sourcePath of capability.source_paths || []) {
        if (!safePath(sourcePath)) continue;
        const sourceNode = node(sourcePath, 'script', 'capability-source');
        if (!sourceNode || !sourceNode.exists) addFinding('capability-source-missing', 'warning',
          'Capability source path is not present in this tree: ' + sourcePath, sourcePath);
        for (const test of capability.tests || []) {
          if (test && safePath(test.path)) {
            const testNode = node(test.path, 'test', 'regression-evidence');
            if (!testNode || !testNode.exists) addFinding('capability-test-missing', 'warning',
              'Capability regression test is missing: ' + test.path, test.path);
            edge(sourcePath, test.path, 'capability-covered-by');
          }
        }
      }
    }
  } else if (capabilityMap) {
    addFinding('capability-map-invalid', 'error', 'Capability map schema is invalid.',
      'house/pr205-capability-test-map.json');
  }

  const workflowDir = resolveInside(root, '.github/workflows');
  const workflowSources = [];
  if (workflowDir.ok && workflowDir.stat.isDirectory()) {
    for (const name of fs.readdirSync(workflowDir.absolute).filter(name => /\.ya?ml$/i.test(name)).sort()) {
      const relative = '.github/workflows/' + name;
      const file = resolveInside(root, relative);
      if (!file.ok || !file.stat.isFile()) continue;
      workflowSources.push({ path: relative, content: fs.readFileSync(file.absolute, 'utf8') });
      node(relative, 'workflow', 'automation');
      counters.workflows++;
    }
  } else {
    addFinding('workflow-directory-missing', 'warning',
      'Workflow directory is unavailable; test-to-workflow lineage is incomplete.', '.github/workflows');
  }

  for (const [relative, item] of nodes) {
    if (item.kind === 'test') {
      const consumers = workflowSources.filter(workflow => workflow.content.includes(relative));
      for (const workflow of consumers) edge(workflow.path, relative, 'executes');
    }
  }

  // Detect case-fold collisions that behave differently across filesystems.
  const casePaths = new Map();
  for (const relative of nodes.keys()) {
    const folded = relative.toLocaleLowerCase('en-US');
    if (casePaths.has(folded) && casePaths.get(folded) !== relative) {
      addFinding('path-case-collision', 'warning',
        'Repository paths differ only by letter case: ' + casePaths.get(folded) + ' and ' + relative,
        relative);
    } else casePaths.set(folded, relative);
  }

  // A generator lineage cycle is a structural anomaly, not something to repair automatically.
  const generatorEdges = edges.filter(item => item.type === 'generates');
  const adjacency = new Map();
  for (const item of generatorEdges) {
    if (!adjacency.has(item.from)) adjacency.set(item.from, []);
    adjacency.get(item.from).push(item.to);
  }
  const visiting = new Set();
  const visited = new Set();
  const cycleKeys = new Set();
  function visitGenerator(current, trail) {
    if (visiting.has(current)) {
      const start = trail.indexOf(current);
      const cycle = trail.slice(start).concat(current);
      const key = cycle.slice(0, -1).sort().join('|');
      if (!cycleKeys.has(key)) {
        cycleKeys.add(key);
        addFinding('generator-lineage-cycle', 'error',
          'Generated-artifact lineage contains a cycle: ' + cycle.join(' -> '), current);
      }
      return;
    }
    if (visited.has(current)) return;
    visiting.add(current);
    for (const next of (adjacency.get(current) || []).slice().sort()) {
      visitGenerator(next, trail.concat(next));
    }
    visiting.delete(current);
    visited.add(current);
  }
  for (const source of [...adjacency.keys()].sort()) visitGenerator(source, [source]);

  // Large canonical inputs are still scanned, but are deliberately excluded from the inline digest.
  for (const item of nodes.values()) {
    if (['canonical', 'generated', 'source'].includes(item.authority) &&
        item.bytes > HASH_LIMIT && !item.sha256) {
      addFinding('fingerprint-size-limit', 'warning',
        'File exceeds the inline SHA-256 fingerprint limit; existence and size were checked only.',
        item.path);
    }
  }

  const errors = findings.filter(item => item.severity === 'error').length;
  const warnings = findings.filter(item => item.severity === 'warning').length;
  const graph = { nodes: [...nodes.values()].sort((a, b) => a.path.localeCompare(b.path)),
    edges: edges.sort((a, b) => (a.from + a.type + a.to).localeCompare(b.from + b.type + b.to)) };
  const reportCore = { schema_version: 1, source_commit: /^[a-f0-9]{40}$/i.test(process.env.GITHUB_SHA || '') ?
    process.env.GITHUB_SHA : null, read_only: true, counters, findings, graph };
  const digest = crypto.createHash('sha256').update(stable(reportCore)).digest('hex');
  return Object.assign({}, reportCore, { digest_sha256: digest,
    anomaly_summary: {
      total: findings.length,
      by_code: findings.reduce((counts, finding) => {
        counts[finding.code] = (counts[finding.code] || 0) + 1;
        return counts;
      }, {}),
      by_severity: { error: errors, warning: warnings },
    },
    summary: { status: errors ? 'fail' : warnings ? 'attention' : 'pass',
      errors, warnings, nodes: graph.nodes.length, edges: graph.edges.length } });
}

function main(argv) {
  const args = argv || process.argv.slice(2);
  const rootIndex = args.indexOf('--root');
  const root = rootIndex >= 0 && args[rootIndex + 1] ?
    path.resolve(args[rootIndex + 1]) : path.resolve(__dirname, '..');
  let report;
  try { report = scan(root); }
  catch (error) {
    report = { summary: { status: 'fail', errors: 1, warnings: 0 },
      findings: [{ code: 'observatory-crash', severity: 'error', message: error.message }] };
  }
  if (args.includes('--json')) process.stdout.write(JSON.stringify(report, null, 2) + '\n');
  else {
    console.log('== NINO Data Observatory ==');
    console.log('Status: ' + report.summary.status + ' | nodes: ' + report.summary.nodes +
      ' | edges: ' + report.summary.edges + ' | errors: ' + report.summary.errors +
      ' | warnings: ' + report.summary.warnings);
    for (const finding of report.findings) {
      console.log(finding.severity.toUpperCase() + ' ' + finding.code + ': ' + finding.message);
    }
    console.log('Evidence digest: ' + report.digest_sha256);
  }
  if (report.summary.errors) process.exitCode = 1;
  return report;
}

module.exports = { safePath, resolveInside, stable, scan, main };
if (require.main === module) main(process.argv.slice(2));
