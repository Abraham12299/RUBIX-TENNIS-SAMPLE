/* ============================================================
   RUBIX TENNIS — discover.js
   Uber-style map · availability (blurred GPS) · partner requests
   ============================================================ */

const DISC = {
  map: null, tiles: null, markers: new Map(), meMarker: null, radar: null,
  filter: 'players', selected: null, sheet: 'peek',
  watchId: null, heartbeat: null, lastWrite: 0, lastWriteLoc: null,
  seenIncoming: new Set(), snoozed: new Set()
};
/* Map imagery: OpenStreetMap (free, no key). Esri is the automatic backup.
   (CARTO now needs an API key and shows "API KEY REQUIRED" tiles, so it's no longer used.)
   Light/dark styling is done with CSS on the tile layer, so one tile set serves both themes. */
const TILES = {
  osm: { url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', opts: { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' } },
  esri: { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', opts: { maxZoom: 19, attribution: 'Tiles &copy; Esri &middot; &copy; OpenStreetMap contributors' } }
};
let TILE_BACKUP = false;   // once the main imagery fails on this device, stay on the backup
function addBaseTiles(map) {
  const src = TILE_BACKUP ? TILES.esri : TILES.osm;
  const layer = L.tileLayer(src.url, src.opts).addTo(map);
  if (!TILE_BACKUP) {
    let errors = 0;
    layer.on('tileerror', () => {
      if (TILE_BACKUP || ++errors < 4) return;
      TILE_BACKUP = true;
      try { map.removeLayer(layer); } catch (e) {}
      const b = L.tileLayer(TILES.esri.url, TILES.esri.opts).addTo(map);
      if (DISC.map === map) DISC.tiles = b;
    });
  }
  return layer;
}

/* ---------------- location + presence ---------------- */
function getLocation(prompt) {
  return new Promise(resolve => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(pos => {
      S.myLoc = { lat: pos.coords.latitude, lng: pos.coords.longitude, acc: pos.coords.accuracy };
      S.locDenied = false;
      emit('myLoc');
      resolve(S.myLoc);
    }, err => {
      if (err.code === 1) { S.locDenied = true; if (prompt) toast('Location is blocked — allow it in your browser settings.', 'error'); }
      resolve(null);
    }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
  });
}
async function writePresence(force) {
  if (!S.available || !S.myLoc || !S.me) return;
  const moved = DISC.lastWriteLoc ? haversineKm(DISC.lastWriteLoc, S.myLoc) : 1;
  if (!force && moved < 0.15 && nowMs() - DISC.lastWrite < 4 * 60000) return;
  DISC.lastWrite = nowMs(); DISC.lastWriteLoc = { ...S.myLoc };
  try {
    await col('presence').doc(S.me.uid).set({
      available: true, lat: blurCoord(S.myLoc.lat), lng: blurCoord(S.myLoc.lng),
      name: S.me.name, level: S.me.level, sport: (typeof curSport === 'function' ? curSport() : 'tennis'), updatedAt: FV.serverTimestamp()
    }, { merge: true });
  } catch (e) { console.warn('presence', e); }
}
function startWatching() {
  stopWatching();
  if (navigator.geolocation) {
    DISC.watchId = navigator.geolocation.watchPosition(pos => {
      S.myLoc = { lat: pos.coords.latitude, lng: pos.coords.longitude, acc: pos.coords.accuracy };
      emit('myLoc');
      writePresence(false);
    }, () => {}, { enableHighAccuracy: true, maximumAge: 30000, timeout: 20000 });
  }
  DISC.heartbeat = setInterval(() => writePresence(true), 4 * 60000);
}
function stopWatching() {
  if (DISC.watchId != null && navigator.geolocation) navigator.geolocation.clearWatch(DISC.watchId);
  DISC.watchId = null;
  clearInterval(DISC.heartbeat); DISC.heartbeat = null;
}
async function setAvailable(on) {
  if (on) {
    const loc = S.myLoc || await getLocation(true);
    if (!loc) { toast('Turn on location to go available.', 'error'); return; }
    S.available = true;
    await writePresence(true);
    startWatching();
    toast("You're available — keep RUBIX open to get requests", 'ok');
    if (typeof askAlerts === 'function' && 'Notification' in window && Notification.permission === 'default') setTimeout(() => askAlerts(true), 800);
  } else {
    S.available = false;
    stopWatching();
    try { await col('presence').doc(S.me.uid).set({ available: false, updatedAt: FV.serverTimestamp() }, { merge: true }); } catch (e) {}
    toast("You're offline");
  }
  emit('presence');
}
function resumePresence() {
  const p = S.presence.get(S.me.uid);
  if (presenceFresh(p) && !S.available) { S.available = true; getLocation(false).then(() => { writePresence(true); startWatching(); }); }
}

/* ---------------- requests ---------------- */
function requestExpiry(when) {
  const n = nowMs();
  if (when === 'now') return n + NOW_REQUEST_MS; // live requests last 3 minutes and widen 5 → 10 → 25 km
  if (when === '1h') return n + 90 * 60000;
  if (when === 'today') { const d = new Date(); d.setHours(23, 59, 0, 0); return Math.max(d.getTime(), n + 60 * 60000); }
  return n + 36 * 3600000;
}
const NOW_REQUEST_MS = 3 * 60000;
const NOW_STEPS = [[0, 5], [60, 10], [120, 25]]; // seconds since the request was sent → radius in km
function reqAgeSec(r) { return Math.max(0, (nowMs() - (r.startMs || toMs(r.createdAt) || nowMs())) / 1000); }
function reqRadiusKm(r) { if (!r || r.when !== 'now' || r.toId) return REQUEST_RADIUS_KM; const a = reqAgeSec(r); let km = 5; NOW_STEPS.forEach(([t, k]) => { if (a >= t) km = k; }); return km; }
const WHEN_LABEL = { now: 'Now', '1h': 'In 1 hour', today: 'Later today', tomorrow: 'Tomorrow' };
function activeRequest() { return S.myRequests.find(r => r.status === 'open' && toMs(r.expiresAt) > nowMs()) || null; }
function dismissedSet() { try { return new Set(JSON.parse(localStorage.getItem('rubix-dismissed') || '[]')); } catch (e) { return new Set(); } }
function dismissMatch(id) { const s = dismissedSet(); s.add(id); try { localStorage.setItem('rubix-dismissed', JSON.stringify(Array.from(s).slice(-50))); } catch (e) {} emit('myRequests'); }
function recentMatchRequest() {
  const dis = dismissedSet();
  return S.myRequests.find(r => r.status === 'accepted' && !dis.has(r.id) && nowMs() - toMs(r.acceptedAt) < 3 * 3600000) || null;
}
function requestReachesMe(r) {
  if (!S.me || r.fromId === S.me.uid) return false;
  if (toMs(r.expiresAt) < nowMs()) return false;
  if ((r.declinedBy || []).includes(S.me.uid)) return false;
  if (isBlocked(r.fromId)) return false;
  if (r.toId) return r.toId === S.me.uid;
  if (!S.available) return false;
  if (r.levelMin != null && (parseFloat(S.me.level) < r.levelMin || parseFloat(S.me.level) > r.levelMax)) return false;
  const d = haversineKm(S.myLoc, r.lat != null ? { lat: r.lat, lng: r.lng } : null);
  if (d != null) return d <= reqRadiusKm(r);
  return (r.city || '').toLowerCase() === (S.me.city || '').toLowerCase() || r.region === S.me.region;
}
function incomingRequests() { return S.openRequests.filter(requestReachesMe).sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt)); }
function reachableCount(r) {
  return Array.from(S.players.values()).filter(p => {
    if (p.uid === S.me.uid || !isAvailable(p.uid)) return false;
    if (r.levelMin != null && (parseFloat(p.level) < r.levelMin || parseFloat(p.level) > r.levelMax)) return false;
    const d = haversineKm(r.lat != null ? r : S.myLoc, playerLoc(p.uid));
    return d == null || d <= reqRadiusKm(r);
  }).length;
}

