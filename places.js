/* RUBIX v8.3 — search a place on the map and see the courts around it.
   "Legon", "Tema", "Madina"… The map flies there, and courts and free players are
   sorted by distance from that place, grouped into distance bands.
   Common Ghana areas work instantly (offline list below, approximate centres);
   anything else is looked up on OpenStreetMap when you press Search.
   Everything stays inside the sport you are in: allCourts(), OSM courts and players
   are already per sport. */

const GH_PLACES = [
  ['Legon', 5.6508, -0.1870, 'University of Ghana'], ['East Legon', 5.6370, -0.1600], ['Madina', 5.6800, -0.1660, 'Medina'],
  ['Adenta', 5.7090, -0.1550], ['Osu', 5.5560, -0.1820], ['Labone', 5.5650, -0.1720], ['Cantonments', 5.5780, -0.1720],
  ['Airport Residential', 5.6050, -0.1800, 'Airport'], ['Dzorwulu', 5.6050, -0.2000], ['Spintex', 5.6350, -0.1150],
  ['Sakumono', 5.6180, -0.0750], ['Teshie', 5.5830, -0.1070], ['Nungua', 5.6000, -0.0770], ['Tema', 5.6698, -0.0166],
  ['Achimota', 5.6200, -0.2300], ['Kaneshie', 5.5650, -0.2350], ['Dansoman', 5.5500, -0.2650], ['Accra Central', 5.5502, -0.2174, 'Accra'],
  ['Dome', 5.6500, -0.2350], ['Haatso', 5.6700, -0.2000], ['Kasoa', 5.5340, -0.4240], ['Koforidua', 6.0940, -0.2590],
  ['Kumasi', 6.6885, -1.6244], ['Takoradi', 4.8980, -1.7600], ['Cape Coast', 5.1053, -1.2466], ['Ho', 6.6008, 0.4713],
  ['Tamale', 9.4008, -0.8393], ['Sunyani', 7.3349, -2.3123]
].map(([name, lat, lng, alias]) => ({ name, lat, lng, alias: alias || '' }));

Object.assign(ICONS, { home: '<path d="M4 11 12 4l8 7"/><path d="M6 9.5V20h12V9.5"/><path d="M10 20v-5h4v5"/>' });
const PLACES = { recentKey: 'rubix-places-recent', savedKey: 'rubix-places-saved', cf: new Set(), osmBusy: false };
function lsGet(k, d) { try { return JSON.parse(localStorage.getItem(k) || '') || d; } catch (e) { return d; } }
function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
function placeRecent() { return lsGet(PLACES.recentKey, []); }
function placeSaved() { return lsGet(PLACES.savedKey, {}); }
function placeRef() { return DISC.place || null; }
function placeSuffix() { return DISC.place ? ' from ' + esc(DISC.place.name) : ''; }
const SAVED_SLOTS = [['home', 'Home', 'home'], ['work', 'Work', 'store'], ['campus', 'Campus', 'users']];

/* ---------- the search bar on the map ---------- */
function placeBarHTML() {
  const p = DISC.place;
  return '<div class="map-search' + (p ? ' is-on' : '') + '">' +
    '<button type="button" class="map-search__b" data-act="place-search">' + ico('search') +
      '<span class="map-search__t">' + (p ? esc(p.name) : 'Search a place · Legon, Tema, Madina…') + '</span></button>' +
    (p ? '<button type="button" class="map-search__x" data-act="place-clear" aria-label="Back to near me">' + ico('close') + '</button>' : '') +
  '</div>';
}
function paintPlaceBar() { const b = $('.map-search'); if (b) b.outerHTML = placeBarHTML(); }

