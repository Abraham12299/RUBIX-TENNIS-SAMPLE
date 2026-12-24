/* ============================================================
   RUBIX TENNIS — community.js
   Communities (clubs, groups, academies):
   · a player applies to start one → an admin approves → they're the Head
   · the Head picks up to 5 assistants to help approve members and run it
   · members list, weekly schedule, events with "I'm going", members-only
     board (posts expire like the rest of RUBIX), leaderboard and results
   Data: rubix_communities/{id} + /requests/{uid} + /events/{id} + /posts/{id}
   ============================================================ */

const COMM_ASSISTANTS_MAX = 5;
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const CLUB = { tab: 'about', id: null, q: '', listQ: '' };

/* ---------- helpers ---------- */
function commLogoHTML(c, size) {
  const cls = 'clogo clogo--' + (size || 'md');
  if (c && c.logo) return '<div class="' + cls + '"><img src="' + esc(c.logo) + '" alt=""></div>';
  const h = hashHue((c && (c.id || c.name)) || 'x');
  return '<div class="' + cls + '" style="--c1:hsl(' + h + ' 65% 45%);--c2:hsl(' + ((h + 60) % 360) + ' 60% 28%)">' + esc(initials(c && c.name)) + '</div>';
}
function roleBadge(role) {
  return role === 'head' ? '<span class="badge badge--gold">' + ico('crown', 'ico--xs') + ' Head</span>'
    : role === 'assistant' ? '<span class="badge badge--dark">Assistant</span>' : '';
}
function slotText(s) { return s.day + ' ' + s.start + (s.end ? '–' + s.end : ''); }
function nextSlot(c) { // the next weekly session from now
  const slots = (c && c.schedule) || [];
  if (!slots.length) return null;
  const now = new Date(), today = (now.getDay() + 6) % 7, mins = now.getHours() * 60 + now.getMinutes();
  let best = null, bestIn = 1e9;
  slots.forEach(s => {
    const d = DAYS.indexOf(s.day); if (d < 0) return;
    const [h, m] = String(s.start || '0:0').split(':').map(Number);
    let inMin = (d - today) * 1440 + (h * 60 + (m || 0)) - mins;
    if (inMin < 0) inMin += 7 * 1440;
    if (inMin < bestIn) { bestIn = inMin; best = s; }
  });
  return best ? { slot: best, inMin: bestIn } : null;
}
function nextSlotText(c) {
  const n = nextSlot(c); if (!n) return '';
  const when = n.inMin < 1440 && n.slot.day === DAYS[(new Date().getDay() + 6) % 7] ? 'Today ' + n.slot.start : slotText(n.slot);
  return when + (n.slot.title ? ' · ' + n.slot.title : '');
}
function clubMatches(c, sinceMs) {
  const ids = new Set(c.memberIds || []);
  return S.matches.filter(m => m.status === 'verified' && ids.has(m.p1) && ids.has(m.p2) && (!sinceMs || toMs(m.finishedAt || m.createdAt) >= sinceMs))
    .sort((a, b) => toMs(b.finishedAt || b.createdAt) - toMs(a.finishedAt || a.createdAt));
}
function clubCardHTML(c) {
  const me = S.me.uid, role = commRole(c, me), n = (c.memberIds || []).length, next = nextSlotText(c);
  return '<div class="ccard" data-act="nav" data-to="#/club/' + c.id + '">' + commLogoHTML(c, 'md') +
    '<div class="grow"><div class="ccard__t">' + esc(c.name) + '</div>' +
    '<div class="muted small">' + esc([c.city, c.region].filter(Boolean).join(' · ')) + ' · ' + n + ' member' + (n === 1 ? '' : 's') + (commDistance(c) != null ? ' · ' + fmtKm(commDistance(c)) : '') + '</div>' +
    '<div class="badges">' + roleBadge(role) + (role === 'member' ? '<span class="badge badge--green">Member</span>' : '') +
      (c.status === 'pending' ? '<span class="badge badge--amber">Waiting for admin approval</span>' : c.status === 'rejected' ? '<span class="badge badge--red">Not approved</span>' : c.status === 'suspended' ? '<span class="badge badge--red">Suspended</span>' : '') +
      (c.status === 'approved' && c.joinPolicy === 'open' && !role ? '<span class="badge">Open to join</span>' : '') +
      (next ? '<span class="badge badge--soft">' + ico('clock', 'ico--xs') + ' ' + esc(next) + '</span>' : '') + '</div></div>' + ico('chev', 'muted') + '</div>';
}

/* ---------- list of communities ---------- */
function mountClubs(el) {
  const draw = () => {
    const me = S.me.uid;
    const mine = S.communities.filter(c => c.headId === me || (c.status === 'approved' && (c.memberIds || []).includes(me)));
    const q = CLUB.listQ.toLowerCase();
    const others = approvedCommunities().filter(c => !(c.memberIds || []).includes(me))
      .filter(c => !q || [c.name, c.city, c.region, c.homeCourtName].join(' ').toLowerCase().includes(q))
      .map(c => { c._km = commDistance(c); return c; })
      .sort((a, b) => (a._km ?? 9999) - (b._km ?? 9999) || (b.memberIds || []).length - (a.memberIds || []).length);
    const near = !q ? others.filter(c => c._km != null && c._km <= 30).slice(0, 6) : [];
    el.innerHTML = '<div class="page">' + pageHead('Communities', { back: !matchMedia('(min-width: 900px)').matches, right: '<button class="btn btn--dark btn--sm" data-act="club-new">' + ico('plus') + ' Start one</button>' }) +
      (mine.length ? '<div class="sec">Your communities <small>' + mine.length + '</small></div><div class="grid-cards">' + mine.map(clubCardHTML).join('') + '</div>' :
        '<div class="promo"><div class="promo__eyebrow">RUBIX COMMUNITIES</div><h2>Play with your people</h2><p>Join your club, school team or weekend group to see its members, sessions and events, and climb your community ladder. Running a group? Start one — an admin approves it and you become its Head.</p></div>') +
      (near.length ? '<div class="sec">Communities near you <small>' + near.length + '</small></div><div class="grid-cards">' + near.map(clubCardHTML).join('') + '</div>' : '') +
      '<div class="sec">Find a community <small>' + others.length + '</small></div>' +
      '<div class="search">' + ico('search') + '<input id="clubq" placeholder="Search by name, city or court…" value="' + esc(CLUB.listQ) + '"></div>' +
      (others.length ? '<div class="grid-cards">' + others.map(clubCardHTML).join('') + '</div>' : emptyCard('users', q ? 'No community matches' : 'No other communities yet', q ? 'Try another name or city.' : 'Start the first one for your club or group.')) +
    '</div>';
    const qi = $('#clubq');
    qi.oninput = debounce(() => { CLUB.listQ = qi.value; const pos = qi.selectionStart; draw(); const n = $('#clubq'); n.focus(); n.setSelectionRange(pos, pos); }, 200);
  };
  draw();
  return onData(k => { if (['communities', 'players'].includes(k) && (!document.activeElement || document.activeElement.id !== 'clubq')) draw(); });
}

