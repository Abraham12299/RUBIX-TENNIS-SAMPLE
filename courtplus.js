/* RUBIX v8.3 — court pages: reviews, "run this court? claim it", "report wrong info".
   Reviews are per sport: a padel review only shows in RUBIX PADEL, and so on.
   Claims go to admin Approvals; once approved, the claimant manages the court's
   hours, prices and photos, and the court shows a "Verified club" badge.
   Wrong-info reports go to admin Reports. */

COL.court_reviews = 'rubix_court_reviews';
COL.court_claims = 'rubix_court_claims';
const CR = { cache: new Map(), loading: new Set(), myClaims: new Map() };
const COURT_TAGS_GOOD = ['Good surface', 'Good lights', 'Clean', 'Shade or roof', 'Showers', 'Parking', 'Friendly staff', 'Good value'];
const COURT_TAGS_BAD = ['Slippery', 'Worn surface', 'No showers', 'Very busy', 'Hot', 'Pricey'];
const COVER_OPTS = ['Open air', 'Roofed', 'Indoor'];
const SURFACES_BY_SPORT = { tennis: SURFACES, padel: ['Artificial grass', 'Concrete', 'Synthetic'], pickle: ['Hard', 'Sport tiles', 'Concrete', 'Indoor wood'] };
function sportSurfaces() { return SURFACES_BY_SPORT[curSport()] || SURFACES; }

