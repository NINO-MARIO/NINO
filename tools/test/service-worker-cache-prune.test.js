'use strict';

// Exercise the real service-worker activation path with deterministic Cache API doubles.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..', '..');
const SOURCE = fs.readFileSync(path.join(ROOT, 'service-worker.js'), 'utf8');
const ORIGIN = 'https://nino.test/';

class FakeRequest {
  constructor(input) {
    this.url = new URL(typeof input === 'string' ? input : input.url, ORIGIN).href;
    this.method = 'GET';
  }
}

function makeCache(seed) {
  const entries = new Set(seed.map((item) => new URL(item, ORIGIN).href));
  return {
    entries,
    async keys() { return Array.from(entries, (url) => ({ url })); },
    async match(input) {
      const url = new URL(typeof input === 'string' ? input : input.url, ORIGIN).href;
      return entries.has(url) ? { url } : null;
    },
    async add(request) { entries.add(request.url); },
    async delete(request) { return entries.delete(request.url); },
  };
}

async function main() {
  const versionedName = 'nino-v42-g1';
  const versioned = makeCache([
    './index.html',
    './games/outlaw/offline-files.json',
    './games/outlaw/current.js',
    './games/outlaw/deleted-from-repo.js',
    './games/zombie-warehouse/deleted.webp',
  ]);
  const overrides = makeCache([
    './games/outlaw/current.js',
    './games/outlaw/deleted-override.js',
    './profile/user-data.json',
  ]);
  const stores = new Map([[versionedName, versioned], ['nino-ovr', overrides], ['nino-v41-g1', makeCache([])]]);
  const listeners = Object.create(null);
  const caches = {
    async open(name) {
      if (!stores.has(name)) stores.set(name, makeCache([]));
      return stores.get(name);
    },
    async keys() { return Array.from(stores.keys()); },
    async delete(name) { return stores.delete(name); },
  };
  const fetch = async (input) => {
    const pathname = new URL(typeof input === 'string' ? input : input.url, ORIGIN).pathname;
    if (pathname === '/games/outlaw/offline-files.json') {
      return { ok: true, async json() { return ['games/outlaw/current.js', 'games/outlaw/new.js']; } };
    }
    if (pathname === '/games/zombie-warehouse/offline-files.json') {
      return { ok: true, async json() { return ['games/zombie-warehouse/current.webp']; } };
    }
    if (pathname === '/games/168ro/offline-files.json') return { ok: false };
    return { ok: true };
  };
  const self = {
    NINO_VERSION: 42,
    NINO_GEN: 1,
    location: { href: ORIGIN + 'service-worker.js', origin: 'https://nino.test' },
    clients: { async claim() {} },
    async skipWaiting() {},
    addEventListener(name, callback) { listeners[name] = callback; },
  };
  vm.runInNewContext(SOURCE, {
    self, caches, fetch, URL, Request: FakeRequest, Promise, Array, Set, Map,
    importScripts() {}, console,
  }, { filename: 'service-worker.js' });

  const waits = [];
  listeners.activate({ waitUntil(promise) { waits.push(promise); } });
  await Promise.all(waits);

  const has = (cache, relative) => cache.entries.has(new URL(relative, ORIGIN).href);
  assert(!has(versioned, './games/outlaw/deleted-from-repo.js'), 'deleted game asset is removed from the active version cache');
  assert(!has(overrides, './games/outlaw/deleted-override.js'), 'deleted game asset is removed from the override cache too');
  assert(!has(versioned, './games/zombie-warehouse/deleted.webp'), 'deleted assets are pruned for every listed game');
  assert(has(versioned, './games/outlaw/current.js'), 'current game asset is retained');
  assert(has(versioned, './games/outlaw/new.js'), 'new manifest asset is precached');
  assert(has(versioned, './index.html'), 'unrelated application cache entry is retained');
  assert(has(overrides, './profile/user-data.json'), 'unrelated override/user data is retained');
  assert(!stores.has('nino-v41-g1'), 'previous version cache is still retired by activation');

  console.log('service-worker game-cache reconciliation: PASS');
}

main().catch((error) => {
  console.error(error && error.stack || error);
  process.exitCode = 1;
});
