'use strict';
const CFG_KEY = 'nino-config-v3';
const DB_NAME = 'NINO_v3';
const DB_VER = 1;
const DEFAULT_CFG = {
    apiKey: '', preferredModel: '', model: '', modelList: [], temperature: 0.7, roleplayTemperature: 1.0, maxTokens: 900000, provider: 'gemini', ninearmApiKey: '', ninearmBaseUrl: 'https://gateway.9arm.co/v1', ninearmModel: 'qwen3.8-27b-fp8', ninearmTemperature: 0.7, claudeProxyUrl: '', claudeProxyToken: '', claudeModel: 'claude-haiku-5-5', gpUrl: 'https://nino-proxy-oregon.onrender.com', gpToken: '', gpModel: '', gpModels: [], gpBad: [], rpLength: 'xlong', visionMode: 'auto', imgTtlMin: 30 // แหล่ง: ยังไม่ได้ตรวจ
};

// proxy เครื่องเดิมในสิงคโปร์ถูกลบแล้ว ค่าที่บันทึกไว้จึงถูกอ่านเป็น URL ใหม่ (Oregon)
const DEAD_PROXY_URL = 'https://nino-claude-proxy.onrender.com';
const LIVE_PROXY_URL = 'https://nino-proxy-oregon.onrender.com';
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

function setCfg(c) {
    localStorage.setItem(CFG_KEY, JSON.stringify(c));
}


function isCompat(p) {
    return p === '9arm';
}

function providerHasKey(c) {
    return c.provider === 'local' ? !!c.localApiKey : c.provider === 'claude' ? !!(c.claudeProxyUrl && c.claudeProxyToken) : c.provider === 'gemini-proxy' ? !!(c.gpUrl && c.gpToken && (c.gpModels || []).length) : c.provider === '9arm' ? !!c.ninearmApiKey : !!c.apiKey;
}

function providerLabel(p) {
    return p === 'local' ? 'Local AI' : p === 'claude' ? 'Claude' : p === 'gemini-proxy' ? 'Gemini (proxy)' : p === '9arm' ? '9arm' : 'Gemini';
}

function activeModelName(c) {
    return c.provider === 'local' ? 'local:' + (c.localModel || '') : c.provider === 'claude' ? (c.claudeModel || 'claude-haiku-5-5') : c.provider === 'gemini-proxy' ? (c.gpModel || (c.gpModels || [])[0] || 'ยังไม่มีโมเดล') : c.provider === '9arm' ? (c.ninearmModel || 'qwen') : c.model;
}

function compatProfile(c) {
    return {
        label: '9arm', base: (c.ninearmBaseUrl || 'https://gateway.9arm.co/v1').replace(/\/+$/, ''), key: c.ninearmApiKey || '', models: [c.ninearmModel || 'qwen3.8-27b-fp8'], temp: Number(c.ninearmTemperature) || 0.7 // แหล่ง: ยังไม่ได้ตรวจ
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
