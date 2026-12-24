/* ============================================================
   RUBIX TENNIS — playnow.js (v8)
   "Play now" requests last 3 minutes. They reach available players
   within 5 km first, then 10 km after a minute, then 25 km. Alerts go
   out in the same waves. If no one accepts: Search again, post for
   later, or get told when someone nearby goes available.
   ============================================================ */
function pushRequestWaves(reqId, r, body) {
  const sent = new Set();
  const wave = (km, minKm) => {
    const mine = S.myRequests.find(x => x.id === reqId);
    if (mine && mine.status !== 'open') return;
    const to = Array.from(S.players.values()).filter(p => {
      if (p.uid === S.me.uid || sent.has(p.uid) || !isAvailable(p.uid) || isBlocked(p.uid) || banActive(p)) return false;
      if (r.levelMin != null && (parseFloat(p.level) < r.levelMin || parseFloat(p.level) > r.levelMax)) return false;
      const d = haversineKm(r.lat != null ? r : S.myLoc, playerLoc(p.uid));
      return d == null ? minKm === 0 : d <= km;
    }).map(p => p.uid);
    to.forEach(u => sent.add(u));
    if (to.length) notify(to, { kind: 'nearby', title: 'Someone wants to play now', body, hash: '#/discover', tag: 'req-' + reqId, ttl: 180, centre: false });
  };
  if (r.when !== 'now') { wave(REQUEST_RADIUS_KM, 0); return; }
  NOW_STEPS.forEach(([t, km], i) => setTimeout(() => wave(km, i ? NOW_STEPS[i - 1][1] : 0), t * 1000));
}
function expiredNowRequest() {
  const dis = dismissedSet();
  return S.myRequests.find(r => r.when === 'now' && !r.toId && (r.status === 'open' || r.status === 'expired') && toMs(r.expiresAt) <= nowMs() && nowMs() - toMs(r.expiresAt) < 15 * 60000 && !dis.has(r.id)) || null;
}
function pnClock(r) { const s = Math.max(0, Math.ceil((toMs(r.expiresAt) - nowMs()) / 1000)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); }
function pnStepsHTML(r) {
  const km = reqRadiusKm(r);
  return NOW_STEPS.map(([, k]) => '<div class="pn-step' + (k === km ? ' is-on' : k < km ? ' is-done' : '') + '"><b>' + k + ' km</b><small>' + (k === km ? 'Active' : k < km ? 'Checked' : 'Next') + '</small></div>').join('');
}
function playNowCard(r) {
  const n = reachableCount(r);
  const pct = Math.max(0, Math.min(1, (toMs(r.expiresAt) - nowMs()) / NOW_REQUEST_MS));
  return '<div class="x8 pn">' +
    '<div class="pn-radar"><span class="pn-ring pn-ring--1"></span><span class="pn-ring pn-ring--2"></span><span class="pn-ring pn-ring--3"></span>' +
      '<div class="pn-me" style="--p:' + (pct * 360).toFixed(0) + 'deg">' + ico('pin') + '<b id="pn-clock">' + pnClock(r) + '</b></div>' +
      '<span class="x8-pill pn-you">You · ' + esc(S.me.city || 'here') + '</span></div>' +
    '<div class="x8-card"><div class="x8-row"><span class="grow"><b class="x8-h3">Looking for a partner…</b><small class="x8-sub" id="pn-found">3-minute search · ' + n + ' player' + (n === 1 ? '' : 's') + ' in range so far</small></span><span class="x8-pill x8-pill--lime" id="pn-clock2">' + pnClock(r) + '</span></div>' +
      '<div class="pn-steps" id="pn-steps">' + pnStepsHTML(r) + '</div>' +
      '<div class="flow__chips"><span class="badge">' + esc(r.type) + '</span>' + (r.levelMin != null ? '<span class="badge">' + lvlTag() + ' ' + r.levelMin.toFixed(1) + '–' + r.levelMax.toFixed(1) + '</span>' : '') + (r.courtName ? '<span class="badge">' + esc(r.courtName) + '</span>' : '') + '</div></div>' +
    '<button class="x8-btn x8-btn--outline-red x8-btn--block" data-act="req-cancel" data-id="' + r.id + '">' + ico('close') + ' Cancel</button></div>';
}
function noOneFreeCard(r) {
  const watching = notifyFreeOn();
  return '<div class="x8 pn"><section class="x8-card x8-hero">' +
    '<div class="x8-bigicon">' + ico('radar') + '</div><h2 class="x8-h1">No one free nearby right now</h2>' +
    '<p class="muted">We checked within ' + NOW_STEPS[NOW_STEPS.length - 1][1] + ' km for 3 minutes. Try again, post it for later, or get an alert when someone is ready to hit.</p>' +
    '<button class="x8-btn x8-btn--lime x8-btn--block" data-act="pn-again" data-id="' + r.id + '">' + ico('undo') + ' Search again</button>' +
    '<button class="x8-btn x8-btn--ghost x8-btn--block mt-s" data-act="pn-later" data-id="' + r.id + '">' + ico('calendar') + ' Post for later today</button>' +
    '<button class="x8-btn x8-btn--mint x8-btn--block mt-s" data-act="pn-notify"' + (watching ? ' disabled' : '') + '>' + ico('bell') + ' ' + (watching ? 'Alert set ✓' : 'Notify me when someone is free') + '</button>' +
    '<button class="link mt-s" data-act="pn-dismiss" data-id="' + r.id + '">Done</button></section></div>';
}
async function repostRequest(old, when) {
  if (activeRequest()) return toast('You already have an open request.', 'error');
  const ref = await col('requests').add({
    sport: old.sport || (typeof curSport === 'function' ? curSport() : 'tennis'), fromId: S.me.uid, fromName: S.me.name, toId: null, type: old.type, when,
    levelMin: old.levelMin ?? null, levelMax: old.levelMax ?? null, courtId: old.courtId || null, courtName: old.courtName || null, note: old.note || '',
    lat: old.lat ?? null, lng: old.lng ?? null, city: S.me.city || '', region: S.me.region || '',
    status: 'open', declinedBy: [], expiresAt: requestExpiry(when), startMs: nowMs(), createdAt: FV.serverTimestamp()
  });
  col('requests').doc(old.id).update({ status: 'expired' }).catch(() => {});
  dismissMatch(old.id);
  pushRequestWaves(ref.id, { lat: old.lat, lng: old.lng, when, levelMin: old.levelMin, levelMax: old.levelMax }, uname(S.me) + ' · ' + old.type + ' · ' + WHEN_LABEL[when] + (old.courtName ? ' at ' + old.courtName : ''));
  toast(when === 'now' ? 'Searching again…' : 'Posted for later today', 'ok');
}
/* "Notify me when someone is free": while RUBIX is open (even in the background) for the next 2 hours */
function notifyFreeOn() { try { return Number(localStorage.getItem('rubix-notify-free') || 0) > nowMs(); } catch (e) { return false; } }
let freeSeen = null;
function watchFree() {
  if (!notifyFreeOn() || !S.me) { freeSeen = null; return; }
  const near = Array.from(S.players.values()).filter(p => p.uid !== S.me.uid && isAvailable(p.uid) && !isBlocked(p.uid) && (distanceTo(p.uid) ?? 99) <= 25).map(p => p.uid);
  if (freeSeen) {
    const fresh = near.filter(u => !freeSeen.has(u));
    if (fresh.length) {
      const p = playerById(fresh[0]);
      try { localStorage.removeItem('rubix-notify-free'); } catch (e) {}
      toast(uname(p) + ' is free to hit now 🎾', 'ok'); beep();
      alertUser('Someone is free to hit · RUBIX', uname(p) + ' just went available near you', 'free-' + p.uid, '#/player/' + p.uid);
      freeSeen = null; emit('myRequests'); return;
    }
  }
  freeSeen = new Set(near);
}
/* one-second clock for the search screen and the incoming-request timer */
setInterval(() => {
  if (!S.me) return;
  const req = typeof activeRequest === 'function' ? activeRequest() : null;
  const c = $('#pn-clock');
  if (c && req) {
    c.textContent = pnClock(req); const c2 = $('#pn-clock2'); if (c2) c2.textContent = pnClock(req);
    const me = $('.pn-me'); if (me) me.style.setProperty('--p', (Math.max(0, (toMs(req.expiresAt) - nowMs()) / NOW_REQUEST_MS) * 360).toFixed(0) + 'deg');
    const st = $('#pn-steps'); if (st) { const h = pnStepsHTML(req); if (st.innerHTML !== h) { st.innerHTML = h; const f = $('#pn-found'); const n = reachableCount(req); if (f) f.textContent = '3-minute search · ' + n + ' player' + (n === 1 ? '' : 's') + ' in range so far'; } }
  } else if (c && !req && typeof renderPanel === 'function') renderPanel();
  $$('.incoming__timer[data-exp]').forEach(t => { const left = Number(t.dataset.exp) - nowMs(); if (left <= 0) { renderIncoming(); return; } if (left < 600000) { const s = Math.ceil(left / 1000); t.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') + ' left'; } });
  // a radius step reached me, or my request expired: repaint
  if ((nowMs() / 1000 | 0) % 5 === 0) { renderIncoming(); }
}, 1000);

Object.assign(ACT, {
  'pn-again': (el) => { const r = S.myRequests.find(x => x.id === el.dataset.id); if (r) return busy(el, () => repostRequest(r, 'now')); },
  'pn-later': (el) => { const r = S.myRequests.find(x => x.id === el.dataset.id); if (r) return busy(el, () => repostRequest(r, 'today')); },
  'pn-notify': () => { try { localStorage.setItem('rubix-notify-free', String(nowMs() + 2 * 3600000)); } catch (e) {} freeSeen = null; watchFree(); toast('We\'ll tell you when someone nearby is free (next 2 hours, while RUBIX is open).', 'ok'); if (!alertsOn()) askAlerts(true); emit('myRequests'); },
  'pn-dismiss': (el) => { col('requests').doc(el.dataset.id).update({ status: 'expired' }).catch(() => {}); dismissMatch(el.dataset.id); }
});
