'use strict';

/* รัน JS ที่โมเดลเขียนใน Web Worker แยกเธรด:
 * - Worker ไม่มี DOM, localStorage, คุกกี้ ของแอป จึงอ่าน API key ไม่ได้
 * - ลบ fetch / XHR / WebSocket / importScripts / Worker / IndexedDB / Cache ก่อนรันโค้ดของโมเดล
 * - หมดเวลาแล้ว terminate ทั้ง worker ได้ แม้โค้ดวนลูปไม่รู้จบ (ไม่ค้างแอป) */
const _RUNJS_WORKER_SRC = [
    "'use strict';",
    "['fetch','XMLHttpRequest','WebSocket','EventSource','importScripts','Worker','SharedWorker','indexedDB','caches'].forEach(function (k) {",
    "  try { delete self[k]; } catch (e) {}",
    "  try { self[k] = undefined; } catch (e) {}",
    "});",
    "self.onmessage = function (ev) {",
    "  var code = String((ev.data && ev.data.code) || '');",
    "  var logs = [];",
    "  function fmt(a) { return Array.prototype.map.call(a, function (v) { return String(v); }).join(' '); }",
    "  var c = {",
    "    log: function () { logs.push(fmt(arguments)); },",
    "    error: function () { logs.push('ERR:' + fmt(arguments)); },",
    "    warn: function () { logs.push('WARN:' + fmt(arguments)); }",
    "  };",
    "  try {",
    "    var fn = new Function('console', code);",
    "    var ret = fn(c);",
    "    self.postMessage({ ok: true, logs: logs, ret: String(ret) });",
    "  } catch (e) {",
    "    self.postMessage({ ok: false, logs: logs, error: String((e && e.message) || e) });",
    "  }",
    "};"
].join('\n');

function _runJsSandboxed(code, timeoutMs) {
    return new Promise(function (resolve) {
        var done = false, w = null, url = null, timer = null;
        function finish(r) {
            if (done) return;
            done = true;
            clearTimeout(timer);
            try { if (w) w.terminate(); } catch (e) {}
            try { if (url) URL.revokeObjectURL(url); } catch (e) {}
            resolve(r);
        }
        try {
            url = URL.createObjectURL(new Blob([_RUNJS_WORKER_SRC], { type: 'text/javascript' }));
            w = new Worker(url);
        } catch (e) {
            finish({ ok: false, error: 'sandbox unavailable: ' + String(e && e.message || e) });
            return;
        }
        w.onmessage = function (ev) {
            var d = ev.data || {};
            finish({ ok: !!d.ok, logs: d.logs || [], ret: d.ret, error: d.error });
        };
        w.onerror = function (ev) { finish({ ok: false, error: String(ev && ev.message || 'worker error') }); };
        timer = setTimeout(function () { finish({ ok: false, error: 'timeout ' + timeoutMs + 'ms' }); }, timeoutMs);
        w.postMessage({ code: String(code) });
    });
}

