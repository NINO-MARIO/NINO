'use strict';

function wireEvents() {
    bind('btn-send', 'click', handleUserSend);
    bind('btn-cancel', 'click', cancelCurrent);
    bind('btn-phase-cancel', 'click', cancelCurrent);
    bind('prompt-input', 'keydown', e => {
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            handleUserSend();
        }
    });
    bind('prompt-input', 'input', e => {
        const t = e.target;
        t.style.height = 'auto';
        t.style.height = Math.min(t.scrollHeight, 120) + 'px';
        const cc = document.getElementById('char-counter');
        if (cc)
            cc.textContent = t.value.length;
    });
    bind('btn-clear-chat', 'click', () => {
        if (window.ninoThreads)
            window.ninoThreads.newChat();
        else {
            const c = document.getElementById('chat-messages-container');
            if (c)
                c.innerHTML = '';
            resetSession();
        }
        setStatus('info', 'เริ่มแชทใหม่แล้ว (แชทเดิมยังอยู่ในรายการแชท)');
    });
    bind('btn-undo', 'click', () => {
        if (!session.history.length) {
            toast('ไม่มี snapshot', 'warn');
            return;
        }
        const snap = session.history.pop();
        if (snap.content === null || snap.content === undefined) {
            session.history.push(snap);
            toast('snapshot ไม่มีเนื้อหา', 'warn');
            return;
        }
        const cur = session.files[snap.file] || '';
        const validation = validateCode(snap.content, snap.file);
        if (!validation.ok) {
            session.history.push(snap);
            toast('คืนค่าไม่ได้: ' + validation.reason, 'err');
            return;
        }
        session.files[snap.file] = snap.content;
        session.currentFile = snap.file;
        recordDiff(snap.file, 'undo', cur, snap.content, `ย้อนกลับ Turn ${snap.turn}`, 'UNDO');
        updateBudgetUI();
        renderMemoryDrawer();
        toast(`ย้อนกลับ Turn ${snap.turn}`);
        persistSession();
    });
    bind('btn-memory-toggle', 'click', () => {
        renderMemoryDrawer();
        memoryDrawer.classList.remove('hidden-drawer');
    });
    bind('sensory-cue-close', 'click', () => {
        const el = document.getElementById('sensory-cue-banner');
        if (el) {
            el.classList.add('hidden');
            el.classList.remove('flex');
        }
    });
    bind('btn-close-memory', 'click', () => memoryDrawer.classList.add('hidden-drawer'));
    bind('btn-dismiss-memory-footer', 'click', () => memoryDrawer.classList.add('hidden-drawer'));
    bind('memory-export-btn', 'click', handleMemoryExport);
    bind('memory-import-btn', 'click', () => document.getElementById('memory-import-file').click());
    bind('memory-import-file', 'change', e => {
        const x = e.target.files?.[0];
        e.target.value = '';
        handleMemoryImport(x);
    });
    bind('memory-compact-btn', 'click', async () => {
        const n = await compactMemory();
        renderMemoryDrawer();
        toast(`Compact: ลบ ${n} events`);
    });
    bind('memory-clear-btn', 'click', () => {
        if (!confirm('ล้าง events + summaries + episodic?'))
            return;
        session.memory.events.length = 0;
        session.memory.summaries.length = 0;
        session.memory.facts.length = 0;
        episodicStore.episodes = [];
        if (vectorStore && vectorStore.documents)
            vectorStore.documents.length = 0;
        memoryUI.query = '';
        memoryUI.filterTier = 'all';
        memoryUI.filterImp = 'all';
        memoryUI.pinBackup = {};
        renderMemoryDrawer();
        persistSession();
    });
    bind('btn-reset-session', 'click', () => {
        if (!confirm('เริ่มแชทใหม่? แชทเดิมยังเก็บอยู่ในรายการแชท'))
            return;
        if (window.ninoThreads)
            window.ninoThreads.newChat();
        else
            resetSession();
    });
    bind('btn-settings', 'click', openSettings);
    bind('cfg-provider', 'change', e => toggleProviderFields(e.target.value));
    bind('cfg-9arm-test', 'click', async () => {
        const cfg = getCfg();
        cfg.ninearmApiKey = document.getElementById('cfg-9arm-key').value.trim();
        cfg.ninearmBaseUrl = document.getElementById('cfg-9arm-base').value.trim() || 'https://gateway.9arm.co/v1';
        try { cfg.ninearmBaseUrl = assertProviderEndpoint('ninearmBaseUrl', cfg.ninearmBaseUrl); } catch (e) { const st = document.getElementById('ninearm-status'); if (st) { st.style.color = '#F26D78'; st.textContent = '✗ ' + e.message; } return; }
        cfg.ninearmModel = document.getElementById('cfg-9arm-model').value.trim() || 'qwen3.8-27b-fp8';
        const st = document.getElementById('ninearm-status');
        try {
            await setCfg(cfg);
        } catch (e) {
            if (st) {
                st.style.color = '#F26D78';
                st.textContent = '✗ บันทึกคีย์ลงตู้นิรภัยไม่สำเร็จ: ' + (e.message || 'ผิดพลาด');
            }
            return;
        }
        if (st) {
            st.style.color = '#A79BB3';
            st.textContent = 'กำลังทดสอบ...';
        }
        const t = await testNinearm(cfg);
        if (st) {
            st.style.color = t.ok ? '#8FD3B0' : '#F26D78';
            st.textContent = t.ok ? '✓ เชื่อมต่อได้ (' + cfg.ninearmModel + ')' : '✗ ' + (t.error || 'ล้มเหลว');
        }
    });
    bind('hdr-more', 'click', () => {
        const tools = document.querySelector('#app-header .hdr-tools');
        const btn = document.getElementById('hdr-more');
        if (!tools || !btn) return;
        btn.setAttribute('aria-expanded', String(tools.classList.toggle('more-open')));
    });
    bind('cfg-claude-unlock', 'click', () => {
        const st = document.getElementById('claude-unlock-status');
        const ok = claudeTryUnlock(document.getElementById('cfg-claude-code').value);
        if (ok) {
            claudeAddOption();
            gpAddOption();
            document.getElementById('cfg-claude-code').value = '';
        }
        if (st)
            st.textContent = ok ? 'ปลดล็อกแล้ว' : 'รหัสไม่ถูกต้อง';
    });
    bind('cfg-gp-discover', 'click', async () => {
        try {
            await gpDiscoverUI();
        }
        catch (_) { }
    });
    bind('cfg-claude-test', 'click', async () => {
        const st = document.getElementById('claude-status');
        const cfg = getCfg();
        cfg.claudeProxyUrl = (document.getElementById('cfg-claude-url').value || '').trim();
        cfg.claudeProxyToken = (document.getElementById('cfg-claude-token').value || '').trim();
        cfg.claudeModel = (document.getElementById('cfg-claude-model').value || '').trim() || 'claude-haiku-5-5';
        try {
            cfg.claudeProxyUrl = assertProviderEndpoint('claudeProxyUrl', cfg.claudeProxyUrl);
            await setCfg(cfg);
        } catch (e) {
            if (st) {
                st.style.color = '#F26D78';
                st.textContent = '✗ บันทึกคีย์ลงตู้นิรภัยไม่สำเร็จ: ' + (e.message || 'ผิดพลาด');
            }
            return;
        }
        if (st) {
            st.style.color = '#A79BB3';
            st.textContent = 'กำลังทดสอบ...';
        }
        try {
            const reply = await claudeGenerate({ systemInstruction: 'ตอบสั้นๆ', contents: [{ role: 'user', parts: [{ text: 'ตอบว่า ok' }] }] });
            if (st) {
                st.style.color = '#8FD3B0';
                st.textContent = '✓ เชื่อมต่อได้ (' + cfg.claudeModel + ') · ' + reply.slice(0, 40);
            }
        }
        catch (e) {
            if (st) {
                st.style.color = '#F26D78';
                st.textContent = '✗ ' + (e.message || 'ล้มเหลว');
            }
        }
    });
    bind('cfg-trash-empty', 'click', async () => {
        if (window.ninoTrash) {
            await window.ninoTrash.clean();
            toast('เทถังขยะรูปภาพแล้ว');
        }
    });
    bind('cfg-save', 'click', async () => {
        const provider = document.getElementById('cfg-provider').value;
        const target = provider === 'claude' ? ['claudeProxyUrl', 'cfg-claude-url'] : provider === 'gemini-proxy' ? ['gpUrl', 'cfg-gp-url'] : provider === '9arm' ? ['ninearmBaseUrl', 'cfg-9arm-base'] : null;
        if (target) {
            const value = (document.getElementById(target[1]).value || '').trim();
            if (value) {
                try { assertProviderEndpoint(target[0], value); }
                catch (e) { toast('บันทึกไม่ได้: ' + e.message, 'err'); return; }
            }
        }
        try { await saveSettings(); }
        catch (e) { toast('บันทึกการตั้งค่าไม่สำเร็จ: ' + (e.message || 'ผิดพลาด'), 'err'); }
    });
    bind('cfg-close', 'click', () => document.getElementById('settings-modal').classList.add('hidden'));
    bind('cfg-discover', 'click', async () => {
        const key = document.getElementById('cfg-api-key').value.trim();
        const cfgNow = getCfg();
        if (isCompat(cfgNow.provider)) {
            toast('กำลังทดสอบ ' + providerLabel(cfgNow.provider) + '...', 'warn');
            await discoverModelsUI('');
            toast('ทดสอบเสร็จ');
            return;
        }
        if (!key) {
            toast('กรอก API Key ก่อน', 'err');
            return;
        }
        toast('กำลังค้นหาโมเดล...', 'warn');
        await discoverModelsUI(key);
        toast('ค้นหาเสร็จแล้ว');
    });
    bind('btn-token-slider-toggle', 'click', () => {
        const p = document.getElementById('token-slider-panel');
        p.classList.toggle('hidden');
        p.classList.toggle('flex');
    });
    bind('token-slider', 'input', e => {
        const n = parseInt(e.target.value);
        session.tokenBudgetMax = n;
        session.contextManager.maxTokens = n;
        document.getElementById('token-slider-val').textContent = (n / 1024).toFixed(0) + 'K';
        updateBudgetUI();
    });
    bind('mode-code', 'click', () => {
        if (currentCharacter.mode !== 'code')
            toggleMode();
    });
    bind('mode-roleplay', 'click', () => {
        if (currentCharacter.mode !== 'roleplay')
            toggleMode();
    });
    // มิ้มเป็นป็อปอัพแยก ไม่เปลี่ยนโหมดของตัวละคร (ดู mim/mim.js)
    bind('mode-mim', 'click', () => {
        if (window.NINO_MIM) window.NINO_MIM.toggle();
    });
    bind('btn-character', 'click', openCharacterDrawer);
    bind('btn-close-character', 'click', closeCharacterDrawer);
    bind('btn-dismiss-character-footer', 'click', closeCharacterDrawer);
    bind('btn-create-character', 'click', () => openCharacterEditor(null));
    bind('char-save-btn', 'click', saveCharacterFromEditor);
    bind('char-cancel-btn', 'click', closeCharacterEditor);
    bind('char-name', 'input', updateAvatarPreview);
    bind('char-avatar-file', 'change', e => {
        const file = e.target.files?.[0];
        if (!file)
            return;
        const reader = new FileReader();
        reader.onload = ev => {
            _avatarDataUrl = ev.target.result;
            updateAvatarPreview();
        };
        reader.readAsDataURL(file);
    });
    document.querySelectorAll('.char-mode-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.char-mode-btn').forEach(b => {
                b.dataset.selected = 'false';
                b.style.background = '#14111A';
                b.style.color = '#A79BB3';
                b.style.borderColor = '#3A3145';
            });
            btn.dataset.selected = 'true';
            const m = btn.dataset.mode;
            btn.style.background = m === 'roleplay' ? '#B388F0' : '#1F6FEB';
            btn.style.color = '#fff';
            btn.style.borderColor = 'transparent';
        });
    });
    bind('char-edit-modal', 'click', e => {
        if (e.target === document.getElementById('char-edit-modal'))
            closeCharacterEditor();
    });
}

