/* The System — offline cache. Bump VERSION and the ?v= on the file URLs (here and in index.html) when files change. */
const VERSION = 'system-gym-v14';
const FILES = [
  './', 'index.html', 'styles.css?v=14', 'core.js?v=14', 'pics.js?v=14', 'app.js?v=14', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Pages: network first (so a new version shows on the next open), cache when offline.
// Files: cache first, refreshed in the background. Their URLs carry ?v=, so a new version means new URLs.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(caches.open(VERSION).then((cache) =>
      fetch(req, { cache: 'no-store' })
        .then((res) => { if (res && res.ok) cache.put('index.html', res.clone()); return res; })
        .catch(() => cache.match('index.html'))));
    return;
  }
  e.respondWith(
    caches.open(VERSION).then(async (cache) => {
      const cached = await cache.match(req);
      const network = fetch(req, { cache: 'no-cache' })
        .then((res) => {
          if (res && res.ok) cache.put(req, res.clone());
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