/* ---------- reviews ---------- */
function reviewsFor(courtId) { return (CR.cache.get(courtId) || []).filter(r => (r.sport || 'tennis') === curSport()); }
function loadCourtReviews(courtId, force) {
  if (!courtId || String(courtId).startsWith('osm-')) return Promise.resolve([]);
  if (CR.cache.has(courtId) && !force) return Promise.resolve(CR.cache.get(courtId));
  if (CR.loading.has(courtId)) return Promise.resolve([]);
  CR.loading.add(courtId);
  return col('court_reviews').where('courtId', '==', courtId).get().then(s => {
    const list = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => toMs(b.updatedAt || b.createdAt) - toMs(a.updatedAt || a.createdAt));
    CR.cache.set(courtId, list); CR.loading.delete(courtId); emit('courtReviews'); return list;
  }).catch(e => { CR.loading.delete(courtId); console.warn('court reviews', e.message); return []; });
}
function ratingSummary(courtId) {
  const list = reviewsFor(courtId);
  if (!list.length) return null;
  const avg = list.reduce((a, r) => a + (Number(r.stars) || 0), 0) / list.length;
  return { avg: Math.round(avg * 10) / 10, n: list.length };
}
function starsHTML(v, cls) { const n = Math.round(v); return '<span class="stars ' + (cls || '') + '" aria-label="' + v + ' out of 5">' + [1, 2, 3, 4, 5].map(i => '<i class="' + (i <= n ? 'on' : '') + '">★</i>').join('') + '</span>'; }
function courtStarsInline(c) { const s = c && !c.osm && ratingSummary(c.id); return s ? '<span class="stars-mini">★ ' + s.avg.toFixed(1) + '</span> · ' : ''; }
function courtReviewsHTML(c) {
  if (!c || c.osm) return '';
  const list = reviewsFor(c.id), s = ratingSummary(c.id), mine = list.find(r => r.uid === S.me.uid);
  const tagCount = {}; list.forEach(r => (r.tags || []).forEach(t => { tagCount[t] = (tagCount[t] || 0) + 1; }));
  const topTags = Object.entries(tagCount).sort((a, b) => b[1] - a[1]).slice(0, 6);
  return '<div class="sec">Player reviews' + (s ? ' <small>' + s.n + '</small>' : '') + '</div>' +
    '<div class="card card--pad court-rev">' +
      (s ? '<div class="court-rev__top"><b class="court-rev__avg">' + s.avg.toFixed(1) + '</b><div>' + starsHTML(s.avg) + '<small class="muted">' + s.n + ' review' + (s.n === 1 ? '' : 's') + ' from ' + esc(SP(curSport()).name.toLowerCase()) + ' players</small></div></div>' +
          (topTags.length ? '<div class="court-rev__tags">' + topTags.map(([t, n]) => '<span class="rtag' + (COURT_TAGS_BAD.includes(t) ? ' rtag--bad' : '') + '">' + esc(t) + (n > 1 ? ' · ' + n : '') + '</span>').join('') + '</div>' : '')
        : '<p class="muted small">No reviews yet. Played here? Help others with a quick rating.</p>') +
      list.filter(r => r.note).slice(0, 4).map(r => { const p = playerById(r.uid) || { uid: r.uid, name: 'Player' }; return '<div class="court-rev__item">' + avatarHTML(p, 'xs') + '<div class="grow"><div><b>' + esc(firstName(p)) + '</b> ' + starsHTML(r.stars, 'stars--sm') + ' <span class="muted small">' + timeAgo(r.updatedAt || r.createdAt) + '</span></div><p>' + esc(r.note) + '</p></div></div>'; }).join('') +
      '<button class="btn btn--ghost btn--block mt-s" data-act="court-review" data-id="' + esc(c.id) + '">' + ico('star') + ' ' + (mine ? 'Edit your review' : 'Rate this court') + '</button>' +
    '</div>';
}
function openCourtReview(c) {
  const id = c.id + '_' + S.me.uid + '_' + curSport();
  const old = reviewsFor(c.id).find(r => r.uid === S.me.uid) || {};
  const st = { stars: old.stars || 0, tags: new Set(old.tags || []) };
  const m = openSheet('<h3 class="sheet-title">Rate ' + esc(c.name) + '</h3><p class="sheet-sub">For ' + esc(SP(curSport()).name.toLowerCase()) + ' players. Your name shows with your review.</p>' +
    '<div class="rate-stars" id="rv-stars">' + [1, 2, 3, 4, 5].map(i => '<button type="button" data-star="' + i + '" aria-label="' + i + ' star' + (i > 1 ? 's' : '') + '">★</button>').join('') + '</div>' +
    '<label class="label">What stood out?</label><div class="chips-wrap">' + COURT_TAGS_GOOD.map(t => '<button type="button" class="fchip" data-tag="' + esc(t) + '">' + esc(t) + '</button>').join('') + '</div>' +
    '<div class="chips-wrap mt-s">' + COURT_TAGS_BAD.map(t => '<button type="button" class="fchip fchip--bad" data-tag="' + esc(t) + '">' + esc(t) + '</button>').join('') + '</div>' +
    '<label class="label">A few words (optional)</label><textarea class="input" id="rv-note" rows="3" maxlength="300" placeholder="e.g. Great lights at night, book ahead on weekends.">' + esc(old.note || '') + '</textarea>' +
    '<button class="btn btn--dark btn--block btn--lg mt" id="rv-go">Save review</button>' +
    (old.stars ? '<button class="btn btn--ghost btn--block mt-s" id="rv-del">Remove my review</button>' : ''));
  const paint = () => {
    $$('[data-star]', m.el).forEach(b => b.classList.toggle('is-on', +b.dataset.star <= st.stars));
    $$('[data-tag]', m.el).forEach(b => b.classList.toggle('is-on', st.tags.has(b.dataset.tag)));
  };
  paint();
  m.el.addEventListener('click', (e) => {
    const s = e.target.closest('[data-star]'); if (s) { st.stars = +s.dataset.star; paint(); return; }
    const t = e.target.closest('[data-tag]'); if (t) { const v = t.dataset.tag; st.tags.has(v) ? st.tags.delete(v) : (st.tags.size < 5 ? st.tags.add(v) : toast('Pick up to 5', 'error')); paint(); }
  });
  $('#rv-go', m.el).onclick = (e) => busy(e.currentTarget, async () => {
    if (!st.stars) return toast('Tap the stars to rate first.', 'error');
    const doc = { courtId: c.id, uid: S.me.uid, sport: curSport(), stars: st.stars, tags: Array.from(st.tags), note: $('#rv-note', m.el).value.trim().slice(0, 300), updatedAt: FV.serverTimestamp() };
    if (!old.stars) doc.createdAt = FV.serverTimestamp();
    try { await col('court_reviews').doc(id).set(doc, { merge: true }); m.close(); toast('Thanks for your review', 'ok'); await loadCourtReviews(c.id, true); }
    catch (err) { toast(friendlyError(err), 'error'); }
  });
  const del = $('#rv-del', m.el);
  if (del) del.onclick = (e) => busy(e.currentTarget, async () => { try { await col('court_reviews').doc(id).delete(); m.close(); await loadCourtReviews(c.id, true); } catch (err) { toast(friendlyError(err), 'error'); } });
}