/* ---------- one community ---------- */
function mountClub(el, params) {
  const id = params.id;
  if (CLUB.id !== id) { CLUB.id = id; CLUB.tab = 'about'; CLUB.q = ''; }
  let events = [], posts = [], requests = [], myReq = null, unsubPosts = null, unsubReqs = null;
  const me = S.me.uid;

  const unsubEvents = col('communities').doc(id).collection('events').orderBy('when', 'asc').limit(200).onSnapshot(s => {
    events = s.docs.map(d => ({ id: d.id, ...d.data() })); draw();
  }, () => {});
  const ensureSubs = (c) => {
    const member = c && c.status === 'approved' && (c.memberIds || []).includes(me);
    if ((member || S.isAdmin) && !unsubPosts) {
      unsubPosts = col('communities').doc(id).collection('posts').orderBy('createdAt', 'desc').limit(80).onSnapshot(s => {
        posts = s.docs.map(d => ({ id: d.id, ...d.data() })).filter(p => isFresh(p.createdAt)); draw();
      }, () => {});
    }
    if (!member && !S.isAdmin && unsubPosts) { unsubPosts(); unsubPosts = null; posts = []; }
    if ((isCommStaff(c) || S.isAdmin) && !unsubReqs) {
      unsubReqs = col('communities').doc(id).collection('requests').onSnapshot(s => {
        requests = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => toMs(a.createdAt) - toMs(b.createdAt)); draw();
      }, () => {});
    }
  };
  const loadMyReq = () => col('communities').doc(id).collection('requests').doc(me).get().then(s => { myReq = s.exists ? s.data() : null; draw(); }).catch(() => {});
  loadMyReq();

  const draw = () => {
    const c = communityById(id);
    if (!c) { el.innerHTML = '<div class="page">' + pageHead('Community', { back: true }) + (S.ready.communities ? emptyCard('users', 'Community not found', 'It may have been removed.') : '<div class="loading"><span class="spin"></span></div>') + '</div>'; return; }
    ensureSubs(c);
    const role = commRole(c, me), staff = isCommStaff(c), isHead = role === 'head' && c.status === 'approved';
    if (c.status !== 'approved' && c.headId !== me && !S.isAdmin) { el.innerHTML = '<div class="page">' + pageHead('Community', { back: true }) + emptyCard('lock', 'This community isn\'t open yet', 'It\'s waiting for a RUBIX admin to approve it.') + '</div>'; return; }
    const n = (c.memberIds || []).length;
    let joinBtn = '';
    if (c.status === 'approved') {
      if (!role) joinBtn = myReq ? '<button class="btn btn--glass" data-act="club-cancel-req" data-id="' + id + '">' + ico('clock') + ' Requested · cancel</button>'
        : '<button class="btn btn--primary" data-act="club-join" data-id="' + id + '">' + ico('plus') + ' ' + (c.joinPolicy === 'open' ? 'Join' : 'Ask to join') + '</button>';
      else joinBtn = '<span class="badge badge--green badge--lg">' + ico('check', 'ico--xs') + ' ' + (role === 'member' ? 'Member' : role === 'head' ? 'You run this community' : 'You\'re an assistant') + '</span>';
    }
    const tabs = [['about', 'About'], ['members', 'Members'], ['events', 'Events']];
    if (role || S.isAdmin) tabs.push(['board', 'Board']);
    if (staff || S.isAdmin) tabs.push(['manage', 'Manage' + (requests.length ? ' · ' + requests.length : '')]);
    if (!tabs.some(t => t[0] === CLUB.tab)) CLUB.tab = 'about';

    let body = '';
    if (c.status !== 'approved') body = clubPendingHTML(c);
    else if (CLUB.tab === 'about') body = clubAboutHTML(c, events);
    else if (CLUB.tab === 'members') body = clubMembersHTML(c);
    else if (CLUB.tab === 'events') body = clubEventsHTML(c, events);
    else if (CLUB.tab === 'board') body = clubBoardHTML(c, posts);
    else if (CLUB.tab === 'manage') body = clubManageHTML(c, requests);

    el.innerHTML = '<div class="page page--narrow">' + pageHead('', { back: true, right:
        '<button class="icon-btn" data-act="nav" data-to="#/club/' + id + '/share" aria-label="Share QR code">' + ico('qr') + '</button>' +
        '<button class="icon-btn" data-act="club-share" data-id="' + id + '" aria-label="Share">' + ico('share') + '</button>' +
        (role && role !== 'head' ? '<button class="icon-btn" data-act="club-menu" data-id="' + id + '" aria-label="More">' + ico('dots') + '</button>' : '') }) +
      '<div class="club-hero">' + (c.headId === me || S.isAdmin ? '<button class="club-logo-edit" data-act="club-logo" data-id="' + id + '" aria-label="Change community photo">' + commLogoHTML(c, 'lg') + '<span>' + ico('camera', 'ico--xs') + '</span></button>' : commLogoHTML(c, 'lg')) +
        '<div class="grow"><h1 class="club-hero__t">' + esc(c.name) + '</h1>' +
        '<div class="club-hero__s">' + ico('pin', 'ico--xs') + ' ' + esc([c.city, c.region].filter(Boolean).join(' · ') || '—') + ' · ' + n + ' member' + (n === 1 ? '' : 's') + '</div>' +
        (c.status === 'approved' ? '<div class="club-hero__a">' + joinBtn + (role ? '<button class="btn btn--primary" data-act="cm-chat" data-id="' + id + '">' + ico('chat') + ' Community chat</button>' : '') + '</div>' : '') + '</div></div>' +
      (c.status === 'approved' ? '<div class="seg seg--scroll">' + tabs.map(([v, l]) => '<button class="seg__b ' + (CLUB.tab === v ? 'is-on' : '') + '" data-act="club-tab" data-v="' + v + '">' + l + '</button>').join('') + '</div>' : '') +
      body + '</div>';
    const mq = $('#clubmq');
    if (mq) mq.oninput = debounce(() => { CLUB.q = mq.value; const pos = mq.selectionStart; draw(); const x = $('#clubmq'); x.focus(); x.setSelectionRange(pos, pos); }, 200);
    const pf = $('#clubPostForm');
    const paintPostImg = () => { const b = $('#clubPostImg'); if (b) b.innerHTML = CLUB.postImg ? '<div class="flyer-prev"><img src="' + CLUB.postImg + '" alt=""><button type="button" class="icon-btn icon-btn--flat" id="clubPostImgX" aria-label="Remove photo">' + ico('close') + '</button></div>' : ''; const x = $('#clubPostImgX'); if (x) x.onclick = () => { CLUB.postImg = ''; paintPostImg(); }; };
    paintPostImg();
    const pp = $('#clubPostPic');
    if (pp) pp.onclick = async () => { const f = await pickImage(); if (!f) return; try { CLUB.postImg = await compressImage(f, 1280, 0.72); paintPostImg(); } catch (err) { toast(err.message, 'error'); } };
    if (pf) pf.onsubmit = async (e) => {
      e.preventDefault();
      const inp = $('#clubPostText'), text = inp.value.trim(), image = CLUB.postImg || '';
      if (!text && !image) return;
      const pin = $('#clubPostPin'); const pinned = !!(pin && pin.checked);
      inp.value = ''; CLUB.postImg = ''; paintPostImg();
      try { await col('communities').doc(id).collection('posts').add({ authorId: me, text, image, pinned, createdAt: FV.serverTimestamp(), expireAt: expireAt() }); }
      catch (err) { inp.value = text; CLUB.postImg = image; paintPostImg(); toast(friendlyError(err), 'error'); }
    };
  };
  CLUB.redraw = () => { loadMyReq(); draw(); };
  draw();
  const off = onData(k => { if (['communities', 'players', 'matches', 'presence', 'courts'].includes(k) && (!document.activeElement || !['clubmq', 'clubPostText'].includes(document.activeElement.id))) draw(); });
  return () => { off(); unsubEvents(); if (unsubPosts) unsubPosts(); if (unsubReqs) unsubReqs(); CLUB.redraw = null; };
}

function clubPendingHTML(c) {
  const mine = c.headId === S.me.uid;
  return '<div class="status-card mt">' + ico(c.status === 'pending' ? 'clock' : 'lock', 'ico--lg') +
    '<b>' + (c.status === 'pending' ? 'Waiting for admin approval' : c.status === 'rejected' ? 'This application wasn\'t approved' : 'This community is suspended') + '</b>' +
    '<span>' + (c.status === 'pending' ? 'A RUBIX admin will check it shortly. You\'ll get a message in Chats.' : c.rejectReason ? 'Reason: ' + esc(c.rejectReason) : 'Contact a RUBIX admin.') + '</span></div>' +
    (mine && c.status !== 'suspended' ? '<button class="btn btn--dark btn--block mt" data-act="club-edit" data-id="' + c.id + '">' + ico('edit') + ' ' + (c.status === 'rejected' ? 'Update and apply again' : 'Edit application') + '</button>' : '') +
    (S.isAdmin && c.status === 'pending' ? '<div class="btn-row mt"><button class="btn btn--danger" data-act="club-adm-reject" data-id="' + c.id + '">Reject</button><button class="btn btn--primary" data-act="club-adm-approve" data-id="' + c.id + '">Approve</button></div>' : '');
}