/* ---------- going to a place ---------- */
function goToPlace(pl) {
  if (!pl || pl.lat == null) return;
  DISC.place = { name: String(pl.name).slice(0, 40), lat: +pl.lat, lng: +pl.lng };
  const rec = placeRecent().filter(x => x.name.toLowerCase() !== DISC.place.name.toLowerCase());
  rec.unshift(DISC.place); lsSet(PLACES.recentKey, rec.slice(0, 6));
  DISC.filter = 'courts'; DISC.selected = null;
  if (DISC.map) { DISC.map.flyTo([DISC.place.lat, DISC.place.lng], 14, { duration: .8 }); paintPlacePin(); }
  paintPlaceBar(); renderPanel();
  if (typeof setSheet === 'function') setSheet('half');
}
function clearPlace() {
  DISC.place = null;
  if (DISC.placeMarker) { try { DISC.placeMarker.remove(); } catch (e) {} DISC.placeMarker = null; }
  paintPlaceBar(); renderPanel();
  if (DISC.map && S.myLoc) DISC.map.flyTo([S.myLoc.lat, S.myLoc.lng], 14, { duration: .6 });
}
function paintPlacePin() {
  if (!DISC.map || !window.L) return;
  if (DISC.placeMarker) { try { DISC.placeMarker.remove(); } catch (e) {} DISC.placeMarker = null; }
  if (!DISC.place) return;
  DISC.placeMarker = L.marker([DISC.place.lat, DISC.place.lng], { interactive: false, zIndexOffset: 900,
    icon: L.divIcon({ className: 'mk', html: '<div class="place-pin"><span>' + esc(DISC.place.name) + '</span></div>', iconSize: [0, 0], iconAnchor: [0, 0] }) }).addTo(DISC.map);
}
if (typeof initMap === 'function') { const _initMap = initMap; initMap = function () { _initMap(); if (DISC.place) { DISC.map.setView([DISC.place.lat, DISC.place.lng], 14); paintPlacePin(); } }; }

