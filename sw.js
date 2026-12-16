/* Service Worker — cache refresh fix.
   The application HTML and its data/storage code are not modified here. */
const CACHE_NAME = 'time-money-v3-7-5-cache-fix1';
const REQUIRED_SHELL = ['./index.html', './manifest.webmanifest'];
const OPTIONAL_ASSETS = ['./icon-192.png', './icon-512.png', './apple-touch-icon.png'];

const scopedUrl = path => new URL(path, self.registration.scope).href;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Refresh the HTML and manifest before this worker can activate.
    // If either required file is unavailable, installation fails safely and
    // the previous active worker remains in control.
    await Promise.all(REQUIRED_SHELL.map(async path => {
      const url = scopedUrl(path);
      const response = await fetch(new Request(url, { cache: 'reload' }));
      if (!response.ok) throw new Error(`Required app shell fetch failed: ${url} (${response.status})`);
      await cache.put(url, response);
    }));
    // Icons are optional: a missing icon must not block an app update.
    await Promise.all(OPTIONAL_ASSETS.map(async path => {
      const url = scopedUrl(path);
      try {
        const response = await fetch(new Request(url, { cache: 'reload' }));
        if (response.ok) await cache.put(url, response);
      } catch (_) { /* Keep going; icons are not required for the app to run. */ }
    }));
    // Do not call skipWaiting here: the app asks for consent after its backup.
  })());
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter(key => key.startsWith('time-money-') && key !== CACHE_NAME)
        .map(key => caches.delete(key))
    );
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const indexUrl = scopedUrl('./index.html');
      try {
        // Online: prefer the latest deployed HTML, not the previously cached one.
        const response = await fetch(request, { cache: 'no-store' });
        if (response && response.ok) {
          await cache.put(indexUrl, response.clone());
          return response;
        }
      } catch (_) {
        // Offline: fall through to the last successfully cached app shell.
      }
      return (await cache.match(indexUrl)) || Response.error();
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
    } catch (_) {
      return Response.error();
    }
  })());
});
