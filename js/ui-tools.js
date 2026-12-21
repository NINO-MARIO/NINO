'use strict';
function handleMemoryExport() {
    const dump = JSON.stringify({
        facts: session.memory.facts, events: session.memory.events, summaries: session.memory.summaries, episodic: episodicStore.episodes, roleplayMemory: SPACES.roleplay.memory, skill: window.ninoAgent ? window.ninoAgent.skill.get() : '', characters: allCharacters, exportedAt: Date.now()
    }, null, 2);
    const name = 'nino-memory-' + Date.now() + '.json';
    const nat = window.ninoNative && typeof window.ninoNative.call === 'function' ? window.ninoNative : null;
    // ในแอป WebView การดาวน์โหลดไฟล์ถูกทิ้ง จึงบันทึกผ่านตัวเลือกไฟล์ของแอป (bridge รุ่น 4 ขึ้นไป เหมือน site168)
    if (nat && Number(nat.bridge) >= 4) {
        exportNative(nat, name, dump);
        return;
    }
    const url = URL.createObjectURL(new Blob([dump], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportNative(nat, name, dump) {
    const blob = new Blob([dump], { type: 'application/json' });
    const say = function (m, ok) { if (typeof toast === 'function') toast(m, ok ? 'ok' : 'err'); };
    if (blob.size > 16 * 1024 * 1024) { say('ไฟล์ความจำใหญ่เกินไปสำหรับบันทึกในแอป', false); return; }
    const fr = new FileReader();
    fr.onload = function () {
        const s = String(fr.result), k = s.indexOf(',');
        nat.call('saveFile', { name: name, mime: 'application/json', data: k < 0 ? '' : s.slice(k + 1) })
            .then(function (r) {
                const saved = !!(r && r.saved);
                say(saved ? 'ส่งออกความจำแล้ว' : 'ยังไม่ได้บันทึก: ' + ((r && r.error) || 'ไม่ได้บันทึก'), saved);
            })
            .catch(function (e) { say('ส่งออกไม่สำเร็จ: ' + String((e && e.message) || e), false); });
    };
    fr.onerror = function () { say('ส่งออกไม่สำเร็จ: อ่านข้อมูลไม่ได้', false); };
    fr.readAsDataURL(blob);
}

async function handleMemoryImport(file) {
    if (!file)
        return;
    try {
        const data = JSON.parse(await file.text());
        if (Array.isArray(data.facts))
            data.facts.forEach(x => session.memory.facts.push(x));
        if (Array.isArray(data.events))
            data.events.forEach(x => addMemoryEvent(x.desc, x.tags, x.importance));
        if (Array.isArray(data.summaries))
            data.summaries.forEach(x => session.memory.summaries.push(x));
        if (Array.isArray(data.episodic))
            data.episodic.forEach(x => episodicStore.episodes.push(x));
        if (session.memory.facts.length > 50)
            session.memory.facts = session.memory.facts.slice(-50);
        normalizeMemory();
        renderMemoryDrawer();
        toast('Import สำเร็จ');
    }
    catch (err) {
        toast('Import ล้มเหลว: ' + (err.message || err), 'err');
    }
}

function openSettings() {
    const cfg = getCfg();
    document.getElementById('cfg-provider').value = cfg.provider || 'gemini';
    const openaiKey = document.getElementById('cfg-openai-key');
    const openaiModel = document.getElementById('cfg-openai-model');
    if (openaiKey) openaiKey.value = cfg.openaiApiKey || '';
    if (openaiModel) openaiModel.value = cfg.openaiModel || 'gpt-6-luna';
    const openaiStatus = document.getElementById('openai-status');
    const openaiTest = document.getElementById('cfg-openai-test');
    if (openaiStatus) { openaiStatus.textContent = '—'; openaiStatus.style.color = '#A79BB3'; }
    if (openaiTest) openaiTest.onclick = async function () {
        const native = window.ninoNative;
        if (!(native && native.keyVault && Number(native.bridgeLevel || 0) >= 8 && typeof window.ninoFetch === 'function')) {
            if (openaiStatus) { openaiStatus.textContent = 'ต้องใช้ Android Native Vault (Bridge 8 ขึ้นไป)'; openaiStatus.style.color = '#F28AB2'; }
            return;
        }
        if (openaiStatus) openaiStatus.textContent = 'กำลังบันทึกคีย์และทดสอบ…';
        openaiTest.disabled = true;
        let result;
        try {
            await setCfg(Object.assign(getCfg(), {
                provider: 'openai',
                openaiApiKey: openaiKey ? openaiKey.value.trim() : '',
                openaiModel: openaiModel && openaiModel.value.trim() || 'gpt-6-luna'
            }));
            if (openaiKey) openaiKey.value = getCfg().openaiApiKey === KEY_PH ? KEY_PH : '';
            result = await testOpenAI(getCfg());
        } catch (e) {
            result = { ok: false, error: String(e && e.message || e).slice(0, 120) };
        }
        openaiTest.disabled = false;
        if (openaiStatus) {
            openaiStatus.textContent = result.ok ? 'เชื่อมต่อสำเร็จ' : 'ไม่ผ่าน: ' + (result.error || 'ตรวจสอบไม่ได้');
            openaiStatus.style.color = result.ok ? '#8BE0C2' : '#F28AB2';
        }
    };
    document.getElementById('cfg-api-key').value = cfg.apiKey;
    document.getElementById('cfg-model').value = cfg.model;
    document.getElementById('cfg-model-list').value = (cfg.modelList || []).join(', ');
    document.getElementById('cfg-temp').value = cfg.temperature;
    {
        const L = window.ninoAgent ? window.ninoAgent.normalLimits() : { timeLimitSec: 2000, allowanceK: 600 };
        const e1 = document.getElementById('cfg-time-limit'), e2 = document.getElementById('cfg-allow-k');
        if (e1)
            e1.value = L.timeLimitSec;
        if (e2)
            e2.value = L.allowanceK;
    }
    document.getElementById('cfg-9arm-key').value = cfg.ninearmApiKey || '';
    document.getElementById('cfg-9arm-base').value = cfg.ninearmBaseUrl || 'https://gateway.9arm.co/v1'; // แหล่ง: ยังไม่ได้ตรวจ
    document.getElementById('cfg-9arm-model').value = cfg.ninearmModel || 'qwen3.8-27b-fp8';
    document.getElementById('cfg-9arm-temp').value = cfg.ninearmTemperature != null ? cfg.ninearmTemperature : 0.7;
    document.getElementById('cfg-claude-url').value = cfg.claudeProxyUrl || '';
    document.getElementById('cfg-claude-token').value = cfg.claudeProxyToken || '';
    document.getElementById('cfg-claude-model').value = cfg.claudeModel || 'claude-haiku-5-5';
    if (claudeIsUnlocked())
        claudeAddOption();
    gpLoadFields();
    if (claudeIsUnlocked())
        gpAddOption();
    {
        const e1 = document.getElementById('cfg-rp-length'), e2 = document.getElementById('cfg-vision-mode'), e3 = document.getElementById('cfg-img-ttl');
        if (e1)
            e1.value = cfg.rpLength || 'xlong';
        if (e2)
            e2.value = cfg.visionMode || 'auto';
        if (e3)
            e3.value = String(cfg.imgTtlMin != null ? cfg.imgTtlMin : 30);
    }
    toggleProviderFields(cfg.provider || 'gemini');
    const st = document.getElementById('ninearm-status');
    if (st) {
        st.textContent = '—';
        st.style.color = '#A79BB3';
    }
    document.getElementById('settings-modal').classList.remove('hidden');
}

function toggleProviderFields(provider) {
    const g = document.getElementById('cfg-gemini-fields');
    const n = document.getElementById('cfg-9arm-fields');
    const c = document.getElementById('cfg-claude-fields');
    const o = document.getElementById('cfg-openai-fields');
    if (c)
        c.style.display = provider === 'claude' ? '' : 'none';
    if (o)
        o.style.display = provider === 'openai' ? '' : 'none';
    gpToggle(provider);
    if (g)
        g.style.display = provider === 'gemini' ? '' : 'none';
    if (n)
        n.style.display = provider === '9arm' ? '' : 'none';
}

async function saveSettings() {
    const cfg = getCfg();
    cfg.provider = document.getElementById('cfg-provider').value || 'gemini';
    cfg.apiKey = document.getElementById('cfg-api-key').value.trim();
    cfg.model = document.getElementById('cfg-model').value.trim() || DEFAULT_CFG.model;
    cfg.modelList = document.getElementById('cfg-model-list').value.split(',').map(s => s.trim()).filter(Boolean);
    if (!cfg.modelList.length)
        cfg.modelList = [cfg.model];
    cfg.temperature = parseFloat(document.getElementById('cfg-temp').value) || 0.7;
    if (window.ninoAgent) {
        const e1 = document.getElementById('cfg-time-limit'), e2 = document.getElementById('cfg-allow-k');
        window.ninoAgent.setLimits({ timeLimitSec: e1 ? e1.value : null, allowanceK: e2 ? e2.value : null });
    }
    cfg.ninearmApiKey = document.getElementById('cfg-9arm-key').value.trim();
    cfg.ninearmBaseUrl = document.getElementById('cfg-9arm-base').value.trim() || 'https://gateway.9arm.co/v1'; // แหล่ง: ยังไม่ได้ตรวจ
    cfg.ninearmModel = document.getElementById('cfg-9arm-model').value.trim() || 'qwen3.8-27b-fp8';
    cfg.ninearmTemperature = parseFloat(document.getElementById('cfg-9arm-temp').value);
    cfg.openaiApiKey = (document.getElementById('cfg-openai-key')?.value || '').trim();
    cfg.openaiModel = (document.getElementById('cfg-openai-model')?.value || '').trim() || 'gpt-6-luna';
    if (isNaN(cfg.ninearmTemperature))
        cfg.ninearmTemperature = 0.7;
    cfg.gpUrl = (document.getElementById('cfg-gp-url').value || '').trim();
    cfg.gpToken = (document.getElementById('cfg-gp-token').value || '').trim();
    cfg.gpModel = (document.getElementById('cfg-gp-model').value || '').trim();
    cfg.claudeProxyUrl = (document.getElementById('cfg-claude-url').value || '').trim();
    cfg.claudeProxyToken = (document.getElementById('cfg-claude-token').value || '').trim();
    cfg.claudeModel = (document.getElementById('cfg-claude-model').value || '').trim() || 'claude-haiku-5-5';
    {
        const e1 = document.getElementById('cfg-rp-length'), e2 = document.getElementById('cfg-vision-mode'), e3 = document.getElementById('cfg-img-ttl');
        if (e1)
            cfg.rpLength = e1.value || 'xlong';
        if (e2)
            cfg.visionMode = e2.value || 'auto';
        if (e3)
            cfg.imgTtlMin = parseInt(e3.value, 10) >= 0 ? parseInt(e3.value, 10) : 30;
    }
    if (cfg.provider === 'openai') {
        const native = window.ninoNative;
        if (!(native && native.keyVault && Number(native.bridgeLevel || 0) >= 8 && typeof window.ninoFetch === 'function')) {
            toast('OpenAI ต้องใช้ NINO Android ที่มี Native Vault (Bridge 8 ขึ้นไป) เพื่อไม่เก็บ API key ใน WebView');
            return;
        }
    }
    try {
        await setCfg(cfg);
        if (cfg.provider === 'openai') {
            const keyInput = document.getElementById('cfg-openai-key');
            if (keyInput) keyInput.value = getCfg().openaiApiKey === KEY_PH ? KEY_PH : '';
        }
    } catch (e) {
        toast('บันทึกไม่สำเร็จ: ตู้นิรภัยเขียนข้อมูลไม่ได้ (' + String(e && e.message || e).slice(0, 100) + ')');
        return;
    }
    session.contextManager = new ContextManager(cfg.maxTokens, cfg.model);
    updateModelBadge(activeModelName(cfg));
    document.getElementById('settings-modal').classList.add('hidden');
    toast('บันทึกแล้ว');
    const hasKey = providerHasKey(cfg);
    if (hasKey)
        setTimeout(() => {
            healthCheck();
            if (cfg.provider !== 'openai') ensureModelPool();
        }, 200);
}

function bind(id, ev, fn) {
    const el = document.getElementById(id);
    if (el)
        el.addEventListener(ev, fn);
}

function claudeAddOption() {
    const sel = document.getElementById('cfg-provider');
    if (!sel || sel.querySelector('option[value="claude"]'))
        return;
    const o = document.createElement('option');
    o.value = 'claude';
    o.textContent = 'Claude (ผ่าน proxy)';
    sel.appendChild(o);
}
