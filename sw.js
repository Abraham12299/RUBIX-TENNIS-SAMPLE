/* RUBIX TENNIS service worker — installable app, opens offline. Network first, cache as fallback. */
const CACHE = 'rubix-v6-1';
const SHELL = ['./', './index.html', './styles.css?v=61', './core.js?v=61', './courts-gh.js', './discover.js?v=61', './screens.js?v=61', './shop.js?v=61', './coach.js?v=61', './meet.js?v=61', './review.js?v=61', './community.js?v=61', './data.js?v=61', './privacy.js?v=61', './main.js?v=61',
  './manifest.json', './logo.png', './logo-sm.png', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './favicon-32.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => {}).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return; // Firebase, map tiles etc. go straight to the network
  e.respondWith(fetch(req).then(res => { const copy = res.clone(); if (res.ok) caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {}); return res; })
    .catch(() => caches.match(req).then(r => r || (req.mode === 'navigate' ? caches.match('./index.html') : undefined))));
});

/* tapping an alert opens RUBIX on the right screen */
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const hash = (e.notification.data && e.notification.data.hash) || '#/discover';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const c = list.find(x => 'focus' in x);
    if (c) { c.postMessage({ type: 'open', hash }); return c.focus(); }
    return self.clients.openWindow('./index.html' + hash);
  }));
});