function openRequestForm(opts) {
  opts = opts || {};
  const target = opts.toId ? playerById(opts.toId) : null;
  const st = { type: 'Singles', when: 'now', level: 'near', courtId: opts.courtId || '' };
  const courts = allCourts().concat(S.osmCourts).map(c => ({ c, d: haversineKm(S.myLoc, c) })).sort((a, b) => (a.d ?? 999) - (b.d ?? 999)).slice(0, 12);
  const chip = (group, v, label) => '<button type="button" class="fchip" data-g="' + group + '" data-v="' + v + '">' + label + '</button>';
  const m = openSheet(
    '<h3 class="sheet-title">' + (target ? 'Invite ' + esc(firstName(target)) + ' to play' : 'Find a hitting partner') + '</h3>' +
    '<p class="sheet-sub">' + (target ? esc(firstName(target)) + ' gets your invite instantly and can accept or decline.' : 'Available players near you get your request. First to accept is matched with you.') + '</p>' +
    (target ? '<div class="row-flex mt">' + avatarHTML(target, 'sm') + '<div class="grow"><b>' + esc(target.name) + '</b><div class="muted small">' + lvlTag() + ' ' + esc(target.level) + ' · ' + esc(target.city || '') + '</div></div></div>' : '') +
    '<label class="label">Game</label><div class="chips-wrap" data-group="type">' + chip('type', 'Singles', 'Singles') + chip('type', 'Doubles', 'Doubles') + chip('type', 'Rally', 'Just a hit') + '</div>' +
    '<label class="label">When</label><div class="chips-wrap" data-group="when">' + Object.keys(WHEN_LABEL).map(k => chip('when', k, WHEN_LABEL[k])).join('') + '</div>' +
    (target ? '' : '<label class="label">Level</label><div class="chips-wrap" data-group="level">' + chip('level', 'near', 'Around my level (' + esc(S.me.level) + ' ± 0.5)') + chip('level', 'any', 'Any level') + '</div>') +
    '<label class="label">Court</label><select class="input" id="rq-court"><option value="">Any court near me</option>' +
      courts.map(x => '<option value="' + x.c.id + '"' + (st.courtId === x.c.id ? ' selected' : '') + '>' + esc(x.c.name) + (x.d != null ? ' · ' + fmtKm(x.d) : '') + '</option>').join('') + '</select>' +
    '<label class="label">Note (optional)</label><input class="input" id="rq-note" maxlength="120" placeholder="e.g. I\'ll bring balls">' +
    '<button class="btn btn--dark btn--block btn--lg mt" id="rq-go">' + (target ? 'Send invite' : 'Find partner') + '</button>'
  );
  const paint = () => $$('[data-g]', m.el).forEach(b => b.classList.toggle('is-on', st[b.dataset.g] === b.dataset.v));
  paint();
  m.el.addEventListener('click', e => { const b = e.target.closest('[data-g]'); if (b) { st[b.dataset.g] = b.dataset.v; paint(); } });
  $('#rq-go', m.el).onclick = (e) => busy(e.currentTarget, async () => {
    if (!target && activeRequest()) { toast('You already have an open request.', 'error'); return; }
    if (!S.myLoc && !target) await getLocation(false);
    const courtId = $('#rq-court', m.el).value;
    const court = courtId ? courtById(courtId) : null;
    const lvl = parseFloat(S.me.level);
    const anchor = court && court.lat != null ? court : S.myLoc;
    try {
      const ref = await col('requests').add({
        sport: (typeof curSport === 'function' ? curSport() : 'tennis'), fromId: S.me.uid, fromName: S.me.name, toId: target ? target.uid : null,
        type: st.type, when: st.when,
        levelMin: target || st.level === 'any' ? null : lvl - 0.5, levelMax: target || st.level === 'any' ? null : lvl + 0.5,
        courtId: court ? court.id : null, courtName: court ? court.name : null,
        note: $('#rq-note', m.el).value.trim(),
        lat: anchor ? blurCoord(anchor.lat) : null, lng: anchor ? blurCoord(anchor.lng) : null,
        city: S.me.city || '', region: S.me.region || '',
        status: 'open', declinedBy: [], expiresAt: requestExpiry(st.when), startMs: nowMs(), createdAt: FV.serverTimestamp()
      });
      if (typeof notify === 'function') {
        const body = uname(S.me) + ' · ' + st.type + ' · ' + WHEN_LABEL[st.when] + (court ? ' at ' + court.name : '');
        if (target) notify([target.uid], { kind: 'nearby', title: 'Invite to play', body, hash: '#/discover', tag: 'req-' + ref.id, ttl: Math.round((requestExpiry(st.when) - nowMs()) / 1000) });
        else pushRequestWaves(ref.id, { lat: anchor ? anchor.lat : null, lng: anchor ? anchor.lng : null, when: st.when, levelMin: target || st.level === 'any' ? null : lvl - 0.5, levelMax: target || st.level === 'any' ? null : lvl + 0.5 }, body);
      }
      m.close();
      toast(target ? 'Invite sent to ' + firstName(target) : 'Looking for a partner…', 'ok');
      if (target) {
        const chatId = await ensureChat(target.uid);
        sendMessage(chatId, '🎾 Invited you to play ' + st.type.toLowerCase() + ' · ' + WHEN_LABEL[st.when] + (court ? ' at ' + court.name : ''), 'system').catch(() => {});
      }
      if (location.hash !== '#/discover') navigate('#/discover');
      else emit('myRequests');
      return ref;
    } catch (err) { toast(friendlyError(err), 'error'); }
  });
}
async function cancelRequest(id) {
  try { await col('requests').doc(id).update({ status: 'cancelled', updatedAt: FV.serverTimestamp() }); toast('Request cancelled'); }
  catch (e) { toast(friendlyError(e), 'error'); }
}
async function acceptRequest(id) {
  const ref = col('requests').doc(id);
  let req = null;
  try {
    await db.runTransaction(async tx => {
      const s = await tx.get(ref);
      if (!s.exists || s.data().status !== 'open') throw new Error('taken');
      req = s.data();
      tx.update(ref, { status: 'accepted', acceptedBy: S.me.uid, acceptedAt: FV.serverTimestamp() });
    });
  } catch (e) {
    toast(e.message === 'taken' ? 'Someone else already took this one.' : friendlyError(e), 'error');
    emit('requests');
    return;
  }
  const from = playerById(req.fromId);
  if (typeof notify === 'function') notify([req.fromId], { kind: 'accepted', title: 'Matched! 🎾', body: uname(S.me) + ' accepted your ' + (req.type || '').toLowerCase() + ' request', hash: '#/discover', tag: 'acc-' + id });
  try { await ensureMeetup(id, req.fromId, { courtId: req.courtId, courtName: req.courtName }); } catch (e) { console.warn('meetup', e); }
  try {
    const chatId = await ensureChat(req.fromId);
    await sendMessage(chatId, "✅ Match on! " + S.me.name + ' accepted · ' + req.type + ' · ' + (WHEN_LABEL[req.when] || '') + (req.courtName ? ' at ' + req.courtName : ''), 'system');
    toast("You're matched with " + firstName(from) + '!', 'ok');
    navigate('#/chat/' + chatId);
  } catch (e) { toast(friendlyError(e), 'error'); }
}
async function declineRequest(id) {
  DISC.snoozed.add(id);
  renderIncoming();
  try { await col('requests').doc(id).update({ declinedBy: FV.arrayUnion(S.me.uid) }); } catch (e) {}
}

