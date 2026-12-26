/* RUBIX TENNIS service worker (v8)
   - installable app that opens offline (network first, cache as fallback)
   - push alerts from Supabase, even when RUBIX is closed
   - quiet updates: a new version waits until the app says "skip" (when you leave the app or tap Update) */
const CACHE = 'rubix-v8-5-3';
const V = '?v=94';
const SHELL = ['./', './index.html', './config.js' + V, './styles.css' + V, './admin.css' + V, './v8.css' + V,
  './core.js' + V, './app8.js' + V, './people.js' + V, './courts-gh.js', './discover.js' + V, './screens.js' + V, './courtinfo.js' + V, './shop.js' + V,
  './coach.js' + V, './meet.js' + V, './review.js' + V, './community.js' + V, './data.js' + V, './admin.js' + V, './privacy.js' + V, './main.js' + V,
  './alerts.js' + V, './chat8.js' + V, './calls.js' + V, './hitters.js' + V, './playnow.js' + V, './sports.js' + V, './places.js' + V, './courtplus.js' + V, './bulksell.js' + V, './vibes.js' + V, './vibes.css' + V, './v8boot.js' + V,
  './manifest.json', './logo.png', './logo-sm.png', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './favicon-32.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => {})
    // v7 never asked before updating, so the very first move to v8 happens straight away; after that, updates wait politely
    .then(() => caches.has('rubix-v7')).then(old => { if (old) return self.skipWaiting(); }));
});
self.addEventListener('message', e => { if (e.data && e.data.type === 'skip') self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return; // Firebase, Supabase, map tiles go straight to the network
  if (url.pathname.includes('/rally/')) return; // the game is big; the browser caches it on its own
  e.respondWith(fetch(req).then(res => { const copy = res.clone(); if (res.ok) caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {}); return res; })
    .catch(() => caches.match(req).then(r => r || (req.mode === 'navigate' ? caches.match('./index.html') : undefined))));
});

/* push alerts sent by Supabase: { title, body, hash, tag, kind } */
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { title: 'RUBIX TENNIS', body: e.data ? e.data.text() : '' }; }
  const call = d.kind === 'call';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    // if RUBIX is open and on screen, the app shows its own banner instead (except calls, which always ring)
    const visible = list.some(c => c.visibilityState === 'visible');
    if (visible && !call) { list.forEach(c => c.postMessage({ type: 'push', data: d })); return; }
    return self.registration.showNotification(d.title || 'RUBIX TENNIS', {
      body: d.body || '',
      icon: './icon-192.png',
      badge: './favicon-32.png',
      tag: d.tag || d.kind || 'rubix',
      renotify: !!d.tag,
      requireInteraction: call,
      vibrate: call ? [400, 200, 400, 200, 400] : [120, 60, 120],
      data: { hash: d.hash || '#/discover' }
    });
  }));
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
