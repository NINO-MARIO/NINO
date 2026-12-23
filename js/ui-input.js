'use strict';
/* ระบบแนบรูป: ดู js/image-bridge.js (ปุ่ม , ถาดรูปในช่องข้อความ, ดวงตาช่วย, ตัวจับเวลาลบรูป) */
let _sendLock = false;

function updatePhaseUI(label, forcedPct) {
    const l = document.getElementById('phase-label'), b = document.getElementById('phase-bar'), e = document.getElementById('phase-eta');
    if (l && label)
        l.textContent = label;
    if (!b)
        return;
    const elapsed = Date.now() - _phaseStartTime;
    const p = typeof forcedPct === 'number' ? Math.min(0.95, forcedPct) : Math.min(0.95, elapsed / 8000);
    b.style.width = (p * 100).toFixed(1) + '%';
    if (e)
        e.textContent = window.ninoAgent && window.ninoAgent.phase() !== 'idle' ? window.ninoAgent.hud() : `${(elapsed / 1000).toFixed(1)}s`;
}

function endPhaseUI(ok) {
    const el = document.getElementById('phase-indicator'), b = document.getElementById('phase-bar'), l = document.getElementById('phase-label'), e = document.getElementById('phase-eta');
    if (b)
        b.style.width = '100%';
    if (l)
        l.textContent = ok ? 'เสร็จสิ้น' : 'ล้มเหลว';
    if (e)
        e.textContent = '';
    setTimeout(() => {
        if (el) {
            el.classList.add('hidden');
            el.classList.remove('flex');
        }
        if (b)
            b.style.width = '0%';
    }, 400);
}

function enterTaskMode() {
    session.taskMode = true;
    const b = document.getElementById('task-lock-badge');
    if (b) {
        b.classList.remove('hidden');
        b.classList.add('flex');
    }
    const i = document.getElementById('prompt-input'), s = document.getElementById('btn-send'), c = document.getElementById('btn-cancel');
    if (i) {
        i.disabled = true;
        i.placeholder = 'NINO กำลังลงมือ...';
    }
    if (s) {
        s.disabled = true;
        s.classList.add('opacity-40');
    }
    if (c)
        c.classList.remove('hidden');
}

function exitTaskMode() {
    session.taskMode = false;
    const b = document.getElementById('task-lock-badge');
    if (b) {
        b.classList.add('hidden');
        b.classList.remove('flex');
    }
    const i = document.getElementById('prompt-input'), s = document.getElementById('btn-send'), c = document.getElementById('btn-cancel');
    if (i) {
        i.disabled = false;
        i.placeholder = currentCharacter.mode === 'roleplay' ? `พูดคุยกับ ${currentCharacter.name}...` : 'สั่งงาน NINO...';
    }
    if (s) {
        s.disabled = false;
        s.classList.remove('opacity-40');
    }
    if (c)
        c.classList.add('hidden');
}

