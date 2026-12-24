/* ============================================================
   RUBIX TENNIS — hitters.js (v8)
   Players can sign up as a hitter (paid hitting partner) at up to
   3 courts, with a price per hour in GH₵. Each court is approved in
   two steps: an approved coach at that court approves first, then a
   RUBIX admin finalises. Courts with no coach on RUBIX go straight
   to the admin. More than 3 courts comes later with RUBIX Plus.
   One document per player per court: rubix_hitters/{uid}_{courtId}.
   ============================================================ */
const HITTER_MAX_COURTS = 3;
const HIT = { sel: null, q: '' };
function hittersStart() {
  S.hitters = [];
  S.unsubs.push(col('hitters').onSnapshot(snap => { S.hitters = snap.docs.map(d => ({ id: d.id, ...d.data() })); emit('hitters'); }, e => console.warn('hitters', e)));
}
function hitterLive(h) { return h && (h.coachStatus === 'approved' || h.coachStatus === 'none') && h.adminStatus === 'approved'; }
function myHitterDocs() { return (S.hitters || []).filter(h => h.uid === S.me.uid); }
function hittersAtCourt(courtId) { return (S.hitters || []).filter(h => h.courtId === courtId && hitterLive(h) && !isBlocked(h.uid) && !banActive(playerById(h.uid))); }
function coachCourtIds(uid) { const c = coachOf(uid || S.me.uid); return c && c.status === 'approved' ? (c.courtIds || []) : []; }
function hitterRequestsForMe() { const mine = coachCourtIds(); return (S.hitters || []).filter(h => mine.includes(h.courtId) && h.coachStatus === 'pending' && h.uid !== S.me.uid); }
function hitterAdminQueue() { return (S.hitters || []).filter(h => (h.coachStatus === 'approved' || h.coachStatus === 'none') && h.adminStatus === 'pending'); }
function adminUids() { return Array.from(((S.raw && S.raw.players && S.raw.players.size) ? S.raw.players : S.players).values()).filter(p => p.role === 'admin').map(p => p.uid); }
function rateText(h) { return h && Number(h.rate) > 0 ? CURRENCY + ' ' + Number(h.rate).toLocaleString() + '/hr' : 'Free'; }