/* ---------- the search sheet ---------- */
function placeRowHTML(pl, sub, icon) {
  return '<button type="button" class="pl-row" data-pl="' + esc(JSON.stringify({ name: pl.name, lat: pl.lat, lng: pl.lng })) + '">' +
    '<span class="pl-row__i">' + ico(icon || 'pin') + '</span><span class="grow"><b>' + esc(pl.name) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span>' + ico('chev', 'muted') + '</button>';
}
function openPlaceSearch() {
  const saved = placeSaved();
  const m = openSheet('<h3 class="sheet-title">Find courts near a place</h3>' +
    '<p class="sheet-sub">Type an area or town. You\'ll see the ' + esc(SPORTS[curSport()] ? SPORTS[curSport()].name.toLowerCase() : '') + ' courts around it.</p>' +
    '<form class="pl-search" id="pl-form"><span>' + ico('search') + '</span><input id="pl-q" class="input" type="search" placeholder="e.g. Legon, Tema, Madina" autocomplete="off" enterkeyhint="search"><button class="btn btn--dark btn--sm" type="submit">Search</button></form>' +
    '<div class="pl-saved">' + SAVED_SLOTS.map(([k, label, ic]) => saved[k]
      ? '<span class="pl-chip pl-chip--set"><button type="button" class="pl-chip__go" data-saved="' + k + '">' + ico(ic, 'ico--xs') + ' ' + label + '<small>' + esc(saved[k].name) + '</small></button><button type="button" class="pl-chip__x" data-unsave="' + k + '" aria-label="Remove ' + label + '">' + ico('close', 'ico--xs') + '</button></span>'
      : '<button type="button" class="pl-chip pl-chip--add" data-saveslot="' + k + '">' + ico('plus', 'ico--xs') + ' ' + label + '</button>').join('') + '</div>' +
    '<div id="pl-res"></div>');
  const q = $('#pl-q', m.el), res = $('#pl-res', m.el);
  const base = () => {
    const rec = placeRecent();
    return (rec.length ? '<div class="sec">Recent</div>' + rec.map(p => placeRowHTML(p, '', 'clock')).join('') : '') +
      '<div class="sec">Popular areas</div>' + GH_PLACES.slice(0, 8).map(p => placeRowHTML(p, p.alias && p.alias !== p.name ? p.alias : '', 'pin')).join('');
  };
  const local = (t) => {
    t = t.trim().toLowerCase();
    if (t.length < 2) return base();
    const areas = GH_PLACES.filter(p => p.name.toLowerCase().includes(t) || p.alias.toLowerCase().includes(t));
    const courts = allCourts().concat(S.osmCourts || []).filter(c => (c.name || '').toLowerCase().includes(t) || (c.address || '').toLowerCase().includes(t)).slice(0, 5);
    return (areas.length ? '<div class="sec">Areas</div>' + areas.map(p => placeRowHTML(p, p.alias, 'pin')).join('') : '') +
      (courts.length ? '<div class="sec">Courts</div>' + courts.map(c => '<button type="button" class="pl-row" data-court="' + esc(c.id) + '"><span class="pl-row__i">' + ico('ball') + '</span><span class="grow"><b>' + esc(c.name) + '</b><small>' + esc(c.address || c.surface || '') + '</small></span>' + ico('chev', 'muted') + '</button>').join('') : '') +
      '<p class="muted small mt-s">' + (areas.length || courts.length ? 'Not here? ' : '') + 'Press <b>Search</b> to look for "' + esc(q.value.trim()) + '" anywhere in Ghana.</p>';
  };
  res.innerHTML = base();
  setTimeout(() => q.focus(), 80);
  q.addEventListener('input', () => { res.innerHTML = local(q.value); });
  $('#pl-form', m.el).onsubmit = async (e) => {
    e.preventDefault();
    const t = q.value.trim(); if (t.length < 2) return;
    res.innerHTML = local(t) + '<p class="muted small" id="pl-wait">Searching Ghana for "' + esc(t) + '"…</p>';
    const found = await searchPlacesGH(t);
    const w = $('#pl-wait', m.el); if (!w) return;
    w.outerHTML = found.length ? '<div class="sec">Places in Ghana</div>' + found.map(p => placeRowHTML(p, p.sub, 'pin')).join('')
      : '<p class="muted small">No place called "' + esc(t) + '" found. Try a nearby area or town.</p>';
  };
  m.el.addEventListener('click', (e) => {
    const r = e.target.closest('[data-pl]');
    if (r) { m.close(); goToPlace(JSON.parse(r.dataset.pl)); return; }
    const c = e.target.closest('[data-court]');
    if (c) { const ct = courtById(c.dataset.court); m.close(); if (ct) { goToPlace({ name: ct.name, lat: ct.lat, lng: ct.lng }); DISC.selected = { type: 'court', id: ct.id }; refreshMarkers(); renderPanel(); } return; }
    const un = e.target.closest('[data-unsave]');
    if (un) {
      const sv = placeSaved(), k = un.dataset.unsave, label = SAVED_SLOTS.find(x => x[0] === k)[1];
      delete sv[k]; lsSet(PLACES.savedKey, sv);
      toast(label + ' removed. Tap + ' + label + ' to set it again.', 'ok');
      m.close(); openPlaceSearch(); return;
    }
    const s = e.target.closest('[data-saved]');
    if (s) { m.close(); goToPlace(placeSaved()[s.dataset.saved]); return; }
    const add = e.target.closest('[data-saveslot]');
    if (add) { m.close(); openSaveSlot(add.dataset.saveslot); }
  });
}
/* OpenStreetMap place search, Ghana only, on Search (not while typing, as its rules ask). Results are kept 30 days. */
async function searchPlacesGH(t) {
  const key = 'rubix-geo-' + t.toLowerCase();
  const hit = lsGet(key, null);
  if (hit && hit.at > Date.now() - 30 * 86400000) return hit.list;
  try {
    const r = await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=gh&limit=6&accept-language=en&q=' + encodeURIComponent(t));
    if (!r.ok) return [];
    const j = await r.json();
    const list = (Array.isArray(j) ? j : []).map(x => {
      const parts = String(x.display_name || '').split(',').map(s => s.trim());
      return { name: x.name || parts[0] || t, sub: parts.slice(1, 4).join(', '), lat: +x.lat, lng: +x.lon };
    }).filter(x => !isNaN(x.lat) && !isNaN(x.lng));
    lsSet(key, { at: Date.now(), list });
    return list;
  } catch (e) { return []; }
}