function clubAboutHTML(c, events) {
  const head = playerById(c.headId) || { uid: c.headId, name: 'Head' };
  const assistants = (c.assistants || []).map(u => playerById(u) || { uid: u, name: 'Assistant' });
  const court = c.homeCourtId ? courtById(c.homeCourtId) : null;
  const monthAgo = nowMs() - 30 * 86400000;
  const recent = clubMatches(c).slice(0, 6);
  const ladder = generalRanking().filter(p => (c.memberIds || []).includes(p.uid)).slice(0, 5);
  const upcoming = events.filter(e => toMs(e.endsAt || e.when) >= nowMs()).slice(0, 2);
  const online = (c.memberIds || []).filter(u => u !== S.me.uid && isAvailable(u)).length;
  return (c.about ? '<p class="bio" style="margin-top:4px">' + esc(c.about) + '</p>' : '') +
    '<div class="stats stats--3 mt"><div class="stat stat--hl"><b>' + (c.memberIds || []).length + '</b><span>Members</span></div><div class="stat"><b>' + clubMatches(c, monthAgo).length + '</b><span>Matches · 30 days</span></div><div class="stat"><b>' + online + '</b><span>Available now</span></div></div>' +
    '<div class="card card--pad">' +
      (c.levels ? '<div class="info-row">' + ico('chart') + '<div><b>Levels</b><div class="muted small">' + esc(c.levels) + '</div></div></div>' : '') +
      (c.homeCourtName ? '<div class="info-row" ' + (court && !court.osm ? 'data-act="nav" data-to="#/court/' + c.homeCourtId + '" style="cursor:pointer"' : '') + '>' + ico('ball') + '<div><b>Home court</b><div class="muted small">' + esc(c.homeCourtName) + (court && court.address ? ' · ' + esc(court.address) : '') + '</div></div></div>' : '') +
      '<div class="info-row">' + ico('users') + '<div><b>Joining</b><div class="muted small">' + (c.joinPolicy === 'open' ? 'Open — anyone can join' : 'The Head or an assistant approves new members') + '</div></div></div>' +
      (c.contact ? '<div class="info-row">' + ico('chat') + '<div><b>Contact</b><div class="muted small">' + esc(c.contact) + '</div></div></div>' : '') +
    '</div>' +
    '<div class="sec">Weekly schedule <small>' + ((c.schedule || []).length || '') + '</small></div>' +
    ((c.schedule || []).length ? '<div class="card">' + (c.schedule || []).slice().sort((a, b) => DAYS.indexOf(a.day) - DAYS.indexOf(b.day) || String(a.start).localeCompare(b.start)).map(s =>
        '<div class="slot-row"><div class="slot-row__d">' + esc(s.day) + '</div><div class="grow"><b>' + esc(s.start) + (s.end ? ' – ' + esc(s.end) : '') + '</b><div class="muted small">' + esc(s.title || 'Session') + (s.place ? ' · ' + esc(s.place) : '') + '</div></div></div>').join('') + '</div>'
      : '<p class="muted small">No regular sessions yet.</p>') +
    (upcoming.length ? '<div class="sec">Coming up <small><button class="link" data-act="club-tab" data-v="events">All events</button></small></div>' + upcoming.map(e => eventCardHTML(c, e)).join('') : '') +
    '<div class="sec">Run by</div><div class="card">' +
      memberRowHTML(c, head) + assistants.map(p => memberRowHTML(c, p)).join('') + '</div>' +
    (ladder.length ? '<div class="sec">Community ladder <small><button class="link" data-act="club-ladder" data-id="' + c.id + '">Full ladder</button></small></div><div class="card">' + ladder.map((p, i) =>
        '<div class="rankrow" data-act="nav" data-to="#/player/' + p.uid + '"><div class="rankrow__n ' + (i < 3 ? 'is-top' : '') + '">' + (i + 1) + '</div>' + avatarHTML(p, 'sm') +
        '<div class="rankrow__info"><div class="rankrow__name">' + esc(p.name) + '</div><div class="rankrow__meta">' + lvlTag() + ' ' + esc(p.level) + ' · ' + statsOf(p.uid).wins + '-' + statsOf(p.uid).losses + '</div></div><div class="rankrow__pts"><b>' + ratingOf(p.uid) + '</b></div></div>').join('') + '</div>' : '') +
    '<div class="sec">Recent results in the community</div>' +
    (recent.length ? recent.map(m => {
      const w = playerById(m.winner === 0 ? m.p1 : m.p2) || { name: m.winner === 0 ? m.p1Name : m.p2Name }, l = playerById(m.winner === 0 ? m.p2 : m.p1) || { name: m.winner === 0 ? m.p2Name : m.p1Name };
      return '<div class="game" data-act="nav" data-to="#/match/' + m.id + '"><div class="game__res game__res--w">' + ico('trophy', 'ico--xs') + '</div><div class="game__main"><div class="game__vs">' + esc(firstName(w)) + ' beat ' + esc(firstName(l)) + '</div><div class="game__meta">' + dateShort(m.finishedAt || m.createdAt) + (m.courtName ? ' · ' + esc(m.courtName) : '') + '</div></div><div class="game__score">' + scoreLine(m, m.winner === 0 ? m.p1 : m.p2) + '</div></div>';
    }).join('') : '<p class="muted small">No confirmed matches between members yet. Score your next game live!</p>');
}

function memberRowHTML(c, p, actions) {
  const role = commRole(c, p.uid);
  return '<div class="row" data-act="nav" data-to="#/player/' + p.uid + '"><div class="av-wrap">' + avatarHTML(p, 'sm') + (isAvailable(p.uid) ? '<span class="av-online"></span>' : '') + '</div>' +
    '<div class="row__main"><div class="row__t">' + esc(p.name) + (p.level ? '<span class="lvl">' + esc(p.level) + '</span>' : '') + roleBadge(role) + (isCoach(p.uid) ? '<span class="badge badge--green">Coach</span>' : '') + '</div>' +
    '<div class="row__s">' + (isAvailable(p.uid) ? '<span class="dot dot--on"></span>Available · ' : '') + 'Rating ' + ratingOf(p.uid) + ' · ' + statsOf(p.uid).wins + '-' + statsOf(p.uid).losses + '</div></div>' +
    (actions || '') + '</div>';
}
function clubMembersHTML(c) {
  const staff = isCommStaff(c) || S.isAdmin, me = S.me.uid, q = CLUB.q.toLowerCase();
  const order = { head: 0, assistant: 1, member: 2 };
  const list = (c.memberIds || []).map(u => playerById(u) || { uid: u, name: 'Player' })
    .filter(p => !q || p.name.toLowerCase().includes(q))
    .sort((a, b) => order[commRole(c, a.uid)] - order[commRole(c, b.uid)] || (isAvailable(b.uid) - isAvailable(a.uid)) || ratingOf(b.uid) - ratingOf(a.uid));
  return '<div class="search">' + ico('search') + '<input id="clubmq" placeholder="Search members…" value="' + esc(CLUB.q) + '"></div>' +
    '<div class="card">' + (list.length ? list.map(p => memberRowHTML(c, p,
      p.uid === me ? '' : (staff ? '<button class="icon-btn icon-btn--flat" data-act="club-member" data-id="' + c.id + '" data-uid="' + p.uid + '" aria-label="Manage">' + ico('dots') + '</button>' : '') +
        '<button class="btn btn--sm btn--ghost" data-act="invite" data-id="' + p.uid + '">Invite</button>')).join('') : '<p class="muted small" style="padding:14px">No members match.</p>') + '</div>';
}

