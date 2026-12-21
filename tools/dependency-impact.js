#!/usr/bin/env node
'use strict';

const path = require('path');
const { spawnSync } = require('child_process');
const { buildGraph, computeImpact } = require('./gen-codemap');
const { classifyChange } = require('./admission-policy');

const DOC_ONLY = /^(?:docs\/.*|[^/]+\.md|README(?:\.[^/]*)?)$/i;
const GENERATED = new Set([
  'NOW.md',
  'home.json',
  'skills/manifest.json',
  'ai/manifest.json',
  'games/outlaw/offline-files.json',
  'games/168ro/offline-files.json',
  'games/zombie-warehouse/offline-files.json',
  'house/state.json',
]);

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i];
    if (!['--root', '--base', '--head'].includes(key) || !argv[i + 1]) {
      throw new Error('usage: node tools/dependency-impact.js --root DIR --base SHA --head SHA');
    }
    out[key.slice(2)] = argv[++i];
  }
  for (const key of ['root', 'base', 'head']) {
    if (!out[key]) throw new Error('missing --' + key);
  }
  if (!/^[a-f0-9]{40,64}$/i.test(out.base) || !/^[a-f0-9]{40,64}$/i.test(out.head)) {
    throw new Error('--base and --head must be full Git SHAs');
  }
  return out;
}

function changedFiles(root, base, head) {
  const result = spawnSync('git', ['diff', '--name-only', '--no-renames', base + '...' + head], {
    cwd: root, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error((result.stderr || 'git diff failed').trim());
  return [...new Set(result.stdout.split(/\r?\n/).filter(Boolean))].sort();
}

function main(argv) {
  const args = parseArgs(argv);
  const root = path.resolve(args.root);
  const changed = changedFiles(root, args.base, args.head);
  const generated = changed.filter(file => GENERATED.has(file));
  const analyzed = changed.filter(file => !GENERATED.has(file));
  const graph = buildGraph(root);
  const impact = computeImpact(graph, analyzed);
  const tier = analyzed.length ? classifyChange(analyzed) : { level: 'generated-only', requiredGates: [] };
  const unknownSourcePaths = impact.unmapped_paths.filter(file => !DOC_ONLY.test(file));
  const result = {
    schema_version: 1,
    policy: 'nino-static-dependency-impact-v1',
    base_sha: args.base,
    head_sha: args.head,
    changed_paths: changed,
    generated_metadata_paths: generated,
    tier: tier.level,
    required_gates: tier.requiredGates,
    mapped_paths: impact.mapped_paths,
    unmapped_paths: impact.unmapped_paths,
    unknown_source_paths: unknownSourcePaths,
    affected_consumers: impact.affected_consumers,
    graph_edge_count: impact.graph_edge_count,
    confidence: impact.confidence,
    limitations: impact.limitations,
  };
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  return 0;
}

if (require.main === module) {
  try { process.exitCode = main(process.argv.slice(2)); }
  catch (error) {
    console.error('dependency-impact: ' + (error && error.message ? error.message : String(error)));
    process.exitCode = 1;
  }
}

module.exports = { parseArgs, changedFiles, main, GENERATED };
