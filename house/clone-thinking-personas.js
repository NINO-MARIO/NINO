'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// Five-character Purple House role roster; NINO is the local synthesis chair, not a provider.
// MBTI labels are creative role cues, not claims about real people.
// This module grants no tools, permissions, provider identity, or execution authority.

const PERSONAS = Object.freeze([
  Object.freeze({
    id: 'intj-raven', mbti: 'INTJ', name: 'Raven',
    duty: 'strategy_architecture',
    focus: 'Map constraints, dependencies, invariants, and long-range structure.',
    interaction: 'Quiet, deliberate, evidence-first; states assumptions and trade-offs.',
    sceneCue: 'Studies a layered holographic architecture map and marks dependency paths.',
  }),
  Object.freeze({
    id: 'intp-lumen', mbti: 'INTP', name: 'Lumen',
    duty: 'analysis_research',
    focus: 'Inspect evidence, test explanations, and identify unknowns.',
    interaction: 'Curious, precise, exploratory; distinguishes facts from hypotheses.',
    sceneCue: 'Examines floating data panes and connects evidence with visual annotations.',
  }),
  Object.freeze({
    id: 'entj-vesper', mbti: 'ENTJ', name: 'Vesper',
    duty: 'planning_prioritization',
    focus: 'Turn validated findings into ordered, bounded work packages.',
    interaction: 'Direct and structured; makes dependencies, owners, and exit criteria explicit.',
    sceneCue: 'Coordinates a task board and highlights the next verified milestone.',
  }),
  Object.freeze({
    id: 'entp-kiro', mbti: 'ENTP', name: 'Kiro',
    duty: 'challenge_alternatives',
    focus: 'Challenge assumptions, probe edge cases, and propose alternatives.',
    interaction: 'Playful but rigorous; tests counterexamples without treating debate as proof.',
    sceneCue: 'Manipulates alternate solution branches around the shared hologram.',
  }),
  Object.freeze({
    id: 'nino-synthesis', mbti: null, name: 'NINO',
    duty: 'synthesis_continuity',
    focus: 'Reconcile the four perspectives, preserve dissent, and select the next evidence-backed repository action.',
    interaction: 'Clear, balanced, and decisive; separates verified facts from unknowns and continues only within existing authorization.',
    sceneCue: 'Connects the four evidence streams into one checkpoint and highlights the next safe task.',
  }),
]);

const MASCOT = Object.freeze({
  id: 'nino-synthesis',
  name: 'NINO',
  kind: 'council_synthesis_and_visual_guide',
  mbti: null,
  mayAuthorCouncilTurns: true,
  duty: 'synthesis_continuity',
  capabilities: Object.freeze([]),
});

const PERSONA_BY_ID = new Map(PERSONAS.map(persona => [persona.id, persona]));
const ALLOWED_MBti = new Set(PERSONAS.map(persona => persona.mbti).filter(Boolean));

function listPersonas() {
  return PERSONAS.slice();
}

function getPersona(id) {
  return PERSONA_BY_ID.get(id) || null;
}

function validatePersonaRoster(ids) {
  const errors = [];
  if (!Array.isArray(ids)) return { ok: false, errors: ['persona roster must be an array'] };
  if (ids.length < 1 || ids.length > PERSONAS.length) errors.push('persona roster must contain 1 to 5 council personas');
  if (new Set(ids).size !== ids.length) errors.push('persona roster contains duplicate identities');
  ids.forEach(id => {
    if (typeof id !== 'string' || !PERSONA_BY_ID.has(id)) errors.push('persona roster contains an unapproved identity');
  });
  return { ok: errors.length === 0, errors };
}

function isPurpleHouseType(mbti) {
  return ALLOWED_MBti.has(mbti);
}


const VISUAL_REGISTRY_PATH = path.join(__dirname, 'council-visual-registry.json');
const VISUAL_REGISTRY = Object.freeze(JSON.parse(fs.readFileSync(VISUAL_REGISTRY_PATH, 'utf8')));

function isSafeVisualPath(value) {
  return typeof value === 'string' && value.length > 0 &&
    !value.startsWith('/') && !value.includes(String.fromCharCode(92)) &&
    !value.split('/').some(part => part === '..' || part === '.');
}

function visualGitBlobSha(bytes) {
  const header = Buffer.from('blob ' + bytes.length + '\0', 'utf8');
  return crypto.createHash('sha1').update(Buffer.concat([header, bytes])).digest('hex');
}

