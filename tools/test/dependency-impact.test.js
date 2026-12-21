'use strict';

const assert = require('assert');
const path = require('path');
const { buildGraph, computeImpact } = require('../gen-codemap');

const graph = {
  nodes: [
    { id: 'file:consumer.js', path: 'consumer.js', type: 'code_file' },
    { id: 'file:middle.js', path: 'middle.js', type: 'code_file' },
    { id: 'file:changed.js', path: 'changed.js', type: 'code_file' },
    { id: 'page:chat.html', path: 'chat.html', type: 'html_entrypoint' },
  ],
  edges: [
    { from: 'file:consumer.js', to: 'file:middle.js', type: 'requires' },
    { from: 'file:middle.js', to: 'file:changed.js', type: 'imports' },
    { from: 'page:chat.html', to: 'file:consumer.js', type: 'loads_script' },
    { from: 'file:changed.js', to: 'file:consumer.js', type: 'loads_before' },
  ],
  limitations: ['static-only'],
};

const impact = computeImpact(graph, ['changed.js', 'missing.js', 'changed.js', '../invalid']);
assert.deepStrictEqual(impact.changed_paths, ['changed.js', 'missing.js']);
assert.deepStrictEqual(impact.mapped_paths, ['changed.js']);
assert.deepStrictEqual(impact.unmapped_paths, ['missing.js']);
assert.deepStrictEqual(impact.affected_consumers.map(x => x.path), ['middle.js', 'consumer.js', 'chat.html']);
assert.deepStrictEqual(impact.affected_consumers.map(x => x.depth), [1, 2, 3]);
assert.strictEqual(impact.confidence, 'partial');
assert.deepStrictEqual(impact.limitations, ['static-only']);

// Load order is not a dependency edge; it must not invent an impact path.
assert(!impact.affected_consumers.some(x => x.via.includes('loads_before')));
assert.throws(() => computeImpact(null, []), /nodes and edges/);

// Verify that the repository graph records real HTML consumers for both app pages.
const root = path.resolve(__dirname, '../..');
const actual = buildGraph(root);
assert(actual.edges.some(e => e.from === 'page:chat.html' && e.to === 'file:js/native-bridge.js' && e.type === 'loads_script'));
assert(actual.edges.some(e => e.from === 'page:index.html' && e.to === 'file:js/boot.js' && e.type === 'loads_script'));
assert(actual.limitations.some(x => /dynamic imports/.test(x)));

console.log('dependency-impact: 12 assertions passed');
