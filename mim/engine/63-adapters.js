/* NINO | 63-adapters
 * Compatibility adapters expose existing deterministic/local specialists without
 * changing the legacy chat route or giving adapters access to the MiM KnowledgeStore.
 */
(function (root) {
  'use strict';
  const NINO = root.NINO;
  if (!NINO || !NINO.BrainRegistry) return;

  // Deterministic Thai Primary knowledge table.
  if (NINO.Primary && NINO.Text && !NINO.BrainRegistry.get('thai.primary')) {
    NINO.BrainRegistry.register({
      id: 'thai.primary',
      version: '1.0.0',
      kind: 'deterministic',
      capabilities: ['thai.primary.answer'],
      privacy: 'local-only',
      availability: function () {
        return { available: !!(NINO.Primary && typeof NINO.Primary.answer === 'function') };
      },
      run: function (request) {
        const raw = String(request.input.text || '');
        const normalized = NINO.Text.normalize(raw).replace(/\s+/g, '');
        const answer = NINO.Primary.answer(normalized);
        if (!answer) return { status: 'abstain', value: null, confidence: null };
        return {
          status: 'ok',
          value: { id: answer.id, text: answer.text },
          confidence: 1,
          evidence: [{ sourceId: 'mim/data/thai-primary.js', type: 'verified-table' }]
        };
      }
    });
  }

  // Deterministic Math Brain: delegates to the existing Skills arithmetic parser.
  // It has no storage, network, or personal-memory access.
  if (NINO.Skills && typeof NINO.Skills.calculate === 'function' &&
      !NINO.BrainRegistry.get('math.calculate')) {
    NINO.BrainRegistry.register({
      id: 'math.calculate',
      version: '1.0.0',
      kind: 'deterministic',
      capabilities: ['math.calculate'],
      privacy: 'local-only',
      availability: function () {
        return { available: !!(NINO.Skills && typeof NINO.Skills.calculate === 'function') };
      },
      run: function (request) {
        const expression = request.input.expression;
        if (typeof expression !== 'string' || !expression.trim() || expression.length > 256) {
          return { status: 'error', value: null, errorCode: 'INVALID_MATH_INPUT' };
        }
        const result = NINO.Skills.calculate(expression);
        if (!result) return { status: 'abstain', value: null, confidence: null, evidence: [] };
        if (result.errorCode) {
          return { status: 'error', value: { text: result.text }, errorCode: result.errorCode, confidence: 1,
            evidence: [{ sourceId: 'mim/engine/53-skills.js', type: 'deterministic-parser' }] };
        }
        if (typeof result.value !== 'number' || !Number.isFinite(result.value)) {
          return { status: 'error', value: null, errorCode: 'INVALID_MATH_RESULT' };
        }
        return {
          status: 'ok',
          value: { result: result.value, text: result.text },
          confidence: 1,
          evidence: [{ sourceId: 'mim/engine/53-skills.js', type: 'deterministic-parser' }]
        };
      },
      runSync: function (request) {
        return this.run(request);
      }
    });
  }

  // Keyboard suggestions: returns a proposed UI action only; it never edits input.
  // Suggest uses the installed offline lexicon and local character models when ready.
  // It does not receive or read the MiM personal KnowledgeStore.
  if (NINO.Suggest && !NINO.BrainRegistry.get('keyboard.suggest')) {
    NINO.BrainRegistry.register({
      id: 'keyboard.suggest',
      version: '1.0.0',
      kind: 'decision',
      capabilities: ['keyboard.suggest'],
      privacy: 'local-only',
      availability: function () {
        return { available: !!(NINO.Suggest && typeof NINO.Suggest.decide === 'function') };
      },
      run: function (request) {
        const suggestion = NINO.Suggest.decide(String(request.input.text || ''));
        if (!suggestion || !suggestion.action) {
          return { status: 'abstain', value: null, confidence: null };
        }
        return {
          status: 'ok',
          value: {
            label: String(suggestion.label || ''),
            action: suggestion.action
          },
          confidence: null,
          evidence: []
        };
      }
    });
  }


  // Fly / Spiking Brain: bounded, local-only candidate ranking. It reads the
  // existing learned ranking state through NINO.Spiking, but never teaches,
  // writes memory, or treats its ranking as factual evidence.
  if (NINO.Spiking &&
      typeof NINO.Spiking.tokensOf === 'function' &&
      typeof NINO.Spiking.rerank === 'function' &&
      !NINO.BrainRegistry.get('fly.ranker')) {
    NINO.BrainRegistry.register({
      id: 'fly.ranker',
      version: '1.0.0',
      kind: 'ranker',
      capabilities: ['fly.rank'],
      privacy: 'local-only',
      availability: function () {
        return {
          available: !!(NINO.Spiking &&
            typeof NINO.Spiking.tokensOf === 'function' &&
            typeof NINO.Spiking.rerank === 'function')
        };
      },
      run: function (request) {
        return rankCandidates(request);
      },
      runSync: function (request) {
        return rankCandidates(request);
      }
    });
  }

  function rankCandidates(request) {
        const text = request.input.text;
        const candidates = request.input.candidates;
        if (typeof text !== 'string' || text.length > 2048 ||
            !Array.isArray(candidates) || candidates.length < 2 ||
            candidates.length > 16 ||
            candidates.some(function (c) {
              return typeof c !== 'string' || !c.trim() || c.length > 240;
            })) {
          return { status: 'error', value: null, errorCode: 'INVALID_RANK_INPUT' };
        }
        const originals = candidates.slice();
        if (new Set(originals).size !== originals.length) {
          return { status: 'error', value: null, errorCode: 'DUPLICATE_CANDIDATE' };
        }
        const tokens = NINO.Spiking.tokensOf(text);
        if (!tokens.length) return { status: 'abstain', value: null, confidence: null };
        const ranked = NINO.Spiking.rerank(tokens, originals);
        if (!Array.isArray(ranked) || ranked.length !== originals.length ||
            ranked.some(function (item) { return originals.indexOf(item) < 0; })) {
          return { status: 'error', value: null, errorCode: 'INVALID_RANK_OUTPUT' };
        }
        return {
          status: 'ok',
          value: {
            candidates: ranked,
            reordered: ranked.some(function (item, index) { return item !== originals[index]; })
          },
          confidence: null,
          evidence: [{
            sourceId: 'mim/engine/61-spiking.js',
            type: 'local-learned-ranking',
            note: 'Ranking signal only; not factual evidence or a correctness verdict.'
          }]
        };
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