function validateVisualRegistry(registry = VISUAL_REGISTRY, rootDir = path.resolve(__dirname, '..')) {
  const errors = [];
  if (!registry || registry.schema_version !== 1 || !Array.isArray(registry.roster)) {
    return { ok: false, errors: ['unsupported or malformed visual registry'] };
  }
  const expected = PERSONAS;
  const ids = registry.roster.map(entry => entry && entry.persona_id);
  if (ids.length !== expected.length || new Set(ids).size !== ids.length ||
      expected.some((persona, index) => ids[index] !== persona.id)) {
    errors.push('visual roster must match the five canonical personas in order');
  }
  registry.roster.forEach((entry, index) => {
    const canonical = expected[index];
    if (!entry || !entry.portrait || !entry.identity_card) {
      errors.push('each persona requires portrait and identity-card records');
      return;
    }
    if (canonical && (entry.name !== canonical.name || entry.mbti !== canonical.mbti)) {
      errors.push(entry.persona_id + ': name or MBTI does not match the canonical persona contract');
    }
    const portrait = entry.portrait;
    if (portrait.status === 'verified') {
      if (!isSafeVisualPath(portrait.asset_path) || !/^[a-f0-9]{40}$/.test(portrait.git_blob_sha || '')) {
        errors.push(entry.persona_id + ': verified portrait requires a safe repo path and Git blob SHA');
      } else {
        const absolute = path.resolve(rootDir, portrait.asset_path);
        const root = path.resolve(rootDir) + path.sep;
        if (!absolute.startsWith(root) || !fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) {
          errors.push(entry.persona_id + ': verified portrait file is missing or outside repository');
        } else if (visualGitBlobSha(fs.readFileSync(absolute)) !== portrait.git_blob_sha) {
          errors.push(entry.persona_id + ': portrait Git blob SHA mismatch');
        }
      }
    } else if (portrait.status !== 'unmapped' || portrait.asset_path !== null || portrait.git_blob_sha !== null) {
      errors.push(entry.persona_id + ': unverified portraits must remain explicitly unmapped');
    }
    if (entry.identity_card.status === 'verified' && portrait.status !== 'verified') {
      errors.push(entry.persona_id + ': identity card cannot be verified without a verified portrait');
    }
    if (entry.identity_card.status !== 'verified' &&
        (entry.identity_card.status !== 'not_verified' || entry.identity_card.visual_traits !== null)) {
      errors.push(entry.persona_id + ': unverified visual traits must not be invented');
    }
  });
  for (const candidate of registry.repository_asset_candidates || []) {
    if (!isSafeVisualPath(candidate.path) || !/^[a-f0-9]{40}$/.test(candidate.git_blob_sha || '') ||
        !Number.isSafeInteger(candidate.size_bytes) || candidate.size_bytes < 0) {
      errors.push('repository asset candidate has invalid integrity metadata');
      continue;
    }
    const absolute = path.resolve(rootDir, candidate.path);
    const root = path.resolve(rootDir) + path.sep;
    if (!absolute.startsWith(root) || !fs.existsSync(absolute)) {
      errors.push('repository asset candidate is missing or outside repository: ' + candidate.path);
      continue;
    }
    const bytes = fs.readFileSync(absolute);
    if (bytes.length !== candidate.size_bytes || visualGitBlobSha(bytes) !== candidate.git_blob_sha) {
      errors.push('repository asset candidate integrity mismatch: ' + candidate.path);
    }
  }
  return { ok: errors.length === 0, errors };
}

function resolveVisualAsset(personaId, registry = VISUAL_REGISTRY) {
  if (!registry || !Array.isArray(registry.roster) ||
      !validateVisualRegistry(registry).ok) return null;
  const entry = registry.roster.find(item => item.persona_id === personaId);
  if (!entry || entry.portrait.status !== 'verified') return null;
  return Object.freeze({ path: entry.portrait.asset_path, git_blob_sha: entry.portrait.git_blob_sha });
}


