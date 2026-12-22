'use strict';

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

module.exports = Object.freeze({
  PERSONAS, MASCOT, listPersonas, getPersona, validatePersonaRoster, isPurpleHouseType,
});
