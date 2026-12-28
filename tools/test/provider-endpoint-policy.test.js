'use strict';
/* Provider URL allowlist and retired-proxy migration; no network or real credentials. */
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
const run = source => vm.runInContext(source, ctx);
let pass = 0, fail = 0;
function check(name, condition, detail) {
    if (condition) pass++;
    else { fail++; console.log('FAIL ' + name + (detail ? ' :: ' + detail : '')); }
}
function valid(field, url, canonical) {
    const parsed = JSON.parse(run(`JSON.stringify(validateProviderEndpoint(${JSON.stringify(field)}, ${JSON.stringify(url)}))`));
    check(field + ' accepts approved URL ' + url, parsed.ok && parsed.url === canonical, JSON.stringify(parsed));
}
function denied(field, url) {
    const parsed = JSON.parse(run(`JSON.stringify(validateProviderEndpoint(${JSON.stringify(field)}, ${JSON.stringify(url)}))`));
    check(field + ' rejects retired or unapproved endpoint ' + url, !parsed.ok && !!parsed.message, JSON.stringify(parsed));
}

(async () => {
    valid('ninearmBaseUrl', 'https://gateway.9arm.co/v1/', 'https://gateway.9arm.co/v1');
    denied('ninearmBaseUrl', 'https://gateway.9arm.co/');
    denied('ninearmBaseUrl', 'https://gateway.9arm.co/v2');
    denied('ninearmBaseUrl', 'https://other.example/v1');
    denied('claudeProxyUrl', 'https://nino-proxy-oregon.onrender.com');
    denied('gpUrl', 'https://nino-proxy-oregon.onrender.com');

    const before = localStorage.getItem('nino-config-v3');
    let blocked = false;
    try { run(`setCfg({ ...getCfg(), ninearmBaseUrl: 'https://attacker.example' })`); }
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
    let migrated = JSON.parse(run('JSON.stringify(getCfg())'));
    const legacyFields = ['claudeProxyUrl', 'claudeProxyToken', 'claudeModel', 'gpUrl', 'gpToken', 'gpModel', 'gpModels', 'gpBad'];
    check('legacy Gemini-proxy provider migrates to direct Gemini', migrated.provider === 'gemini');
    check('direct Gemini key and 9arm endpoint survive migration', migrated.apiKey === 'GEMINI-MIGRATION-TEST-KEY' && migrated.ninearmBaseUrl === 'https://gateway.9arm.co/v1');
    check('all proxy settings are removed from runtime config', legacyFields.every(k => !Object.prototype.hasOwnProperty.call(migrated, k)));
    const persisted = JSON.parse(localStorage.getItem('nino-config-v3'));
    check('all proxy settings are removed from persisted config', legacyFields.every(k => !Object.prototype.hasOwnProperty.call(persisted, k)));
    check('retired developer-unlock marker is removed', localStorage.getItem('nino.claude.unlocked') === null);

    localStorage.setItem('nino-config-v3', JSON.stringify({ provider: 'claude', apiKey: 'KEEP-GEMINI-KEY', claudeProxyToken: 'RETIRED-TEST' }));
    migrated = JSON.parse(run('JSON.stringify(getCfg())'));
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

    console.log('provider-endpoint-policy: ' + pass + ' passed, ' + fail + ' failed');
    process.exit(fail ? 1 : 0);
})().catch(error => {
    console.error(error && error.stack || error);
    process.exit(1);
});
