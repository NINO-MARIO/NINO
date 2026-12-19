/* NINO | 63-adapters
 * First compatibility adapter: deterministic Thai Primary table.
 * Legacy NINO.Primary remains unchanged; this only exposes it through BrainRegistry.
 */
(function (root) {
  'use strict';
  const NINO = root.NINO;
  if (!NINO || !NINO.BrainRegistry || !NINO.Primary || !NINO.Text) return;
  if (NINO.BrainRegistry.get('thai.primary')) return;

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
})(typeof globalThis !== 'undefined' ? globalThis : this);
