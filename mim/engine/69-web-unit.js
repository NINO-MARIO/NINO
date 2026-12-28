/* NINO | 69-web-unit
 * Read-only inventory for the in-app Model Room / Web Unit panel.
 * It reads public registry descriptors only; it never invokes a specialist.
 */
(function (root) {
  'use strict';
  const NINO = root.NINO;
  if (!NINO) return;

  function freezeTree(value) {
    if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
    Object.keys(value).forEach(key => freezeTree(value[key]));
    return Object.freeze(value);
  }

  function snapshot() {
    const registry = NINO.BrainRegistry;
    let rawBrains = [];
    if (registry && typeof registry.list === 'function') {
      try {
        const listed = registry.list();
        if (Array.isArray(listed)) rawBrains = listed.slice(0, 32);
      } catch (_) {
        rawBrains = [];
      }
    }

    const brains = rawBrains.map(function (brain) {
      const item = brain && typeof brain === 'object' ? brain : {};
      return {
        id: typeof item.id === 'string' ? item.id.slice(0, 96) : '',
        version: typeof item.version === 'string' ? item.version.slice(0, 32) : '',
        kind: typeof item.kind === 'string' ? item.kind.slice(0, 32) : '',
        privacy: typeof item.privacy === 'string' ? item.privacy.slice(0, 32) : '',
        capabilities: Array.isArray(item.capabilities)
          ? item.capabilities.filter(x => typeof x === 'string').slice(0, 8).map(x => x.slice(0, 96))
          : []
      };
    }).filter(x => x.id).sort((a, b) => a.id.localeCompare(b.id));

    const flyRegistered = brains.some(x => x.id === 'fly.ranker');
    const spiking = NINO.Spiking || null;
    const modelRoom = NINO.ModelRoom || null;
    const fallback = NINO.MultiBrainFallback || null;
    const experimentalBody = NINO.ExperimentalBody || null;
    let experimentalStats = null;
    try { if (experimentalBody && typeof experimentalBody.stats === 'function') experimentalStats = experimentalBody.stats(); } catch (_) { experimentalStats = null; }

    return freezeTree({
      version: '1.0.0',
      mode: 'read-only',
      registry: {
        loaded: !!(registry && typeof registry.list === 'function'),
        brainCount: brains.length,
        brains
      },
      runtime: {
        brainRouterLoaded: !!NINO.BrainRouter,
        modelRoomLoaded: !!modelRoom,
        multiBrainPipelineLoaded: !!NINO.MultiBrain,
        thaiPrimaryFallbackLoaded: !!fallback,
        thaiPrimaryFallbackMode: fallback && typeof fallback.mode === 'string' ? fallback.mode : null,
        flyRegistryConnected: flyRegistered && !!(spiking &&
          typeof spiking.tokensOf === 'function' && typeof spiking.rerank === 'function')
      },
      experimentalBody: experimentalStats ? {
        loaded: true,
        total: Number(experimentalStats.total) || 0,
        maxItems: Number(experimentalStats.maxItems) || 0,
        counts: experimentalStats.counts || {},
        executionEnabled: experimentalStats.executionEnabled === true,
        networkEnabled: experimentalStats.networkEnabled === true,
        personalMemoryAccess: experimentalStats.personalMemoryAccess === true
      } : { loaded: false, total: 0, maxItems: 0, counts: {}, executionEnabled: false, networkEnabled: false, personalMemoryAccess: false },
      limits: {
        maxBrains: modelRoom && Number.isFinite(Number(modelRoom.maxBrains)) ? Number(modelRoom.maxBrains) : 0,
        flyMaxCandidates: spiking && Number.isFinite(Number(spiking.RERANK_CANDIDATE_MAX))
          ? Number(spiking.RERANK_CANDIDATE_MAX) : 0,
        flyMaxLearnedOutputs: spiking && Number.isFinite(Number(spiking.RERANK_OUTPUT_MAX))
          ? Number(spiking.RERANK_OUTPUT_MAX) : 0
      },
      guarantees: {
        readOnly: true,
        networkAccessed: false,
        personalMemoryRead: false,
        personalMemoryWritten: false,
        toolsExecuted: false
      }
    });
  }

  NINO.WebUnit = Object.freeze({ snapshot, version: '1.0.0', mode: 'read-only' });
})(typeof globalThis !== 'undefined' ? globalThis : this);
