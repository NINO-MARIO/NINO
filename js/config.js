'use strict';
const CFG_KEY = 'nino-config-v3';
const DB_NAME = 'NINO_v3';
const DB_VER = 1;
const DEFAULT_CFG = {
    apiKey: '', preferredModel: '', model: '', modelList: [], temperature: 0.7, roleplayTemperature: 1.0, maxTokens: 900000, provider: 'gemini', ninearmApiKey: '', ninearmBaseUrl: 'https://gateway.9arm.co/v1', ninearmModel: 'qwen3.8-27b-fp8', ninearmTemperature: 0.7, rpLength: 'xlong', visionMode: 'auto', imgTtlMin: 30 // แหล่ง: ยังไม่ได้ตรวจ
};

// Legacy proxy settings are scrubbed during config migration; only current providers remain active.
const LEGACY_PROXY_CONFIG_FIELDS = Object.freeze([
    'claudeProxyUrl', 'claudeProxyToken', 'claudeModel',
    'gpUrl', 'gpToken', 'gpModel', 'gpModels', 'gpBad'
]);
const LEGACY_PROXY_PROVIDER_IDS = Object.freeze(['claude', 'gemini-proxy']);
const LEGACY_PROXY_VAULT_FIELDS = Object.freeze(['claude_proxy_token', 'gp_token']);

// Native Vault destinations are pinned to the active 9arm provider only.
const PROVIDER_ENDPOINTS = {
    ninearmBaseUrl: { origin: 'https://gateway.9arm.co', path: '/v1' }, // แหล่ง: ยังไม่ได้ตรวจ
};
function validateProviderEndpoint(field, value) {
    const policy = PROVIDER_ENDPOINTS[field];
    if (!policy)
        return { ok: false, message: 'ไม่รู้จักช่อง URL ของผู้ให้บริการ' };
    const raw = String(value || '').trim();
    if (!raw)
        return { ok: false, message: 'กรุณาระบุ URL ของผู้ให้บริการ' };
    let u;
    try { u = new URL(raw); }
    catch (_) { return { ok: false, message: 'รูปแบบ URL ไม่ถูกต้อง' }; }
    if (u.protocol !== 'https:' || u.origin !== policy.origin || u.username || u.password || u.search || u.hash)
        return { ok: false, message: 'URL นี้ไม่อยู่ในรายการปลอดภัย: อนุญาตเฉพาะ ' + policy.origin + (policy.path || '/') };
    let path = u.pathname;
    while (path.length > 1 && path.endsWith('/')) path = path.slice(0, -1);
    if (!policy.path && path === '/') path = '';
    if (path !== policy.path)
        return { ok: false, message: 'Path ของ URL ไม่ถูกต้อง: ต้องเป็น ' + (policy.path || '/') };
    return { ok: true, url: policy.origin + policy.path };
}
function assertProviderEndpoint(field, value) {
    const result = validateProviderEndpoint(field, value);
    if (!result.ok)
        throw new Error(result.message);
    return result.url;
}
function stripLegacyProxyConfig(config) {
    const next = Object.assign({}, config || {});
    if (LEGACY_PROXY_PROVIDER_IDS.includes(next.provider))
        next.provider = 'gemini';
    for (const field of LEGACY_PROXY_CONFIG_FIELDS)
        delete next[field];
    return next;
}

