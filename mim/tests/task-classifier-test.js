// NINO | conservative specialist task classifier contract
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.resolve(__dirname, '..', '..');
const ctx = { Object, String, RegExp };
ctx.globalThis = ctx;
vm.createContext(ctx);
const file = 'mim/engine/71-task-classifier.js';
vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), ctx, { filename: file });
const C = ctx.NINO.TaskClassifier;

const math = C.classify('ช่วยคำนวณ 12 × 3 เท่าไหร่');
assert.strictEqual(math.kind, 'specialist');
assert.strictEqual(math.task, 'math.calculate');
assert.strictEqual(math.input.expression, '12 × 3 เท่าไหร่');
assert.strictEqual(math.requiresEvidence, false);

const directMath = C.classify('7/2');
assert.strictEqual(directMath.task, 'math.calculate');
assert.strictEqual(directMath.input.expression, '7/2');

const factualQuestion = C.classify('ข่าวนี้จริงไหม');
assert.strictEqual(factualQuestion.kind, 'evidence_required');
assert.strictEqual(factualQuestion.task, 'decision.yes-no');
assert.strictEqual(factualQuestion.requiresEvidence, true);
assert.deepStrictEqual(JSON.parse(JSON.stringify(factualQuestion.input.evidence)), []);

const unsupportedClaim = C.classify('ข้อมูลนี้ถูกต้องหรือไม่');
assert.strictEqual(unsupportedClaim.reasonCode, 'EVIDENCE_REQUIRED');

const genericQuestion = C.classify('คุณเป็น AI ใช่ไหม');
assert.strictEqual(genericQuestion.kind, 'chat');
assert.strictEqual(genericQuestion.task, null);

const ambiguousMath = C.classify('ฉันชอบเลข 12 และ 3');
assert.strictEqual(ambiguousMath.kind, 'chat');

const oversized = C.classify('x'.repeat(C.maxTextChars + 1));
assert.strictEqual(oversized.reasonCode, 'EMPTY_OR_OVERSIZED_INPUT');

const invalid = C.classify({ text: 42 });
assert.strictEqual(invalid.kind, 'chat');
assert.strictEqual(invalid.task, null);

console.log('Task Classifier: exact arithmetic routes to Math candidate; factual yes/no asks for evidence; ambiguous chat remains untouched.');