/* ---------------- incoming request card (global, any screen) ---------------- */
function beep() {
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return; // browsers block sound before the first tap
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.connect(g); g.connect(ctx.destination); o.frequency.value = 880; g.gain.value = 0.06;
    o.start(); o.stop(ctx.currentTime + 0.18);
  } catch (e) {}
  if (navigator.vibrate) navigator.vibrate([120, 60, 120]);
}
function renderIncoming() {
  const root = $('#incoming-root');
  if (!S.me || !S.me.profileComplete) { root.innerHTML = ''; return; }
  const list = incomingRequests().filter(r => !DISC.snoozed.has(r.id));
  const r = list[0];
  if (!r) { root.innerHTML = ''; return; }
  const from = playerById(r.fromId) || { uid: r.fromId, name: r.fromName };
  if (!DISC.seenIncoming.has(r.id)) {
    DISC.seenIncoming.add(r.id); beep();
    if (typeof alertUser === 'function') alertUser(r.toId ? 'Invite to play · RUBIX' : 'New play request · RUBIX', (from.name || 'A player') + ' · ' + r.type + ' · ' + (WHEN_LABEL[r.when] || ''), 'req-' + r.id, '#/discover');
  }
  const d = haversineKm(S.myLoc, r.lat != null ? r : null);
  const minsLeft = Math.max(0, Math.round((toMs(r.expiresAt) - nowMs()) / 60000));
  const secLeft = Math.max(0, Math.round((toMs(r.expiresAt) - nowMs()) / 1000));
  root.innerHTML =
    '<div class="incoming">' +
      '<div class="incoming__top"><span class="pulse-dot"></span>' + (r.toId ? 'DIRECT INVITE' : 'NEW PLAY REQUEST') + (list.length > 1 ? ' · ' + list.length : '') +
        '<span class="incoming__timer" data-exp="' + toMs(r.expiresAt) + '">' + (minsLeft > 90 ? 'Open' : r.when === 'now' ? Math.floor(secLeft / 60) + ':' + String(secLeft % 60).padStart(2, '0') + ' left' : minsLeft + ' min left') + '</span>' +
        '<button class="incoming__x" data-act="req-later" data-id="' + r.id + '" aria-label="Hide for now" title="Hide for now">' + ico('close') + '</button></div>' +
      '<div class="row-flex">' + avatarHTML(from, 'md') +
        '<div class="grow"><div class="incoming__name">' + esc(uname(from)) + ' <span class="lvl">' + esc(from.level || '') + '</span></div>' +
        (from.handle ? '<div class="incoming__real">' + esc(from.name || '') + '</div>' : '') + '<div class="incoming__meta">' + esc(r.type) + ' · ' + esc(WHEN_LABEL[r.when] || '') + (d != null ? ' · ' + fmtKm(d) : '') + (r.courtName ? ' · ' + esc(r.courtName) : '') + '</div>' +
        (r.note ? '<div class="incoming__note">“' + esc(r.note) + '”</div>' : '') + '</div></div>' +
      '<div class="btn-row"><button class="btn btn--ghost" data-act="req-decline" data-id="' + r.id + '">Decline</button>' +
      '<button class="btn btn--primary" data-act="req-accept" data-id="' + r.id + '">Accept</button></div>' +
    '</div>';
}

/* ---------------- DISCOVER SCREEN ---------------- */

function mountDiscover(el) {
  el.innerHTML =
    '<div class="discover sheet-' + DISC.sheet + '">' +
      '<div id="map" class="map" role="application" aria-label="Map of nearby players and courts"></div>' +
      '<div class="map-top">' +
        (typeof sportBrandHTML === 'function' ? sportBrandHTML() : '<div class="brand"><img class="brand__logo" src="logo-sm.png" alt="">RUBIX</div>') +
        '<div class="grow"></div>' +
        '<button class="avail-pill" id="availPill" data-act="toggle-available"></button>' +
        '<button class="icon-btn map-top__me" data-act="nav" data-to="#/me">' + avatarHTML(S.me, 'xs') + '</button>' +
      '</div>' +
      (typeof placeBarHTML === 'function' ? placeBarHTML() : '') +
      '<div class="map-fabs"><button class="icon-btn" data-act="map-locate" aria-label="My location">' + ico('locate') + '</button></div>' +
      '<aside class="panel" id="panel">' +
        '<button type="button" class="panel__grab" id="panelGrab" aria-label="Show or hide the panel"><span></span><b class="panel__hint" id="panelHint"></b></button>' +
        '<div class="panel__body" id="panelBody"></div>' +
      '</aside>' +
    '</div>';

  if (!window.L) { $('#map').innerHTML = '<div class="empty">Map failed to load — check your connection.</div>'; }
  else initMap();
  renderPanel();
  renderAvailPill();
  initSheetDrag();
  setSheet(DISC.sheet);
  if (!S.myLoc && !S.locDenied) getLocation(false).then(loc => { if (loc && DISC.map) DISC.map.setView([loc.lat, loc.lng], 14); });

  const off = onData(kind => {
    if (['players', 'presence', 'myLoc', 'courts', 'tick', 'matches', 'vendors', 'listings', 'coaches', 'communities', 'hitters', 'courtReviews'].includes(kind)) { refreshMarkers(); renderPanel(); renderAvailPill(); }
    if (kind === 'features') renderPanel();
    if (kind === 'notifs') { const n = typeof unreadNotifs === 'function' ? unreadNotifs() : 0; $$('#panelBody .bell-btn').forEach(b => { const x = b.querySelector('.nbadge'); if (x) x.remove(); if (n) b.insertAdjacentHTML('beforeend', '<span class="nbadge">' + Math.min(9, n) + '</span>'); }); }
    if (kind === 'myRequests' || kind === 'requests' || kind.startsWith('accepted:')) { renderPanel(); refreshRadar(); }
  });
  return () => { off(); if (DISC.map) { DISC.map.remove(); DISC.map = null; } DISC.markers.clear(); DISC.meMarker = null; DISC.radar = null; };
}

function initMap() {
  const c = S.myLoc || ACCRA;
  const map = L.map('map', { zoomControl: false, attributionControl: true, tap: true }).setView([c.lat, c.lng], S.myLoc ? 14 : 12);
  DISC.tiles = addBaseTiles(map);
  map.on('moveend', debounce(() => loadOsmCourts(map.getCenter()), 800));
  if (matchMedia('(min-width: 900px)').matches) L.control.zoom({ position: 'bottomright' }).addTo(map);
  map.on('click', () => {
    if (DISC.selected) { DISC.selected = null; refreshMarkers(); renderPanel(); }
    if (DISC.sheet !== 'peek' && !matchMedia('(min-width: 900px)').matches) setSheet('peek'); // tapping the map tucks the panel away
  });
  DISC.map = map;
  const elMap = $('#map');
  const fix = () => { try { map.invalidateSize(); } catch (e) {} };
  requestAnimationFrame(fix); setTimeout(fix, 300);
  if ('ResizeObserver' in window) { const ro = new ResizeObserver(fix); ro.observe(elMap); }
  refreshMarkers();
  refreshRadar();
  loadOsmCourts(map.getCenter());
}

/* ---------------- real tennis courts from OpenStreetMap ----------------
   1. Courts built into the app (courts-gh.js) show straight away.
   2. A fresh search runs in the background against several OpenStreetMap
      servers (the free ones are often busy), each with a time limit.
   3. Good results are cached on the phone for 7 days.                     */
const OSM = { lastCenter: null, loading: false, seeded: false };
const OVERPASS = [
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter'
];
function seedOsmCourts() {
  if (OSM.seeded || typeof GH_COURTS === 'undefined') return;
  OSM.seeded = true;
  const els = GH_COURTS.map(r => ({ type: r[0][0] === 'n' ? 'node' : r[0][0] === 'r' ? 'relation' : 'way', id: r[0].slice(1), lat: r[1], lon: r[2], tags: { name: r[3], surface: r[4], access: r[5] } }));
  mergeOsm(clusterOsm(els, 'tennis'));
}
async function overpassFetch(q) {
  for (const url of OVERPASS) {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 15000);
    try {
      const res = await fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: ac.signal });
      clearTimeout(timer);
      if (!res.ok) continue;
      const json = await res.json().catch(() => null);           // busy servers send an error page, not JSON
      if (json && Array.isArray(json.elements)) return json.elements;
    } catch (e) { clearTimeout(timer); /* timed out or blocked: try the next server */ }
  }
  return null;
}
async function loadOsmCourts(center) {
  seedOsmCourts();
  if (!center || OSM.loading) return;
  if (OSM.lastCenter && haversineKm(OSM.lastCenter, center) < 6) return;
  const sport = typeof curSport === 'function' ? curSport() : 'tennis', tag = (typeof SPORTS !== 'undefined' ? SPORTS[sport].osm : 'tennis');
  const key = 'rubix-osm2-' + (sport === 'tennis' ? '' : sport + '-') + center.lat.toFixed(1) + ',' + center.lng.toFixed(1);
  try {
    const cached = JSON.parse(localStorage.getItem(key) || 'null');
    if (cached && nowMs() - cached.t < 7 * 86400000) { OSM.lastCenter = center; mergeOsm(cached.c); return; }
  } catch (e) {}
  OSM.loading = true;
  const q = '[out:json][timeout:25];(node["sport"~"' + tag + '"](around:15000,' + center.lat + ',' + center.lng + ');way["sport"~"' + tag + '"](around:15000,' + center.lat + ',' + center.lng + '););out center tags 400;';
  const els = await overpassFetch(q);
  if (els) {
    const courts = clusterOsm(els, sport);
    OSM.lastCenter = center;                                      // only mark done on success, so it retries later
    try { localStorage.setItem(key, JSON.stringify({ t: nowMs(), c: courts })); } catch (e) {}
    mergeOsm(courts);
  }
  OSM.loading = false;
}
function clusterOsm(elements, sport) {
  sport = sport || 'tennis';
  const word = typeof SPORTS !== 'undefined' ? SPORTS[sport].court : 'Tennis court';
  // OSM often maps each court separately: group pitches within ~120 m into one venue.
  const pts = elements.map(e => ({ lat: e.lat != null ? e.lat : e.center && e.center.lat, lng: e.lon != null ? e.lon : e.center && e.center.lon, tags: e.tags || {}, id: e.type[0] + e.id }))
    .filter(p => p.lat != null);
  const groups = [];
  pts.forEach(p => {
    const g = groups.find(g => haversineKm(g, p) < 0.12);
    if (g) { g.n++; if (!g.name && p.tags.name) g.name = p.tags.name; if (!g.surface && p.tags.surface) g.surface = p.tags.surface; }
    else groups.push({ id: 'osm-' + p.id, lat: p.lat, lng: p.lng, n: 1, name: p.tags.name || '', surface: p.tags.surface || '', access: p.tags.access || '' });
  });
  return groups.map(g => ({
    id: g.id, lat: g.lat, lng: g.lng, osm: true, status: 'osm',
    name: g.name || word + (g.n > 1 ? 's' : ''), courtCount: g.n, sports: [sport],
    surface: g.surface ? g.surface[0].toUpperCase() + g.surface.slice(1).replace(/_/g, ' ') : '',
    address: g.access === 'private' ? 'Private access (OpenStreetMap)' : 'From OpenStreetMap'
  }));
}
function mergeOsm(list) {
  // OpenStreetMap courts are kept per sport (tennis, padel, pickleball)
  const by = S.osmBySport || (S.osmBySport = {});
  const known = allCourts();
  list.forEach(c => {
    const sp = (c.sports || ['tennis'])[0];
    const arr = by[sp] || (by[sp] = []);
    if (arr.some(x => x.id === c.id)) return;
    if (known.some(k => k.lat != null && haversineKm(k, c) < 0.15)) return; // already a RUBIX court
    arr.push(c);
  });
  if (typeof scopeData === 'function') scopeData(['osm']); else S.osmCourts = by.tennis || [];
  emit('courts');
}

