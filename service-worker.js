/* Games and retried Rust modules add query strings; resolve them to their precached offline assets. */
function gameLookup(req){const path=new URL(req.url).pathname;return path.indexOf('/games/')>=0||path.indexOf('/mim/rust-core/')>=0||path.indexOf('/mim/blood-core/')>=0?{ignoreSearch:true}:undefined;}
function ovrMatch(req){return caches.open('nino-ovr').then((c)=>c.match(req.url.split('?')[0])).then((o)=>o||caches.match(req,gameLookup(req))).catch(()=>caches.match(req,gameLookup(req)));}
importScripts('./version.js');
const CACHE = 'nino-v' + self.NINO_VERSION + '-g' + (self.NINO_GEN || 1);
const BASE_ASSETS = ['./', './index.html', './chat.html', './style.css', './manifest.json', './version.js', './home.json', './skills/manifest.json', './icons/icon-192.png', './assets/intro/intro-first.mp4', './assets/intro/intro-second.mp4', './icons/icon-512.png', './mim/mim.css', './js/cutout-worker.js', './mim/rust-core/mim_rust.mjs', './mim/rust-core/mim_rust_bg.wasm', './mim/blood-core/mim_blood.wasm'];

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

/* The game (games/outlaw) is not in the install list above: it is many files in folders. Its complete list is written by
   tools/make-manifests.py. Files already in the cache are kept; the rest are added here so the game opens with no network,
   even if it was never opened online. A failed file is skipped, and the game's own requests fill any gap when online. */
const GAME_LISTS = ['./games/outlaw/offline-files.json', './games/168ro/offline-files.json', './games/zombie-warehouse/offline-files.json'];
async function precacheGame() {
  for (const GAME_LIST of GAME_LISTS) {
    try {
      const c = await caches.open(CACHE);
      const res = await fetch(GAME_LIST, { cache: 'no-cache' });
      if (!res.ok) continue;
      const files = await res.json();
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
        .catch(() => caches.match(req).then((hit) => {
          if (hit) return hit;
          // Preserve query-routed first-party screens such as Game Foundry when the offline cache has only index.html.
          if (url.pathname.endsWith('/index.html') && url.searchParams.get('game-foundry') === '1') {
            return caches.match(req, { ignoreSearch: true }).then((base) => base || caches.match('./index.html'));
          }
          return url.pathname.indexOf('/games/') >= 0
            ? new Response('', { status: 503, statusText: 'game not cached' })
            : caches.match('./index.html');
        }))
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