function getCfg() {
    try {
        const stored = JSON.parse(localStorage.getItem(CFG_KEY) || '{}');
        const merged = Object.assign({}, DEFAULT_CFG, stored);
        if (!Array.isArray(merged.modelList) || !merged.modelList.length)
            merged.modelList = [...DEFAULT_CFG.modelList];
        const hasLegacy = LEGACY_PROXY_PROVIDER_IDS.includes(merged.provider) ||
            LEGACY_PROXY_CONFIG_FIELDS.some(field => Object.prototype.hasOwnProperty.call(stored, field));
        const c = stripLegacyProxyConfig(merged);
        if (hasLegacy)
            localStorage.setItem(CFG_KEY, JSON.stringify(c));
        // The developer unlock only exposed the retired proxy controls; it grants no current capability.
        localStorage.removeItem('nino.claude.unlocked');
        return c;
    }
    catch {
        return { ...DEFAULT_CFG };
    }
}
// คีย์ Gemini อยู่ในตู้นิรภัยของเครื่อง (bridge 8) เมื่อค่าใน cfg เป็นตัวแทนนี้ ค่าจริงไม่ถูกเก็บใน localStorage
const KEY_PH = '••••(ตู้นิรภัย)';
// รหัสที่เก็บในตู้นิรภัยของเครื่อง: ชื่อในตู้ และเวอร์ชัน bridge ขั้นต่ำที่รองรับ
const VAULT_FIELDS = [
    { field: 'apiKey', vault: 'gemini_key', min: 8 },
    { field: 'ninearmApiKey', vault: 'ninearm_key', min: 8 },
];
function setCfg(c) {
    const next = stripLegacyProxyConfig(c);
    const lvl = (window.ninoNative && window.ninoNative.bridgeLevel) || 0;
    const previous = getCfg();
    // Validate only the endpoint supported by an active provider.
    if (next.ninearmBaseUrl !== previous.ninearmBaseUrl || (next.provider !== previous.provider && next.provider === '9arm')) {
        if (String(next.ninearmBaseUrl || '').trim())
            assertProviderEndpoint('ninearmBaseUrl', next.ninearmBaseUrl);
    }
    const writes = [];
    if (lvl >= 8) {
        for (const f of VAULT_FIELDS) {
            if (lvl < f.min)
                continue;
            const v = next[f.field];
            if (v && v !== KEY_PH) {
                writes.push(() => window.ninoNative.vaultSet(f.vault, v));
                next[f.field] = KEY_PH;
            }
            else if (v === '' && previous[f.field] === KEY_PH) {
                writes.push(() => window.ninoNative.vaultDel(f.vault));
            }
        }
    }
    const persist = () => {
        localStorage.setItem(CFG_KEY, JSON.stringify(next));
        return next;
    };
    if (!writes.length)
        return persist();
    // Do not replace a real key with its placeholder until every required vault operation succeeds.
    return writes.reduce((p, write) => p.then(write), Promise.resolve()).then(persist);
}
// Native Vault-aware credential transport shared by provider adapters (including 9arm).
// how: { vault, bearer: true } | { vault, header: 'x-...' } | { vault, query: 'key' }
function keyedFetch(url, opts, value, how) {
    const o = Object.assign({}, opts || {});
    const h = Object.assign({}, o.headers || {});
    delete h['Authorization'];
    delete h['x-goog-api-key'];
    if (value === KEY_PH) {
        const lvl = (window.ninoNative && window.ninoNative.bridgeLevel) || 0;
        if (!(window.ninoNative && window.ninoNative.keyVault && window.ninoFetch) || (how.query && lvl < 9))
            return Promise.reject(new Error('รหัสอยู่ในตู้นิรภัยของแอป แต่ bridge ยังไม่พร้อม ลองเปิดแอปใหม่'));
        o.headers = h;
        o.authVault = how.vault;
        if (how.header)
            o.authHeader = how.header;
        if (how.query)
            o.authQuery = how.query;
        return window.ninoFetch(url, o);
    }
    if (how.bearer)
        h['Authorization'] = 'Bearer ' + value;
    else if (how.header)
        h[how.header] = value;
    o.headers = h;
    const u = how.query ? url + (url.indexOf('?') >= 0 ? '&' : '?') + encodeURIComponent(how.query) + '=' + encodeURIComponent(value) : url;
    return fetch(u, o);
}

