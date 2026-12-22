'use strict';

const assert = require('assert');
const council = require('./clone-thinking-personas.js');

const expected = [
  ['intj-raven', 'INTJ', 'Raven', 'strategy_architecture'],
  ['intp-lumen', 'INTP', 'Lumen', 'analysis_research'],
  ['entj-vesper', 'ENTJ', 'Vesper', 'planning_prioritization'],
  ['entp-kiro', 'ENTP', 'Kiro', 'challenge_alternatives'],
];

assert.deepStrictEqual(council.listPersonas().map(p => [p.id, p.mbti, p.name, p.duty]), expected);
assert.strictEqual(council.validatePersonaRoster(expected.map(p => p[0])).ok, true);
assert.strictEqual(council.validatePersonaRoster(['intj-raven']).ok, true);
assert.strictEqual(council.validatePersonaRoster(['intj-raven', 'intj-raven']).ok, false);
assert.strictEqual(council.validatePersonaRoster(['intj-raven', 'enfp-mira']).ok, false);
assert.strictEqual(council.validatePersonaRoster(['nino-mascot']).ok, false);
assert.strictEqual(council.validatePersonaRoster([]).ok, false);
assert.strictEqual(council.getPersona('intp-lumen').name, 'Lumen');
assert.strictEqual(council.getPersona('nino-mascot'), null);
assert.strictEqual(council.isPurpleHouseType('INTJ'), true);
assert.strictEqual(council.isPurpleHouseType('ENTP'), true);
assert.strictEqual(council.isPurpleHouseType('ENFP'), false);
assert.strictEqual(council.MASCOT.mbti, null);
assert.strictEqual(council.MASCOT.mayAuthorCouncilTurns, false);
assert.deepStrictEqual(council.MASCOT.capabilities, []);

console.log('PASS Clone Thinking persona contract: 13 assertions');
