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
  await P.route('https://api.github.com/**', async route => {
    const u = new URL(route.request().url());
    const method = route.request().method();
    if (method !== 'GET') return route.fulfill({ status: 405, body: 'read-only test server' });
    if (u.pathname.endsWith('/commits/main')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ sha: 'commit-test-1', commit: { tree: { sha: 'tree-test-1' } } }) });
    }
    if (u.pathname.endsWith('/git/trees/tree-test-1') && u.searchParams.get('recursive') === '1') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ sha: 'tree-test-1', truncated: false, tree: [
        { path: 'README.md', type: 'blob', sha: 'blob-readme-1', size: 46 },
        { path: 'src', type: 'tree', sha: 'tree-src-1' },
        { path: 'src/app.js', type: 'blob', sha: 'blob-app-1', size: 20 }
      ] }) });
    }
    if (u.pathname.endsWith('/git/blobs/blob-readme-1')) {
      return route.fulfill({ status: 200, contentType: 'text/plain; charset=utf-8', body: '# NINO test repository\nRepository read works.\n' });
    }
    return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ message: 'unexpected test URL: ' + u.pathname }) });
  });
  await P.goto(h.base + '/chat.html', { waitUntil: 'load' });
  await sleep(1200);
  await P.evaluate(() => {
    localStorage.setItem('nino-gh-config', JSON.stringify({ owner: 'test-owner', repo: 'NINO', branch: 'main', token: 'test-token' }));
    window.__agentCalls = [];
    window.__agentReplyIndex = 0;
    const replies = [
      'กำลังสำรวจ Repository\nGH: gh_tree {"depth":2}',
      'กำลังอ่าน README\nGH: gh_read {"path":"README.md","startLine":1,"endLine":3}',
      'อ่าน README สำเร็จ: Repository read works.'
    ];
    window.geminiGenerate = async o => {
      window.__agentCalls.push(o);
      return replies[window.__agentReplyIndex++] || 'จบการตรวจ';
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
  await P.waitForFunction(() => document.querySelector('#nino-console .nc-out').textContent.includes('อ่าน README สำเร็จ'), null, { timeout: 10000 });
  const state = await P.evaluate(() => ({
    calls: window.__agentCalls.map(c => JSON.stringify(c.contents)),
    output: document.querySelector('#nino-console .nc-out').textContent,
    commandCards: document.querySelectorAll('#nino-console .nc-agent').length,
    configured: window.ninoGH.configured()
  }));
  ok(state.configured, 'configured GitHub connection is recognized');
  ok(state.calls.length === 3, 'Gemini receives tree result, read result, and final synthesis');
  ok(state.calls[1] && state.calls[1].includes('README.md') && state.calls[1].includes('src/'), 'tree result is returned to Gemini before the next turn');
  ok(state.calls[2] && state.calls[2].includes('Repository read works.'), 'file contents are returned to Gemini before final synthesis');
  ok(state.output.includes('Repository read works.'), 'final answer is displayed in Terminal');
  ok(state.commandCards === 0, 'Repository inspection does not create Shell RUN command cards');
  ok(h.errors.length === 0, 'no browser page errors: ' + JSON.stringify(h.errors.slice(0, 3)));
  await h.close();
  console.log('  ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  FAIL: crashed: ' + e.message); process.exit(1); });
