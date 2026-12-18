/* RUBIX TENNIS service worker — installable app, opens offline. Network first, cache as fallback. */
const CACHE = 'rubix-v5';
const SHELL = ['./', './index.html', './styles.css?v=5', './core.js?v=5', './courts-gh.js', './discover.js?v=5', './screens.js?v=5', './shop.js?v=5', './coach.js?v=5', './meet.js?v=5', './main.js?v=5',
  './manifest.json', './logo.png', './logo-sm.png', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './favicon-32.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => {}).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return; // Firebase, map tiles etc. go straight to the network
  e.respondWith(fetch(req).then(res => { const copy = res.clone(); if (res.ok) caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {}); return res; })
    .catch(() => caches.match(req).then(r => r || (req.mode === 'navigate' ? caches.match('./index.html') : undefined))));
});
