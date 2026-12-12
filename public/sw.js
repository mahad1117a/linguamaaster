const CACHE_NAME = 'linguamaster-shell-v4.0.1-mobile';
const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/icon.svg',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-512x512.png',
  '/apple-touch-icon.png',
  '/manifest.webmanifest',
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS).catch(() => {}))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (
    event.request.method !== 'GET' ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith('/api/')
  ) {
    return;
  }

  // Vocabulary JSON packs: Network-First so updated 2,300-word packs always sync, falling back to cache offline
  if (url.pathname.startsWith('/vocab/') && url.pathname.endsWith('.json')) {
    const cleanUrl = url.pathname;
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          const contentType = response.headers.get('content-type') || '';
          if (response && response.status === 200 && contentType.includes('application/json')) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(cleanUrl, clone));
          }
          return response;
        })
        .catch(() => caches.match(cleanUrl).then((cached) => cached || caches.match(event.request)))
    );
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(() =>
        caches
          .match(event.request)
          .then(
            (cached) =>
              cached ||
              (event.request.mode === 'navigate' ? caches.match('/index.html') : undefined)
          )
      )
  );
});
