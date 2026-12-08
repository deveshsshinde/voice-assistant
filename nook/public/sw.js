/* Nook service worker: the app works offline with the last hours it saw. */
const VERSION = 'nook-v3';
const SHELL = ['/', '/index.html', '/favicon.svg', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function networkFirst(req) {
  const cache = await caches.open(VERSION);
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch (err) {
    const hit = (await cache.match(req)) || (req.mode === 'navigate' ? await cache.match('/index.html') : undefined);
    if (hit) return hit;
    throw err;
  }
}

async function cacheFirst(req) {
  const cache = await caches.open(VERSION);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  // The demo video is large and streamed in ranges: leave it to the browser.
  if (url.pathname.startsWith('/demo/')) return;
  // Hashed build files never change: serve them from the cache.
  if (url.pathname.startsWith('/assets/')) return e.respondWith(cacheFirst(e.request));
  // Pages and live hours: fresh when online, last copy when offline.
  if (e.request.mode === 'navigate' || url.pathname === '/api/hours' || SHELL.includes(url.pathname))
    return e.respondWith(networkFirst(e.request));
});
