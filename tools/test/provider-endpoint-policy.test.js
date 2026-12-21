'use strict';
/* Provider URL allowlist must match NativeBridge.allowsVaultTarget exactly.
   No network or real credentials are used. Run: node tools/test/provider-endpoint-policy.test.js */
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const ROOT = path.resolve(__dirname, '../..');
const store = new Map();
const localStorage = {
    getItem: key => store.has(key) ? store.get(key) : null,
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: key => store.delete(key)
};
const ctx = {
    window: { addEventListener() {} }, localStorage, URL, console,
    Promise, Date, JSON, Math, Set, Map, Array, Object, Number, String, Error
};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/config.js'), 'utf8'), ctx, { filename: 'js/config.js' });
const run = source => vm.runInContext(source, ctx);
let pass = 0, fail = 0;
function check(name, condition, detail) {
    if (condition) pass++;
    else { fail++; console.log('FAIL ' + name + (detail ? ' :: ' + detail : '')); }
}
function valid(field, url, canonical) {
    const r = run(`JSON.stringify(validateProviderEndpoint(${JSON.stringify(field)}, ${JSON.stringify(url)}))`);
    const parsed = JSON.parse(r);
    check(field + ' accepts approved URL ' + url, parsed.ok && parsed.url === canonical, JSON.stringify(parsed));
}
function denied(field, url) {
    const r = run(`JSON.stringify(validateProviderEndpoint(${JSON.stringify(field)}, ${JSON.stringify(url)}))`);
    const parsed = JSON.parse(r);
    check(field + ' rejects ' + url, !parsed.ok && !!parsed.message, JSON.stringify(parsed));
}
valid('claudeProxyUrl', 'https://nino-proxy-oregon.onrender.com', 'https://nino-proxy-oregon.onrender.com');
valid('claudeProxyUrl', 'https://nino-proxy-oregon.onrender.com/', 'https://nino-proxy-oregon.onrender.com');
valid('gpUrl', 'https://nino-proxy-oregon.onrender.com/', 'https://nino-proxy-oregon.onrender.com');
valid('ninearmBaseUrl', 'https://gateway.9arm.co/v1/', 'https://gateway.9arm.co/v1');
valid('openaiBaseUrl', 'https://api.openai.com/v1/', 'https://api.openai.com/v1');
denied('claudeProxyUrl', 'http://nino-proxy-oregon.onrender.com');
denied('claudeProxyUrl', 'https://attacker.example');
denied('claudeProxyUrl', 'https://nino-proxy-oregon.onrender.com.attacker.example');
denied('claudeProxyUrl', 'https://user:pass@nino-proxy-oregon.onrender.com');
denied('claudeProxyUrl', 'https://nino-proxy-oregon.onrender.com:8443');
denied('gpUrl', 'https://nino-proxy-oregon.onrender.com/?key=leak');
denied('gpUrl', 'https://nino-proxy-oregon.onrender.com/#fragment');
denied('gpUrl', 'https://nino-proxy-oregon.onrender.com/v1');
denied('ninearmBaseUrl', 'https://gateway.9arm.co/');
denied('ninearmBaseUrl', 'https://gateway.9arm.co/v2');
denied('ninearmBaseUrl', 'https://other.example/v1');
denied('openaiBaseUrl', 'https://api.openai.com/');
denied('openaiBaseUrl', 'https://api.openai.com/v2');
denied('openaiBaseUrl', 'https://api.openai.com.attacker.example/v1');
denied('openaiBaseUrl', 'http://api.openai.com/v1');
const before = localStorage.getItem('nino-config-v3');
let blockedGp = false, blockedOpenAI = false;
try { run(`setCfg({ ...getCfg(), gpUrl: 'https://attacker.example', gpToken: 'TEST-ONLY' })`); }
catch (_) { blockedGp = true; }
try { run(`setCfg({ ...getCfg(), openaiBaseUrl: 'https://attacker.example/v1', provider: 'openai' })`); }
catch (_) { blockedOpenAI = true; }
check('setCfg rejects changed unapproved proxy and OpenAI endpoints before persisting', blockedGp && blockedOpenAI && localStorage.getItem('nino-config-v3') === before);
const old = 'https://nino-claude-proxy.onrender.com';
localStorage.setItem('nino-config-v3', JSON.stringify({ gpUrl: old }));
check('legacy removed proxy host reads as the current approved host', run('getCfg().gpUrl') === 'https://nino-proxy-oregon.onrender.com');
console.log('provider-endpoint-policy: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
