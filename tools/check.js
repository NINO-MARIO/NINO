#!/usr/bin/env node
/* Fast static gate (runs in CI before anything is built, ~1s). Run: node tools/check.js [--root DIR] [--strict]
   - every .js parses
   - index.html: scripts exist, no duplicates, obs.js first, new modules after native-bridge
   - JS <-> Kotlin contract: every native op (and every parameter name) used by the web layer is handled by NativeBridge.kt
   - bridge API: version.js NINO_BRIDGE_API <= NativeBridge.BRIDGE_API
   - Kotlin files have balanced (), [], {} (strings, templates, comments understood) - we cannot compile Kotlin on every machine
   - JSON files parse; workflow copies in android/ci and .github/workflows are identical
   - one source of truth: every file has a role (tools/file-roles.json); NOW.md and the manifests match the code (warning, or failure with --strict)
   - skill library structure (book = Skill.md + notebook.md, referenced paths exist, index fits the prompt)
   - human-in-the-loop gates: protected files, commit approval, one approval word, default repo, Skill.md size/rev */
const fs = require('fs'), path = require('path'), vm = require('vm');
const { spawnSync } = require('child_process');
const ri = process.argv.indexOf('--root');
const ROOT = path.resolve(ri > 0 ? process.argv[ri + 1] : path.join(__dirname, '..'));
let bad = 0, checks = 0;
function fail(m) { bad++; console.log('  ✗ ' + m); }
function ok() { checks++; }
function rd(p) { return fs.readFileSync(path.join(ROOT, p), 'utf8'); }
function walk(dir, out = []) {
  for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const rel = path.join(dir, e.name);
    if (e.isDirectory()) { if (!/^(\.git|node_modules|build|\.gradle)$/.test(e.name)) walk(rel, out); } else out.push(rel);
  }
  return out;
}
const files = walk('.');
const section = s => console.log('== ' + s);

section('Native / Bridge / CI: reject invisible Unicode controls');
{
  const guarded = files.filter(f =>
    /^android\/app\/src\/.*\.(?:kt|java|kts|xml|c|cc|cpp|h|hpp|rs)$/.test(f) ||
    /^js\/(?:native-bridge|native-catalog|image-bridge)\.js$/.test(f) ||
    /^local-ai\/bridge\.js$/.test(f) ||
    /^\.github\/workflows\/.*\.ya?ml$/.test(f) ||
    /^android\/ci\/.*\.ya?ml$/.test(f) ||
    /^tools\/(?:check|script-filter(?:\.test)?|status-engine|file-guardrails-check)\.js$/.test(f) ||
    /^tools\/ci-gate\.sh$/.test(f) ||
    /^tools\/test\/(?:status-engine|ci-freshness)\.test\.js$/.test(f) ||
    /^house\/status-dashboard-svg(?:\.test)?\.js$/.test(f) ||
    /^tools\/ci\/.*\.(?:js|sh|py)$/.test(f)
  );
  const invisible = /[\p{Cf}\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u034F\u115F\u1160\u17B4\u17B5\u2800\u3164\uFFA0]/gu;
  const hits = [];
  if (!invisible.test('\u200B')) fail('Unicode detector self-test failed: U+200B was not detected'); else ok();
  invisible.lastIndex = 0;
  for (const f of guarded) {
    const src = rd(f);
    let match;
    while ((match = invisible.exec(src)) !== null) {
      const line = src.slice(0, match.index).split('\n').length;
      const cp = match[0].codePointAt(0).toString(16).toUpperCase().padStart(4, '0');
      hits.push(f + ':' + line + ' U+' + cp);
      if (hits.length >= 20) break;
    }
    invisible.lastIndex = 0;
    if (hits.length >= 20) break;
  }
  if (hits.length) fail('invisible Unicode/control characters in Native/Bridge/CI sources: ' + hits.join(', ')); else ok();
}

section('CI integrity: Rust glue restoration and OTA pointer must fail closed');
if (exists('tools/ci/prepare-web.sh') && exists('tools/ci/publish-release.sh')) {
  // These scripts are repository-only and intentionally absent from the packaged web tree.
  const prepare = rd('tools/ci/prepare-web.sh');
  if (prepare.includes('restore_rust_glue 2>/dev/null || true') || !prepare.includes('if [ ! -f "$RUST_GLUE" ] || [ -e "$RUST_GLUE.mjs" ]; then')) fail('prepare-web.sh must report Rust/WASM glue restore failure instead of suppressing it'); else ok();
  const release = rd('tools/ci/publish-release.sh');
  if (release.includes('|| echo 0') || !release.includes('refusing to move web-latest without a readable current pointer') || !release.includes('existing web-latest release has no latest.json pointer; refusing to assume an empty pointer')) fail('publish-release.sh must fail closed when an existing latest.json pointer is missing or unreadable'); else ok();
} else {
  console.log('  (skipped: packaged web tree intentionally excludes repository-only CI scripts)');
}

