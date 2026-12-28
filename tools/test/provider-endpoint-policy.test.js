'use strict';
/* Provider URL allowlist and retired-proxy migration; no network or real credentials. */
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const ROOT = path.resolve(__dirname, '../..');
async function run() {
const store = new Map();
const localStorage = {
    getItem: key => store.has(key) ? store.get(key) : null,
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: key => store.delete(key)
};
const listeners = Object.create(null);
const window = {
    addEventListener: (name, fn) => { listeners[name] = fn; },
    dispatchEvent: () => {}
};
const ctx = {
    window, localStorage, URL, console, Promise, Date, JSON, Math, Set, Map,
    Array, Object, Number, String, Error, CustomEvent: function (name, init) { this.type = name; this.detail = init && init.detail; }
};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/config.js'), 'utf8'), ctx, { filename: 'js/config.js' });
const evaluate = source => vm.runInContext(source, ctx);
let pass = 0, fail = 0;
function check(name, condition, detail) {
    if (condition) pass++;
    else { fail++; console.log('FAIL ' + name + (detail ? ' :: ' + detail : '')); }
}
function valid(field, url, canonical) {
    const parsed = JSON.parse(evaluate(`JSON.stringify(validateProviderEndpoint(${JSON.stringify(field)}, ${JSON.stringify(url)}))`));
    check(field + ' accepts approved URL ' + url, parsed.ok && parsed.url === canonical, JSON.stringify(parsed));
}
function denied(field, url) {
    const parsed = JSON.parse(evaluate(`JSON.stringify(validateProviderEndpoint(${JSON.stringify(field)}, ${JSON.stringify(url)}))`));
    check(field + ' rejects retired or unapproved endpoint ' + url, !parsed.ok && !!parsed.message, JSON.stringify(parsed));
}

    valid('ninearmBaseUrl', 'https://gateway.9arm.co/v1/', 'https://gateway.9arm.co/v1');
    denied('ninearmBaseUrl', 'https://gateway.9arm.co/');
    denied('ninearmBaseUrl', 'https://gateway.9arm.co/v2');
    denied('ninearmBaseUrl', 'https://other.example/v1');
    denied('claudeProxyUrl', 'https://nino-proxy-oregon.onrender.com');
    denied('gpUrl', 'https://nino-proxy-oregon.onrender.com');

    const before = localStorage.getItem('nino-config-v3');
    let blocked = false;
    try { evaluate(`setCfg({ ...getCfg(), ninearmBaseUrl: 'https://attacker.example' })`); }
    catch (_) { blocked = true; }
    check('setCfg rejects a changed unapproved 9arm endpoint before persistence', blocked && localStorage.getItem('nino-config-v3') === before);

    localStorage.setItem('nino-config-v3', JSON.stringify({
        provider: 'gemini-proxy',
        apiKey: 'GEMINI-MIGRATION-TEST-KEY',
        ninearmBaseUrl: 'https://gateway.9arm.co/v1',
        claudeProxyUrl: 'https://nino-proxy-oregon.onrender.com',
        claudeProxyToken: 'RETIRED-CLAUDE-TEST-TOKEN',
        claudeModel: 'claude-test-model',
        gpUrl: 'https://nino-proxy-oregon.onrender.com',
        gpToken: 'RETIRED-GEMINI-TEST-TOKEN',
        gpModel: 'gemini-test-model',
        gpModels: ['gemini-test-model'],
        gpBad: ['old-model']
    }));
    localStorage.setItem('nino.claude.unlocked', '1');
    let migrated = JSON.parse(evaluate('JSON.stringify(getCfg())'));
    const legacyFields = ['claudeProxyUrl', 'claudeProxyToken', 'claudeModel', 'gpUrl', 'gpToken', 'gpModel', 'gpModels', 'gpBad'];
    check('legacy Gemini-proxy provider migrates to direct Gemini', migrated.provider === 'gemini');
    check('direct Gemini key and 9arm endpoint survive migration', migrated.apiKey === 'GEMINI-MIGRATION-TEST-KEY' && migrated.ninearmBaseUrl === 'https://gateway.9arm.co/v1');
    check('all proxy settings are removed from runtime config', legacyFields.every(k => !Object.prototype.hasOwnProperty.call(migrated, k)));
    const persisted = JSON.parse(localStorage.getItem('nino-config-v3'));
    check('all proxy settings are removed from persisted config', legacyFields.every(k => !Object.prototype.hasOwnProperty.call(persisted, k)));
    check('retired developer-unlock marker is removed', localStorage.getItem('nino.claude.unlocked') === null);

    localStorage.setItem('nino-config-v3', JSON.stringify({ provider: 'claude', apiKey: 'KEEP-GEMINI-KEY', claudeProxyToken: 'RETIRED-TEST' }));
    migrated = JSON.parse(evaluate('JSON.stringify(getCfg())'));
    check('legacy Claude provider also falls back to direct Gemini', migrated.provider === 'gemini' && migrated.apiKey === 'KEEP-GEMINI-KEY');

    const removed = [];
    window.ninoNative = {
        bridgeLevel: 0,
        keyVault: true,
        vaultDel: name => { removed.push(name); return Promise.resolve(true); }
    };
    await listeners.ninoKeyVault();
    check('startup purge deletes both retired proxy credentials from Native Vault',
        removed.includes('claude_proxy_token') && removed.includes('gp_token'), JSON.stringify(removed));

    const html = fs.readFileSync(path.join(ROOT, 'chat.html'), 'utf8');
    const ui = fs.readFileSync(path.join(ROOT, 'js/ui-tools.js'), 'utf8');
    const providers = fs.readFileSync(path.join(ROOT, 'js/llm-providers.js'), 'utf8');
    const picker = fs.readFileSync(path.join(ROOT, 'js/model-picker.js'), 'utf8');
    const config = fs.readFileSync(path.join(ROOT, 'js/config.js'), 'utf8');
    const ci = fs.readFileSync(path.join(ROOT, 'tools/ci-gate.sh'), 'utf8');
    const verify = fs.readFileSync(path.join(ROOT, 'tools/verify-all.sh'), 'utf8');
    check('settings UI no longer exposes retired Claude/Gemini proxy controls', !/cfg-claude|cfg-gp-fields|Claude proxy URL|Gemini proxy URL/.test(html));
    check('chat no longer loads retired proxy adapters', !html.includes('./js/claude-api.js') && !html.includes('./js/gemini-proxy.js'));
    check('provider routing no longer calls retired proxy adapters', !/claudeGenerate|gpGenerate|gemini-proxy/.test(providers));
    check('settings code no longer references retired proxy controls', !/claudeIsUnlocked|claudeProxy|gpUrl|gpToken|gpToggle|cfg-gp/.test(ui));
    check('model picker no longer recognizes the proxy provider', !/gemini-proxy/.test(picker));
    check('direct Gemini transport remains enabled', config.includes('function geminiFetch') && providers.includes('geminiFetch('));
    check('shared Native Vault credential transport remains available to 9arm', config.includes('function keyedFetch') && providers.includes('keyedFetch('));
    check('CI lists no deleted proxy-only test suites', !/claude-api|claude-proxy|gemini-proxy|nino-proxy-gemini|key-vault-claude-gp/.test(ci + '\\n' + verify));
    const retiredFiles = [
        'js/claude-api.js', 'js/gemini-proxy.js',
        'tools/claude-proxy/README.md', 'tools/claude-proxy/agent-sentinel.js', 'tools/claude-proxy/server.js',
        'tools/test/claude-api.test.js', 'tools/test/claude-proxy.test.js', 'tools/test/gemini-proxy.test.js',
        'tools/test/nino-proxy-gemini.test.js', 'tools/test/key-vault-claude-gp-test.js'
    ];
    check('retired proxy implementation and dedicated tests are removed', retiredFiles.every(file => !fs.existsSync(path.join(ROOT, file))));
    console.log('provider-endpoint-policy: ' + pass + ' passed, ' + fail + ' failed');
    if (fail) throw new Error('provider endpoint policy regression failed: ' + fail);
    return { pass, fail };
}

module.exports = { run };
if (require.main === module) {
    run().catch(error => {
        console.error(error && error.stack || error);
        process.exitCode = 1;
    });
}
