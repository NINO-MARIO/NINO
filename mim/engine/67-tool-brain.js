/* NINO | 67-tool-brain
 * Proposal-only Tool Brain: classifies existing tool intents; never dispatches tools.
 * Execution remains exclusively with the existing orchestrator/host permission layers.
 */
(function (root) {
  'use strict';
  const NINO = root.NINO;
  if (!NINO || !NINO.BrainRegistry || NINO.BrainRegistry.get('tool.brain')) return;

  const CATALOG = Object.freeze({
    // Local, read-only inspection.
    gh_tree: meta('T0', 'network-read', false, false, true, 'อ่านโครงสร้างรีโป'),
    gh_outline: meta('T0', 'network-read', false, false, true, 'อ่านโครงสร้างไฟล์'),
    gh_read: meta('T0', 'network-read', false, false, true, 'อ่านไฟล์'),
    gh_grep: meta('T0', 'network-read', false, false, true, 'ค้นหาข้อความในไฟล์'),
    gh_diff: meta('T0', 'local-read', false, false, false, 'ตรวจ diff'),
    gh_status: meta('T0', 'local-read', false, false, false, 'อ่านสถานะรีโป'),
    gh_history: meta('T0', 'network-read', false, false, true, 'อ่านประวัติรีโป'),
    gh_multi_read: meta('T0', 'network-read', false, false, true, 'อ่านหลายช่วงจากหลายไฟล์แบบอ่านอย่างเดียว'),
    gh_read_func: meta('T0', 'network-read', false, false, true, 'อ่าน declaration ของฟังก์ชันหรือคลาส'),
    gh_diagnose: meta('T0', 'network-read', false, false, true, 'วิเคราะห์ไฟล์แบบอ่านอย่างเดียว'),
    knowledge_read: meta('T0', 'local-read', false, false, false, 'อ่านคลังความรู้'),
    knowledge_search: meta('T0', 'local-read', false, false, false, 'ค้นคลังความรู้'),
    self_diagnose: meta('T0', 'local-read', false, false, false, 'ตรวจสุขภาพระบบแบบอ่านอย่างเดียว'),
    self_test: meta('T0', 'local-read', false, false, false, 'ตรวจสถานะระบบแบบอ่านอย่างเดียว'),

    // Existing common-session tools (read-only).
    wallet: meta('T0', 'local-read', false, false, false, 'อ่านสถานะงบและความคืบหน้า'),
    budget_check: meta('T0', 'local-read', false, false, false, 'ตรวจงบและความคืบหน้าปัจจุบัน'),
    skill_load: meta('T0', 'local-read', false, false, false, 'อ่าน Skill.md ในเครื่อง'),
    recall: meta('T0', 'local-read', false, false, false, 'ค้นคืนความทรงจำโดยคืนบริบทเดิมหลังอ่าน'),

    // Common-session tools that mutate local or repository state.
    journal_note: meta('T2', 'local-write', true, true, false, 'แก้ไขสมุดบันทึกงาน'),
    skill_save: meta('T2', 'local-write', true, true, false, 'เขียน Skill.md ในเครื่อง'),
    skill_pull: meta('T2', 'local-write', true, true, true, 'อ่าน Skill.md จากรีโมตแล้วเขียนทับฉบับในเครื่องพร้อมสำรอง'),
    skill_sync: meta('T2', 'repository-write', true, true, true, 'อ่านสถานะไฟล์แล้ว stage Skill.md สำหรับ commit'),
    plan_table: meta('T2', 'local-write', true, true, false, 'บันทึกตารางแผนและอาจแก้ Skill.md'),
    remember: meta('T2', 'local-write', true, true, false, 'เขียนหรือแก้ความทรงจำในเซสชัน'),

    // This starts an autonomous roleplay loop that can invoke remote GitHub tools.
    switch_mode: meta('T3', 'autonomous-orchestration', true, true, true, 'เริ่มวงจร Agent อัตโนมัติที่อาจเรียกเครื่องมือ GitHub แบบเขียนได้'),

    // Additional read-only tool extensions wired by existing app modules.
    outline: meta('T0', 'local-read', false, false, false, 'อ่านแผนที่ฟังก์ชันของไฟล์ในเซสชัน'),
    read_range: meta('T0', 'local-read', false, false, false, 'อ่านช่วงบรรทัดของไฟล์ในเซสชัน'),
    grep_files: meta('T0', 'local-read', false, false, false, 'ค้นข้อความในไฟล์ของเซสชัน'),
    progress_check: meta('T0', 'local-read', false, false, false, 'อ่านความคืบหน้าและบริบทงาน'),
    app_diag: meta('T0', 'local-read', false, false, false, 'อ่านรายงานวินิจฉัยระบบ'),
    godview_list: meta('T0', 'local-read', false, false, false, 'อ่านรายการภาพตรวจสอบที่บันทึกไว้'),
    lib_health: meta('T0', 'local-read', false, false, false, 'ตรวจสุขภาพคลังหนังสือแบบอ่านอย่างเดียว'),
    cache_report: meta('T0', 'local-read', false, false, false, 'อ่านรายงานสถิติแคชพรอมต์'),

    // Interaction without direct state mutation.
    ask_user: meta('T1', 'user-interaction', false, false, false, 'หยุดรอคำตอบจากผู้ใช้'),

    // Mutating or network-connected operations always need a separate trusted gate.
    update_memory: meta('T2', 'local-write', true, true, false, 'เขียนความจำของเซสชัน'),
    knowledge_write: meta('T2', 'local-write', true, true, false, 'เขียนคลังความรู้'),
    gh_edit: meta('T2', 'repository-write', true, true, true, 'แก้ไขไฟล์ในรีโป'),
    gh_create: meta('T2', 'repository-write', true, true, true, 'สร้างไฟล์ในรีโป'),
    gh_move: meta('T2', 'repository-write', true, true, true, 'ย้ายไฟล์ในรีโป'),
    gh_mkdir: meta('T2', 'repository-write', true, true, true, 'สร้างโฟลเดอร์ในรีโปผ่านไฟล์ .gitkeep'),
    gh_commit: meta('T2', 'repository-write', true, true, true, 'สร้าง commit'),
    gh_push: meta('T2', 'local-write', true, true, true, 'อ่านฐานจาก GitHub แล้วส่งไฟล์จากที่เก็บของ NINO เข้า stage ในเครื่อง'),
    gh_pr: meta('T2', 'repository-write', true, true, true, 'สร้าง Pull Request'),
    gh_pull: meta('T2', 'repository-write', true, true, true, 'ดึงการเปลี่ยนแปลงจากรีโมต'),
    web_fetch: meta('T2', 'network-read', true, false, true, 'อ่านข้อมูลจากเครือข่าย'),
    web_search: meta('T2', 'network-read', true, false, true, 'ค้นหาข้อมูลบนเครือข่าย'),
    tool_recover: meta('T2', 'local-write', true, true, false, 'เรียกกระบวนการกู้คืนเครื่องมือ'),

    // Existing app extensions with local writes, external data transfer, or sensitive reads.
    edit: meta('T2', 'local-write', true, true, false, 'แก้ไขไฟล์ในเซสชัน'),
    edit_batch: meta('T2', 'local-write', true, true, false, 'แก้ไขหลายจุดในไฟล์ของเซสชัน'),
    undo: meta('T2', 'local-write', true, true, false, 'ย้อนการแก้ไขไฟล์ในเซสชัน'),
    now: meta('T2', 'local-log-write', true, true, false, 'อ่านเวลาปัจจุบันและเขียนบันทึกเวลาในเครื่อง'),
    delegate: meta('T2', 'external-delegation', true, true, true, 'ส่งงานและไฟล์ที่เลือกไปยังโมเดลภายนอกพร้อมบันทึกสถิติ'),
    research: meta('T2', 'research-write', true, true, true, 'ค้นเว็บและโมเดลภายนอกก่อนสร้าง Skill ในคลัง'),
    app_status: meta('T2', 'network-read', true, false, true, 'อ่านสถานะ OTA และสถานะระบบจากแหล่งระยะไกล'),
    app_versions: meta('T2', 'network-read', true, false, true, 'อ่านประวัติเวอร์ชัน OTA'),
    app_logs: meta('T2', 'sensitive-local-read', true, false, false, 'อ่าน log ภายในแอป'),
    godview_snap: meta('T2', 'screenshot-capture', true, true, false, 'จับภาพหน้าจอและบันทึก snapshot'),
    godview_compare: meta('T2', 'sensitive-local-read', true, false, false, 'อ่านและเปรียบเทียบ snapshot ภาพกับ DOM'),
    godview_dom: meta('T2', 'sensitive-local-read', true, false, false, 'อ่านโครงสร้าง DOM ปัจจุบันของแอป'),

    // High-impact/destructive operations.
    multi: meta('T3', 'tool-orchestration', true, true, true, 'เรียกเครื่องมืออื่นต่อเนื่องได้สูงสุด 8 คำสั่ง'),
    app_build: meta('T3', 'system-build', true, true, true, 'สร้างและติดตั้งเวอร์ชันแอปใหม่ผ่าน CI/OTA'),
    app_rollback: meta('T3', 'system-rollback', true, true, true, 'ย้อนเวอร์ชันแอปและรีบูต'),
    term_exec: meta('T3', 'arbitrary-shell', true, true, true, 'รันคำสั่ง Shell บนอุปกรณ์จริง'),

    gh_delete: meta('T3', 'destructive-write', true, true, true, 'ลบไฟล์ในรีโป'),
    gh_discard: meta('T3', 'destructive-write', true, true, false, 'ทิ้งการเปลี่ยนแปลง'),
    gh_restore: meta('T3', 'destructive-write', true, true, true, 'คืนไฟล์จากประวัติ'),
    run_js: meta('T3', 'arbitrary-code', true, true, false, 'รันโค้ดที่ส่งเข้ามาใน sandbox'),
    self_upgrade: meta('T3', 'system-upgrade', true, true, false, 'การอัปเกรดระบบถูกปิดกั้นใน Tool Brain', true)
  });

  function meta(riskTier, category, approvalRequired, mutatesState, networkAccess, summary, blocked) {
    return Object.freeze({
      riskTier, category, approvalRequired, mutatesState, networkAccess,
      summary, blocked: blocked === true
    });
  }

  function run(request) {
    const input = request && request.input;
    if (!input || typeof input.toolName !== 'string' ||
        !input.toolName.trim() || input.toolName.length > 80 ||
        (input.args !== undefined &&
          (!input.args || typeof input.args !== 'object' || Array.isArray(input.args)))) {
      return { status: 'abstain', value: null, confidence: 1, evidence: [
        { sourceId: 'mim/engine/67-tool-brain.js', type: 'input-validation' }
      ], errorCode: 'TOOL_INTENT_INVALID' };
    }

    const toolName = input.toolName.trim();
    const policy = Object.prototype.hasOwnProperty.call(CATALOG, toolName)
      ? CATALOG[toolName]
      : null;
    if (!policy) {
      return {
        status: 'ok',
        value: {
          toolName,
          decision: 'unsupported',
          riskTier: 'T3',
          category: 'unknown',
          approvalRequired: true,
          networkAccess: null,
          mutatesState: null,
          executionMode: 'proposal-only',
          executionAuthority: false,
          trustedGateRequired: true,
          reason: 'ไม่มี tool descriptor ที่ตรวจสอบได้ใน catalog'
        },
        confidence: 1,
        evidence: [{ sourceId: 'mim/engine/67-tool-brain.js', type: 'closed-catalog' }]
      };
    }

    const decision = policy.blocked
      ? 'deny'
      : policy.approvalRequired
        ? 'require_owner_approval'
        : 'propose_read_only';

    return {
      status: 'ok',
      value: {
        toolName,
        decision,
        riskTier: policy.riskTier,
        category: policy.category,
        approvalRequired: policy.approvalRequired,
        networkAccess: policy.networkAccess,
        mutatesState: policy.mutatesState,
        executionMode: 'proposal-only',
        executionAuthority: false,
        trustedGateRequired: true,
        reason: policy.summary
      },
      confidence: 1,
      evidence: [
        { sourceId: 'mim/engine/67-tool-brain.js', type: 'static-risk-catalog' },
        { sourceId: 'js/orchestrator-tools.js', type: 'existing-dispatch-surface' },
        { sourceId: 'js/orchestrator-core.js', type: 'existing-tool-contract' }
      ]
    };
  }

  NINO.BrainRegistry.register({
    id: 'tool.brain',
    version: '1.0.0',
    kind: 'validator',
    capabilities: ['tool.plan'],
    privacy: 'local-only',
    availability: function () { return true; },
    run: run
  });

  // Metadata only; the implementation and dispatch functions remain private.
  NINO.ToolBrain = Object.freeze({
    version: '1.0.0',
    capability: 'tool.plan',
    mode: 'proposal-only',
    executionAuthority: false
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