function eventCardHTML(c, e) {
  const d = new Date(toMs(e.when)), going = e.going || [], me = S.me.uid, isGoing = going.includes(me);
  const member = (c.memberIds || []).includes(me), staff = isCommStaff(c) || S.isAdmin, past = toMs(e.endsAt || e.when) < nowMs();
  return '<div class="event ' + (past ? 'is-past' : '') + '"><div class="event__date"><small>' + d.toLocaleDateString('en-GB', { month: 'short' }) + '</small><b>' + d.getDate() + '</b><small>' + d.toLocaleDateString('en-GB', { weekday: 'short' }) + '</small></div>' +
    '<div class="grow"><div class="event__t">' + esc(e.title) + '</div>' +
    '<div class="muted small">' + ico('clock', 'ico--xs') + ' ' + clock(e.when) + (e.endsAt ? ' – ' + clock(e.endsAt) : '') + (e.place ? ' · ' + ico('pin', 'ico--xs') + ' ' + esc(e.place) : '') + (e.cap ? ' · ' + going.length + '/' + e.cap + ' spots' : '') + '</div>' +
    (e.note ? '<p class="small mt-s">' + esc(e.note) + '</p>' : '') +
    (e.flyer ? '<img class="post__flyer" src="' + esc(e.flyer) + '" alt="Event flyer" data-act="lightbox" data-src="' + esc(e.flyer) + '">' : '') +
    '<div class="event__going">' + going.slice(0, 8).map(u => avatarHTML(playerById(u) || { uid: u, name: '?' }, 'xs')).join('') + '<span class="muted small">' + (going.length ? going.length + ' going' : 'No one yet') + '</span></div>' +
    '<div class="btn-row mt-s">' +
      (member && !past ? '<button class="btn btn--sm ' + (isGoing ? 'btn--ghost' : 'btn--primary') + '" data-act="club-rsvp" data-id="' + c.id + '" data-ev="' + e.id + '"' + (!isGoing && e.cap && going.length >= e.cap ? ' disabled' : '') + '>' + (isGoing ? ico('check') + ' Going · cancel' : e.cap && going.length >= e.cap ? 'Full' : 'I\'m going') + '</button>' : '') +
      (staff ? '<button class="btn btn--sm btn--ghost" data-act="club-event" data-id="' + c.id + '" data-ev="' + e.id + '">' + ico('edit') + '</button><button class="btn btn--sm btn--danger" data-act="club-event-del" data-id="' + c.id + '" data-ev="' + e.id + '">' + ico('trash') + '</button>' : '') +
    '</div></div></div>';
}
function clubEventsHTML(c, events) {
  const staff = isCommStaff(c) || S.isAdmin;
  const up = events.filter(e => toMs(e.endsAt || e.when) >= nowMs());
  const past = events.filter(e => toMs(e.endsAt || e.when) < nowMs()).reverse().slice(0, 5);
  return (staff ? '<button class="btn btn--dark btn--block mb" data-act="club-event" data-id="' + c.id + '">' + ico('plus') + ' New event or session</button>' : '') +
    (up.length ? up.map(e => eventCardHTML(c, e)).join('') : emptyCard('calendar', 'No events planned', staff ? 'Add a tournament, social or training day.' : 'The Head and assistants post events here.')) +
    (past.length ? '<div class="sec">Past events</div>' + past.map(e => eventCardHTML(c, e)).join('') : '');
}

function clubBoardHTML(c, posts) {
  const staff = isCommStaff(c) || S.isAdmin, me = S.me.uid;
  const list = posts.slice().sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || toMs(b.createdAt) - toMs(a.createdAt));
  return '<p class="muted small" style="margin:0 0 10px">Only members see the board. Posts disappear after ' + RETAIN_DAYS + ' days.</p>' +
    ((c.memberIds || []).includes(me) ? '<form class="board-form" id="clubPostForm"><textarea class="input" id="clubPostText" rows="2" maxlength="600" placeholder="Share news, a flyer, find a partner for Saturday…"></textarea>' +
      '<div id="clubPostImg"></div>' +
      '<div class="row-flex mt-s"><button type="button" class="btn btn--ghost btn--sm" id="clubPostPic">' + ico('image') + ' Photo / flyer</button>' + (staff ? '<label class="row-flex small"><input type="checkbox" id="clubPostPin"> Pin as announcement</label>' : '') + '<div class="grow"></div><button class="btn btn--dark btn--sm" type="submit">' + ico('send') + ' Post</button></div></form>' : '') +
    (list.length ? list.map(p => {
      const a = playerById(p.authorId) || { uid: p.authorId, name: 'Member' };
      return '<div class="post ' + (p.pinned ? 'is-pinned' : '') + '"><div class="post__head" data-act="nav" data-to="#/player/' + a.uid + '">' + avatarHTML(a, 'sm') +
        '<div class="grow"><div class="post__name">' + esc(a.name) + roleBadge(commRole(c, a.uid)) + (p.pinned ? '<span class="badge badge--amber">Pinned</span>' : '') + '</div><div class="post__time">' + timeAgo(p.createdAt) + '</div></div></div>' +
        (p.text ? '<div class="post__text">' + esc(p.text) + '</div>' : '') +
        (p.image ? '<img class="post__flyer" src="' + esc(p.image) + '" alt="" data-act="lightbox" data-src="' + esc(p.image) + '">' : '') +
        (staff || p.authorId === me ? '<div class="post__foot">' + (staff ? '<button class="post__a" data-act="club-pin" data-id="' + c.id + '" data-post="' + p.id + '" data-v="' + (p.pinned ? '0' : '1') + '">' + (p.pinned ? 'Unpin' : 'Pin') + '</button>' : '') +
          '<button class="post__a" data-act="club-post-del" data-id="' + c.id + '" data-post="' + p.id + '">' + ico('trash') + ' Delete</button></div>' : '') + '</div>';
    }).join('') : emptyCard('feed', 'Nothing on the board yet', 'Start the conversation.'));
}

function clubManageHTML(c, requests) {
  const isHead = c.headId === S.me.uid || S.isAdmin;
  const slots = (c.schedule || []).map((s, i) => ({ s, i })).sort((a, b) => DAYS.indexOf(a.s.day) - DAYS.indexOf(b.s.day) || String(a.s.start).localeCompare(b.s.start));
  return '<div class="sec">Join requests <small>' + requests.length + '</small></div>' +
    (requests.length ? '<div class="card">' + requests.map(r => {
      const p = playerById(r.uid) || { uid: r.uid, name: r.name || 'Player' };
      return '<div class="row"><div data-act="nav" data-to="#/player/' + p.uid + '" style="cursor:pointer">' + avatarHTML(p, 'sm') + '</div><div class="row__main"><div class="row__t">' + esc(p.name) + (p.level ? '<span class="lvl">' + esc(p.level) + '</span>' : '') + '</div>' +
        '<div class="row__s">' + (r.note ? '“' + esc(r.note) + '” · ' : '') + timeAgo(r.createdAt) + '</div></div>' +
        '<button class="btn btn--ghost btn--sm" data-act="club-decline" data-id="' + c.id + '" data-uid="' + r.uid + '">Decline</button><button class="btn btn--primary btn--sm" data-act="club-approve" data-id="' + c.id + '" data-uid="' + r.uid + '">Approve</button></div>';
    }).join('') + '</div>' : '<p class="muted small">No one is waiting.</p>') +
    '<div class="sec">Weekly schedule</div>' +
    '<div class="card">' + (slots.length ? slots.map(({ s, i }) => '<div class="slot-row"><div class="slot-row__d">' + esc(s.day) + '</div><div class="grow"><b>' + esc(s.start) + (s.end ? ' – ' + esc(s.end) : '') + '</b><div class="muted small">' + esc(s.title || 'Session') + (s.place ? ' · ' + esc(s.place) : '') + '</div></div>' +
      '<button class="icon-btn icon-btn--flat" data-act="club-slot-del" data-id="' + c.id + '" data-i="' + i + '" aria-label="Remove">' + ico('trash') + '</button></div>').join('') : '<p class="muted small" style="padding:12px 14px">No regular sessions yet.</p>') + '</div>' +
    '<button class="btn btn--ghost btn--block" data-act="club-slot-add" data-id="' + c.id + '">' + ico('plus') + ' Add a weekly session</button>' +
    '<div class="sec">Team</div>' +
    '<p class="muted small">' + (isHead ? 'Pick up to ' + COMM_ASSISTANTS_MAX + ' assistants from the Members tab (tap ⋯ next to a member). Assistants approve members, run events and keep the schedule.' : 'You\'re an assistant: you can approve members, run events and keep the schedule. The Head manages the details and the team.') + '</p>' +
    '<div class="muted small">Assistants: ' + (c.assistants || []).length + ' / ' + COMM_ASSISTANTS_MAX + '</div>' +
    (isHead ? '<button class="btn btn--dark btn--block mt" data-act="club-edit" data-id="' + c.id + '">' + ico('edit') + ' Edit community details</button>' +
      '<p class="muted small mt-s">To hand the community to someone else, ask a RUBIX admin.</p>' : '');
}