function markerFor(key, latlng, html, size, onClick, z) {
  let m = DISC.markers.get(key);
  const icon = L.divIcon({ className: 'mk', html, iconSize: [size, size], iconAnchor: [size / 2, size / 2] });
  if (!m) {
    m = L.marker(latlng, { icon, zIndexOffset: z || 0, keyboard: true }).addTo(DISC.map);
    m.on('click', (e) => { L.DomEvent.stopPropagation(e); onClick(); });
    DISC.markers.set(key, m);
  } else { m.setLatLng(latlng); m.setIcon(icon); m.setZIndexOffset(z || 0); }
  m._seen = true;
  return m;
}
function refreshMarkers() {
  if (!DISC.map) return;
  DISC.markers.forEach(m => { m._seen = false; });
  const sel = DISC.selected;
  // courts
  if (DISC.filter !== 'players' || true) {
    allCourts().forEach(c => {
      if (c.lat == null) return;
      const isSel = sel && sel.type === 'court' && sel.id === c.id;
      markerFor('c:' + c.id, [c.lat, c.lng],
        '<div class="mpin mpin--court' + (isSel ? ' is-sel' : '') + (c.status === 'pending' ? ' is-pending' : '') + '">' + ico('ball') + '</div>', 34,
        () => selectItem('court', c.id), 100);
    });
  }
  // nearby courts from OpenStreetMap (unverified)
  S.osmCourts.forEach(c => {
    if (allCourts().some(k => k.lat != null && haversineKm(k, c) < 0.15)) return;
    const isSel = sel && sel.type === 'court' && sel.id === c.id;
    markerFor('c:' + c.id, [c.lat, c.lng], '<div class="mpin mpin--osm' + (isSel ? ' is-sel' : '') + '">' + ico('ball') + '</div>', 28, () => selectItem('court', c.id), 50);
  });
  // vendor shops
  S.vendors.forEach(v => {
    if (v.status !== 'approved' || v.lat == null || isBlocked(v.uid)) return;
    const isSel = sel && sel.type === 'vendor' && sel.id === v.uid;
    markerFor('v:' + v.uid, [v.lat, v.lng], '<div class="mpin mpin--shop' + (isSel ? ' is-sel' : '') + '">' + ico('store') + '</div>', 34, () => selectItem('vendor', v.uid), 200);
  });
  // available players
  S.presence.forEach((p, uid) => {
    if (!S.me || uid === S.me.uid || !presenceFresh(p) || p.lat == null) return;
    const pl = playerById(uid);
    if (!pl || banActive(pl) || isBlocked(uid)) return;
    const isSel = sel && sel.type === 'player' && sel.id === uid;
    markerFor('p:' + uid, [p.lat, p.lng],
      '<div class="mpin mpin--player' + (isSel ? ' is-sel' : '') + '">' + avatarHTML(pl, 'pin') + '<span class="mpin__lvl">' + esc(pl.level) + '</span></div>', 46,
      () => selectItem('player', uid), isSel ? 1000 : 500);
  });
  // me
  if (S.myLoc) {
    markerFor('me', [S.myLoc.lat, S.myLoc.lng], '<div class="me-dot' + (S.available ? ' is-on' : '') + '"></div>', 22, () => {}, 2000);
  }
  DISC.markers.forEach((m, k) => { if (!m._seen) { m.remove(); DISC.markers.delete(k); } });
}
function refreshRadar() {
  if (!DISC.map) return;
  const r = activeRequest();
  const anchor = r && (r.lat != null ? r : S.myLoc);
  if (r && anchor && !r.toId) {
    const icon = L.divIcon({ className: 'mk', html: '<div class="radar"><span></span><span></span><span></span></div>', iconSize: [260, 260], iconAnchor: [130, 130] });
    if (!DISC.radar) DISC.radar = L.marker([anchor.lat, anchor.lng], { icon, interactive: false, zIndexOffset: -100 }).addTo(DISC.map);
    else DISC.radar.setLatLng([anchor.lat, anchor.lng]);
  } else if (DISC.radar) { DISC.radar.remove(); DISC.radar = null; }
}
function selectItem(type, id) {
  DISC.selected = { type, id };
  const ll = type === 'player' ? playerLoc(id) : type === 'vendor' ? vendorOf(id) : courtById(id);
  if (DISC.map && ll && ll.lat != null) {
    const mobile = !matchMedia('(min-width: 900px)').matches;
    const target = DISC.map.project([ll.lat, ll.lng], Math.max(DISC.map.getZoom(), 15));
    if (mobile) target.y += DISC.map.getSize().y * 0.18; else target.x -= 200;
    DISC.map.flyTo(DISC.map.unproject(target, Math.max(DISC.map.getZoom(), 15)), Math.max(DISC.map.getZoom(), 15), { duration: 0.6 });
  }
  if (DISC.sheet === 'peek') setSheet('half');
  refreshMarkers();
  renderPanel();
}

function renderAvailPill() {
  const b = $('#availPill');
  if (!b) return;
  b.className = 'avail-pill' + (S.available ? ' is-on' : '');
  b.innerHTML = '<span class="avail-pill__dot"></span>' + (S.available ? 'Available' : 'Go available');
}

/* ---------------- panel content ---------------- */
function renderPanel() {
  const body = $('#panelBody');
  if (!body || !S.me) return;
  const scroll = body.scrollTop;
  const req = activeRequest();
  const matched = recentMatchRequest();
  let html = '';
  const lapsed = !matched && !req ? expiredNowRequest() : null;
  if (matched) html = matchedCard(matched);
  else if (req) html = req.when === 'now' && !req.toId ? playNowCard(req) : searchingCard(req);
  else if (lapsed) html = noOneFreeCard(lapsed);
  else if (DISC.selected) html = selectedCard();
  else html = snoozedInvites() + homePanel();
  body.innerHTML = html;
  body.scrollTop = scroll;
}