/* ---------- court list: sorted from the place (or you), grouped by distance, with filters ---------- */
const COURT_FILTERS = [['lights', 'Lights'], ['roofed', 'Roofed'], ['free', 'Free'], ['open', 'Open now']];
function courtIsFree(c) {
  const info = typeof courtInfo === 'function' ? courtInfo(c) : { prices: [] };
  return (info.prices || []).some(p => Number(p.amount) === 0) || /\bfree\b/i.test((c.priceNote || '') + ' ' + (c.notes || ''));
}
function courtPasses(c) {
  for (const f of PLACES.cf) {
    if (f === 'lights' && !c.lights) return false;
    if (f === 'roofed' && !['Roofed', 'Indoor'].includes(c.cover)) return false;
    if (f === 'free' && !courtIsFree(c)) return false;
    if (f === 'open') { const st = typeof openState === 'function' ? openState(courtInfo(c).week) : null; if (!st || !st.open) return false; }
  }
  return true;
}
const BANDS = [[2, 'Within 2 km'], [5, '2 – 5 km'], [15, '5 – 15 km'], [1e9, 'Further away']];
function courtsListHTML() {
  const ref = DISC.place || S.myLoc || (DISC.map ? (() => { const c = DISC.map.getCenter(); return { lat: c.lat, lng: c.lng }; })() : null);
  const mine = allCourts(), seen = new Set(mine.map(c => c.id));
  const all = mine.concat((S.osmCourts || []).filter(c => !seen.has(c.id)));
  const shown = all.filter(courtPasses).map(c => ({ c, d: haversineKm(ref, c) })).sort((a, b) => (a.d ?? 999) - (b.d ?? 999));
  const head = DISC.place
    ? '<div class="place-head"><div class="grow"><b>Courts near ' + esc(DISC.place.name) + '</b><small>' + shown.length + ' found · sorted by distance from ' + esc(DISC.place.name) + '</small></div>' +
      '<button class="btn btn--ghost btn--sm" data-act="place-clear">' + ico('locate', 'ico--xs') + ' Near me</button></div>'
    : '<div class="place-head"><div class="grow"><b>Courts ' + (S.myLoc ? 'near you' : 'on the map') + '</b><small>' + shown.length + ' found · search a place to look somewhere else</small></div></div>';
  const chips = '<div class="cf-chips">' + COURT_FILTERS.map(([k, l]) => '<button class="cf-chip' + (PLACES.cf.has(k) ? ' is-on' : '') + '" data-act="court-filter" data-v="' + k + '">' + l + '</button>').join('') + '</div>';
  let body = '';
  if (!shown.length) body = '<div class="empty-card">' + ico('ball', 'ico--lg') + '<b>' + (PLACES.cf.size ? 'No courts match these filters' : 'No courts found around here yet') + '</b><span>' + (PLACES.cf.size ? 'Turn a filter off to see more.' : 'Try a nearby area, or add the court you play at.') + '</span></div>';
  else {
    let i = 0;
    BANDS.forEach(([max, label], bi) => {
      const min = bi ? BANDS[bi - 1][0] : -1;
      const inBand = shown.filter(x => (x.d ?? 999) > min && (x.d ?? 999) <= max);
      if (!inBand.length) return;
      body += '<div class="sec">' + label + '<small>' + inBand.length + '</small></div>' + inBand.slice(0, 30).map(x => courtRow(x.c, x.d)).join('');
      i += inBand.length;
    });
  }
  const play = DISC.place && shown.length ? '<button class="btn btn--dark btn--block mt" data-act="place-play">' + ico('search') + ' Find a partner near ' + esc(DISC.place.name) + '</button>' : '';
  return head + chips + body + play + '<button class="btn btn--ghost btn--block mt" data-act="court-submit">' + ico('plus') + ' Add a court</button>';
}

Object.assign(ACT, {
  'place-search': () => openPlaceSearch(),
  'place-clear': () => clearPlace(),
  'court-filter': (el) => { const v = el.dataset.v; PLACES.cf.has(v) ? PLACES.cf.delete(v) : PLACES.cf.add(v); renderPanel(); },
  'place-play': () => {
    // the RUBIX court closest to the place, then the usual "find a partner" request
    const p = DISC.place; if (!p) return;
    const c = allCourts().filter(x => x.lat != null).map(x => ({ x, d: haversineKm(p, x) })).sort((a, b) => a.d - b.d)[0];
    if (c && ACT['find-partner']) ACT['find-partner']({ dataset: { court: c.x.id } }); else if (ACT['find-partner']) ACT['find-partner']({ dataset: {} });
  }
});
if (ACT['map-locate']) { const _loc = ACT['map-locate']; ACT['map-locate'] = function (el, e) { if (DISC.place) { DISC.place = null; if (DISC.placeMarker) { try { DISC.placeMarker.remove(); } catch (x) {} DISC.placeMarker = null; } paintPlaceBar(); renderPanel(); } return _loc.call(this, el, e); }; }

/* ---------- v8.4: shade the searched area on the map, like Google Maps ----------
   When a place is picked, the app asks OpenStreetMap once for that area's boundary
   (only on that tap, and kept on the phone for 30 days). If the area has a real
   boundary, it is shaded; if not, a soft circle shows its rough size. */
