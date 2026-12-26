/* Offline shell cache. Bump CACHE on every release so devices pick up the new files. */
const CACHE = 'clinic-emr-v1.4.2';
const ASSETS = ['./', 'index.html', 'style.css', 'safety.js', 'secure.js', 'ui.js', 'app.js', 'pad.js', 'claude.js', 'rates.js', 'clinical.js', 'cf4.js', 'ward.js', 'cf4-1.jpg', 'cf4-2.jpg', 'manifest.webmanifest',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' })))   /* skip the browser's 10-minute copy of old files */).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
});
