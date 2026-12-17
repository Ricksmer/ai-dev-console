const CACHE_NAME = 'gaeo-v66';
const OFFLINE_LIB_CACHE = 'gaeo-offline-libs-v1';
const APP_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './gaeoTools.js',
  './authGate.js',
  './gaeoBuddy.js',
  './uiMotion.js',
  './artifacts.html',
  './artifacts.css',
  './artifacts.js',
  './mediaHelper.js',
  './fileStore.js',
  './fileViewer.js',
  './vaultCrypto.js',
  './manifest.json',
  './icon.svg',
  './docs/GAEO-System-Guide.pdf'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME && k !== OFFLINE_LIB_CACHE).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Always revalidate with network when online (prevents mixed stale JS modules from HTTP cache),
// falling back to cached assets when offline. Also cache jsDelivr viewer libs for offline PDF/DOCX/PPTX/XLSX.
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (url.hostname === 'cdn.jsdelivr.net') {
    event.respondWith(
      caches.open(OFFLINE_LIB_CACHE).then((cache) =>
        cache.match(event.request).then((hit) =>
          hit || fetch(event.request).then((res) => {
            if (res.ok || res.type === 'opaque') cache.put(event.request, res.clone());
            return res;
          })
        )
      )
    );
    return;
  }
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(event.request, { cache: 'no-cache' })
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(event.request, { ignoreSearch: true }))
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification?.data?.url || './index.html';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) return client.focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
    })
  );
});
