/* AbeeC offline service worker. Generated at build time by vite.config.ts,
 * which fills in VERSION (a content hash) and PRECACHE (the list of game files).
 *
 * - Game files (scripts, styles, fonts) are kept on the phone after the first visit.
 * - The page itself is fetched fresh when online (so updates arrive), and served from
 *   the phone when offline.
 * - The Telegram script is kept too, so the game also starts offline inside Telegram.
 */
const VERSION = '__VERSION__';
const CACHE = `abeec-${VERSION}`;
const PRECACHE = __PRECACHE__;
const SCOPE = self.registration.scope;
const INDEX_URL = new URL('./', SCOPE).href;
const TELEGRAM_SDK = 'https://telegram.org/js/telegram-web-app.js';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE.map((p) => new URL(p, SCOPE).href)))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k.startsWith('abeec-') && k !== CACHE).map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

/** Network first (fresh when online), falling back to the saved copy when offline. */
async function networkFirst(request, cacheKey) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response && (response.ok || response.type === 'opaque')) {
      cache.put(cacheKey, response.clone());
    }
    return response;
  } catch (err) {
    const cached = await cache.match(cacheKey);
    if (cached) return cached;
    throw err;
  }
}

/** Saved copy first (instant, works offline); only hits the network for unknown files. */
async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response && response.ok) cache.put(request, response.clone());
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  if (url.href === TELEGRAM_SDK) {
    event.respondWith(networkFirst(request, TELEGRAM_SDK));
    return;
  }
  if (!request.url.startsWith(SCOPE)) return;
  if (url.pathname.includes('/api/')) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request, INDEX_URL));
    return;
  }
  event.respondWith(cacheFirst(request));
});
