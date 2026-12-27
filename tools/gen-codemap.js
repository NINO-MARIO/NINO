#!/usr/bin/env node
/* แผนที่โค้ดอัตโนมัติ → house/CODEMAP.md
   อ่านจากไฟล์จริงอย่างเดียว: บทบาท (tools/file-roles.json) จำนวนบรรทัด ชื่อระดับบนสุด
   ลำดับ <script> ใน index.html และ op ของสะพาน native (NativeBridge.kt)
   ไม่มีเวลาหรือค่าที่เปลี่ยนตามเครื่อง จึงได้ผลเหมือนเดิมทุกครั้งที่โค้ดเหมือนเดิม
   รัน: node tools/gen-codemap.js            (พิมพ์ออกหน้าจอ)
        node tools/gen-codemap.js --write    (เขียน house/CODEMAP.md)
   ด่าน tools/check.js เทียบไฟล์กับผลนี้ทุกครั้ง จึงต้องสร้างใหม่ทุกครั้งที่โค้ดเปลี่ยน */
'use strict';
const fs = require('fs'), path = require('path');
const registryShards = require('./registry-shards.js');
const ROOT_DEFAULT = path.resolve(__dirname, '..');
const MAX_NAMES = 12;
const JS_RE = /^(?:async\s+)?function\s+([A-Za-z_$][\w$]*)|^(?:var|let|const)\s+([A-Za-z_$][\w$]*)/gm;
const KT_RE = /^ {0,4}(?:(?:private|internal|public|override|suspend|inline)\s+)*(?:fun|class|object)\s+([A-Za-z_]\w*)/gm;