function snoozedInvites() {
  const list = incomingRequests().filter(r => DISC.snoozed.has(r.id));
  if (!list.length) return '';
  return '<div class="sec">Requests for you <small>' + list.length + '</small></div>' + list.map(r => {
    const from = playerById(r.fromId) || { uid: r.fromId, name: r.fromName };
    return '<div class="row">' + avatarHTML(from, 'sm') + '<div class="row__main"><div class="row__t">' + esc(from.name) + '</div><div class="row__s">' + esc(r.type) + ' · ' + esc(WHEN_LABEL[r.when] || '') + '</div></div>' +
      '<button class="btn btn--ghost btn--sm" data-act="req-decline" data-id="' + r.id + '">Decline</button><button class="btn btn--primary btn--sm" data-act="req-accept" data-id="' + r.id + '">Accept</button></div>';
  }).join('');
}
function homePanel() {
  const players = Array.from(S.players.values()).filter(p => p.uid !== S.me.uid && !banActive(p) && !isBlocked(p.uid));
  const pref = DISC.place || null; // v8.3: distances from a searched place
  const avail = players.filter(p => isAvailable(p.uid)).map(p => ({ p, d: pref ? haversineKm(playerLoc(p.uid), pref) : distanceTo(p.uid) })).sort((a, b) => (a.d ?? 999) - (b.d ?? 999));
  const best = (avail.length ? avail.map(x => x.p) : players).map(p => ({ p, s: matchScore(S.me, p) })).sort((a, b) => b.s - a.s)[0];
  const liveNow = watchableLive();
  const f = DISC.filter;

  let list = '';
  if (f === 'players') {
    list = (avail.length
      ? '<div class="sec">' + (pref ? 'Available near ' + esc(pref.name) : 'Available now') + ' <small>' + avail.length + '</small></div>' + avail.map(x => playerRow(x.p, x.d, true)).join('')
      : '<div class="empty-card">' + ico('users', 'ico--lg') + '<b>No one is available nearby yet</b><span>Go available yourself, send a request, or invite a player below.</span></div>') +
      coachesSectionHTML() +
      (players.length ? '<div class="sec">Invite a player <small>' + Math.min(players.length, 30) + '</small></div>' +
        players.filter(p => !isAvailable(p.uid)).map(p => ({ p, s: matchScore(S.me, p) })).sort((a, b) => b.s - a.s).slice(0, 30).map(x => playerRow(x.p, null, false)).join('') : '');
  } else if (f === 'courts' && typeof courtsListHTML === 'function') {
    list = courtsListHTML();
  } else if (f === 'courts') {
    const cs = allCourts().map(c => ({ c, d: haversineKm(S.myLoc, c) })).sort((a, b) => (a.d ?? 999) - (b.d ?? 999));
    const ref = S.myLoc || (DISC.map ? DISC.map.getCenter() : null);
    const os = S.osmCourts.map(c => ({ c, d: haversineKm(S.myLoc, c), r: haversineKm(ref, c) })).sort((a, b) => (a.r ?? 999) - (b.r ?? 999)).slice(0, 25);
    list = (cs.length ? '<div class="sec">RUBIX courts <small>' + cs.length + '</small></div>' + cs.map(x => courtRow(x.c, x.d)).join('') : '') +
      (os.length ? '<div class="sec">More courts nearby <small>OpenStreetMap</small></div>' + os.map(x => courtRow(x.c, x.d)).join('') : '') +
      (!cs.length && !os.length ? '<div class="empty-card">' + ico('ball', 'ico--lg') + '<b>No courts found around here yet</b><span>Move the map, or add the court you play at — an admin approves it.</span></div>' : '') +
      '<button class="btn btn--ghost btn--block mt" data-act="court-submit">' + ico('plus') + ' Add a court</button>';
  } else if (f === 'shop') {
    const items = activeListings().map(l => ({ l, d: haversineKm(S.myLoc, l.lat != null ? l : vendorOf(l.sellerId)) })).sort((a, b) => (a.d ?? 999) - (b.d ?? 999));
    list = (items.length ? items.slice(0, 30).map(x => listingRow(x.l, x.d)).join('') :
      '<div class="empty-card">' + ico('bag', 'ico--lg') + '<b>No gear for sale yet</b><span>Approved vendors can list rackets, shoes and more.</span></div>') +
      '<div class="btn-row mt"><button class="btn btn--ghost" data-act="nav" data-to="#/shop">Open shop</button><button class="btn btn--dark" data-act="nav" data-to="#/sell">' + ico('tag') + ' Sell gear</button></div>';
  } else {
    list = liveNow.length ? liveNow.map(miniMatchRow).join('') : '<div class="empty-card">' + ico('live', 'ico--lg') + '<b>No live matches right now</b><span>Start one from the Live tab and friends can follow every point.</span></div>';
  }

  // v8.3: while looking at a searched place, the list comes first (no greeting or shortcuts)
  if (DISC.place) return '<div class="seg seg--sm">' +
      [['courts', 'Courts'], ['players', 'Players']].map(([v, l]) => '<button class="seg__b ' + (f === v ? 'is-on' : '') + '" data-act="disc-filter" data-v="' + v + '">' + l + '</button>').join('') +
    '</div><div class="list">' + (f === 'players' ? list : (typeof courtsListHTML === 'function' ? courtsListHTML() : list)) + '</div>';
  const locBanner = !S.myLoc ? '<button class="loc-banner" data-act="map-locate">' + ico('locate') + '<span><b>' + (S.locDenied ? 'Location is off' : 'Show players near you') + '</b>' +
      (S.locDenied ? 'Allow location for this site in your browser settings, then tap here.' : 'Tap to use your location for distances and nearby courts.') + '</span></button>' : '';
  return locBanner + '<div class="panel__head">' +
      '<div class="hello"><div class="hello__t">' + greeting() + ', ' + esc(firstName(S.me)) + '</div>' +
      '<div class="hello__s">' + (S.available ? '<span class="dot dot--on"></span>You\'re visible to nearby players' : '<span class="dot"></span>You\'re offline — go available to get requests') + '</div></div>' +
      '<button class="icon-btn icon-btn--flat bell-btn" data-act="nav" data-to="#/alerts" aria-label="Notifications">' + ico('bell') + (typeof unreadNotifs === 'function' && unreadNotifs() ? '<span class="nbadge">' + Math.min(9, unreadNotifs()) + '</span>' : '') + '</button>' +
    '</div>' + (typeof rallyTileHTML === 'function' && typeof rallyOpenToAll === 'function' && rallyOpenToAll() ? rallyTileHTML() : '') +
    '<button class="where" data-act="find-partner"><span class="where__ico">' + ico('search') + '</span><span class="where__t">Find a hitting partner</span><span class="where__now">' + ico('bolt', 'ico--xs') + ' Now</span></button>' +
    '<div class="quick">' +
      '<button class="quick__b" data-act="toggle-available"><span class="quick__i ' + (S.available ? 'is-on' : '') + '">' + ico('power') + '</span>' + (S.available ? 'Go offline' : 'Go available') + '</button>' +
      '<button class="quick__b" data-act="nav" data-to="#/live"><span class="quick__i">' + ico('live') + '</span>Live' + (liveNow.length ? ' · ' + liveNow.length : '') + '</button>' +
      '<button class="quick__b" data-act="start-match"><span class="quick__i">' + ico('trophy') + '</span>Score a match</button>' +
      '<button class="quick__b" data-act="disc-filter" data-v="shop"><span class="quick__i">' + ico('bag') + '</span>Shop</button>' +
    '</div>' +
    clubChipHTML() +
    (best ? '<button class="ai-chip" data-act="disc-select" data-type="player" data-id="' + best.p.uid + '">' + ico('bolt', 'ico--xs') + ' <b>' + best.s + '% match</b> · ' + esc(best.p.name) + (isAvailable(best.p.uid) ? ' is available' : '') + '</button>' : '') +
    '<div class="seg seg--sm">' +
      [['players', 'Players'], ['courts', 'Courts'], ['shop', 'Shop'], ['live', 'Live']].map(([v, l]) => '<button class="seg__b ' + (f === v ? 'is-on' : '') + '" data-act="disc-filter" data-v="' + v + '">' + l + '</button>').join('') +
    '</div>' +
    '<div class="list">' + list + '</div>';
}
function clubChipHTML() {
  const mine = communitiesOf(S.me.uid);
  if (!mine.length) return '';
  const c = mine.map(x => ({ x, n: nextSlot(x) })).sort((a, b) => (a.n ? a.n.inMin : 1e9) - (b.n ? b.n.inMin : 1e9))[0].x;
  const online = (c.memberIds || []).filter(u => u !== S.me.uid && isAvailable(u)).length;
  return '<button class="club-chip" data-act="nav" data-to="#/club/' + c.id + '">' + commLogoHTML(c, 'xs') + '<span class="grow"><b>' + esc(c.name) + '</b><small>' +
    (nextSlotText(c) ? 'Next: ' + esc(nextSlotText(c)) : (c.memberIds || []).length + ' members') + (online ? ' · ' + online + ' available now' : '') + '</small></span>' + ico('chev') + '</button>';
}
function playerRow(p, d, avail) {
  const ms = matchScore(S.me, p);
  return '<div class="row" data-act="disc-select" data-type="player" data-id="' + p.uid + '">' +
    avatarHTML(p, 'sm') +
    '<div class="row__main"><div class="row__t">' + esc(p.name) + '<span class="lvl">' + esc(p.level) + '</span></div>' +
    '<div class="row__s">' + (avail ? '<span class="dot dot--on"></span>Available' + (d != null ? ' · ' + fmtKm(d) + (typeof placeSuffix === 'function' ? placeSuffix() : '') : '') : esc(p.city || p.region || '')) + ' · ' + ms + '% match</div></div>' +
    '<button class="btn btn--sm ' + (avail ? 'btn--primary' : 'btn--ghost') + '" data-act="invite" data-id="' + p.uid + '">Invite</button>' +
  '</div>';
}
function courtRow(c, d) {
  const near = Array.from(S.presence.entries()).filter(([uid, p]) => uid !== S.me.uid && presenceFresh(p) && haversineKm(p, c) != null && haversineKm(p, c) < 3).length;
  return '<div class="row" data-act="disc-select" data-type="court" data-id="' + c.id + '">' +
    '<div class="sq">' + ico('ball') + '</div>' +
    '<div class="row__main"><div class="row__t">' + esc(c.name) + (c.status === 'pending' ? '<span class="badge badge--amber">Pending</span>' : '') + (c.duke ? '<span class="badge">DUKETENNIS</span>' : '') + (c.verified ? '<span class="badge badge--green">' + ico('check', 'ico--xs') + ' Verified club</span>' : '') + (c.osm || isUnverifiedCourt(c) ? '<span class="badge badge--amber">Unverified</span>' : '') + '</div>' +
    '<div class="row__s">' + (typeof courtStarsInline === 'function' ? courtStarsInline(c) : '') + esc(c.surface || 'Court') + (c.cover && c.cover !== 'Open air' ? ' · ' + esc(c.cover) : '') + (d != null ? ' · ' + fmtKm(d) + (typeof placeSuffix === 'function' ? placeSuffix() : '') : '') + (near ? ' · <span class="dot dot--on"></span>' + near + ' nearby' : '') + '</div></div>' +
    ico('chev', 'muted') + '</div>';
}
function listingRow(l, d) {
  const v = vendorOf(l.sellerId) || {};
  return '<div class="row" data-act="nav" data-to="#/item/' + l.id + '">' +
    '<div class="thumb">' + (l.thumb ? '<img src="' + esc(l.thumb) + '" alt="" loading="lazy">' : ico('bag')) + '</div>' +
    '<div class="row__main"><div class="row__t">' + esc(l.title) + (l.status === 'reserved' ? '<span class="badge badge--amber">Reserved</span>' : '') + '</div>' +
    '<div class="row__s">' + esc(condLabel(l)) + (listingSpecs(l) ? ' · ' + esc(listingSpecs(l)) : '') + ' · ' + esc(v.businessName || 'Vendor') + (d != null ? ' · ' + fmtKm(d) : '') + '</div></div>' +
    '<b class="price">' + money(l.price) + '</b></div>';
}
function miniMatchRow(m) {
  const s = scoreFromDoc(m);
  const a = playerById(m.p1) || { name: m.p1Name }, b = playerById(m.p2) || { name: m.p2Name };
  return '<div class="row" data-act="nav" data-to="#/match/' + m.id + '">' +
    '<div class="sq sq--live">' + ico('live') + '</div>' +
    '<div class="row__main"><div class="row__t">' + esc(firstName(a)) + ' vs ' + esc(firstName(b)) + '</div>' +
    '<div class="row__s"><span class="live-tag">LIVE</span> ' + scoreLine(m) + ' · ' + pointLabel(s, 0) + '-' + pointLabel(s, 1) + (m.courtName ? ' · ' + esc(m.courtName) : '') + '</div></div>' +
    ico('chev', 'muted') + '</div>';
}