/* ---------- forms ---------- */
function openClubForm(c) {
  c = c || {};
  const st = { logo: c.logo || '', joinPolicy: c.joinPolicy || 'approval' };
  const courts = allCourts();
  const m = openSheet('<h3 class="sheet-title">' + (c.id ? 'Edit community' : 'Start a community') + '</h3>' +
    '<p class="sheet-sub">' + (c.id ? '' : 'A RUBIX admin reviews it. Once approved you become its Head and can pick up to ' + COMM_ASSISTANTS_MAX + ' assistants.') + '</p>' +
    '<div class="row-flex mt"><button type="button" class="clogo-pick" id="cf-logo">' + commLogoHTML({ ...c, logo: st.logo, name: c.name || 'New' }, 'lg') + '<span>' + ico('camera') + '</span></button>' +
      '<div class="grow"><label class="label" style="margin-top:0">Name</label><input class="input" id="cf-name" maxlength="50" value="' + esc(c.name || '') + '" placeholder="e.g. Legon Tennis Club"></div></div>' +
    '<div class="form-row"><div><label class="label">City / area</label><input class="input" id="cf-city" value="' + esc(c.city || S.me.city || '') + '"></div>' +
      '<div><label class="label">Region</label><select class="input" id="cf-region">' + REGIONS.map(r => '<option ' + ((c.region || S.me.region) === r ? 'selected' : '') + '>' + r + '</option>').join('') + '</select></div></div>' +
    '<label class="label">About</label><textarea class="input" id="cf-about" rows="3" maxlength="500" placeholder="Who you are, where you play, who should join…">' + esc(c.about || '') + '</textarea>' +
    '<label class="label">Levels</label><input class="input" id="cf-levels" maxlength="60" value="' + esc(c.levels || '') + '" placeholder="e.g. All levels · juniors welcome">' +
    '<label class="label">Home court</label><select class="input" id="cf-court"><option value="">—</option>' + courts.map(x => '<option value="' + x.id + '"' + (c.homeCourtId === x.id ? ' selected' : '') + '>' + esc(x.name) + '</option>').join('') + '</select>' +
    '<label class="label">Who can join?</label><div class="chips-wrap" id="cf-policy"><button type="button" class="fchip" data-v="approval">Members are approved</button><button type="button" class="fchip" data-v="open">Anyone can join</button></div>' +
    '<label class="label">Contact (optional)</label><input class="input" id="cf-contact" maxlength="80" value="' + esc(c.contact || '') + '" placeholder="e.g. WhatsApp 024 000 0000">' +
    '<button class="btn btn--dark btn--block btn--lg mt" id="cf-go">' + (c.id ? (c.status === 'approved' ? 'Save' : 'Send for approval') : 'Send for approval') + '</button>', { wide: true });
  const paintPolicy = () => $$('#cf-policy .fchip', m.el).forEach(b => b.classList.toggle('is-on', b.dataset.v === st.joinPolicy));
  paintPolicy();
  $('#cf-policy', m.el).onclick = (e) => { const b = e.target.closest('[data-v]'); if (b) { st.joinPolicy = b.dataset.v; paintPolicy(); } };
  $('#cf-logo', m.el).onclick = async () => {
    const f = await pickImage(); if (!f) return;
    try { st.logo = await compressImage(f, 240, 0.8, true); $('#cf-logo', m.el).innerHTML = commLogoHTML({ logo: st.logo }, 'lg') + '<span>' + ico('camera') + '</span>'; } catch (err) { toast(err.message, 'error'); }
  };
  $('#cf-go', m.el).onclick = (e) => busy(e.currentTarget, async () => {
    const name = $('#cf-name', m.el).value.trim();
    if (name.length < 3) return toast('Enter the community name.', 'error');
    const cid = $('#cf-court', m.el).value, court = cid ? courtById(cid) : null;
    const d = { name, nameLower: name.toLowerCase(), city: $('#cf-city', m.el).value.trim(), region: $('#cf-region', m.el).value,
      about: $('#cf-about', m.el).value.trim(), levels: $('#cf-levels', m.el).value.trim(), homeCourtId: court ? court.id : null, homeCourtName: court ? court.name : '',
      joinPolicy: st.joinPolicy, logo: st.logo, contact: $('#cf-contact', m.el).value.trim(), updatedAt: FV.serverTimestamp() };
    try {
      if (c.id) await col('communities').doc(c.id).update(c.status === 'approved' ? d : { ...d, status: 'pending' });
      else {
        if (S.communities.some(x => x.headId === S.me.uid && x.status === 'pending')) return toast('You already have a community waiting for approval.', 'error');
        const ref = await col('communities').add({ ...d, sport: (typeof curSport === 'function' ? curSport() : 'tennis'), headId: S.me.uid, assistants: [], memberIds: [S.me.uid], schedule: [], status: 'pending', createdAt: FV.serverTimestamp() });
        navigate('#/club/' + ref.id);
      }
      m.close(); toast(c.id && c.status === 'approved' ? 'Saved' : 'Sent — an admin will review it', 'ok');
    } catch (err) { toast(friendlyError(err), 'error'); }
  });
}
function openEventForm(c, ev) {
  ev = ev || {};
  const start = ev.when ? new Date(toMs(ev.when)) : (() => { const d = new Date(); d.setDate(d.getDate() + ((6 - d.getDay() + 7) % 7 || 7)); d.setHours(7, 0, 0, 0); return d; })();
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const hm = (d) => pad(d.getHours()) + ':' + pad(d.getMinutes());
  const end = ev.endsAt ? new Date(toMs(ev.endsAt)) : new Date(start.getTime() + 2 * 3600000);
  const m = openSheet('<h3 class="sheet-title">' + (ev.id ? 'Edit event' : 'New event') + '</h3><p class="sheet-sub">Members see it in Events and can say they\'re going.</p>' +
    '<label class="label">Title</label><input class="input" id="ev-t" maxlength="60" value="' + esc(ev.title || '') + '" placeholder="e.g. Saturday round robin">' +
    '<div class="form-row"><div><label class="label">Date</label><input class="input" id="ev-d" type="date" value="' + ymd(start) + '"></div><div><label class="label">Spots (optional)</label><input class="input" id="ev-cap" type="number" min="0" max="500" value="' + (ev.cap || '') + '" placeholder="No limit"></div></div>' +
    '<div class="form-row"><div><label class="label">Starts</label><input class="input" id="ev-s" type="time" value="' + hm(start) + '"></div><div><label class="label">Ends</label><input class="input" id="ev-e" type="time" value="' + hm(end) + '"></div></div>' +
    '<label class="label">Where</label><input class="input" id="ev-p" maxlength="80" value="' + esc(ev.place || c.homeCourtName || '') + '" placeholder="Court or place">' +
    '<label class="label">Details (optional)</label><textarea class="input" id="ev-n" rows="2" maxlength="400" placeholder="Format, fees, what to bring…">' + esc(ev.note || '') + '</textarea>' +
    '<label class="label">Flyer (optional)</label><div id="ev-fly"></div><button type="button" class="btn btn--ghost btn--sm" id="ev-flybtn">' + ico('image') + ' Add a flyer</button>' +
    '<button class="btn btn--dark btn--block btn--lg mt" id="ev-go">' + (ev.id ? 'Save' : 'Create event') + '</button>');
  let flyer = ev.flyer || '';
  const paintFly = () => { $('#ev-fly', m.el).innerHTML = flyer ? '<div class="flyer-prev"><img src="' + flyer + '" alt=""><button type="button" class="icon-btn icon-btn--flat" id="ev-flyx" aria-label="Remove flyer">' + ico('close') + '</button></div>' : ''; $('#ev-flybtn', m.el).innerHTML = ico('image') + (flyer ? ' Change flyer' : ' Add a flyer'); const x = $('#ev-flyx', m.el); if (x) x.onclick = () => { flyer = ''; paintFly(); }; };
  paintFly();
  $('#ev-flybtn', m.el).onclick = async () => { const f = await pickImage(); if (!f) return; try { flyer = await compressImage(f, 1280, 0.72); paintFly(); } catch (err) { toast(err.message, 'error'); } };
  $('#ev-go', m.el).onclick = (e) => busy(e.currentTarget, async () => {
    const title = $('#ev-t', m.el).value.trim(), date = $('#ev-d', m.el).value, s = $('#ev-s', m.el).value, en = $('#ev-e', m.el).value;
    if (title.length < 3) return toast('Add a title.', 'error');
    if (!date || !s) return toast('Pick the date and start time.', 'error');
    const when = new Date(date + 'T' + s).getTime();
    let endsAt = en ? new Date(date + 'T' + en).getTime() : when + 2 * 3600000;
    if (endsAt <= when) endsAt += 86400000;
    const d = { title, when, endsAt, place: $('#ev-p', m.el).value.trim(), note: $('#ev-n', m.el).value.trim(), cap: parseInt($('#ev-cap', m.el).value, 10) || 0, flyer,
      expireAt: firebase.firestore.Timestamp.fromMillis(endsAt + 30 * 86400000), updatedAt: FV.serverTimestamp() };
    try {
      const ref = col('communities').doc(c.id).collection('events');
      if (ev.id) await ref.doc(ev.id).update(d);
      else await ref.add({ ...d, going: [S.me.uid], createdBy: S.me.uid, createdAt: FV.serverTimestamp() });
      m.close(); toast(ev.id ? 'Event saved' : 'Event created', 'ok');
    } catch (err) { toast(friendlyError(err), 'error'); }
  });
}

