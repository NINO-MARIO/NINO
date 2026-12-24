/* MiM | 71-knowledge-agent-adapter
 * Bridges private KnowledgeStore/RetrievalNode and an owner-reviewed local Wiki inbox.
 * Knowledge search is read-only. Wiki intake is append-only and never auto-promotes into legacy memory.
 */
(function (root) {
  'use strict';
  const NINO = root.NINO;
  if (!NINO || !NINO.MiMAgent) return;

  const WIKI_KEY = 'nino_mim_wiki_inbox_v1';
  const WIKI_LIMITS = Object.freeze({ items: 100, text: 12000, title: 160, sourceId: 80, url: 300, license: 100, query: 240, results: 5, events: 300 });
  let wikiSequence = 0;

  function memoryStorage() {
    const data = new Map();
    return {
      getItem: key => data.has(key) ? data.get(key) : null,
      setItem: (key, value) => data.set(key, String(value))
    };
  }

  function createWikiInbox(options) {
    const opts = options && typeof options === 'object' ? options : {};
    let storage = opts.storage;
    if (!storage) {
      try {
        storage = root.localStorage;
        const probe = '__mim_wiki_probe__';
        storage.setItem(probe, '1');
        storage.removeItem(probe);
      } catch (_) { storage = memoryStorage(); }
    }
    const key = typeof opts.key === 'string' && opts.key ? opts.key : WIKI_KEY;
    let state = { version: 1, items: [], events: [] };

    function cleanText(value, max) {
      return String(value == null ? '' : value).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max);
    }
    function hashText(value) {
      let h = 2166136261;
      for (let i = 0; i < value.length; i++) {
        h ^= value.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      return (h >>> 0).toString(16).padStart(8, '0');
    }
    function id() {
      wikiSequence = (wikiSequence + 1) % 1000000;
      return 'wiki-' + Date.now().toString(36) + '-' + wikiSequence.toString(36);
    }
    function snapshot(value) {
      return JSON.parse(JSON.stringify(value));
    }
    function persist() {
      try {
        storage.setItem(key, JSON.stringify(state));
        return true;
      } catch (_) { return false; }
    }
    function load() {
      try {
        const raw = storage.getItem(key);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.items) || !Array.isArray(parsed.events)) return;
        state = {
          version: 1,
          items: parsed.items.filter(x => x && typeof x.id === 'string' &&
            typeof x.text === 'string' && ['pending', 'approved', 'rejected'].includes(x.status)).slice(-WIKI_LIMITS.items),
          events: parsed.events.filter(x => x && typeof x.type === 'string').slice(-WIKI_LIMITS.events)
        };
      } catch (_) {
        // Corrupt data is not overwritten automatically; callers can inspect stats and export the raw key.
      }
    }
    function event(type, item, note) {
      state.events.push({
        type, id: item.id, at: Date.now(),
        sourceId: item.sourceId, note: cleanText(note, 240)
      });
      state.events = state.events.slice(-WIKI_LIMITS.events);
    }
    function normalizeQuery(value) {
      return cleanText(value, WIKI_LIMITS.query).toLocaleLowerCase().replace(/\s+/g, ' ');
    }
    function searchApproved(query) {
      const q = normalizeQuery(query);
      const terms = [...new Set(q.split(/[^\p{L}\p{N}]+/u).filter(x => x.length >= 2))];
      if (!terms.length) return [];
      return state.items.filter(x => x.status === 'approved').map(item => {
        const text = normalizeQuery(item.text);
        const matched = terms.filter(term => text.includes(term));
        const score = matched.length / terms.length;
        return { item, matched, score };
      }).filter(x => x.matched.length && x.score >= 0.4)
        .sort((a, b) => b.score - a.score || b.item.reviewedAt - a.item.reviewedAt)
        .slice(0, WIKI_LIMITS.results)
        .map(x => ({
          id: x.item.id, title: x.item.sourceTitle, sourceId: x.item.sourceId,
          sourceUrl: x.item.sourceUrl, license: x.item.license,
          excerpt: x.item.text.slice(0, 700), score: Number(x.score.toFixed(3)),
          trust: 'owner-approved', importedAt: x.item.importedAt, reviewedAt: x.item.reviewedAt
        }));
    }

    load();
    return Object.freeze({
      ingest(input) {
        const raw = input && typeof input === 'object' ? input : {};
        const text = cleanText(raw.text, WIKI_LIMITS.text);
        const sourceId = cleanText(raw.sourceId, WIKI_LIMITS.sourceId);
        const sourceTitle = cleanText(raw.sourceTitle, WIKI_LIMITS.title);
        const license = cleanText(raw.license || 'unknown', WIKI_LIMITS.license);
        const sourceUrl = cleanText(raw.sourceUrl, WIKI_LIMITS.url);
        if (!text || !sourceId || !sourceTitle) return { ok: false, code: 'WIKI_SOURCE_FIELDS_REQUIRED' };
        if (String(raw.text).length > WIKI_LIMITS.text) return { ok: false, code: 'WIKI_TEXT_TOO_LARGE' };
        if (sourceUrl && !/^https:\/\//i.test(sourceUrl)) return { ok: false, code: 'WIKI_SOURCE_URL_MUST_BE_HTTPS' };
        const fingerprint = hashText(sourceId + '\n' + text);
        if (state.items.some(x => x.fingerprint === fingerprint)) return { ok: false, code: 'WIKI_DUPLICATE' };
        if (state.items.length >= WIKI_LIMITS.items) return { ok: false, code: 'WIKI_INBOX_FULL' };
        const item = {
          id: id(), sourceId, sourceTitle, sourceUrl, license, text, fingerprint,
          importedAt: Date.now(), reviewedAt: null, status: 'pending'
        };
        state.items.push(item);
        event('ingested', item, 'awaiting owner review');
        if (!persist()) {
          state.items.pop();
          state.events.pop();
          return { ok: false, code: 'WIKI_STORAGE_FAILED' };
        }
        return { ok: true, item: snapshot(item) };
      },
      list(status) {
        const allowed = ['pending', 'approved', 'rejected'];
        if (status && !allowed.includes(status)) return [];
        return state.items.filter(x => !status || x.status === status).map(snapshot);
      },
      review(itemId, decision, note) {
        if (decision !== 'approved' && decision !== 'rejected') return { ok: false, code: 'WIKI_REVIEW_DECISION_INVALID' };
        const item = state.items.find(x => x.id === itemId);
        if (!item) return { ok: false, code: 'WIKI_ITEM_NOT_FOUND' };
        if (item.status !== 'pending') return { ok: false, code: 'WIKI_ITEM_ALREADY_REVIEWED' };
        const before = item.status;
        item.status = decision;
        item.reviewedAt = Date.now();
        event(decision, item, note);
        if (!persist()) {
          item.status = before;
          item.reviewedAt = null;
          state.events.pop();
          return { ok: false, code: 'WIKI_STORAGE_FAILED' };
        }
        return { ok: true, item: snapshot(item) };
      },
      searchApproved,
      stats() {
        return {
          total: state.items.length,
          pending: state.items.filter(x => x.status === 'pending').length,
          approved: state.items.filter(x => x.status === 'approved').length,
          rejected: state.items.filter(x => x.status === 'rejected').length,
          events: state.events.length,
          storageKey: key,
          privacy: 'local-only'
        };
      },
      version: '1.0.0',
      privacy: 'local-only'
    });
  }

  function attach(store, retrieval, options) {
    if (!store || !Array.isArray(store.entries) || !retrieval || typeof retrieval.match !== 'function') {
      throw new TypeError('MIM_KNOWLEDGE_ADAPTER_DEPENDENCIES_REQUIRED');
    }
    const opts = options && typeof options === 'object' ? options : {};
    const wiki = opts.wikiInbox || createWikiInbox({ storage: opts.storage });
    const agent = NINO.MiMAgent.create({
      planner: function (request) {
        const wikiMode = String(request.goal || '').startsWith('wiki:');
        const query = wikiMode ? String(request.goal).slice(5).trim() : request.goal;
        return {
          steps: [{
            toolId: wikiMode ? 'mim.wiki.search' : 'mim.knowledge.search',
            input: { query },
            reason: wikiMode ? 'Search owner-approved local Wiki records' : 'Search the existing local MiM knowledge store'
          }]
        };
      },
      contextProvider: function () {
        return {
          knowledgeCount: store.entries.length,
          knowledgeRevision: Number(store.revision) || 0,
          wiki: wiki.stats(),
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
          found: true, query: input.query,
          entry: {
            question: String(match.entry.q || ''), answer: String(match.entry.a || ''),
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
          return { ok: !current, evidence: [{ sourceId: 'mim/engine/30-retrieval.js', type: 'local-no-match-rechecked' }] };
        }
        const entry = output.entry;
        const stillPresent = !!(current && current.entry && current.entry.q === entry.question && current.entry.a === entry.answer);
        return {
          ok: stillPresent && Number.isFinite(entry.score) && entry.score >= 0 && entry.score <= 1,
          evidence: stillPresent ? [{ sourceId: entry.source || 'nino_local_ai_kb_v1', type: 'local-knowledge-entry-rechecked', trust: entry.trust || 'unspecified' }] : []
        };
      }
    });

    agent.registerTool({
      id: 'mim.wiki.search',
      version: '1.0.0',
      riskTier: 'T0',
      description: 'Read-only search over owner-approved local Wiki inbox records',
      inputSchema: {
        type: 'object',
        required: ['query'],
        properties: { query: { type: 'string', minLength: 1, maxLength: WIKI_LIMITS.query } },
        additionalProperties: false
      },
      execute: function (input) {
        const results = wiki.searchApproved(input.query);
        return { found: results.length > 0, query: input.query, results };
      },
      verify: function (output, context) {
        if (!output || typeof output !== 'object' || !Array.isArray(output.results)) return false;
        const current = wiki.searchApproved(context.input.query);
        const same = output.results.length === current.length &&
          output.results.every((item, index) => item.id === current[index].id &&
            item.excerpt === current[index].excerpt && item.sourceId === current[index].sourceId);
        return {
          ok: same && output.found === (current.length > 0),
          evidence: same ? current.map(item => ({ sourceId: item.sourceId, type: 'owner-approved-wiki-record', trust: item.trust })) : []
        };
      }
    });

    return Object.freeze({
      runKnowledgeTask: function (goal, runOptions) {
        return agent.run(Object.assign({}, runOptions || {}, { goal: String(goal || '').trim() }));
      },
      runWikiTask: function (goal, runOptions) {
        const query = String(goal || '').trim();
        return agent.run(Object.assign({}, runOptions || {}, { goal: 'wiki: ' + query }));
      },
      wikiInbox: wiki,
      listTools: agent.listTools,
      version: '1.1.0',
      privacy: 'local-only'
    });
  }

  NINO.MiMWikiInbox = Object.freeze({ create: createWikiInbox, version: '1.0.0', privacy: 'local-only' });
  NINO.MiMAgentBridge = Object.freeze({ attach, version: '1.1.0' });
})(typeof globalThis !== 'undefined' ? globalThis : this);
