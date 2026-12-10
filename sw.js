/* خزينة الشركاء v2 — عامل الخدمة: عمل كامل دون إنترنت */
'use strict';
const CACHE = 'khazina-v2-4';
const ASSETS = [
  './', './index.html', './manifest.webmanifest',
  './assets/css/app.css', './assets/css/fonts.css',
  './assets/js/db.js', './assets/js/model.js', './assets/js/store.js', './assets/js/views.js', './assets/js/sync.js',
  'assets/js/app.js',
  './assets/lib/chart.umd.min.js', './assets/lib/xlsx.full.min.js',
  './assets/icons/icon.svg', './assets/icons/icon-180.png', './assets/icons/icon-192.png', './assets/icons/icon-512.png',
  './assets/fonts/tajawal-400-arabic.woff2', './assets/fonts/tajawal-400-latin.woff2',
  './assets/fonts/tajawal-500-arabic.woff2', './assets/fonts/tajawal-500-latin.woff2',
  './assets/fonts/tajawal-700-arabic.woff2', './assets/fonts/tajawal-700-latin.woff2',
  './assets/fonts/tajawal-800-arabic.woff2', './assets/fonts/tajawal-800-latin.woff2',
  './assets/fonts/cairo-700-arabic.woff2', './assets/fonts/cairo-700-latin.woff2',
  './assets/fonts/cairo-800-arabic.woff2', './assets/fonts/cairo-800-latin.woff2'
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.location.origin)) return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request).then(r => {
      if (r.ok) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); }
      return r;
    }).catch(() => caches.match('./index.html')))
  );
});