/* ---------- claim a court (owners, managers, front desk) ---------- */
function loadMyClaim(courtId) {
  if (!courtId || String(courtId).startsWith('osm-') || CR.myClaims.has(courtId)) return Promise.resolve(CR.myClaims.get(courtId));
  CR.myClaims.set(courtId, null);
  return col('court_claims').doc(courtId + '_' + S.me.uid).get().then(s => { const v = s.exists ? { id: s.id, ...s.data() } : null; CR.myClaims.set(courtId, v); if (v) emit('courtReviews'); return v; }).catch(() => null);
}
function courtClaimReportHTML(c) {
  if (!c || c.osm || c.duke) return c && c.osm ? '' : '';
  const mine = CR.myClaims.get(c.id);
  const managed = c.managerId === S.me.uid;
  return '<div class="court-foot">' +
    (managed ? '<button class="btn btn--primary btn--block" data-act="nav" data-to="#/court/' + esc(c.id) + '/manage">' + ico('edit') + ' Manage your court</button>'
      : c.verified ? ''
      : mine && mine.status === 'pending' ? '<div class="contact-card contact-card--muted">' + ico('clock') + '<span>Your claim is waiting for an admin to check.</span></div>'
      : '<button class="court-claim" data-act="court-claim" data-id="' + esc(c.id) + '">' + ico('shield') + '<span class="grow"><b>Do you run this court?</b><small>Claim it to keep hours, prices and booking up to date. You get a Verified club badge.</small></span>' + ico('chev', 'muted') + '</button>') +
    '<button class="link link--muted mt-s" data-act="court-report" data-id="' + esc(c.id) + '">' + ico('flag', 'ico--xs') + ' Report wrong info</button>' +
  '</div>';
}
function openCourtClaim(c) {
  const roles = ['Owner', 'Manager', 'Coach here', 'Front desk'];
  const st = { role: 'Manager' };
  const m = openSheet('<h3 class="sheet-title">Claim ' + esc(c.name) + '</h3><p class="sheet-sub">An admin checks claims before they go live. Once approved, you can set this court\'s hours, prices, photos and booking contact.</p>' +
    '<label class="label">Your role</label><div class="chips-wrap">' + roles.map(r => '<button type="button" class="fchip" data-role="' + r + '">' + r + '</button>').join('') + '</div>' +
    '<label class="label">Name players see</label><input class="input" id="cl-name" maxlength="40" value="' + esc(S.me.name || '') + '">' +
    '<label class="label">Booking phone or WhatsApp</label><input class="input" id="cl-phone" type="tel" maxlength="20" placeholder="e.g. 024 123 4567">' +
    '<label class="label">How can the admin check? (optional)</label><textarea class="input" id="cl-note" rows="2" maxlength="300" placeholder="e.g. I manage the front desk, call the club line to confirm."></textarea>' +
    '<label class="row-flex mt small"><input type="checkbox" id="cl-ok"> I\'m allowed to manage this court\'s information.</label>' +
    '<button class="btn btn--dark btn--block btn--lg mt" id="cl-go">Send claim</button>');
  const paint = () => $$('[data-role]', m.el).forEach(b => b.classList.toggle('is-on', b.dataset.role === st.role));
  paint(); m.el.addEventListener('click', e => { const b = e.target.closest('[data-role]'); if (b) { st.role = b.dataset.role; paint(); } });
  $('#cl-go', m.el).onclick = (e) => busy(e.currentTarget, async () => {
    const phone = $('#cl-phone', m.el).value.trim(), name = $('#cl-name', m.el).value.trim();
    if (!$('#cl-ok', m.el).checked) return toast('Tick the box to confirm.', 'error');
    if (phone.replace(/\D/g, '').length < 9) return toast('Add a booking phone number.', 'error');
    const doc = { courtId: c.id, courtName: c.name, uid: S.me.uid, sport: curSport(), role: st.role, contactName: name.slice(0, 40), contactPhone: phone.slice(0, 20), note: $('#cl-note', m.el).value.trim().slice(0, 300), status: 'pending', createdAt: FV.serverTimestamp() };
    try { await col('court_claims').doc(c.id + '_' + S.me.uid).set(doc); CR.myClaims.set(c.id, { ...doc, status: 'pending' }); m.close(); toast('Claim sent. An admin will check it.', 'ok'); emit('courtReviews'); }
    catch (err) { toast(friendlyError(err), 'error'); }
  });
}

