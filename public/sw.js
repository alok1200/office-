// KNOOVIQ Production PWA Service Worker
// - Precaches offline fallback, widget templates & icons
// - Cache-first for immutable hashed static assets (/assets/*, /fonts/*, /icons/*, /branding/*, /widgets/*)
// - Network-first with branded offline fallback for HTML navigations
// - Background Sync, Periodic Background Sync, Push Notifications & Widget handlers
// - NEVER caches /api/* or /downloads/* so attendance, GPS, JWT auth & payroll stay 100% live & secure
const CACHE_PREFIX = 'knooviq-pwa-';
const CACHE_NAME = `${CACHE_PREFIX}v4`;
const PRECACHE_URLS = [
  '/offline.html',
  '/manifest.webmanifest',
  '/branding/knooviq-logo.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/widgets/attendance-widget.json',
  '/widgets/attendance-widget-data.json',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .catch(() => {})
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    event.waitUntil(self.skipWaiting());
  }
});

// Background Sync: notify open app windows when connectivity returns
self.addEventListener('sync', (event) => {
  if (event.tag === 'knooviq-sync') {
    event.waitUntil(
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
        clients.forEach((client) => {
          client.postMessage({ type: 'KNOOVIQ_SYNC', tag: event.tag });
        });
      })
    );
  }
});

// Periodic Background Sync: keep cached shell fresh and notify open windows
self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'knooviq-periodic-sync') {
    event.waitUntil(
      caches.open(CACHE_NAME)
        .then((cache) => cache.addAll(PRECACHE_URLS).catch(() => {}))
        .then(() => self.clients.matchAll({ type: 'window', includeUncontrolled: true }))
        .then((clients) => {
          clients.forEach((client) => {
            client.postMessage({ type: 'KNOOVIQ_PERIODIC_SYNC', tag: event.tag });
          });
        })
    );
  }
});

// Push Notifications: display KNOOVIQ alerts natively
self.addEventListener('push', (event) => {
  let payload = {
    title: 'KNOOVIQ Attendance',
    body: 'You have a new attendance or request update.',
    url: '/?tab=notifications',
    tag: 'knooviq-notification',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        const body = parsed.body || parsed.message;
        if (typeof body === 'string' && body) payload.body = body.slice(0, 500);
        if (typeof parsed.title === 'string' && parsed.title) payload.title = parsed.title.slice(0, 100);
        if (typeof parsed.tag === 'string' && parsed.tag) payload.tag = parsed.tag.slice(0, 120);
        payload.url = notificationUrl(parsed.url).href;
      }
    } catch {
      const text = event.data.text();
      if (text) payload.body = text.slice(0, 500);
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      vibrate: [200, 100, 200],
      tag: payload.tag,
      data: { url: payload.url },
    })
  );
});

function notificationUrl(value) {
  try {
    if (typeof value === 'string') {
      const url = new URL(value, self.location.origin);
      if (url.origin === self.location.origin && url.pathname === '/' && !url.username && !url.password) return url;
    }
  } catch {
    // Invalid destinations open the app inbox.
  }
  return new URL('/?tab=notifications', self.location.origin);
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = notificationUrl(event.notification.data?.url);
  event.waitUntil((async () => {
    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of clients) {
      const clientUrl = new URL(client.url);
      if (clientUrl.origin !== targetUrl.origin || clientUrl.pathname !== '/') continue;
      try {
        const destination = await client.navigate(targetUrl.href);
        if (destination) return await destination.focus();
      } catch {
        // Try another app window if this one closed while navigating.
      }
    }
    return self.clients.openWindow(targetUrl.href);
  })());
});

// PWA Widgets lifecycle (Windows / Edge Widgets Board)
self.addEventListener('widgetinstall', (event) => {
  if (!self.widgets) return;
  event.waitUntil(
    Promise.all([
      fetch('/widgets/attendance-widget.json').then((r) => r.text()),
      fetch('/widgets/attendance-widget-data.json').then((r) => r.text()),
    ])
      .then(([template, data]) => self.widgets.updateByTag(event.widget.definition.tag, { template, data }))
      .catch(() => {})
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept or cache API calls or APK downloads
  if (url.pathname.startsWith('/api') || url.pathname.startsWith('/downloads')) {
    return;
  }

  // HTML page navigation: network-first, fall back to branded offline page
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(CACHE_NAME);
        return (await cache.match('/offline.html')) || Response.error();
      })
    );
    return;
  }

  // Versioned Vite assets stay usable without a network request on each visit.
  const immutable = /^\/assets\/.+-[\w-]{8}\.[\w.]+$/.test(url.pathname);
  const isStaticAsset =
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/fonts/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname.startsWith('/branding/') ||
    url.pathname.startsWith('/widgets/');

  if (isStaticAsset) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      if (immutable && cached) return cached;
      try {
        const response = await fetch(request);
        if (response.status === 200 && !response.redirected && !/\b(?:no-store|private)\b/i.test(response.headers.get('cache-control') || '')) {
          await cache.put(request, response.clone()).catch(() => {});
        }
        return response;
      } catch {
        return cached || Response.error();
      }
    })());
  }
});
