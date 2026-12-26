/* ============================================================
   RUBIX TENNIS — sports.js (v8.1)
   Tennis, Padel and Pickleball in one app.
   - The player picks a sport on the front page after signing in. Inside, the app shows
     RUBIX TENNIS, RUBIX PADEL or RUBIX PICKLE, with that sport's own levels, rankings,
     courts, players, requests, communities, coaches and hitters.
   - Old records without a sport count as tennis.
   - Scoring for each sport: tennis and padel games/sets/tie-breaks (padel's golden point),
     pickleball games to 11/15/21 with side-out or rally scoring, singles or doubles.
   Loaded after the other app files so it can upgrade their functions.
   ============================================================ */

const SPORTS = {
  tennis: {
    id: 'tennis', name: 'Tennis', brand: 'RUBIX TENNIS', word: 'TENNIS', osm: 'tennis', court: 'Tennis court',
    singles: true, doubles: true, doublesOnly: false,
    level: { min: 1, max: 7, step: 0.5, def: 3.5, scale: 'NTRP' },
    blurb: 'Singles and doubles on the courts you know.'
  },
  padel: {
    id: 'padel', name: 'Padel', brand: 'RUBIX PADEL', word: 'PADEL', osm: 'padel', court: 'Padel court',
    singles: false, doubles: true, doublesOnly: true,
    level: { min: 0, max: 7, step: 0.5, def: 1.5, scale: 'Padel level 0–7' },
    blurb: 'Always doubles, in a glass court where the walls are in play.'
  },
  pickle: {
    id: 'pickle', name: 'Pickleball', brand: 'RUBIX PICKLE', word: 'PICKLE', osm: 'pickleball', court: 'Pickleball court',
    singles: true, doubles: true, doublesOnly: false,
    level: { min: 2, max: 8, step: 0.5, def: 2.5, scale: 'DUPR-style 2.0–8.0' },
    blurb: 'Quick games to 11 on a small court with a no-volley kitchen.'
  }
};
const SPORT_IDS = ['tennis', 'padel', 'pickle'];
const SPORT_FROM_NAME = { Tennis: 'tennis', Padel: 'padel', Pickleball: 'pickle' };

/* ---------- which sport the app is showing ---------- */
S.sport = (() => { try { return localStorage.getItem('rubix-sport') || 'tennis'; } catch (e) { return 'tennis'; } })();
if (!SPORTS[S.sport]) S.sport = 'tennis';
S.raw = { chats: [], players: new Map(), matches: [], openRequests: [], myRequests: [], courts: [], communities: [], presence: new Map(), coaches: new Map(), hitters: [] };
S.osmBySport = {};

function sportOf(d) { return (d && d.sport) || 'tennis'; }
function curSport() { return S.sport === 'all' ? 'tennis' : S.sport; }
function SP(id) { return SPORTS[id || curSport()] || SPORTS.tennis; }
function inSport(d) { return S.sport === 'all' || sportOf(d) === S.sport; }
function courtSportsOf(c) { return c && c.sports && c.sports.length ? c.sports : c && c.sport ? [c.sport] : ['tennis']; }
function courtInSport(c) { return S.sport === 'all' || courtSportsOf(c).includes(S.sport); }
function sportsOf(p) { return p && Array.isArray(p.sports) && p.sports.length ? p.sports : ['tennis']; }
function playsSport(p, s) { s = s || S.sport; return s === 'all' || sportsOf(p).includes(s); }
function levelIn(p, s) {
  s = s || curSport();
  if (!p) return '';
  if (s === 'tennis') return p.level;
  const v = (p.levels || {})[s];
  return v == null || v === '' ? '' : v;
}
function lvlTag() { return curSport() === 'tennis' ? 'NTRP' : 'Level'; }
function mySports() { return sportsOf(S.meRaw || S.me); }
function sportLevelLabel(s, v) {
  const n = parseFloat(v);
  if (isNaN(n)) return 'Not set';
  if (s === 'tennis') return typeof levelLabel === 'function' ? levelLabel(v) : '';
  if (s === 'padel') return n < 1 ? 'New to padel' : n < 2.5 ? 'Improver' : n < 3.5 ? 'Intermediate' : n < 4.5 ? 'Advanced' : n < 5.5 ? 'Competitive' : 'Elite';
  return n < 2.5 ? 'New to pickleball' : n < 3.5 ? 'Developing' : n < 4.5 ? 'Intermediate–advanced' : n < 5.5 ? 'Advanced' : 'Expert';
}
const LEVEL_HELP = {
  tennis: [['1.0–2.0', 'Just starting, learning to rally'], ['2.5–3.0', 'Can rally, working on consistency'], ['3.5–4.0', 'Reliable strokes, plays matches'], ['4.5+', 'Strong club or tournament player']],
  padel: [['0–1', 'New to padel'], ['1.5–2.5', 'Rallies, starting to use the walls'], ['3–3.5', 'Uses the walls well, volleys, lobs'], ['4–4.5', 'Bandeja, víbora, plays tactically'], ['5+', 'Tournament player']],
  pickle: [['2.0–2.5', 'New, learning rules and the kitchen'], ['3.0', 'Dinks, learning the third-shot drop'], ['3.5–4.0', 'Consistent drops and resets, good teamwork'], ['4.5+', 'Fast hands, tournament level']]
};

/* ---------- keep each sport's data apart ---------- */
function sportViewPlayers() {
  const s = curSport();
  S.raw.players = new Map(S.players);
  if (s !== 'tennis') S.players.forEach((p, k) => { const lv = levelIn(p, s); S.players.set(k, Object.assign({}, p, { level: lv === '' ? '–' : lv, tennisLevel: p.level })); });
  if (S.me) { S.meRaw = S.me; if (s !== 'tennis') { const lv = levelIn(S.me, s); S.me = Object.assign({}, S.me, { level: lv === '' ? '–' : lv, tennisLevel: S.meRaw.level }); } }
  // v8.2: each sport only shows its own players (lookups by id still find everyone, see playerById)
  if (S.sport !== 'all') S.players.forEach((p, k) => { if ((!S.me || k !== S.me.uid) && !sportsOf(p).includes(s)) S.players.delete(k); });
}
/* which sport a chat belongs to: its own tag, its community, the end of a direct chat's id, else tennis */
function chatSport(c) {
  if (!c) return 'tennis';
  if (c.sport) return c.sport;
  if (c.kind === 'community') { const cm = (S.raw.communities || []).find(x => x.id === c.communityId); if (cm) return sportOf(cm); }
  const m = /^dm_.*_(padel|pickle)$/.exec(c.id || ''); if (m) return m[1];
  return 'tennis';
}
if (typeof playerById === 'function') {
  const _playerById = playerById;
  playerById = function (uid) { return _playerById(uid) || (uid && S.raw && S.raw.players && S.raw.players.get(uid)) || null; };
}
function scopeData(kinds) {
  const all = !kinds;
  const want = (k) => all || kinds.includes(k);
  if (want('players') && S.raw.players.size) { S.players = new Map(S.raw.players); if (S.meRaw) S.me = S.meRaw; sportViewPlayers(); }
  if (want('matches')) { S.matches = S.raw.matches.filter(inSport); if (typeof recomputeRatings === 'function') recomputeRatings(); }
  if (want('requests')) S.openRequests = S.raw.openRequests.filter(inSport);
  if (want('myRequests')) S.myRequests = S.raw.myRequests.filter(inSport);
  if (want('courts')) S.courts = S.raw.courts.filter(courtInSport);
  if (want('communities')) S.communities = S.raw.communities.filter(inSport);
  if (want('presence')) S.presence = new Map(Array.from(S.raw.presence).filter(([, p]) => inSport(p)));
  if (want('coaches')) S.coaches = new Map(Array.from(S.raw.coaches).filter(([, c]) => S.sport === 'all' || courtSportsOf(c).includes(S.sport)));
  if (want('hitters')) S.hitters = S.raw.hitters.filter(inSport);
  if (want('chats') && S.raw.chats) S.chats = S.raw.chats.filter(c => S.sport === 'all' || chatSport(c) === S.sport);
  if (want('osm')) S.osmCourts = S.sport === 'all' ? [].concat(...Object.values(S.osmBySport)) : (S.osmBySport[S.sport] || []);
}

