'use strict';
const CFG_KEY = 'nino-config-v3';
const DB_NAME = 'NINO_v3';
const DB_VER = 1;
const DEFAULT_CFG = {
    apiKey: '', preferredModel: '', model: '', modelList: [], temperature: 0.7, roleplayTemperature: 1.0, maxTokens: 900000, provider: 'gemini', openaiApiKey: '', openaiBaseUrl: 'https://api.openai.com/v1', openaiModel: 'gpt-6-luna', ninearmApiKey: '', ninearmBaseUrl: 'https://gateway.9arm.co/v1', ninearmModel: 'qwen3.8-27b-fp8', ninearmTemperature: 0.7, claudeProxyUrl: '', claudeProxyToken: '', claudeModel: 'claude-haiku-5-5', gpUrl: 'https://nino-proxy-oregon.onrender.com', gpToken: '', gpModel: '', gpModels: [], gpBad: [], rpLength: 'xlong', visionMode: 'auto', imgTtlMin: 30 // แหล่ง: ยังไม่ได้ตรวจ
};

// proxy เครื่องเดิมในสิงคโปร์ถูกลบแล้ว ค่าที่บันทึกไว้จึงถูกอ่านเป็น URL ใหม่ (Oregon)
const DEAD_PROXY_URL = 'https://nino-claude-proxy.onrender.com';
const LIVE_PROXY_URL = 'https://nino-proxy-oregon.onrender.com';

// ปลายทางที่ Native Vault อนุญาต: ต้องตรง HTTPS host และ base path แบบ exact เท่านั้น
const PROVIDER_ENDPOINTS = {
    claudeProxyUrl: { origin: LIVE_PROXY_URL, path: '' },
    gpUrl: { origin: LIVE_PROXY_URL, path: '' },
    ninearmBaseUrl: { origin: 'https://gateway.9arm.co', path: '/v1' }, // แหล่ง: ยังไม่ได้ตรวจ
    openaiBaseUrl: { origin: 'https://api.openai.com', path: '/v1' },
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
        for (const k of ['claudeProxyUrl', 'gpUrl'])
            if (String(c[k] || '').replace(/\/+$/, '') === DEAD_PROXY_URL)
                c[k] = LIVE_PROXY_URL;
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
    { field: 'claudeProxyToken', vault: 'claude_proxy_token', min: 8 },
    { field: 'gpToken', vault: 'gp_token', min: 9 },
    { field: 'ninearmApiKey', vault: 'ninearm_key', min: 8 },
    { field: 'openaiApiKey', vault: 'openai_key', min: 8 },
];
function setCfg(c) {
    const next = Object.assign({}, c);
    const lvl = (window.ninoNative && window.ninoNative.bridgeLevel) || 0;
    const previous = getCfg();
    // ตรวจเฉพาะ endpoint ที่กำลังเปลี่ยนหรือ provider ที่เพิ่งถูกเลือก เพื่อไม่ให้ URL เก่าที่ไม่ได้ใช้ขวางการตั้งค่าอื่น
    const endpointFields = ['claudeProxyUrl', 'gpUrl', 'ninearmBaseUrl', 'openaiBaseUrl'];
    for (const field of endpointFields) {
        const activeProvider = field === 'claudeProxyUrl' ? 'claude' : field === 'gpUrl' ? 'gemini-proxy' : field === 'openaiBaseUrl' ? 'openai' : '9arm';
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
// ส่งคำขอที่ต้องใช้รหัส: ถ้ารหัสอยู่ในตู้ (PH) เนทีฟใส่รหัสเองตาม how, ถ้าไม่ใช่ก็ส่งตามเดิม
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
    return c.provider === 'local' ? !!c.localApiKey : c.provider === 'claude' ? !!(c.claudeProxyUrl && c.claudeProxyToken) : c.provider === 'gemini-proxy' ? !!(c.gpUrl && c.gpToken && (c.gpModels || []).length) : c.provider === '9arm' ? !!c.ninearmApiKey : c.provider === 'openai' ? !!c.openaiApiKey : !!c.apiKey;
}

function providerLabel(p) {
    return p === 'local' ? 'Local AI' : p === 'claude' ? 'Claude' : p === 'gemini-proxy' ? 'Gemini (proxy)' : p === '9arm' ? '9arm' : p === 'openai' ? 'OpenAI' : 'Gemini';
}

function activeModelName(c) {
    return c.provider === 'local' ? 'local:' + (c.localModel || '') : c.provider === 'claude' ? (c.claudeModel || 'claude-haiku-5-5') : c.provider === 'gemini-proxy' ? (c.gpModel || (c.gpModels || [])[0] || 'ยังไม่มีโมเดล') : c.provider === '9arm' ? (c.ninearmModel || 'qwen') : c.provider === 'openai' ? (c.openaiModel || 'gpt-6-luna') : c.model;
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
