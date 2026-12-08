// cogi service worker: settings for the shared core (public/sw-core.js, from
// _shared/modules/pwa). Change `version` when caching rules change.
//
// HTML is stale-while-revalidate: the cached page opens at once, the new build
// shows on the next open. sw-core also caches the JS/CSS each page needs, so an
// old page never asks for a file a newer build removed. A redirect (for example
// to /login when the session cookie expired) never replaces a cached page.

self.SW = {
  version: 'cogi-v2',
  pages: [
    '/',
    '/tracks',
    '/quick',
    '/reasoning',
    '/simulators',
    '/briefs',
    '/forecasts',
    '/geo',
    '/terms',
    '/terms/review',
    '/exercise/history',
    '/handbook',
    '/settings',
    '/login',
  ],
  assets: ['/favicon.svg', '/manifest.webmanifest'],
  staticPrefixes: ['/_next/static/', '/icons/'],
  skipPrefixes: ['/api/', '/__/'],
  stripSlash: false,
  fallback: '/',
};

importScripts('/sw-core.js');

// --- Push --------------------------------------------------
//
// The function sends data-only. Adding a `notification` payload makes iOS show
// TWO notifications for one reminder.

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  const payload = data.data ?? data;

  event.waitUntil(
    // title carries the message: iOS already shows the app name above it.
    self.registration.showNotification(payload.title || 'cogi', {
      body: payload.body || undefined,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: payload.tag || 'cogi-reminder',
      data: { url: payload.url || '/' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = event.notification.data?.url || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if (client.url.includes(target) && 'focus' in client) return client.focus();
      }
      return self.clients.openWindow(target);
    }),
  );
});