async function handleUserSend() {
    if (session.taskMode || _sendLock)
        return;
    const inp = document.getElementById('prompt-input');
    let txt = inp.value.trim();
    let displayTxt = txt;
    const creatorLanguage = window.ninoCreatorLanguage;
    const languageDecision = creatorLanguage ? creatorLanguage.interpret(txt) : { action: 'PASS' };
    if (languageDecision.action === 'BLOCK') {
        toast("Vaelthir mode: ใช้ได้เฉพาะคำสั่ง '" + creatorLanguage.enterPhrase + "' เพื่อดำเนินงานต่อ หรือ '" + creatorLanguage.exitPhrase + "' เพื่อกลับภาษาเดิม", 'warn');
        return;
    }
    if (languageDecision.action === 'EXIT') {
        session.messages.push({ sender: 'user', phase: session.phase, text: displayTxt, characterId: currentCharacter.id, characterName: currentCharacter.name });
        session.messages.push({ sender: 'nino', phase: session.phase, action: 'answer', reply: "Elar ven'tha. กลับสู่ภาษาไทยแล้วจ้า", characterId: currentCharacter.id, characterName: currentCharacter.name, characterAvatar: currentCharacter.avatar || '' });
        renderMessages();
        persistSession();
        toast('กลับสู่ภาษาเดิมแล้ว');
        return;
    }
    if (languageDecision.action === 'CONTINUE')
        txt = languageDecision.taskPrompt;
    const att = window.ninoImg ? window.ninoImg.getPending() : null;
    if (!txt && !att)
        return;
    let isRoleplay = currentCharacter.mode === 'roleplay';
    if (creatorLanguage && creatorLanguage.isActive() && isRoleplay) {
        await setMode('code', true);
        isRoleplay = currentCharacter.mode === 'roleplay';
    }
    let imgMeta = null;
    if (att) {
        _sendLock = true;
        try {
            imgMeta = await window.ninoImg.commit(att);
            window.ninoImg.clearPending();
        }
        catch (e) {
            toast('แนบรูปไม่สำเร็จ: ' + String(e && e.message || e).slice(0, 80), 'err');
            if (!txt)
                return;
        }
        finally {
            _sendLock = false;
        }
        if (!txt)
            txt = isRoleplay ? '*ยื่นรูปภาพให้ดู*' : '(ส่งรูปภาพ)';
    }
    inp.value = '';
    inp.dispatchEvent(new Event('input'));
    const userMsg = {
        sender: 'user', phase: session.phase, text: displayTxt, characterId: currentCharacter.id, characterName: currentCharacter.name
    };
    if (imgMeta)
        userMsg.image = imgMeta;
    session.messages.push(userMsg);
    if (_activeStreamController && !_activeStreamController.signal.aborted && window.ninoObs)
        ninoObs.log('W', 'chat', 'ส่งข้อความใหม่ทั้งที่คำขอเดิมยังค้าง (ไม่ได้ยกเลิกคำขอเดิม)');
    _activeStreamController = new AbortController();
    const localReqId = ++_requestId;
    if (isRoleplay) {
        session.memory.lastQuery = txt;
        session.fileWriteCounts = {};
        renderMessages();
        enterTaskMode();
        try {
            await runRoleplayTurn(txt);
        }
        finally {
            exitTaskMode();
        }
        if (localReqId !== _requestId)
            return;
        updateBudgetUI();
        persistSession();
        const _ps = _pendingSwitch;
        _pendingSwitch = null;
        if (_ps && _ps.mode === 'code') {
            await setMode('code', true);
            document.getElementById('prompt-input').value = '[NINO สลับโหมดเอง] ' + _ps.goal;
            await handleUserSend();
        }
        return;
    }
    const intent = detectIntent(txt, session.files[session.currentFile] || session.files['index.html'] || '');
    session.memory.lastIntent = intent.intent;
    session.memory.lastQuery = txt;
    session.fileWriteCounts = {};
    _fileFingerprintCache.clear();
    if (!orchestratorState.paused) {
        if (session.ambitionDeclared && !session.taskMode && session.messages.length > 0) {
            session.ambitionTarget = 0;
            session.ambitionDeclared = false;
            session.checklist = [];
            session._lastSeenSize = 0;
            session._lastMilestone = 0;
        }
        if (!session.ambitionDeclared) {
            const parsed = parseExplicitTarget(txt);
            if (parsed) {
                session.ambitionTarget = parsed;
                session.ambitionDeclared = true;
                session._lastMilestone = 0;
                addMemoryEvent(`ambition: pre-declared ${parsed} chars จากคำขอ`, ['ambition'], 5);
            }
        }
    }
    renderMessages();
    startPhaseUI();
    enterTaskMode();
    _phaseTimer = setInterval(() => updatePhaseUI(null, null), 200);
    let res;
    try {
        if (imgMeta && window.ninoImg) {
            updatePhaseUI('กำลังอ่านรูปภาพ...', 0.1);
            await window.ninoImg.buildContext(userMsg, { mode: 'code', signal: _activeStreamController.signal });
        }
        if (orchestratorState.paused && orchestratorState.pendingQuestion) {
            orchestratorState.pendingUserText = orchestratorState.pendingUserText || txt;
            res = await resumeOrchestrator(txt);
        }
        else {
            orchestratorState.pendingUserText = txt;
            res = await orchestratorRun(txt);
        }
    }
    catch (e) {
        res = {
            reply: 'เกิดข้อผิดพลาด: ' + String(e && e.message || e), action: 'ask', filename: '', code: '', reasoning: 'ERR', done: true, error: true
        };
    }
    finally {
        if (_phaseTimer) {
            clearInterval(_phaseTimer);
            _phaseTimer = null;
        }
        exitTaskMode();
        if (imgMeta && window.ninoImg) {
            try {
                window.ninoImg.endTurn(imgMeta);
            }
            catch (_) { }
        }
    }
    if (localReqId !== _requestId)
        return;
    if (creatorLanguage && creatorLanguage.isActive() && res && typeof res.reply === 'string')
        res.reply = creatorLanguage.decorateReply(res.reply);
    const isErr = res && (res.error || String(res.reasoning || '').startsWith('ERR'));
    if (session.seedStep === 0)
        session.seedStep = 1;
    session.phase++;
    session.messages.push({
        sender: 'nino', phase: session.phase, action: res.action, filename: res.filename, code: res.code, reply: res.reply, cg: res.cg, reasoning: res.reasoning, thinking: res.thinking, done: res.done, error: isErr, characterId: currentCharacter.id, characterName: currentCharacter.name, characterAvatar: currentCharacter.avatar || ''
    });
    episodicStore.addEpisode(txt + ' → ' + (res.reply || '').slice(0, 150), ['chat', intent.intent]);
    if (episodicStore.episodes.length % 20 === 0)
        episodicStore.decayAndPrune();
    vectorStore.addDocument(txt + ' ' + (res.reply || '').slice(0, 200), { phase: session.phase, intent: intent.intent });
    if (!isErr && res && res.done) {
        const taskLabel = txt.slice(0, 60).replace(/\s+/g, ' ').trim();
        const curSize = (session.files[session.currentFile] || '').length;
        summarizeCompletedTask(taskLabel, session.currentFile, intent.intent, curSize);
        if (session.memory.events.length > 80)
            await compactMemory();
    }
    updateBudgetUI();
    renderMessages();
    if (session.memory.events.length > 250)
        await compactMemory();
    renderMemoryDrawer();
    endPhaseUI(!isErr);
    persistSession();
}

