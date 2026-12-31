/* Service Worker — versioned app shell with network-first updates and offline fallback. */
const CACHE_NAME = 'time-money-app-v2-0-0';
const REQUIRED_SHELL = ['./index.html', './manifest.webmanifest'];
const OPTIONAL_ASSETS = ['./icon-192.png', './icon-512.png', './apple-touch-icon.png', './privacy.html'];
const scopedUrl = path => new URL(path, self.registration.scope).href;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(REQUIRED_SHELL.map(async path => {
      const url = scopedUrl(path);
      const response = await fetch(new Request(url, { cache: 'reload' }));
      if (!response.ok) throw new Error(`Required app shell fetch failed: ${url} (${response.status})`);
      await cache.put(url, response);
    }));
    await Promise.all(OPTIONAL_ASSETS.map(async path => {
      const url = scopedUrl(path);
      try {
        const response = await fetch(new Request(url, { cache: 'reload' }));
        if (response.ok) await cache.put(url, response);
      } catch (_) { /* Optional icon; do not block install. */ }
    }));
    // Wait for explicit user consent before activation.
  })());
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    const hadPreviousAppCache = keys.some(key => key.startsWith('time-money-') && key !== CACHE_NAME);
    await Promise.all(keys.filter(key => key.startsWith('time-money-') && key !== CACHE_NAME).map(key => caches.delete(key)));
    await self.clients.claim();
    // Older app releases did not reload after SKIP_WAITING. Navigate existing
    // app windows once a previous app cache is replaced so the new HTML is used.
    if (hadPreviousAppCache) {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      await Promise.all(windows.map(client => client.navigate(client.url).catch(() => null)));
    }
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (url.pathname.endsWith('/version.json')) {
    event.respondWith(fetch(request, { cache: 'no-store' }));
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const indexUrl = scopedUrl('./index.html');
      try {
        const response = await fetch(request, { cache: 'no-store' });
        if (response && response.ok) {
          await cache.put(request, response.clone());
          return response;
        }
      } catch (_) { /* Offline fallback below. */ }
      return (await cache.match(request)) || (await cache.match(indexUrl)) || Response.error();
    })());
    return;
  }

  event.respondWith((async () => {
    const cached = await caches.match(request);
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response && response.ok) {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(request, response.clone());
      }
      return response;
    } catch (_) { return Response.error(); }
  })());
});
