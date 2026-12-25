/* ============================================================
   RUBIX TENNIS — main.js
   Router · navigation (top bar on desktop, tab bar on phones) · boot
   ============================================================ */

const ROUTES = [
  [/^#\/discover$/, (el) => mountDiscover(el), { tab: 'discover', full: true }],
  [/^#\/live$/, (el) => mountLive(el), { tab: 'live' }],
  [/^#\/match\/([\w-]+)$/, (el, m) => mountMatch(el, { id: m[1] }), { tab: 'live' }],
  [/^#\/rankings$/, (el) => mountRankings(el), { tab: 'rankings' }],
  [/^#\/chats$/, (el) => mountChats(el, {}), { tab: 'chats', chat: true }],
  [/^#\/chat\/([\w-]+)$/, (el, m) => mountChats(el, { id: m[1] }), { tab: 'chats', chat: true, chatOpen: true }],
  [/^#\/feed$/, (el) => mountFeed(el), { tab: 'feed' }],
  [/^#\/post\/([\w-]+)$/, (el, m) => mountPost(el, { id: m[1] }), { tab: 'feed' }],
  [/^#\/me$/, (el) => mountProfile(el, {}), { tab: 'me' }],
  [/^#\/player\/([\w-]+)$/, (el, m) => m[1] === (S.me && S.me.uid) ? navigate('#/me') : mountProfile(el, { uid: m[1] }), { tab: null }],
  [/^#\/edit$/, (el) => mountEdit(el), { tab: 'me' }],
  [/^#\/safety$/, (el) => mountSafety(el), { tab: 'me' }],
  [/^#\/courts$/, (el) => mountCourts(el), { tab: 'courts' }],
  [/^#\/court\/([\w-]+)\/manage$/, (el, m) => mountCourtManage(el, { id: m[1] }), { tab: 'courts' }],
  [/^#\/court\/([\w-]+)$/, (el, m) => mountCourt(el, { id: m[1] }), { tab: 'courts' }],
  [/^#\/admin(?:\/([\w-]+))?(?:\/([\w-]+))?$/, (el, m) => mountAdmin(el, { sec: m[1] || '', id: m[2] || '' }), { tab: 'me', admin: true }],
  [/^#\/shop$/, (el) => mountShop(el), { tab: 'shop' }],
  [/^#\/item\/([\w-]+)$/, (el, m) => mountItem(el, { id: m[1] }), { tab: 'shop' }],
  [/^#\/seller\/([\w-]+)$/, (el, m) => mountSeller(el, { uid: m[1] }), { tab: 'shop' }],
  [/^#\/sell$/, (el) => mountSell(el), { tab: 'shop' }],
  [/^#\/sell\/new$/, (el) => mountListingEditor(el, {}), { tab: 'shop' }],
  [/^#\/sell\/bulk$/, (el) => mountBulkSell(el), { tab: 'shop' }],
  [/^#\/sell\/edit\/([\w-]+)$/, (el, m) => mountListingEditor(el, { id: m[1] }), { tab: 'shop' }],
  [/^#\/id$/, (el) => mountIdCard(el), { tab: 'me' }],
  [/^#\/coach$/, (el) => mountCoach(el), { tab: 'me' }],
  [/^#\/meet\/([\w-]+)$/, (el, m) => mountMeet(el, { id: m[1] }), { tab: 'discover', full: true }],
  [/^#\/privacy$/, (el) => mountPrivacy(el), { tab: 'me' }],
  [/^#\/communities$/, (el) => mountClubs(el), { tab: 'community' }],
  [/^#\/club\/([\w-]+)$/, (el, m) => mountClub(el, { id: m[1] }), { tab: 'community' }]
];
const TABS = [
  { id: 'discover', label: 'Discover', icon: 'pin', to: '#/discover' },
  { id: 'live', label: 'Live', icon: 'live', to: '#/live' },
  { id: 'rankings', label: 'Rankings', icon: 'chart', to: '#/rankings' },
  { id: 'chats', label: 'Chats', icon: 'chat', to: '#/chats' },
  { id: 'me', label: 'Me', icon: 'user', to: '#/me' }
];
const TOP_LINKS = [
  { id: 'discover', label: 'Discover', to: '#/discover' },
  { id: 'live', label: 'Live', to: '#/live' },
  { id: 'rankings', label: 'Rankings', to: '#/rankings' },
  { id: 'chats', label: 'Chats', to: '#/chats' },
  { id: 'shop', label: 'Shop', to: '#/shop' },
  { id: 'community', label: 'Community', to: '#/communities' },
  { id: 'feed', label: 'Feed', to: '#/feed' },
  { id: 'courts', label: 'Courts', to: '#/courts' }
];

let cleanup = null;
const BOOT_HASH = location.hash; // e.g. a scanned QR link, kept through sign-up
let currentTab = null;

function navigate(hash) {
  if (location.hash === hash) renderRoute();
  else location.hash = hash;
}
window.navigate = navigate;

function renderRoute() {
  const view = $('#view');
  if (cleanup) { try { cleanup(); } catch (e) { console.error(e); } cleanup = null; }
  $$('.modal').forEach(m => m.remove());
  if (!S.user) return;
  if (!S.me || !S.me.profileComplete) { showOnboarding(); return; }
  if (banActive(S.me)) {
    document.body.className = 'route-banned';
    const until = banEndText(S.me);
    view.innerHTML = '<div class="ban-screen"><div class="ban-card">' + ico('block', 'ico--xl') +
      '<h1>Your account is suspended</h1>' +
      '<p>' + (until ? 'You can use RUBIX again from <b>' + esc(until) + '</b>.' : 'This suspension has no end date.') + '</p>' +
      (S.me.banReason ? '<div class="ban-card__reason"><span>Reason</span>' + esc(S.me.banReason) + '</div>' : '') +
      '<p class="muted small">While suspended you can\'t post, message, send requests or appear on the map. If you think this is a mistake, contact a RUBIX admin.</p>' +
      '<button class="btn btn--dark btn--block btn--lg" data-act="signout">Sign out</button></div></div>';
    return;
  }
  const hash = location.hash || '#/discover';
  let match = null, def = null;
  for (const r of ROUTES) { const m = hash.match(r[0]); if (m) { match = m; def = r; break; } }
  if (!def) { navigate('#/discover'); return; }
  const opts = def[2];
  currentTab = opts.tab;
  document.body.className = 'in-app' + (opts.full ? ' route-full' : '') + (opts.chat ? ' route-chat' : '') + (opts.chatOpen ? ' route-chat-open' : '') + (opts.admin ? ' route-admin' : '');
  view.scrollTop = 0; window.scrollTo(0, 0);
  try { cleanup = def[1](view, match) || null; }
  catch (e) { console.error(e); view.innerHTML = '<div class="page">' + emptyCard('close', 'Something went wrong', friendlyError(e)) + '</div>'; }
  paintNav();
}
window.addEventListener('hashchange', () => { if (S.me && S.me.profileComplete) renderRoute(); });

/* ---------------- navigation chrome ---------------- */
function paintNav() {
  if (!S.me) return;
  const unread = unreadChats();
  const confirms = pendingConfirmations().length;
  const badge = (id) => {
    const conf = id === 'live' ? pendingConfirmations().map(m => m.id) : [];
    const n = id === 'chats' ? unread : id === 'live' ? confirms + (typeof pendingReviews === 'function' ? pendingReviews(REVIEW_AUTO_MS).filter(x => !conf.includes(x.id)).length : 0) : 0;
    return n ? '<span class="nbadge">' + (n > 9 ? '9+' : n) + '</span>' : '';
  };
  $('#tabbar').innerHTML = TABS.map(t => '<button class="tab ' + (currentTab === t.id ? 'is-on' : '') + '" data-act="nav" data-to="' + t.to + '"><span class="tab__i">' + ico(t.icon) + badge(t.id) + '</span><span>' + t.label + '</span></button>').join('');
  $('#topnav').innerHTML =
    (typeof sportBrandHTML === 'function' ? sportBrandHTML('brand--nav') : '<button class="brand brand--nav" data-act="nav" data-to="#/discover"><img class="brand__logo" src="logo-sm.png" alt="">RUBIX TENNIS</button>') +
    '<nav class="topnav__links">' + TOP_LINKS.map(l => '<button class="topnav__a ' + (currentTab === l.id ? 'is-on' : '') + '" data-act="nav" data-to="' + l.to + '">' + l.label + badge(l.id) + '</button>').join('') + '</nav>' +
    '<div class="grow"></div>' +
    '<button class="avail-pill avail-pill--nav ' + (S.available ? 'is-on' : '') + '" data-act="toggle-available"><span class="avail-pill__dot"></span>' + (S.available ? 'Available' : 'Go available') + '</button>' +
    '<button class="icon-btn icon-btn--flat" data-act="theme" aria-label="Toggle dark mode">' + ico(currentTheme() === 'dark' ? 'sun' : 'moon') + '</button>' +
    '<button class="topnav__me ' + (currentTab === 'me' ? 'is-on' : '') + '" data-act="nav" data-to="#/me">' + avatarHTML(S.me, 'xs') + '<span>' + esc(firstName(S.me)) + '</span></button>';
  paintFlowBanner();
  paintAnnouncement();
}

/* ---------------- admin announcements ---------------- */
function seenAnnouncements() { try { return JSON.parse(localStorage.getItem('rubix-ann-seen') || '[]'); } catch (e) { return []; } }
function annForMe(a) {
  if (!a || !S.me || !isFresh(a.createdAt)) return false;
  const au = a.audience || { kind: 'all' };
  if (au.kind === 'community') return (communityById(au.id) || { memberIds: [] }).memberIds.includes(S.me.uid);
  if (au.kind === 'city') { const c = String(au.city || '').toLowerCase().trim(); return !!c && [S.me.city, S.me.region].some(x => String(x || '').toLowerCase().includes(c)); }
  return true;
}
function paintAnnouncement() {
  let el = $('#ann-root');
  if (!el) { el = document.createElement('div'); el.id = 'ann-root'; document.body.appendChild(el); }
  const seen = seenAnnouncements();
  const a = !document.body.classList.contains('route-admin') && S.announcements.find(x => annForMe(x) && !seen.includes(x.id));
  if (!a) { el.innerHTML = ''; return; }
  el.innerHTML = '<div class="ann" role="status"><div class="ann__eyebrow">' + ico('megaphone') + ' RUBIX TENNIS</div>' +
    '<b class="ann__t">' + esc(a.title) + '</b><p class="ann__b">' + esc(a.body) + '</p>' +
    '<button class="ann__x" data-act="ann-dismiss" data-id="' + a.id + '">Got it</button></div>';
}
ACT['ann-dismiss'] = (el) => { const s = seenAnnouncements(); s.push(el.dataset.id); try { localStorage.setItem('rubix-ann-seen', JSON.stringify(s.slice(-50))); } catch (e) {} paintAnnouncement(); };
function paintFlowBanner() {
  let el = $('#flow-banner');
  if (!el) { el = document.createElement('div'); el.id = 'flow-banner'; document.body.appendChild(el); }
  const onDiscover = (location.hash || '#/discover') === '#/discover';
  const meet = S.me && typeof activeMeets === 'function' ? activeMeets()[0] : null;
  if (meet && !location.hash.startsWith('#/meet/')) {
    const p = playerById(meetPartner(meet)) || { name: 'your partner' };
    el.innerHTML = '<button class="flow-pill flow-pill--ok" data-act="nav" data-to="#/meet/' + meet.id + '">' + ico('nav') + ' Meet-up with ' + esc(firstName(p)) + ' · Live route</button>';
    return;
  }
  const req = S.me && activeRequest();
  const matched = S.me && recentMatchRequest();
  if (onDiscover || (!req && !matched)) { el.innerHTML = ''; return; }
  el.innerHTML = matched
    ? '<button class="flow-pill flow-pill--ok" data-act="nav" data-to="#/discover">' + ico('check') + ' Matched with ' + esc(firstName(playerById(matched.acceptedBy || matched.toId))) + ' · View</button>'
    : '<button class="flow-pill" data-act="nav" data-to="#/discover"><span class="pulse-dot"></span>' + (req.toId ? 'Waiting for ' + esc(firstName(playerById(req.toId))) : 'Finding a partner…') + ' · View</button>';
}

/* ---------------- onboarding + gate ---------------- */
let gateMode = 'signin';
function showGate() {
  document.body.className = 'route-gate';
  $('#topnav').hidden = true; $('#tabbar').hidden = true;
  $('#view').innerHTML = gateHTML(gateMode);
  $('#incoming-root').innerHTML = '';
  const fb = $('#flow-banner'); if (fb) fb.innerHTML = '';
  const form = $('#emailForm');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = $('#authEmail').value.trim(), pass = $('#authPass').value;
    await busy(form.querySelector('button[type=submit]'), async () => {
      try {
        if (gateMode === 'signup') {
          const cred = await auth.createUserWithEmailAndPassword(email, pass);
          try { await sendVerifyEmail(cred.user); } catch (e) { console.warn('verify email', e); }
        } else await auth.signInWithEmailAndPassword(email, pass);
      } catch (err) { toast(err.message, 'error'); }
    });
  });
}
function showOnboarding() {
  document.body.className = 'route-onboard';
  $('#topnav').hidden = true; $('#tabbar').hidden = true;
  $('#view').innerHTML = onboardingHTML();
}
async function finishOnboarding(btn) {
  readOnboardingInputs();
  const d = OB.d;
  await busy(btn, async () => {
    const doc = {
      uid: S.user.uid, name: d.name, nameLower: d.name.toLowerCase(), photo: d.photo || '', cover: '',
      level: d.sport === 'tennis' ? d.level : '', levels: d.sport === 'tennis' ? {} : { [d.sport]: d.level },
      hand: d.hand, surface: d.sport === 'tennis' ? d.surface : '', side: d.sport === 'padel' ? d.side : '', city: d.city, region: d.region, bio: d.bio,
      playstyle: d.playstyle, interests: d.interests, role: 'player', isNational: false, banned: false,
      sports: [d.sport], notif: { sports: [d.sport] },
      blocked: [], profileComplete: true, createdAt: FV.serverTimestamp(), updatedAt: FV.serverTimestamp()
    };
    try {
      await col('players').doc(S.user.uid).set(doc, { merge: true });
      S.me = { ...doc, uid: S.user.uid };
      OB.d = null; OB.step = 1;
      // v8.2: start in the sport they signed up for, without the front page
      S.sport = d.sport; try { localStorage.setItem('rubix-sport', d.sport); sessionStorage.setItem('rubix-sport-picked', '1'); } catch (e) {}
      if (typeof paintSportBrand === 'function') paintSportBrand();
      toast('Welcome to ' + SPORTS[d.sport].brand + ', ' + d.name.split(' ')[0], 'ok');
      enterApp(/^#\/(player|item|seller|match|club|g)\//.test(BOOT_HASH) ? BOOT_HASH : '#/discover');
    } catch (e) { toast(friendlyError(e), 'error'); }
  });
}

Object.assign(ACT, {
  'nav': (el) => navigate(el.dataset.to),
  'back': () => { if (history.length > 1 && document.referrer !== undefined) history.back(); else navigate('#/discover'); },
  'google-signin': () => googleSignIn(),
  'gate-mode': (el) => { gateMode = el.dataset.v; showGate(); },
  'reset-pass': async () => {
    const email = ($('#authEmail') || {}).value;
    if (!email) return toast('Enter your email first.', 'error');
    try { await auth.sendPasswordResetEmail(email.trim()); toast('Password reset email sent.', 'ok'); } catch (e) { toast(e.message, 'error'); }
  },
  'ob-photo': async () => {
    readOnboardingInputs();
    const f = await pickImage(); if (!f) return;
    try { OB.d.photo = await compressImage(f, 320, 0.82, true); showOnboarding(); } catch (e) { toast(e.message, 'error'); }
  },
  'ob-set': (el) => { readOnboardingInputs(); OB.d[el.dataset.f] = el.dataset.v; showOnboarding(); },
  'ob-toggle': (el) => { readOnboardingInputs(); const a = OB.d[el.dataset.f], i = a.indexOf(el.dataset.v); if (i > -1) a.splice(i, 1); else a.push(el.dataset.v); showOnboarding(); },
  'ob-next': () => {
    readOnboardingInputs();
    if (OB.step === 1 && !OB.d.sport) return toast('Pick your sport to continue.', 'error');
    if (OB.step === 2 && OB.d.name.length < 2) return toast('Enter your name to continue.', 'error');
    if (OB.step === 4 && !OB.d.city) return toast('Enter your city or area.', 'error');
    OB.step = Math.min(5, OB.step + 1); showOnboarding(); window.scrollTo(0, 0);
  },
  'ob-sport': (el) => { // v8.2: picking the sport sets that sport's level scale and choices
    const s = el.dataset.v, d = OB.d; if (d.sport === s) return;
    d.sport = s; d.level = SPORTS[s].level.def.toFixed(1);
    d.playstyle = [OB_STYLES[s][0]]; d.interests = [s === 'tennis' ? 'Singles' : 'Doubles'];
    showOnboarding();
  },
  'ob-back': () => { readOnboardingInputs(); OB.step = Math.max(1, OB.step - 1); showOnboarding(); },
  'ob-finish': (el) => finishOnboarding(el)
});

/* ---------------- global events ---------------- */
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const fn = ACT[el.dataset.act];
  if (!fn) return;
  if (el.tagName === 'A' && !el.dataset.to) return;
  e.preventDefault();
  Promise.resolve(fn(el, e)).catch(err => { console.error(err); toast(friendlyError(err), 'error'); });
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'ob-level' && OB.d) { readOnboardingInputs(); OB.d.level = parseFloat(e.target.value).toFixed(1); const pos = e.target.value; showOnboarding(); const r = $('#ob-level'); if (r) { r.value = pos; r.focus(); } }
});

onData((kind) => {
  if (!S.me || !S.me.profileComplete) return;
  if (['chats', 'matches', 'presence', 'players', 'myRequests', 'theme', 'meetups'].includes(kind)) paintNav();
  if (['requests', 'presence', 'players', 'myLoc', 'tick'].includes(kind)) renderIncoming();
  if (kind.startsWith('accepted:')) {
    const r = S.myRequests.find(x => 'accepted:' + x.id === kind);
    const p = r && playerById(r.acceptedBy);
    toast((p ? firstName(p) : 'A player') + ' accepted your request! 🎾', 'ok');
    beep();
    if (typeof alertUser === 'function') alertUser('Matched! · RUBIX', (p ? p.name : 'A player') + ' accepted your request', 'acc-' + r.id, '#/discover');
    paintFlowBanner();
  }
  if (kind === 'players' && banActive(S.me) !== document.body.classList.contains('route-banned')) renderRoute();
  if (['announcements', 'players', 'communities'].includes(kind)) paintAnnouncement();
  if (['matches', 'reviews', 'meetups'].includes(kind) && typeof maybeAutoReview === 'function') maybeAutoReview();
  if (kind === 'reviews' || kind === 'meetups') paintNav();
});

/* ---------------- boot ---------------- */
let presenceResumed = false;
function enterApp(hash) {
  $('#topnav').hidden = false; $('#tabbar').hidden = false;
  startData();
  presenceResumed = false;
  const off = onData(k => { if (k === 'presence' && !presenceResumed && S.me) { presenceResumed = true; resumePresence(); off(); } });
  if (hash) { if (location.hash === hash) renderRoute(); else location.hash = hash; }
  else if (!location.hash || location.hash === '#/' || location.hash === '#') location.hash = '#/discover';
  else renderRoute();
}

auth.onAuthStateChanged(async (user) => {
  stopData();
  if (cleanup) { try { cleanup(); } catch (e) {} cleanup = null; }
  stopWatching();
  S.available = false;
  if (!user) { S.user = null; S.me = null; showGate(); return; }
  S.user = user;
  // Email/password accounts must confirm their address before using RUBIX (Google accounts are already verified).
  if (!user.emailVerified && (user.providerData || []).some(p => p.providerId === 'password')) { showVerify(); return; }
  document.body.className = 'route-gate';
  $('#view').innerHTML = '<div class="boot"><img class="gate__logo gate__logo--img" src="logo.png" alt="RUBIX TENNIS"><span class="spin spin--light"></span></div>';
  try {
    await loadMyProfile();
    if (!S.me || !S.me.profileComplete) { OB.d = null; OB.step = 1; showOnboarding(); return; }
    enterApp();
  } catch (e) {
    console.error(e);
    $('#view').innerHTML = '<div class="gate"><div class="gate__inner"><img class="gate__logo gate__logo--img" src="logo.png" alt="RUBIX TENNIS"><p class="gate__sub">' + esc(friendlyError(e)) + '</p><button class="btn btn--light" data-act="signout-now">Sign out</button></div></div>';
  }
});
ACT['signout-now'] = () => auth.signOut();

/* ---------------- verify email ---------------- */
/* v8.2.2: the confirm link brings people back to RUBIX TENNIS (not another site).
   If Firebase doesn't allow this address yet, it falls back to the plain link. */
async function sendVerifyEmail(user) {
  const url = location.origin + location.pathname;
  try { await user.sendEmailVerification({ url, handleCodeInApp: false }); }
  catch (e) {
    if (/continue-uri|unauthorized|invalid-continue/i.test((e && e.code) || '')) { console.warn('verify link: add this site to Firebase authorized domains', e.code); await user.sendEmailVerification(); }
    else throw e;
  }
}
let verifyWatch = null;
async function verifyAutoCheck() {
  if (!auth.currentUser || auth.currentUser.emailVerified) return;
  try { await auth.currentUser.reload(); } catch (e) { return; }
  if (auth.currentUser.emailVerified) { await auth.currentUser.getIdToken(true); toast('Email confirmed ✓', 'ok'); location.reload(); }
}
function showVerify() {
  // check again whenever they come back to the app after opening the email
  if (!verifyWatch) { verifyWatch = () => { if (!document.hidden) verifyAutoCheck(); }; document.addEventListener('visibilitychange', verifyWatch); window.addEventListener('focus', verifyWatch); }
  document.body.className = 'route-gate';
  $('#topnav').hidden = true; $('#tabbar').hidden = true;
  $('#view').innerHTML = '<div class="gate"><div class="gate__glow"></div><div class="gate__inner">' +
    '<img class="gate__logo gate__logo--img" src="logo.png" alt="RUBIX TENNIS">' +
    '<h1 class="gate__title" style="font-size:26px">Confirm your email</h1>' +
    '<p class="gate__sub">We sent a link to <b>' + esc(S.user.email || '') + '</b>.<br>Open it, then come back and tap “I’ve confirmed”.</p>' +
    '<div class="gate__card stack">' +
      '<button class="btn btn--primary btn--block btn--lg" data-act="verify-check">I’ve confirmed my email</button>' +
      '<button class="btn btn--light btn--block" data-act="verify-resend">Send the link again</button>' +
      '<div class="gate__links"><button class="link" data-act="signout-now">Use a different account</button></div>' +
    '</div><div class="gate__foot">CHECK YOUR SPAM FOLDER IF IT ISN’T IN YOUR INBOX</div></div></div>';
}
ACT['verify-check'] = (el) => busy(el, async () => {
  await S.user.reload();
  if (!auth.currentUser.emailVerified) return toast('Not confirmed yet — open the link in the email first.', 'error');
  await auth.currentUser.getIdToken(true); // refresh so Firestore sees the verified email
  toast('Email confirmed ✓', 'ok');
  location.reload();
});
ACT['verify-resend'] = (el) => busy(el, async () => {
  try { await sendVerifyEmail(S.user); toast('Link sent — check your inbox.', 'ok'); }
  catch (e) { toast(e.code === 'auth/too-many-requests' ? 'Please wait a few minutes before sending another link.' : friendlyError(e), 'error'); }
});

// The service worker (installable app, offline, push alerts, quiet updates) is registered in app8.js

window.addEventListener('pagehide', () => {
  // Best effort: stop showing me on the map when the app closes. Stale positions also expire after 20 minutes.
  if (S.available && S.me) { try { col('presence').doc(S.me.uid).set({ available: false }, { merge: true }); } catch (e) {} }
});
