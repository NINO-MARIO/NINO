/* the game adds a cache-busting ?v=... to its files; the precached copies are keyed without it, so game lookups ignore the query */
function gameLookup(req){return new URL(req.url).pathname.indexOf('/games/')>=0?{ignoreSearch:true}:undefined;}
let GAME_ALLOWED_PATHS = new Set();
let GAME_MANIFEST_PREFIXES = new Set();
function ovrMatch(req){
  const pathname = new URL(req.url).pathname;
  for (const prefix of GAME_MANIFEST_PREFIXES) {
    if (pathname.startsWith(prefix) && !GAME_ALLOWED_PATHS.has(pathname)) {
      // Preserve stale override bytes, but never serve them after a valid current manifest excludes the path.
      return caches.open(CACHE).then((c) => c.match(req, gameLookup(req)));
    }
  }
  return caches.open('nino-ovr').then((c)=>c.match(req.url.split('?')[0])).then((o)=>o||caches.match(req,gameLookup(req))).catch(()=>caches.match(req,gameLookup(req)));
}
importScripts('./version.js');
const CACHE = 'nino-v' + self.NINO_VERSION + '-g' + (self.NINO_GEN || 1);
const BASE_ASSETS = ['./', './index.html', './chat.html', './style.css', './manifest.json', './version.js', './home.json', './skills/manifest.json', './icons/icon-192.png', './assets/intro/intro-first.mp4', './assets/intro/intro-second.mp4', './icons/icon-512.png', './mim/mim.css', './js/cutout-worker.js'];

async function listAssets() {
  const list = BASE_ASSETS.slice();
  for (const page of ['./index.html', './chat.html']) {
  try {
    const res = await fetch(page, { cache: 'reload' });
    const html = await res.text();
    const re = /<script[^>]+src=["']([^"']+)["']/gi;
    let m;
    while ((m = re.exec(html))) {
      if (!/^(https?:)?\/\//.test(m[1])) list.push(m[1].indexOf('./') === 0 ? m[1] : './' + m[1]);
    }
  } catch (e) {}
  }
  return Array.from(new Set(list));
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    Promise.all([caches.open(CACHE), listAssets()])
      .then(([c, assets]) => Promise.all(assets.map((u) => c.add(new Request(u, { cache: 'reload' })).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => /^nino-v\d/.test(k) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
  event.waitUntil(precacheGame());
});

/* The game folders are precached from generated manifests. Reconcile each game's cached paths
   against its current manifest before adding missing files, so deleted assets cannot linger offline.
   Only paths inside the matching game folder are pruned; unrelated app caches and user data remain. */
const GAME_LISTS = ['./games/outlaw/offline-files.json', './games/168ro/offline-files.json', './games/zombie-warehouse/offline-files.json'];
function validGameFiles(gameList, files) {
  if (!Array.isArray(files)) return false;
  const prefix = gameList.slice(2, gameList.lastIndexOf('/') + 1);
  return files.every((p) => typeof p === 'string' && p.startsWith(prefix) &&
    !p.startsWith('/') && !p.includes('\\') && !p.split('/').includes('..'));
}
async function reconcileGameCache(cache, manifestCache, gameList, files) {
  let previous = null;
  try {
    const saved = await manifestCache.match(gameList);
    if (saved) previous = await saved.json();
  } catch (e) {}
  // Delete only paths that were in the last trusted manifest; unknown cache entries may be user data.
  if (validGameFiles(gameList, previous)) {
    const current = new Set(files);
    for (const p of previous) {
      if (!current.has(p)) await cache.delete('./' + p).catch(() => null);
    }
  }
  try {
    await manifestCache.put(gameList, new Response(JSON.stringify(files), {
      headers: { 'Content-Type': 'application/json' }
    }));
  } catch (e) {}
}
async function precacheGame() {
  for (const GAME_LIST of GAME_LISTS) {
    try {
      const c = await caches.open(CACHE);
      const res = await fetch(GAME_LIST, { cache: 'no-cache' });
      if (!res.ok) continue;
      const files = await res.json();
      if (!validGameFiles(GAME_LIST, files)) continue;
      const manifestUrl = new URL(GAME_LIST, self.location.href);
      const prefix = manifestUrl.pathname.slice(0, manifestUrl.pathname.lastIndexOf('/') + 1);
      GAME_MANIFEST_PREFIXES.add(prefix);
      GAME_ALLOWED_PATHS.add(manifestUrl.pathname);
      for (const p of files) GAME_ALLOWED_PATHS.add(new URL('./' + p, self.location.href).pathname);
      await reconcileGameCache(c, await caches.open('nino-game-manifests'), GAME_LIST, files);
      const todo = [];
      for (const p of files) {
        const u = './' + p;
        if (!(await c.match(u))) todo.push(u);
      }
      let next = 0;
      const lane = async () => {
        while (next < todo.length) {
          const u = todo[next++];
          await c.add(new Request(u, { cache: 'no-cache' })).catch(() => null);
        }
      };
      await Promise.all([lane(), lane(), lane(), lane(), lane(), lane()]);
    } catch (e) { /* offline or blocked: nothing to do, the game still caches what it loads */ }
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const isHTML = req.mode === 'navigate' || url.pathname.endsWith('.html') || url.pathname.endsWith('/');
  if (isHTML) {
    event.respondWith(
      fetch(req, { cache: 'no-cache' })
        .then((res) => {
          if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || (url.pathname.indexOf('/games/') >= 0
          ? new Response('', { status: 503, statusText: 'game not cached' })
          : caches.match('./index.html'))))
    );
    return;
  }

  event.respondWith(
    ovrMatch(req).then((hit) => {
      const refresh = fetch(req, { cache: 'no-cache' })
        .then((res) => {
          if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
          return res;
        })
        .catch(() => hit);
      if (hit) { event.waitUntil(refresh); return hit; }
      return refresh;
    })
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});
