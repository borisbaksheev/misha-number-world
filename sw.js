// Offline cache for the production build. `make build` writes the real
// version and the full file list into dist/sw.js; this source copy is never
// registered in development (index.html says app-build "dev").
//
// Strategy: precache every app file at install (all or nothing), then serve
// from the cache first. The game needs no server data, so a cached version is
// complete. A new version installs in the background and is used next launch.
const VERSION = 'dev';
const ASSETS = ['./', './index.html'];
// Several sites can share one origin (e.g. name.github.io/<repo>/), so cache
// names carry this copy's scope: only its own old versions are ever removed.
const SCOPE = (self.registration && self.registration.scope) || `${self.location.origin}/`;
const PREFIX = `number-world:${SCOPE}:`;
const CACHE = PREFIX + VERSION;
const LEGACY = /^number-world-(dev|[0-9a-f]{12})$/; // names used before scoping
const APP_SHELL = './index.html';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      // 'reload' skips the browser's HTTP cache so a version is never mixed
      // with stale files from an older one.
      .then((cache) => cache.addAll(ASSETS.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => (k.startsWith(PREFIX) && k !== CACHE) || LEGACY.test(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.open(CACHE).then((cache) =>
      cache.match(request, { ignoreSearch: true }).then((hit) => {
        if (hit) return hit;
        return fetch(request).catch((error) => {
          // Offline and not cached: any page load inside the app opens the game.
          if (request.mode === 'navigate') {
            return cache.match(APP_SHELL).then((shell) => shell || Promise.reject(error));
          }
          throw error;
        });
      }),
    ),
  );
});
