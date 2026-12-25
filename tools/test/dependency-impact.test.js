'use strict';

const assert = require('assert');
const fs = require('fs');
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

const readRepo = p => fs.readFileSync(path.join(root, p), 'utf8');
const identity = readRepo('docs/PR205_PERMANENT_IDENTITY.md');
const delivery = readRepo('docs/GITHUB_WORKFLOW_DELIVERY_POLICY.md');
const handoff = readRepo('HANDOFF.md');
const rootPolicy = readRepo('Skill.md');
const capabilities = readRepo('house/CAPABILITIES.md');
const continuity = readRepo('house/CHATGPT_CONTINUITY_LOG.md');
const ancestor = 'f562900cbbc67c802f9220d23c72e933d97a62ba';

// Continuity is repository-owned, append-only memory; live GitHub state must still be fetched.
assert(identity.includes(ancestor));
assert(identity.includes('Immutable ancestry is not a rollback target'));
assert(identity.includes('historical provenance'));
assert(identity.includes('current_main_blob_sha'));
assert(handoff.includes('house/CHATGPT_CONTINUITY_LOG.md'));
assert(rootPolicy.includes('เมื่อเริ่มเซสชันใหม่ หรือรับงานที่เกี่ยวกับ CI'));
assert(rootPolicy.includes('house/CAPABILITIES.md หัวข้อ 7'));
assert(handoff.includes('ตรวจสถานะสด'));
assert(handoff.includes('บรรพบุรุษทางประวัติศาสตร์ไม่ใช่เป้าหมาย rollback หรือฐานทำงาน'));
assert(capabilities.includes('house/CHATGPT_CONTINUITY_LOG.md'));
assert(capabilities.includes('Ancestry is not rollback'));
assert(capabilities.includes('ตรวจ `main` SHA'));
assert(continuity.includes('Entry 003'));
assert(continuity.includes('2026-12-21 — Entry 004'));
assert(continuity.includes('Do not reopen, edit, delete, retarget, or rewrite its history'));
assert(delivery.includes('`pull_request`'));
assert(delivery.includes('`synchronize`'));
assert(delivery.includes('exact head SHA'));
assert(delivery.includes('force-push'));
assert(delivery.includes('An independent review is not a universal prerequisite'));
const actual = buildGraph(root);
assert(actual.edges.some(e => e.from === 'page:chat.html' && e.to === 'file:js/native-bridge.js' && e.type === 'loads_script'));
assert(actual.edges.some(e => e.from === 'page:index.html' && e.to === 'file:js/boot.js' && e.type === 'loads_script'));
assert(actual.limitations.some(x => /dynamic imports/.test(x)));

// Git commit discipline and the repository-wide skill/documentation audit are regression-checked.
assert(delivery.includes('## 12. Git commit object and commit discipline'));
assert(delivery.includes('one complete repository tree snapshot'));
assert(delivery.includes('expected old SHA'));
assert(delivery.includes('Never amend, rebase, reset, force-push'));
assert(delivery.includes('normal merge commit is the default integration method'));
assert(identity.includes('## 12. Repository skill and documentation audit'));
assert(identity.includes('39 skill books'));
assert(identity.includes('37 root'));
assert(identity.includes('historical provenance, not the desired current tree'));
assert(identity.includes('No changes were made to the immutable ancestor, its merge commit, or its ancestry.'));
assert(identity.includes('No root `Skill.md`'));
assert(identity.includes('Terminal Agent shell is connected'));
assert(identity.includes('missing admission record for tools/ci-gate.sh'));
assert(handoff.includes('Git commit object/parent/tree'));

console.log('dependency-impact + session-continuity: graph and continuity invariants passed');