function selectedCard() {
  const sel = DISC.selected;
  if (sel.type === 'player') {
    const p = playerById(sel.id);
    if (!p) { DISC.selected = null; return homePanel(); }
    const st = statsOf(p.uid), d = distanceTo(p.uid);
    return '<div class="sel">' +
      '<button class="icon-btn icon-btn--flat sel__x" data-act="disc-clear" aria-label="Close">' + ico('close') + '</button>' +
      '<div class="sel__hero">' + avatarHTML(p, 'xl') +
        '<div class="grow"><div class="sel__name">' + esc(p.name) + '</div>' +
        '<div class="muted small">' + (isAvailable(p.uid) ? '<span class="dot dot--on"></span>Available now' : 'Offline') + (d != null ? ' · ' + fmtKm(d) : '') + ' · ' + esc(p.city || '') + '</div>' +
        '<div class="badges"><span class="badge badge--green">' + lvlTag() + ' ' + esc(p.level) + '</span><span class="badge">' + matchScore(S.me, p) + '% match</span>' + (p.isNational ? '<span class="badge badge--dark">National</span>' : '') + '</div></div></div>' +
      '<div class="mini-stats"><div><b>' + ratingOf(p.uid) + '</b><span>Rating</span></div><div><b>' + st.wins + '-' + st.losses + '</b><span>W-L</span></div><div><b>' + esc(p.surface) + '</b><span>Surface</span></div><div><b>' + esc(p.hand[0]) + 'H</b><span>Hand</span></div></div>' +
      (p.bio ? '<p class="bio">' + esc(p.bio) + '</p>' : '') +
      '<button class="btn btn--dark btn--block btn--lg" data-act="invite" data-id="' + p.uid + '">' + ico('send') + ' Invite to play</button>' +
      '<div class="btn-row mt-s"><button class="btn btn--ghost" data-act="message" data-id="' + p.uid + '">' + ico('chat') + ' Message</button><button class="btn btn--ghost" data-act="nav" data-to="#/player/' + p.uid + '">Profile</button></div>' +
    '</div>';
  }
  if (sel.type === 'vendor') {
    const v = vendorOf(sel.id), owner = playerById(sel.id) || { uid: sel.id, name: 'Vendor' };
    if (!v) { DISC.selected = null; return homePanel(); }
    const items = activeListings().filter(l => l.sellerId === sel.id);
    return '<div class="sel">' +
      '<button class="icon-btn icon-btn--flat sel__x" data-act="disc-clear" aria-label="Close">' + ico('close') + '</button>' +
      '<div class="sel__hero"><div class="sq sq--lg sq--shop">' + ico('store') + '</div><div class="grow"><div class="sel__name">' + esc(v.businessName) + '</div>' +
      '<div class="muted small">' + esc(v.address || '') + (haversineKm(S.myLoc, v) != null ? ' · ' + fmtKm(haversineKm(S.myLoc, v)) : '') + '</div>' +
      '<div class="badges"><span class="badge badge--green">' + ico('check', 'ico--xs') + ' Verified vendor</span><span class="badge">' + items.length + ' item' + (items.length === 1 ? '' : 's') + '</span></div></div></div>' +
      (items.length ? items.slice(0, 6).map(l => listingRow(l, null)).join('') : '<p class="muted small">No items listed right now.</p>') +
      '<button class="btn btn--dark btn--block btn--lg mt" data-act="nav" data-to="#/seller/' + sel.id + '">' + ico('bag') + ' View shop</button>' +
      '<div class="btn-row mt-s"><button class="btn btn--ghost" data-act="message" data-id="' + sel.id + '">' + ico('chat') + ' Message ' + esc(firstName(owner)) + '</button>' +
      '<a class="btn btn--ghost" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=' + v.lat + ',' + v.lng + '">' + ico('nav') + ' Directions</a></div>' +
    '</div>';
  }
  const c = courtById(sel.id);
  if (!c) { DISC.selected = null; return homePanel(); }
  if (typeof loadCourtReviews === 'function') loadCourtReviews(c.id);
  const rs = typeof ratingSummary === 'function' && !c.osm ? ratingSummary(c.id) : null;
  const d = haversineKm(S.myLoc, c);
  const near = Array.from(S.players.values()).filter(p => p.uid !== S.me.uid && isAvailable(p.uid) && haversineKm(playerLoc(p.uid), c) != null && haversineKm(playerLoc(p.uid), c) < 3);
  return '<div class="sel">' +
    '<button class="icon-btn icon-btn--flat sel__x" data-act="disc-clear" aria-label="Close">' + ico('close') + '</button>' +
    (c.thumb ? '<div class="sel__photo" data-act="nav" data-to="#/court/' + c.id + '"><img src="' + esc(c.thumb) + '" alt=""></div>' : '') +
    '<div class="sel__hero"><div class="sq sq--lg">' + ico('ball') + '</div><div class="grow"><div class="sel__name">' + esc(c.name) + '</div>' +
    (rs ? '<div class="sel__rating">' + starsHTML(rs.avg, 'stars--sm') + ' <b>' + rs.avg.toFixed(1) + '</b> <span class="muted small">(' + rs.n + ')</span></div>' : '') +
    '<div class="muted small">' + esc(c.address || '') + (d != null ? ' · ' + fmtKm(d) : '') + '</div>' +
    '<div class="badges">' + (c.surface ? '<span class="badge">' + esc(c.surface) + '</span>' : '') + (c.courtCount ? '<span class="badge">' + c.courtCount + ' courts</span>' : '') + courtStatusBadge(c) + '</div>' + (priceFromText(c) ? '<div class="sel__price">' + priceFromText(c) + '</div>' : '') + '</div></div>' +
    courtContactHTML(c) +
    courtCoachesHTML(c) +
    (typeof hittersAtCourt === 'function' && !c.osm && hittersAtCourt(c.id).length ? '<button class="sel__hitters" data-act="nav" data-to="#/court/' + c.id + '">' + ico('ball') + '<span class="grow"><b>' + hittersAtCourt(c.id).length + ' hitter' + (hittersAtCourt(c.id).length > 1 ? 's' : '') + ' at this court</b><small>From ' + rateText(hittersAtCourt(c.id).slice().sort((a, b) => a.rate - b.rate)[0]) + '</small></span>' + ico('chev') + '</button>' : '') +
    (near.length ? '<div class="sec">Available near this court <small>' + near.length + '</small></div>' + near.map(p => playerRow(p, distanceTo(p.uid), true)).join('') : '<p class="muted small mt">No one is available near this court right now.</p>') +
    '<button class="btn btn--dark btn--block btn--lg mt" data-act="find-partner" data-court="' + c.id + '">' + ico('search') + ' Find a partner here</button>' +
    '<div class="btn-row mt-s"><a class="btn btn--ghost" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=' + c.lat + ',' + c.lng + '">' + ico('nav') + ' Directions</a>' +
    (c.osm ? '<button class="btn btn--ghost" data-act="court-from-osm" data-id="' + c.id + '">' + ico('plus') + ' Add to RUBIX</button>' : '<button class="btn btn--ghost" data-act="nav" data-to="#/court/' + c.id + '">Hours, prices &amp; photos</button>') + '</div>' +
    (c.osm ? '<p class="muted small mt-s">This court comes from OpenStreetMap and hasn\'t been checked by RUBIX yet.</p>' : '') +
  '</div>';
}