const distKm = (a1, o1, a2, o2) => haversineKm({ lat: a1, lng: o1 }, { lat: a2, lng: o2 });
const AREA = { key: (n) => 'rubix-area-' + String(n).toLowerCase(), seq: 0 };
async function fetchPlaceArea(pl) {
  const hit = lsGet(AREA.key(pl.name), null);
  if (hit && hit.at > Date.now() - 30 * 86400000) return hit.a;
  try {
    const r = await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=gh&limit=3&accept-language=en&polygon_geojson=1&polygon_threshold=0.0008&q=' + encodeURIComponent(pl.name));
    if (!r.ok) return null;
    const j = await r.json();
    const list = Array.isArray(j) ? j : [];
    // take the match closest to the picked spot, so "Legon" doesn't jump to another town
    const near = list.map(x => ({ x, d: distKm(pl.lat, pl.lng, +x.lat, +x.lon) })).filter(o => o.d < 15).sort((a, b) => a.d - b.d)[0];
    let a = null;
    if (near) {
      const g = near.x.geojson, bb = (near.x.boundingbox || []).map(Number);
      if (g && (g.type === 'Polygon' || g.type === 'MultiPolygon')) a = { geo: g };
      else if (bb.length === 4 && bb.every(n => !isNaN(n))) {
        const rad = Math.min(6000, Math.max(500, distKm(bb[0], bb[2], bb[1], bb[3]) * 500));
        a = { r: Math.round(rad) };
      }
    }
    const val = { at: Date.now(), a };
    try { if (JSON.stringify(val).length < 80000) lsSet(AREA.key(pl.name), val); } catch (e) {}
    return a;
  } catch (e) { return null; }
}
function clearPlaceArea() {
  if (DISC.placeArea) { try { DISC.placeArea.remove(); } catch (e) {} DISC.placeArea = null; }
}
const AREA_STYLE = { color: '#1D5FA8', weight: 2, opacity: .85, fillColor: '#1D5FA8', fillOpacity: .12, interactive: false };
async function paintPlaceArea(fit) {
  if (!DISC.map || !window.L) return;
  clearPlaceArea();
  const pl = DISC.place; if (!pl) return;
  fit = fit || AREA.fitNext;
  const mySeq = ++AREA.seq;
  // straight away: a soft circle, so something shows even offline
  DISC.placeArea = L.circle([pl.lat, pl.lng], { ...AREA_STYLE, radius: 1200, dashArray: '6 6', fillOpacity: .07 }).addTo(DISC.map);
  const a = await fetchPlaceArea(pl);
  if (mySeq !== AREA.seq || !DISC.place || DISC.place.name !== pl.name || !DISC.map) return; // another place was picked meanwhile
  if (!a) return;
  clearPlaceArea();
  DISC.placeArea = a.geo ? L.geoJSON(a.geo, { style: () => AREA_STYLE, interactive: false }).addTo(DISC.map)
    : L.circle([pl.lat, pl.lng], { ...AREA_STYLE, radius: a.r }).addTo(DISC.map);
  try { DISC.placeArea.bringToBack(); } catch (e) {}
  if (fit) { try { DISC.map.flyToBounds(DISC.placeArea.getBounds(), { padding: [30, 30], maxZoom: 15, duration: .6 }); } catch (e) {} }
}
{
  const _pin = paintPlacePin;
  paintPlacePin = function () { _pin(); if (DISC.place) paintPlaceArea(false); else clearPlaceArea(); };
  const _go = goToPlace;
  goToPlace = function (pl) { AREA.fitNext = true; _go(pl); AREA.fitNext = false; };
  const _clr = clearPlace;
  clearPlace = function () { AREA.seq++; clearPlaceArea(); _clr(); };
}

/* ---------- v8.4: choose how to set Home / Work / Campus ----------
   The searched place, where you are now, or drop a pin anywhere on the map. */
