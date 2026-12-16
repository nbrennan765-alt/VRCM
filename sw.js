// VRCM service worker. Its only job: if there is no internet when you open VRCM, show a friendly
// "you need an internet connection" page instead of a browser error (Meta VRC.Quest.Functional.7).
// Everything else always comes fresh from the internet, so updates still arrive straight away.
const CACHE = 'vrcm-offline-v1';
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['offline.html', 'icons/icon-192.png'])));
  self.skipWaiting();
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});
// Always ask the server for the NEWEST game files (no 10-minute-old copies after an update).
// "no-cache" still uses the saved copy when nothing has changed, so it stays quick.
const FRESH = /\.(js|css|html|json|webmanifest)$/;
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).catch(() => fetch(req)).catch(() => caches.match('offline.html')));
    return;
  }
  const url = new URL(req.url);
  if (req.method === 'GET' && url.origin === self.location.origin && FRESH.test(url.pathname)) {
    e.respondWith(fetch(req, { cache: 'no-cache' }).catch(() => fetch(req)));
  }
});