function searchingCard(r) {
  const target = r.toId ? playerById(r.toId) : null;
  const minsLeft = Math.max(0, Math.round((toMs(r.expiresAt) - nowMs()) / 60000));
  const n = target ? 1 : reachableCount(r);
  return '<div class="flow">' +
    '<div class="flow__anim"><span></span><span></span>' + (target ? avatarHTML(target, 'md') : '<div class="flow__ball">' + ico('ball') + '</div>') + '</div>' +
    '<div class="flow__t">' + (target ? 'Waiting for ' + esc(firstName(target)) + '…' : 'Finding your partner…') + '</div>' +
    '<div class="flow__s">' + (target ? 'Your invite was delivered. We\'ll let you know the moment they respond.' :
      n ? 'Your request is live for <b>' + n + '</b> available player' + (n > 1 ? 's' : '') + ' nearby.' : 'No one is available nearby yet — your request stays open and reaches players as they come online.') + '</div>' +
    '<div class="flow__chips"><span class="badge">' + esc(r.type) + '</span><span class="badge">' + esc(WHEN_LABEL[r.when] || '') + '</span>' +
      (r.levelMin != null ? '<span class="badge">' + lvlTag() + ' ' + r.levelMin.toFixed(1) + '–' + r.levelMax.toFixed(1) + '</span>' : '') +
      (r.courtName ? '<span class="badge">' + esc(r.courtName) + '</span>' : '') + '<span class="badge badge--soft">' + (minsLeft > 90 ? 'Open' : minsLeft + ' min left') + '</span></div>' +
    '<button class="btn btn--ghost btn--block btn--lg" data-act="req-cancel" data-id="' + r.id + '">Cancel request</button>' +
  '</div>';
}
function matchedCard(r) {
  const partnerId = r.toId || r.acceptedBy;
  const p = playerById(r.acceptedBy || partnerId) || { uid: partnerId, name: 'Your partner' };
  const d = distanceTo(p.uid);
  return '<div class="flow flow--matched">' +
    '<div class="flow__ok">' + ico('check') + '</div>' +
    '<div class="flow__t">You\'re matched!</div>' +
    '<div class="flow__s">' + esc(p.name) + ' accepted your ' + esc((r.type || '').toLowerCase()) + ' request.</div>' +
    '<div class="matched-card">' + avatarHTML(p, 'lg') + '<div class="grow"><b>' + esc(p.name) + '</b><div class="muted small">' + lvlTag() + ' ' + esc(p.level || '—') + (d != null ? ' · ' + fmtKm(d) : '') + (r.courtName ? ' · ' + esc(r.courtName) : '') + '</div></div></div>' +
    '<button class="btn btn--dark btn--block btn--lg" data-act="message" data-id="' + p.uid + '">' + ico('chat') + ' Message ' + esc(firstName(p)) + '</button>' +
    '<button class="btn btn--primary btn--block btn--lg mt-s" data-act="meet-open" data-req="' + r.id + '" data-with="' + p.uid + '" data-court="' + esc(r.courtId || '') + '" data-courtname="' + esc(r.courtName || '') + '">' + ico('nav') + ' Live route to ' + esc(firstName(p)) + '</button>' +
    '<div class="btn-row mt-s"><button class="btn btn--ghost" data-act="start-match" data-opp="' + p.uid + '" data-court="' + (r.courtId || '') + '">' + ico('live') + ' Score live</button>' +
    '<button class="btn btn--ghost" data-act="match-dismiss" data-id="' + r.id + '">Done</button></div>' +
  '</div>';
}