/* ---------- report wrong info ---------- */
function openCourtReport(c) {
  const issues = ['Wrong location', 'Wrong hours', 'Wrong prices', 'Wrong name', 'Closed down', 'Duplicate', 'Other'];
  const st = new Set();
  const m = openSheet('<h3 class="sheet-title">What\'s wrong?</h3><p class="sheet-sub">' + esc(c.name) + ' · an admin will fix it.</p>' +
    '<div class="chips-wrap">' + issues.map(i => '<button type="button" class="fchip" data-iss="' + i + '">' + i + '</button>').join('') + '</div>' +
    '<label class="label">Details (optional)</label><textarea class="input" id="cr-text" rows="3" maxlength="400" placeholder="e.g. They now open at 6 AM, and court hire is GH₵120/hr."></textarea>' +
    '<button class="btn btn--dark btn--block btn--lg mt" id="cr-go">Send</button>');
  m.el.addEventListener('click', e => { const b = e.target.closest('[data-iss]'); if (b) { const v = b.dataset.iss; st.has(v) ? st.delete(v) : st.add(v); b.classList.toggle('is-on', st.has(v)); } });
  $('#cr-go', m.el).onclick = (e) => busy(e.currentTarget, async () => {
    if (!st.size) return toast('Pick what\'s wrong.', 'error');
    try {
      await col('reports').add({ reporterId: S.me.uid, targetId: c.id, type: 'court', refKind: 'court', refId: c.id, sport: curSport(), issues: Array.from(st), context: 'Court: ' + c.name, text: $('#cr-text', m.el).value.trim().slice(0, 400), status: 'open', createdAt: FV.serverTimestamp() });
      m.close(); toast('Thanks, sent to the admins.', 'ok');
    } catch (err) { toast(friendlyError(err), 'error'); }
  });
}

Object.assign(ACT, {
  'court-review': (el) => { const c = courtById(el.dataset.id); if (c) openCourtReview(c); },
  'court-claim': (el) => { const c = courtById(el.dataset.id); if (c) openCourtClaim(c); },
  'court-report': (el) => { const c = courtById(el.dataset.id); if (c) openCourtReport(c); }
});

/* ---------- v8.5.2: one-tap import of known Accra padel and pickleball clubs (admin only) ----------
   Details come from each club's own public pages. Pins are placed at the club's area;
   drag them to the exact spot with "Manage court" when you visit or the club confirms. */