/* ---------- switching sport ---------- */
function setSport(s, opts) {
  opts = opts || {};
  if (s !== 'all' && !SPORTS[s]) return;
  const changed = s !== S.sport;
  S.sport = s;
  if (s !== 'all') { try { localStorage.setItem('rubix-sport', s); } catch (e) {} }
  try { sessionStorage.setItem('rubix-sport-picked', '1'); } catch (e) {}
  if (typeof OSM !== 'undefined') OSM.lastCenter = null;
  scopeData();
  paintSportBrand();
  if (changed && S.available && S.me && s !== 'all') {
    // you're available for the sport you're looking at
    col('presence').doc(S.me.uid).set({ sport: s, level: S.me.level || '', updatedAt: FV.serverTimestamp() }, { merge: true }).catch(() => {});
  }
  ['players', 'matches', 'requests', 'myRequests', 'presence', 'courts', 'communities', 'coaches', 'hitters', 'chats', 'calls', 'notifs', 'sport'].forEach(k => emit(k));
  if (opts.go) navigate(opts.go);
}
function paintSportBrand() {
  const sp = S.sport === 'all' ? null : SP();
  document.title = sp ? sp.brand : 'RUBIX TENNIS · Admin';
  document.documentElement.setAttribute('data-sport', S.sport);
  $$('.brand-sport').forEach(b => { b.innerHTML = sportBrandInner(); });
}
function sportBrandInner() {
  const sp = S.sport === 'all' ? { word: 'ALL SPORTS' } : SP();
  return '<img class="brand__logo" src="logo-sm.png" alt="">RUBIX <b>' + sp.word + '</b>' + ico('chevDown', 'ico--xs');
}
function sportBrandHTML(extraClass) {
  return '<button type="button" class="brand brand-sport ' + (extraClass || '') + '" data-act="sport-switch" aria-label="Change sport">' + sportBrandInner() + '</button>';
}

/* ---------- court drawings for the sport cards ---------- */
function sportCourtSVG(s) {
  if (s === 'padel') return '<svg viewBox="0 0 120 200" aria-hidden="true"><rect x="4" y="4" width="112" height="192" rx="6" fill="#1D5FA8"/>' +
    '<rect x="4" y="4" width="112" height="192" rx="6" fill="none" stroke="#bfe3ff" stroke-width="4" opacity=".65"/>' +
    '<rect x="14" y="14" width="92" height="172" fill="none" stroke="#fff" stroke-width="2"/><line x1="14" y1="100" x2="106" y2="100" stroke="#fff" stroke-width="3"/>' +
    '<line x1="14" y1="45" x2="106" y2="45" stroke="#fff" stroke-width="2"/><line x1="14" y1="155" x2="106" y2="155" stroke="#fff" stroke-width="2"/><line x1="60" y1="45" x2="60" y2="155" stroke="#fff" stroke-width="2"/>' +
    '<rect x="4" y="4" width="18" height="40" fill="#bfe3ff" opacity=".35"/><rect x="98" y="4" width="18" height="40" fill="#bfe3ff" opacity=".35"/><rect x="4" y="156" width="18" height="40" fill="#bfe3ff" opacity=".35"/><rect x="98" y="156" width="18" height="40" fill="#bfe3ff" opacity=".35"/></svg>';
  if (s === 'pickle') return '<svg viewBox="0 0 120 200" aria-hidden="true"><rect x="4" y="4" width="112" height="192" rx="6" fill="#2E7D5B"/>' +
    '<rect x="22" y="22" width="76" height="156" fill="#3B82C4"/><rect x="22" y="78" width="76" height="44" fill="#F0B429"/>' +
    '<rect x="22" y="22" width="76" height="156" fill="none" stroke="#fff" stroke-width="2"/><line x1="22" y1="100" x2="98" y2="100" stroke="#fff" stroke-width="3"/>' +
    '<line x1="22" y1="78" x2="98" y2="78" stroke="#fff" stroke-width="2"/><line x1="22" y1="122" x2="98" y2="122" stroke="#fff" stroke-width="2"/><line x1="60" y1="22" x2="60" y2="78" stroke="#fff" stroke-width="2"/><line x1="60" y1="122" x2="60" y2="178" stroke="#fff" stroke-width="2"/></svg>';
  return '<svg viewBox="0 0 120 200" aria-hidden="true"><rect x="4" y="4" width="112" height="192" rx="6" fill="#C0582F"/>' +
    '<rect x="14" y="14" width="92" height="172" fill="none" stroke="#fff" stroke-width="2"/><line x1="25" y1="14" x2="25" y2="186" stroke="#fff" stroke-width="2"/><line x1="95" y1="14" x2="95" y2="186" stroke="#fff" stroke-width="2"/>' +
    '<line x1="14" y1="100" x2="106" y2="100" stroke="#fff" stroke-width="3"/><line x1="25" y1="58" x2="95" y2="58" stroke="#fff" stroke-width="2"/><line x1="25" y1="142" x2="95" y2="142" stroke="#fff" stroke-width="2"/><line x1="60" y1="58" x2="60" y2="142" stroke="#fff" stroke-width="2"/></svg>';
}

/* ---------- the front page: pick a sport ---------- */
function sportCounts(s) {
  const fresh = Array.from(S.raw.presence.values()).filter(p => sportOf(p) === s && typeof presenceFresh === 'function' && presenceFresh(p)).length;
  const live = S.raw.matches.filter(m => sportOf(m) === s && m.status === 'live').length;
  return { fresh, live };
}
function mountSportPicker(el) {
  document.body.classList.add('route-sports');
  const paint = () => {
    const mine = mySports();
    el.innerHTML = '<div class="sp-page">' +
      '<div class="sp-head"><img src="logo.png" alt="" class="sp-logo"><div><div class="sp-hello">' + (S.me ? 'Hi ' + esc(firstName(S.meRaw || S.me)) + ',' : 'Welcome,') + '</div><h1>What are you playing today?</h1></div></div>' +
      '<div class="sp-cards">' + SPORT_IDS.map(s => {
        const sp = SPORTS[s], c = sportCounts(s), on = mine.includes(s);
        return '<button type="button" class="sp-card sp-card--' + s + (s === S.sport ? ' is-last' : '') + '" data-act="sport-pick" data-s="' + s + '">' +
          '<span class="sp-card__court">' + sportCourtSVG(s) + '</span>' +
          '<span class="sp-card__txt"><b>' + esc(sp.brand) + '</b><small>' + esc(sp.blurb) + '</small>' +
          '<span class="sp-card__meta">' + (on ? '<em>Your level ' + esc(String(levelIn(S.meRaw || S.me, s) || '–')) + '</em>' : '<em class="is-new">Tap to start</em>') +
          (c.fresh ? '<i><span class="dot dot--on"></span>' + c.fresh + ' available</i>' : '') + (c.live ? '<i>' + c.live + ' live</i>' : '') + '</span></span>' +
          ico('chev') + '</button>';
      }).join('') + '</div>' +
      '<p class="sp-note">You can switch sport any time from the top of the app.</p>' +
      '<footer class="sp-foot"><span>RUBIX TENNIS</span><span class="sp-foot__dot">·</span><span>Courtesy of Prince YB, Legon Tennis Court</span></footer>' +
    '</div>';
  };
  paint();
  const off = onData(k => { if (['presence', 'matches', 'players'].includes(k)) paint(); });
  return () => { off(); document.body.classList.remove('route-sports'); };
}

