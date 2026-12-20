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
      const rel = dir + '/' + e.name;
      if (e.isDirectory()) {
        if (!/^(\.git|node_modules|build|\.gradle|\.idea)$/.test(e.name)) walk(rel);
      } else if (e.name.endsWith('.js') || e.name.endsWith('.kt')) out.push(rel);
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
    else source += ch.replace(/[|\\{}()[\]^$+?.]/g, '\\function build(root) {');
  }
  return new RegExp('^' + source + '
  const roles = JSON.parse(fs.readFileSync(path.join(root, 'tools/file-roles.json'), 'utf8'));
  const groups = collect(root);
  const out = [
    '# แผนที่โค้ด (สร้างอัตโนมัติ — ห้ามแก้มือ)', '',
    'สร้างด้วย `node tools/gen-codemap.js --write` · ด่าน `tools/check.js` เทียบทุกครั้ง · บทบาทมาจาก `tools/file-roles.json`', '',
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

module.exports = { build, buildGraph };

if (require.main === module) {
  const out = build(ROOT_DEFAULT);
  if (process.argv.includes('--json')) {\n    process.stdout.write(JSON.stringify(buildGraph(ROOT_DEFAULT), null, 2) + '\\n');\n  } else if (process.argv.includes('--write')) {
    fs.writeFileSync(path.join(ROOT_DEFAULT, 'house/CODEMAP.md'), out);
    console.log('เขียน house/CODEMAP.md แล้ว (' + out.length + ' ตัวอักษร)');
  } else {
    process.stdout.write(out);
  }
}
).test(file);
}

function laneFor(lanes, file) {
  const found = [];
  for (const [name, lane] of Object.entries(lanes || {})) {
    if (!lane || !Array.isArray(lane.paths)) continue;
    if (lane.paths.some(pattern => globMatch(pattern, file))) found.push({ name, owner: lane.owner || null });
  }
  found.sort((a, b) => a.name.localeCompare(b.name));
  return found.length ? found : [];
}

function buildGraph(root) {
  const roles = JSON.parse(fs.readFileSync(path.join(root, 'tools/file-roles.json'), 'utf8'));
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
    const role = roleOf(roles, file);
    const owners = laneFor(lanes, file);
    addNode({
      id: 'file:' + file,
      type: kt ? 'kotlin_file' : 'code_file',
      path: file,
      role: role || null,
      lane: owners.length === 1 ? owners[0] : null,
      lane_matches: owners,
      lines: countLines(src),
      symbols: topNames(src, kt ? KT_RE : JS_RE).split(', ').filter(Boolean),
      evidence: { source_path: file, extraction: 'filesystem; top-level declaration pattern' },
    });
  }

  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const scripts = [];
  const sre = /<script\\b[^>]*\\bsrc="([^"]+)"/g;
  let match;
  while ((match = sre.exec(html))) scripts.push(match[1]);
  scripts.forEach((script, index) => {
    addNode({ id: 'script:' + script, type: 'script_entry', path: script, order: index + 1,
      evidence: { source_path: 'index.html', extraction: 'script src order' } });
    if (index > 0) addEdge('file:' + scripts[index - 1], 'file:' + script, 'loads_before',
      { source_path: 'index.html', observed_order: [index, index + 1] });
  });

  const skills = skillPaths.filter(p => /^skills\\/.+\\/Skill\\.md$/.test(p)).sort();
  const skillSet = new Set(skillPaths);
  for (const skillPath of skills) {
    const dir = path.posix.dirname(skillPath);
    const name = path.posix.basename(dir);
    const skillId = 'skill:' + skillPath;
    addNode({ id: skillId, type: 'skill', name, path: skillPath,
      category: skillPath.split('/').slice(1, -1),
      evidence: { source_path: 'skills/manifest.json', extraction: 'manifest entry' } });
    for (const artifactPath of skillPaths.filter(p => p.startsWith(dir + '/') && p !== skillPath).sort()) {
      const base = path.posix.basename(artifactPath);
      let type = 'skill_reference', relation = 'has_reference';
      if (base === 'notebook.md') { type = 'skill_notebook'; relation = 'has_notebook'; }
      else if (base === 'docs.md' || base === 'prompt.md') { type = 'skill_reference'; relation = 'has_reference'; }
      else if (artifactPath.includes('/scripts/')) { type = 'skill_tool'; relation = 'has_tool'; }
      const artifactId = 'artifact:' + artifactPath;
      if (!nodes.some(n => n.id === artifactId)) addNode({ id: artifactId, type, path: artifactPath,
        evidence: { source_path: 'skills/manifest.json', extraction: 'manifest entry under skill directory' } });
      addEdge(skillId, artifactId, relation, { source_path: 'skills/manifest.json', observed_path_relation: 'same skill directory' });
    }
    if (!skillSet.has(dir + '/notebook.md')) {
      addNode({ id: 'skill-warning:' + skillPath, type: 'integrity_warning', path: skillPath,
        warning: 'notebook missing from skills manifest',
        evidence: { source_path: 'skills/manifest.json', extraction: 'expected paired notebook absent' } });
    }
  }

  nodes.sort((a, b) => a.id.localeCompare(b.id));
  edges.sort((a, b) => (a.from + '\\n' + a.type + '\\n' + a.to).localeCompare(b.from + '\\n' + b.type + '\\n' + b.to));
  return {
    schema_version: 1,
    generated_by: 'tools/gen-codemap.js --json',
    sources: ['index.html', 'tools/file-roles.json', 'tools/lanes.json', 'skills/manifest.json'].sort(),
    nodes, edges,
    limitations: [
      'Does not infer runtime call graphs or dynamic imports.',
      'Does not infer task dependencies, worker dispatch, leases, or execution status.',
      'Lane and file-role metadata describe repository declarations; they are not authorization grants.',
      'A skill manifest entry proves inventory presence, not skill quality, successful loading, or execution.',
      'Script load order is observed from index.html only; it is not a complete dependency graph.',
    ],
  };
}

function build(root) {
  const roles = JSON.parse(fs.readFileSync(path.join(root, 'tools/file-roles.json'), 'utf8'));
  const groups = collect(root);
  const out = [
    '# แผนที่โค้ด (สร้างอัตโนมัติ — ห้ามแก้มือ)', '',
    'สร้างด้วย `node tools/gen-codemap.js --write` · ด่าน `tools/check.js` เทียบทุกครั้ง · บทบาทมาจาก `tools/file-roles.json`', '',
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

module.exports = { build };

if (require.main === module) {
  const out = build(ROOT_DEFAULT);
  if (process.argv.includes('--write')) {
    fs.writeFileSync(path.join(ROOT_DEFAULT, 'house/CODEMAP.md'), out);
    console.log('เขียน house/CODEMAP.md แล้ว (' + out.length + ' ตัวอักษร)');
  } else {
    process.stdout.write(out);
  }
}