// ใส่ header คีย์ Gemini: คีย์ตัวแทนให้เนทีฟใส่ header เอง คีย์จริงไม่ผ่าน JS
function geminiOpts(key, opts) {
    const o = Object.assign({}, opts || {});
    const h = Object.assign({}, o.headers || {});
    delete h['x-goog-api-key'];
    o.headers = h;
    if (key === KEY_PH) {
        o.authVault = 'gemini_key';
        o.authHeader = 'x-goog-api-key';
    }
    else if (key) {
        h['x-goog-api-key'] = key;
    }
    return o;
}
function geminiFetch(url, opts, key) {
    const k = key !== undefined ? key : ((opts && opts.headers) || {})['x-goog-api-key'];
    if (k === KEY_PH) {
        if (!(window.ninoNative && window.ninoNative.keyVault && window.ninoFetch))
            return Promise.reject(new Error('คีย์ Gemini อยู่ในตู้นิรภัยของแอป แต่ bridge ยังไม่พร้อม ลองเปิดแอปใหม่'));
        return window.ninoFetch(url, geminiOpts(k, opts));
    }
    return fetch(url, geminiOpts(k, opts));
}
// เมื่อเปิดแอปแล้วรู้ว่ารองรับตู้นิรภัย ย้ายคีย์เดิมที่ค้างใน localStorage เข้าตู้
window.addEventListener('ninoKeyVault', () => {
    try {
        const c = getCfg();
        const native = window.ninoNative;
        const purge = native && typeof native.vaultDel === 'function'
            ? Promise.all(LEGACY_PROXY_VAULT_FIELDS.map(name => native.vaultDel(name)))
            : Promise.resolve();
        const work = purge.then(() => {
            if (VAULT_FIELDS.some(f => c[f.field] && c[f.field] !== KEY_PH))
                return setCfg(c);
            return c;
        });
        work.catch(e => window.dispatchEvent(new CustomEvent('ninoVaultError', { detail: String(e && e.message || e) })));
        return work;
    } catch (e) {
        window.dispatchEvent(new CustomEvent('ninoVaultError', { detail: String(e && e.message || e) }));
    }
});


function isCompat(p) {
    return p === '9arm';
}

function providerHasKey(c) {
    return c.provider === 'local' ? !!c.localApiKey : c.provider === '9arm' ? !!c.ninearmApiKey : !!c.apiKey;
}

function providerLabel(p) {
    return p === 'local' ? 'Local AI' : p === '9arm' ? '9arm' : 'Gemini';
}

function activeModelName(c) {
    return c.provider === 'local' ? 'local:' + (c.localModel || '') : c.provider === '9arm' ? (c.ninearmModel || 'qwen') : c.model;
}

function compatProfile(c) {
    return {
        label: '9arm', base: assertProviderEndpoint('ninearmBaseUrl', c.ninearmBaseUrl || 'https://gateway.9arm.co/v1'), key: c.ninearmApiKey || '', models: [c.ninearmModel || 'qwen3.8-27b-fp8'], temp: Number(c.ninearmTemperature) || 0.7 // แหล่ง: ยังไม่ได้ตรวจ
    };
}

const DB = {
    _db: null, async open() {
        return new Promise(r => {
            const req = indexedDB.open(DB_NAME, DB_VER);
            req.onupgradeneeded = e => {
                const d = e.target.result;
                ['sessions', 'episodic', 'vectors', 'characters', 'character-chats'].forEach(s => {
                    if (!d.objectStoreNames.contains(s))
                        d.createObjectStore(s, { keyPath: s === 'character-chats' ? 'characterId' : 'id' });
                });
            };
            req.onsuccess = e => {
                this._db = e.target.result;
                r();
            };
            req.onerror = () => r(null);
        });
    }, async put(store, data) {
        if (!this._db)
            return;
        return new Promise(r => {
            const tx = this._db.transaction(store, 'readwrite');
            tx.objectStore(store).put(data).onsuccess = () => r();
        });
    }, async get(store, key) {
        if (!this._db)
            return null;
        return new Promise(r => {
            const tx = this._db.transaction(store, 'readonly');
            tx.objectStore(store).get(key).onsuccess = e => r(e.target.result || null);
        });
    }, async getAll(store) {
        if (!this._db)
            return [];
        return new Promise(r => {
            const tx = this._db.transaction(store, 'readonly');
            tx.objectStore(store).getAll().onsuccess = e => r(e.target.result || []);
        });
    }, async delete(store, key) {
        if (!this._db)
            return;
        return new Promise(r => {
            const tx = this._db.transaction(store, 'readwrite');
            tx.objectStore(store).delete(key).onsuccess = () => r();
        });
    }
};