async function dispatchTool(call) {
    const a = call.args || {};
    try {
        if (COMMON_TOOLS.test(String(call.name || '')))
            return await dispatchCommon(call);
        if (String(call.name || '').indexOf('gh_') === 0)
            return await dispatchGH(call);
        if (call.name === 'update_memory') {
            const value = String(a.value || '');
            const priority = Math.max(1, Math.min(10, Number(a.priority) || 5));
            const tags = Array.isArray(a.tags) ? a.tags : extractTags(`${a.key || ''} ${value}`);
            session.memory.facts.push({
                id: `fact-${Date.now()}`, key: String(a.key || ''), value, priority, tags, embedding: embedText(`${a.key || ''} ${value}`), createdAt: Date.now(), updatedAt: Date.now()
            });
            if (session.memory.facts.length > 50)
                session.memory.facts = session.memory.facts.slice(-50);
            addMemoryEvent(`memory: ${a.key}`, tags, 3);
            renderMemoryDrawer();
            return { ok: true, result: true, error: null };
        }
        if (call.name === 'ask_user') {
            const question = String(a.question || 'ขอรายละเอียดเพิ่มเติม');
            orchestratorState.pendingQuestion = question;
            session.messages.push({ sender: 'nino', phase: session.phase, action: 'ask', reply: question, reasoning: 'รอคำตอบ' });
            renderMessages();
            return { ok: true, result: 'paused', error: null, pause: true };
        }
        if (call.name === 'web_fetch') {
            const url = String(a.url || '');
            if (!/^https:\/\//i.test(url))
                return { ok: false, result: null, error: 'invalid url' };
            try {
                const res = await _fetchWithTimeout(url, { method: 'GET' });
                const raw = await res.text();
                const stripped = raw.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 4000);
                recordMemoryEvent('web_fetch [' + url + '] ' + stripped.length + ' chars', ['web'], 3);
                return { ok: true, result: stripped || '(empty)', error: null };
            }
            catch (err) {
                return { ok: false, result: null, error: 'fetch failed: ' + String(err && err.message || err) };
            }
        }
        if (call.name === 'run_js') {
            const code = String(a.code || '');
            if (!code)
                return { ok: false, result: null, error: 'code empty' };
            if (code.length > 20000)
                return { ok: false, result: null, error: 'code too long (max 20000 chars)' };
            const r = await _runJsSandboxed(code, 3000);
            if (!r.ok)
                return { ok: false, result: null, error: 'run_js error: ' + String(r.error || 'unknown') };
            recordMemoryEvent('run_js ' + code.length + ' chars', ['runjs'], 2);
            const out = (r.logs || []).concat(['RETURN:' + String(r.ret)]);
            return { ok: true, result: out.join('\n').slice(0, 2000), error: null };
        }
        if (call.name === 'self_diagnose') {
            const r = await selfDiagnose();
            return { ok: true, result: JSON.stringify(r), error: null };
        }
        if (call.name === 'tool_recover') {
            const r = toolAutoRecover({ name: a.name || '', args: a.args || {} }, { ok: false, error: a.error || '' });
            return { ok: true, result: JSON.stringify(r), error: null };
        }
        if (call.name === 'self_test') {
            const r = await selfDiagnose();
            const boot = {
                gh: typeof window.ninoGH !== 'undefined', upgrade: typeof window.ninoSelfUpgrade !== 'undefined', sw: typeof navigator !== 'undefined' && !!navigator.serviceWorker
            };
            return { ok: true, result: JSON.stringify({ diagnosis: r, boot }), error: null };
        }
        if (call.name === 'self_upgrade') {
            if (window.ninoGH && window.ninoGH.configured())
                return {
                    ok: false, result: null, error: 'ปิด self_upgrade แล้ว (เขียนทับทั้งไฟล์เสี่ยงพังทั้งแอป) — ใช้ gh_edit แล้ว gh_commit'
                };
            if (!window.ninoSelfUpgrade)
                return { ok: false, result: null, error: 'ninoSelfUpgrade not loaded' };
            var results = await window.ninoSelfUpgrade.applyUpgrade({ files: call.args.files || {}, note: call.args.note || 'NINO self-upgrade' });
            return { ok: true, result: JSON.stringify(results), error: null };
        }
        return { ok: false, result: null, error: 'unknown tool' };
    }
    catch (err) {
        return { ok: false, result: null, error: String(err) };
    }
}

