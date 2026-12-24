/* MiM | 71-knowledge-agent-adapter
 * Bridges the existing private KnowledgeStore/RetrievalNode into the Agent Core.
 * Read-only by design: it does not teach, promote candidates, export memory, or use network.
 */
(function (root) {
  'use strict';
  const NINO = root.NINO;
  if (!NINO || !NINO.MiMAgent) return;

  function attach(store, retrieval) {
    if (!store || !Array.isArray(store.entries) || !retrieval || typeof retrieval.match !== 'function') {
      throw new TypeError('MIM_KNOWLEDGE_ADAPTER_DEPENDENCIES_REQUIRED');
    }
    const agent = NINO.MiMAgent.create({
      planner: function (request) {
        // The initial planner is deterministic and deliberately narrow.
        // A model-backed planner can be injected later without changing the tool contract.
        return {
          steps: [{
            toolId: 'mim.knowledge.search',
            input: { query: request.goal },
            reason: 'Search the existing local MiM knowledge store'
          }]
        };
      },
      contextProvider: function () {
        return {
          knowledgeCount: store.entries.length,
          knowledgeRevision: Number(store.revision) || 0,
          privacy: 'local-only'
        };
      }
    });

    agent.registerTool({
      id: 'mim.knowledge.search',
      version: '1.0.0',
      riskTier: 'T0',
      description: 'Read-only search over the existing private MiM knowledge store',
      inputSchema: {
        type: 'object',
        required: ['query'],
        properties: { query: { type: 'string', minLength: 1, maxLength: 300 } },
        additionalProperties: false
      },
      execute: function (input) {
        const match = retrieval.match(input.query);
        if (!match || !match.entry) {
          return { found: false, query: input.query, knowledgeRevision: Number(store.revision) || 0 };
        }
        return {
          found: true,
          query: input.query,
          entry: {
            question: String(match.entry.q || ''),
            answer: String(match.entry.a || ''),
            score: Number(match.score) || 0,
            source: typeof match.entry.src === 'string' ? match.entry.src : '',
            trust: typeof match.entry.trust === 'string' ? match.entry.trust : ''
          },
          knowledgeRevision: Number(store.revision) || 0
        };
      },
      verify: function (output, context) {
        if (!output || typeof output !== 'object' || typeof output.found !== 'boolean') return false;
        const current = retrieval.match(context.input.query);
        if (!output.found) {
          return {
            ok: !current,
            evidence: [{ sourceId: 'mim/engine/30-retrieval.js', type: 'local-no-match-rechecked' }]
          };
        }
        const entry = output.entry;
        const stillPresent = !!(current && current.entry &&
          current.entry.q === entry.question && current.entry.a === entry.answer);
        return {
          ok: stillPresent && Number.isFinite(entry.score) && entry.score >= 0 && entry.score <= 1,
          evidence: stillPresent ? [{
            sourceId: entry.source || 'nino_local_ai_kb_v1',
            type: 'local-knowledge-entry-rechecked',
            trust: entry.trust || 'unspecified'
          }] : []
        };
      }
    });

    return Object.freeze({
      runKnowledgeTask: function (goal, options) {
        return agent.run(Object.assign({}, options || {}, { goal: String(goal || '').trim() }));
      },
      listTools: agent.listTools,
      version: '1.0.0',
      privacy: 'local-only'
    });
  }

  NINO.MiMAgentBridge = Object.freeze({ attach, version: '1.0.0' });
})(typeof globalThis !== 'undefined' ? globalThis : this);
