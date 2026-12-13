const STATIC_CACHE = 'lm-static-v8';
const PACK_CACHE = 'lm-packs-v8';
const ALLOWED_CACHES = [STATIC_CACHE, PACK_CACHE];

const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/offline.html',
  '/icon.svg',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-512x512.png',
  '/apple-touch-icon.png',
  '/manifest.webmanifest',
];

function safeCachePut(cache, key, response) {
  return cache.put(key, response).catch(() => {
    // Ignore cache quota exhaustion cleanly without breaking requests
  });
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .catch(() => {})
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => !ALLOWED_CACHES.includes(key)).map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);

  // Network-Only for API endpoints, non-GET requests, and third-party origins
  if (
    request.method !== 'GET' ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith('/api/')
  ) {
    return;
  }

  // Navigation requests: Network-First with cached shell -> offline.html fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const clone = response.clone();
            caches.open(STATIC_CACHE).then((cache) => safeCachePut(cache, '/index.html', clone));
          }
          return response;
        })
        .catch(() =>
          caches
            .match('/index.html')
            .then((cached) => cached || caches.match('/offline.html'))
        )
    );
    return;
  }

  // Vocabulary & Level Packs: Stale-While-Revalidate in dedicated lm-packs-v8 cache
  if (
    (url.pathname.startsWith('/vocab/') || url.pathname.startsWith('/data/packs/')) &&
    url.pathname.endsWith('.json')
  ) {
    const cleanKey = url.pathname;
    event.respondWith(
      caches.open(PACK_CACHE).then((cache) =>
        cache.match(cleanKey).then((cached) => {
          const networkPromise = fetch(request)
            .then((response) => {
              const contentType = response.headers.get('content-type') || '';
              if (response && response.status === 200 && contentType.includes('application/json')) {
                safeCachePut(cache, cleanKey, response.clone());
              }
              return response;
            })
            .catch(() => cached);
          return cached || networkPromise;
        })
      )
    );
    return;
  }

  // Hashed assets, fonts, icons, manifest: Cache-First with background fill
  if (
    url.pathname.startsWith('/assets/') ||
    /\.(?:png|svg|ico|webp|woff2?|css|js|webmanifest)$/i.test(url.pathname)
  ) {
    event.respondWith(
      caches.open(STATIC_CACHE).then((cache) =>
        cache.match(request).then((cached) => {
          if (cached) return cached;
          return fetch(request)
            .then((response) => {
              if (response && response.status === 200 && response.type === 'basic') {
                safeCachePut(cache, request, response.clone());
              }
              return response;
            })
            .catch(() => cached);
        })
      )
    );
    return;
  }

  // Default same-origin GET: Network-First falling back to static cache
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          const clone = response.clone();
          caches.open(STATIC_CACHE).then((cache) => safeCachePut(cache, request, clone));
        }
        return response;
      })
      .catch(() => caches.match(request))
  );
});
