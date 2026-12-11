// Service Worker para PWA: Javier AI Studio
const CACHE_NAME = 'javier-ai-v2';
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/app.js',
  '/mascot.js',
  '/manifest.json',
  '/Assets/icons/icon-192.png',
  '/Assets/icons/icon-512.png',
  '/Assets/icons/icon-maskable-512.png',
  '/Assets/icons/apple-touch-icon.png',
  '/Assets/SVG/orbi-mascot.svg',
  '/Assets/SVG/orbi-thinking.svg',
  '/Assets/SVG/Recurso 1svg-mascot.svg',
  '/Assets/SVG/Recurso 2svg-mascot.svg',
  '/Assets/SVG/Recurso 3svg-mascot.svg',
  '/Assets/SVG/Recurso 4svg-mascot.svg'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS).catch(err => {
        console.warn('Pre-cache warning:', err);
      });
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Dejar que todas las llamadas de API (/api/*) y SSE pasen directo a la red sin interceptar
  if (url.pathname.startsWith('/api/') || event.request.method !== 'GET') {
    return;
  }

  // Network First con fallback a Cache para assets de la aplicación
  event.respondWith(
    fetch(event.request)
      .then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200) {
          const responseToCache = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseToCache);
          });
        }
        return networkResponse;
      })
      .catch(() => {
        return caches.match(event.request).then((cachedResponse) => {
          if (cachedResponse) return cachedResponse;
          if (event.request.mode === 'navigate') {
            return caches.match('/index.html');
          }
          return new Response('Offline', { status: 503, statusText: 'Service Unavailable' });
        });
      })
  );
});