/* first time in a sport: ask the level (it starts their rating in that sport) */
function openSportLevel(s, done) {
  const sp = SPORTS[s], L = sp.level, me = S.meRaw || S.me;
  let v = parseFloat(levelIn(me, s)); if (isNaN(v)) v = L.def;
  const others = mySports().filter(x => x !== s && followsSportAlerts(me, x)).map(x => SPORTS[x].name.toLowerCase());
  const m = openSheet(
    '<div class="sp-lvl"><span class="sp-lvl__court">' + sportCourtSVG(s) + '</span><div><h3 class="sheet-title">Set up ' + esc(sp.brand) + '</h3>' +
    '<p class="sheet-sub">A short setup the first time you open ' + esc(sp.name.toLowerCase()) + '. Your other sports stay as they are.</p></div></div>' +
    '<label class="label">Your ' + esc(sp.name.toLowerCase()) + ' level</label>' +
    '<div class="sp-lvl__val"><b id="spl-v">' + v.toFixed(1) + '</b><span id="spl-l">' + esc(sportLevelLabel(s, v)) + '</span></div>' +
    '<input type="range" class="sp-range" id="spl-r" min="' + L.min + '" max="' + L.max + '" step="' + L.step + '" value="' + v + '" aria-label="' + esc(sp.name) + ' level">' +
    '<div class="sp-range__ends"><span>' + L.min.toFixed(1) + '</span><span>' + esc(L.scale) + '</span><span>' + L.max.toFixed(1) + '</span></div>' +
    '<div class="sp-help">' + LEVEL_HELP[s].map(([a, b]) => '<div><b>' + a + '</b><span>' + esc(b) + '</span></div>').join('') + '</div>' +
    '<label class="x8-switchrow sp-alerts"><span class="sp-mini">' + sportCourtSVG(s) + '</span><span class="grow"><b>' + esc(sp.brand) + ' alerts</b>' +
      '<small class="x8-sub">Requests, results, reminders and chats for ' + esc(sp.name.toLowerCase()) + '.' + (others.length ? ' Your ' + esc(others.join(' and ')) + ' alerts stay on.' : '') + '</small></span>' +
      '<input type="checkbox" class="x8-switch" id="spl-al" checked></label>' +
    '<button class="btn btn--dark btn--block btn--lg mt" id="spl-go">Start playing ' + esc(sp.name.toLowerCase()) + '</button>' +
    '<button class="btn btn--ghost btn--block mt-s" id="spl-no">Not now</button>');
  const r = $('#spl-r', m.el);
  r.oninput = () => { const x = parseFloat(r.value); $('#spl-v', m.el).textContent = x.toFixed(1); $('#spl-l', m.el).textContent = sportLevelLabel(s, x); };
  $('#spl-no', m.el).onclick = () => m.close();
  $('#spl-go', m.el).onclick = (e) => busy(e.currentTarget, async () => {
    const x = parseFloat(r.value).toFixed(1), alerts = $('#spl-al', m.el).checked;
    const upd = { sports: FV.arrayUnion(s), updatedAt: FV.serverTimestamp() };
    if (s === 'tennis') upd.level = x; else upd['levels.' + s] = x;
    // v8.2: the player chooses whether this sport sends alerts; the others are kept as they were
    const on = (me && me.notif && Array.isArray(me.notif.sports)) ? me.notif.sports.slice() : sportsOf(me).slice();
    upd['notif.sports'] = alerts ? Array.from(new Set(on.concat(s))) : on.filter(x2 => x2 !== s);
    try { await col('players').doc(S.me.uid).update(upd); m.close(); done && done(); }
    catch (err) { toast(friendlyError(err), 'error'); }
  });
}
function enterSport(s, go) {
  const p = S.meRaw || S.me;
  const known = sportsOf(p).includes(s) && (s === 'tennis' || levelIn(p, s) !== '');
  if (known) { setSport(s, { go: go || '#/discover' }); return; }
  openSportLevel(s, () => setSport(s, { go: go || '#/discover' }));
}
function openSportSwitch() {
  // v8.2: tap a sport, then confirm, so a stray tap never changes sport
  const mine = mySports(), me = S.meRaw || S.me;
  let pick = S.sport === 'all' ? '' : S.sport;
  const m = openSheet('<h3 class="sheet-title">Switch sport</h3><p class="sheet-sub">Each sport has its own players, chats and alerts. The shop is shared.</p><div class="sp-switch">' + SPORT_IDS.map(s => {
    const sp = SPORTS[s];
    return '<button type="button" class="sp-row' + (s === pick ? ' is-on' : '') + '" data-s="' + s + '"><span class="sp-row__court">' + sportCourtSVG(s) + '</span>' +
      '<span class="grow"><b>' + esc(sp.brand) + '</b><small>' + (s === S.sport ? 'You are here' : mine.includes(s) ? 'Your level ' + esc(String(levelIn(me, s) || '–')) : 'Not set up yet') + '</small></span>' +
      '<span class="sp-radio"></span></button>';
  }).join('') + '</div>' +
    '<button class="btn btn--dark btn--block btn--lg mt" id="sps-go" disabled>Choose a sport</button>' +
    (S.isAdmin ? '<button class="btn btn--ghost btn--block mt-s" data-all="1">' + ico('settings') + ' Admin: all sports</button>' : ''));
  const go = $('#sps-go', m.el);
  const paint = () => {
    $$('.sp-row', m.el).forEach(b => b.classList.toggle('is-on', b.dataset.s === pick));
    const same = !pick || pick === S.sport;
    go.disabled = same;
    go.textContent = same ? 'You are in ' + (SPORTS[S.sport] ? SPORTS[S.sport].brand : 'all sports') : mine.includes(pick) ? 'Go to ' + SPORTS[pick].brand : 'Set up ' + SPORTS[pick].brand;
  };
  paint();
  m.el.addEventListener('click', (e) => {
    if (e.target.closest('[data-all]')) { m.close(); setSport('all', { go: '#/admin' }); return; }
    const b = e.target.closest('.sp-row'); if (b) { pick = b.dataset.s; paint(); return; }
    if (e.target.closest('#sps-go') && pick && pick !== S.sport) { m.close(); enterSport(pick, /^#\/admin/.test(location.hash) ? '#/admin' : null); }
  });
}
Object.assign(ACT, {
  'sport-pick': (el) => enterSport(el.dataset.s),
  'sport-switch': () => openSportSwitch()
});

/* the front page shows once each time RUBIX is opened (not on shared links like #/g/… or #/player/…) */
function needsSportPick() {
  if (!S.me || !S.me.profileComplete) return false;
  let picked = null; try { picked = sessionStorage.getItem('rubix-sport-picked'); } catch (e) {}
  if (picked) return false;
  const h = location.hash || '#/discover';
  return h === '#/discover' || h === '#/' || h === '#';
}

/* ============================================================
   DOUBLES TEAMS
   Team A = p1 (+ p1b), team B = p2 (+ p2b). p1 is whoever started the match.
   ============================================================ */
function teamOf(m, i) { return (i === 0 ? [m.p1, m.p1b] : [m.p2, m.p2b]).filter(Boolean); }
function isDoublesMatch(m) { return !!(m && (m.p1b || m.p2b)); }
function inMatch(m, u) { return !!u && (m.p1 === u || m.p2 === u || m.p1b === u || m.p2b === u); }
function sideOf(m, u) { return teamOf(m, 0).includes(u) ? 0 : teamOf(m, 1).includes(u) ? 1 : -1; }
function pFor(m, u) { return playerById(u) || { uid: u, name: u === m.p1 ? m.p1Name : u === m.p2 ? m.p2Name : u === m.p1b ? m.p1bName : m.p2bName || 'Player' }; }
function teamName(m, i, full) {
  const t = teamOf(m, i).map(u => pFor(m, u));
  return t.map(p => full ? p.name : firstName(p)).join(' & ');
}
function teamAvatars(m, i, size) {
  const t = teamOf(m, i).map(u => pFor(m, u));
  return t.length > 1 ? '<span class="av-pair">' + t.map(p => avatarHTML(p, size)).join('') + '</span>' : avatarHTML(t[0], size);
}
function opponentsOf(m, u) { const s = sideOf(m, u); return s < 0 ? [] : teamOf(m, 1 - s); }

pendingConfirmations = function () {
  if (!S.me) return [];
  return S.matches.filter(m => m.status === 'awaiting_confirm' && inMatch(m, S.me.uid) && sideOf(m, S.me.uid) !== sideOf(m, m.reportedBy));
};

/* ratings: Elo per sport; in doubles each player moves by the team result (team rating = average) */
recomputeRatings = function () {
  const verified = S.matches.filter(m => m.status === 'verified' && m.winner != null)
    .sort((a, b) => toMs(a.finishedAt || a.createdAt) - toMs(b.finishedAt || b.createdAt));
  const weekAgo = nowMs() - 7 * 86400000;
  const rating = new Map(), stats = new Map(), delta = new Map();
  let weekSnapshot = null;
  const st = (uid) => { if (!stats.has(uid)) stats.set(uid, { played: 0, wins: 0, losses: 0, streak: 0, best: 0 }); return stats.get(uid); };
  const r = (u) => rating.get(u) || BASE_RATING;
  verified.forEach(m => {
    if (!weekSnapshot && toMs(m.finishedAt || m.createdAt) > weekAgo) weekSnapshot = new Map(rating);
    const A = teamOf(m, 0), B = teamOf(m, 1);
    const ra = A.reduce((t, u) => t + r(u), 0) / A.length, rb = B.reduce((t, u) => t + r(u), 0) / B.length;
    const ea = 1 / (1 + Math.pow(10, (rb - ra) / 400));
    const sa = m.winner === 0 ? 1 : 0;
    const da = Math.round(32 * (sa - ea));
    const d = {};
    A.forEach(u => { rating.set(u, r(u) + da); d[u] = da; });
    B.forEach(u => { rating.set(u, r(u) - da); d[u] = -da; });
    delta.set(m.id, d);
    A.concat(B).forEach(u => {
      const won = (A.includes(u) ? sa === 1 : sa === 0), s = st(u); s.played++;
      if (won) { s.wins++; s.streak = s.streak >= 0 ? s.streak + 1 : 1; s.best = Math.max(s.best, s.streak); }
      else { s.losses++; s.streak = s.streak <= 0 ? s.streak - 1 : -1; }
    });
  });
  if (!weekSnapshot) weekSnapshot = new Map(rating);
  const rankOf = (map) => {
    const ids = Array.from(S.players.values()).filter(p => playsSport(p) || stats.has(p.uid)).map(p => p.uid);
    const sorted = ids.sort((x, y) => (map.get(y) || BASE_RATING) - (map.get(x) || BASE_RATING));
    const out = new Map(); sorted.forEach((id, i) => out.set(id, i + 1)); return out;
  };
  S.ratings = { rating, stats, delta, weekAgoRank: rankOf(weekSnapshot) };
};
const _generalRanking = generalRanking;
generalRanking = function () { return _generalRanking().filter(p => playsSport(p) || statsOf(p.uid).played); };

/* ============================================================
   SCORING FOR EACH SPORT
   fmt (saved on the match): { sport, setTo, tbTo, superTB, tbOnly, golden, to, rally, doubles }
   ============================================================ */
const FORMATS = {
  tennis: [
    { id: 'bo3', label: 'Best of 3 sets · tie-break to 7 at 6–6', bestOf: 3, fmt: {} },
    { id: 'bo3stb', label: 'Best of 3 · match tie-break to 10 instead of a 3rd set', bestOf: 3, fmt: { superTB: true } },
    { id: 'set1', label: '1 set to 6 · tie-break to 7', bestOf: 1, fmt: {} },
    { id: 'set1tb10', label: '1 set to 6 · tie-break to 10 at 6–6', bestOf: 1, fmt: { tbTo: 10 } },
    { id: 'tb7', label: 'Tie-break only, to 7', bestOf: 1, fmt: { tbOnly: 7 } },
    { id: 'tb10', label: 'Match tie-break only, to 10', bestOf: 1, fmt: { tbOnly: 10 } },
    { id: 'bo5', label: 'Best of 5 sets', bestOf: 5, fmt: {} }
  ],
  padel: [
    { id: 'bo3', label: 'Best of 3 sets · tie-break to 7 at 6–6', bestOf: 3, fmt: {} },
    { id: 'bo3stb', label: 'Best of 3 · super tie-break to 10 as the 3rd set', bestOf: 3, fmt: { superTB: true } },
    { id: 'set1', label: '1 set to 6 · tie-break to 7', bestOf: 1, fmt: {} },
    { id: 'tb10', label: 'Super tie-break only, to 10', bestOf: 1, fmt: { tbOnly: 10 } },
    { id: 'tb7', label: 'Tie-break only, to 7', bestOf: 1, fmt: { tbOnly: 7 } }
  ],
  pickle: [
    { id: 'g11', label: '1 game to 11 (win by 2)', bestOf: 1, fmt: { to: 11 } },
    { id: 'bo3g11', label: 'Best of 3 games to 11', bestOf: 3, fmt: { to: 11 } },
    { id: 'g15', label: '1 game to 15', bestOf: 1, fmt: { to: 15 } },
    { id: 'g21', label: '1 game to 21', bestOf: 1, fmt: { to: 21 } }
  ]
};
function fmtLabel(m) {
  const f = (m && m.fmt) || {}, s = f.sport || sportOf(m);
  if (s === 'pickle') return (m.bestOf > 1 ? 'Best of ' + m.bestOf + ' games' : '1 game') + ' to ' + (f.to || 11) + (f.rally ? ' · rally scoring' : '');
  if (f.tbOnly) return (f.tbOnly === 10 ? 'Match tie-break' : 'Tie-break') + ' to ' + f.tbOnly + (f.golden ? ' · golden point' : '');
  return (m.bestOf === 1 ? '1 set' : 'Best of ' + (m.bestOf || 3)) + (f.superTB ? ' · match TB to 10' : '') + (f.tbTo === 10 ? ' · TB to 10' : '') + (f.golden ? ' · golden point' : '');
}

newScore = function (bestOf, server, fmt) {
  fmt = fmt || { sport: 'tennis' };
  const s = { sets: [[0, 0]], pts: [0, 0], tb: false, server: server || 0, bestOf: bestOf || 3, finished: false, winner: null, tbFirstServer: null, fmt, stb: false, stbSet: null, sn: 1, gs: server || 0 };
  if (fmt.tbOnly) { s.tb = true; s.stb = true; s.stbSet = 0; s.tbFirstServer = s.server; s.bestOf = 1; }
  if (fmt.sport === 'pickle' && fmt.doubles && !fmt.rally) s.sn = 2; // the first serving team starts on its second server: "0-0-2"
  return s;
};
scoreFromDoc = function (d) {
  return {
    sets: (d.sets && d.sets.length ? d.sets : [{ a: 0, b: 0 }]).map(s => [s.a || 0, s.b || 0]),
    pts: [d.ptsA || 0, d.ptsB || 0], tb: !!d.tiebreak, server: d.server || 0, bestOf: d.bestOf || 3,
    finished: d.status !== 'live', winner: d.winner == null ? null : d.winner, tbFirstServer: d.tbFirstServer == null ? null : d.tbFirstServer,
    fmt: Object.assign({ sport: sportOf(d) }, d.fmt || {}), stb: !!d.stb, stbSet: d.stbSet == null ? null : d.stbSet, sn: d.pkSn || 1, gs: d.pkGs == null ? 0 : d.pkGs
  };
};
scoreToDoc = function (s) {
  return { sets: s.sets.map(([a, b]) => ({ a, b })), ptsA: s.pts[0], ptsB: s.pts[1], tiebreak: s.tb, server: s.server, bestOf: s.bestOf, winner: s.winner, tbFirstServer: s.tbFirstServer,
    stb: !!s.stb, stbSet: s.stbSet == null ? null : s.stbSet, pkSn: s.sn || 1, pkGs: s.gs || 0 };
};
scorePoint = function (s0, i) {
  const s = JSON.parse(JSON.stringify(s0));
  if (s.finished) return s;
  const f = s.fmt || {};
  if (f.sport === 'pickle') return pkPoint(s, i);
  const o = 1 - i;
  s.pts[i]++;
  if (s.tb) {
    const to = s.stb ? (f.tbOnly || 10) : (f.tbTo || 7);
    if (s.pts[i] >= to && s.pts[i] - s.pts[o] >= 2) { if (s.stb) winSuperTB(s, i); else winGame(s, i); }
    else if ((s.pts[0] + s.pts[1]) % 2 === 1) s.server = 1 - s.server;
  } else {
    const won = f.golden ? (s.pts[i] >= 4 && (s.pts[i] - s.pts[o] >= 2 || s.pts[o] >= 3)) : (s.pts[i] >= 4 && s.pts[i] - s.pts[o] >= 2);
    if (won) winGame(s, i);
  }
  return s;
};
winGame = function (s, i) {
  const f = s.fmt || {}, to = f.setTo || 6, o = 1 - i, set = s.sets[s.sets.length - 1];
  set[i]++;
  const wasTb = s.tb;
  s.pts = [0, 0]; s.tb = false;
  s.server = wasTb && s.tbFirstServer != null ? 1 - s.tbFirstServer : 1 - s.server;
  if ((set[i] >= to && set[i] - set[o] >= 2) || set[i] === to + 1) setWon(s, i);
  else if (set[0] === to && set[1] === to) { s.tb = true; s.tbFirstServer = s.server; }
};
function setWon(s, i) {
  const o = 1 - i, need = Math.ceil(s.bestOf / 2);
  const won = s.sets.filter(x => x[i] > x[o]).length, lost = s.sets.filter(x => x[o] > x[i]).length;
  if (won >= need) { s.finished = true; s.winner = i; return; }
  s.sets.push([0, 0]);
  if ((s.fmt || {}).superTB && won === need - 1 && lost === need - 1) { s.tb = true; s.stb = true; s.stbSet = s.sets.length - 1; s.tbFirstServer = s.server; }
}
function winSuperTB(s, i) {
  const set = s.sets[s.sets.length - 1];
  set[0] = s.pts[0]; set[1] = s.pts[1];
  s.pts = [0, 0]; s.tb = false; s.stb = false;
  const o = 1 - i, need = Math.ceil(s.bestOf / 2), won = s.sets.filter(x => x[i] > x[o]).length;
  if (won >= need || (s.fmt || {}).tbOnly) { s.finished = true; s.winner = i; } else s.sets.push([0, 0]);
}
/* pickleball: games to 11/15/21, win by 2. Side-out scoring (only the serving side scores; in doubles both
   partners serve before a side out, except at the very start), or rally scoring (every rally scores). */
function pkPoint(s, i) {
  const f = s.fmt || {}, o = 1 - i, g = s.sets[s.sets.length - 1];
  if (f.rally) { g[i]++; s.server = i; s.sn = 1; }
  else if (i === s.server) g[i]++;
  else if (f.doubles && s.sn === 1) s.sn = 2;
  else { s.server = i; s.sn = 1; }
  const to = f.to || 11;
  if (g[i] >= to && g[i] - g[o] >= 2) {
    const won = s.sets.filter(x => x[i] > x[o]).length;
    if (won >= Math.ceil(s.bestOf / 2)) { s.finished = true; s.winner = i; }
    else { s.sets.push([0, 0]); s.gs = 1 - (s.gs || 0); s.server = s.gs; s.sn = f.doubles && !f.rally ? 2 : 1; }
  }
  return s;
}
pointLabel = function (s, i) {
  const f = s.fmt || {};
  if (f.sport === 'pickle') return String(s.sets[s.sets.length - 1][i]);
  if (s.tb) return String(s.pts[i]);
  const a = s.pts[i], b = s.pts[1 - i];
  if (a >= 3 && b >= 3) return f.golden ? '40' : a === b ? '40' : a > b ? 'AD' : '40';
  return ['0', '15', '30', '40'][Math.min(a, 3)];
};
function pkCall(s) { // what the server says before serving, e.g. "4-2-1"
  const g = s.sets[s.sets.length - 1], me = g[s.server], them = g[1 - s.server];
  return me + '-' + them + ((s.fmt || {}).doubles && !(s.fmt || {}).rally ? '-' + (s.sn || 1) : '');
}
scoreLine = function (m, perspectiveUid) {
  const s = scoreFromDoc(m);
  const flip = perspectiveUid && sideOf(m, perspectiveUid) === 1;
  return s.sets.map((x, i) => {
    if (x[0] + x[1] === 0) return '';
    const t = flip ? x[1] + '-' + x[0] : x[0] + '-' + x[1];
    return i === s.stbSet ? '[' + t + ']' : t;
  }).filter(Boolean).join(' ') || '—';
};

/* ============================================================
   SCOREBOARD + MATCH SCREEN (teams and each sport's scoring)
   ============================================================ */
scoreboardHTML = function (m, opts) {
  opts = opts || {};
  const s = scoreFromDoc(m), pk = s.fmt.sport === 'pickle';
  const live = m.status === 'live';
  const status = live ? '<span class="live-tag">LIVE</span>' :
    m.status === 'awaiting_confirm' ? '<span class="badge badge--amber">Awaiting confirmation</span>' :
    m.status === 'verified' ? '<span class="badge badge--green">Verified</span>' :
    m.status === 'disputed' ? '<span class="badge badge--red">Disputed</span>' : '<span class="badge">' + esc(m.status) + '</span>';
  const row = (i) => '<div class="sb__row ' + (s.winner === i && !live ? 'is-win' : '') + '">' +
    teamAvatars(m, i, opts.big ? 'sm' : 'xs') +
    '<div class="sb__name' + (isDoublesMatch(m) ? ' sb__name--pair' : '') + '">' + (isDoublesMatch(m) ? '<span class="sb__pair">' + teamOf(m, i).map(u => '<span>' + esc(firstName(pFor(m, u))) + '</span>').join('') + '</span>' : esc(teamName(m, i, opts.big))) + (live && s.server === i ? '<span class="serve" title="Serving"></span>' : '') + (!live && s.winner === i ? ' ' + ico('check', 'ico--xs') : '') + '</div>' +
    s.sets.map((x, si) => '<div class="sb__set ' + (live && si === s.sets.length - 1 ? 'is-cur' : '') + (si === s.stbSet ? ' is-stb' : '') + '">' + x[i] + '</div>').join('') +
    (live && !pk ? '<div class="sb__pts">' + pointLabel(s, i) + '</div>' : '') + '</div>';
  const sportTag = S.sport === 'all' || opts.sportTag ? '<span class="sb__sport">' + esc(SP(sportOf(m)).name) + '</span>' : '';
  return '<div class="sb ' + (opts.big ? 'sb--big' : '') + '"' + (opts.link ? ' data-act="nav" data-to="#/match/' + m.id + '"' : '') + '>' +
    '<div class="sb__head">' + status + sportTag + '<span>' + esc(m.courtName || 'Friendly') + ' · ' + esc(fmtLabel(m)) + (s.tb && live ? (s.stb ? ' · Match tie-break' : ' · Tie-break') : '') + '</span></div>' +
    row(0) + row(1) +
    (live && pk ? '<div class="sb__call">Score call <b>' + pkCall(s) + '</b></div>' : '') +
    (live && !pk && !s.tb && !s.fmt.golden && s.pts[0] >= 3 && s.pts[0] === s.pts[1] ? '<div class="sb__deuce">DEUCE</div>' : '') +
    (live && !pk && !s.tb && s.fmt.golden && s.pts[0] === 3 && s.pts[1] === 3 ? '<div class="sb__deuce">GOLDEN POINT</div>' : '') +
    '<div class="sb__foot">' + (live ? 'Updated ' + timeAgo(m.updatedAt) : dateShort(m.finishedAt || m.createdAt)) + '</div>' +
  '</div>';
};

mountMatch = function (el, params) {
  const draw = () => {
    const m = S.raw.matches.find(x => x.id === params.id);
    if (!m) { el.innerHTML = '<div class="page">' + pageHead('Match', { back: true }) + emptyCard('live', 'Match not found', 'It may have been deleted.') + '</div>'; return; }
    const me = S.me.uid, mine = inMatch(m, me), side = sideOf(m, me);
    if (m.status === 'live' && !canWatchMatch(m)) { el.innerHTML = '<div class="page page--narrow">' + pageHead('Match', { back: true }) + emptyCard('lock', 'This live match is private', 'You can watch live matches of national-team players and of people you\'ve played with.') + '</div>'; return; }
    const s = scoreFromDoc(m), pk = s.fmt.sport === 'pickle';
    const names = [teamName(m, 0), teamName(m, 1)];
    const d = S.ratings.delta.get(m.id);
    const reporterSide = sideOf(m, m.reportedBy);
    let controls = '';
    if (m.status === 'live' && mine) {
      const lbl = pk && !s.fmt.rally ? 'Won the rally' : 'Point';
      controls = (pk ? '<p class="muted small c">' + (s.fmt.rally ? 'Rally scoring: every rally scores.' : 'Only the serving side scores. Tap whoever won the rally; RUBIX handles side-outs and server 1/2.') + '</p>' : '') +
        '<div class="point-btns"><button class="btn btn--primary btn--xl" data-act="match-point" data-id="' + m.id + '" data-p="0">' + lbl + '<br><b>' + esc(names[0]) + '</b></button>' +
        '<button class="btn btn--primary btn--xl" data-act="match-point" data-id="' + m.id + '" data-p="1">' + lbl + '<br><b>' + esc(names[1]) + '</b></button></div>' +
        '<div class="btn-row mt-s"><button class="btn btn--ghost" data-act="match-undo" data-id="' + m.id + '"' + ((m.undo || []).length ? '' : ' disabled') + '>' + ico('undo') + ' Undo</button>' +
        '<button class="btn btn--ghost" data-act="match-server" data-id="' + m.id + '">Switch server</button>' +
        '<button class="btn btn--ghost" data-act="match-end" data-id="' + m.id + '">End match</button></div>';
    } else if (m.status === 'live') {
      controls = '<div class="watching"><span class="pulse-dot"></span>Watching live · updates automatically</div>';
    } else if (m.status === 'awaiting_confirm') {
      controls = mine && side !== reporterSide
        ? '<div class="notice">' + (isDoublesMatch(m) ? 'The other team' : 'Your opponent') + ' submitted this result. Confirm it to update ratings.</div><div class="btn-row"><button class="btn btn--ghost" data-act="match-dispute" data-id="' + m.id + '">Dispute</button><button class="btn btn--primary" data-act="match-confirm" data-id="' + m.id + '">Confirm result</button></div>'
        : '<div class="notice">Waiting for ' + esc(names[reporterSide === 0 ? 1 : 0]) + ' to confirm. Ratings update once confirmed.</div>' +
          (m.reportedBy === me ? '<button class="btn btn--ghost btn--block" data-act="match-withdraw" data-id="' + m.id + '">Withdraw result</button>' : '');
    } else if (m.status === 'verified' && d) {
      controls = '<div class="rating-change">' + teamOf(m, 0).concat(teamOf(m, 1)).map(u => '<div><span>' + esc(firstName(pFor(m, u))) + '</span><b class="' + (d[u] >= 0 ? 'up' : 'down') + '">' + (d[u] >= 0 ? '+' : '') + d[u] + '</b></div>').join('') + '</div>';
    } else if (m.status === 'disputed') {
      controls = '<div class="notice notice--red">This result was disputed and does not count.' + (m.disputeReason ? ' Reason: “' + esc(m.disputeReason) + '”.' : '') + ' A RUBIX admin can set the correct score, or talk it over in chat and log it again.</div>';
    } else if (m.status === 'void') {
      controls = '<div class="notice">A RUBIX admin voided this match. It doesn\'t count towards rankings.</div>';
    }
    if (mine && ['verified', 'awaiting_confirm', 'disputed'].includes(m.status)) {
      const rv = S.myReviews.get(m.id), opp = opponentsOf(m, me)[0];
      controls += '<button class="btn btn--ghost btn--block mt-s" data-act="review-open" data-kind="match" data-id="' + m.id + '" data-other="' + opp + '">' + ico('star') + ' ' + (rv ? 'Your review: ' + rv.stars + '★ · edit' : 'Rate ' + esc(firstName(pFor(m, opp)))) + '</button>';
    }
    const everyone = teamOf(m, 0).concat(teamOf(m, 1));
    el.innerHTML = '<div class="page page--narrow">' +
      pageHead(SP(sportOf(m)).name + ' match', { back: true, right: '<button class="icon-btn" data-act="share-match" data-id="' + m.id + '" aria-label="Share">' + ico('share') + '</button>' }) +
      scoreboardHTML(m, { big: true }) + controls +
      '<div class="sec">Players</div><div class="card">' +
        everyone.map(u => { const p = pFor(m, u); return '<div class="row" data-act="nav" data-to="#/player/' + u + '">' + avatarHTML(p, 'sm') + '<div class="row__main"><div class="row__t">' + esc(p.name) + '<span class="lvl">' + esc(String(levelIn(p.uid ? (S.raw.players.get(u) || p) : p, sportOf(m)) || '')) + '</span></div><div class="row__s">' + (sideOf(m, u) === 0 ? 'Team 1' : 'Team 2') + '</div></div>' + ico('chev') + '</div>'; }).join('') +
      '</div>' +
      (S.isAdmin ? '<button class="btn btn--danger btn--block mt" data-act="match-delete" data-id="' + m.id + '">Delete match (admin)</button>' : '') +
    '</div>';
  };
  draw();
  return onData(k => { if (k === 'matches' || k === 'players' || k === 'tick' || k === 'reviews') draw(); });
};

/* ---------- start / log a match (sport, format, singles or doubles) ---------- */
openStartMatch = function (opts) {
  opts = opts || {};
  const sport = curSport(), sp = SP(sport);
  const recentIds = S.chats.map(c => (c.participants || []).find(p => p !== S.me.uid)).filter(Boolean);
  const players = Array.from(S.players.values()).filter(p => p.uid !== S.me.uid && !banActive(p))
    .sort((a, b) => (playsSport(b) - playsSport(a)) || (recentIds.indexOf(a.uid) + 1 || 999) - (recentIds.indexOf(b.uid) + 1 || 999) || a.name.localeCompare(b.name));
  const st = { mode: 'live', doubles: sp.doublesOnly, slot: 'opp', pick: { partner: '', opp: opts.opp || '', opp2: '' }, server: 0, court: opts.court || '', fmt: FORMATS[sport][0].id, golden: false, rally: false };
  const courts = allCourts();
  const m = openSheet(
    '<h3 class="sheet-title">Score a ' + esc(sp.name.toLowerCase()) + ' match</h3>' +
    '<div class="seg"><button class="seg__b is-on" data-mode="live">Score live</button><button class="seg__b" data-mode="log">Log a result</button></div>' +
    (sp.doublesOnly ? '<p class="muted small mt-s">' + esc(sp.name) + ' is always doubles: pick your partner and the other team.</p>' :
      '<div class="seg mt-s" id="sm-dbl"><button class="seg__b is-on" data-dbl="0">Singles</button><button class="seg__b" data-dbl="1">Doubles</button></div>') +
    '<div class="sm-slots" id="sm-slots"></div>' +
    '<input class="input" id="sm-q" placeholder="Search players…">' +
    '<div class="pick-list" id="sm-list"></div>' +
    '<label class="label">Format</label><select class="input" id="sm-fmt">' + FORMATS[sport].map(f => '<option value="' + f.id + '">' + esc(f.label) + '</option>').join('') + '</select>' +
    (sport === 'padel' ? '<label class="sm-tog"><input type="checkbox" id="sm-golden"> <span><b>Golden point</b><small>At deuce (40–40) the next point wins the game.</small></span></label>' : '') +
    (sport === 'pickle' ? '<label class="sm-tog"><input type="checkbox" id="sm-rally"> <span><b>Rally scoring</b><small>Every rally scores, not just the serving side’s.</small></span></label>' : '') +
    '<div id="sm-live"><label class="label">First to serve</label><select class="input" id="sm-srv"><option value="0">My side</option><option value="1">The other side</option></select></div>' +
    '<div id="sm-log" hidden><label class="label">Score (your side first)</label><input class="input" id="sm-score" placeholder="' + (sport === 'pickle' ? 'e.g. 11-7 or 11-9 8-11 11-6' : 'e.g. 6-4 3-6 7-5 or 6-4 4-6 10-8') + '"><p class="muted small mt-s">The other side confirms before it counts.</p></div>' +
    '<label class="label">Court (optional)</label><select class="input" id="sm-court"><option value="">—</option>' + courts.map(c => '<option value="' + c.id + '"' + (st.court === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('') + '</select>' +
    '<button class="btn btn--dark btn--block btn--lg mt" id="sm-go">Start live scoring</button>', { wide: false });
  const list = $('#sm-list', m.el);
  const slotsNeeded = () => st.doubles ? ['partner', 'opp', 'opp2'] : ['opp'];
  const slotName = { partner: 'Your partner', opp: st.doubles ? 'Opponent 1' : 'Opponent', opp2: 'Opponent 2' };
  const taken = () => Object.values(st.pick).filter(Boolean);
  const paintSlots = () => {
    if (!slotsNeeded().includes(st.slot)) st.slot = 'opp';
    slotName.opp = st.doubles ? 'Opponent 1' : 'Opponent';
    $('#sm-slots', m.el).innerHTML = slotsNeeded().map(k => {
      const p = st.pick[k] ? playerById(st.pick[k]) : null;
      return '<button type="button" class="sm-slot' + (st.slot === k ? ' is-on' : '') + '" data-slot="' + k + '"><small>' + slotName[k] + '</small>' + (p ? avatarHTML(p, 'xs') + '<b>' + esc(firstName(p)) + '</b>' : '<b class="muted">Choose</b>') + '</button>';
    }).join('');
  };
  const paintList = () => {
    const q = $('#sm-q', m.el).value.trim().toLowerCase();
    const rows = players.filter(p => !q || p.name.toLowerCase().includes(q) || (p.handle || '').includes(q)).slice(0, 40);
    list.innerHTML = rows.map(p => {
      const used = taken().includes(p.uid) && st.pick[st.slot] !== p.uid;
      return '<button type="button" class="pick ' + (st.pick[st.slot] === p.uid ? 'is-on' : '') + '" data-uid="' + p.uid + '"' + (used ? ' disabled' : '') + '>' + avatarHTML(p, 'xs') + '<span>' + esc(typeof uname === 'function' ? uname(p) : p.name) + '</span><span class="lvl">' + esc(String(p.level || '')) + '</span></button>';
    }).join('') || '<p class="muted small">No players found.</p>';
  };
  paintSlots(); paintList();
  $('#sm-q', m.el).oninput = paintList;
  $('#sm-slots', m.el).onclick = (e) => { const b = e.target.closest('[data-slot]'); if (b) { st.slot = b.dataset.slot; paintSlots(); paintList(); } };
  list.onclick = (e) => {
    const b = e.target.closest('[data-uid]'); if (!b || b.disabled) return;
    st.pick[st.slot] = b.dataset.uid;
    const next = slotsNeeded().find(k => !st.pick[k]); if (next) st.slot = next;
    $('#sm-q', m.el).value = ''; paintSlots(); paintList();
  };
  const dbl = $('#sm-dbl', m.el);
  if (dbl) dbl.onclick = (e) => { const b = e.target.closest('[data-dbl]'); if (!b) return; st.doubles = b.dataset.dbl === '1'; $$('[data-dbl]', m.el).forEach(x => x.classList.toggle('is-on', x === b)); paintSlots(); paintList(); };
  $$('[data-mode]', m.el).forEach(b => b.onclick = () => {
    st.mode = b.dataset.mode;
    $$('[data-mode]', m.el).forEach(x => x.classList.toggle('is-on', x === b));
    $('#sm-live', m.el).hidden = st.mode !== 'live'; $('#sm-log', m.el).hidden = st.mode !== 'log';
    $('#sm-go', m.el).textContent = st.mode === 'live' ? 'Start live scoring' : 'Submit result';
  });
  if (opts.mode === 'log') $('[data-mode=log]', m.el).click();
  $('#sm-go', m.el).onclick = (e) => busy(e.currentTarget, async () => {
    const need = slotsNeeded().filter(k => !st.pick[k]);
    if (need.length) return toast('Choose ' + need.map(k => slotName[k].toLowerCase()).join(', ') + '.', 'error');
    const F = FORMATS[sport].find(f => f.id === $('#sm-fmt', m.el).value) || FORMATS[sport][0];
    const fmt = Object.assign({ sport, doubles: st.doubles }, F.fmt);
    if (sport === 'padel' && $('#sm-golden', m.el).checked) fmt.golden = true;
    if (sport === 'pickle' && $('#sm-rally', m.el).checked) fmt.rally = true;
    const P = (u) => playerById(u) || { name: 'Player' };
    const courtId = $('#sm-court', m.el).value; const court = courtId ? courtById(courtId) : null;
    const base = { sport, fmt, p1: S.me.uid, p2: st.pick.opp, p1Name: (S.meRaw || S.me).name, p2Name: P(st.pick.opp).name,
      courtId: court ? court.id : null, courtName: court ? court.name : null, createdBy: S.me.uid, undo: [], createdAt: FV.serverTimestamp(), updatedAt: FV.serverTimestamp() };
    if (st.doubles) Object.assign(base, { p1b: st.pick.partner, p2b: st.pick.opp2, p1bName: P(st.pick.partner).name, p2bName: P(st.pick.opp2).name });
    try {
      if (st.mode === 'live') {
        const sc = newScore(F.bestOf, Number($('#sm-srv', m.el).value), fmt);
        const ref = await col('matches').add({ ...base, ...scoreToDoc(sc), status: 'live', reportedBy: null });
        m.close(); navigate('#/match/' + ref.id);
      } else {
        const sets = parseScoreText($('#sm-score', m.el).value, sport);
        if (!sets) return toast(sport === 'pickle' ? 'Enter the score like 11-7 or 11-9 8-11 11-6' : 'Enter the score like 6-4 3-6 7-5', 'error');
        const won = sets.filter(x => x[0] > x[1]).length, lost = sets.filter(x => x[1] > x[0]).length;
        if (won === lost) return toast('The score needs a winner.', 'error');
        // a last "set" like 10-8 after 1-1 in sets is a match tie-break
        const last = sets[sets.length - 1], stbSet = sport !== 'pickle' && sets.length >= 2 && Math.max(last[0], last[1]) >= 10 ? sets.length - 1 : null;
        const ref = await col('matches').add({ ...base, sets: sets.map(([a, b]) => ({ a, b })), ptsA: 0, ptsB: 0, tiebreak: false, server: 0, bestOf: sport === 'pickle' ? (sets.length > 1 ? 3 : 1) : sets.length >= 4 ? 5 : sets.length === 1 ? 1 : 3, stbSet,
          winner: won > lost ? 0 : 1, status: 'awaiting_confirm', reportedBy: S.me.uid, finishedAt: FV.serverTimestamp() });
        m.close(); toast('Result sent to the other side to confirm', 'ok'); navigate('#/match/' + ref.id);
        setTimeout(() => openReview({ kind: 'match', id: ref.id, other: st.pick.opp }), 700);
      }
    } catch (err) { toast(friendlyError(err), 'error'); }
  });
};
parseScoreText = function (text, sport) {
  const max = sport === 'pickle' ? 40 : 30;
  const sets = String(text || '').trim().split(/[\s,]+/).filter(Boolean).map(t => t.replace(/[[\]()]/g, '').split(/[-–:]/).map(n => parseInt(n, 10)));
  if (!sets.length || sets.some(x => x.length !== 2 || x.some(n => isNaN(n) || n < 0 || n > max))) return null;
  return sets;
};

/* ---------- notifications follow the sports a player has switched on ---------- */
const SPORT_ALERT_KINDS = ['nearby', 'accepted', 'result', 'results', 'reminder', 'hitter', 'community'];
function followsSportAlerts(p, sport) {
  if (!p) return true;
  const on = p.notif && Array.isArray(p.notif.sports) ? p.notif.sports : sportsOf(p);
  return on.includes(sport);
}
if (typeof notify === 'function') {
  const _notify = notify;
  notify = function (toUids, a) {
    a = a || {};
    const sport = a.sport || (SPORT_ALERT_KINDS.includes(a.kind) ? curSport() : null);
    // chats, groups and calls belong to the sport they happen in (shown only there)
    const tag = sport || (S.sport !== 'all' && ['messages', 'groups', 'calls', 'call', 'missed', 'join'].includes(a.kind) ? curSport() : null);
    if (tag) {
      a = Object.assign({}, a, { sport: tag });
      // v8.2: a sport that is switched off sends nothing (requests, results, reminders, chats, groups).
      // Only a call ringing right now still comes through, because someone is waiting on the line.
      if (!['call'].includes(a.kind)) toUids = [].concat(toUids || []).filter(u => followsSportAlerts(S.raw.players.get(u) || playerById(u), tag));
      // every alert says which sport it is from
      const nm = SP(tag).name;
      if (!String(a.title || '').endsWith(' · ' + nm)) a = Object.assign({}, a, { title: String(a.title || 'RUBIX') + ' · ' + nm });
    }
    if (!toUids.length) return Promise.resolve();
    return _notify(toUids, a);
  };
}

ACT['sport-level'] = (el) => openSportLevel(el.dataset.s, () => { toast(SPORTS[el.dataset.s].name + ' level saved', 'ok'); renderRoute(); });

/* The profile can arrive after the first screen is drawn: show the sport
   front page as soon as it does, once per session. */
onData(() => {
  if (typeof needsSportPick === 'function' && needsSportPick() && location.hash !== '#/sports') location.replace('#/sports');
});

/* v8.2: opening a chat (from an alert or a link) that belongs to another sport moves you to that sport first */
if (typeof mountChats === 'function') {
  const _mountChats = mountChats;
  mountChats = function (el, params) {
    const id = params && params.id, c = id && (S.raw.chats || []).find(x => x.id === id);
    if (c && S.sport !== 'all' && chatSport(c) !== S.sport && mySports().includes(chatSport(c))) setSport(chatSport(c));
    return _mountChats(el, params);
  };
}

/* v8.4.1: an open chat belongs to one sport. Switching sport while it is open goes back to that sport's chat list. */
onData(k => {
  if (k !== 'sport' || S.sport === 'all') return;
  const m = /^#\/chat\/([\w-]+)$/.exec(location.hash); if (!m) return;
  const c = (S.raw.chats || []).find(x => x.id === m[1]);
  if (c && chatSport(c) !== S.sport) setTimeout(() => navigate('#/chats'), 0);
});