/* ---------- admin ---------- */
function adminCommunitiesHTML() {
  const pending = S.communities.filter(c => c.status === 'pending').sort((a, b) => toMs(a.createdAt) - toMs(b.createdAt));
  const others = S.communities.filter(c => c.status === 'approved' || c.status === 'suspended').sort((a, b) => a.name.localeCompare(b.name));
  const card = (c, actions) => {
    const h = playerById(c.headId) || { uid: c.headId, name: '—' };
    return '<div class="card card--pad"><div class="row-flex">' + commLogoHTML(c, 'sm') + '<div class="grow"><b>' + esc(c.name) + '</b><div class="muted small">Head: ' + esc(h.name) + ' · ' + esc(c.city || '') + ' · ' + (c.memberIds || []).length + ' members' + (c.createdAt ? ' · ' + timeAgo(c.createdAt) : '') + '</div></div>' +
      (c.status === 'suspended' ? '<span class="badge badge--red">Suspended</span>' : c.status === 'approved' ? '<span class="badge badge--green">Approved</span>' : '') + '</div>' +
      (c.about ? '<p class="bio">' + esc(c.about) + '</p>' : '') +
      '<div class="btn-row mt-s">' + actions + '</div></div>';
  };
  return '<div class="sec">Waiting for approval <small>' + pending.length + '</small></div>' +
    (pending.length ? pending.map(c => card(c, '<button class="btn btn--ghost" data-act="nav" data-to="#/club/' + c.id + '">View</button><button class="btn btn--danger" data-act="club-adm-reject" data-id="' + c.id + '">Reject</button><button class="btn btn--primary" data-act="club-adm-approve" data-id="' + c.id + '">Approve</button>')).join('') : emptyCard('users', 'No community applications', '')) +
    '<div class="sec">Communities <small>' + others.length + '</small></div>' +
    others.map(c => card(c, '<button class="btn btn--ghost" data-act="nav" data-to="#/club/' + c.id + '">View</button><button class="btn btn--ghost" data-act="club-adm-head" data-id="' + c.id + '">Change head</button>' +
      (c.status === 'approved' ? '<button class="btn btn--danger" data-act="club-adm-status" data-id="' + c.id + '" data-v="suspended">Suspend</button>' : '<button class="btn btn--primary" data-act="club-adm-status" data-id="' + c.id + '" data-v="approved">Reinstate</button>'))).join('');
}