async function cancelCurrent() {
    if (window.ninoObs)
        ninoObs.log('W', 'chat', 'ผู้ใช้กดยกเลิก · กำลังตอบอยู่=' + !!(_activeStreamController && !_activeStreamController.signal.aborted));
    if (window.ninoAgent)
        window.ninoAgent.journal.note('ผู้ใช้ยกเลิกที่ ' + Math.round(window.ninoAgent.elapsed()) + 's');
    if (_activeStreamController) {
        try {
            _activeStreamController.abort();
        }
        catch (_) { }
    }
    _requestId++;
    orchestratorState.done = true;
    orchestratorState.paused = false;
    exitTaskMode();
    if (_phaseTimer) {
        clearInterval(_phaseTimer);
        _phaseTimer = null;
    }
    endPhaseUI(false);
    toast('ยกเลิกแล้ว', 'warn');
    setStatus('on', 'พร้อมทำงาน');
}

function copyToClipboard(text, label) {
    const success = () => toast(`${label || 'คัดลอก'}แล้ว (${text.length.toLocaleString()} ตัวอักษร)`);
    const fallback = () => fallbackCopy(text, success);
    if (navigator.clipboard && navigator.clipboard.writeText && !/(iPad|iPhone|iPod)/.test(navigator.userAgent)) {
        navigator.clipboard.writeText(text).then(success, fallback);
    }
    else {
        fallback();
    }
}

function fallbackCopy(text, done) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;inset:auto 8px 8px 8px;z-index:100001;width:calc(100% - 16px);height:6em;opacity:.98;background:#fff;color:#111;font:14px monospace';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
        ok = document.execCommand('copy');
    }
    catch (_) { }
    if (ok) {
        ta.remove();
        done();
    }
    else {
        toast('คัดลอกไม่สำเร็จ', 'err');
    }
}

function installLogs() {
    const overlay = document.getElementById('logs-panel');
    const bodyEl = document.getElementById('logs-body');
    const countEl = document.getElementById('logs-count');
    if (!overlay || !bodyEl)
        return;
    function collect() {
        return (session.messages || [])
            .filter(m => m && m.sender === 'nino' && m.thoughts)
            .map(m => ({ name: m.characterName || 'AI', mood: m.mood || '', text: String(m.thoughts), flags: Array.isArray(m.thoughtFlags) ? m.thoughtFlags : [] }));
    }
    function render() {
        const items = collect();
        countEl.textContent = items.length + ' รายการ';
        bodyEl.textContent = '';
        if (!items.length) {
            bodyEl.textContent = 'ยังไม่มีบันทึกคิด — จะเริ่มบันทึกเมื่อตัวละครตอบข้อความถัดไป';
            return;
        }
        items.forEach(it => {
            const h = document.createElement('div');
            h.style.cssText = 'color:#F28AB2;margin-top:10px';
            h.textContent = it.name + (it.mood && window.ninoMood ? ' · อารมณ์: ' + window.ninoMood.info(it.mood).label : '');
            const p = document.createElement('pre');
            p.style.cssText = 'white-space:pre-wrap;word-break:break-word;margin:4px 0 0;font:inherit;color:#e0e0e0';
            p.textContent = it.text;
            bodyEl.append(h, p);
            it.flags.forEach(f => {
                const fl = document.createElement('div');
                fl.style.cssText = 'font-size:11px;margin-top:2px;color:' + (f.level === 'warn' ? '#F26D78' : '#A79BB3');
                fl.textContent = (f.level === 'warn' ? '⚠ ' : 'ℹ ') + f.msg;
                bodyEl.append(fl);
            });
        });
        bodyEl.scrollTop = bodyEl.scrollHeight;
    }
    function open() {
        render();
        overlay.style.display = 'flex';
    }
    function close() {
        overlay.style.display = 'none';
    }
    const btnR = document.getElementById('nino-review');
    if (btnR)
        btnR.addEventListener('click', open);
    const btnC = document.getElementById('logs-close');
    if (btnC)
        btnC.addEventListener('click', close);
    const btnCp = document.getElementById('logs-copy');
    if (btnCp)
        btnCp.addEventListener('click', () => copyToClipboard(collect().map(it => '### ' + it.name + '\n' + it.text).join('\n\n'), 'คัดลอกบันทึกคิด'));
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && overlay.style.display === 'flex')
            close();
    });
}

function switchTab(target) {
    session.phase = target;
}
