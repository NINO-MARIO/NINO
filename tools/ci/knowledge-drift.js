'use strict';

function matchesPath(pattern, file) {
  if (typeof pattern !== 'string' || !pattern.trim()) return false;
  if (pattern.endsWith('/**')) {
    const prefix = pattern.slice(0, -3);
    return file === prefix || file.startsWith(prefix + '/');
  }
  if (pattern.includes('*')) {
    const escaped = pattern.split('*').map(part => part.split('').map(char => '\\.^$+?()[]{}|'.includes(char) ? '\\' + char : char).join('')).join('[^/]*');
    return new RegExp('^' + escaped + '$').test(file);
  }
  return pattern === file;
}

function assessKnowledgeImpact({ files, map }) {
  if (!Array.isArray(files) || files.length === 0 ||
      files.some(file => typeof file !== 'string' || !file.trim())) {
    return { status: 'unknown', reason: 'Changed-file evidence is missing or malformed.', impacts: [] };
  }
  if (!map || map.version !== 1 || !Array.isArray(map.entries)) {
    return { status: 'unknown', reason: 'Knowledge map is missing or has an unsupported schema.', impacts: [] };
  }
  const seen = new Set();
  const impacts = [];
  for (const entry of map.entries) {
    if (!entry || typeof entry.id !== 'string' || !entry.id.trim() ||
        seen.has(entry.id) || !Array.isArray(entry.sourcePaths) || !entry.sourcePaths.length ||
        !Array.isArray(entry.knowledgePaths) || !entry.knowledgePaths.length ||
        entry.sourcePaths.some(x => typeof x !== 'string' || !x.trim()) ||
        entry.knowledgePaths.some(x => typeof x !== 'string' || !x.trim())) {
      return { status: 'unknown', reason: 'Knowledge map contains a malformed or duplicate relationship.', impacts: [] };
    }
    seen.add(entry.id);
    const changedSources = files.filter(file => entry.sourcePaths.some(pattern => matchesPath(pattern, file)));
    if (!changedSources.length) continue;
    const changedKnowledge = files.filter(file => entry.knowledgePaths.includes(file));
    impacts.push({
      id: entry.id,
      ownerLane: typeof entry.ownerLane === 'string' ? entry.ownerLane : 'unassigned',
      changedSources,
      expectedKnowledge: entry.knowledgePaths,
      changedKnowledge
    });
  }
  const missing = impacts.filter(item => item.changedKnowledge.length === 0);
  const updated = impacts.filter(item => item.changedKnowledge.length > 0);
  return {
    status: missing.length ? 'update-required' : impacts.length ? 'knowledge-updated' : 'no-mapped-impact',
    reason: missing.length
      ? missing.length + ' mapped source relationship(s) changed without a corresponding knowledge-file change.'
      : impacts.length
        ? 'Mapped source changes include at least one related knowledge-file change.'
        : 'No registered source-to-knowledge relationship was touched; this is not a global freshness guarantee.',
    impacts
  };
}

module.exports = { matchesPath, assessKnowledgeImpact };