const ACCRA_CLUBS = [
  { key: 'padelclub-gh', sports: ['padel'], name: 'The Padel Club Ghana', address: 'Karroum Street, Adjiringanor, East Legon', lat: 5.6615, lng: -0.1395, surface: 'Artificial grass', cover: 'Open air', courtCount: 2, notes: 'Court bookings, coaching and tournaments. Pin is near the area: drag it to the exact spot.' },
  { key: 's2-spintex', sports: ['padel'], name: 'S2 Sport Club (Padel Accra by S2)', address: 'Plot 9, Spintex Road (inside Orca Deco premises)', lat: 5.6335, lng: -0.1260, surface: 'Artificial grass', cover: 'Open air', courtCount: 4, contactPhone: '+233 59 710 6358', notes: 'Hosts the Padel Accra Open. Pin is near the area: drag it to the exact spot.' },
  { key: 'mamba-labone', sports: ['padel'], name: 'Mamba Club', address: "Labone, behind D'Cafe", lat: 5.5655, lng: -0.1705, surface: 'Artificial grass', cover: 'Open air', courtCount: 1, notes: 'Glass wall to the cafe. Pin is near the area: drag it to the exact spot.' },
  { key: 'clan7-airport', sports: ['padel'], name: 'Clan 7', address: 'Airport West, Accra', lat: 5.6075, lng: -0.1895, surface: 'Artificial grass', cover: 'Indoor', courtCount: 3, contactPhone: '+233 556 767 777', notes: '2 outdoor and 1 indoor court, members get priority booking. Pin is near the area: drag it to the exact spot.' },
  { key: 'padelup-labone', sports: ['padel'], name: 'Padel Up', address: 'Labone, Accra', lat: 5.5640, lng: -0.1725, surface: 'Artificial grass', cover: 'Open air', courtCount: 1, notes: 'Pin is near the area: drag it to the exact spot.' },
  { key: 'aura-osu', sports: ['padel'], name: 'The Aura Lifestyle Club', address: 'Osu, Accra', lat: 5.5575, lng: -0.1805, surface: 'Artificial grass', cover: 'Open air', courtCount: 1, notes: 'Pin is near the area: drag it to the exact spot.' },
  { key: 'ug-pickle', sports: ['pickle'], name: 'University of Ghana pickleball courts', address: 'Legon Boundary, University of Ghana', lat: 5.6505, lng: -0.1865, surface: 'Hard', cover: 'Open air', courtCount: 3, notes: 'Permanent lines, portable nets. Pin is near the area: drag it to the exact spot.' },
];
function clubsMissing() {
  const names = new Set((S.raw && S.raw.courts ? S.raw.courts : S.courts).map(c => String(c.name || '').toLowerCase()));
  return ACCRA_CLUBS.filter(c => !names.has(c.name.toLowerCase()) && !(S.raw && S.raw.courts || S.courts).some(x => x.importKey === c.key));
}
function clubImportHTML() {
  return ''; // v8.5.4: the clubs now show on the map by themselves (marked Unverified)
  if (!S.isAdmin) return '';
  const miss = clubsMissing(); if (!miss.length) return '';
  const pad = miss.filter(c => c.sports.includes('padel')).length, pk = miss.filter(c => c.sports.includes('pickle')).length;
  return '<div class="club-import"><div class="grow"><b>Add Accra padel and pickleball clubs</b><small>' + pad + ' padel · ' + pk + ' pickleball. Pins go near each area; drag them to the exact spot later.</small></div>' +
    '<button class="abtn abtn--dark" data-act="club-import">' + ico('plus') + ' Add ' + miss.length + '</button></div>';
}
ACT['club-import'] = async (el) => {
  if (!S.isAdmin) return;
  const miss = clubsMissing(); if (!miss.length) return toast('All clubs are already on the map', 'ok');
  if (!(await confirmSheet('Add ' + miss.length + ' clubs?', miss.map(c => '• ' + c.name + ' (' + (c.sports[0] === 'pickle' ? 'pickleball' : 'padel') + ')').join('\n'), 'Add them'))) return;
  let ok = 0;
  for (const c of miss) {
    try {
      await col('courts').add({ sports: c.sports, name: c.name, address: c.address, lat: c.lat, lng: c.lng, surface: c.surface, cover: c.cover,
        courtCount: c.courtCount, hours: '', lights: false, notes: c.notes, thumb: '', photoCount: 0, status: 'approved', importKey: c.key, unverified: true,
        contactName: '', contactPhone: c.contactPhone || '', managerId: null, submittedBy: S.me.uid, createdAt: FV.serverTimestamp() });
      ok++;
    } catch (e) { console.warn('club import', c.name, e); }
  }
  toast(ok + ' club' + (ok === 1 ? '' : 's') + ' added to the map' + (ok < miss.length ? ' · ' + (miss.length - ok) + ' failed' : ''), ok ? 'ok' : 'error');
  if (typeof renderRoute === 'function') renderRoute();
};