/* ---------- actions ---------- */
const clubRef = (id) => col('communities').doc(id);
Object.assign(ACT, {
  'club-new': () => openClubForm(null),
  'club-edit': (el) => { const c = communityById(el.dataset.id); if (c) openClubForm(c); },
  'club-tab': (el) => { CLUB.tab = el.dataset.v; renderRoute(); },
  'club-ladder': (el) => { RK.list = 'club'; RK.club = el.dataset.id; navigate('#/rankings'); },
  'club-logo': async (el) => {
    const c = communityById(el.dataset.id); if (!c) return;
    const f = await pickImage(); if (!f) return;
    try { const logo = await compressImage(f, 320, 0.82, true); await clubRef(c.id).update({ logo, updatedAt: FV.serverTimestamp() }); toast('Community photo updated', 'ok'); }
    catch (err) { toast(friendlyError(err), 'error'); }
  },
  'club-share': (el) => {
    const c = communityById(el.dataset.id); const url = location.origin + location.pathname + '#/club/' + el.dataset.id;
    if (navigator.share) navigator.share({ title: c ? c.name + ' on RUBIX TENNIS' : 'RUBIX community', url }).catch(() => {}); else copyText(url);
  },
  'club-join': async (el) => {
    const c = communityById(el.dataset.id); if (!c) return;
    if (c.joinPolicy === 'open') {
      try { await clubRef(c.id).update({ memberIds: FV.arrayUnion(S.me.uid), updatedAt: FV.serverTimestamp() }); toast('Welcome to ' + c.name + '!', 'ok'); }
      catch (e) { toast(friendlyError(e), 'error'); }
      return;
    }
    const m = openSheet('<h3 class="sheet-title">Ask to join ' + esc(c.name) + '</h3><p class="sheet-sub">The Head or an assistant approves new members.</p>' +
      '<label class="label">Note (optional)</label><input class="input" id="jr-note" maxlength="140" placeholder="e.g. I play Saturdays at Legon, level ' + esc(S.me.level) + '">' +
      '<button class="btn btn--dark btn--block btn--lg mt" id="jr-go">Send request</button>');
    $('#jr-go', m.el).onclick = (e) => busy(e.currentTarget, async () => {
      try {
        await clubRef(c.id).collection('requests').doc(S.me.uid).set({ uid: S.me.uid, name: S.me.name, level: S.me.level || '', note: $('#jr-note', m.el).value.trim(), createdAt: FV.serverTimestamp() });
        m.close(); toast('Request sent', 'ok'); if (CLUB.redraw) CLUB.redraw();
      } catch (err) { toast(friendlyError(err), 'error'); }
    });
  },
  'club-cancel-req': async (el) => {
    try { await clubRef(el.dataset.id).collection('requests').doc(S.me.uid).delete(); toast('Request cancelled'); if (CLUB.redraw) CLUB.redraw(); }
    catch (e) { toast(friendlyError(e), 'error'); }
  },
  'club-menu': (el) => {
    const c = communityById(el.dataset.id); if (!c) return;
    const sh = openSheet('<div class="action-list"><button data-a="leave" class="danger">' + ico('power') + ' Leave ' + esc(c.name) + '</button><button data-close>' + ico('close') + ' Cancel</button></div>');
    sh.el.onclick = async (e) => {
      const b = e.target.closest('[data-a]'); if (!b) return; sh.close();
      if (!(await confirmSheet('Leave ' + c.name + '?', 'You can ask to join again later.', 'Leave', true))) return;
      try { await clubRef(c.id).update({ memberIds: FV.arrayRemove(S.me.uid), assistants: FV.arrayRemove(S.me.uid), updatedAt: FV.serverTimestamp() }); col('chats').doc('cm_' + c.id).update({ participants: FV.arrayRemove(S.me.uid), admins: FV.arrayRemove(S.me.uid) }).catch(() => {}); toast('You left ' + c.name); }
      catch (err) { toast(friendlyError(err), 'error'); }
    };
  },
  'club-approve': (el) => busy(el, async () => {
    const c = communityById(el.dataset.id), uid = el.dataset.uid; if (!c) return;
    try {
      const b = db.batch();
      b.update(clubRef(c.id), { memberIds: FV.arrayUnion(uid), updatedAt: FV.serverTimestamp() });
      b.delete(clubRef(c.id).collection('requests').doc(uid));
      await b.commit();
      tellVendor(uid, '✅ Welcome to ' + c.name + ' on RUBIX! Open Me → Communities to see members, sessions and events.');
      toast('Member approved', 'ok');
    } catch (e) { toast(friendlyError(e), 'error'); }
  }),
  'club-decline': async (el) => {
    try { await clubRef(el.dataset.id).collection('requests').doc(el.dataset.uid).delete(); toast('Request declined'); }
    catch (e) { toast(friendlyError(e), 'error'); }
  },
  'club-member': (el, e) => {
    if (e) e.stopPropagation();
    const c = communityById(el.dataset.id), uid = el.dataset.uid; if (!c) return;
    const p = playerById(uid) || { uid, name: 'Member' }, role = commRole(c, uid);
    const iAmHead = c.headId === S.me.uid || S.isAdmin, isAsst = role === 'assistant';
    const canRemove = role === 'member' || (iAmHead && role === 'assistant');
    const full = (c.assistants || []).length >= COMM_ASSISTANTS_MAX;
    const sh = openSheet('<div class="row-flex">' + avatarHTML(p, 'md') + '<div><h3 class="sheet-title">' + esc(p.name) + '</h3><div class="muted small">' + (role === 'head' ? 'Head' : isAsst ? 'Assistant' : 'Member') + '</div></div></div><div class="action-list mt">' +
      (iAmHead && role !== 'head' ? (isAsst ? '<button data-a="unasst">' + ico('user') + ' Remove as assistant</button>' : '<button data-a="asst"' + (full ? ' disabled' : '') + '>' + ico('shield') + ' Make assistant' + (full ? ' (5 / 5 already)' : '') + '</button>') : '') +
      '<button data-a="msg">' + ico('chat') + ' Message</button>' +
      (canRemove ? '<button data-a="remove" class="danger">' + ico('block') + ' Remove from community</button>' : '') +
      '<button data-close>' + ico('close') + ' Cancel</button></div>');
    sh.el.onclick = async (ev) => {
      const b = ev.target.closest('[data-a]'); if (!b || b.disabled) return; sh.close();
      try {
        if (b.dataset.a === 'msg') { const id = await ensureChat(uid); navigate('#/chat/' + id); return; }
        if (b.dataset.a === 'asst') { await clubRef(c.id).update({ assistants: FV.arrayUnion(uid), updatedAt: FV.serverTimestamp() }); tellVendor(uid, 'You\'re now an assistant in ' + c.name + '. You can approve members, run events and keep the schedule.'); toast(firstName(p) + ' is now an assistant', 'ok'); }
        if (b.dataset.a === 'unasst') { await clubRef(c.id).update({ assistants: FV.arrayRemove(uid), updatedAt: FV.serverTimestamp() }); toast('Done'); }
        if (b.dataset.a === 'remove' && await confirmSheet('Remove ' + p.name + '?', 'They can ask to join again later.', 'Remove', true)) {
          await clubRef(c.id).update(isAsst ? { memberIds: FV.arrayRemove(uid), assistants: FV.arrayRemove(uid), updatedAt: FV.serverTimestamp() } : { memberIds: FV.arrayRemove(uid), updatedAt: FV.serverTimestamp() });
          col('chats').doc('cm_' + c.id).update({ participants: FV.arrayRemove(uid), admins: FV.arrayRemove(uid) }).catch(() => {});
          toast('Removed');
        }
      } catch (err) { toast(friendlyError(err), 'error'); }
    };
  },
  'club-event': (el) => {
    const c = communityById(el.dataset.id); if (!c) return;
    if (!el.dataset.ev) return openEventForm(c, null);
    clubRef(c.id).collection('events').doc(el.dataset.ev).get().then(s => openEventForm(c, s.exists ? { id: s.id, ...s.data() } : null)).catch(e => toast(friendlyError(e), 'error'));
  },
  'club-event-del': async (el) => {
    if (!(await confirmSheet('Delete this event?', '', 'Delete', true))) return;
    try { await clubRef(el.dataset.id).collection('events').doc(el.dataset.ev).delete(); toast('Event deleted'); } catch (e) { toast(friendlyError(e), 'error'); }
  },
  'club-rsvp': async (el) => {
    const ref = clubRef(el.dataset.id).collection('events').doc(el.dataset.ev);
    try {
      const s = await ref.get(); const going = (s.data() && s.data().going) || [];
      const on = going.includes(S.me.uid);
      await ref.update({ going: on ? FV.arrayRemove(S.me.uid) : FV.arrayUnion(S.me.uid) });
      toast(on ? 'You\'re no longer going' : 'See you there 🎾 · reminder 2 hours before', on ? '' : 'ok');
      const ev = s.data() || {}, cm = communityById(el.dataset.id) || {};
      if (typeof remindAt === 'function') { if (on) remindCancel('ev_' + el.dataset.ev); else remindAt('ev_' + el.dataset.ev, toMs(ev.when), (ev.title || 'Session') + ' in 2 hours', (cm.name || 'Your community') + (ev.place ? ' · ' + ev.place : '') + ' · ' + clock(ev.when), '#/club/' + el.dataset.id); }
    } catch (e) { toast(friendlyError(e), 'error'); }
  },
  'club-pin': async (el) => {
    try { await clubRef(el.dataset.id).collection('posts').doc(el.dataset.post).update({ pinned: el.dataset.v === '1' }); } catch (e) { toast(friendlyError(e), 'error'); }
  },
  'club-post-del': async (el) => {
    if (!(await confirmSheet('Delete this post?', '', 'Delete', true))) return;
    try { await clubRef(el.dataset.id).collection('posts').doc(el.dataset.post).delete(); } catch (e) { toast(friendlyError(e), 'error'); }
  },
  'club-slot-add': (el) => {
    const c = communityById(el.dataset.id); if (!c) return;
    const m = openSheet('<h3 class="sheet-title">Weekly session</h3><p class="sheet-sub">Repeats every week. Shows on the community page.</p>' +
      '<label class="label">Day</label><div class="chips-wrap" id="sl-day">' + DAYS.map(d => '<button type="button" class="fchip ' + (d === 'Sat' ? 'is-on' : '') + '" data-v="' + d + '">' + d + '</button>').join('') + '</div>' +
      '<div class="form-row"><div><label class="label">Starts</label><input class="input" id="sl-s" type="time" value="07:00"></div><div><label class="label">Ends</label><input class="input" id="sl-e" type="time" value="09:00"></div></div>' +
      '<label class="label">What</label><input class="input" id="sl-t" maxlength="40" placeholder="e.g. Group training, Social doubles">' +
      '<label class="label">Where (optional)</label><input class="input" id="sl-p" maxlength="60" value="' + esc(c.homeCourtName || '') + '">' +
      '<button class="btn btn--dark btn--block btn--lg mt" id="sl-go">Add session</button>');
    let day = 'Sat';
    $('#sl-day', m.el).onclick = (e) => { const b = e.target.closest('[data-v]'); if (!b) return; day = b.dataset.v; $$('#sl-day .fchip', m.el).forEach(x => x.classList.toggle('is-on', x === b)); };
    $('#sl-go', m.el).onclick = (e) => busy(e.currentTarget, async () => {
      const slot = { day, start: $('#sl-s', m.el).value, end: $('#sl-e', m.el).value, title: $('#sl-t', m.el).value.trim(), place: $('#sl-p', m.el).value.trim() };
      if (!slot.start) return toast('Pick a start time.', 'error');
      const cur = communityById(c.id);
      if ((cur.schedule || []).length >= 21) return toast('That\'s the maximum of 21 weekly sessions.', 'error');
      try { await clubRef(c.id).update({ schedule: (cur.schedule || []).concat([slot]), updatedAt: FV.serverTimestamp() }); m.close(); toast('Session added', 'ok'); }
      catch (err) { toast(friendlyError(err), 'error'); }
    });
  },
  'club-slot-del': async (el) => {
    const c = communityById(el.dataset.id); if (!c) return;
    const i = Number(el.dataset.i), sched = (c.schedule || []).slice(); sched.splice(i, 1);
    try { await clubRef(c.id).update({ schedule: sched, updatedAt: FV.serverTimestamp() }); } catch (e) { toast(friendlyError(e), 'error'); }
  },
  // admin
  'club-adm-approve': async (el) => {
    const c = communityById(el.dataset.id); if (!c) return;
    try {
      await clubRef(c.id).update({ status: 'approved', rejectReason: '', reviewedBy: S.me.uid, reviewedAt: FV.serverTimestamp() });
      tellVendor(c.headId, '✅ ' + c.name + ' is approved! You\'re its Head. Open Me → Communities to invite members, pick up to 5 assistants and add sessions.');
      toast('Community approved', 'ok');
    } catch (e) { toast(friendlyError(e), 'error'); }
  },
  'club-adm-reject': (el) => {
    const c = communityById(el.dataset.id); if (!c) return;
    const m = openSheet('<h3 class="sheet-title">Reject ' + esc(c.name) + '</h3><p class="sheet-sub">The applicant sees this reason and can apply again.</p><textarea class="input mt" id="cr-r" rows="3" maxlength="300"></textarea><button class="btn btn--danger btn--block btn--lg mt" id="cr-go">Reject</button>');
    $('#cr-go', m.el).onclick = (e) => busy(e.currentTarget, async () => {
      const reason = $('#cr-r', m.el).value.trim();
      try {
        await clubRef(c.id).update({ status: 'rejected', rejectReason: reason, reviewedBy: S.me.uid, reviewedAt: FV.serverTimestamp() });
        tellVendor(c.headId, 'Your community "' + c.name + '" needs changes' + (reason ? ': ' + reason : '.') + ' You can update it from Me → Communities.');
        m.close(); toast('Rejected');
      } catch (err) { toast(friendlyError(err), 'error'); }
    });
  },
  'club-adm-status': async (el) => {
    const v = el.dataset.v;
    if (v === 'suspended' && !(await confirmSheet('Suspend this community?', 'It disappears for members until reinstated.', 'Suspend', true))) return;
    try { await clubRef(el.dataset.id).update({ status: v, reviewedBy: S.me.uid, reviewedAt: FV.serverTimestamp() }); toast(v === 'approved' ? 'Reinstated' : 'Suspended'); }
    catch (e) { toast(friendlyError(e), 'error'); }
  },
  'club-adm-head': (el) => {
    const c = communityById(el.dataset.id); if (!c) return;
    const members = (c.memberIds || []).map(u => playerById(u) || { uid: u, name: u }).sort((a, b) => a.name.localeCompare(b.name));
    const m = openSheet('<h3 class="sheet-title">Change head of ' + esc(c.name) + '</h3><p class="sheet-sub">Pick a member. The old head stays as a member.</p>' +
      '<div class="pick-list">' + members.map(p => '<button type="button" class="pick ' + (p.uid === c.headId ? 'is-on' : '') + '" data-uid="' + p.uid + '">' + avatarHTML(p, 'xs') + '<span>' + esc(p.name) + '</span></button>').join('') + '</div>' +
      '<button class="btn btn--dark btn--block btn--lg mt" id="ch-go">Save</button>');
    let pick = c.headId;
    $('.pick-list', m.el).onclick = (e) => { const b = e.target.closest('[data-uid]'); if (!b) return; pick = b.dataset.uid; $$('.pick', m.el).forEach(x => x.classList.toggle('is-on', x === b)); };
    $('#ch-go', m.el).onclick = (e) => busy(e.currentTarget, async () => {
      if (pick === c.headId) { m.close(); return; }
      try {
        await clubRef(c.id).update({ headId: pick, assistants: (c.assistants || []).filter(u => u !== pick), memberIds: FV.arrayUnion(pick), updatedAt: FV.serverTimestamp() });
        tellVendor(pick, 'You\'re now the Head of ' + c.name + ' on RUBIX.');
        m.close(); toast('Head changed', 'ok'); logAdmin('community-head', 'community', c.id, c.name, 'new head: ' + ((playerById(pick) || {}).name || ''));
      } catch (err) { toast(friendlyError(err), 'error'); }
    });
  }
});

