const CACHE_NAME = 'gaeo-v35';
const APP_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './authGate.js',
  './gaeoBuddy.js',
  './artifacts.html',
  './artifacts.css',
  './artifacts.js',
  './mediaHelper.js',
  './fileStore.js',
  './fileViewer.js',
  './vaultCrypto.js',
  './manifest.json',
  './icon.svg'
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
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Network-first when online (so iOS PWA updates show up immediately),
// falling back to cached assets when offline.
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
