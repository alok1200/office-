// KNOOVIQ Installable PWA Service Worker (network-first; never caches /api/*)
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  // Never intercept or cache API calls or non-GET requests
  if (event.request.method !== 'GET' || url.pathname.startsWith('/api') || url.pathname.startsWith('/downloads')) {
    return;
  }
  event.respondWith(fetch(event.request));
});
