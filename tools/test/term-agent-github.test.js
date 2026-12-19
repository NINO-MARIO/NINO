// Terminal Agent: อ่าน Repository ผ่าน GitHub API แบบ read-only และส่งผลกลับให้ Gemini
// รัน: node tools/test/term-agent-github.test.js
const H = require('./harness.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('  FAIL: ' + n); } }

(async () => {
  console.log('== Terminal Agent อ่าน Repository ผ่าน GitHub');
  const h = await H.start();
  const P = h.page;
  const originalWaitForFunction = P.waitForFunction.bind(P);
  P.waitForFunction = async function (fn, ...args) {
    try { return await originalWaitForFunction(fn, ...args); }
    catch (e) {
      let pageState = null;
      try { pageState = await P.evaluate(() => ({
        outputTail: (document.querySelector('#nino-console .nc-out') && document.querySelector('#nino-console .nc-out').textContent || '').slice(-2500),
        calls: (window.__agentCalls || []).slice(-2).map(c => JSON.stringify(c.contents).slice(-1200)),
        replyIndex: window.__agentReplyIndex,
        configured: !!(window.ninoGH && window.ninoGH.configured()),
        tools: window.ninoGH && window.ninoGH.tools
      })); } catch (captureError) { pageState = { captureError: String(captureError) }; }
      console.log('  DIAGNOSTIC waitForFunction timeout: ' + JSON.stringify({ expression: String(fn), pageState, apiRequests, pageErrors: h.errors, consoleErrors: h.logs.slice(-10) }));
      throw e;
    }
  };
  const apiRequests = [];
  let transientCommitFailures = 1, persistentCommitFailures = 0;
  let activeCommitSha = 'commit-test-1', activeTreeSha = 'tree-test-1';
  let activeReadmeSha = 'blob-readme-1', activeReadmeText = '# NINO test repository\n## Architecture\nRepository read works.\n';
  let missingReadmeBlob = false;
  const longLine = 'A'.repeat(12050) + 'NINO_LONG_LINE_TAIL';
  const secretGitHubToken = 'ghp_' + 'A'.repeat(36);
  const secretApiValue = 'nino_dummy_api_key_123456789';
  const secretGoogleValue = 'AIza' + 'J'.repeat(36);
  const secretBearerValue = 'nino_bearer_secret_value_123456789';
  const secretOpenAiValue = 'sk-proj-' + 'B'.repeat(28);
  const secretSlackValue = 'xoxb-' + 'C'.repeat(24);
  const secretAwsValue = 'AKIA' + 'D'.repeat(16);
  const secretJwtValue = 'eyJ' + 'E'.repeat(12) + '.eyJ' + 'F'.repeat(12) + '.' + 'G'.repeat(12);
  const secretPrivateKey = '-----BEGIN PRIVATE KEY-----\n' + 'H'.repeat(40) + '\n-----END PRIVATE KEY-----';
  const secretText = 'GITHUB_TOKEN=' + secretGitHubToken + '\nNINO_API_KEY=' + secretApiValue + '\nGOOGLE_API_KEY=' + secretGoogleValue + '\nAuthorization: Bearer ' + secretBearerValue + '\nOPENAI_API_KEY=' + secretOpenAiValue + '\nSLACK_TOKEN=' + secretSlackValue + '\nAWS_ACCESS_KEY=' + secretAwsValue + '\nJWT=' + secretJwtValue + '\n' + secretPrivateKey + '\n';
  await P.route('https://api.github.com/**', async route => {
    const u = new URL(route.request().url());
    const method = route.request().method();
    apiRequests.push({ method, path: u.pathname, search: u.search, authorization: route.request().headers()['authorization'] || '' });
    if (method !== 'GET') return route.fulfill({ status: 405, body: 'read-only test server' });
    if (u.pathname.endsWith('/commits/main') && persistentCommitFailures > 0) {
      persistentCommitFailures--;
      return route.abort('connectionreset');
    }
    if (u.pathname.endsWith('/commits/main') && transientCommitFailures > 0) {
      transientCommitFailures--;
      return route.abort('connectionreset');
    }
    if (u.pathname.endsWith('/commits/main')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ sha: activeCommitSha, commit: { tree: { sha: activeTreeSha } } }) });
    }
    if (u.pathname.endsWith('/git/trees/' + activeTreeSha) && u.searchParams.get('recursive') === '1') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ sha: activeTreeSha, truncated: false, tree: [
        { path: 'README.md', type: 'blob', sha: activeReadmeSha, size: activeReadmeText.length },
        { path: 'src', type: 'tree', sha: 'tree-src-1' },
        { path: 'config', type: 'tree', sha: 'tree-config-1' },
        { path: 'config/example.env', type: 'blob', sha: 'blob-secrets-1', size: 1024 },
        { path: 'src/app.js', type: 'blob', sha: 'blob-app-1', size: 20 },
        { path: 'src/template-broken.js', type: 'blob', sha: 'blob-template-broken-1', size: 40 },
        { path: 'src/template-valid.js', type: 'blob', sha: 'blob-template-valid-1', size: 100 },
        { path: 'src/syntax-broken.js', type: 'blob', sha: 'blob-syntax-broken-1', size: 25 },
        { path: 'src/module.js', type: 'blob', sha: 'blob-module-1', size: 60 },
        { path: 'src/page-valid.html', type: 'blob', sha: 'blob-page-valid-1', size: 150 },
        { path: 'src/page-broken.html', type: 'blob', sha: 'blob-page-broken-1', size: 60 },
        { path: 'src/page-unclosed.html', type: 'blob', sha: 'blob-page-unclosed-1', size: 40 },
        { path: 'long.txt', type: 'blob', sha: 'blob-long-1', size: 12069 }
      ] }) });
    }
    if (u.pathname.endsWith('/git/blobs/blob-secrets-1')) {
      return route.fulfill({ status: 200, contentType: 'text/plain; charset=utf-8', body: secretText });
    }
    if (u.pathname.endsWith('/git/blobs/blob-app-1')) {
      return route.fulfill({ status: 200, contentType: 'text/plain; charset=utf-8', body: "const note = 'Repository needle';\n" });
    }
    if (u.pathname.endsWith('/git/blobs/blob-template-broken-1')) {
      return route.fulfill({ status: 200, contentType: 'text/plain; charset=utf-8', body: 'const message = `result: ${call(}`;\n' });
    }
    if (u.pathname.endsWith('/git/blobs/blob-template-valid-1')) {
      return route.fulfill({ status: 200, contentType: 'text/plain; charset=utf-8', body: 'const message = `outer ${wrap(`inner ${call({ ok: true })}`)}`;\n' });
    }
    if (u.pathname.endsWith('/git/blobs/blob-syntax-broken-1')) {
      return route.fulfill({ status: 200, contentType: 'text/plain; charset=utf-8', body: 'const broken = ;\n' });
    }
    if (u.pathname.endsWith('/git/blobs/blob-module-1')) {
      return route.fulfill({ status: 200, contentType: 'text/plain; charset=utf-8', body: "import { value } from './value.js';\nexport const result = value;\n" });
    }
    if (u.pathname.endsWith('/git/blobs/blob-page-valid-1')) {
      return route.fulfill({ status: 200, contentType: 'text/plain; charset=utf-8', body: '<!doctype html>\n<script>const first = 1;</script>\n<script>window.second = first + 1;</script>\n<script src="/app.js"></script>\n' });
    }
    if (u.pathname.endsWith('/git/blobs/blob-page-broken-1')) {
      return route.fulfill({ status: 200, contentType: 'text/plain; charset=utf-8', body: '<script>const broken = ;</script>\n' });
    }
    if (u.pathname.endsWith('/git/blobs/blob-page-unclosed-1')) {
      return route.fulfill({ status: 200, contentType: 'text/plain; charset=utf-8', body: '<script>window.ready = true;\n' });
    }
    if (u.pathname.endsWith('/git/blobs/blob-long-1')) {
      return route.fulfill({ status: 200, contentType: 'text/plain; charset=utf-8', body: longLine });
    }
    if (u.pathname.endsWith('/git/blobs/' + activeReadmeSha)) {
      if (missingReadmeBlob) return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ message: 'Not Found' }) });
      return route.fulfill({ status: 200, contentType: 'text/plain; charset=utf-8', body: activeReadmeText });
    }
    return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ message: 'unexpected test URL: ' + u.pathname }) });
  });
  await P.goto(h.base + '/chat.html', { waitUntil: 'load' });
  await sleep(1200);
  await P.evaluate(() => {
    localStorage.setItem('nino-gh-config', JSON.stringify({ owner: 'test-owner', repo: 'NINO', branch: 'main', token: 'test-token' }));
    window.__agentCalls = [];
    window.__agentReplyIndex = 0;
    window.__agentReplies = [
      'กำลังสำรวจ Repository\nGH: gh_tree {"depth":2}',
      'กำลังอ่าน README\nGH: gh_read {"path":"README.md","startLine":1,"endLine":3}',
      'อ่าน README สำเร็จ: Repository read works.\nGH: gh_read {"path":"long.txt","startLine":1}',
      'พบว่าบรรทัดยาวเกินขีดจำกัด ขออ่านคอลัมน์ที่เหลือ\nGH: gh_read {"path":"long.txt","startLine":1,"startCol":10000}',
      'อ่านบรรทัดยาวต่อจนครบแล้ว: NINO_LONG_LINE_TAIL'
    ];
    window.geminiGenerate = async o => {
      window.__agentCalls.push(o);
      return window.__agentReplies[window.__agentReplyIndex++] || 'จบการตรวจ';
    };
  });
  await P.evaluate(() => ninoConsole.open('terminal'));
  await sleep(300);
  await P.evaluate(() => {
    const f = document.querySelector('#nino-console .nc-in');
    const i = f.querySelector('input');
    i.value = 'agent ตรวจสอบ README ของ Repository';
    f.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
  });
  await P.waitForFunction(() => document.querySelector('#nino-console .nc-out').textContent.includes('NINO_LONG_LINE_TAIL'), null, { timeout: 10000 });
  const state = await P.evaluate(() => ({
    calls: window.__agentCalls.map(c => JSON.stringify(c.contents)),
    output: document.querySelector('#nino-console .nc-out').textContent,
    commandCards: document.querySelectorAll('#nino-console .nc-agent').length,
    configured: window.ninoGH.configured()
  }));
  ok(state.configured, 'configured GitHub connection is recognized');
  ok(state.calls.length === 5, 'Gemini receives tree, README, long-line read, continuation, and final synthesis');
  ok(state.calls[1] && state.calls[1].includes('README.md') && state.calls[1].includes('src/'), 'tree result is returned to Gemini before the next turn');
  ok(state.calls[2] && state.calls[2].includes('Repository read works.'), 'file contents are returned to Gemini before final synthesis');
  ok(state.output.includes('Repository read works.'), 'README contents are displayed in Terminal');
  ok(state.calls[3] && state.calls[3].includes('LINE_CONTENT_INCOMPLETE') && state.calls[3].includes('nextStartCol=10000'), 'Terminal tells Gemini the exact column needed to continue a clipped long line');
  ok(state.calls[3] && state.calls[3].includes('CONTROL_MARKERS_FROM_FULL_RESULT'), 'history trimming preserves the control-marker summary from a large tool result');
  ok(state.calls[3] && state.calls[3].includes('LINE_CONTENT_TRUNCATED'), 'history trimming retains the exact long-line truncation marker');
  ok(state.calls[4] && state.calls[4].includes('NINO_LONG_LINE_TAIL'), 'Gemini receives the remaining long-line content before final synthesis');
  ok(state.output.includes('NINO_LONG_LINE_TAIL'), 'final long-line continuation is displayed in Terminal');
  ok(apiRequests.length >= 4 && apiRequests.every(r => r.method === 'GET'), 'GitHub repository inspection uses GET requests only');
  ok(apiRequests.some(r => r.path.endsWith('/git/blobs/blob-long-1')), 'long-line file is fetched from the GitHub blob API');
  ok(apiRequests.filter(r => r.path.endsWith('/commits/main')).length >= 2, 'a transient GitHub network failure is retried and recovered');
  ok(state.commandCards === 0, 'Repository inspection does not create Shell RUN command cards');

  // gh_outline ต้องคืนบรรทัดจริง ไม่ใช่ตัวอักษร backslash+n และต้องนับบรรทัดจากไฟล์จริง
  await P.evaluate(() => {
    window.__agentReplyIndex = 0;
    window.__agentReplies = [
      'ขอโครงสร้าง README\nGH: gh_outline {"path":"README.md"}',
      'ได้รับ outline ของ README แล้ว'
    ];
  });
  const outlineCallStart = await P.evaluate(() => window.__agentCalls.length);
  await P.evaluate(() => {
    const f = document.querySelector('#nino-console .nc-in'), i = f.querySelector('input');
    i.value = 'agent ขอ outline ของ README';
    f.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
  });
  await P.waitForFunction(n => window.__agentCalls.length >= n + 2, outlineCallStart, { timeout: 10000 });
  const outlineResult = await P.evaluate(n => JSON.stringify(window.__agentCalls[n + 1] && window.__agentCalls[n + 1].contents), outlineCallStart);
  ok(outlineResult.includes('OUTLINE README.md 4 บรรทัด'), 'gh_outline reports the real source line count');
  ok(outlineResult.includes('L1 # NINO test repository') && outlineResult.includes('L2 ## Architecture'), 'gh_outline returns each Markdown heading');
  ok(outlineResult.includes('\\nL2 ## Architecture'), 'gh_outline separates outline entries with an actual newline');
  ok(!outlineResult.includes('\\\\nL2 ## Architecture'), 'gh_outline does not emit a literal backslash-n separator');

  // gh_grep อ่านหลายไฟล์: ใช้ commit/tree ใหม่เพื่อให้ fixture README เปลี่ยนตาม snapshot จริง
  activeCommitSha = 'commit-test-grep';
  activeTreeSha = 'tree-test-grep';
  activeReadmeSha = 'blob-readme-grep';
  activeReadmeText = '# NINO test repository\nRepository needle read works.\n';
  await P.evaluate(() => {
    window.__agentReplyIndex = 0;
    window.__agentReplies = [
      'ค้นคำว่า needle ใน Repository\nGH: gh_grep {"pattern":"needle","max":10}',
      'พบ needle ในหลายไฟล์แล้ว'
    ];
  });
  const grepCallStart = await P.evaluate(() => window.__agentCalls.length);
  await P.evaluate(() => {
    const f = document.querySelector('#nino-console .nc-in'), i = f.querySelector('input');
    i.value = 'agent ค้น needle ในทุกไฟล์';
    f.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
  });
  await P.waitForFunction(n => window.__agentCalls.length >= n + 2, grepCallStart, { timeout: 15000 });
  const grepResult = await P.evaluate(n => window.__agentCalls.slice(n).map(c => JSON.stringify(c.contents)), grepCallStart);
  ok(grepResult[1] && grepResult[1].includes('hits=2'), 'gh_grep returns both matching files without concurrent tree-epoch failures');
  ok(grepResult[1] && grepResult[1].includes('README.md') && grepResult[1].includes('src/app.js'), 'gh_grep scans and returns matches from distinct repository paths');
  ok(grepResult[1] && !grepResult[1].includes('READ_FAILED'), 'gh_grep does not report false read failures while scanning multiple files');
  ok(grepResult[1] && /hits=2 ไฟล์ที่ค้น \d+\/\d+\]\\nREADME\.md:2:/.test(grepResult[1]) && grepResult[1].includes('README.md:2: Repository needle read works.\\nsrc/app.js:1: const note'), 'gh_grep uses real newline separators for its header and cross-file hits');
  // gh_grep ต้องปฏิเสธ regex ที่อาจ backtrack หนัก ก่อนอ่านไฟล์หรือยิง GitHub API
  const grepUnsafeGroup = await P.evaluate(async () => await window.ninoGH.run('gh_grep', { pattern: '(a+)+  await P.evaluate(() => {
    window.__agentReplyIndex = 0;
    window.__agentReplies = [
      'ตรวจ Repository ต่อ\nGH: gh_tree {"depth":1}\nRUN: echo SHOULD_NOT_RUN',
      'ได้รับผล GitHub แล้ว จะไม่รันคำสั่ง Shell ที่ปะปนมา'
    ];
  });
  const mixedCallStart = await P.evaluate(() => window.__agentCalls.length);
  await P.evaluate(() => {
    const f = document.querySelector('#nino-console .nc-in'), i = f.querySelector('input');
    i.value = 'agent ทดสอบการแยก GH กับ RUN';
    f.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
  });
  await P.waitForFunction(n => window.__agentCalls.length >= n + 2, mixedCallStart, { timeout: 10000 });
  const mixed = await P.evaluate(n => ({
    last: JSON.stringify(window.__agentCalls[n + 1] && window.__agentCalls[n + 1].contents),
    cards: document.querySelectorAll('#nino-console .nc-agent').length
  }), mixedCallStart);
  ok(mixed.last && mixed.last.includes('แยกการอ่าน Repository ออกจากคำสั่ง Shell'), 'mixed GH/RUN response returns the isolation warning to Gemini');
  ok(!mixed.last || !mixed.last.includes('SHOULD_NOT_RUN'), 'mixed GH/RUN command is not passed as a Shell execution request');
  ok(mixed.cards === 0, 'mixed GH/RUN response creates no Shell RUN command card');

  // เปลี่ยน HEAD/Tree ของ branch หลัง cache ถูกสร้าง: ต้องอ่านเนื้อหาเวอร์ชันใหม่ ไม่ใช้ cache เก่า
  activeCommitSha = 'commit-test-2';
  activeTreeSha = 'tree-test-2';
  activeReadmeSha = 'blob-readme-2';
  activeReadmeText = '# NINO updated repository\nRepository version 2 is current.\n';
  await P.evaluate(() => {
    window.__agentReplyIndex = 0;
    window.__agentReplies = [
      'ตรวจ README หลัง branch เปลี่ยนแล้ว\nGH: gh_read {"path":"README.md","startLine":1,"endLine":3}',
      'อ่าน README จาก commit ล่าสุดเรียบร้อย'
    ];
  });
  const cacheCallStart = await P.evaluate(() => window.__agentCalls.length);
  await P.evaluate(() => {
    const f = document.querySelector('#nino-console .nc-in'), i = f.querySelector('input');
    i.value = 'agent อ่าน README หลังมี commit ใหม่บน branch';
    f.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
  });
  await P.waitForFunction(n => window.__agentCalls.length >= n + 2, cacheCallStart, { timeout: 10000 });
  const freshRead = await P.evaluate(n => ({
    calls: window.__agentCalls.slice(n).map(c => JSON.stringify(c.contents))
  }), cacheCallStart);
  ok(freshRead.calls[1] && freshRead.calls[1].includes('Repository version 2 is current.'), 'branch HEAD change invalidates the old tree/blob cache before the next read');
  ok(apiRequests.some(r => r.path.endsWith('/git/trees/tree-test-2') && r.search === '?recursive=1'), 'new branch commit loads its new Git tree');
  ok(apiRequests.some(r => r.path.endsWith('/git/blobs/blob-readme-2')), 'new branch commit fetches the updated README blob');

  // GitHub API ตอบ 404 ตอนอ่าน Blob: ต้องรายงานข้อผิดพลาด ไม่แปลว่าไฟล์ว่างหรือ fallback ไป Shell
  activeCommitSha = 'commit-test-3';
  activeTreeSha = 'tree-test-3';
  activeReadmeSha = 'blob-missing-3';
  missingReadmeBlob = true;
  await P.evaluate(() => {
    window.__agentReplyIndex = 0;
    window.__agentReplies = [
      'อ่าน README เพื่อตรวจข้อมูลล่าสุด\nGH: gh_read {"path":"README.md","startLine":1}',
      'GitHub แจ้งว่าอ่าน Blob ไม่ได้ จึงยังสรุปเนื้อหาไม่ได้'
    ];
  });
  const missingCallStart = await P.evaluate(() => window.__agentCalls.length);
  await P.evaluate(() => {
    const f = document.querySelector('#nino-console .nc-in'), i = f.querySelector('input');
    i.value = 'agent อ่าน README แต่ GitHub ตอบ 404';
    f.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
  });
  await P.waitForFunction(n => window.__agentCalls.length >= n + 2, missingCallStart, { timeout: 10000 });
  const missingBlob = await P.evaluate(n => ({
    calls: window.__agentCalls.slice(n).map(c => JSON.stringify(c.contents)),
    cards: document.querySelectorAll('#nino-console .nc-agent').length
  }), missingCallStart);
  ok(missingBlob.calls[1] && missingBlob.calls[1].includes('404') && missingBlob.calls[1].includes('ไม่พบ'), 'GitHub Blob 404 is returned to Gemini as an explicit read failure');
  ok(missingBlob.cards === 0, 'GitHub Blob 404 does not fall back to Shell RUN');
  
  // ข้อมูล credential ในไฟล์ Repository ต้องถูกปกปิดก่อนแสดงผลและก่อนส่งกลับเข้า Gemini
  // Read the complete 12-line fixture so every provider format reaches the redaction boundary.
  // Includes the Google-specific API key prefix as well as generic named credentials.
  await P.evaluate(() => {
    localStorage.setItem('nino-gh-config', JSON.stringify({ owner: 'test-owner', repo: 'NINO', branch: 'main', token: 'test-token' }));
    window.__agentReplyIndex = 0;
    window.__agentReplies = [
      'อ่านไฟล์ตัวอย่าง config เพื่อตรวจ secret handling\nGH: gh_read {"path":"config/example.env","startLine":1,"endLine":12}',
      'อ่านไฟล์แล้ว โดย credential ถูกปกปิดก่อนนำไปวิเคราะห์'
    ];
  });
  const secretCallStart = await P.evaluate(() => window.__agentCalls.length);
  await P.evaluate(() => {
    const f = document.querySelector('#nino-console .nc-in'), i = f.querySelector('input');
    i.value = 'agent ตรวจไฟล์ config/example.env และตรวจการปกปิด credentials';
    f.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
  });
  await P.waitForFunction(n => window.__agentCalls.length >= n + 2 &&
    document.querySelector('#nino-console .nc-out').textContent.includes('REDACTED'),
    secretCallStart, { timeout: 10000 });
  const secretState = await P.evaluate(n => ({
    calls: window.__agentCalls.slice(n).map(c => JSON.stringify(c.contents)),
    output: document.querySelector('#nino-console .nc-out').textContent
  }), secretCallStart);
  const secretPayload = secretState.calls.join('\\n');
  const rawCredentials = [secretGitHubToken, secretApiValue, secretGoogleValue, secretBearerValue, secretOpenAiValue, secretSlackValue, secretAwsValue, secretJwtValue, 'H'.repeat(40)];
  ok(secretState.output.includes('[REDACTED TOKEN]'), 'GitHub and Bearer tokens are redacted in Terminal output');
  ok(secretState.output.includes('[REDACTED API KEY]') && secretState.output.includes('[REDACTED ACCESS KEY]'), 'provider API and access keys are redacted in Terminal output');
  ok(secretState.output.includes('[REDACTED PRIVATE KEY]') && secretState.output.includes('[REDACTED JWT]'), 'private keys and JWTs are redacted in Terminal output');
  ok(secretState.output.includes('[REDACTED]'), 'key-value credentials are redacted in Terminal output');
  ok(secretState.output.includes('GOOGLE_API_KEY=[REDACTED API KEY]') && secretState.output.includes('OPENAI_API_KEY=[REDACTED API KEY]'), 'provider-specific API key markers remain intact after generic key-value redaction');
  ok(rawCredentials.every(v => !secretState.output.includes(v)), 'Terminal output never exposes any raw fixture credential');
  ok(secretPayload.includes('[REDACTED TOKEN]') && secretPayload.includes('[REDACTED API KEY]'), 'redacted GitHub file content is what Gemini receives');
  ok(secretPayload.includes('[REDACTED PRIVATE KEY]') && secretPayload.includes('[REDACTED JWT]'), 'redacted private keys and JWTs are forwarded as markers only');
  ok(rawCredentials.every(v => !secretPayload.includes(v)), 'no raw fixture credential enters Gemini history');

  // ข้อความที่ผู้ใช้พิมพ์เองต้องถูกปกปิดทั้งบรรทัด echo และ Gemini request
  await P.evaluate(() => {
    window.__agentReplyIndex = 0;
    window.__agentReplies = ['รับคำขอทดสอบแล้ว'];
  });
  const typedSecretCallStart = await P.evaluate(() => window.__agentCalls.length);
  await P.evaluate(token => {
    const f = document.querySelector('#nino-console .nc-in'), i = f.querySelector('input');
    i.value = 'agent inspect ' + token;
    f.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
  }, secretGitHubToken);
  await P.waitForFunction(n => window.__agentCalls.length >= n + 1 &&
    document.querySelector('#nino-console .nc-out').textContent.includes('[REDACTED TOKEN]'),
    typedSecretCallStart, { timeout: 10000 });
  const typedSecretState = await P.evaluate(n => ({
    calls: window.__agentCalls.slice(n).map(c => JSON.stringify(c.contents)),
    output: document.querySelector('#nino-console .nc-out').textContent
  }), typedSecretCallStart);
  ok(typedSecretState.output.includes('[REDACTED TOKEN]'), 'user-entered credential is redacted in the echoed Terminal command');
  ok(!typedSecretState.output.includes(secretGitHubToken), 'raw user-entered credential never appears in Terminal output');
  ok(typedSecretState.calls.every(v => !v.includes(secretGitHubToken)), 'raw user-entered credential never enters Gemini request history');

  // Android Native Vault migration: GitHub token ต้องถูกย้ายออกจาก localStorage และไม่ส่งผ่าน JavaScript fetch options
  activeCommitSha = 'commit-vault-1';
  activeTreeSha = 'tree-vault-1';
  await P.evaluate(() => {
    window.__nativeVault = {};
    window.__nativeFetchCalls = [];
    window.ninoNative = {
      keyVault: true, bridgeLevel: 9,
      vaultSet: async (name, value) => { window.__nativeVault[name] = value; },
      vaultHas: async name => Object.prototype.hasOwnProperty.call(window.__nativeVault, name),
      vaultDel: async name => { delete window.__nativeVault[name]; }
    };
    window.ninoFetch = async (url, opts) => {
      window.__nativeFetchCalls.push({ url, authVault: opts.authVault || '', headers: Object.assign({}, opts.headers || {}) });
      const headers = new Headers(opts.headers || {});
      if (opts.authVault) headers.set('Authorization', 'Bearer ' + (window.__nativeVault[opts.authVault] || ''));
      return fetch(url, { method: opts.method || 'GET', headers, body: opts.body || undefined, cache: 'no-store' });
    };
    localStorage.setItem('nino-gh-config', JSON.stringify({ owner: 'test-owner', repo: 'NINO', branch: 'main', token: 'test-token-native-vault' }));
    window.dispatchEvent(new Event('ninoKeyVault'));
  });
  await P.waitForFunction(() => {
    const c = JSON.parse(localStorage.getItem('nino-gh-config') || '{}');
    return c.token === '••••(ตู้นิรภัย)' && window.__nativeVault.github_token === 'test-token-native-vault';
  }, null, { timeout: 10000 });
  const vaultRequestStart = apiRequests.length;
  const vaultRead = await P.evaluate(async () => {
    const tree = await window.ninoGH.ensureTree();
    return {
      tree: !!tree,
      config: JSON.parse(localStorage.getItem('nino-gh-config') || '{}'),
      vault: window.__nativeVault.github_token,
      nativeCalls: window.__nativeFetchCalls.slice()
    };
  });
  const vaultRequests = apiRequests.slice(vaultRequestStart);
  ok(vaultRead.config.token === '••••(ตู้นิรภัย)', 'Android GitHub config stores only the vault placeholder in localStorage');
  ok(vaultRead.vault === 'test-token-native-vault', 'GitHub token is persisted in the native vault');
  ok(vaultRead.tree && vaultRequests.length >= 2, 'GitHub Agent can read the repository through the native vault transport');
  ok(vaultRead.nativeCalls.length >= 2 && vaultRead.nativeCalls.every(c => c.authVault === 'github_token' && !JSON.stringify(c.headers).includes('test-token-native-vault')), 'raw GitHub token never enters JavaScript native-fetch options');
  ok(vaultRequests.every(r => r.authorization === 'Bearer test-token-native-vault'), 'native transport attaches the vaulted token to GitHub requests');
  ok(!JSON.stringify(vaultRead.config).includes('test-token-native-vault'), 'GitHub token is absent from persisted GitHub config');

  // หาก Repository/Branch เปลี่ยนระหว่างตรวจ Vault ต้องยกเลิกก่อนส่งคำขอด้วย Token
  const raceRequestsBefore = apiRequests.length;
  const raceFetchesBefore = await P.evaluate(() => window.__nativeFetchCalls.length);
  const vaultRace = await P.evaluate(async () => {
    let entered = false, release;
    const original = window.ninoNative.vaultHas;
    window.ninoNative.vaultHas = () => {
      entered = true;
      return new Promise(resolve => { release = () => resolve(true); });
    };
    const pending = window.ninoGH.ensureTree();
    for (let i = 0; i < 40 && !entered; i++) await new Promise(resolve => setTimeout(resolve, 5));
    const c = JSON.parse(localStorage.getItem('nino-gh-config') || '{}');
    c.branch = 'stale-branch';
    localStorage.setItem('nino-gh-config', JSON.stringify(c));
    if (release) release();
    const result = await pending;
    window.ninoNative.vaultHas = original;
    c.branch = 'main';
    localStorage.setItem('nino-gh-config', JSON.stringify(c));
    return { tree: !!result, nativeFetches: window.__nativeFetchCalls.length, entered };
  });
  ok(vaultRace.entered, 'stale-scope regression pauses during native vault verification');
  ok(!vaultRace.tree, 'Repository/Branch change during vault verification cancels the stale read');
  ok(vaultRace.nativeFetches === raceFetchesBefore && apiRequests.length === raceRequestsBefore, 'stale repository scope sends no request with the vaulted GitHub token');

  // หากค่าใน Vault หาย/ถอดรหัสไม่ได้ ต้อง fail closed ไม่ส่งคำขอแบบ anonymous
  const missingVaultFetches = await P.evaluate(() => {
    const before = window.__nativeFetchCalls.length;
    delete window.__nativeVault.github_token;
    return before;
  });
  const missingVaultTree = await P.evaluate(async () => {
    const result = await window.ninoGH.ensureTree();
    return { tree: !!result, fetches: window.__nativeFetchCalls.length };
  });
  ok(!missingVaultTree.tree && missingVaultTree.fetches === missingVaultFetches, 'missing GitHub vault token fails closed before native network transport');
  await P.evaluate(() => { window.__nativeVault.github_token = 'test-token-native-vault'; });

  // Bridge API 9 must never fall back to JavaScript Authorization when Vault capability is incomplete.
  const partialVaultRequests = apiRequests.length;
  const partialVaultFetches = await P.evaluate(() => window.__nativeFetchCalls.length);
  const partialVault = await P.evaluate(async () => {
    window.ninoNative.keyVault = false;
    const result = await window.ninoGH.ensureTree();
    return { tree: !!result, fetches: window.__nativeFetchCalls.length };
  });
  ok(!partialVault.tree, 'Android Bridge API 9 refuses repository access when Native Vault capability is unavailable');
  ok(partialVault.fetches === partialVaultFetches && apiRequests.length === partialVaultRequests, 'incomplete API 9 Vault never falls back to JavaScript fetch or sends the placeholder as a Bearer token');
  await P.evaluate(() => { window.ninoNative.keyVault = true; });

  // ไม่มี GitHub config: Agent ต้องไม่แสร้งว่าอ่าน Repository และไม่ fallback ไป Shell
  const requestCountBefore = apiRequests.length;
  await P.evaluate(() => {
    localStorage.removeItem('nino-gh-config');
    window.__agentReplyIndex = 0;
    window.__agentReplies = ['GH: gh_tree {"depth":1}\nRUN: echo SHOULD_NOT_RUN_WITHOUT_GITHUB'];
  });
  await P.evaluate(() => {
    const f = document.querySelector('#nino-console .nc-in'), i = f.querySelector('input');
    i.value = 'agent ตรวจ Repository เมื่อไม่มี GitHub config';
    f.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
  });
  await P.waitForFunction(() => document.querySelector('#nino-console .nc-out').textContent.includes('GitHub Agent ยังไม่ได้ตั้งค่าใน NINO'), null, { timeout: 10000 });
  const noConfig = await P.evaluate(() => ({
    cards: document.querySelectorAll('#nino-console .nc-agent').length,
    output: document.querySelector('#nino-console .nc-out').textContent
  }));
  ok(noConfig.cards === 0, 'missing GitHub config does not fall back to Shell RUN');
  ok(noConfig.output.includes('GitHub Agent ยังไม่ได้ตั้งค่าใน NINO'), 'missing GitHub config is reported clearly');
  ok(apiRequests.length === requestCountBefore, 'missing GitHub config sends no GitHub API requests');

  // ไม่มี GitHub config และ Gemini เสนอ RUN อย่างเดียวในงาน Repository: ต้องบล็อก ไม่ fallback ไป Shell
  await P.evaluate(() => {
    window.__agentReplyIndex = 0;
    window.__agentReplies = [
      'จะลองใช้ Shell ตรวจ Repository\nRUN: ls -la',
      'ยังไม่มี GitHub config จึงตรวจ Repository ไม่ได้ และจะไม่ใช้ Shell แทน'
    ];
  });
  const runOnlyStart = await P.evaluate(() => window.__agentCalls.length);
  await P.evaluate(() => {
    const f = document.querySelector('#nino-console .nc-in'), i = f.querySelector('input');
    i.value = 'agent ตรวจโค้ด NINO';
    f.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
  });
  await P.waitForFunction(n => window.__agentCalls.length >= n + 2, runOnlyStart, { timeout: 10000 });
  const runOnly = await P.evaluate(n => ({
    calls: window.__agentCalls.slice(n).map(c => JSON.stringify(c.contents)),
    cards: document.querySelectorAll('#nino-console .nc-agent').length,
    output: document.querySelector('#nino-console .nc-out').textContent
  }), runOnlyStart);
  ok(runOnly.cards === 0, 'Repository task blocks RUN-only fallback when GitHub is not configured');
  ok(runOnly.calls[1] && runOnly.calls[1].includes('ห้ามเสนอ RUN ซ้ำ'), 'Gemini is instructed to stop proposing Shell fallback for a Repository task');
  ok(runOnly.output.includes('ไม่รันคำสั่ง'), 'Terminal reports that the Repository fallback command was not executed');

  // มี GitHub config แต่ Gemini เสนอ RUN อย่างเดียวในงาน Repository: ต้องบล็อกเช่นกัน
  await P.evaluate(() => {
    localStorage.setItem('nino-gh-config', JSON.stringify({ owner: 'test-owner', repo: 'NINO', branch: 'main', token: 'test-token' }));
    window.__agentReplyIndex = 0;
    window.__agentReplies = [
      'จะใช้ Shell สำรวจ Repository\nRUN: ls -la',
      'ต้องใช้ GH read-only เท่านั้น; จะไม่ใช้ Shell สำรวจ Repository'
    ];
  });
  const configuredRunOnlyStart = await P.evaluate(() => window.__agentCalls.length);
  const configuredRunOnlyRequests = apiRequests.length;
  await P.evaluate(() => {
    const f = document.querySelector('#nino-console .nc-in'), i = f.querySelector('input');
    i.value = 'agent ตรวจ Repository ด้วย GitHub ที่ตั้งค่าแล้ว';
    f.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
  });
  await P.waitForFunction(n => window.__agentCalls.length >= n + 2, configuredRunOnlyStart, { timeout: 10000 });
  const configuredRunOnly = await P.evaluate(n => ({
    calls: window.__agentCalls.slice(n).map(c => JSON.stringify(c.contents)),
    cards: document.querySelectorAll('#nino-console .nc-agent').length
  }), configuredRunOnlyStart);
  ok(configuredRunOnly.cards === 0, 'Repository task blocks RUN-only fallback even when GitHub is configured');
  ok(configuredRunOnly.calls[1] && configuredRunOnly.calls[1].includes('ห้ามเสนอ RUN ซ้ำ'), 'configured Repository task tells Gemini to use GH read-only or report limits');
  ok(apiRequests.length === configuredRunOnlyRequests, 'RUN-only Repository response does not make Shell or GitHub API requests');

  // เครือข่ายล้มเหลวทั้งสองครั้ง: ต้องรายงาน error ชัดเจนและไม่ fallback ไป Shell
  persistentCommitFailures = 2;
  await P.evaluate(() => {
    localStorage.setItem('nino-gh-config', JSON.stringify({ owner: 'test-owner', repo: 'NINO', branch: 'main', token: 'test-token' }));
    window.__agentReplyIndex = 0;
    window.__agentReplies = [
      'ลองอ่าน Repository อีกครั้ง\nGH: gh_tree {"depth":1}',
      'GitHub ยังไม่พร้อม จึงยังตรวจ Repository ไม่สำเร็จ'
    ];
  });
  const networkCallStart = await P.evaluate(() => window.__agentCalls.length);
  await P.evaluate(() => {
    const f = document.querySelector('#nino-console .nc-in'), i = f.querySelector('input');
    i.value = 'agent ตรวจ Repository เมื่อ GitHub เชื่อมต่อไม่ได้';
    f.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
  });
  await P.waitForFunction(n =>
    document.querySelector('#nino-console .nc-out').textContent.includes('เชื่อมต่อ GitHub ไม่สำเร็จหลังลองใหม่') &&
    window.__agentCalls.length >= n + 2,
    networkCallStart, { timeout: 10000 }
  );
  const networkFailure = await P.evaluate(n => ({
    output: document.querySelector('#nino-console .nc-out').textContent,
    cards: document.querySelectorAll('#nino-console .nc-agent').length,
    calls: window.__agentCalls.slice(n).map(c => JSON.stringify(c.contents))
  }), networkCallStart);
  ok(networkFailure.output.includes('เชื่อมต่อ GitHub ไม่สำเร็จหลังลองใหม่'), 'persistent GitHub network failure is reported after the retry');
  ok(networkFailure.calls.length >= 1 && networkFailure.calls[networkFailure.calls.length - 1].includes('เชื่อมต่อ GitHub ไม่สำเร็จหลังลองใหม่'), 'Gemini receives the GitHub network error before giving its final response');
  ok(networkFailure.cards === 0, 'persistent GitHub network failure does not fall back to Shell RUN');

  // gh_diagnose ตรวจ delimiter ภายใน template interpolation แต่ไม่ตรวจข้อความ literal
  await P.evaluate(() => {
    window.__agentReplyIndex = 0;
    window.__agentReplies = [
      'ตรวจ template interpolation ที่ผิดรูปแบบ\nGH: gh_diagnose {"path":"src/template-broken.js"}',
      'พบ delimiter ที่ไม่สมดุลใน interpolation'
    ];
  });
  const templateBrokenStart = await P.evaluate(() => window.__agentCalls.length);
  await P.evaluate(() => {
    const f = document.querySelector('#nino-console .nc-in'), i = f.querySelector('input');
    i.value = 'agent ตรวจ template interpolation ที่ผิดรูปแบบ';
    f.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
  });
  await P.waitForFunction(n => window.__agentCalls.length >= n + 2, templateBrokenStart, { timeout: 10000 });
  const templateBroken = await P.evaluate(n => JSON.stringify(window.__agentCalls.slice(n).map(c => c.contents)), templateBrokenStart);
  ok(templateBroken.includes('unclosed (') && templateBroken.includes('unmatched }'), 'gh_diagnose detects unbalanced parentheses inside template interpolation');

  await P.evaluate(() => {
    window.__agentReplyIndex = 0;
    window.__agentReplies = [
      'ตรวจ nested template interpolation ที่ถูกต้อง\nGH: gh_diagnose {"path":"src/template-valid.js"}',
      'nested template interpolation สมดุล'
    ];
  });
  const templateValidStart = await P.evaluate(() => window.__agentCalls.length);
  await P.evaluate(() => {
    const f = document.querySelector('#nino-console .nc-in'), i = f.querySelector('input');
    i.value = 'agent ตรวจ nested template interpolation ที่ถูกต้อง';
    f.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
  });
  await P.waitForFunction(n => window.__agentCalls.length >= n + 2, templateValidStart, { timeout: 10000 });
  const templateValid = await P.evaluate(n => JSON.stringify(window.__agentCalls.slice(n).map(c => c.contents)), templateValidStart);
  ok(templateValid.includes('OK (lexical delimiter scan'), 'gh_diagnose accepts nested valid template interpolations');

  await P.evaluate(() => {
    window.__agentReplyIndex = 0;
    window.__agentReplies = [
      'ตรวจ JavaScript syntax ที่ผิดรูปแบบ\nGH: gh_diagnose {"path":"src/syntax-broken.js"}',
      'พบ JavaScript syntax error'
    ];
  });
  const syntaxBrokenStart = await P.evaluate(() => window.__agentCalls.length);
  await P.evaluate(() => {
    const f = document.querySelector('#nino-console .nc-in'), i = f.querySelector('input');
    i.value = 'agent ตรวจ JavaScript syntax';
    f.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
  });
  await P.waitForFunction(n => window.__agentCalls.length >= n + 2, syntaxBrokenStart, { timeout: 10000 });
  const syntaxBroken = await P.evaluate(n => JSON.stringify(window.__agentCalls.slice(n).map(c => c.contents)), syntaxBrokenStart);
  ok(syntaxBroken.includes('JavaScript syntax:'), 'gh_diagnose reports script-compatible JavaScript syntax errors');

  const moduleDiagnostic = await P.evaluate(async () => await window.ninoGH.run('gh_diagnose', { path: 'src/module.js' }));
  ok(moduleDiagnostic.ok && moduleDiagnostic.result.includes('module syntax not parsed') && !moduleDiagnostic.result.includes('JavaScript syntax:'), 'gh_diagnose does not misclassify valid ES module syntax: ' + JSON.stringify(moduleDiagnostic));

  const validHtmlDiagnostic = await P.evaluate(async () => await window.ninoGH.run('gh_diagnose', { path: 'src/page-valid.html' }));
  ok(validHtmlDiagnostic.ok && validHtmlDiagnostic.result.includes('OK (lexical delimiter scan') && !validHtmlDiagnostic.result.includes('script blocks:'), 'gh_diagnose accepts HTML with multiple valid inline scripts and external scripts: ' + JSON.stringify(validHtmlDiagnostic));
  const brokenHtmlDiagnostic = await P.evaluate(async () => await window.ninoGH.run('gh_diagnose', { path: 'src/page-broken.html' }));
  ok(brokenHtmlDiagnostic.ok && brokenHtmlDiagnostic.result.includes('inline <script> #1 JavaScript syntax:'), 'gh_diagnose reports invalid inline JavaScript inside HTML: ' + JSON.stringify(brokenHtmlDiagnostic));
  const unclosedHtmlDiagnostic = await P.evaluate(async () => await window.ninoGH.run('gh_diagnose', { path: 'src/page-unclosed.html' }));
  ok(unclosedHtmlDiagnostic.ok && unclosedHtmlDiagnostic.result.includes('HTML: <script> ปิดไม่ครบ'), 'gh_diagnose reports an unclosed HTML script tag: ' + JSON.stringify(unclosedHtmlDiagnostic));

  ok(h.errors.length === 0, 'no browser page errors: ' + JSON.stringify(h.errors.slice(0, 3)));
  await h.close();
  console.log('  ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  FAIL: crashed: ' + e.message); process.exit(1); });
 }));
  ok(!grepUnsafeGroup.ok && /ไม่อนุญาตกลุ่ม/.test(grepUnsafeGroup.error), 'gh_grep rejects grouped regex patterns before scanning');
  const grepUnsafeWildcard = await P.evaluate(async () => await window.ninoGH.run('gh_grep', { pattern: '.*needle' }));
  ok(!grepUnsafeWildcard.ok && /wildcard/.test(grepUnsafeWildcard.error), 'gh_grep rejects repeated wildcard patterns');
  const grepLongPattern = await P.evaluate(async () => await window.ninoGH.run('gh_grep', { pattern: 'a'.repeat(129) }));
  ok(!grepLongPattern.ok && /128/.test(grepLongPattern.error), 'gh_grep rejects patterns longer than 128 characters');
  const grepSafeRegex = await P.evaluate(async () => await window.ninoGH.run('gh_grep', { pattern: 'needle\\\\d?', max: 5 }));
  ok(grepSafeRegex.ok && grepSafeRegex.result.includes('hits='), 'gh_grep still accepts a bounded flat regex');

  // GH + RUN ในคำตอบเดียวกันต้องแยกสิทธิ์: อ่านได้ แต่ห้ามสร้างการ์ด RUN
  await P.evaluate(() => {
    window.__agentReplyIndex = 0;
    window.__agentReplies = [
      'ตรวจ Repository ต่อ\nGH: gh_tree {"depth":1}\nRUN: echo SHOULD_NOT_RUN',
      'ได้รับผล GitHub แล้ว จะไม่รันคำสั่ง Shell ที่ปะปนมา'
    ];
  });
  const mixedCallStart = await P.evaluate(() => window.__agentCalls.length);
  await P.evaluate(() => {
    const f = document.querySelector('#nino-console .nc-in'), i = f.querySelector('input');
    i.value = 'agent ทดสอบการแยก GH กับ RUN';
    f.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
  });
  await P.waitForFunction(n => window.__agentCalls.length >= n + 2, mixedCallStart, { timeout: 10000 });
  const mixed = await P.evaluate(n => ({
    last: JSON.stringify(window.__agentCalls[n + 1] && window.__agentCalls[n + 1].contents),
    cards: document.querySelectorAll('#nino-console .nc-agent').length
  }), mixedCallStart);
  ok(mixed.last && mixed.last.includes('แยกการอ่าน Repository ออกจากคำสั่ง Shell'), 'mixed GH/RUN response returns the isolation warning to Gemini');
  ok(!mixed.last || !mixed.last.includes('SHOULD_NOT_RUN'), 'mixed GH/RUN command is not passed as a Shell execution request');
  ok(mixed.cards === 0, 'mixed GH/RUN response creates no Shell RUN command card');

  // เปลี่ยน HEAD/Tree ของ branch หลัง cache ถูกสร้าง: ต้องอ่านเนื้อหาเวอร์ชันใหม่ ไม่ใช้ cache เก่า
  activeCommitSha = 'commit-test-2';
  activeTreeSha = 'tree-test-2';
  activeReadmeSha = 'blob-readme-2';
  activeReadmeText = '# NINO updated repository\nRepository version 2 is current.\n';
  await P.evaluate(() => {
    window.__agentReplyIndex = 0;
    window.__agentReplies = [
      'ตรวจ README หลัง branch เปลี่ยนแล้ว\nGH: gh_read {"path":"README.md","startLine":1,"endLine":3}',
      'อ่าน README จาก commit ล่าสุดเรียบร้อย'
    ];
  });
  const cacheCallStart = await P.evaluate(() => window.__agentCalls.length);
  await P.evaluate(() => {
    const f = document.querySelector('#nino-console .nc-in'), i = f.querySelector('input');
    i.value = 'agent อ่าน README หลังมี commit ใหม่บน branch';
    f.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
  });
  await P.waitForFunction(n => window.__agentCalls.length >= n + 2, cacheCallStart, { timeout: 10000 });
  const freshRead = await P.evaluate(n => ({
    calls: window.__agentCalls.slice(n).map(c => JSON.stringify(c.contents))
  }), cacheCallStart);
  ok(freshRead.calls[1] && freshRead.calls[1].includes('Repository version 2 is current.'), 'branch HEAD change invalidates the old tree/blob cache before the next read');
  ok(apiRequests.some(r => r.path.endsWith('/git/trees/tree-test-2') && r.search === '?recursive=1'), 'new branch commit loads its new Git tree');
  ok(apiRequests.some(r => r.path.endsWith('/git/blobs/blob-readme-2')), 'new branch commit fetches the updated README blob');

  // GitHub API ตอบ 404 ตอนอ่าน Blob: ต้องรายงานข้อผิดพลาด ไม่แปลว่าไฟล์ว่างหรือ fallback ไป Shell
  activeCommitSha = 'commit-test-3';
  activeTreeSha = 'tree-test-3';
  activeReadmeSha = 'blob-missing-3';
  missingReadmeBlob = true;
  await P.evaluate(() => {
    window.__agentReplyIndex = 0;
    window.__agentReplies = [
      'อ่าน README เพื่อตรวจข้อมูลล่าสุด\nGH: gh_read {"path":"README.md","startLine":1}',
      'GitHub แจ้งว่าอ่าน Blob ไม่ได้ จึงยังสรุปเนื้อหาไม่ได้'
    ];
  });
  const missingCallStart = await P.evaluate(() => window.__agentCalls.length);
  await P.evaluate(() => {
    const f = document.querySelector('#nino-console .nc-in'), i = f.querySelector('input');
    i.value = 'agent อ่าน README แต่ GitHub ตอบ 404';
    f.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
  });
  await P.waitForFunction(n => window.__agentCalls.length >= n + 2, missingCallStart, { timeout: 10000 });
  const missingBlob = await P.evaluate(n => ({
    calls: window.__agentCalls.slice(n).map(c => JSON.stringify(c.contents)),
    cards: document.querySelectorAll('#nino-console .nc-agent').length
  }), missingCallStart);
  ok(missingBlob.calls[1] && missingBlob.calls[1].includes('404') && missingBlob.calls[1].includes('ไม่พบ'), 'GitHub Blob 404 is returned to Gemini as an explicit read failure');
  ok(missingBlob.cards === 0, 'GitHub Blob 404 does not fall back to Shell RUN');
  
  // ข้อมูล credential ในไฟล์ Repository ต้องถูกปกปิดก่อนแสดงผลและก่อนส่งกลับเข้า Gemini
  // Read the complete 12-line fixture so every provider format reaches the redaction boundary.
  // Includes the Google-specific API key prefix as well as generic named credentials.
  await P.evaluate(() => {
    localStorage.setItem('nino-gh-config', JSON.stringify({ owner: 'test-owner', repo: 'NINO', branch: 'main', token: 'test-token' }));
    window.__agentReplyIndex = 0;
    window.__agentReplies = [
      'อ่านไฟล์ตัวอย่าง config เพื่อตรวจ secret handling\nGH: gh_read {"path":"config/example.env","startLine":1,"endLine":12}',
      'อ่านไฟล์แล้ว โดย credential ถูกปกปิดก่อนนำไปวิเคราะห์'
    ];
  });
  const secretCallStart = await P.evaluate(() => window.__agentCalls.length);
  await P.evaluate(() => {
    const f = document.querySelector('#nino-console .nc-in'), i = f.querySelector('input');
    i.value = 'agent ตรวจไฟล์ config/example.env และตรวจการปกปิด credentials';
    f.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
  });
  await P.waitForFunction(n => window.__agentCalls.length >= n + 2 &&
    document.querySelector('#nino-console .nc-out').textContent.includes('REDACTED'),
    secretCallStart, { timeout: 10000 });
  const secretState = await P.evaluate(n => ({
    calls: window.__agentCalls.slice(n).map(c => JSON.stringify(c.contents)),
    output: document.querySelector('#nino-console .nc-out').textContent
  }), secretCallStart);
  const secretPayload = secretState.calls.join('\\n');
  const rawCredentials = [secretGitHubToken, secretApiValue, secretGoogleValue, secretBearerValue, secretOpenAiValue, secretSlackValue, secretAwsValue, secretJwtValue, 'H'.repeat(40)];
  ok(secretState.output.includes('[REDACTED TOKEN]'), 'GitHub and Bearer tokens are redacted in Terminal output');
  ok(secretState.output.includes('[REDACTED API KEY]') && secretState.output.includes('[REDACTED ACCESS KEY]'), 'provider API and access keys are redacted in Terminal output');
  ok(secretState.output.includes('[REDACTED PRIVATE KEY]') && secretState.output.includes('[REDACTED JWT]'), 'private keys and JWTs are redacted in Terminal output');
  ok(secretState.output.includes('[REDACTED]'), 'key-value credentials are redacted in Terminal output');
  ok(secretState.output.includes('GOOGLE_API_KEY=[REDACTED API KEY]') && secretState.output.includes('OPENAI_API_KEY=[REDACTED API KEY]'), 'provider-specific API key markers remain intact after generic key-value redaction');
  ok(rawCredentials.every(v => !secretState.output.includes(v)), 'Terminal output never exposes any raw fixture credential');
  ok(secretPayload.includes('[REDACTED TOKEN]') && secretPayload.includes('[REDACTED API KEY]'), 'redacted GitHub file content is what Gemini receives');
  ok(secretPayload.includes('[REDACTED PRIVATE KEY]') && secretPayload.includes('[REDACTED JWT]'), 'redacted private keys and JWTs are forwarded as markers only');
  ok(rawCredentials.every(v => !secretPayload.includes(v)), 'no raw fixture credential enters Gemini history');

  // ข้อความที่ผู้ใช้พิมพ์เองต้องถูกปกปิดทั้งบรรทัด echo และ Gemini request
  await P.evaluate(() => {
    window.__agentReplyIndex = 0;
    window.__agentReplies = ['รับคำขอทดสอบแล้ว'];
  });
  const typedSecretCallStart = await P.evaluate(() => window.__agentCalls.length);
  await P.evaluate(token => {
    const f = document.querySelector('#nino-console .nc-in'), i = f.querySelector('input');
    i.value = 'agent inspect ' + token;
    f.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
  }, secretGitHubToken);
  await P.waitForFunction(n => window.__agentCalls.length >= n + 1 &&
    document.querySelector('#nino-console .nc-out').textContent.includes('[REDACTED TOKEN]'),
    typedSecretCallStart, { timeout: 10000 });
  const typedSecretState = await P.evaluate(n => ({
    calls: window.__agentCalls.slice(n).map(c => JSON.stringify(c.contents)),
    output: document.querySelector('#nino-console .nc-out').textContent
  }), typedSecretCallStart);
  ok(typedSecretState.output.includes('[REDACTED TOKEN]'), 'user-entered credential is redacted in the echoed Terminal command');
  ok(!typedSecretState.output.includes(secretGitHubToken), 'raw user-entered credential never appears in Terminal output');
  ok(typedSecretState.calls.every(v => !v.includes(secretGitHubToken)), 'raw user-entered credential never enters Gemini request history');

  // Android Native Vault migration: GitHub token ต้องถูกย้ายออกจาก localStorage และไม่ส่งผ่าน JavaScript fetch options
  activeCommitSha = 'commit-vault-1';
  activeTreeSha = 'tree-vault-1';
  await P.evaluate(() => {
    window.__nativeVault = {};
    window.__nativeFetchCalls = [];
    window.ninoNative = {
      keyVault: true, bridgeLevel: 9,
      vaultSet: async (name, value) => { window.__nativeVault[name] = value; },
      vaultHas: async name => Object.prototype.hasOwnProperty.call(window.__nativeVault, name),
      vaultDel: async name => { delete window.__nativeVault[name]; }
    };
    window.ninoFetch = async (url, opts) => {
      window.__nativeFetchCalls.push({ url, authVault: opts.authVault || '', headers: Object.assign({}, opts.headers || {}) });
      const headers = new Headers(opts.headers || {});
      if (opts.authVault) headers.set('Authorization', 'Bearer ' + (window.__nativeVault[opts.authVault] || ''));
      return fetch(url, { method: opts.method || 'GET', headers, body: opts.body || undefined, cache: 'no-store' });
    };
    localStorage.setItem('nino-gh-config', JSON.stringify({ owner: 'test-owner', repo: 'NINO', branch: 'main', token: 'test-token-native-vault' }));
    window.dispatchEvent(new Event('ninoKeyVault'));
  });
  await P.waitForFunction(() => {
    const c = JSON.parse(localStorage.getItem('nino-gh-config') || '{}');
    return c.token === '••••(ตู้นิรภัย)' && window.__nativeVault.github_token === 'test-token-native-vault';
  }, null, { timeout: 10000 });
  const vaultRequestStart = apiRequests.length;
  const vaultRead = await P.evaluate(async () => {
    const tree = await window.ninoGH.ensureTree();
    return {
      tree: !!tree,
      config: JSON.parse(localStorage.getItem('nino-gh-config') || '{}'),
      vault: window.__nativeVault.github_token,
      nativeCalls: window.__nativeFetchCalls.slice()
    };
  });
  const vaultRequests = apiRequests.slice(vaultRequestStart);
  ok(vaultRead.config.token === '••••(ตู้นิรภัย)', 'Android GitHub config stores only the vault placeholder in localStorage');
  ok(vaultRead.vault === 'test-token-native-vault', 'GitHub token is persisted in the native vault');
  ok(vaultRead.tree && vaultRequests.length >= 2, 'GitHub Agent can read the repository through the native vault transport');
  ok(vaultRead.nativeCalls.length >= 2 && vaultRead.nativeCalls.every(c => c.authVault === 'github_token' && !JSON.stringify(c.headers).includes('test-token-native-vault')), 'raw GitHub token never enters JavaScript native-fetch options');
  ok(vaultRequests.every(r => r.authorization === 'Bearer test-token-native-vault'), 'native transport attaches the vaulted token to GitHub requests');
  ok(!JSON.stringify(vaultRead.config).includes('test-token-native-vault'), 'GitHub token is absent from persisted GitHub config');

  // หาก Repository/Branch เปลี่ยนระหว่างตรวจ Vault ต้องยกเลิกก่อนส่งคำขอด้วย Token
  const raceRequestsBefore = apiRequests.length;
  const raceFetchesBefore = await P.evaluate(() => window.__nativeFetchCalls.length);
  const vaultRace = await P.evaluate(async () => {
    let entered = false, release;
    const original = window.ninoNative.vaultHas;
    window.ninoNative.vaultHas = () => {
      entered = true;
      return new Promise(resolve => { release = () => resolve(true); });
    };
    const pending = window.ninoGH.ensureTree();
    for (let i = 0; i < 40 && !entered; i++) await new Promise(resolve => setTimeout(resolve, 5));
    const c = JSON.parse(localStorage.getItem('nino-gh-config') || '{}');
    c.branch = 'stale-branch';
    localStorage.setItem('nino-gh-config', JSON.stringify(c));
    if (release) release();
    const result = await pending;
    window.ninoNative.vaultHas = original;
    c.branch = 'main';
    localStorage.setItem('nino-gh-config', JSON.stringify(c));
    return { tree: !!result, nativeFetches: window.__nativeFetchCalls.length, entered };
  });
  ok(vaultRace.entered, 'stale-scope regression pauses during native vault verification');
  ok(!vaultRace.tree, 'Repository/Branch change during vault verification cancels the stale read');
  ok(vaultRace.nativeFetches === raceFetchesBefore && apiRequests.length === raceRequestsBefore, 'stale repository scope sends no request with the vaulted GitHub token');

  // หากค่าใน Vault หาย/ถอดรหัสไม่ได้ ต้อง fail closed ไม่ส่งคำขอแบบ anonymous
  const missingVaultFetches = await P.evaluate(() => {
    const before = window.__nativeFetchCalls.length;
    delete window.__nativeVault.github_token;
    return before;
  });
  const missingVaultTree = await P.evaluate(async () => {
    const result = await window.ninoGH.ensureTree();
    return { tree: !!result, fetches: window.__nativeFetchCalls.length };
  });
  ok(!missingVaultTree.tree && missingVaultTree.fetches === missingVaultFetches, 'missing GitHub vault token fails closed before native network transport');
  await P.evaluate(() => { window.__nativeVault.github_token = 'test-token-native-vault'; });

  // Bridge API 9 must never fall back to JavaScript Authorization when Vault capability is incomplete.
  const partialVaultRequests = apiRequests.length;
  const partialVaultFetches = await P.evaluate(() => window.__nativeFetchCalls.length);
  const partialVault = await P.evaluate(async () => {
    window.ninoNative.keyVault = false;
    const result = await window.ninoGH.ensureTree();
    return { tree: !!result, fetches: window.__nativeFetchCalls.length };
  });
  ok(!partialVault.tree, 'Android Bridge API 9 refuses repository access when Native Vault capability is unavailable');
  ok(partialVault.fetches === partialVaultFetches && apiRequests.length === partialVaultRequests, 'incomplete API 9 Vault never falls back to JavaScript fetch or sends the placeholder as a Bearer token');
  await P.evaluate(() => { window.ninoNative.keyVault = true; });

  // ไม่มี GitHub config: Agent ต้องไม่แสร้งว่าอ่าน Repository และไม่ fallback ไป Shell
  const requestCountBefore = apiRequests.length;
  await P.evaluate(() => {
    localStorage.removeItem('nino-gh-config');
    window.__agentReplyIndex = 0;
    window.__agentReplies = ['GH: gh_tree {"depth":1}\nRUN: echo SHOULD_NOT_RUN_WITHOUT_GITHUB'];
  });
  await P.evaluate(() => {
    const f = document.querySelector('#nino-console .nc-in'), i = f.querySelector('input');
    i.value = 'agent ตรวจ Repository เมื่อไม่มี GitHub config';
    f.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
  });
  await P.waitForFunction(() => document.querySelector('#nino-console .nc-out').textContent.includes('GitHub Agent ยังไม่ได้ตั้งค่าใน NINO'), null, { timeout: 10000 });
  const noConfig = await P.evaluate(() => ({
    cards: document.querySelectorAll('#nino-console .nc-agent').length,
    output: document.querySelector('#nino-console .nc-out').textContent
  }));
  ok(noConfig.cards === 0, 'missing GitHub config does not fall back to Shell RUN');
  ok(noConfig.output.includes('GitHub Agent ยังไม่ได้ตั้งค่าใน NINO'), 'missing GitHub config is reported clearly');
  ok(apiRequests.length === requestCountBefore, 'missing GitHub config sends no GitHub API requests');

  // ไม่มี GitHub config และ Gemini เสนอ RUN อย่างเดียวในงาน Repository: ต้องบล็อก ไม่ fallback ไป Shell
  await P.evaluate(() => {
    window.__agentReplyIndex = 0;
    window.__agentReplies = [
      'จะลองใช้ Shell ตรวจ Repository\nRUN: ls -la',
      'ยังไม่มี GitHub config จึงตรวจ Repository ไม่ได้ และจะไม่ใช้ Shell แทน'
    ];
  });
  const runOnlyStart = await P.evaluate(() => window.__agentCalls.length);
  await P.evaluate(() => {
    const f = document.querySelector('#nino-console .nc-in'), i = f.querySelector('input');
    i.value = 'agent ตรวจโค้ด NINO';
    f.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
  });
  await P.waitForFunction(n => window.__agentCalls.length >= n + 2, runOnlyStart, { timeout: 10000 });
  const runOnly = await P.evaluate(n => ({
    calls: window.__agentCalls.slice(n).map(c => JSON.stringify(c.contents)),
    cards: document.querySelectorAll('#nino-console .nc-agent').length,
    output: document.querySelector('#nino-console .nc-out').textContent
  }), runOnlyStart);
  ok(runOnly.cards === 0, 'Repository task blocks RUN-only fallback when GitHub is not configured');
  ok(runOnly.calls[1] && runOnly.calls[1].includes('ห้ามเสนอ RUN ซ้ำ'), 'Gemini is instructed to stop proposing Shell fallback for a Repository task');
  ok(runOnly.output.includes('ไม่รันคำสั่ง'), 'Terminal reports that the Repository fallback command was not executed');

  // มี GitHub config แต่ Gemini เสนอ RUN อย่างเดียวในงาน Repository: ต้องบล็อกเช่นกัน
  await P.evaluate(() => {
    localStorage.setItem('nino-gh-config', JSON.stringify({ owner: 'test-owner', repo: 'NINO', branch: 'main', token: 'test-token' }));
    window.__agentReplyIndex = 0;
    window.__agentReplies = [
      'จะใช้ Shell สำรวจ Repository\nRUN: ls -la',
      'ต้องใช้ GH read-only เท่านั้น; จะไม่ใช้ Shell สำรวจ Repository'
    ];
  });
  const configuredRunOnlyStart = await P.evaluate(() => window.__agentCalls.length);
  const configuredRunOnlyRequests = apiRequests.length;
  await P.evaluate(() => {
    const f = document.querySelector('#nino-console .nc-in'), i = f.querySelector('input');
    i.value = 'agent ตรวจ Repository ด้วย GitHub ที่ตั้งค่าแล้ว';
    f.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
  });
  await P.waitForFunction(n => window.__agentCalls.length >= n + 2, configuredRunOnlyStart, { timeout: 10000 });
  const configuredRunOnly = await P.evaluate(n => ({
    calls: window.__agentCalls.slice(n).map(c => JSON.stringify(c.contents)),
    cards: document.querySelectorAll('#nino-console .nc-agent').length
  }), configuredRunOnlyStart);
  ok(configuredRunOnly.cards === 0, 'Repository task blocks RUN-only fallback even when GitHub is configured');
  ok(configuredRunOnly.calls[1] && configuredRunOnly.calls[1].includes('ห้ามเสนอ RUN ซ้ำ'), 'configured Repository task tells Gemini to use GH read-only or report limits');
  ok(apiRequests.length === configuredRunOnlyRequests, 'RUN-only Repository response does not make Shell or GitHub API requests');

  // เครือข่ายล้มเหลวทั้งสองครั้ง: ต้องรายงาน error ชัดเจนและไม่ fallback ไป Shell
  persistentCommitFailures = 2;
  await P.evaluate(() => {
    localStorage.setItem('nino-gh-config', JSON.stringify({ owner: 'test-owner', repo: 'NINO', branch: 'main', token: 'test-token' }));
    window.__agentReplyIndex = 0;
    window.__agentReplies = [
      'ลองอ่าน Repository อีกครั้ง\nGH: gh_tree {"depth":1}',
      'GitHub ยังไม่พร้อม จึงยังตรวจ Repository ไม่สำเร็จ'
    ];
  });
  const networkCallStart = await P.evaluate(() => window.__agentCalls.length);
  await P.evaluate(() => {
    const f = document.querySelector('#nino-console .nc-in'), i = f.querySelector('input');
    i.value = 'agent ตรวจ Repository เมื่อ GitHub เชื่อมต่อไม่ได้';
    f.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
  });
  await P.waitForFunction(n =>
    document.querySelector('#nino-console .nc-out').textContent.includes('เชื่อมต่อ GitHub ไม่สำเร็จหลังลองใหม่') &&
    window.__agentCalls.length >= n + 2,
    networkCallStart, { timeout: 10000 }
  );
  const networkFailure = await P.evaluate(n => ({
    output: document.querySelector('#nino-console .nc-out').textContent,
    cards: document.querySelectorAll('#nino-console .nc-agent').length,
    calls: window.__agentCalls.slice(n).map(c => JSON.stringify(c.contents))
  }), networkCallStart);
  ok(networkFailure.output.includes('เชื่อมต่อ GitHub ไม่สำเร็จหลังลองใหม่'), 'persistent GitHub network failure is reported after the retry');
  ok(networkFailure.calls.length >= 1 && networkFailure.calls[networkFailure.calls.length - 1].includes('เชื่อมต่อ GitHub ไม่สำเร็จหลังลองใหม่'), 'Gemini receives the GitHub network error before giving its final response');
  ok(networkFailure.cards === 0, 'persistent GitHub network failure does not fall back to Shell RUN');

  // gh_diagnose ตรวจ delimiter ภายใน template interpolation แต่ไม่ตรวจข้อความ literal
  await P.evaluate(() => {
    window.__agentReplyIndex = 0;
    window.__agentReplies = [
      'ตรวจ template interpolation ที่ผิดรูปแบบ\nGH: gh_diagnose {"path":"src/template-broken.js"}',
      'พบ delimiter ที่ไม่สมดุลใน interpolation'
    ];
  });
  const templateBrokenStart = await P.evaluate(() => window.__agentCalls.length);
  await P.evaluate(() => {
    const f = document.querySelector('#nino-console .nc-in'), i = f.querySelector('input');
    i.value = 'agent ตรวจ template interpolation ที่ผิดรูปแบบ';
    f.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
  });
  await P.waitForFunction(n => window.__agentCalls.length >= n + 2, templateBrokenStart, { timeout: 10000 });
  const templateBroken = await P.evaluate(n => JSON.stringify(window.__agentCalls.slice(n).map(c => c.contents)), templateBrokenStart);
  ok(templateBroken.includes('unclosed (') && templateBroken.includes('unmatched }'), 'gh_diagnose detects unbalanced parentheses inside template interpolation');

  await P.evaluate(() => {
    window.__agentReplyIndex = 0;
    window.__agentReplies = [
      'ตรวจ nested template interpolation ที่ถูกต้อง\nGH: gh_diagnose {"path":"src/template-valid.js"}',
      'nested template interpolation สมดุล'
    ];
  });
  const templateValidStart = await P.evaluate(() => window.__agentCalls.length);
  await P.evaluate(() => {
    const f = document.querySelector('#nino-console .nc-in'), i = f.querySelector('input');
    i.value = 'agent ตรวจ nested template interpolation ที่ถูกต้อง';
    f.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
  });
  await P.waitForFunction(n => window.__agentCalls.length >= n + 2, templateValidStart, { timeout: 10000 });
  const templateValid = await P.evaluate(n => JSON.stringify(window.__agentCalls.slice(n).map(c => c.contents)), templateValidStart);
  ok(templateValid.includes('OK (lexical delimiter scan'), 'gh_diagnose accepts nested valid template interpolations');

  await P.evaluate(() => {
    window.__agentReplyIndex = 0;
    window.__agentReplies = [
      'ตรวจ JavaScript syntax ที่ผิดรูปแบบ\nGH: gh_diagnose {"path":"src/syntax-broken.js"}',
      'พบ JavaScript syntax error'
    ];
  });
  const syntaxBrokenStart = await P.evaluate(() => window.__agentCalls.length);
  await P.evaluate(() => {
    const f = document.querySelector('#nino-console .nc-in'), i = f.querySelector('input');
    i.value = 'agent ตรวจ JavaScript syntax';
    f.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
  });
  await P.waitForFunction(n => window.__agentCalls.length >= n + 2, syntaxBrokenStart, { timeout: 10000 });
  const syntaxBroken = await P.evaluate(n => JSON.stringify(window.__agentCalls.slice(n).map(c => c.contents)), syntaxBrokenStart);
  ok(syntaxBroken.includes('JavaScript syntax:'), 'gh_diagnose reports script-compatible JavaScript syntax errors');

  const moduleDiagnostic = await P.evaluate(async () => await window.ninoGH.run('gh_diagnose', { path: 'src/module.js' }));
  ok(moduleDiagnostic.ok && moduleDiagnostic.result.includes('module syntax not parsed') && !moduleDiagnostic.result.includes('JavaScript syntax:'), 'gh_diagnose does not misclassify valid ES module syntax: ' + JSON.stringify(moduleDiagnostic));

  const validHtmlDiagnostic = await P.evaluate(async () => await window.ninoGH.run('gh_diagnose', { path: 'src/page-valid.html' }));
  ok(validHtmlDiagnostic.ok && validHtmlDiagnostic.result.includes('OK (lexical delimiter scan') && !validHtmlDiagnostic.result.includes('script blocks:'), 'gh_diagnose accepts HTML with multiple valid inline scripts and external scripts: ' + JSON.stringify(validHtmlDiagnostic));
  const brokenHtmlDiagnostic = await P.evaluate(async () => await window.ninoGH.run('gh_diagnose', { path: 'src/page-broken.html' }));
  ok(brokenHtmlDiagnostic.ok && brokenHtmlDiagnostic.result.includes('inline <script> #1 JavaScript syntax:'), 'gh_diagnose reports invalid inline JavaScript inside HTML: ' + JSON.stringify(brokenHtmlDiagnostic));
  const unclosedHtmlDiagnostic = await P.evaluate(async () => await window.ninoGH.run('gh_diagnose', { path: 'src/page-unclosed.html' }));
  ok(unclosedHtmlDiagnostic.ok && unclosedHtmlDiagnostic.result.includes('HTML: <script> ปิดไม่ครบ'), 'gh_diagnose reports an unclosed HTML script tag: ' + JSON.stringify(unclosedHtmlDiagnostic));

  ok(h.errors.length === 0, 'no browser page errors: ' + JSON.stringify(h.errors.slice(0, 3)));
  await h.close();
  console.log('  ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  FAIL: crashed: ' + e.message); process.exit(1); });
