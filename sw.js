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
self.addEventListener('fetch', (e) => {
  if (e.request.mode !== 'navigate') return;   // game files: normal network loading
  e.respondWith(fetch(e.request).catch(() => caches.match('offline.html')));
});
