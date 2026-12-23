'use strict';

const assert = require('assert');
const path = require('path');
const council = require('./clone-thinking-personas.js');

const expected = [
  ['intj-raven', 'INTJ', 'Raven', 'strategy_architecture'],
  ['intp-lumen', 'INTP', 'Lumen', 'analysis_research'],
  ['entj-vesper', 'ENTJ', 'Vesper', 'planning_prioritization'],
  ['entp-kiro', 'ENTP', 'Kiro', 'challenge_alternatives'],
  ['nino-synthesis', null, 'NINO', 'synthesis_continuity'],
];

assert.deepStrictEqual(council.listPersonas().map(p => [p.id, p.mbti, p.name, p.duty]), expected);
assert.strictEqual(council.validatePersonaRoster(expected.map(p => p[0])).ok, true);
assert.strictEqual(council.validatePersonaRoster(['intj-raven']).ok, true);
assert.strictEqual(council.validatePersonaRoster(['intj-raven', 'intj-raven']).ok, false);
assert.strictEqual(council.validatePersonaRoster(['intj-raven', 'enfp-mira']).ok, false);
assert.strictEqual(council.validatePersonaRoster(['nino-synthesis']).ok, true);
assert.strictEqual(council.validatePersonaRoster([]).ok, false);
assert.strictEqual(council.getPersona('intp-lumen').name, 'Lumen');
assert.strictEqual(council.getPersona('nino-synthesis').name, 'NINO');
assert.strictEqual(council.isPurpleHouseType('INTJ'), true);
assert.strictEqual(council.isPurpleHouseType('ENTP'), true);
assert.strictEqual(council.isPurpleHouseType('ENFP'), false);
assert.strictEqual(council.MASCOT.mbti, null);
assert.strictEqual(council.MASCOT.mayAuthorCouncilTurns, true);
assert.strictEqual(council.MASCOT.id, 'nino-synthesis');
assert.strictEqual(council.isPurpleHouseType(null), false);
assert.deepStrictEqual(council.MASCOT.capabilities, []);

console.log('PASS Clone Thinking persona contract: 17 assertions');

const visualRoot = path.resolve(__dirname, '..');
const visualCheck = council.validateVisualRegistry(council.VISUAL_REGISTRY, visualRoot);
assert.strictEqual(visualCheck.ok, true, visualCheck.errors.join('; '));
assert.strictEqual(council.VISUAL_REGISTRY.roster.length, 5);
for (const entry of council.VISUAL_REGISTRY.roster) {
  assert.strictEqual(entry.portrait.status, 'unmapped');
  assert.strictEqual(entry.identity_card.status, 'not_verified');
  assert.strictEqual(council.resolveVisualAsset(entry.persona_id), null);
}
assert.strictEqual(council.resolveVisualAsset('unknown-persona'), null);

const badVisualOrder = JSON.parse(JSON.stringify(council.VISUAL_REGISTRY));
[badVisualOrder.roster[0], badVisualOrder.roster[1]] = [badVisualOrder.roster[1], badVisualOrder.roster[0]];
assert.strictEqual(council.validateVisualRegistry(badVisualOrder, visualRoot).ok, false);
const wrongVisualName = JSON.parse(JSON.stringify(council.VISUAL_REGISTRY));
wrongVisualName.roster[0].name = 'Not Raven';
assert.strictEqual(council.validateVisualRegistry(wrongVisualName, visualRoot).ok, false);
const guessedVisual = JSON.parse(JSON.stringify(council.VISUAL_REGISTRY));
guessedVisual.roster[0].portrait = { status: 'verified', asset_path: 'https://example.com/raven.png', git_blob_sha: 'a'.repeat(40) };
assert.strictEqual(council.validateVisualRegistry(guessedVisual, visualRoot).ok, false);
assert.strictEqual(council.resolveVisualAsset('intj-raven', guessedVisual), null);
const inventedVisual = JSON.parse(JSON.stringify(council.VISUAL_REGISTRY));
inventedVisual.roster[0].identity_card = { status: 'not_verified', visual_traits: { hair: 'pink' } };
assert.strictEqual(council.validateVisualRegistry(inventedVisual, visualRoot).ok, false);

console.log('PASS Council visual registry: canonical roster, fail-closed resolution, and asset integrity');
