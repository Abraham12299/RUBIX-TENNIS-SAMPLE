/* ============================================================
   RUBIX TENNIS — meet.js
   Uber-style meet-up after a play request is accepted:
   both players see each other live on the map with a route line,
   distance and travel time. Precise location is shared ONLY between
   the two matched players, ONLY after each one taps "Share", and it
   stops when either player ends the meet-up or after 3 hours.
   ============================================================ */

const MEET_HOURS = 3;
const MEET = { sharingId: null, watchId: null, lastWrite: 0, lastLoc: null, routeCache: {} };
S.meetups = [];

function meetupsStart() {
  if (!S.user) return;
  const uid = S.user.uid;
  S.unsubs.push(col('meetups').where('participants', 'array-contains', uid).onSnapshot(snap => {
    S.meetups = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    // stop my sharing if the meet-up I'm sharing to has ended
    if (MEET.sharingId) { const m = S.meetups.find(x => x.id === MEET.sharingId); if (!m || !meetLive(m)) stopSharing(false); }
    emit('meetups');
  }, err => console.warn('meetups', err)));
}
function meetLive(m) { return m && m.active !== false && toMs(m.expiresAt) > nowMs(); }
function meetPartner(m) { return (m.participants || []).find(p => p !== S.me.uid); }
function activeMeetWith(uid) { return S.meetups.find(m => meetLive(m) && (m.participants || []).includes(uid)) || null; }
function activeMeets() { return S.meetups.filter(meetLive); }

async function ensureMeetup(requestId, otherUid, extra) {
  const ref = col('meetups').doc(requestId);
  const snap = await ref.get().catch(() => null);
  if (snap && snap.exists && meetLive(snap.data())) return requestId;
  const until = nowMs() + MEET_HOURS * 3600000;
  await ref.set({
    participants: [S.me.uid, otherUid].sort(), requestId, active: true, sharing: {}, loc: {},
    courtId: (extra && extra.courtId) || null, courtName: (extra && extra.courtName) || null,
    createdBy: S.me.uid, createdAt: FV.serverTimestamp(), expiresAt: until,
    expireAt: firebase.firestore.Timestamp.fromMillis(until + 86400000)
  });
  return requestId;
}

/* ---------- sharing my precise location (only to this meet-up) ---------- */
function startSharing(meetId) {
  if (!navigator.geolocation) { toast('Location is not available on this device.', 'error'); return; }
  stopSharing(false);
  MEET.sharingId = meetId;
  col('meetups').doc(meetId).update({ ['sharing.' + S.me.uid]: true }).catch(() => {});
  MEET.watchId = navigator.geolocation.watchPosition(pos => {
    const loc = { lat: pos.coords.latitude, lng: pos.coords.longitude, acc: Math.round(pos.coords.accuracy || 0) };
    S.myLoc = { ...loc }; emit('myLoc');
    const moved = MEET.lastLoc ? haversineKm(MEET.lastLoc, loc) : 1;
    if (moved < 0.03 && nowMs() - MEET.lastWrite < 20000) return; // every ~30 m or 20 s
    MEET.lastWrite = nowMs(); MEET.lastLoc = loc;
    col('meetups').doc(meetId).update({ ['loc.' + S.me.uid]: { ...loc, at: nowMs() } }).catch(() => {});
  }, err => { if (err.code === 1) { toast('Location permission was refused.', 'error'); stopSharing(true); } },
  { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 });
  emit('meetups');
}
function stopSharing(write) {
  if (MEET.watchId != null && navigator.geolocation) navigator.geolocation.clearWatch(MEET.watchId);
  const id = MEET.sharingId;
  MEET.watchId = null; MEET.sharingId = null; MEET.lastLoc = null;
  if (write && id) col('meetups').doc(id).update({ ['sharing.' + S.me.uid]: false, ['loc.' + S.me.uid]: FV.delete() }).catch(() => {});
}
window.addEventListener('pagehide', () => { if (MEET.sharingId) stopSharing(true); });

/* ---------- road route (free OpenStreetMap router), straight line as fallback ---------- */
async function fetchRoute(a, b) {
  const key = [a.lat, a.lng, b.lat, b.lng].map(v => v.toFixed(3)).join(',');
  const hit = MEET.routeCache[key];
  if (hit && nowMs() - hit.t < 90000) return hit.r;
  let r = null;
  try {
    const ac = new AbortController(); const t = setTimeout(() => ac.abort(), 8000);
    const res = await fetch('https://router.project-osrm.org/route/v1/driving/' + a.lng + ',' + a.lat + ';' + b.lng + ',' + b.lat + '?overview=full&geometries=geojson', { signal: ac.signal });
    clearTimeout(t);
    const j = await res.json();
    if (j && j.routes && j.routes[0]) r = { pts: j.routes[0].geometry.coordinates.map(c => [c[1], c[0]]), km: j.routes[0].distance / 1000, min: Math.round(j.routes[0].duration / 60), road: true };
  } catch (e) { /* router busy or offline: straight line below */ }
  if (!r) { const km = haversineKm(a, b); r = { pts: [[a.lat, a.lng], [b.lat, b.lng]], km, min: null, road: false }; }
  MEET.routeCache[key] = { t: nowMs(), r };
  return r;
}