function resetSession() {
    try {
        if (window.ninoTrash)
            window.ninoTrash.clean();
        if (window.ninoImg)
            window.ninoImg.clearPending();
    }
    catch (_) { }
    session = createInitialSession();
    orchestratorState.history = [];
    orchestratorState.paused = false;
    orchestratorState.pendingQuestion = null;
    orchestratorState.hardBlockCount = 0;
    _fileFingerprintCache.clear();
    memoryUI.query = '';
    memoryUI.filterTier = 'all';
    memoryUI.filterImp = 'all';
    memoryUI.pinBackup = {};
    rebuildSpaces();
    const greeting = currentCharacter.greeting || 'สวัสดี ฉันคือ ' + currentCharacter.name;
    session.messages = [{
            sender: 'nino', turn: 1, action: 'explain', reply: greeting, reasoning: 'greeting', characterId: currentCharacter.id, characterName: currentCharacter.name, characterAvatar: currentCharacter.avatar || ''
        }];
    updateBudgetUI();
    renderMessages();
    renderMemoryDrawer();
    switchTab('chat');
    document.getElementById('prompt-input').value = '';
    persistSession();
}

async function init() {
    try {
        if (navigator.storage && navigator.storage.persisted)
            navigator.storage.persisted().then(p => {
                if (!p && navigator.storage.persist)
                    navigator.storage.persist().then(ok => {
                        if (ok)
                            recordMemoryEvent('storage: persistent granted', ['persistence'], 3);
                    });
            });
    }
    catch (_) { }
    try {
        await DB.open();
    }
    catch (_) { }
    try {
        await loadCharacters();
    }
    catch (_) { }
    try {
        const saved = localStorage.getItem('nino-last-char');
        if (saved) {
            const ch = allCharacters.find(c => c.id === saved);
            if (ch)
                currentCharacter = ch;
        }
    }
    catch (_) { }
    try {
        await restoreSession();
    }
    catch (_) { }
    try {
        updateBudgetUI();
    }
    catch (_) { }
    try {
        renderMessages();
    }
    catch (_) { }
    try {
        renderMemoryDrawer();
    }
    catch (_) { }
    try {
        wireEvents();
    }
    catch (e) {
        console.error('wireEvents failed:', e);
    }
    try {
        installLogs();
    }
    catch (_) { }
    try {
        updateModeToggle();
    }
    catch (_) { }
    try {
        updateActiveCharBar();
    }
    catch (_) { }
    const cfg = getCfg();
    try {
        document.getElementById('token-slider').value = cfg.maxTokens || 900000;
        document.getElementById('token-slider-val').textContent = ((cfg.maxTokens || 900000) / 1024).toFixed(0) + 'K';
        updateModelBadge(activeModelName(cfg));
    }
    catch (_) { }
    const _hasKey = providerHasKey(cfg);
    if (!_hasKey) {
        /* ไม่มีข้อความแจ้งให้ใส่ API Key แล้ว: แสดงจุดสถานะปิดและไม่มีข้อความ */
        setStatus('', '');
        const _ind = document.getElementById('status-indicator');
        if (_ind) _ind.textContent = '';
    }
    else {
        setStatus('on', 'พร้อม');
        setTimeout(async () => {
            try {
                const ok = await healthCheck();
                if (ok) {
                    if (getCfg().provider === 'gemini-proxy')
                        await gpRetestRed();
                    else
                        await ensureModelPool();
                }
            }
            catch (_) { }
        }, 200);
    }
    _bcReady = true;
    setTimeout(runSelfTest, 1200);
}

if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', init);
else
    init();
window.ninoDebug = {
    memory: { embed: embedText, search: semanticSearch, compact: compactMemory, summarizeTask: summarizeCompletedTask }, episodic: () => episodicStore.episodes, vector: () => vectorStore.documents, pool: () => getModelPool(), characters: () => allCharacters, currentCharacter: () => currentCharacter, reset: resetSession, switchTab, healthCheck, ensureModelPool, discoverModels: discoverModelsUI, testNinearm: () => testNinearm(getCfg()), state: () => ({
        phase: session.phase, phase: session.phase, filesCount: Object.keys(session.files).length, char: currentCharacter.name, mode: currentCharacter.mode, provider: getCfg().provider, events: session.memory.events.length, diffs: session.diffs.length, history: session.history.length
    })
};