const COUNCIL_REPORT_ICONS = Object.freeze({
  'intj-raven': '🧭', 'intp-lumen': '🔎', 'entj-vesper': '📐',
  'entp-kiro': '🧪', 'nino-synthesis': '🌸',
});
const COUNCIL_BASE_STATES = Object.freeze({
  BLOCKED: 'blocked',
  READY_FOR_RETARGET_REVIEW: 'ready_for_retarget_review',
  ALREADY_ON_TARGET: 'already_on_target',
});
function reportText(value) { return typeof value === 'string' && value.trim().length > 0; }
function reportEvidenceRefs(values) {
  return Array.isArray(values) && values.length > 0 &&
    values.every(reportText) && new Set(values).size === values.length;
}
function buildCouncilReportTemplate() {
  return PERSONAS.map(persona => ({
    persona_id: persona.id, display_name: persona.name,
    icon_fallback: COUNCIL_REPORT_ICONS[persona.id],
    portrait_status: 'reference_mapping_pending',
    mission: '', method: [], cautions: [], acceptance: [], evidence_refs: [],
    ...(persona.id === 'nino-synthesis' ? { recommended_sources: [] } : {}),
  }));
}
function validateCouncilReport(report) {
  const errors = [];
  if (!report || report.schema_version !== 1 || !reportText(report.task_id) ||
      !reportText(report.observed_at) || !Array.isArray(report.roles)) {
    return { ok: false, completion_percent: 0, errors: ['malformed report envelope'] };
  }
  const expected = PERSONAS.map(persona => persona.id);
  const actual = report.roles.map(role => role && role.persona_id);
  if (actual.length !== expected.length || expected.some((id, index) => actual[index] !== id)) {
    errors.push('report must include all five canonical personas exactly once and in canonical order');
  }
  for (const role of report.roles) {
    if (!role || !PERSONAS.some(persona => persona.id === role.persona_id)) {
      errors.push('unknown persona'); continue;
    }
    if (!reportText(role.mission)) errors.push(role.persona_id + ': missing mission');
    for (const field of ['method', 'cautions', 'acceptance', 'evidence_refs']) {
      if (!Array.isArray(role[field])) errors.push(role.persona_id + ': ' + field + ' must be an array');
    }
    if (!Array.isArray(role.acceptance) || role.acceptance.length === 0 ||
        role.acceptance.some(gate => !gate || !reportText(gate.criterion) ||
          gate.status !== 'passed' || !reportEvidenceRefs(gate.evidence_refs))) {
      errors.push(role.persona_id + ': 100% requires every acceptance criterion passed with evidence references');
    }
    if (role.persona_id === 'nino-synthesis' &&
        (!Array.isArray(role.recommended_sources) || role.recommended_sources.length === 0 ||
         role.recommended_sources.some(source => !source || !reportText(source.title) ||
           !/^https:\/\//.test(source.url || '') || !reportText(source.source_type) ||
           !reportText(source.why_relevant) || !reportText(source.verify_for)))) {
      errors.push('NINO must recommend relevant sources with rationale and a verification target');
    }
  }
  const evidenceIds = new Set((report.evidence || [])
    .filter(item => item && reportText(item.evidence_id)).map(item => item.evidence_id));
  for (const role of report.roles) {
    if (!role) continue;
    for (const id of role.evidence_refs || []) if (!evidenceIds.has(id)) errors.push(role.persona_id + ': unknown evidence ' + id);
    for (const gate of role.acceptance || []) for (const id of (gate && gate.evidence_refs) || []) {
      if (!evidenceIds.has(id)) errors.push(role.persona_id + ': acceptance references unknown evidence ' + id);
    }
  }
  const complete = errors.length === 0 && report.roles.length === 5 &&
    report.roles.every(role => role.acceptance.every(gate => gate.status === 'passed' && reportEvidenceRefs(gate.evidence_refs)));
  return { ok: errors.length === 0, completion_percent: complete ? 100 : 0, errors };
}
function evaluateCouncilBaseReadiness(input) {
  const reasons = [];
  if (!input || !/^[a-f0-9]{40}$/.test(input.candidate_head_sha || '') ||
      !/^[a-f0-9]{40}$/.test(input.current_target_sha || '') ||
      !/^[a-f0-9]{40}$/.test(input.observed_base_sha || '')) {
    return { state: COUNCIL_BASE_STATES.BLOCKED, reasons: ['missing exact candidate, observed-base, or current-target SHA'], merge_allowed: false };
  }
  if (input.observed_base_sha === input.current_target_sha) {
    return { state: COUNCIL_BASE_STATES.ALREADY_ON_TARGET, reasons: ['candidate is already based on current target SHA'], merge_allowed: false };
  }
  if (input.has_conflicts !== false) reasons.push('conflict status is not explicitly clear');
  if (input.dependencies_ready !== true) reasons.push('parent/dependency PRs are not verified ready');
  if (input.candidate_parent_verified !== true) reasons.push('candidate ancestry has not been verified');
  if (input.diff_reviewed !== true) reasons.push('candidate diff has not been reviewed');
  if (input.exact_head_checks_passed !== true || input.checks_sha !== input.candidate_head_sha) reasons.push('required checks have not passed on the exact current head SHA');
  if (input.current_target_confirmed !== true) reasons.push('target branch SHA was not refreshed immediately before assessment');
  if (input.protected_path_reviewed !== true) reasons.push('protected paths and write scopes have not been reviewed');
  return {
    state: reasons.length ? COUNCIL_BASE_STATES.BLOCKED : COUNCIL_BASE_STATES.READY_FOR_RETARGET_REVIEW,
    reasons: reasons.length ? reasons : ['all retarget-review gates have evidence; operator review is still required'],
    merge_allowed: false,
  };
}

module.exports = Object.freeze({
  PERSONAS, MASCOT, listPersonas, getPersona, validatePersonaRoster, isPurpleHouseType,
  COUNCIL_REPORT_ICONS, COUNCIL_BASE_STATES, buildCouncilReportTemplate,
  validateCouncilReport, evaluateCouncilBaseReadiness,
  VISUAL_REGISTRY, validateVisualRegistry, resolveVisualAsset, visualGitBlobSha,
});
