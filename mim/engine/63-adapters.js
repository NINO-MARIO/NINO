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
        const normalized = NINO.Text.normalize(raw).replace(/\\s+/g, '');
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
})(typeof globalThis !== 'undefined' ? globalThis : this);
