// NINO | Thai lexicon segmentation boundary regression tests (offline)
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..', '..');
const ctx = { console };
ctx.globalThis = ctx;
vm.createContext(ctx);
for (const file of ['mim/engine/00-core.js', 'mim/engine/35-lexicon.js']) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), ctx, { filename: file });
}
const Lexicon = ctx.NINO.Lexicon;

// A high-frequency single consonant and a high-frequency mark-led entry used to
// tempt Viterbi into cutting the grapheme between the consonant and its tone mark.
const lex = new Lexicon([]);
lex.add('ก', 1000);
lex.add('่า', 1000);
lex.add('ก่า', 1);
const pieces = lex.segment('ก่า');
assert.strictEqual(Array.from(pieces, x => x.w).join('|'), 'ก่า',
  'a known-word match must not split a Thai consonant from its combining mark');
assert.strictEqual(pieces[0].known, true,
  'the intact dictionary word should remain a known token');

// If no intact dictionary word exists, the whole grapheme must remain one
// unknown token rather than a known consonant plus a detached mark.
const noWholeWord = new Lexicon(['ก', '่']);
const unknown = noWholeWord.segment('ก่');
assert.strictEqual(Array.from(unknown, x => x.w).join('|'), 'ก่',
  'unknown Thai grapheme must not be split into a consonant and combining mark');
assert.strictEqual(unknown[0].known, false);

// Ensure ordinary known-word segmentation still works across valid boundaries.
const ordinary = new Lexicon(['ภาษา', 'ไทย']);
assert.strictEqual(Array.from(ordinary.segment('ภาษาไทย'), x => x.w).join('|'), 'ภาษา|ไทย',
  'valid dictionary boundaries should remain available');

// Adversarial Thai Unicode fixtures: leading vowels, multiple combining marks,
// sara am, punctuation adjacency, and mixed-script identifiers must be preserved.
const edgeCases = [
  'เก่ง',
  'ก่้',
  'กำ',
  'ภาษาไทย,',
  'NINOรุ่น2',
  'เอกสารไทย123ABC!',
];
for (const input of edgeCases) {
  const tokens = lex.segment(input);
  assert.strictEqual(Array.from(tokens, x => x.w).join(''), input,
    'segmentation must preserve every code unit for ' + JSON.stringify(input));
  assert.ok(tokens.every(x => x.w.length > 0),
    'segmentation must not emit empty tokens for ' + JSON.stringify(input));
  assert.ok(tokens.every(x => !/^\p{M}/u.test(x.w)),
    'a combining mark must not become a detached leading token for ' + JSON.stringify(input));
}

// A Thai preposed vowel belongs with its following consonant and marks.
// The final consonant may be a separate cluster, but the vowel may not detach.
const leadingVowel = 'เก่ง';
const leadingEnds = ctx.NINO.clusterEnds(leadingVowel);
assert.strictEqual(leadingEnds[0], 3, 'เ + ก + ่ must remain one cluster');
assert.strictEqual(leadingEnds[1], 3);
assert.strictEqual(leadingEnds[2], 3);
assert.strictEqual(leadingEnds[3], 4, 'the final ง remains its own cluster');

// Sara am is a dependent Thai vowel sign and must stay with its base consonant.
const saraAm = 'กำ';
const saraAmEnds = ctx.NINO.clusterEnds(saraAm);
assert.strictEqual(saraAmEnds[0], saraAm.length, 'ก + ำ must remain one cluster');
assert.strictEqual(saraAmEnds[1], saraAm.length);

// Dependent Thai vowels written after a consonant, such as sara aa, stay with
// that consonant while dictionary segmentation can still split between units.
const dependentVowels = 'ภาษาไทย';
const dependentEnds = ctx.NINO.clusterEnds(dependentVowels);
assert.deepStrictEqual(Array.from(dependentEnds), [2, 2, 4, 4, 6, 6, 7],
  'postposed Thai vowels must attach to their consonant without merging whole words');

// Independent Thai letters and repetition/abbreviation marks must remain
// individually preserved; the consonant-cluster rule must not absorb them.
for (const special of ['ฤ', 'ฦ', 'ฯ', 'ๆ']) {
  const specialEnds = ctx.NINO.clusterEnds(special);
  assert.strictEqual(specialEnds[0], special.length,
    'independent Thai character/mark must remain a valid single unit: ' + special);
  assert.strictEqual(Array.from(new Lexicon([]).segment(special), x => x.w).join(''), special,
    'special Thai character/mark must be preserved by segmentation: ' + special);
}

// All code units inside a consonant + stacked marks cluster must point to the
// same cluster end, so Viterbi cannot cut between its base and its marks.
const stacked = 'ก่้';
const ends = ctx.NINO.clusterEnds(stacked);
assert.strictEqual(ends[0], stacked.length);
assert.strictEqual(ends[1], stacked.length);
assert.strictEqual(ends[2], stacked.length);

// Dictionary entries that would otherwise encourage a cut at a leading vowel
// or sara-am sign must not override the Thai cluster boundaries.
const adversarial = new Lexicon(['เ', 'ก', 'ำ', 'ก่', 'เก', 'ง']);
for (const input of [leadingVowel, saraAm]) {
  assert.strictEqual(Array.from(adversarial.segment(input), x => x.w).join(''), input,
    'dictionary segmentation must preserve Thai orthographic units for ' + input);
  assert.ok(Array.from(adversarial.segment(input), x => x.w).every(x => !/^\p{M}/u.test(x)),
    'no detached combining-mark token may be emitted for ' + input);
}

console.log('Thai lexicon segmentation boundary regressions passed.');
