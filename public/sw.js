// KNOOVIQ Production PWA Service Worker
// - Precaches offline fallback, widget templates & icons
// - Cache-first for immutable hashed static assets (/assets/*, /fonts/*, /icons/*, /branding/*, /widgets/*)
// - Network-first with branded offline fallback for HTML navigations
// - Background Sync, Periodic Background Sync, Push Notifications & Widget handlers
// - NEVER caches /api/* or /downloads/* so attendance, GPS, JWT auth & payroll stay 100% live & secure
const CACHE_NAME = 'knooviq-pwa-v3';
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
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

// Background Sync: notify open app windows when connectivity returns
self.addEventListener('sync', (event) => {
  if (event.tag === 'knooviq-sync' || event.tag) {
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
  if (event.tag === 'knooviq-periodic-sync' || event.tag) {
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
      payload = {
        title: parsed.title || payload.title,
        body: parsed.body || parsed.message || payload.body,
        url: parsed.url || payload.url,
        tag: parsed.tag || payload.tag,
      };
    } catch {
      const text = event.data.text();
      if (text) payload.body = text;
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      vibrate: [200, 100, 200],
      tag: payload.tag,
      renotify: true,
      data: { url: payload.url },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/?tab=notifications';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          client.focus();
          if ('navigate' in client) {
            client.navigate(targetUrl).catch(() => {});
          }
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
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

  // Static assets: cache-first with background refresh
  const isStaticAsset =
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/fonts/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname.startsWith('/branding/') ||
    url.pathname.startsWith('/widgets/');

  if (isStaticAsset) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((response) => {
            if (response && response.ok && response.status === 200) {
              cache.put(request, response.clone()).catch(() => {});
            }
            return response;
          })
          .catch(() => null);
        return cached || (await networkPromise) || Response.error();
      })
    );
  }
});