/* ---------- v8.5.4: the known clubs show on the map for everyone, marked "Unverified" ----------
   They come with the app, so no tap is needed. When an admin taps "Verify this court",
   the court is saved to the database as verified and the label goes away. */
function isUnverifiedCourt(c) { return !!c && !c.verified && (c.seed || c.unverified || !!c.importKey); }
function seedCourts() {
  return ACCRA_CLUBS.map(k => ({ id: 'seed_' + k.key, seed: true, unverified: true, importKey: k.key, status: 'approved',
    sports: k.sports, name: k.name, address: k.address, lat: k.lat, lng: k.lng, surface: k.surface, cover: k.cover, courtCount: k.courtCount,
    contactPhone: k.contactPhone || '', notes: k.notes, thumb: '', photoCount: 0, hours: '', lights: false }));
}
function withSeedCourts(list) {
  list = Array.isArray(list) ? list : [];
  const have = new Set(), names = new Set();
  list.forEach(c => { if (c.seed) return; if (c.importKey) have.add(c.importKey); if (c.id && String(c.id).startsWith('seed_')) have.add(String(c.id).slice(5)); names.add(String(c.name || '').toLowerCase()); });
  const extra = seedCourts().filter(c => !have.has(c.importKey) && !names.has(c.name.toLowerCase()));
  return list.filter(c => !c.seed).concat(extra);
}
if (typeof scopeData === 'function') {
  const _sd = scopeData;
  scopeData = function (kinds) {
    if (!kinds || kinds.includes('courts')) S.raw.courts = withSeedCourts(S.raw.courts);
    return _sd.apply(this, arguments);
  };
}
const _ccr = courtClaimReportHTML;
courtClaimReportHTML = function (c) {
  if (!c || !isUnverifiedCourt(c)) return _ccr(c);
  const note = '<div class="court-unv">' + ico('info') + '<span class="grow"><b>Unverified</b><small>These details come from the club\'s public pages and haven\'t been checked yet. The pin is near the area, not the exact spot.</small></span></div>';
  if (S.isAdmin) return note + '<div class="court-foot"><button class="btn btn--primary btn--block" data-act="court-verify" data-id="' + esc(c.id) + '">' + ico('check') + ' Verify this court</button>' +
    '<p class="muted small center mt-s">After verifying, you can edit the details and move the pin with Edit court.</p></div>';
  return note + (c.seed ? '' : _ccr(c));
};
ACT['court-verify'] = async (el) => {
  if (!S.isAdmin) return;
  const c = courtById(el.dataset.id); if (!c) return;
  if (!(await confirmSheet('Verify ' + c.name + '?', 'Only verify once you have checked the details and the pin with the club or in person.', 'Verify'))) return;
  await busy(el, async () => {
    try {
      if (c.seed) {
        await col('courts').doc(c.id).set({ sports: c.sports, name: c.name, address: c.address, lat: c.lat, lng: c.lng, surface: c.surface, cover: c.cover, courtCount: c.courtCount,
          contactName: '', contactPhone: c.contactPhone || '', notes: String(c.notes || '').replace(' Pin is near the area: drag it to the exact spot.', ''), thumb: '', photoCount: 0, hours: '', lights: false,
          status: 'approved', importKey: c.importKey, verified: true, unverified: false, managerId: null, submittedBy: S.me.uid, createdAt: FV.serverTimestamp() });
      } else await col('courts').doc(c.id).update({ verified: true, unverified: false });
      if (typeof logAdmin === 'function') logAdmin('court-edit', 'court', c.id, c.name + ' verified');
      toast(c.name + ' is verified', 'ok');
    } catch (e) { toast(typeof friendlyErr === 'function' ? friendlyErr(e) : 'Could not verify', 'error'); }
  });
};
