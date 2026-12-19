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
  assert.ok(tokens.every(x => !/^\\p{M}/u.test(x.w)),
    'a combining mark must not become a detached leading token for ' + JSON.stringify(input));
}

// All code units inside a consonant + stacked marks cluster must point to the
// same cluster end, so Viterbi cannot cut between its base and its marks.
const stacked = 'ก่้';
const ends = ctx.NINO.clusterEnds(stacked);
assert.strictEqual(ends[0], stacked.length);
assert.strictEqual(ends[1], stacked.length);
assert.strictEqual(ends[2], stacked.length);

console.log('Thai lexicon segmentation boundaries: 12 regression assertions passed.');