function saveSlotAs(k, pl) {
  const label = SAVED_SLOTS.find(x => x[0] === k)[1];
  const sv = placeSaved(); sv[k] = { name: String(pl.name).slice(0, 40), lat: +pl.lat, lng: +pl.lng }; lsSet(PLACES.savedKey, sv);
  toast('Saved ' + sv[k].name + ' as ' + label, 'ok');
}
function nearestAreaName(lat, lng) {
  let best = null, bd = 1e9;
  GH_PLACES.forEach(p => { const d = distKm(lat, lng, p.lat, p.lng); if (d < bd) { bd = d; best = p; } });
  return best && bd < 8 ? 'Near ' + best.name : 'Pinned spot';
}
function openSaveSlot(k) {
  const label = SAVED_SLOTS.find(x => x[0] === k)[1];
  const opt = (act, icon, t, sub) => '<button type="button" class="pl-row" data-slotact="' + act + '"><span class="pl-row__i">' + ico(icon) + '</span><span class="grow"><b>' + esc(t) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span>' + ico('chev', 'muted') + '</button>';
  const m = openSheet('<h3 class="sheet-title">Set your ' + esc(label) + '</h3><p class="sheet-sub">Choose where your ' + esc(label.toLowerCase()) + ' is. You can change it later with the ✕.</p>' +
    opt('pin', 'pin', 'Drop a pin on the map', 'Move the map to put the pin exactly on your ' + label.toLowerCase()) +
    (S.myLoc ? opt('here', 'locate', 'Where I am now', 'Use your current location') : '') +
    (DISC.place ? opt('place', 'search', DISC.place.name, 'The place you searched') : ''));
  m.el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-slotact]'); if (!b) return;
    const a = b.dataset.slotact; m.close();
    if (a === 'here') saveSlotAs(k, { name: nearestAreaName(S.myLoc.lat, S.myLoc.lng), lat: S.myLoc.lat, lng: S.myLoc.lng });
    else if (a === 'place') saveSlotAs(k, DISC.place);
    else startPinPick(k);
  });
}
function startPinPick(k) {
  if (!DISC.map) return toast('Open the map first.', 'error');
  const label = SAVED_SLOTS.find(x => x[0] === k)[1];
  if (typeof setSheet === 'function') setSheet('peek');
  const box = DISC.map.getContainer().parentElement || document.body;
  const ov = document.createElement('div'); ov.className = 'pin-pick';
  ov.innerHTML = '<div class="pin-pick__pin">' + ico('pin') + '</div>' +
    '<div class="pin-pick__bar"><div class="pin-pick__t"><b>Move the map to your ' + esc(label.toLowerCase()) + '</b><small id="pp-near"></small></div>' +
    '<div class="pin-pick__btns"><button type="button" class="btn btn--ghost" data-pp="cancel">Cancel</button><button type="button" class="btn btn--dark" data-pp="save">Save as ' + esc(label) + '</button></div></div>';
  box.appendChild(ov);
  const upd = () => { const c = DISC.map.getCenter(); const n = $('#pp-near'); if (n) n.textContent = nearestAreaName(c.lat, c.lng); };
  DISC.map.on('move', upd); upd();
  const done = () => { DISC.map.off('move', upd); ov.remove(); };
  ov.addEventListener('click', (e) => {
    const b = e.target.closest('[data-pp]'); if (!b) return;
    if (b.dataset.pp === 'save') { const c = DISC.map.getCenter(); saveSlotAs(k, { name: nearestAreaName(c.lat, c.lng), lat: c.lat, lng: c.lng }); }
    done();
  });
}

/* ---------- v8.4.1: small maps inside forms don't trap the finger ----------
   On phones, a swipe on the map now scrolls the form. Tap the map to drop the pin,
   drag the pin to adjust, use + / − to zoom, or tap "Move map" to pan it. */
function lockFormMap(map) {
  if (!map || !window.L || !(L.Browser.touch || L.Browser.mobile)) return;
  const box = map.getContainer();
  const lock = () => { map.dragging.disable(); map.touchZoom.disable(); box.classList.remove('is-moving'); btn.innerHTML = ico('pin', 'ico--xs') + ' Move map'; };
  const unlock = () => { map.dragging.enable(); map.touchZoom.enable(); box.classList.add('is-moving'); btn.innerHTML = ico('check', 'ico--xs') + ' Done'; };
  const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'fmap-move';
  L.DomEvent.disableClickPropagation(btn);
  btn.onclick = (e) => { e.preventDefault(); map.dragging.enabled() ? lock() : unlock(); };
  box.appendChild(btn);
  if (!map.zoomControl) L.control.zoom({ position: 'topleft' }).addTo(map);
  lock();
}