function entries(root, dir) {
  return fs.readdirSync(path.join(root, dir), { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

function kotlinFiles(root, dir, out) {
  for (const e of entries(root, dir)) {
    const rel = dir + '/' + e.name;
    if (e.isDirectory()) kotlinFiles(root, rel, out);
    else if (e.name.endsWith('.kt')) out.push(rel);
  }
  return out;
}

function collect(root) {
  const plain = (dir, keep) => entries(root, dir)
    .filter(e => e.isFile() && keep(e.name))
    .map(e => (dir === '.' ? '' : dir + '/') + e.name);
  return [
    ['หน้าแอป (ระดับบนสุด)', plain('.', n => n.endsWith('.js'))],
    ['js/ (ชั้นแอป)', plain('js', n => n.endsWith('.js'))],
    ['mim/ (มิ้ม ไม่รวมไฟล์น้ำหนัก)', plain('mim', n => n.endsWith('.js') && !/-weights\.js$/.test(n))],
    ['Kotlin (Android)', kotlinFiles(root, 'android/app/src/main/java', [])],
  ];
}

function roleOf(roles, f) {
  if (roles[f]) return roles[f];
  let best = null;
  for (const k of Object.keys(roles)) {
    if (k.endsWith('/') && f.startsWith(k) && (!best || k.length > best.length)) best = k;
  }
  return best ? roles[best] : null;
}

function topNames(src, re) {
  const seen = [];
  const r = new RegExp(re.source, re.flags);
  let m;
  while ((m = r.exec(src))) {
    const n = m[1] || m[2];
    if (n && !seen.includes(n)) seen.push(n);
  }
  const shown = seen.slice(0, MAX_NAMES).join(', ');
  return seen.length > MAX_NAMES ? shown + ' … (+' + (seen.length - MAX_NAMES) + ')' : shown;
}

const cell = s => String(s).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
const countLines = src => (src.length ? src.replace(/\n$/, '').split('\n').length : 0);


function walkCodeFiles(root, dirs) {
  const out = [];
  function walk(dir) {
    if (!fs.existsSync(path.join(root, dir))) return;
    for (const e of entries(root, dir)) {
      const rel = dir === '.' ? e.name : dir + '/' + e.name;
      if (e.isDirectory()) {
        // Exclude generated, dependency, and VCS trees at every depth, including the root.
        if (!/^(\.git|node_modules|build|\.gradle|\.idea)$/.test(e.name)) walk(rel);
      } else if (/\.(?:js|mjs|cjs|kt)$/.test(e.name)) out.push(rel);
    }
  }
  for (const dir of dirs) walk(dir);
  return [...new Set(out)].sort();
}

function globMatch(pattern, file) {
  let source = '';
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i];
    if (ch === '*' && pattern[i + 1] === '*') { source += '.*'; i++; }
    else if (ch === '*') source += '[^/]*';
    else source += ch.replace(/[|\\{}()[\]^$+?.]/g, '\\$&');
  }
  return new RegExp('^' + source + '$').test(file);
}

function laneFor(lanes, file) {
  const found = [];
  for (const [name, lane] of Object.entries(lanes || {})) {
    if (!lane || !Array.isArray(lane.paths)) continue;
    if (lane.paths.some(pattern => globMatch(pattern, file))) found.push({ name, owner: lane.owner || null });
  }
  found.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
  return found;
}

function buildGraph(root) {
  const roles = registryShards.loadFileRoles(root);
  const laneDoc = JSON.parse(fs.readFileSync(path.join(root, 'tools/lanes.json'), 'utf8'));
  const lanes = laneDoc.lanes || laneDoc;
  const skillPaths = JSON.parse(fs.readFileSync(path.join(root, 'skills/manifest.json'), 'utf8'));
  if (!Array.isArray(skillPaths)) throw new Error('skills/manifest.json must be an array');

  const nodes = [], edges = [];
  const addNode = node => { nodes.push(node); };
  const addEdge = (from, to, type, evidence) => { edges.push({ from, to, type, evidence }); };
  const codeFiles = walkCodeFiles(root, ['.', 'js', 'mim', 'house', 'tools', 'android/app/src/main/java']);
  for (const file of codeFiles) {
    const src = fs.readFileSync(path.join(root, file), 'utf8');
    const kt = file.endsWith('.kt');
    const owners = laneFor(lanes, file);
    const names = topNames(src, kt ? KT_RE : JS_RE);
    addNode({
      id: 'file:' + file,
      type: kt ? 'kotlin_file' : 'code_file',
      path: file,
      role: roleOf(roles, file) || null,
      lane: owners.length === 1 ? owners[0] : null,
      lane_matches: owners,
      lines: countLines(src),
      symbols: names ? names.split(', ') : [],
      evidence: { source_path: file, extraction: 'filesystem; top-level declaration pattern' },
    });
  }

  // Record resolvable static CommonJS dependencies as source-evidenced module edges.
  const codeSet = new Set(codeFiles);
  codeFiles.filter(file => /\.(?:js|mjs|cjs)$/.test(file)).forEach(file => {
    const src = fs.readFileSync(path.join(root, file), 'utf8');
    const re = /\brequire\(\s*(['"])(\.{1,2}\/[^'"]+)\1\s*\)/g;
    let match;
    while ((match = re.exec(src))) {
      const base = path.posix.normalize(path.posix.join(path.posix.dirname(file), match[2]));
      const candidates = [base, base + '.js', base + '/index.js'];
      const target = candidates.find(candidate => codeSet.has(candidate));
      if (!target) continue;
      addEdge('file:' + file, 'file:' + target, 'requires', {
        source_path: file, line: src.slice(0, match.index).split('\n').length,
        specifier: match[2], extraction: 'static relative CommonJS require()',
      });
    }
  });

  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const scripts = [];
  const sre = /<script\b[^>]*\bsrc="([^"]+)"/g;
  let match;
  while ((match = sre.exec(html))) scripts.push(match[1]);
  scripts.forEach((script, index) => {
    addNode({ id: 'script:' + script, type: 'script_entry', path: script, order: index + 1,
      evidence: { source_path: 'index.html', extraction: 'script src order' } });
    if (index > 0) addEdge('file:' + scripts[index - 1], 'file:' + script, 'loads_before',
      { source_path: 'index.html', observed_order: [index, index + 1] });
  });

  // Record HTML entrypoint consumers for both app surfaces.
  for (const page of ['index.html', 'chat.html']) {
    const pageFile = path.join(root, page);
    if (!fs.existsSync(pageFile)) continue;
    addNode({ id: 'page:' + page, type: 'html_entrypoint', path: page,
      evidence: { source_path: page, extraction: 'HTML script src references' } });
    const source = fs.readFileSync(pageFile, 'utf8');
    const re = /<script\b[^>]*\bsrc=(["'])([^"']+)\1[^>]*>/gi;
    let m;
    while ((m = re.exec(source))) {
      const target = m[2].replace(/^\.\//, '').split(/[?#]/)[0];
      if (codeSet.has(target)) addEdge('page:' + page, 'file:' + target, 'loads_script', {
        source_path: page, line: source.slice(0, m.index).split('\n').length,
        script: target, extraction: 'static HTML script src',
      });
    }
  }

  // Record resolvable static ESM import/export references.
  codeFiles.filter(file => /\.(?:js|mjs|cjs)$/.test(file)).forEach(file => {
    const src = fs.readFileSync(path.join(root, file), 'utf8');
    const re = /^\s*(?:import|export)\s+(?:[^'";]*?\s+from\s+)?(['"])(\.{1,2}\/[^'"]+)\1/gm;
    let match;
    while ((match = re.exec(src))) {
      const base = path.posix.normalize(path.posix.join(path.posix.dirname(file), match[2]));
      const candidates = [base, base + '.js', base + '.mjs', base + '.cjs', base + '/index.js'];
      const target = candidates.find(candidate => codeSet.has(candidate));
      if (!target) continue;
      addEdge('file:' + file, 'file:' + target, 'imports', {
        source_path: file, line: src.slice(0, match.index).split('\n').length,
        specifier: match[2], extraction: 'static relative ESM import/export',
      });
    }
  });

  // Resolve Kotlin imports only when a class/object has one unique repository source.
  const classOwners = new Map();
  const ktFiles = codeFiles.filter(file => file.endsWith('.kt'));
  for (const file of ktFiles) {
    const src = fs.readFileSync(path.join(root, file), 'utf8');
    const re = /^\s*(?:(?:public|private|internal|protected|abstract|open|sealed|data|enum|annotation|inner|value|expect|actual)\s+)*(?:class|interface|object)\s+([A-Za-z_]\w*)/gm;
    let m;
    while ((m = re.exec(src))) {
      if (!classOwners.has(m[1])) classOwners.set(m[1], []);
      classOwners.get(m[1]).push(file);
    }
  }
  for (const file of ktFiles) {
    const src = fs.readFileSync(path.join(root, file), 'utf8');
    const re = /^\s*import\s+([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)+)(?:\s+as\s+[A-Za-z_]\w*)?\s*$/gm;
    let m;
    while ((m = re.exec(src))) {
      const qualified = m[1];
      const simple = qualified.split('.').pop();
      const owners = classOwners.get(simple) || [];
      if (owners.length !== 1 || owners[0] === file) continue;
      addEdge('file:' + file, 'file:' + owners[0], 'imports', {
        source_path: file, line: src.slice(0, m.index).split('\n').length,
        qualified_name: qualified, extraction: 'unique repository-owned Kotlin import',
      });
    }
  }

  const skills = skillPaths.filter(p => /^skills\/.+\/Skill\.md$/.test(p)).sort();
  const skillSet = new Set(skillPaths);
  const manifestId = 'artifact:skills/manifest.json';
  addNode({ id: manifestId, type: 'skill_manifest', path: 'skills/manifest.json', entries: skillPaths.length,
    evidence: { source_path: 'skills/manifest.json', extraction: 'manifest array length' } });
  for (const skillPath of skills) {
    const dir = path.posix.dirname(skillPath);
    const name = path.posix.basename(dir);
    const skillId = 'skill:' + skillPath;
    addNode({ id: skillId, type: 'skill', name, path: skillPath,
      category: skillPath.split('/').slice(1, -2),
      evidence: { source_path: 'skills/manifest.json', extraction: 'manifest entry' } });
    for (const artifactPath of skillPaths.filter(p => p.startsWith(dir + '/') && p !== skillPath).sort()) {
      const base = path.posix.basename(artifactPath);
      let type = 'skill_reference', relation = 'has_reference';
      if (base === 'notebook.md') { type = 'skill_notebook'; relation = 'has_notebook'; }
      else if (artifactPath.includes('/scripts/')) { type = 'skill_tool'; relation = 'has_tool'; }
      const artifactId = 'artifact:' + artifactPath;
      if (!nodes.some(n => n.id === artifactId)) addNode({ id: artifactId, type, path: artifactPath,
        evidence: { source_path: 'skills/manifest.json', extraction: 'manifest entry under skill directory' } });
      addEdge(skillId, artifactId, relation, { source_path: 'skills/manifest.json', observed_path_relation: 'same skill directory' });
    }
    if (!skillSet.has(dir + '/notebook.md') || !fs.existsSync(path.join(root, dir + '/notebook.md'))) {
      addNode({ id: 'skill-warning:' + skillPath, type: 'integrity_warning', path: skillPath,
        warning: 'notebook missing from skills manifest',
        evidence: { source_path: 'skills/manifest.json', extraction: 'expected paired notebook absent' } });
    }
  }


  const gatePath = 'skills/_gates.md';
  if (fs.existsSync(path.join(root, gatePath))) {
    addNode({ id: 'skill-router:' + gatePath, type: 'skill_router', path: gatePath,
      evidence: { source_path: gatePath, extraction: 'explicit skill-name mentions in gate lines' } });
    const gateLines = fs.readFileSync(path.join(root, gatePath), 'utf8').split('\n');
    for (let lineIndex = 0; lineIndex < gateLines.length; lineIndex++) {
      const line = gateLines[lineIndex].replace(/\r$/, '');
      if (!line.trim()) continue;
      const tokens = line.toLowerCase().split(/[^a-z0-9-]+/).filter(Boolean);
      for (const skillPath of skills) {
        const skillName = path.posix.basename(path.posix.dirname(skillPath)).toLowerCase();
        if (tokens.includes(skillName)) {
          addEdge('skill-router:' + gatePath, 'skill:' + skillPath, 'routes_to',
            { source_path: gatePath, line: lineIndex + 1, excerpt: line.trim() });
        }
      }
    }
  }

  // Connect inventory to the existing runtime and audit tools only where source files exist.
  const nodeIds = new Set(nodes.map(node => node.id));
  const runtimeId = 'file:skill-lib.js';
  const healthId = 'file:js/lib-health.js';
  const routerId = 'skill-router:' + gatePath;
  if (nodeIds.has(runtimeId)) {
    addEdge(runtimeId, manifestId, 'seeds_from', {
      source_path: 'skill-lib.js', line: 54,
      excerpt: "seed() fetches skills/manifest.json and fetches each listed file into the local skill store",
    });
    skills.forEach(skillPath => addEdge(runtimeId, 'skill:' + skillPath, 'loads_from_manifest', {
      source_path: 'skill-lib.js', line: 54, manifest_path: 'skills/manifest.json',
      rule: 'each manifest path is fetched only when the local store does not already contain it',
    }));
    if (nodeIds.has(routerId)) addEdge(runtimeId, routerId, 'reads_routing_rules', {
      source_path: 'skill-lib.js', line: 34, path: 'skills/_gates.md',
      excerpt: 'skill index reads the decision-gate lines from the local skill store',
    });
  }
  if (nodeIds.has(healthId)) {
    skills.forEach(skillPath => addEdge(healthId, 'skill:' + skillPath, 'audits_skill', {
      source_path: 'js/lib-health.js', lines: [30, 35, 45, 48],
      rule: 'audit() enumerates Skill.md entries and checks paired notebook.md presence and content',
    }));
  }

  nodes.sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  edges.sort((a, b) => {
    const left = a.from + '\\n' + a.type + '\\n' + a.to;
    const right = b.from + '\\n' + b.type + '\\n' + b.to;
    return left < right ? -1 : left > right ? 1 : 0;
  });
  return {
    schema_version: 1,
    generated_by: 'tools/gen-codemap.js --json',
    sources: ['chat.html', 'index.html', 'tools/file-roles.json', 'tools/file-roles.d/*.json', 'tools/lanes.json', 'skills/manifest.json', 'skills/_gates.md', 'skill-lib.js', 'js/lib-health.js'].sort(),
    nodes, edges,
    limitations: [
      'Static CommonJS require(), ESM import/export, unique Kotlin imports, and HTML script references are source evidence, not proof of runtime execution; dynamic imports, reflection, dependency injection, and runtime call graphs are not inferred.',
      'Does not infer task dependencies, worker dispatch, leases, or execution status.',
      'Lane and file-role metadata describe repository declarations; they are not authorization grants.',
      'A skill manifest entry proves inventory presence, not skill quality, successful loading, or execution.',
      'Skill runtime and audit edges are source-code relationships; they do not prove a skill is loaded or selected in a live session.',
      'HTML entrypoints are observed from index.html and chat.html; script load order is not treated as a dependency edge and this is not a complete runtime dependency graph.',
    ],
  };
}

const IMPACT_EDGE_TYPES = new Set([
  'requires', 'imports', 'loads_script', 'loads_from_manifest', 'seeds_from',
  'reads_routing_rules', 'audits_skill', 'routes_to', 'has_notebook',
  'has_tool', 'has_reference',
]);

function computeImpact(graph, changedPaths) {
  if (!graph || !Array.isArray(graph.nodes) || !Array.isArray(graph.edges)) {
    throw new TypeError('graph must contain nodes and edges arrays');
  }
  const paths = [...new Set((Array.isArray(changedPaths) ? changedPaths : [])
    .filter(p => typeof p === 'string' && p && !p.startsWith('/') && !p.split('/').includes('..')))].sort();
  const byId = new Map(graph.nodes.map(node => [node.id, node]));
  const byPath = new Map();
  for (const node of graph.nodes) {
    if (!node || typeof node.path !== 'string') continue;
    if (!byPath.has(node.path)) byPath.set(node.path, []);
    byPath.get(node.path).push(node.id);
  }
  const mappedPaths = paths.filter(p => byPath.has(p));
  const unmappedPaths = paths.filter(p => !byPath.has(p));
  const reverse = new Map();
  for (const edge of graph.edges) {
    if (!IMPACT_EDGE_TYPES.has(edge.type) || !byId.has(edge.from) || !byId.has(edge.to)) continue;
    if (!reverse.has(edge.to)) reverse.set(edge.to, []);
    reverse.get(edge.to).push({ id: edge.from, type: edge.type });
  }
  for (const links of reverse.values()) links.sort((a, b) =>
    (a.id + ':' + a.type).localeCompare(b.id + ':' + b.type));

  const seen = new Map(), queue = [];
  for (const p of mappedPaths) {
    for (const id of byPath.get(p)) {
      if (seen.has(id)) continue;
      const item = { id, depth: 0, via: [] };
      seen.set(id, item);
      queue.push(item);
    }
  }
  for (let i = 0; i < queue.length; i++) {
    const current = queue[i];
    for (const link of reverse.get(current.id) || []) {
      if (seen.has(link.id)) continue;
      const item = { id: link.id, depth: current.depth + 1, via: [...current.via, link.type] };
      seen.set(link.id, item);
      queue.push(item);
    }
  }
  const affected = [...seen.values()].filter(x => x.depth > 0).map(x => {
    const node = byId.get(x.id);
    return { id: x.id, path: node.path || null, type: node.type || null, depth: x.depth, via: x.via };
  }).sort((a, b) => a.depth - b.depth || String(a.path || a.id).localeCompare(String(b.path || b.id)) || a.id.localeCompare(b.id));
  return {
    schema_version: 1,
    changed_paths: paths,
    mapped_paths: mappedPaths,
    unmapped_paths: unmappedPaths,
    affected_consumers: affected,
    edge_types_used: [...IMPACT_EDGE_TYPES].sort(),
    graph_edge_count: graph.edges.length,
    confidence: 'partial',
    limitations: Array.isArray(graph.limitations) ? graph.limitations.slice() : [],
  };
}

function build(root) {
  const roles = registryShards.loadFileRoles(root);
  const groups = collect(root);
  const out = [
    '# แผนที่โค้ด (สร้างอัตโนมัติ — ห้ามแก้มือ)', '',
    'สร้างด้วย `node tools/gen-codemap.js --write` · ด่าน `tools/check.js` เทียบทุกครั้ง · บทบาทมาจาก `tools/file-roles.json` และ `tools/file-roles.d/*.json`', '',
  ];

  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const scripts = [];
  const sre = /<script\b[^>]*\bsrc="([^"]+)"/g;
  let m;
  while ((m = sre.exec(html))) scripts.push(m[1]);
  out.push('## ลำดับโหลดใน index.html — ' + scripts.length + ' รายการ', '');
  scripts.forEach((s, i) => out.push((i + 1) + '. `' + s + '`'));
  out.push('');

  let totalFiles = 0, totalLines = 0;
  for (const [title, list] of groups) {
    out.push('## ' + title + ' — ' + list.length + ' ไฟล์', '');
    out.push('| ไฟล์ | บทบาท | บรรทัด | ชื่อระดับบนสุด |', '|---|---|---:|---|');
    for (const f of list) {
      const src = fs.readFileSync(path.join(root, f), 'utf8');
      const lines = countLines(src);
      const role = roleOf(roles, f);
      const names = topNames(src, f.endsWith('.kt') ? KT_RE : JS_RE);
      out.push('| `' + f + '` | ' + cell(role || '—') + ' | ' + lines + ' | ' + cell(names || '—') + ' |');
      totalFiles++;
      totalLines += lines;
    }
    out.push('');
  }

  const nbFile = groups.flatMap(g => g[1]).find(f => f.endsWith('NativeBridge.kt'));
  const ops = nbFile
    ? [...new Set([...fs.readFileSync(path.join(root, nbFile), 'utf8').matchAll(/^\s*"([\w.]+)"\s*->/gm)].map(x => x[1]))].sort()
    : [];
  out.push('## ops ของสะพาน native (NativeBridge.kt) — ' + ops.length + ' op', '');
  out.push(ops.map(o => '`' + o + '`').join(' · ') || '—', '');
  out.push('รวม ' + totalFiles + ' ไฟล์ · ' + totalLines + ' บรรทัด', '');
  return out.join('\n');
}

module.exports = { build, buildGraph, computeImpact };

if (require.main === module) {
  const out = build(ROOT_DEFAULT);
  if (process.argv.includes('--json')) {
    process.stdout.write(JSON.stringify(buildGraph(ROOT_DEFAULT), null, 2) + '\n');
  } else if (process.argv.includes('--write')) {
    fs.writeFileSync(path.join(ROOT_DEFAULT, 'house/CODEMAP.md'), out);
    console.log('เขียน house/CODEMAP.md แล้ว (' + out.length + ' ตัวอักษร)');
  } else {
    process.stdout.write(out);
  }
}
