/* NINO | 71-task-classifier
 * Conservative, local-only intent classification for specialist capabilities.
 * This module classifies; it does not execute brains, access memory, or call providers.
 */
(function (root) {
  'use strict';
  const NINO = root.NINO || (root.NINO = {});
  const MAX_TEXT = 2048;
  const MATH_PATTERN = /^-?\d+(?:\.\d+)?\s*(?:บวก|ลบ|คูณ|หาร|\+|-|\*|x|×|÷|\/)\s*-?\d+(?:\.\d+)?(?:\s*(?:เท่ากับ|=)?\s*(?:เท่าไร|เท่าไหร่|เท่าไหร|กี่|ได้เท่าไร|ได้เท่าไหร่)?)?[?？]?$/i;
  const MATH_PREFIX = /^(?:(?:ช่วย)?(?:คำนวณ|คิดเลข|หาผลลัพธ์)|ผลลัพธ์ของ)\s*[:：]?\s*/i;
  const EVIDENCE_SUBJECT = /^(?:ข้อกล่าวอ้าง|คำกล่าวอ้าง|ข้อมูล|ข่าว|ข้อความ|ผลทดสอบ|ผลการทดสอบ|คำตอบ|ประโยค)\s*/;
  const YES_NO_QUESTION = /(?:จริงไหม|จริงหรือไม่|ใช่ไหม|ใช่หรือไม่|ถูกต้องไหม|ถูกต้องหรือไม่|เป็นไปได้ไหม|เป็นไปได้หรือไม่|น่าเชื่อถือไหม|น่าเชื่อถือหรือไม่)[?？]?$/;

  function result(kind, task, reasonCode, extra) {
    return Object.assign({
      kind: kind,
      task: task || null,
      reasonCode: reasonCode,
      requiresEvidence: kind === 'evidence_required'
    }, extra || {});
  }

  function classify(raw) {
    const text = typeof raw === 'string' ? raw :
      (raw && typeof raw.text === 'string' ? raw.text : '');
    const source = text.trim();
    if (!source || source.length > MAX_TEXT) return result('chat', null, 'EMPTY_OR_OVERSIZED_INPUT');

    const expression = source.replace(MATH_PREFIX, '').trim();
    const bloodMathCandidate = NINO.BloodCore && typeof NINO.BloodCore.isAsciiMathCandidate === 'function' &&
      NINO.BloodCore.isAsciiMathCandidate(expression);
    if (bloodMathCandidate || MATH_PATTERN.test(expression)) {
      return result('specialist', 'math.calculate', 'EXACT_ARITHMETIC_PATTERN', {
        requiresEvidence: false,
        input: { expression: expression }
      });
    }

    // A yes/no-shaped sentence is not evidence. Only label explicit factual subjects
    // as evidence-required; never infer YES/NO from wording or sentiment.
    if (EVIDENCE_SUBJECT.test(source) && YES_NO_QUESTION.test(source)) {
      return result('evidence_required', 'decision.yes-no', 'EVIDENCE_REQUIRED', {
        proposition: source,
        input: { proposition: source, evidence: [] }
      });
    }

    return result('chat', null, 'NO_UNAMBIGUOUS_SPECIALIST_MATCH');
  }

  NINO.TaskClassifier = Object.freeze({
    classify: classify,
    maxTextChars: MAX_TEXT,
    version: '1.0.0'
  });
})(typeof window !== 'undefined' ? window : this);
