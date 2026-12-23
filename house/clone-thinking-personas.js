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

module.exports = Object.freeze({
  PERSONAS, MASCOT, listPersonas, getPersona, validatePersonaRoster, isPurpleHouseType,
  VISUAL_REGISTRY, validateVisualRegistry, resolveVisualAsset, visualGitBlobSha,
});