/* ---------------- court booking contact + coaches ---------------- */
function contactButtons(k, courtName) {
  const me = S.me && S.me.uid;
  const wa = waLink(k.phone, 'Hello ' + (k.name || '') + ', I found ' + (courtName || 'your court') + ' on ' + (typeof SPORTS !== 'undefined' && SPORTS[curSport()] ? SPORTS[curSport()].brand : 'RUBIX TENNIS') + ' and would like to book a court.');
  return '<div class="contact-btns">' +
    (k.uid && k.uid !== me ? '<button class="btn btn--dark btn--sm" data-act="message" data-id="' + esc(k.uid) + '">' + ico('chat') + ' Message</button>' : '') +
    (k.phone ? '<a class="btn btn--ghost btn--sm" href="tel:' + esc(String(k.phone).replace(/\s+/g, '')) + '">Call</a>' : '') +
    (wa ? '<a class="btn btn--ghost btn--sm" target="_blank" rel="noopener" href="' + esc(wa) + '">WhatsApp</a>' : '') +
    (k.email ? '<a class="btn btn--ghost btn--sm" href="mailto:' + esc(k.email) + '?subject=' + encodeURIComponent('Court booking · ' + (courtName || '')) + '">Email</a>' : '') +
  '</div>';
}
function courtContactHTML(c) {
  if (!c || c.osm) return '<div class="contact-card contact-card--muted">' + ico('info') + '<span>Unverified court — no booking contact yet. Add it to RUBIX and an admin can set one.</span></div>';
  let list = [];
  if (c.duke) list = S.dukeCoaches.map(k => ({ ...k, role: 'DUKETENNIS coach' }));
  else if (c.managerId || c.contactPhone || c.contactName) {
    const p = playerById(c.managerId) || {};
    list = [{ uid: c.managerId || '', name: p.name || c.contactName || 'Court manager', photo: p.photo || '', phone: c.contactPhone || '', role: c.contactRole || 'Court manager' }];
  }
  const head = '<div class="sec">Book this court</div>';
  if (!list.length) return head + '<div class="contact-card contact-card--muted">' + ico('info') + '<span>No booking contact set for this court yet.' + (S.isAdmin ? ' Open Details → Edit court to add one.' : '') + '</span></div>';
  return head + list.map(k => '<div class="contact-card">' +
      '<div class="row-flex">' + avatarHTML({ uid: k.uid || k.name, name: k.name, photo: k.photo }, 'sm') +
        '<div class="grow"><b>' + esc(k.name) + '</b><div class="muted small">' + esc(k.role) + (k.phone ? ' · ' + esc(k.phone) : '') + '</div></div></div>' +
      (c.bookingNote ? '<p class="muted small mt-s">' + esc(c.bookingNote) + '</p>' : '') +
      contactButtons(k, c.name) +
    '</div>').join('') +
    (c.duke && DUKETENNIS_URL ? '<a class="btn btn--primary btn--block mt-s" target="_blank" rel="noopener" href="' + esc(DUKETENNIS_URL) + '">' + ico('calendar') + ' Book on DUKETENNIS</a>' : '');
}
function coachRow(x) {
  const p = x.p, c = x.c, on = isAvailable(p.uid);
  return '<div class="row" data-act="nav" data-to="#/player/' + p.uid + '">' +
    '<div class="av-wrap">' + avatarHTML(p, 'sm') + (on ? '<span class="av-online"></span>' : '') + '</div>' +
    '<div class="row__main"><div class="row__t">' + esc(p.name) + '<span class="badge badge--green">Coach</span></div>' +
    '<div class="row__s">' + (on ? '<span class="dot dot--on"></span>Online' : '<span class="dot"></span>Offline') + (c.rate ? ' · ' + money(c.rate) + '/hr' : '') + (c.levels ? ' · ' + esc(c.levels) : '') + '</div></div>' +
    (p.uid !== S.me.uid ? '<button class="btn btn--sm btn--ghost" data-act="message" data-id="' + p.uid + '">' + ico('chat') + '</button><button class="btn btn--sm ' + (on ? 'btn--primary' : 'btn--ghost') + '" data-act="invite" data-id="' + p.uid + '">Pair</button>' : '') +
  '</div>';
}
function courtCoachesHTML(c) {
  if (!c || c.osm) return '';
  const list = coachesForCourt(c.id);
  if (!list.length) return '';
  return '<div class="sec">Coaches at this court <small>' + list.length + '</small></div>' + list.map(coachRow).join('');
}
function coachesSectionHTML() {
  const list = Array.from(S.coaches.values()).filter(c => c.status === 'approved' && c.uid !== S.me.uid && !isBlocked(c.uid))
    .map(c => ({ c, p: playerById(c.uid) || { uid: c.uid, name: c.name || 'Coach' } }))
    .sort((a, b) => (isAvailable(b.p.uid) ? 1 : 0) - (isAvailable(a.p.uid) ? 1 : 0)).slice(0, 12);
  return list.length ? '<div class="sec">Coaches <small>' + list.length + '</small></div>' + list.map(coachRow).join('') : '';
}

/* ---------------- bottom-sheet drag (phones) ---------------- */
function setSheet(state) {
  DISC.sheet = state;
  const d = $('.discover');
  if (d) { d.classList.remove('sheet-peek', 'sheet-half', 'sheet-full'); d.classList.add('sheet-' + state); }
  const hint = $('#panelHint'); if (hint) hint.textContent = state === 'peek' ? 'Tap to open' : 'Tap to close';
  const panel = $('#panel'); if (panel) panel.style.height = '';
  const body = $('#panelBody'); if (body && state === 'peek') body.scrollTop = 0; // tucked down always shows the top
  setTimeout(() => DISC.map && DISC.map.invalidateSize(), 320);
}
/* Panel heights in pixels, worked out once from the screen. Android's address bar showing and hiding
   changes the screen height all the time; reacting to that made the panel jump and flicker. */
function sizeSheet() {
  const d = $('.discover'); if (!d) return;
  const h = window.innerHeight, land = window.innerWidth > h;
  if (DISC.baseH && Math.abs(h - DISC.baseH) < 140 && DISC.land === land) return; // just the address bar: ignore
  DISC.baseH = h; DISC.land = land;
  d.style.setProperty('--sh-half', Math.round(h * (land ? 0.62 : 0.52)) + 'px');
  d.style.setProperty('--sh-full', Math.round(h - 70) + 'px');
}
function initSheetDrag() {
  const grab = $('#panelGrab'), panel = $('#panel');
  if (!grab || !panel) return;
  let startY = 0, startH = 0, dragging = false;
  const down = (e) => {
    if (matchMedia('(min-width: 900px)').matches) return;
    dragging = true; startY = e.clientY; startH = panel.getBoundingClientRect().height;
    panel.classList.add('is-dragging'); grab.setPointerCapture(e.pointerId);
  };
  const move = (e) => {
    if (!dragging) return;
    const h = Math.max(120, Math.min(window.innerHeight - 70, startH + (startY - e.clientY)));
    panel.style.height = h + 'px';
  };
  const up = (e) => {
    if (!dragging) return;
    dragging = false; panel.classList.remove('is-dragging');
    const h = panel.getBoundingClientRect().height, vh = window.innerHeight;
    const moved = Math.abs(e.clientY - startY);
    if (moved < 6) { setSheet(DISC.sheet === 'peek' ? 'half' : 'peek'); return; } // tap: up when down, down when up
    setSheet(h < vh * 0.33 ? 'peek' : h < vh * 0.7 ? 'half' : 'full');
  };
  sizeSheet();
  if (!DISC.sizeHooked) { DISC.sizeHooked = true; window.addEventListener('resize', () => sizeSheet()); window.addEventListener('orientationchange', () => { DISC.baseH = 0; setTimeout(sizeSheet, 300); }); }
  // swipe the panel's content too: down at the top tucks it away, up when tucked opens it
  const body = $('#panelBody');
  if (body) {
    let y0 = null, top0 = 0;
    body.addEventListener('touchstart', (e) => { if (e.touches.length !== 1) { y0 = null; return; } y0 = e.touches[0].clientY; top0 = body.scrollTop; }, { passive: true });
    body.addEventListener('touchend', (e) => {
      if (y0 == null || matchMedia('(min-width: 900px)').matches) return;
      const dy = (e.changedTouches[0] || {}).clientY - y0; y0 = null;
      if (dy > 60 && top0 <= 0 && body.scrollTop <= 0) setSheet(DISC.sheet === 'full' ? 'half' : 'peek');
      else if (dy < -50 && DISC.sheet === 'peek') setSheet('half');
    }, { passive: true });
  }
  grab.addEventListener('pointerdown', down);
  grab.addEventListener('pointermove', move);
  grab.addEventListener('pointerup', up);
  grab.addEventListener('pointercancel', up);
}

/* ---------------- actions ---------------- */
Object.assign(window.ACT = window.ACT || {}, {
  'toggle-available': () => setAvailable(!S.available),
  'find-partner': (el) => openRequestForm({ courtId: el.dataset.court || '' }),
  'invite': (el, e) => { e.stopPropagation(); openRequestForm({ toId: el.dataset.id }); },
  'disc-filter': (el) => { DISC.filter = el.dataset.v; DISC.selected = null; if (location.hash !== '#/discover') navigate('#/discover'); else { renderPanel(); refreshMarkers(); } },
  'disc-select': (el) => selectItem(el.dataset.type, el.dataset.id),
  'disc-clear': () => { DISC.selected = null; refreshMarkers(); renderPanel(); },
  'court-from-osm': (el) => { const c = courtById(el.dataset.id); if (c) openCourtSubmit({ name: c.name === 'Tennis court' || c.name === 'Tennis courts' ? '' : c.name, lat: c.lat, lng: c.lng, surface: c.surface, courtCount: c.courtCount }); },
  'map-locate': async () => { const loc = await getLocation(true); if (loc && DISC.map) DISC.map.flyTo([loc.lat, loc.lng], 15, { duration: 0.6 }); },
  'req-cancel': (el) => cancelRequest(el.dataset.id),
  'req-accept': (el) => busy(el, () => acceptRequest(el.dataset.id)),
  'req-decline': (el) => declineRequest(el.dataset.id),
  'req-later': (el) => { DISC.snoozed.add(el.dataset.id); renderIncoming(); toast('Hidden — find it again from the Discover panel'); },
  'match-dismiss': (el) => {
    const r = S.myRequests.find(x => x.id === el.dataset.id);
    dismissMatch(el.dataset.id);
    const other = r && (r.acceptedBy || r.toId);
    const scored = other && S.matches.some(m => inMatch(m, other) && inMatch(m, S.me.uid) && toMs(m.createdAt) >= toMs(r.acceptedAt) - 3600000);
    if (other && !scored && !S.myReviews.get(r.id)) openReview({ kind: 'meet', id: r.id, other });
  }
});
