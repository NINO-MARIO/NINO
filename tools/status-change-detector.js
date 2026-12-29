'use strict';

const fs = require('node:fs');

const VOLATILE_KEYS = new Set([
  'observed_at', 'confirmed_at', 'received_at', 'expires_at',
  'created_at', 'updated_at', 'started_at', 'completed_at',
]);

function stableValue(value, key) {
  if (Array.isArray(value)) {
    const items = key === 'items' ? value.filter(item =>
      !(item && item.name === 'NINO Realtime Status Bot')) : value;
    return items.map(item => stableValue(item, ''));
  }
  if (!value || typeof value !== 'object') return value;
  const result = {};
  for (const name of Object.keys(value).sort()) {
    if (VOLATILE_KEYS.has(name)) continue;
    result[name] = stableValue(value[name], name);
  }
  return result;
}

function fingerprint(value) {
  return JSON.stringify(stableValue(value, ''));
}

function hasMeaningfulChange(previous, current) {
  if (!current || typeof current !== 'object' || Array.isArray(current)) {
    throw new TypeError('Current repository snapshot must be a JSON object.');
  }
  if (!previous || typeof previous !== 'object' || Array.isArray(previous)) return true;
  return fingerprint(previous) !== fingerprint(current);
}

function readJson(path) {
  try { return JSON.parse(fs.readFileSync(path, 'utf8')); }
  catch (_) { return null; }
}

if (require.main === module) {
  const [, , currentPath, previousPath] = process.argv;
  if (!currentPath || !previousPath) {
    process.stderr.write('Usage: node tools/status-change-detector.js <current.json> <previous.json>\n');
    process.exitCode = 2;
  } else {
    const current = readJson(currentPath);
    if (!current) {
      process.stderr.write('Current snapshot is missing or invalid.\n');
      process.exitCode = 2;
    } else {
      const previous = readJson(previousPath);
      process.stdout.write(hasMeaningfulChange(previous, current) ? 'true\n' : 'false\n');
    }
  }
}

module.exports = { fingerprint, hasMeaningfulChange, stableValue };