/* ---------- meet-up screen ---------- */
function mountMeet(el, params) {
  const id = params.id;
  let m = null, map = null, line = null, mkMe = null, mkThem = null, mkCourt = null, fitted = false, lastRoute = null, routing = false;
  el.innerHTML = '<div class="meet">' +
    '<div id="meetMap" class="map"></div>' +
    '<div class="map-top"><button class="icon-btn" data-act="back" aria-label="Back">' + ico('back') + '</button><div class="grow"></div>' +
      '<button class="icon-btn" id="meetFit" aria-label="Show both">' + ico('locate') + '</button></div>' +
    '<aside class="meet__card" id="meetCard"><div class="loading"><span class="spin"></span></div></aside></div>';
  if (window.L) {
    map = L.map('meetMap', { zoomControl: false, attributionControl: true }).setView([ACCRA.lat, ACCRA.lng], 13);
    addBaseTiles(map);
    setTimeout(() => map && map.invalidateSize(), 250);
  }
  $('#meetFit').onclick = () => { fitted = false; paintMap(); };

  const pin = (p, cls) => L.divIcon({ className: 'mk', html: '<div class="mpin mpin--player ' + (cls || '') + '">' + avatarHTML(p, 'pin') + '</div>', iconSize: [46, 46], iconAnchor: [23, 23] });
  async function paintMap() {
    if (!map || !m) return;
    const them = meetPartner(m);
    const myLoc = (m.loc || {})[S.me.uid] || (MEET.sharingId === id ? S.myLoc : null) || S.myLoc;
    const theirLoc = (m.sharing || {})[them] ? (m.loc || {})[them] : null;
    const court = m.courtId ? courtById(m.courtId) : null;
    if (myLoc) { if (!mkMe) mkMe = L.marker([myLoc.lat, myLoc.lng], { icon: L.divIcon({ className: 'mk', html: '<div class="me-dot is-on"></div>', iconSize: [22, 22], iconAnchor: [11, 11] }), zIndexOffset: 900 }).addTo(map); else mkMe.setLatLng([myLoc.lat, myLoc.lng]); }
    if (theirLoc) { const p = playerById(them) || { uid: them, name: 'Partner' }; if (!mkThem) mkThem = L.marker([theirLoc.lat, theirLoc.lng], { icon: pin(p, 'is-sel'), zIndexOffset: 1000 }).addTo(map); else mkThem.setLatLng([theirLoc.lat, theirLoc.lng]); }
    else if (mkThem) { mkThem.remove(); mkThem = null; }
    if (court && court.lat != null && !mkCourt) mkCourt = L.marker([court.lat, court.lng], { icon: L.divIcon({ className: 'mk', html: '<div class="mpin mpin--court">' + ico('ball') + '</div>', iconSize: [34, 34], iconAnchor: [17, 17] }) }).addTo(map);
    const target = theirLoc || (court && court.lat != null ? court : null);
    if (myLoc && target && !routing) {
      routing = true;
      lastRoute = await fetchRoute(myLoc, target);
      routing = false;
      if (!map) return;
      if (line) line.setLatLngs(lastRoute.pts);
      else line = L.polyline(lastRoute.pts, { color: '#0A1220', weight: 6, opacity: 0.9, lineCap: 'round', dashArray: lastRoute.road ? null : '2 10' }).addTo(map);
      line.setStyle({ dashArray: lastRoute.road ? null : '2 10', color: currentTheme() === 'dark' ? '#D8FF3D' : '#0A1220' });
    } else if (!target && line) { line.remove(); line = null; lastRoute = null; }
    if (!fitted) {
      const pts = [myLoc, target].filter(Boolean).map(p => [p.lat, p.lng]);
      if (pts.length === 2) { map.fitBounds(L.latLngBounds(pts).pad(0.35), { paddingBottomRight: [0, 220] }); fitted = true; }
      else if (pts.length === 1) { map.setView(pts[0], 15); }
    }
    paintCard();
  }
  function paintCard() {
    const card = $('#meetCard'); if (!card) return;
    if (!m) { card.innerHTML = emptyCard('pin', 'Meet-up not found', 'It may have ended.', '<button class="btn btn--dark btn--sm" data-act="nav" data-to="#/discover">Back to map</button>'); return; }
    const them = meetPartner(m), p = playerById(them) || { uid: them, name: 'Your partner' };
    const live = meetLive(m), iShare = MEET.sharingId === id, theyShare = !!(m.sharing || {})[them] && !!(m.loc || {})[them];
    const at = theyShare ? m.loc[them].at : 0;
    const court = m.courtId ? courtById(m.courtId) : null;
    const dest = theyShare ? m.loc[them] : court && court.lat != null ? court : null;
    const info = lastRoute ? (lastRoute.min != null ? '<b>' + lastRoute.min + ' min</b> drive · ' : '') + (lastRoute.km < 1 ? Math.round(lastRoute.km * 1000) + ' m' : lastRoute.km.toFixed(1) + ' km') + (lastRoute.road ? '' : ' (straight line)') : '';
    if (!live) {
      card.innerHTML = '<div class="meet__head">' + avatarHTML(p, 'md') + '<div class="grow"><b>' + esc(p.name) + '</b><div class="muted small">This meet-up has ended · location sharing is off</div></div></div>' +
        '<div class="btn-row mt-s"><button class="btn btn--ghost" data-act="message" data-id="' + them + '">' + ico('chat') + ' Message</button><button class="btn btn--dark" data-act="nav" data-to="#/discover">Done</button></div>';
      return;
    }
    card.innerHTML =
      '<div class="meet__head">' + avatarHTML(p, 'md') + '<div class="grow"><b>Meet ' + esc(firstName(p)) + '</b>' +
        '<div class="muted small">' + (theyShare ? '<span class="dot dot--on"></span>Sharing live · updated ' + timeAgo(at) : 'Waiting for ' + esc(firstName(p)) + ' to share their location') + (m.courtName ? ' · ' + esc(m.courtName) : '') + '</div></div>' +
        '<button class="icon-btn" data-act="message" data-id="' + them + '" aria-label="Message">' + ico('chat') + '</button></div>' +
      (info ? '<div class="meet__eta">' + ico('nav', 'ico--xs') + ' ' + info + '</div>' : '') +
      '<div class="btn-row mt-s">' +
        (iShare ? '<button class="btn btn--ghost" data-act="meet-unshare" data-id="' + id + '">' + ico('locate') + ' Stop sharing</button>'
                : '<button class="btn btn--primary" data-act="meet-share" data-id="' + id + '">' + ico('locate') + ' Share my live location</button>') +
        (dest ? '<a class="btn btn--dark" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=' + dest.lat + ',' + dest.lng + '">' + ico('nav') + ' Navigate</a>' : '') +
      '</div>' +
      '<p class="muted small mt-s">' + ico('shield', 'ico--xs') + ' Your exact location is shown only to ' + esc(firstName(p)) + ', only while you share, and stops when the meet-up ends (in ' + Math.max(1, Math.round((toMs(m.expiresAt) - nowMs()) / 60000)) + ' min) or you tap stop.</p>' +
      '<button class="link danger-link mt-s" data-act="meet-end" data-id="' + id + '">End meet-up for both of us</button>';
  }
  const unsub = col('meetups').doc(id).onSnapshot(s => { m = s.exists ? { id: s.id, ...s.data() } : null; paintMap(); }, () => { m = null; paintCard(); });
  const off = onData(k => { if (k === 'myLoc' || k === 'players' || k === 'meetups' || k === 'tick') paintMap(); });
  return () => { unsub(); off(); if (map) { map.remove(); map = null; } };
}

Object.assign(ACT, {
  'meet-open': (el) => busy(el, async () => {
    try { const id = await ensureMeetup(el.dataset.req, el.dataset.with, { courtId: el.dataset.court || null, courtName: el.dataset.courtname || null }); navigate('#/meet/' + id); }
    catch (e) { toast(friendlyError(e), 'error'); }
  }),
  'meet-share': (el) => {
    if (!navigator.geolocation) return toast('Location is not available on this device.', 'error');
    startSharing(el.dataset.id); toast('Sharing your live location with your partner', 'ok');
  },
  'meet-unshare': (el) => { stopSharing(true); toast('Location sharing stopped'); emit('meetups'); },
  'meet-end': async (el) => {
    if (!(await confirmSheet('End this meet-up?', 'Live location sharing stops for both players.', 'End meet-up', true))) return;
    stopSharing(false);
    try { await col('meetups').doc(el.dataset.id).update({ active: false, sharing: {}, loc: {}, endedBy: S.me.uid, endedAt: FV.serverTimestamp() }); toast('Meet-up ended'); }
    catch (e) { toast(friendlyError(e), 'error'); }
  }
});