function stepTag(st, who) {
  const map = { approved: ['ok', '✓ approved'], pending: ['wait', 'pending'], declined: ['bad', 'declined'], none: ['skip', 'no coach here'], waiting: ['wait', 'waiting for coach'] };
  const m = map[st] || map.pending;
  return '<span class="x8-step x8-step--' + m[0] + '">' + who + ' ' + m[1] + '</span>';
}
function hitterStatusHTML(h) {
  const c = courtById(h.courtId) || { name: h.courtName || 'Court' };
  const adminSt = h.coachStatus === 'pending' ? 'waiting' : h.coachStatus === 'declined' ? '' : h.adminStatus;
  const reason = h.coachStatus === 'declined' ? h.coachReason : h.adminStatus === 'declined' ? h.adminReason : '';
  return '<div class="x8-hstat' + (hitterLive(h) ? ' is-live' : '') + '"><div class="x8-row"><b class="grow">' + esc(c.name) + '</b>' + (hitterLive(h) ? '<span class="x8-pill x8-pill--lime">Live</span>' : '') + '</div>' +
    '<div class="x8-steps">' + stepTag(h.coachStatus, 'Coach') + (adminSt ? stepTag(adminSt, 'Admin') : '') + '</div>' +
    (reason ? '<p class="x8-reason">' + ico('info', 'ico--xs') + ' ' + esc(reason) + '</p>' : '') + '</div>';
}
function mountBecomeHitter(el) {
  const mine = myHitterDocs();
  const first = mine[0] || {};
  if (!HIT.sel) HIT.sel = mine.map(h => h.courtId);
  const st = { rate: first.rate != null ? first.rate : '', levels: first.levels || (S.me.level ? (Math.max(1, parseFloat(S.me.level) - 0.5)).toFixed(1) + ' – ' + (parseFloat(S.me.level) + 0.5).toFixed(1) + ' ' + lvlTag() : ''), avail: first.availability || '', bio: first.bio || '' };
  const paint = () => {
    const q = HIT.q.trim().toLowerCase();
    const courts = allCourts().map(c => ({ c, d: haversineKm(S.myLoc, c) })).filter(x => !q || [x.c.name, x.c.address, x.c.city].some(v => String(v || '').toLowerCase().includes(q)))
      .sort((a, b) => (HIT.sel.includes(b.c.id) ? 1 : 0) - (HIT.sel.includes(a.c.id) ? 1 : 0) || (a.d ?? 999) - (b.d ?? 999)).slice(0, 25);
    el.innerHTML = '<div class="x8 x8-page x8-narrow">' + x8Head('Become a hitter', '#/me') +
      '<section class="x8-card x8-row"><span class="x8-bicon x8-bicon--lime">' + ico('ball') + '</span><p class="grow">Get booked by players who need a hitting partner at your courts. A coach at each court approves you, then a RUBIX admin.</p></section>' +
      (mine.length ? '<section class="x8-card"><h3 class="x8-h3">Application status</h3>' + mine.map(hitterStatusHTML).join('') + '</section>' : '') +
      '<section class="x8-card"><div class="x8-row"><h3 class="x8-h3 grow">Select your courts</h3><span class="x8-pill">' + HIT.sel.length + ' of ' + HITTER_MAX_COURTS + ' courts</span></div>' +
        '<label class="x8-search mt-s">' + ico('search') + '<input id="ht-q" type="search" placeholder="Search courts in Accra, Kumasi…" value="' + esc(HIT.q) + '" data-nodraft></label>' +
        '<div class="x8-list mt-s">' + courts.map(x => { const on = HIT.sel.includes(x.c.id), coach = coachesForCourt(x.c.id).length; return '<button class="x8-courtpick' + (on ? ' is-on' : '') + '" data-act="ht-court" data-id="' + x.c.id + '">' + ico('pin') + '<span class="grow"><b>' + esc(x.c.name) + '</b><small class="x8-sub">' + (x.d != null ? fmtKm(x.d) + ' · ' : '') + (coach ? coach + ' coach' + (coach > 1 ? 'es' : '') + ' approve here' : 'No coach yet · admin approves') + '</small></span>' + ico(on ? 'check' : 'plus') + '</button>'; }).join('') + '</div>' +
        '<div class="x8-lockcard">' + ico('lock') + '<span>More courts coming with RUBIX Plus</span></div></section>' +
      '<section class="x8-card stack">' +
        '<label class="x8-lbl" for="ht-rate">Rate per hour (' + CURRENCY + ')</label><input id="ht-rate" class="x8-input" type="number" min="0" max="5000" step="5" inputmode="numeric" placeholder="e.g. 80" value="' + esc(st.rate) + '">' +
        '<label class="x8-lbl" for="ht-lv">Levels you hit with (level range)</label><input id="ht-lv" class="x8-input" maxlength="40" placeholder="e.g. 3.0 – 4.5" value="' + esc(st.levels) + '">' +
        '<label class="x8-lbl" for="ht-av">Available days &amp; times</label><input id="ht-av" class="x8-input" maxlength="80" placeholder="e.g. Mon–Fri 5–8 PM · Sat 7–11 AM" value="' + esc(st.avail) + '">' +
        '<label class="x8-lbl" for="ht-bio">Short bio</label><textarea id="ht-bio" class="x8-input" rows="3" maxlength="240" placeholder="What you offer: drills, footwork, practice sets…">' + esc(st.bio) + '</textarea></section>' +
      '<button class="x8-btn x8-btn--lime x8-btn--block" data-act="ht-submit">' + (mine.length ? 'Save hitter profile' : 'Submit hitter application') + '</button>' +
      (mine.length ? '<button class="x8-btn x8-btn--outline-red x8-btn--block mt-s" data-act="ht-stop">Stop being a hitter</button>' : '') +
    '</div>';
    const qi = $('#ht-q', el); qi.addEventListener('input', debounce(() => { read(); HIT.q = qi.value; paint(); const n = $('#ht-q', el); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250));
  };
  const read = () => { const r = $('#ht-rate', el); if (!r) return; st.rate = r.value; st.levels = $('#ht-lv', el).value.trim(); st.avail = $('#ht-av', el).value.trim(); st.bio = $('#ht-bio', el).value.trim(); };
  const h = async (e) => {
    const b = e.target.closest('[data-act^="ht-"]'); if (!b) return;
    e.stopPropagation(); e.preventDefault();
    read();
    if (b.dataset.act === 'ht-court') {
      const id = b.dataset.id, i = HIT.sel.indexOf(id);
      if (i > -1) HIT.sel.splice(i, 1);
      else if (HIT.sel.length >= HITTER_MAX_COURTS) return toast('Up to ' + HITTER_MAX_COURTS + ' courts. More courts are coming with RUBIX Plus.', 'error');
      else HIT.sel.push(id);
      paint();
    }
    if (b.dataset.act === 'ht-submit') busy(b, () => saveHitter(st).then(ok => { if (ok) { HIT.sel = null; mountBecomeHitter(el); } }));
    if (b.dataset.act === 'ht-stop') {
      if (!await confirmSheet('Stop being a hitter?', 'You disappear from the court pages. You can apply again any time.', 'Stop', true)) return;
      const batch = db.batch(); myHitterDocs().forEach(x => batch.delete(col('hitters').doc(x.id))); await batch.commit();
      HIT.sel = []; toast('You are no longer listed as a hitter'); navigate('#/me');
    }
  };
  el.addEventListener('click', h, true);
  paint();
  const off = onData(k => { if (k === 'hitters' && !$('#ht-rate:focus, #ht-bio:focus, #ht-av:focus, #ht-lv:focus', el)) { read(); paint(); } });
  return () => { off(); el.removeEventListener('click', h, true); };
}
async function saveHitter(st) {
  const rate = Number(st.rate);
  if (!HIT.sel.length) { toast('Pick at least one court.', 'error'); return false; }
  if (HIT.sel.length > HITTER_MAX_COURTS) { toast('Up to ' + HITTER_MAX_COURTS + ' courts.', 'error'); return false; }
  if (!(rate > 0) || rate > 5000) { toast('Set your price per hour in ' + CURRENCY + '.', 'error'); return false; }
  if (st.bio.length < 10) { toast('Add a short bio so players know what you offer.', 'error'); return false; }
  const mine = myHitterDocs(), b = db.batch(), coachTo = new Set(), newCourts = [];
  const info = { uid: S.me.uid, rate, levels: st.levels, availability: st.avail, bio: st.bio, updatedAt: FV.serverTimestamp() };
  mine.filter(h => !HIT.sel.includes(h.courtId)).forEach(h => b.delete(col('hitters').doc(h.id)));
  HIT.sel.forEach(courtId => {
    const ex = mine.find(h => h.courtId === courtId), ref = col('hitters').doc(S.me.uid + '_' + courtId + ((typeof curSport === 'function' ? curSport() : 'tennis') === 'tennis' ? '' : '_' + (typeof curSport === 'function' ? curSport() : 'tennis')));
    if (ex) { b.update(ref, info); return; }
    const coaches = coachesForCourt(courtId).map(c => c.uid).filter(u => u !== S.me.uid);
    coaches.forEach(u => coachTo.add(u)); newCourts.push(courtId);
    b.set(ref, Object.assign({}, info, { sport: (typeof curSport === 'function' ? curSport() : 'tennis'), courtId, courtName: (courtById(courtId) || {}).name || '', coachStatus: coaches.length ? 'pending' : 'none', adminStatus: 'pending', createdAt: FV.serverTimestamp() }));
  });
  try { await b.commit(); } catch (e) { toast(friendlyError(e), 'error'); return false; }
  if (coachTo.size) notify(Array.from(coachTo), { kind: 'hitter', title: 'New hitter request', body: uname(S.me) + ' wants to be a hitter at your court · ' + CURRENCY + ' ' + rate + '/hr', hash: '#/coach' });
  if (newCourts.some(id => !coachesForCourt(id).length)) notify(adminUids(), { kind: 'application', title: 'Hitter application', body: uname(S.me) + ' applied to be a hitter', hash: '#/admin/approvals' });
  toast(newCourts.length ? 'Application sent ✓' : 'Hitter profile saved ✓', 'ok');
  return true;
}
/* coach side (Me → Coaching profile) */
function coachHitterRequestsHTML() {
  const list = hitterRequestsForMe();
  return '<section class="card card--pad mt"><div class="row-flex"><h3 class="h2 grow">Hitter requests</h3>' + (list.length ? '<span class="badge badge--green">' + list.length + '</span>' : '') + '</div>' +
    '<p class="muted small mt-s">Players who want to be hitters at your courts. You approve first, then a RUBIX admin finalises.</p>' +
    (list.length ? list.map(h => { const p = playerById(h.uid) || { uid: h.uid, name: 'Player' }, c = courtById(h.courtId) || { name: h.courtName };
      return '<div class="x8-hreq"><div class="x8-row">' + avatarHTML(p, 'md') + '<span class="grow">' + nameHTML(p, { extra: lvlTag() + ' ' + esc(p.level || '—') }) + '</span><b class="x8-rate">' + rateText(h) + '</b></div>' +
        '<div class="x8-sub mt-s">' + ico('pin', 'ico--xs') + ' ' + esc(c.name) + (h.levels ? ' · hits with ' + esc(h.levels) : '') + (h.availability ? ' · ' + esc(h.availability) : '') + '</div>' +
        (h.bio ? '<p class="small mt-s">' + esc(h.bio) + '</p>' : '') +
        '<div class="btn-row mt-s"><button class="btn btn--ghost" data-act="ht-coach" data-id="' + h.id + '" data-v="declined">Decline</button><button class="btn btn--primary" data-act="ht-coach" data-id="' + h.id + '" data-v="approved">Approve</button></div></div>'; }).join('')
      : '<p class="muted small mt-s">No requests right now.</p>') + '</section>';
}
async function hitterDecision(id, side, v, reason) {
  const h = (S.hitters || []).find(x => x.id === id); if (!h) return;
  const upd = side === 'coach' ? { coachStatus: v, coachBy: S.me.uid, coachAt: FV.serverTimestamp(), coachReason: reason || '' } : { adminStatus: v, adminBy: S.me.uid, adminAt: FV.serverTimestamp(), adminReason: reason || '' };
  await col('hitters').doc(id).update(upd);
  const court = (courtById(h.courtId) || {}).name || h.courtName || 'the court';
  if (side === 'coach') {
    notify([h.uid], { kind: 'hitter', title: v === 'approved' ? 'Coach approved you' : 'Hitter request declined', body: (v === 'approved' ? 'A coach approved you at ' + court + '. A RUBIX admin finalises next.' : 'At ' + court + (reason ? ': ' + reason : '')), hash: '#/hitter' });
    if (v === 'approved') notify(adminUids(), { kind: 'application', title: 'Hitter ready for final approval', body: uname(playerById(h.uid)) + ' at ' + court + ' · approved by coach ' + uname(S.me), hash: '#/admin/approvals' });
  } else {
    notify([h.uid], { kind: 'hitter', title: v === 'approved' ? 'You are live as a hitter 🎾' : 'Hitter application declined', body: v === 'approved' ? 'Players can now find you at ' + court + '.' : 'At ' + court + (reason ? ': ' + reason : ''), hash: '#/hitter' });
  }
  toast(v === 'approved' ? 'Approved' : 'Declined', v === 'approved' ? 'ok' : '');
}
function askReason(title) {
  return new Promise(res => {
    const sh = openSheet('<div class="x8"><h3 class="sheet-title">' + esc(title) + '</h3><p class="sheet-sub">The player sees this reason.</p><textarea id="rs-t" class="x8-input mt" rows="3" maxlength="200" placeholder="e.g. Please add your evening availability" data-nodraft></textarea><button class="x8-btn x8-btn--red x8-btn--block mt" id="rs-go">Decline</button></div>');
    let done = false;
    $('#rs-go', sh.el).onclick = () => { done = true; const v = $('#rs-t', sh.el).value.trim(); sh.close(); res(v || 'No reason given'); };
    const t = setInterval(() => { if (!document.body.contains(sh.el)) { clearInterval(t); if (!done) res(null); } }, 300);
  });
}
ACT['ht-coach'] = async (el) => {
  const v = el.dataset.v; let reason = '';
  if (v === 'declined') { reason = await askReason('Decline hitter request'); if (reason == null) return; }
  await busy(el, () => hitterDecision(el.dataset.id, 'coach', v, reason).catch(e => toast(friendlyError(e), 'error')));
};
ACT['ht-admin'] = async (el) => {
  const v = el.dataset.v; let reason = '';
  if (v === 'declined') { reason = await askReason('Decline hitter'); if (reason == null) return; }
  await busy(el, () => hitterDecision(el.dataset.id, 'admin', v, reason).then(() => { if (typeof logAdmin === 'function') logAdmin('hitter-' + v, 'hitter', el.dataset.id, uname(playerById(((S.hitters || []).find(x => x.id === el.dataset.id) || {}).uid)), reason); }).catch(e => toast(friendlyError(e), 'error')));
};

/* court page: hitters at this court */
function courtHittersHTML(c) {
  if (!c || c.osm) return '';
  const list = hittersAtCourt(c.id);
  const mineHere = myHitterDocs().some(h => h.courtId === c.id);
  return '<section class="x8 x8-courthit"><div class="x8-row"><h3 class="x8-h3 grow">Hitters at this court</h3>' + (mineHere ? '<button class="x8-link" data-act="nav" data-to="#/hitter">Your hitter profile</button>' : '<button class="x8-link" data-act="nav" data-to="#/hitter">Become a hitter</button>') + '</div>' +
    (list.length ? list.map(h => { const p = playerById(h.uid) || { uid: h.uid, name: 'Player' }, talked = S.chats.some(ch => ch.id === dmId(S.me.uid, h.uid) && ch.lastMessage);
      return '<article class="x8-card"><div class="x8-row">' + avatarHTML(p, 'md') + '<span class="grow" data-act="nav" data-to="#/player/' + h.uid + '" style="cursor:pointer">' + nameHTML(p) + (h.availability ? '<small class="x8-sub">' + esc(h.availability) + '</small>' : '') + '</span>' +
        '<span class="x8-rcol"><span class="x8-pill">' + esc(h.levels || (lvlTag() + ' ' + (p.level || '—'))) + '</span><b class="x8-rate">' + rateText(h) + '</b></span></div>' +
        (h.bio ? '<p class="small mt-s">' + esc(h.bio) + '</p>' : '') +
        (h.uid === S.me.uid ? '' : '<div class="x8-btnrow"><button class="x8-btn x8-btn--lime x8-btn--sm" data-act="message" data-id="' + h.uid + '">' + ico('chat') + ' Message</button>' +
          (talked ? '<button class="x8-btn x8-btn--ghost x8-btn--sm" data-act="call-start" data-id="' + h.uid + '" data-kind="voice">' + ico('phone') + ' Call</button>' : '<button class="x8-btn x8-btn--ghost x8-btn--sm" data-act="invite" data-id="' + h.uid + '">' + ico('send') + ' Invite to hit</button>') + '</div>') +
      '</article>'; }).join('') : '<p class="muted small">No approved hitters here yet.</p>') + '</section>';
}