section('JavaScript syntax');
for (const f of files.filter(f => f.endsWith('.js') && !f.startsWith('android'))) {
  try { const src = rd(f); new vm.Script(/(^|\/)scripts\//.test(f) ? '(function(){' + src + '\n})' : src, { filename: f }); ok(); } catch (e) { fail(f + ': ' + e.message); }
}

section('video: สร้าง <video> ผ่าน ninoVideo เท่านั้น');
for (const f of files.filter(f => f.endsWith('.js') && !f.startsWith('android') && !f.startsWith('tools/') && !f.startsWith('third_party/') && f !== 'js/video-surface.js')) {
  const src = rd(f);
  if (/<video\b/.test(src) || /createElement\([^)]*['"]video['"]/.test(src)) fail(f + ': สร้าง <video> นอก ninoVideo (ใช้ window.ninoVideo.create/enhance)'); else ok();
}
section('index.html / chat.html scripts');
const PAGE_RULES = {
  'chat.html': { required: ['js/obs.js', 'js/ota.js', 'js/native-bridge.js', 'js/term.js', 'js/godview.js', 'js/nino-sys.js', 'js/console-ui.js'], forbidden: [] },
  'index.html': { required: ['js/obs.js', 'js/ota.js', 'js/native-bridge.js', 'js/boot.js', 'js/video-surface.js', 'js/intro-lobby.js'], forbidden: ['app.js', 'js/term.js', 'js/godview.js', 'js/nino-sys.js', 'js/console-ui.js', 'js/chat-card.js', 'js/cg-library.js'] },
};
for (const page of Object.keys(PAGE_RULES)) {
  if (!files.includes(page)) { fail(page + ' is missing'); continue; }
  const html = rd(page);
  const srcs = [...html.matchAll(/<script[^>]*\ssrc="([^"]+)"([^>]*)>/g)].map(m => ({ src: m[1], defer: /defer/.test(m[0]) }));
  const seen = new Set();
  for (const s of srcs) {
    if (/^https?:/.test(s.src)) continue;
    const p = s.src.replace(/^\.\//, '').split('?')[0];
    if (!files.includes(p)) fail(page + ' references missing file ' + p); else ok();
    if (seen.has(p)) fail(page + ' loads ' + p + ' twice'); seen.add(p);
  }
  const local = srcs.filter(s => !/^https?:/.test(s.src)).map(s => s.src.replace(/^\.\//, ''));
  const idx = n => local.indexOf(n);
  for (const f of PAGE_RULES[page].forbidden) { if (idx(f) >= 0) fail(page + ' must stay light: ไม่ควรโหลด ' + f); else ok(); }
  if (page === 'chat.html') {
    if (idx('js/obs.js') < 0) fail('js/obs.js is not loaded'); else if (idx('js/obs.js') > idx('version.js') + 1 || srcs.find(s => s.src.endsWith('js/obs.js')).defer) fail('js/obs.js must load early and not deferred (it captures boot errors)'); else ok();
    const nb = idx('js/native-bridge.js');
    for (const m of ['js/ota.js', 'js/term.js', 'js/godview.js', 'js/nino-sys.js', 'js/console-ui.js']) {
      if (idx(m) < 0) fail(m + ' is not loaded'); else if (idx(m) < nb) fail(m + ' must load after js/native-bridge.js'); else ok();
    }
    if (idx('js/console-ui.js') < idx('js/nino-sys.js')) fail('console-ui.js must load after nino-sys.js'); else ok();
  } else {
    for (const m of PAGE_RULES[page].required) { if (idx(m) < 0) fail(page + ' ต้องโหลด ' + m); else ok(); }
    if (idx('js/obs.js') < 0 || idx('js/obs.js') > idx('version.js') + 1 || srcs.find(s => s.src.endsWith('js/obs.js')).defer) fail(page + ': js/obs.js ต้องโหลดตั้งแต่ต้นและไม่ defer'); else ok();
  }
}

section('JS <-> Kotlin native bridge contract');
const KT = 'android/app/src/main/java/app/nino/NativeBridge.kt';
if (files.includes(KT)) {
  const kt = rd(KT);
  const kops = new Set([...kt.matchAll(/^\s*"([a-z]+(?:\.[a-z]+)?)"\s*->/gm)].map(m => m[1]));
  const kkeys = new Set([...kt.matchAll(/\bm\.(?:opt\w+|get\w+)\("([A-Za-z]+)"/g)].map(m => m[1]));
  const used = [];
  for (const f of files.filter(f => /^js\/.*\.js$/.test(f) || f === 'version.js')) {
    const src = rd(f);
    for (const m of src.matchAll(/\.call\(\s*'([a-z]+(?:\.[a-z]+)?)'\s*(?:,\s*(?:params\(\s*)?(\{[^}]*\}))?/g)) used.push({ f, op: m[1], obj: m[2] || '' });
  }
  for (const u of used) {
    if (!kops.has(u.op)) fail(u.f + ' calls native op "' + u.op + '" but NativeBridge.kt has no handler'); else ok();
    for (const k of [...u.obj.matchAll(/([A-Za-z_]\w*)\s*:/g)].map(x => x[1])) {
      if (k === 'id' || k === 'op') fail(u.f + ': param "' + k + '" for "' + u.op + '" collides with the protocol fields');
      else if (!kkeys.has(k)) fail(u.f + ': op "' + u.op + '" sends param "' + k + '" that NativeBridge.kt never reads'); else ok();
    }
  }
  const unused = [...kops].filter(o => !used.some(u => u.op === o) && !/^(vault\.|http|cancel|app\.restart)/.test(o));
  if (unused.length) console.log('  (info) native ops not used by the web layer: ' + unused.join(', '));
  const bn = /const val BRIDGE_API = (\d+)/.exec(kt), vj = /NINO_BRIDGE_API\s*=\s*(\d+)/.exec(rd('version.js'));
  if (!bn || !vj) fail('cannot read BRIDGE_API (NativeBridge.kt) or NINO_BRIDGE_API (version.js)');
  else if (Number(vj[1]) > Number(bn[1])) fail('web layer needs bridge API ' + vj[1] + ' but Kotlin provides ' + bn[1] + ' - bump BRIDGE_API in the same commit');
  else ok();
  const nbj = rd('js/native-bridge.js');
  const jb = /bridge:(\d+)/.exec(nbj);
  if (!jb || bn && jb[1] !== bn[1]) fail('js/native-bridge.js advertises bridge ' + (jb && jb[1]) + ' but Kotlin BRIDGE_API is ' + (bn && bn[1])); else ok();
} else console.log('  (skipped: no android sources in this tree)');

section('OpenAI Responses Native Vault boundary');
const OPENAI_ADAPTER = 'js/openai-responses.js';
const OPENAI_TEST = 'tools/test/openai-responses.test.js';
if (!files.includes(KT)) {
  console.log('  (skipped: packaged web tree excludes Android Native Vault sources)');
} else if (!files.includes(OPENAI_ADAPTER) || !files.includes(OPENAI_TEST)) {
  fail('OpenAI Responses adapter or its offline regression test is missing from the full repository');
} else {
  const openai = rd(OPENAI_ADAPTER);
  const config = rd('js/config.js');
  const native = rd(KT);
  const ui = rd('js/ui-tools.js');
  const providers = rd('js/llm-providers.js');
  const checks = [
    [openai.includes("const OPENAI_KEY = { vault: 'openai_key', bearer: true };"), 'adapter must use only the Native Vault key selector'],
    [/cfg\.openaiApiKey === KEY_PH/.test(openai) && /native\.keyVault/.test(openai), 'adapter must require the masked Native Vault placeholder'],
    [/Number\(native\.bridgeLevel \|\| 0\) >= 8/.test(openai), 'adapter must require the supported native bridge level'],
    [/how\.vault === 'openai_key' && value !== KEY_PH/.test(config), 'JavaScript transport must reject raw OpenAI credentials'],
    [config.includes('request.authVault = how.vault;'), 'JavaScript transport must route the exact allowlisted vault slot'],
    [/target\.origin === 'https:\/\/api\.openai\.com'/.test(config) && /target\.pathname\s*===\s*'\/v1\/responses'/.test(config), 'OpenAI endpoint must use the exact HTTPS origin and API path'],
    [/url\.host\.equals\("api\.openai\.com", true\)/.test(native) && /url\.path\s*==\s*"\/v1\/responses"/.test(native), 'Native Vault must independently enforce the exact OpenAI host and path'],
    [/url\.query == null/.test(native) && /url\.ref == null/.test(native) && /authHeader\.isEmpty\(\)/.test(native) && /authQuery\.isEmpty\(\)/.test(native), 'Native Vault must reject caller-supplied query and authorization channels'],
    [!/Authorization\s*:/i.test(openai), 'adapter must not construct an Authorization header'],
    [ui.includes('window.ninoNative.keyVault') && ui.includes('Number(window.ninoNative.bridgeLevel || 0) >= 8'), 'OpenAI settings must require a ready Native Vault'],
    [ui.includes("openaiKey.value = getCfg().openaiApiKey === KEY_PH ? KEY_PH : '';"), 'OpenAI settings must not leave a raw key visible after vault storage'],
    [ui.includes("cfg.provider === 'openai' && !(window.ninoNative"), 'OpenAI settings must fail closed without Native Vault'],
    [providers.includes("if (cfg.provider === 'openai') return;"), 'OpenAI must not trigger Gemini model discovery'],
    [providers.includes("return openaiGenerate({ systemInstruction, contents, jsonMode, onChunk, onTokenUsage, signal });"), 'OpenAI chat must route to its explicit adapter without an implicit provider fallback']
  ];
  for (const [condition, label] of checks) {
    if (condition) ok(); else fail(label);
  }
  const behavioral = spawnSync(process.execPath, [path.join(ROOT, OPENAI_TEST)], {
    cwd: ROOT, encoding: 'utf8', timeout: 15000
  });
  if (behavioral.stdout) process.stdout.write(behavioral.stdout);
  if (behavioral.error || behavioral.status !== 0) {
    fail('OpenAI Responses offline regression test failed: ' +
      (behavioral.error ? behavioral.error.message : (behavioral.stderr || behavioral.stdout || 'exit ' + behavioral.status)));
  } else {
    ok();
  }
}

// WebView is a privileged boundary: keep both navigation and native-message origin checks strict.
const MAIN_KT = 'android/app/src/main/java/app/nino/MainActivity.kt';
const BRIDGE_KT = 'android/app/src/main/java/app/nino/NativeBridge.kt';
if (files.includes(MAIN_KT) && files.includes(BRIDGE_KT)) {
  const main = rd(MAIN_KT), bridge = rd(BRIDGE_KT);
  if (!main.includes('u.scheme.equals("https", ignoreCase = true) && u.host.equals("appassets.androidplatform.net", ignoreCase = true) && (u.port == -1 || u.port == 443) && u.userInfo == null')) fail('MainActivity must trust only the exact HTTPS app-asset origin (host, port, no user-info)');
  else ok();
  if (!bridge.includes('if (!isMainFrame || sourceOrigin.toString() != MainActivity.ORIGIN) return')) fail('NativeBridge must reject non-main-frame and non-origin messages');
  else ok();
  if (!main.includes('WebViewCompat.addWebMessageListener(w, "NinoNative", setOf(ORIGIN),')) fail('WebView native listener must restrict allowed origins to ORIGIN');
  else ok();
  if (!bridge.includes('url.host.equals("api.github.com", true)') || !bridge.includes('url.protocol.equals("https", true)') || !bridge.includes('(url.port == -1 || url.port == 443)') || !bridge.includes('url.userInfo == null')) fail('GitHub Native Vault credential must be bound to exact HTTPS api.github.com origin');
  else ok();
  if (!bridge.includes('authHeader.isEmpty()') || !bridge.includes('authQuery.isEmpty()')) fail('GitHub Native Vault credential must only be sent as Authorization header, never custom header/query');
  else ok();
  if (!bridge.includes('val credentialLabel = vaultCredentialLabel(av)') || !bridge.includes('credentialLabel != null && credential.isNullOrEmpty()')) fail('GitHub Native Vault request must fail closed when a registered credential is missing or unreadable');
  else ok();
}

section('Kotlin structure');
function balance(src, name) {
  const br = [], modes = [{ t: 'code', tpl: false, start: 0 }], PAIR = { '(': ')', '[': ']', '{': '}' };
  let i = 0, line = 1;
  const err = m => { fail(name + ':' + line + ' ' + m); return false; };
  while (i < src.length) {
    const c = src[i], top = modes[modes.length - 1];
    if (c === '\n') line++;
    if (top.t === 'str' || top.t === 'raw') {
      if (top.t === 'str' && c === '\\') { i += 2; continue; }
      if (top.t === 'str' && c === '"') { modes.pop(); i++; continue; }
      if (top.t === 'raw' && src.startsWith('"""', i)) { modes.pop(); i += 3; continue; }
      if (c === '$' && src[i + 1] === '{') { modes.push({ t: 'code', tpl: true, start: br.length }); i += 2; continue; }
      i++; continue;
    }
    if (src.startsWith('//', i)) { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (src.startsWith('/*', i)) { let d = 1; i += 2; while (i < src.length && d) { if (src.startsWith('/*', i)) { d++; i += 2; } else if (src.startsWith('*/', i)) { d--; i += 2; } else { if (src[i] === '\n') line++; i++; } } continue; }
    if (src.startsWith('"""', i)) { modes.push({ t: 'raw' }); i += 3; continue; }
    if (c === '"') { modes.push({ t: 'str' }); i++; continue; }
    if (c === "'") { const m = /^'(?:\\.|[^'\\])'/.exec(src.slice(i, i + 8)); if (m) { i += m[0].length; continue; } }
    if (PAIR[c]) { br.push({ c: PAIR[c], line }); i++; continue; }
    if (c === ')' || c === ']' || c === '}') {
      if (c === '}' && top.tpl && br.length === top.start) { modes.pop(); i++; continue; }
      const e = br.pop();
      if (!e) return err('unexpected ' + c);
      if (e.c !== c) return err('expected ' + e.c + ' (opened at line ' + e.line + ') but found ' + c);
    }
    i++;
  }
  if (br.length) return err('unclosed ' + br[br.length - 1].c + ' opened at line ' + br[br.length - 1].line);
  if (modes.length !== 1) return err('unterminated string');
  return true;
}
for (const f of files.filter(f => f.endsWith('.kt') || f.endsWith('.kts'))) { if (balance(rd(f), f)) ok(); }
for (const f of files.filter(f => /^android\/app\/src\/main\/java\/app\/nino\/.*\.kt$/.test(f))) {
  const src = rd(f), pkg = /^package ([\w.]+)/m.exec(src);
  if (!pkg || pkg[1] !== 'app.nino') fail(f + ': wrong package'); else ok();
  for (const m of src.matchAll(/^import app\.nino\.core\.(\w+)/gm)) {
    if (!files.includes('android/app/src/main/java/app/nino/core/' + m[1] + '.java')) fail(f + ' imports missing core class ' + m[1]); else ok();
  }
}
for (const f of files.filter(f => /\/core\/.*\.java$/.test(f))) {
  const src = rd(f);
  if (!/^package app\.nino\.core;/m.test(src)) fail(f + ': wrong package'); else ok();
  if (/import android\./.test(src)) fail(f + ': core must not import android.*'); else ok();
}

section('data files + workflows');
for (const f of files.filter(f => f.endsWith('.json') && !f.startsWith('android/') && !/node_modules/.test(f))) {
  try { JSON.parse(rd(f)); ok(); } catch (e) { fail(f + ': ' + e.message); }
}
if (files.includes('version.js')) {
  const v = /NINO_VERSION\s*=\s*'(\d+\.\d+\.\d+)'/.exec(rd('version.js'));
  if (!v) fail('version.js: NINO_VERSION is not x.y.z'); else ok();
}
for (const f of files.filter(f => /^android\/ci\/.*\.yml$/.test(f))) {
  const twin = '.github/workflows/' + path.basename(f);
  if (!files.includes(twin)) { fail(twin + ' is missing (copy of ' + f + ')'); continue; }
  if (rd(f) !== rd(twin)) fail(f + ' and ' + twin + ' differ - keep them identical'); else ok();
}

const STRICT = process.argv.includes('--strict');
function warn(m) { console.log('  ! ' + m); }
let MN = null;
try { MN = require('./make-now.js'); } catch (e) { MN = null; }
const { loadFileRoles } = require('./registry-shards.js');
function exists(f) { return files.includes(f); }
function head(a, n) { return a.slice(0, n).join(', ') + (a.length > n ? ' …(+' + (a.length - n) + ')' : ''); }

section('one source of truth (file roles, NOW.md, manifests)');
if (MN && exists('tools/file-roles.json')) {
  const roles = loadFileRoles(ROOT);
  const noRole = files.filter(f => MN.roleFor(roles, f) === null);
  if (noRole.length) fail('ไฟล์ไม่มีบทบาทใน tools/file-roles.json (เพิ่มบรรทัดละ 1 ไฟล์): ' + head(noRole, 8)); else ok();
  const stale = Object.keys(roles).filter(k => (k.endsWith('/') ? !files.some(f => f.startsWith(k)) : !exists(k)));
  if (stale.length) warn('file-roles.json ชี้ไฟล์ที่ไม่มีแล้ว (ลบบรรทัดได้): ' + head(stale, 8)); else ok();
  const now = MN.build(ROOT), cur = exists('NOW.md') ? rd('NOW.md') : null;
  if (/ยังไม่มีบทบาท/.test(now)) fail('NOW.md จะมีแถว "ยังไม่มีบทบาท" — เติม tools/file-roles.json');
  const T = MN.tools(ROOT);
  if (T.gh.length < 15 || T.lib.length < 5 || T.fast.length < 5 || T.delegate.length !== 1 || T.diag.length !== 2) fail('ตัวสร้าง NOW.md อ่านรายการเครื่องมือจากโค้ดไม่ได้ (' + [T.gh.length, T.lib.length, T.fast.length, T.delegate.length, T.diag.length].join('/') + ') — โครงโค้ดเปลี่ยนไป แก้ tools/make-now.js'); else ok();
  if (cur === now) ok();
  else if (STRICT) fail('NOW.md ไม่ตรงกับโค้ด — รัน: node tools/make-now.js');
  else warn('NOW.md เก่ากว่าโค้ด (CI ไม่ล้ม) — รัน: node tools/make-now.js แล้วส่งใหม่');
  const exts = /\.(js|css|html|json|md)$/, skip = /^(skills|icons|ai|tools|android|\.github)/;
  const home = files.filter(f => exts.test(f) && !skip.test(f) && !['home.json', 'data-trash.json', 'make-manifests.py', 'offline-files.json'].includes(path.basename(f))).sort();
  const sk = files.filter(f => f.startsWith('skills/') && path.basename(f) !== 'manifest.json').sort();
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const drift = [];
  if (exists('home.json') && !eq(JSON.parse(rd('home.json')), home)) drift.push('home.json');
  if (exists('skills/manifest.json') && !eq(JSON.parse(rd('skills/manifest.json')), sk)) drift.push('skills/manifest.json');
  if (exists('games/outlaw/offline-files.json')) {
    const gl = files.filter(f => f.startsWith('games/outlaw/') && path.basename(f) !== 'offline-files.json').sort();
    if (!eq(JSON.parse(rd('games/outlaw/offline-files.json')), gl)) drift.push('games/outlaw/offline-files.json');
  } else drift.push('games/outlaw/offline-files.json');
  if (exists('ai/manifest.json')) {
    const am = JSON.parse(rd('ai/manifest.json')), crypto = require('crypto');
    const badAi = (am.files || []).filter(e => { try { const b = fs.readFileSync(path.join(ROOT, e.path)); return e.sha !== crypto.createHash('sha256').update(b).digest('hex').slice(0, 16) || e.bytes !== b.length; } catch (x) { return true; } });
    if (badAi.length || !eq((am.files || []).map(e => e.path), home)) drift.push('ai/manifest.json');
  }
  if (drift.length) { if (STRICT) fail('แมนิเฟสต์ไม่ตรงกับไฟล์จริง: ' + drift.join(', ') + ' — รัน: python3 tools/make-manifests.py'); else warn('แมนิเฟสต์เก่ากว่าไฟล์ (CI ไม่ล้ม): ' + drift.join(', ') + ' — รัน: python3 tools/make-manifests.py'); } else ok();
}

section('skill library structure');
{
  const books = files.filter(f => /^skills\/[^/]+\/[^/]+\/[^/]+\/Skill\.md$/.test(f));
  const overwriteProbe = [...'skills/_overwrite.json'.matchAll(/skills\/[a-z0-9_\-\/]+\.(?:json|js|md)(?![a-z0-9])/g)].map(m => m[0]);
  if (overwriteProbe.includes('skills/_overwrite.js')) fail('reference parser must not treat .json as .js'); else ok();
  for (const b of books) {
    const d = path.posix.dirname(b), name = path.posix.basename(d), parts = d.split('/'), l = rd(b).split('\n');
    if (!exists(d + '/notebook.md')) fail(d + ': ไม่มี notebook.md คู่เล่ม');
    else if (l[0].trim() !== '# ' + name) fail(b + ': บรรทัดที่ 1 ต้องเป็น "# ' + name + '"');
    else if (!(l[1] || '').trim()) fail(b + ': บรรทัดที่ 2 (คำอธิบายสารบัญ) ว่าง');
    else ok();
    for (const t of ['skills/' + parts[1] + '/_title.md', 'skills/' + parts[1] + '/' + parts[2] + '/_title.md']) {
      if (!exists(t)) fail(t + ' ไม่มี (ชื่อไทยของหมวด/ชั้น)'); else ok();
    }
    const refPattern = /skills\/[a-z0-9_\-\/]+\.(?:json|js|md)(?![a-z0-9])/g;
    const refs = [...rd(b).matchAll(refPattern)].map(m => m[0]);
    for (const r of refs) { if (!exists(r)) fail(b + ' อ้างไฟล์ที่ไม่มีจริง: ' + r); else ok(); }
  }
  const OW = 'skills/_overwrite.json';
  if (exists(OW)) { for (const f of JSON.parse(rd(OW)).files) { if (!exists(f)) fail(OW + ' ชี้ไฟล์ที่ไม่มี: ' + f); else ok(); } }
  if (MN && exists('skill-lib.js') && books.length) {
    const cap = /index\(\)\.slice\(0,(\d+)\)/.exec(rd('skill-lib.js'));
    const len = MN.libraryForPrompt(ROOT, +(cap ? cap[1] : 6200)).join('\n').length;
    if (!cap) fail('skill-lib.js: หา index().slice(0,N) ไม่เจอ'); else if (len > +cap[1]) fail('สารบัญสกิลยาว ' + len + ' > ' + cap[1] + ' ตัวอักษร — AI จะไม่เห็นเล่มท้ายๆ (ย่อคำอธิบายหรือเพิ่มเพดานใน skill-lib.js)'); else ok();
  }
}

section('skill pointers (context-architecture audit: size, weak pointers, decision gates)');
if (exists('js/lib-health.js') && files.some(f => f.startsWith('skills/'))) {
  const vmx = require('vm'), cx = {};
  cx.window = cx;
  vmx.createContext(cx);
  vmx.runInContext(rd('js/lib-health.js'), cx, { filename: 'js/lib-health.js' });
  const keys = files.filter(f => f.startsWith('skills/'));
  const res = cx.ninoLibHealth.audit({ keys: () => keys, read: k => (exists(k) ? rd(k) : null) }, { root: exists('Skill.md') ? rd('Skill.md') : null });
  for (const i of res.issues) {
    if (i.level === 'red') fail(i.where + ' — ' + i.msg + (i.fix ? ' → ' + i.fix : ''));
    else warn(i.where + ' — ' + i.msg + (i.fix ? ' → ' + i.fix : ''));
  }
  if (!res.red) ok();
  console.log('  (หอสมุด ' + res.books + ' เล่ม: สีแดง ' + res.red + ' · สีเหลือง ' + res.yellow + ' · สีเขียว ' + res.green + ' — ดูเองด้วย `nino lib`)');
}

section('human-in-the-loop gates (charter)');
if (exists('github-agent.js')) {
  const ga = rd('github-agent.js'), prot = MN && MN.protectedRegex(ROOT);
  if (!prot) fail('github-agent.js: หา PROT ไม่เจอ');
  else {
    const must = ['android/signing/'];
    const lost = must.filter(f => !prot.test(f));
    if (lost.length) fail('ไฟล์ที่ต้องป้องกันหลุดจาก PROT ใน github-agent.js: ' + lost.join(', ')); else ok();
  }
  if (!/ps\.filter\(function\(p\)\{return PROT\.test\(p\);\}\)/.test(ga) || !/askUser\('NINO ขอ commit/.test(ga)) fail('github-agent.js: ด่านอนุมัติตอน gh_commit (PROT + askUser) หายไป'); else ok();
  if (!/isProtected:function/.test(ga)) fail('github-agent.js: ไม่ส่งออก ninoGH.isProtected'); else ok();
  const gm = /var KEY='nino-gh-config'/.test(ga);
  if (!gm) fail('github-agent.js: คีย์ config เปลี่ยน — ตรวจ self-upgrade.js/js/ota.js/js/nino-sys.js ที่อ่านคีย์เดียวกัน'); else ok();
  const rg = /repo:String\(c\.repo\|\|'([^']+)'\)/.exec(ga), rs = exists('self-upgrade.js') && /repo: '([^']+)'/.exec(rd('self-upgrade.js'));
  if (rg && rs && rg[1] !== rs[1]) fail('repo เริ่มต้นไม่ตรงกัน: github-agent.js=' + rg[1] + ' self-upgrade.js=' + rs[1]); else ok();
}
if (exists('js/modes-session.js') && !/window\.ninoGH\.isProtected/.test(rd('js/modes-session.js'))) fail('js/modes-session.js: ด่านโรลเพลย์ต้องใช้ ninoGH.isProtected (ห้ามลิสต์ซ้ำเอง)'); else ok();
if (exists('Skill.md')) {
  const sk = rd('Skill.md');
  if (sk.length > 6000) fail('Skill.md ยาว ' + sk.length + ' > 6000 ตัวอักษร — ถูกตัดตอนแนบพรอมต์ (nino-agent.js sbrief)'); else ok();
  if (!/^rev:\s*\d+\.\d+\.\d+/m.test(sk.slice(0, 400))) fail('Skill.md: ต้องมีบรรทัด "rev: x.y.z" ใน 400 ตัวอักษรแรก (ใช้ให้แอปรู้ว่ามีฉบับใหม่)'); else ok();
  if (/approved:true/.test(sk)) fail('Skill.md ยังเรียกคำอนุมัติ approved:true — ระบบใช้ confirm:true'); else ok();
  if (!/NOW\.md/.test(sk)) fail('Skill.md ต้องชี้ไป NOW.md'); else ok();
}
if (exists('version.js')) {
  const v = rd('version.js');
  if (!/NINO_GEN=\d+/.test(v)) fail('version.js: ไม่มี NINO_GEN'); else ok();
  if (exists('service-worker.js') && !/NINO_GEN/.test(rd('service-worker.js'))) fail('service-worker.js: ชื่อแคชต้องมี NINO_GEN'); else ok();
}

// ---- ประตูความจำและสุขอนามัย (รอบ 2026-12-12: state ค้างหลังโค้ด, คำอธิบายซ้ำ, เส้นทางเครื่องส่วนตัวหลุด) ----
const { execFileSync } = require('child_process');
const gitOut = a => { try { return execFileSync('git', ['-C', ROOT, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) { return null; } };
// ชุดเว็บของ OTA มีเฉพาะบางส่วนของรีโป ด่านที่ต้องใช้รีโปเต็มจะข้ามเมื่อไม่ครบ
const FULL_TREE = exists('tools/file-roles.json') && exists('HANDOFF.md') && exists('house/inbox.md') && exists('third_party/wllama/NOTICE.md');

section('house state: state.json ต้องตรงกับโค้ดที่ commit ล่าสุด');
{
  if (!exists('house/state.json')) fail('house/state.json หายไป');
  else if (gitOut(['rev-parse', '--git-dir']) === null) console.log('  (ข้าม: ROOT นี้ไม่ใช่ git repo)');
  else {
    const st = JSON.parse(rd('house/state.json'));
    const sha = st.git && st.git.head && st.git.head.fullSha;
    const hasParent = gitOut(['rev-parse', '-q', '--verify', 'HEAD^']) !== null;
    // state สร้างจากต้นไม้ก่อน commit จึงชี้ไปที่ HEAD^ เมื่อ commit นี้เป็นตัวอัปเดต state เอง
    const touched = hasParent && (gitOut(['diff', '--name-only', 'HEAD^', 'HEAD', '--', 'house/state.json']) || '').trim() !== '';
    const headSha = (gitOut(['rev-parse', 'HEAD']) || '').trim();
    const base = touched && sha !== headSha ? 'HEAD^' : 'HEAD';
    if (!sha) fail('house/state.json: ไม่มี git.head.fullSha');
    else if (gitOut(['cat-file', '-e', sha + '^{commit}']) === null) console.log('  (ข้าม: ไม่มี commit ' + sha.slice(0, 7) + ' ในสำเนานี้ ประวัติไม่เต็ม)');
    else if (gitOut(['merge-base', '--is-ancestor', sha, base]) === null) fail('house/state.json อ้าง commit ' + sha.slice(0, 7) + ' ที่ไม่อยู่ในประวัติของ ' + base);
    else {
      const EXCL = [':!house/state.json', ':!house/inbox.md', ':!house/connector.json', ':!house/CODEMAP.md', ':!HANDOFF.md', ':!CHANGES.md', ':!NOW.md', ':!ai/manifest.json', ':!home.json', ':!tools/file-roles.json', ':!README.md'];
      const changed = (gitOut(['diff', '--name-only', sha, base, '--', '.', ...EXCL]) || '').split('\n').filter(Boolean);
      if (changed.length) fail('house/state.json เก่ากว่าโค้ด: ' + changed.length + ' ไฟล์เปลี่ยนหลัง ' + sha.slice(0, 7) + ' (รัน node house/build.js --write แล้ว commit ไปพร้อมกัน): ' + changed.slice(0, 5).join(', '));
      else ok();
    }
  }
}

section('file-roles: ไม่มีคำอธิบายซ้ำ');
if (!FULL_TREE) console.log('  (ข้าม: ชุดนี้ไม่ใช่รีโปเต็ม เช่นชุดเว็บของ OTA)'); else {
  const fr = loadFileRoles(ROOT);
  const seen = new Map(), dup = [];
  for (const [k, v] of Object.entries(fr)) {
    if (typeof v !== 'string') continue;
    if (seen.has(v)) dup.push(k + ' = ' + seen.get(v)); else seen.set(v, k);
  }
  if (dup.length) fail('คำอธิบายซ้ำใน file-roles (ให้เขียนจากหัวไฟล์ของแต่ละไฟล์): ' + dup.slice(0, 5).join('; ')); else ok();
}

section('สุขอนามัย: ไม่มีเส้นทางเครื่องส่วนตัวในไฟล์ที่ติดตาม');
{
  const PRIV = /[A-Z]:[\\/]Users[\\/]|\/home\/claude\/|\/root\/\.claude\//;
  const hits = [];
  for (const f of files) {
    if (!/\.(md|js|json|html|yml|py|sh|txt)$/.test(f)) continue;
    if (/^(research|legacy)\//.test(f) || /node_modules/.test(f)) continue;
    let t; try { t = rd(f); } catch (e) { continue; }
    const m = PRIV.exec(t); if (m) hits.push(f + ' (' + m[0] + ')');
  }
  if (hits.length) fail('เส้นทางเครื่องส่วนตัวหลุดในไฟล์: ' + hits.slice(0, 5).join(', ')); else ok();
}

section('แผนที่โค้ด: house/CODEMAP.md ตรงกับโค้ดจริง');
if (!FULL_TREE) console.log('  (ข้าม: ชุดนี้ไม่ใช่รีโปเต็ม เช่นชุดเว็บของ OTA)'); else {
  const want = require('./gen-codemap.js').build(ROOT);
  if (!exists('house/CODEMAP.md')) fail('house/CODEMAP.md หายไป (รัน node tools/gen-codemap.js --write)');
  else if (rd('house/CODEMAP.md') !== want) fail('house/CODEMAP.md ไม่ตรงกับโค้ด (รัน node tools/gen-codemap.js --write แล้ว commit ไปพร้อมกัน)');
  else ok();
}

section('เส้นทางลัด (Router) ใน HANDOFF: ทุกเป้าหมายมีอยู่จริง');
if (!FULL_TREE) console.log('  (ข้าม: ชุดนี้ไม่ใช่รีโปเต็ม เช่นชุดเว็บของ OTA)'); else {
  const m = /^## Router[^\n]*\n([\s\S]*?)(?=^## )/m.exec(rd('HANDOFF.md'));
  if (!m) fail('HANDOFF.md ไม่มีหัวข้อ "## Router"');
  else {
    const targets = [...new Set([...m[1].matchAll(/`([^`\s]+)`/g)].map(x => x[1]).filter(t => /[\/.]/.test(t) && !/[*<>]/.test(t)))];
    const missing = targets.filter(t => !fs.existsSync(path.join(ROOT, t.replace(/\/$/, ''))));
    if (!targets.length) fail('Router ไม่มีเป้าหมายรูปแบบ `path`');
    else if (missing.length) fail('Router ชี้ไปที่ไม่มีอยู่จริง: ' + missing.join(', '));
    else ok();
  }
}

section('HANDOFF: แม่แบบตรวจก่อนปิดงานมี 5 ข้อ');
if (!FULL_TREE) console.log('  (ข้าม: ชุดนี้ไม่ใช่รีโปเต็ม เช่นชุดเว็บของ OTA)'); else {
  const m = /^## ตรวจก่อนปิดงาน[^\n]*\n([\s\S]*?)(?=^## )/m.exec(rd('HANDOFF.md'));
  const n = m ? (m[1].match(/^\d+\. /gm) || []).length : 0;
  if (n !== 5) fail('HANDOFF ต้องมีหัวข้อ "## ตรวจก่อนปิดงาน" และรายการเลข 5 ข้อ (พบ ' + n + ')'); else ok();
}

section('คิวงาน: แม่แบบ 4 ช่องมีอยู่และไม่ถูกนับเป็นงาน');
if (!FULL_TREE) console.log('  (ข้าม: ชุดนี้ไม่ใช่รีโปเต็ม เช่นชุดเว็บของ OTA)'); else {
  const text = rd('house/inbox.md');
  const { parseInbox } = require('../house/build.js');
  const r = parseInbox(text);
  const SLOTS = ['เป้าหมาย:', 'ไฟล์ในขอบเขต:', 'เกณฑ์ผ่าน:', 'สิ่งที่ห้ามแตะ:'];
  const leaked = r.open.filter(t => SLOTS.some(s => t.startsWith(s)));
  if (leaked.length) fail('แม่แบบ 4 ช่องถูกนับเป็นงานเปิด: ' + leaked.join(' / '));
  else if (!SLOTS.every(s => text.includes(s))) fail('house/inbox.md ไม่มีแม่แบบ 4 ช่องครบ');
  else ok();
}

section('wllama ที่ vendored: SHA-256 ตรง NOTICE และ wasm มีหัวไฟล์ถูกต้อง');
if (!FULL_TREE) console.log('  (ข้าม: ชุดนี้ไม่ใช่รีโปเต็ม เช่นชุดเว็บของ OTA)'); else {
  const crypto = require('crypto');
  const notice = rd('third_party/wllama/NOTICE.md');
  const pairs = [['third_party/wllama/esm/index.mjs', 'esm/index.mjs'], ['third_party/wllama/esm/wasm/wllama.wasm', 'esm/wasm/wllama.wasm']];
  for (const [file, key] of pairs) {
    if (!exists(file)) { fail(file + ' หายไป'); continue; }
    const re = new RegExp('SHA-256 ' + key.replace(/[.\/]/g, c => '\\' + c) + ': ([0-9a-f]{64})');
    const want = (notice.match(re) || [])[1];
    const buf = fs.readFileSync(path.join(ROOT, file));
    const got = crypto.createHash('sha256').update(buf).digest('hex');
    if (!want) fail('NOTICE.md ไม่มี SHA-256 ของ ' + key);
    else if (got !== want) fail(file + ' hash ไม่ตรง NOTICE (' + got.slice(0, 12) + ' ≠ ' + want.slice(0, 12) + ')');
    else ok();
    if (file.endsWith('.wasm')) {
      const magic = buf.subarray(0, 8).toString('hex');
      if (magic !== '0061736d01000000') fail(file + ' หัวไฟล์ไม่ใช่ wasm เวอร์ชัน 1 (' + magic + ')'); else ok();
    }
  }
}


section('same-task collaboration invariants');
if (!files.includes('tools/lanes.json')) {
  console.log('  (skipped: no full collaboration contract in this tree)');
} else {
  try {
    const config = JSON.parse(rd('tools/lanes.json'));
    const collaboration = config.collaboration || {};
    const peers = ['ChatGPT', 'Claude', 'Terminal Agent', 'PR #205-native systems'];
    const participants = new Set(collaboration.participants || []);
    if (!String(collaboration.participant_policy || '').includes('ระดับเดียวกัน') ||
        !String(collaboration.participant_policy || '').includes('ห้ามอนุมานสิทธิ์')) {
      fail('participant policy must preserve peer parity and reject login-based authority inference');
    } else ok();
    for (const peer of peers) {
      if (!participants.has(peer)) fail('same-task collaboration is missing first-class peer: ' + peer);
      else ok();
    }
    const requiredFields = ['task_id', 'objective', 'acceptance_criteria', 'base_sha', 'target_branch'];
    const contract = new Set(collaboration.task_contract || []);
    for (const field of requiredFields) {
      if (!contract.has(field)) fail('same-task contract is missing ' + field);
      else ok();
    }
    if (collaboration.mode !== 'same-task' ||
        !String(collaboration.objective_policy || '').includes('objective เดียวกัน') ||
        !String(collaboration.objective_policy || '').includes('ห้ามแยก')) {
      fail('collaboration must preserve one shared objective and forbid task splitting');
    } else ok();
    if (!String(collaboration.parallel_policy || '').includes('งานเดียวกัน') ||
        !String(collaboration.parallel_policy || '').includes('ตรวจทาน')) {
      fail('parallel collaboration must include same-task cross-review');
    } else ok();
    if (!String(collaboration.write_policy || '').includes('จองระดับไฟล์หรือฟังก์ชัน') ||
        !String(collaboration.write_policy || '').includes('หนึ่งผู้เขียน')) {
      fail('write reservations must prevent collisions only, not partition the task');
    } else ok();
    if (!String(collaboration.verification_policy || '').includes('exact same head SHA')) {
      fail('collaboration evidence must refer to the exact same head SHA');
    } else ok();
    const lifecycle = ['posted', 'fetched', 'injected', 'acknowledged', 'completed'];
    if (!lifecycle.every(state => String(collaboration.shared_transport || '').includes(state))) {
      fail('shared transport must distinguish posted/fetched/injected/acknowledged/completed');
    } else ok();
    if (files.includes('tools/merge-guard.sh') && process.platform !== 'win32') {
      try {
        execFileSync('bash', ['-n', path.join(ROOT, 'tools/merge-guard.sh')], {
          cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']
        });
        ok();
      } catch (error) {
        fail('merge-guard.sh shell syntax check failed');
      }
    }
    if (files.includes('tools/lane-check.py')) {
      try {
        const output = execFileSync('python3', ['-I', path.join(ROOT, 'tools/lane-check.py'), '--self-test'], {
          cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']
        });
        if (!output.includes('lane-check self-test: PASS')) fail('lane-check self-test did not report PASS');
        else ok();
      } catch (error) {
        fail('lane-check self-test failed: ' + (error.status === undefined ? 'could not execute Python self-test' : 'exit code ' + error.status));
      }
    }
    for (const [name, group] of Object.entries(config.lanes || {})) {
      const peersText = group.collaborators || '';
      if (!peers.every(peer => peersText.includes(peer))) fail(name + ': technical path group demotes a first-class peer');
      else ok();
      if (!peersText.includes('ไม่ใช่เจ้าของ task')) fail(name + ': path grouping must not assign task ownership');
      else ok();
      if (!Array.isArray(group.paths) || group.paths.length === 0) fail(name + ': missing technical path patterns');
      else ok();
    }
  } catch (error) {
    fail('same-task collaboration contract could not be validated: ' + error.message);
  }
}

section('file guardrails: policy and existing protected-path gate');
{
  const agent = rd('github-agent.js');
  const runtimeMarkers = [
    "async function guardPath(",
    "await guardStagePath(p,'stage edit')",
    "await guardStagePath(p,'stage create')",
    "await guardStagePath(p,'stage delete')",
    "await guardStagePath(p,'stage restore')",
    "await guardStagePath(f,'stage move source')",
    "await guardStagePath(t,'stage move destination')",
    "return guardStagePath(pp,'stage text')",
    "guardPath(ps[gi],'commit',false)",
    "policy.principles.preserve_existing_behavior!==true",
    "policy.principles.generated_files_are_not_hand_edited!==true",
    "!policy.review_rules",
    "typeof policy.review_rules[k]!=='string'",
    "File Guardrails ต้องตรวจยืนยันไฟล์สำคัญ/ไม่รู้จักก่อน commit"
  ];
  for (const marker of runtimeMarkers) {
    if (agent.includes(marker)) ok(); else fail('github-agent.js: missing runtime File Guardrails contract — ' + marker);
  }
}

{
  if (!exists('tools/file-guardrails.json')) {
    if (exists('tools/file-roles.json')) fail('repository tree has file roles but is missing tools/file-guardrails.json');
    else console.log('  (skipped: packaged web tree intentionally excludes tools/ policy files)');
  } else {
    try {
      const guardrails = require('./file-guardrails.js');
      const result = guardrails.load(ROOT);
      if (result.errors.length) result.errors.forEach(message => fail('file guardrails: ' + message));
      else { guardrails.selfTest(); ok(); }
    } catch (error) {
      fail('file guardrails could not be loaded or validated: ' + error.message);
    }
  }
}

console.log('\n' + (bad ? '✗ ' + bad + ' problem(s)' : '✓ all clear') + ' (' + checks + ' checks)');
process.exit(bad ? 1 : 0);
