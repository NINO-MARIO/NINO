'use strict';
/* Provider URL allowlist is pinned to the Native Vault destinations.
   No network or real credentials are used. Run: node tools/test/provider-endpoint-policy.test.js */
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const ROOT = path.resolve(__dirname, '../..');
const store = new Map();
const listeners = new Map();
const deletedVaultEntries = [];
const localStorage = {
    getItem: key => store.has(key) ? store.get(key) : null,
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: key => store.delete(key)
};
localStorage.setItem('nino-config-v3', JSON.stringify({
    provider: 'gemini-proxy', apiKey: '',
    claudeProxyUrl: 'https://retired.example', claudeProxyToken: 'old-claude-token',
    claudeModel: 'old-model', gpUrl: 'https://retired.example', gpToken: 'old-gemini-token',
    gpModel: 'old-model', gpModels: ['old-model'], gpBad: ['old-model']
}));
const ctx = {
    window: { addEventListener: (name, handler) => listeners.set(name, handler), ninoNative: null },
    localStorage, URL, console, Promise, Date, JSON, Math, Set, Map, Array, Object, Number, String, Error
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
    check(field + ' rejects ' + url, !parsed.ok && !!parsed.message, JSON.stringify(parsed));
}
const migrated = JSON.parse(run('JSON.stringify(getCfg())'));
const beforeVaultReadyRaw = localStorage.getItem('nino-config-v3');
const beforeVaultReady = JSON.parse(beforeVaultReadyRaw);
check('retired provider falls back to direct Gemini', migrated.provider === 'gemini');
check('retired proxy endpoint fields are removed from runtime config', !('claudeProxyUrl' in migrated) && !('gpUrl' in migrated));
check('retired proxy tokens are filtered from runtime config before Vault readiness', !('claudeProxyToken' in migrated) && !('gpToken' in migrated));
check('raw legacy settings are not rewritten before Vault readiness', beforeVaultReady.claudeProxyToken === 'old-claude-token' && beforeVaultReady.gpToken === 'old-gemini-token');
check('current Gemini key remains untouched', migrated.apiKey === '');
let rawOpenAIBlocked = false;
try { run(`setCfg({ ...getCfg(), provider: 'openai', openaiApiKey: 'TEST-RAW-OPENAI-KEY' })`); } catch (_) { rawOpenAIBlocked = true; }
check('raw OpenAI key cannot be persisted without Native Vault', rawOpenAIBlocked && localStorage.getItem('nino-config-v3') === beforeVaultReadyRaw && !localStorage.getItem('nino-config-v3').includes('TEST-RAW-OPENAI-KEY'));
check('retired provider unlock state is removed', !localStorage.getItem('nino.claude.unlocked'));
valid('ninearmBaseUrl', 'https://gateway.9arm.co/v1/', 'https://gateway.9arm.co/v1');
valid('openaiBaseUrl', 'https://api.openai.com/v1/', 'https://api.openai.com/v1');
denied('ninearmBaseUrl', 'http://gateway.9arm.co/v1');
denied('ninearmBaseUrl', 'https://gateway.9arm.co/');
denied('ninearmBaseUrl', 'https://gateway.9arm.co/v2');
denied('ninearmBaseUrl', 'https://other.example/v1');
denied('openaiBaseUrl', 'http://api.openai.com/v1');
denied('openaiBaseUrl', 'https://api.openai.com/v2');
denied('openaiBaseUrl', 'https://api.openai.com.attacker.example/v1');
const before = localStorage.getItem('nino-config-v3');
let blocked = false;
try { run(`setCfg({ ...getCfg(), ninearmBaseUrl: 'https://attacker.example/v1' })`); } catch (_) { blocked = true; }
check('unapproved 9arm URL is rejected before settings persistence', blocked && localStorage.getItem('nino-config-v3') === before);
ctx.window.ninoNative = {
    keyVault: true, bridgeLevel: 9,
    vaultDel: name => { deletedVaultEntries.push(name); return Promise.resolve(); }
};
const ready = listeners.get('ninoKeyVault');
check('Native Vault-ready migration listener is registered', typeof ready === 'function');
if (ready) ready();
const cleanedSettings = JSON.parse(localStorage.getItem('nino-config-v3'));
check('retired proxy tokens are removed from saved settings only after Vault readiness', !('claudeProxyToken' in cleanedSettings) && !('gpToken' in cleanedSettings));
check('retired proxy endpoints are removed from saved settings after Vault readiness', !('claudeProxyUrl' in cleanedSettings) && !('gpUrl' in cleanedSettings));
check('legacy provider is normalized in saved settings after Vault readiness', cleanedSettings.provider === 'gemini');
check('retired proxy secrets are deleted from Native Vault', deletedVaultEntries.sort().join(',') === 'claude_proxy_token,gp_token', deletedVaultEntries.join(','));
console.log('provider-endpoint-policy: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