function checkQualityGate(html) {
    html = html || '';
    const checks = {
        size: html.length >= 100, tags: /<!DOCTYPE/i.test(html) && /<html/i.test(html) && /<body/i.test(html) && /<\/html>/i.test(html), script: /<script/i.test(html) && /(requestAnimationFrame|setInterval|addEventListener|onclick)/i.test(html), interactive: (html.match(/<button|<input|<select|<canvas|addEventListener\s*\(\s*['"]click/gi) || []).length >= 3
    };
    const passed = Object.values(checks).every(Boolean);
    const failed = Object.entries(checks).filter(([_, v]) => !v).map(([k]) => k);
    const hasContainer = /<canvas|<div[^>]+id=["'](app|game|container|main|board|root)/i.test(html);
    return { passed, failed, size: html.length, hasContainer };
}

const RUNTIME_JS_PATH = /^(app\.js|js\/[\w.-]+\.js)$/;
const CRITICAL_FNS = ['orchestratorRun', 'detectIntent', 'buildSystemPrompt', 'checkQualityGate', 'dispatchTool', 'runRoleplayTurn'];

async function selfDiagnose() {
    const results = [];
    const gh = window.ninoGH;
    if (!gh || !gh.configured()) {
        results.push({ level: 'ok', msg: 'ยังไม่ได้ตั้งค่า GitHub — ไม่มีไฟล์รีโปให้ตรวจ' });
        return { ok: true, results, timestamp: Date.now() };
    }
    const staged = gh.stagedList();
    if (!staged.length)
        results.push({ level: 'ok', msg: 'ไม่มีไฟล์ staged' });
    for (const p of staged) {
        const t = await gh.readText(p);
        if (t === null) {
            results.push({ level: 'ok', msg: p + ': ถูกลบ' });
            continue;
        }
        const e = gh.check(p, t);
        results.push({ level: e ? 'error' : 'ok', msg: p + ': ' + (e ? 'ไวยากรณ์ผิด ' + e : 'ไวยากรณ์ผ่าน') });
    }
    if (staged.some(p => RUNTIME_JS_PATH.test(p))) {
        const files = gh.paths().filter(p => RUNTIME_JS_PATH.test(p));
        const seen = {};
        const dupes = [];
        for (const p of files) {
            const t = await gh.readText(p);
            if (t === null)
                continue;
            for (const m of t.matchAll(/^(?:async\s+)?(?:function\*?|class|const|let|var)\s+([A-Za-z_$][\w$]*)/gm)) {
                if (seen[m[1]] && seen[m[1]] !== p)
                    dupes.push(m[1] + ' (' + seen[m[1]] + ' + ' + p + ')');
                seen[m[1]] = seen[m[1]] || p;
            }
        }
        results.push({ level: dupes.length ? 'error' : 'ok', msg: dupes.length ? 'ชื่อระดับบนสุดซ้ำข้ามไฟล์: ' + dupes.join(', ') : 'ไม่มีชื่อซ้ำข้ามไฟล์ (' + Object.keys(seen).length + ' ชื่อ ใน ' + files.length + ' ไฟล์)' });
        const missing = CRITICAL_FNS.filter(f => !seen[f]);
        results.push({ level: missing.length ? 'error' : 'ok', msg: missing.length ? 'ฟังก์ชันหลักหาย: ' + missing.join(', ') : 'ฟังก์ชันหลักครบ' });
    }
    return { ok: results.every(r => r.level !== 'error'), results, timestamp: Date.now() };
}

function toolAutoRecover(call, result) {
    if (!result || result.ok)
        return null;
    const err = String(result.error || '');
    const name = String(call.name || '');
    if (name.indexOf('gh_') === 0) {
        if (/line.*out of range|line number/i.test(err))
            return {
                action: 'retry', hint: 'Line numbers shifted. Re-read target range with gh_read, then retry gh_edit with corrected line numbers.', retry: true
            };
        if (/not found|no such file/i.test(err))
            return { action: 'locate', hint: 'Path not found. Use gh_tree to list files, then retry with correct path.', retry: true };
        if (/rev mismatch|conflict/i.test(err))
            return { action: 'rebase', hint: 'Rev conflict. Re-read file for current rev, then retry.', retry: true };
        if (/rate.?limit|429|too many/i.test(err))
            return { action: 'wait', hint: 'Rate limited (429). Wait ~5s then retry the same call.', retry: true };
        if (/network|fetch failed|timeout|aborted|ECONNRESET|socket/i.test(err))
            return { action: 'retry', hint: 'Network error. Retry once. If fails again, report to user.', retry: true };
    }
    if (/context.*too long|token.*limit|exceed.*context|prompt.*too/i.test(err))
        return { action: 'compress', hint: 'Context overflow. Trim old history or split task into smaller steps.', retry: false };
    if (/invalid.*key|authentication|401|403|unauthorized/i.test(err))
        return { action: 'stop', hint: 'Auth error (401/403). Check API key in settings. Do not retry.', retry: false };
    if (/parse.*json|JSON\.parse|Unexpected token/i.test(err))
        return {
            action: 'retry', hint: 'JSON parse error. Ensure output is valid JSON. Retry once with cleaner formatting.', retry: true
        };
    return { action: 'stop', hint: 'No auto-recovery: ' + err.slice(0, 200), retry: false };
}

function isChatGPTProductOnlyRequest(userText) {
    const text = String(userText || '').trim();
    if (!/\bchatgpt\b/i.test(text))
        return false;
    const explicitNinoTarget = /\b(?:in|for|within)\s+(?:the\s+)?NINO\b|\bNINO(?:'s)?\s+(?:app|project|repo|code|integration|tools|lane)\b|(?:ใน|ของ|สำหรับ)\s*NINO\b|(?:อัปเกรด|อัพเกรด|upgrade)\s+NINO\b|ChatGPT\s+Tools\s+Lane/i.test(text);
    return !explicitNinoTarget;
}

function buildCreatorIntentEnvelope(userText, preFlight, ghTurn, toolName, gh) {
    const raw = String(userText || '').trim();
    const explicitTask = /^(?:implement|create|build|fix|edit|modify|update|add|delete|remove|refactor|continue|develop|patch|open|submit|commit|เปิด|สร้าง|ทำต่อ|ทำเลย|ลงมือทำ|พัฒนา|แก้|เพิ่ม|ลบ|ปรับ|เปลี่ยน|ดำเนินการต่อ|i want you to\s+(?:implement|create|build|fix|edit|modify|update|add|delete|remove|refactor|continue|develop|patch|open|submit|commit)\b|i need you to\s+(?:implement|create|build|fix|edit|modify|update|add|delete|remove|refactor|continue|develop|patch|open|submit|commit)\b|please\s+(?:implement|create|build|fix|edit|modify|update|add|delete|remove|refactor|continue|develop|patch|open|submit|commit)\b)/i.test(raw)
        || /(?:^|\s)(?:ช่วย|ขอให้)\s*(?:implement|create|build|fix|edit|modify|update|add|delete|remove|refactor|continue|develop|patch|พัฒนา|แก้|เพิ่ม|สร้าง|ปรับ|เปลี่ยน|ลบ|ย้าย|ทำต่อ|เปิด)/i.test(raw)
        || /^(?:can|could) you (?:please )?(?:implement|create|build|fix|edit|modify|update|add|delete|remove|refactor|continue|develop|patch|open|submit|commit)\b/i.test(raw)
        || /^(?:help me|i want to|i need to)\s+(?:implement|create|build|fix|edit|modify|update|add|delete|remove|refactor|continue|develop|patch|open|submit|commit)\b/i.test(raw);
    const proposal = !explicitTask && /^(?:can we|could we|should we|would we|what if|เราสามารถ|เราควร|ถ้าเรา|มีทางไหม|เป็นไปได้ไหม)/i.test(raw);
    const question = !explicitTask && !proposal && (/^(?:how|why|what|where|when|who|can you|could you|would you|will you|do we|does NINO|is NINO|please explain|explain|tell me|show me|i want to know|อธิบาย|ช่วยอธิบาย|ขอให้อธิบาย|ดูโค้ด|ทำไม|อย่างไร|ยังไง|อะไร|ที่ไหน|เมื่อไร|ได้ไหม)/i.test(raw)
        || /(?:ได้ไหม|ได้หรือไม่|ควรไหม)\s*[?？]?$/i.test(raw)
        || /(?:question|คำถาม|อยากรู้|สงสัย)/i.test(raw)
        || !!(preFlight && (preFlight.intent === 'EXPLAIN' || preFlight.intent === 'CHAT')));
    const explore = !explicitTask && !proposal && !question
        && /\b(?:inspect|review|audit|analy[sz]e|research|search|check|examine)\b|ตรวจสอบ|เช็ก|เช็ค|วิเคราะห์|สำรวจ|ค้นหา|อ่าน|ดู/i.test(raw)
        && !/(?:implement|create|build|fix|edit|modify|update|add|delete|remove|refactor|develop|patch|แก้|เพิ่ม|ลบ|ปรับ|เปลี่ยน|พัฒนา|สร้าง)/i.test(raw);
    const negatedTask = /(?:do not|don't|never|avoid|not to|no need to|ห้าม|อย่า|ไม่ต้อง|ไม่ให้|ไม่ควร)\s+(?:to\s+)?(?:implement|create|build|fix|edit|modify|update|add|delete|remove|refactor|continue|develop|improve|enhance|patch|พัฒนา|แก้|เพิ่ม|ลบ|ปรับ|เปลี่ยน|สร้าง|ทำต่อ)/i.test(raw);
    const taskVerb = explicitTask || (!negatedTask && (/(?:\b(?:implement|create|build|fix|edit|modify|update|add|delete|remove|refactor|continue|develop|improve|enhance|patch)\b|พัฒนา|แก้|เพิ่ม|ลบ|ปรับ|เปลี่ยน|สร้าง|ทำต่อ)/i.test(raw)
        || /(?:\bto\s+(?:develop|build|implement|fix|update|improve)\s+NINO\b|เพื่อ\s*(?:พัฒนา|ปรับปรุง)\s*NINO)/i.test(raw)));
    const intentClass = proposal ? 'PROPOSAL' : question ? 'QUESTION' : explore ? 'EXPLORE' : ghTurn && taskVerb ? 'TASK' : 'EXPLORE';
    const scope = gh && typeof gh.scope === 'function' ? gh.scope() : null;
    const explicitNinoTarget = /\bNINO\b|NINO(?:'s)?\s+(?:project|repo|repository|code|app|tools|lane)|(?:ใน|ของ|สำหรับ)\s*NINO/i.test(raw);
    const targetReady = !!(ghTurn && explicitNinoTarget && scope && String(scope.owner).toLowerCase() === 'nino-mario' && String(scope.repo).toLowerCase() === 'nino' && scope.branch);
    const repository = targetReady ? String(scope.owner + '/' + scope.repo).toLowerCase() : '';
    const taskAuthorized = targetReady && intentClass === 'TASK' && taskVerb;
    const allowedActions = [];
    const denied = function (verbs) {
        return new RegExp('(?:do not|don.t|never|avoid|not to|no need to|ห้าม|อย่า|ไม่ต้อง|ไม่ให้|ไม่ควร)\\s+(?:to\\s+)?(?:' + verbs + ')', 'i').test(raw);
    };
    if (taskAuthorized) {
        if (!denied('edit|modify|write|แก้|ปรับ|เขียน')) allowedActions.push('gh_edit');
        if (!denied('create|add|สร้าง|เพิ่ม')) allowedActions.push('gh_create');
        if (!denied('stage|push|จัดเก็บการแก้ไข')) allowedActions.push('gh_push');
        if (/\bcommit\b|คอมมิท/i.test(raw) && !denied('commit|คอมมิท')) allowedActions.push('gh_commit');
        if (/\b(?:PR|pull request)\b/i.test(raw) && /(?:open|create|submit|เปิด|สร้าง|ขอเปิด|ขอสร้าง)/i.test(raw) && !denied('open|create|submit|เปิด|สร้าง')) allowedActions.push('gh_pr');
        if (/^(?:delete|remove|drop|ลบ|เอาออก)|^(?:please|help me|ช่วย|ขอให้)\s*(?:delete|remove|drop|ลบ|เอาออก)/i.test(raw) && !denied('delete|remove|drop|ลบ|เอาออก')) allowedActions.push('gh_delete');
        if (/^(?:move|rename|ย้าย|เปลี่ยนชื่อ)|^(?:please|help me|ช่วย|ขอให้)\s*(?:move|rename|ย้าย|เปลี่ยนชื่อ)/i.test(raw) && !denied('move|rename|ย้าย|เปลี่ยนชื่อ')) allowedActions.push('gh_move');
        if (/^(?:restore|recover|คืนค่า|กู้คืน)|^(?:please|help me|ช่วย|ขอให้)\s*(?:restore|recover|คืนค่า|กู้คืน)/i.test(raw) && !denied('restore|recover|คืนค่า|กู้คืน')) allowedActions.push('gh_restore');
        if (/^(?:discard|ทิ้ง|ยกเลิก stage)|^(?:please|help me|ช่วย|ขอให้)\s*(?:discard|ทิ้ง|ยกเลิก stage)/i.test(raw) && !denied('discard|ทิ้ง|ยกเลิก stage')) allowedActions.push('gh_discard');
        if (/^(?:create|make|สร้าง)\s+(?:a\s+)?(?:folder|directory|โฟลเดอร์|ไดเรกทอรี)|^(?:please|help me|ช่วย|ขอให้)\s*(?:create|make|สร้าง)\s+(?:a\s+)?(?:folder|directory|โฟลเดอร์|ไดเรกทอรี)/i.test(raw) && !denied('create|make|สร้าง')) allowedActions.push('gh_mkdir');
    }
    const impact = toolName === 'gh_pr' ? 'pull-request-create'
        : toolName === 'gh_commit' ? 'repository-commit'
        : (toolName === 'gh_delete' || toolName === 'gh_discard') ? 'destructive'
        : 'repository-stage-write';
    return {
        schemaVersion: 1,
        instructionRaw: raw,
        intentClass: intentClass,
        target: targetReady ? { type: 'NINO_PROJECT', repository: repository, branch: scope.branch } : { type: 'UNRESOLVED' },
        requestedOutcome: raw,
        authorization: taskAuthorized ? 'explicit-current-turn' : 'none',
        impact: impact,
        scopeInclusions: taskAuthorized ? [repository + '@' + scope.branch] : [],
        scopeExclusions: ['merge', 'release', 'deploy', 'permission changes', 'secret changes'],
        approvalBinding: taskAuthorized ? { repository: repository, branch: scope.branch, instructionRaw: raw, allowedActions: allowedActions.slice() } : null,
        allowedActions: allowedActions,
        mutationAllowed: taskAuthorized && allowedActions.indexOf(toolName) >= 0,
        source: 'orchestrator-user-turn'
    };
}
window.ninoCreatorIntentPolicy = { buildForTool: buildCreatorIntentEnvelope };

async function orchestratorRun(userText) {
    window.ninoCreatorIntent = null;
    if (isChatGPTProductOnlyRequest(userText)) {
        window.ninoCreatorIntent = {
            instructionRaw: String(userText || ''),
            intentClass: 'QUESTION',
            target: 'CHATGPT_PRODUCT',
            mutationAllowed: false,
            source: 'orchestrator-entry-guard'
        };
        try {
            if (window.ninoFocusChat && typeof window.ninoFocusChat.chatTurn === 'function')
                return await window.ninoFocusChat.chatTurn(String(userText || ''));
            return {
                reply: 'ข้อความนี้เกี่ยวกับผลิตภัณฑ์ ChatGPT ไม่ใช่งานแก้ไข NINO จึงไม่ได้เรียกเครื่องมือหรือแก้ไขรีโป',
                action: 'explain',
                filename: '',
                code: '',
                reasoning: 'creator-intent: CHATGPT_PRODUCT; no NINO tools invoked',
                done: true,
                tool_call: null
            };
        }
        finally {
            window.ninoCreatorIntent = null;
        }
    }
    let ghTurn = !!(window.ninoGH && window.ninoGH.wantsGH(userText));
    if (window.ninoGH) {
        window.ninoGH.resetTurn();
        window.ninoGH.setActive(ghTurn);
        if (ghTurn)
            await window.ninoGH.ensureTree();
    }
    if (window.ninoAgent) {
        if (!_nestedRp)
            window.ninoAgent.begin('code');
        if (!/^(ต่อ|ทำต่อ|continue|)/i.test(String(userText).trim()))
            window.ninoAgent.journal.setTask(String(userText));
        if (window.ninoGH && window.ninoGH.configured()) {
            try {
                if (window.ninoAgent.skill.size() === 0) {
                    const _sk = await window.ninoGH.readText('Skill.md');
                    if (_sk)
                        window.ninoAgent.skill.set(_sk);
                }
                else if (typeof window.ninoSkillRefresh === 'function')
                    await window.ninoSkillRefresh();
            }
            catch (_) { }
        }
    }
    orchestratorState.step = 0;
    orchestratorState.history = [];
    orchestratorState.done = false;
    orchestratorState.planOnlyCount = 0;
    orchestratorState.llmCallCount = 0;
    orchestratorState.gateRetries = 0;
    orchestratorState.noopCount = 0;
    orchestratorState.phase = 'PLAN';
    const LLM_CALL_CAP = 400;
    const history = orchestratorState.history;
    let output = { reply: '', action: 'explain', filename: '', code: '', reasoning: '', done: false };
    let stepCap = ORCH_MAX_STEPS, phaseNo = 1;
    for (let step = 1;; step++) {
        if (step > stepCap) {
            const _A = window.ninoAgent;
            if (!(_A && _A.canExtend && _A.canExtend()) || phaseNo >= ORCH_MAX_PHASES_SLEEP)
                break;
            phaseNo++;
            stepCap += ORCH_MAX_STEPS;
            if (_A.journal && _A.journal.note)
                try { _A.journal.note('เฟสต่อเนื่องอัตโนมัติ #' + phaseNo + ' (โหมดหลับ)'); } catch (e) { }
        }
        if (_activeStreamController && _activeStreamController.signal.aborted) {
            output = { reply: 'ยกเลิกแล้ว', action: 'ask', done: true, reasoning: 'aborted' };
            break;
        }
        orchestratorState.step = step;
        if (history.length > 10) {
            const _old = history.splice(0, history.length - 10);
            history.unshift({
                role: 'system', content: '[COMPRESSED ' + _old.length + ' steps: ' + _old.map(h => (h.role || '?') + '→' + String(h.content || '').slice(0, 60)).join(' | ') + ' ]'
            });
        }
        const preFlight = detectIntent(userText, session.files[session.currentFile] || session.files['index.html'] || '');
        session.memory.lastIntent = preFlight.intent;
        const curDoc = session.files[session.currentFile] || session.files['index.html'] || '';
        if (preFlight.intent === 'CHAT' && step === 1 && !String(userText).includes('[ANSWER]')) {
            const _greeted = session.messages.some(m => m.sender === 'nino' && m.reasoning === 'greeting');
            const greetingReply = _greeted ? 'ค่ะ มีอะไรให้ช่วยต่อไหมคะ' : (currentCharacter.greeting || `สวัสดีค่ะ ฉันคือ ${currentCharacter.name || 'NINO'} — พร้อมช่วยเขียนโค้ดเสมอ บอกได้เลยว่าอยากสร้างอะไร`);
            return {
                reply: greetingReply, action: 'ask', thinking: `TIER: N/A | SIZE: ${curDoc.length} chars | STRATEGY: chat`, checklist: [], tool_call: null, final: '', done: true, reasoning: _greeted ? 'chat reply' : 'greeting'
            };
        }
        const qg = checkQualityGate(curDoc);
        const mem = retrieveContext(userText);
        const editIntent = /delete|remove|drop|hide|rewrite|rebuild|redo|fix|edit|change|tweak|update|modify|explain|why|how|review|ลบ|เอาออก|ตัด|ซ่อน|ทำใหม่|รื้อ|เขียนใหม่|แก้|ปรับ|เปลี่ยน|เพิ่ม|อธิบาย|ทำไม|ดู/i.test(userText) || ghTurn;
        const explainIntent = /explain|why|how|อธิบาย|ทำไม/i.test(userText);
        let hint = '';
        if (curDoc.length > 0 && editIntent && !ghTurn)
            hint = explainIntent ? '\nINTENT: EXPLAIN. No file changes.' : '\nINTENT: Existing-file. Make targeted edits. Report delta in reply.';
        const context = `${userText}

[INTENT: ${preFlight.intent}]
[FILE: ${session.currentFile} (${curDoc.length} chars), QG: ${qg.passed ? 'PASS' : 'MISSING ' + qg.failed.join(',')}]${hint}

[FACTS]
${mem.facts.map(f => f.key + ': ' + f.value).join('\n') || '(none)'}
[RECENT]
${mem.events.map(e => e.desc).join('\n') || '(none)'}
${window.ninoAgent ? window.ninoAgent.statusLine() : ''}
[HISTORY]
${formatAgentHistory(history)}`;
        let payload;
        let retry = 0;
        const signal = _activeStreamController ? _activeStreamController.signal : null;
        const genIdx = session.messages.length;
        session.messages.push({ sender: 'nino', phase: session.phase, action: 'explain', reply: '', thinking: '', reasoning: '', streaming: true });
        renderMessages();
        _streamBotIdx = genIdx;
        while (retry <= ORCH_MAX_RETRIES) {
            var _g = window.ninoAgent ? window.ninoAgent.guard() : { phase: 'idle', hardStop: false };
            if (_g.hardStop) {
                payload = landPayload(_g);
                break;
            }
            if (orchestratorState.llmCallCount >= (LLM_CALL_CAP)) {
                payload = {
                    reply: `ถึงขีดจำกัด ${LLM_CALL_CAP} LLM calls ในเทิร์นนี้ — หยุดเพื่อประหยัด token`, action: 'ask', thinking: '', checklist: [], tool_call: null, final: '', done: true
                };
                break;
            }
            orchestratorState.llmCallCount++;
            try {
                payload = await callNinoLLM(context, { signal });
                break;
            }
            catch (err) {
                if (err.name === 'AbortError' || (signal && signal.aborted)) {
                    payload = { reply: 'ยกเลิกแล้ว', action: 'ask', thinking: '', checklist: [], tool_call: null, final: '', done: true };
                    break;
                }
                retry++;
                recordMemoryEvent(`orch: retry ${retry} — ${String(err.message).slice(0, 80)}`, ['error'], 2);
                if (retry > ORCH_MAX_RETRIES)
                    payload = {
                        reply: 'LLM ล้มเหลว: ' + String(err.message).slice(0, 200), action: 'ask', thinking: '', checklist: [], tool_call: null, final: '', done: true
                    };
                else
                    await waitMs(ORCH_BACKOFF[Math.min(retry - 1, ORCH_BACKOFF.length - 1)]);
            }
        }
        _streamBotIdx = -1;
        if (session.messages[genIdx])
            session.messages.splice(genIdx, 1);
        if (_activeStreamController && _activeStreamController.signal.aborted) {
            output = { reply: 'ยกเลิกแล้ว', action: 'ask', done: true, reasoning: 'aborted' };
            break;
        }
        if (payload.sensoryCue)
            updateSensoryBanner(payload.sensoryCue);
        else
            requestSensoryCueFallback('code', userText);
        if (payload.thinking)
            session.messages.push({ sender: 'nino', phase: session.phase, action: 'explain', reply: '', thinking: payload.thinking, reasoning: 'Thinking' });
        if (!ghTurn && !session.ambitionDeclared && payload.thinking) {
            const text = String(payload.thinking);
            const deltaMatch = text.match(/TARGET_DELTA[:\s]+\+?(\d{2,6})/i);
            const sizeMatch = text.match(/TARGET_SIZE[:\s]+(\d{3,6})/i) || text.match(/(\d{3,6})\s*(chars|ตัวอักษร)/i);
            const curLen = curDoc.length;
            if (deltaMatch) {
                const d = parseInt(deltaMatch[1], 10);
                if (d >= 200 && d <= 100000) {
                    session.ambitionTarget = curLen + d;
                    session.ambitionDeclared = true;
                    session._lastMilestone = Math.floor(curLen / 10000) * 10000;
                }
            }
            else if (sizeMatch) {
                const n = parseInt(sizeMatch[1], 10);
                if (n >= 3000 && n <= 500000) {
                    session.ambitionTarget = n;
                    session.ambitionDeclared = true;
                    session._lastMilestone = 0;
                }
            }
        }
        output = {
            reply: payload.reply || '', action: payload.action, filename: payload.filename || '', code: payload.code || '', reasoning: payload.reasoning || payload.thinking || '', editPlan: payload.editPlan || '', done: !!payload.done
        };
        if (Array.isArray(payload.checklist) && payload.checklist.length) {
            const incoming = payload.checklist.map(x => ({
                id: String(x.id || Math.random()), task: String(x.task || ''), tool: String(x.tool || 'write_file'), status: ['pending', 'in_progress', 'done', 'failed'].includes(x.status) ? x.status : 'pending'
            }));
            session.checklist = incoming.map(x => {
                const existing = session.checklist.find(y => String(y.id) === x.id);
                return existing && existing.status === 'done' ? existing : x;
            });
            renderChecklist();
        }
        const call = payload.tool_call;
        if (call && String(call.name || '').indexOf('gh_') === 0 && window.ninoGH) {
            ghTurn = true;
            window.ninoGH.setActive(true);
        }
        if (call) {
            orchestratorState.phase = 'BUILD';
            updatePhaseUI('BUILD · ' + call.name, null);
            recordMemoryEvent(`orch: step ${step} tool=${call.name}`, ['orch'], 2);
            const item = resolveChecklistTarget(call);
            if (item)
                updateChecklistItem(item.id, 'in_progress');
            const _t0 = Date.now();
            let result;
            if (String(call.name || '').indexOf('gh_') === 0)
                window.ninoCreatorIntent = buildCreatorIntentEnvelope(userText, preFlight, ghTurn, call.name, window.ninoGH);
            try {
                result = await dispatchTool(call);
            }
            finally {
                window.ninoCreatorIntent = null;
            }
            if (window.ninoAgent)
                window.ninoAgent.noteTool(call.name, JSON.stringify(result && result.result != null ? result.result : '').length, Date.now() - _t0);
            if (item) {
                if (result.ok)
                    updateChecklistItem(item.id, 'done');
                else
                    updateChecklistItem(item.id, 'failed');
            }
            if (result.pause) {
                history.push({ role: 'assistant', content: payload.thinking, toolResult: result });
                orchestratorState.pendingUserText = userText;
                output = {
                    reply: String(call.args?.question || 'รอคำตอบ'), action: 'ask', filename: '', code: '', reasoning: 'รอคำตอบ', done: false, paused: true
                };
                break;
            }
            history.push({ role: 'assistant', content: payload.thinking, call: { name: call.name, args: call.args }, toolResult: result });
            if (ghTurn && call.name === 'gh_pr' && result.ok) {
                orchestratorState.phase = 'DONE';
                updatePhaseUI('DONE', 0.98);
                orchestratorState.done = true;
                output = { reply: String(result.result || 'เปิด PR แล้ว'), action: 'explain', filename: '', code: '', reasoning: 'gh_pr ok', done: true };
                break;
            }
            const cur = session.files[session.currentFile] || session.files['index.html'] || '';
            const qgNow = checkQualityGate(cur);
            const targetMet = session.ambitionDeclared && cur.length >= session.ambitionTarget;
            const nothingChanged = cur.length === session._lastSeenSize;
            session._lastSeenSize = cur.length;
            orchestratorState.phase = 'VERIFY';
            if (qgNow.passed && targetMet && step >= 4 && !nothingChanged) {
                orchestratorState.phase = 'DONE';
                updatePhaseUI('DONE', 0.98);
                orchestratorState.done = true;
                output = {
                    reply: payload.final || `เสร็จสมบูรณ์ — ${cur.length} ตัวอักษร`, action: 'explain', filename: session.currentFile, code: '', reasoning: 'quality gate passed', done: true
                };
                break;
            }
            continue;
        }
        if (payload.final || payload.done) {
            const cur = session.files[session.currentFile] || session.files['index.html'] || '';
            const qgNow = checkQualityGate(cur);
            orchestratorState.done = true;
            output = {
                reply: payload.final || (qgNow.passed ? `เสร็จ — ${cur.length} ตัวอักษร` : payload.reply) || 'เสร็จแล้ว', action: payload.action || 'explain', filename: session.currentFile, code: '', reasoning: payload.reasoning || payload.thinking || '', done: true
            };
            break;
        }
        const _selfStop = payload.stop === true || (window.ninoHud && window.ninoHud.stopped(String(payload.reply || '') + String(payload.final || '')));
        const _noopIntent = preFlight.intent === 'CHAT' || preFlight.intent === 'EXPLAIN';
        const _pendingItems = Array.isArray(payload.checklist) && payload.checklist.some(c => c && c.status && c.status !== 'done' && c.status !== 'skipped');
        if (!_noopIntent && !_selfStop && _pendingItems) {
            orchestratorState.noopCount = (orchestratorState.noopCount || 0) + 1;
            if (orchestratorState.noopCount <= 3) {
                history.push({
                    role: 'assistant', content: payload.thinking || payload.reply, toolResult: {
                        phase: 'CONTINUE', instruction: 'ไม่มี tool_call และยังไม่ done — ภารกิจ ' + preFlight.intent + ' ยังไม่จบ ให้เรียก tool_call ต่อทันที หรือถ้างานเสร็จจริงให้ตอบ done:true พร้อม final สรุปผล ห้ามหยุดเฉยๆ'
                    }
                });
                continue;
            }
        }
        output = {
            reply: payload.final || payload.reply || 'ไม่มีผลลัพธ์', action: _selfStop ? 'explain' : 'ask', filename: '', code: '', reasoning: _selfStop ? 'self stop' : 'no actionable output', done: true
        };
        break;
    }
    if (orchestratorState.step >= stepCap && !orchestratorState.done)
        output = { reply: 'ถึงขีดจำกัดขั้นตอน', action: 'explain', filename: '', code: '', reasoning: 'max steps', done: true };
    orchestratorState.paused = !!output.paused;
    if (window.ninoGH)
        window.ninoGH.setActive(false);
    if (ghTurn && !_nestedRp && window.ninoUpdate) {
        try {
            await window.ninoUpdate.offerCommit();
        }
        catch (_) { }
    }
    return output;
}

async function resumeOrchestrator(userReply) {
    const question = orchestratorState.pendingQuestion;
    orchestratorState.pendingQuestion = null;
    orchestratorState.paused = false;
    orchestratorState.history.push({ role: 'user', content: userReply, toolResult: { question } });
    return orchestratorRun(orchestratorState.pendingUserText + '\n\n[ANSWER]\n' + userReply);
}
