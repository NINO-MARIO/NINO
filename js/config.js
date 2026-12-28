'use strict';
const CFG_KEY = 'nino-config-v3';
const DB_NAME = 'NINO_v3';
const DB_VER = 1;
const DEFAULT_CFG = {
    apiKey: '', preferredModel: '', model: '', modelList: [], temperature: 0.7, roleplayTemperature: 1.0, maxTokens: 900000, provider: 'gemini', ninearmApiKey: '', ninearmBaseUrl: 'https://gateway.9arm.co/v1', ninearmModel: 'qwen3.8-27b-fp8', ninearmTemperature: 0.7, rpLength: 'xlong', visionMode: 'auto', imgTtlMin: 30 // แหล่ง: ยังไม่ได้ตรวจ
};

// ปลายทางที่ Native Vault อนุญาต: ต้องตรง HTTPS host และ base path แบบ exact เท่านั้น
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
function getCfg() {
    try {
        const c = Object.assign({}, DEFAULT_CFG, JSON.parse(localStorage.getItem(CFG_KEY) || '{}'));
        if (!Array.isArray(c.modelList) || !c.modelList.length)
            c.modelList = [...DEFAULT_CFG.modelList];
        for (const k of RETIRED_PROXY_CONFIG_FIELDS) delete c[k];
        if (c.provider === 'claude' || c.provider === 'gemini-proxy') c.provider = 'gemini';
        return c;
    }
    catch {
        return { ...DEFAULT_CFG };
    }
}

// Remove settings and credentials belonging to the retired Claude/Gemini proxy service.
const RETIRED_PROXY_CONFIG_FIELDS = [
    'claudeProxyUrl', 'claudeProxyToken', 'claudeModel',
    'gpUrl', 'gpToken', 'gpModel', 'gpModels', 'gpBad'
];
const RETIRED_PROXY_VAULT_FIELDS = ['claude_proxy_token', 'gp_token'];
function pruneRetiredProxySettings() {
    try {
        const saved = JSON.parse(localStorage.getItem(CFG_KEY) || '{}');
        if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return;
        let changed = false;
        for (const key of RETIRED_PROXY_CONFIG_FIELDS) {
            if (Object.prototype.hasOwnProperty.call(saved, key)) {
                delete saved[key];
                changed = true;
            }
        }
        if (saved.provider === 'claude' || saved.provider === 'gemini-proxy') {
            saved.provider = 'gemini';
            changed = true;
        }
        // Do not rewrite the whole config while active provider keys are still awaiting Native Vault migration.
        const pendingProviderSecrets = ['apiKey', 'ninearmApiKey'].some((field) => {
            const value = saved[field];
            return typeof value === 'string' && value.length > 0 && value !== '••••(ตู้นิรภัย)';
        });
        if (changed && !pendingProviderSecrets) localStorage.setItem(CFG_KEY, JSON.stringify(saved));
    } catch (_) { /* A malformed settings record is handled by getCfg defaults. */ }
    try { localStorage.removeItem('nino.claude.unlocked'); } catch (_) { }
}
function pruneRetiredProxyVaultCredentials() {
    const native = window.ninoNative;
    if (!native || !native.keyVault || typeof native.vaultDel !== 'function') return;
    for (const name of RETIRED_PROXY_VAULT_FIELDS) {
        try {
            const result = native.vaultDel(name);
            if (result && typeof result.catch === 'function') result.catch(() => { });
        } catch (_) { /* A retired secret must not block active providers. */ }
    }
}
pruneRetiredProxySettings();

// คีย์ Gemini อยู่ในตู้นิรภัยของเครื่อง (bridge 8) เมื่อค่าใน cfg เป็นตัวแทนนี้ ค่าจริงไม่ถูกเก็บใน localStorage
const KEY_PH = '••••(ตู้นิรภัย)';
// รหัสที่เก็บในตู้นิรภัยของเครื่อง: ชื่อในตู้ และเวอร์ชัน bridge ขั้นต่ำที่รองรับ
const VAULT_FIELDS = [
    { field: 'apiKey', vault: 'gemini_key', min: 8 },
    { field: 'ninearmApiKey', vault: 'ninearm_key', min: 8 },
];
function setCfg(c) {
    const next = Object.assign({}, c);
    const lvl = (window.ninoNative && window.ninoNative.bridgeLevel) || 0;
    const previous = getCfg();
    // ตรวจเฉพาะ endpoint ที่กำลังเปลี่ยนหรือ provider ที่เพิ่งถูกเลือก เพื่อไม่ให้ URL เก่าที่ไม่ได้ใช้ขวางการตั้งค่าอื่น
    const endpointFields = ['ninearmBaseUrl'];
    for (const field of endpointFields) {
        const activeProvider = '9arm';
        if (next[field] !== previous[field] || (next.provider !== previous.provider && next.provider === activeProvider)) {
            if (String(next[field] || '').trim())
                assertProviderEndpoint(field, next[field]);
        }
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
// Credential transport retained for the active 9arm provider after retired proxy clients were removed.
// Never forwards a vault placeholder as a literal Authorization header.
function keyedFetch(url, opts, value, how) {
    if (!how || how.vault !== 'ninearm_key' || how.bearer !== true)
        return Promise.reject(new Error('ปลายทาง credential ไม่อยู่ในรายการที่อนุญาต'));
    let target;
    try { target = new URL(String(url)); }
    catch (_) { return Promise.reject(new Error('URL ของ 9arm ไม่ถูกต้อง')); }
    if (target.protocol !== 'https:' || target.origin !== 'https://gateway.9arm.co' ||
        !target.pathname.startsWith('/v1/') || target.username || target.password || target.hash) {
        return Promise.reject(new Error('ปลายทาง 9arm ถูกปฏิเสธตามนโยบายความปลอดภัย'));
    }
    const request = Object.assign({}, opts || {});
    const headers = Object.assign({}, request.headers || {});
    // Callers cannot smuggle an Authorization or Gemini credential through the ordinary header map.
    for (const name of Object.keys(headers)) {
        if (/^(authorization|x-goog-api-key)$/i.test(name)) delete headers[name];
    }
    request.headers = headers;
    if (value === KEY_PH) {
        const native = window.ninoNative;
        if (!(native && native.keyVault && Number(native.bridgeLevel) >= 8 && window.ninoFetch))
            return Promise.reject(new Error('รหัส 9arm อยู่ในตู้นิรภัย แต่ Native Vault ยังไม่พร้อม'));
        request.authVault = 'ninearm_key';
        delete request.authHeader;
        delete request.authQuery;
        return window.ninoFetch(target.toString(), request);
    }
    if (typeof value !== 'string' || !value)
        return Promise.reject(new Error('ไม่พบรหัส 9arm ในตู้นิรภัย'));
    headers.Authorization = 'Bearer ' + value;
    delete request.authVault;
    delete request.authHeader;
    delete request.authQuery;
    return fetch(target.toString(), request);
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
    pruneRetiredProxySettings();
    pruneRetiredProxyVaultCredentials();
    try {
        const c = getCfg();
        if (VAULT_FIELDS.some(f => c[f.field] && c[f.field] !== KEY_PH))
            Promise.resolve(setCfg(c)).catch(e => window.dispatchEvent(new CustomEvent('ninoVaultError', { detail: String(e && e.message || e) })));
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