/* ---------- v8: distance to a community (its home court) and the QR share page ---------- */
function commDistance(c) {
  const court = c && c.homeCourtId ? courtById(c.homeCourtId) : null;
  return court && court.lat != null ? haversineKm(S.myLoc, court) : null;
}
function mountClubShare(el, params) {
  const c = communityById(params.id);
  if (!c) { el.innerHTML = '<div class="x8 x8-page">' + x8Head('Share community', '#/communities') + '<div class="loading"><span class="spin"></span></div></div>'; return onData(k => { if (k === 'communities' && communityById(params.id)) mountClubShare(el, params); }); }
  const link = appLink('#/club/' + c.id), n = (c.memberIds || []).length;
  el.innerHTML = '<div class="x8 x8-page x8-narrow">' + x8Head('Share community', '#/club/' + c.id) +
    '<section class="x8-card x8-hero">' + commLogoHTML(c, 'lg') + '<h2 class="x8-h1">' + esc(c.name) + '</h2><p class="muted">' + esc([c.city, c.region].filter(Boolean).join(', ')) + ' · ' + n + ' member' + (n === 1 ? '' : 's') + '</p>' +
      '<div class="x8-qr x8-qr--big" id="cs-qr">' + qrSVG(link, 220) + '</div>' +
      '<p class="muted small">Scan with any phone camera to open the community and join.</p>' +
      '<div class="x8-linkbox"><span class="grow">' + esc(link.replace(/^https?:\/\//, '')) + '</span><button class="x8-link" data-act="cs-copy">Copy</button></div>' +
      '<div class="x8-btnrow"><button class="x8-btn x8-btn--lime" data-act="cs-share">' + ico('share') + ' Share</button><button class="x8-btn x8-btn--ghost" data-act="cs-dl">' + ico('download') + ' Download</button></div></section></div>';
  const h = (e) => {
    const b = e.target.closest('[data-act^="cs-"]'); if (!b) return; e.stopPropagation();
    if (b.dataset.act === 'cs-copy') copyText(link).then(() => { b.textContent = 'Copied'; });
    if (b.dataset.act === 'cs-share') shareLink('Join ' + c.name + ' on RUBIX TENNIS', link);
    if (b.dataset.act === 'cs-dl') downloadQR($('#cs-qr', el), 'rubix-' + c.name.replace(/\W+/g, '-'));
  };
  el.addEventListener('click', h, true);
  return () => el.removeEventListener('click', h, true);
}
