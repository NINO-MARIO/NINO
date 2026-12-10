/* ADTRA AI บนมือถือ — keeps the app shell and versioned runtime files for offline use.
   Downloaded model weights are stored by the AI library. Explicit web searches,
   YouTube, and user-selected keyed providers use the network as described in the UI. */
const VERSION = "4.52.0";
const CACHE = `adtra-phone-${VERSION}`;
const LIBS = "adtra-phone-libs";
const BASE = "./";
const RUNTIME = [
  "./runtime/transformers/dist/transformers.min.js",
  "https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/dist/kokoro.web.js",
  "./runtime/three/build/three.module.js",
  "./runtime/three/build/three.core.js",
  "./runtime/three/examples/jsm/loaders/GLTFLoader.js",
  "./runtime/three/examples/jsm/utils/BufferGeometryUtils.js",
  "./runtime/three/examples/jsm/utils/SkeletonUtils.js",
  "./runtime/three-vrm/lib/three-vrm.module.min.js",
];
const SHELL = [
  `${BASE}index.html`,
  `${BASE}widget/index.html`,
  `${BASE}phone.css?v=${VERSION}`,
  `${BASE}phone.js?v=${VERSION}`,
  `${BASE}cloud.js?v=${VERSION}`,
  `${BASE}core.js?v=${VERSION}`,
  `${BASE}avatar.js?v=${VERSION}`,
  `${BASE}avatar-characters.js?v=${VERSION}`,
  `${BASE}avatar-dances.js?v=${VERSION}`,
  `${BASE}ai-worker.js?v=${VERSION}`,
  `${BASE}native-bridge.js?v=${VERSION}`,
  `${BASE}model-compatibility.js?v=${VERSION}`,
  `${BASE}files.js?v=${VERSION}`,
  `${BASE}docs.js?v=${VERSION}`,
  `${BASE}library.js?v=${VERSION}`,
  `${BASE}brain.js?v=${VERSION}`,
  `${BASE}media.js?v=${VERSION}`,
  `${BASE}care.js?v=${VERSION}`,
  `${BASE}companion.js?v=${VERSION}`,
  `${BASE}agent.js?v=${VERSION}`,
  `${BASE}quality.js?v=${VERSION}`,
  `${BASE}meeting-capture.js?v=${VERSION}`,
  `${BASE}legacy.js?v=${VERSION}`,
  `${BASE}i18n/zh.json?v=${VERSION}`,
  `${BASE}i18n/ja.json?v=${VERSION}`,
  `${BASE}widget/widget.js?v=${VERSION}`,
  `${BASE}manifest.json`,
  "./aura-ai-icon-192.png",
  "./aura-ai-icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(SHELL.map((url) => cache.add(new Request(url, { cache: "no-cache" })).catch(() => undefined)));
    // The basic chat runtime is cached even if the first model is opened before
    // the service worker starts controlling the page. Model weights are cached
    // by Transformers after download and the user should test them once online.
    const libs = await caches.open(LIBS);
    await Promise.all(RUNTIME.map(async (url) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 25_000);
      try {
        const response = await fetch(url, { cache: "no-cache", signal: controller.signal });
        if (response.ok) await libs.put(url, response);
      } catch { /* still allow install; the app reports runtime availability */ }
      finally { clearTimeout(timer); }
    }));
    // The very first install starts at once; an update waits until the person presses "Update now" (or reopens the app).
    if (!self.registration.active) await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith("adtra-phone-") && key !== CACHE && key !== LIBS).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "skip") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin === "https://cdn.jsdelivr.net") {
    event.respondWith(caches.open(LIBS).then(async (cache) => {
      const hit = await cache.match(request);
      if (hit) return hit;
      const response = await fetch(request);
      if (response.ok) cache.put(request, response.clone()).catch(() => undefined);
      return response;
    }));
    return;
  }
  if (url.origin !== self.location.origin || !url.pathname.startsWith(BASE)) return;
  if (url.pathname.endsWith("version.json") || url.pathname.endsWith(".apk")) return;
  const versioned = request.mode !== "navigate" && url.searchParams.has("v");
  if (versioned) {
    event.respondWith(caches.match(request).then((hit) => hit || fetch(request).then((response) => {
      if (response.ok) { const copy = response.clone(); caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => undefined); }
      return response;
    })));
    return;
  }
  // Pages and the manifest: the newest from the network, the kept copy when offline.
  event.respondWith(fetch(request, { cache: "no-cache" }).then((response) => {
    if (response.ok) { const copy = response.clone(); caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => undefined); }
    return response;
  }).catch(() => caches.match(request, { ignoreSearch: true }).then((hit) => hit || caches.match(`${BASE}index.html`)).then((hit) => hit || Response.error())));
});
