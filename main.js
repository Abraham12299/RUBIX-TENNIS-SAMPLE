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
  [/^#\/u\/([a-z0-9.-]+)$/, (el, m) => { const p = playerByUserId(m[1]); if (p) return navigate(p.uid === S.me.uid ? '#/me' : '#/player/' + p.uid); el.innerHTML = '<div class="page">' + pageHead('Player', { back: true }) + emptyCard('user', 'No player with ID @' + m[1], 'Check the spelling — IDs look like @kwame.mensah') + '</div>'; }, { tab: null }],
  [/^#\/player\/([\w-]+)$/, (el, m) => m[1] === (S.me && S.me.uid) ? navigate('#/me') : mountProfile(el, { uid: m[1] }), { tab: null }],
  [/^#\/edit$/, (el) => mountEdit(el), { tab: 'me' }],
  [/^#\/safety$/, (el) => mountSafety(el), { tab: 'me' }],
  [/^#\/courts$/, (el) => mountCourts(el), { tab: 'courts' }],
  [/^#\/court\/([\w-]+)$/, (el, m) => mountCourt(el, { id: m[1] }), { tab: 'courts' }],
  [/^#\/admin$/, (el) => mountAdmin(el), { tab: 'me' }],
  [/^#\/shop$/, (el) => mountShop(el), { tab: 'shop' }],
  [/^#\/item\/([\w-]+)$/, (el, m) => mountItem(el, { id: m[1] }), { tab: 'shop' }],
  [/^#\/seller\/([\w-]+)$/, (el, m) => mountSeller(el, { uid: m[1] }), { tab: 'shop' }],
  [/^#\/sell$/, (el) => mountSell(el), { tab: 'shop' }],
  [/^#\/sell\/new$/, (el) => mountListingEditor(el, {}), { tab: 'shop' }],
  [/^#\/sell\/edit\/([\w-]+)$/, (el, m) => mountListingEditor(el, { id: m[1] }), { tab: 'shop' }],
  [/^#\/id$/, (el) => mountIdCard(el), { tab: 'me' }]
];
const TABS = [
  { id: 'discover', label: 'Home', icon: 'pin', to: '#/discover' },
  { id: 'live', label: 'Matches', icon: 'live', to: '#/live' },
  { id: 'shop', label: 'Shop', icon: 'bag', to: '#/shop' },
  { id: 'chats', label: 'Chat', icon: 'chat', to: '#/chats' },
  { id: 'me', label: 'Profile', icon: 'user', to: '#/me' }
];
const TOP_LINKS = [
  { id: 'discover', label: 'Discover', to: '#/discover' },
  { id: 'live', label: 'Matches', to: '#/live' },
  { id: 'rankings', label: 'Rankings', to: '#/rankings' },
  { id: 'chats', label: 'Chats', to: '#/chats' },
  { id: 'shop', label: 'Shop', to: '#/shop' },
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
  if (S.me.banned) {
    document.body.className = '';
    view.innerHTML = '<div class="page page--narrow">' + emptyCard('block', 'Your account is suspended', 'Contact a RUBIX admin if you think this is a mistake.', '<button class="btn btn--dark" data-act="signout">Sign out</button>') + '</div>';
    return;
  }
  const hash = location.hash || '#/discover';
  let match = null, def = null;
  for (const r of ROUTES) { const m = hash.match(r[0]); if (m) { match = m; def = r; break; } }
  if (!def) { navigate('#/discover'); return; }
  const opts = def[2];
  currentTab = opts.tab;
  document.body.className = 'in-app' + (opts.full ? ' route-full' : '') + (opts.chat ? ' route-chat' : '') + (opts.chatOpen ? ' route-chat-open' : '');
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
    const n = id === 'chats' ? unread : id === 'live' ? confirms : 0;
    return n ? '<span class="nbadge">' + (n > 9 ? '9+' : n) + '</span>' : '';
  };
  $('#tabbar').innerHTML = TABS.map(t => '<button class="tab ' + (currentTab === t.id ? 'is-on' : '') + '" data-act="nav" data-to="' + t.to + '"><span class="tab__i">' + ico(t.icon) + badge(t.id) + '</span><span>' + t.label + '</span></button>').join('');
  $('#topnav').innerHTML =
    '<button class="brand brand--nav" data-act="nav" data-to="#/discover"><span class="brand__mark">' + LOGO_SVG + '</span>RUBIX TENNIS</button>' +
    '<nav class="topnav__links">' + TOP_LINKS.map(l => '<button class="topnav__a ' + (currentTab === l.id ? 'is-on' : '') + '" data-act="nav" data-to="' + l.to + '">' + l.label + badge(l.id) + '</button>').join('') + '</nav>' +
    '<div class="grow"></div>' +
    '<button class="avail-pill avail-pill--nav ' + (S.available ? 'is-on' : '') + '" data-act="toggle-available"><span class="avail-pill__dot"></span>' + (S.available ? 'Available' : 'Go available') + '</button>' +
    '<button class="icon-btn icon-btn--flat" data-act="theme" aria-label="Toggle dark mode">' + ico(currentTheme() === 'dark' ? 'sun' : 'moon') + '</button>' +
    '<button class="topnav__me ' + (currentTab === 'me' ? 'is-on' : '') + '" data-act="nav" data-to="#/me">' + avatarHTML(S.me, 'xs') + '<span>' + esc(firstName(S.me)) + '</span></button>';
  paintFlowBanner();
}
function paintFlowBanner() {
  let el = $('#flow-banner');
  if (!el) { el = document.createElement('div'); el.id = 'flow-banner'; document.body.appendChild(el); }
  const onDiscover = (location.hash || '#/discover') === '#/discover';
  const req = S.me && activeRequest();
  const matched = S.me && recentMatchRequest();
  if (onDiscover || (!req && !matched)) { el.innerHTML = ''; return; }
  el.innerHTML = matched
    ? '<button class="flow-pill flow-pill--ok" data-act="nav" data-to="#/discover">' + ico('check') + ' Matched with ' + esc(firstName(playerById(matched.acceptedBy || matched.toId))) + ' · View</button>'
    : '<button class="flow-pill" data-act="nav" data-to="#/discover"><span class="pulse-dot"></span>' + (req.toId ? 'Waiting for ' + esc(firstName(playerById(req.toId))) : 'Finding a partner…') + ' · View</button>';
}

/* ---------------- onboarding + gate ---------------- */
function showGate() {
  document.body.className = 'route-gate';
  $('#topnav').hidden = true; $('#tabbar').hidden = true;
  $('#view').innerHTML = gateHTML();
  $('#incoming-root').innerHTML = '';
  const fb = $('#flow-banner'); if (fb) fb.innerHTML = '';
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
      level: d.level, hand: d.hand, surface: d.surface, city: d.city, region: d.region, bio: d.bio,
      playstyle: d.playstyle, interests: d.interests, role: 'player', isNational: false, banned: false,
      blocked: [], profileComplete: true, createdAt: FV.serverTimestamp(), updatedAt: FV.serverTimestamp()
    };
    try {
      await col('players').doc(S.user.uid).set(doc, { merge: true });
      S.me = { ...doc, uid: S.user.uid };
      OB.d = null; OB.step = 1;
      toast('Welcome to RUBIX, ' + d.name.split(' ')[0] + ' 🎾', 'ok');
      enterApp(/^#\/(player|item|seller|match|u)\//.test(BOOT_HASH) ? BOOT_HASH : '#/discover');
    } catch (e) { toast(friendlyError(e), 'error'); }
  });
}

Object.assign(ACT, {
  'nav': (el) => navigate(el.dataset.to),
  'back': () => { if (history.length > 1 && document.referrer !== undefined) history.back(); else navigate('#/discover'); },
  'google-signin': () => googleSignIn(),
  'ob-photo': async () => {
    readOnboardingInputs();
    const f = await pickImage(); if (!f) return;
    try { OB.d.photo = await compressImage(f, 320, 0.82, true); showOnboarding(); } catch (e) { toast(e.message, 'error'); }
  },
  'ob-set': (el) => { readOnboardingInputs(); OB.d[el.dataset.f] = el.dataset.v; showOnboarding(); },
  'ob-toggle': (el) => { readOnboardingInputs(); const a = OB.d[el.dataset.f], i = a.indexOf(el.dataset.v); if (i > -1) a.splice(i, 1); else a.push(el.dataset.v); showOnboarding(); },
  'ob-next': () => {
    readOnboardingInputs();
    if (OB.step === 1 && OB.d.name.length < 2) return toast('Enter your name to continue.', 'error');
    if (OB.step === 3 && !OB.d.city) return toast('Enter your city or area.', 'error');
    OB.step = Math.min(4, OB.step + 1); showOnboarding(); window.scrollTo(0, 0);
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
  if (['chats', 'matches', 'presence', 'players', 'myRequests', 'theme'].includes(kind)) paintNav();
  if (['requests', 'presence', 'players', 'myLoc', 'tick'].includes(kind)) renderIncoming();
  if (kind.startsWith('accepted:')) {
    const r = S.myRequests.find(x => 'accepted:' + x.id === kind);
    const p = r && playerById(r.acceptedBy);
    toast((p ? firstName(p) : 'A player') + ' accepted your request! 🎾', 'ok');
    beep();
    paintFlowBanner();
  }
  if (kind === 'players' && S.me.banned && !document.body.classList.contains('route-banned')) renderRoute();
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
  document.body.className = 'route-gate';
  $('#view').innerHTML = '<div class="boot"><div class="gate__logo">' + LOGO_SVG + '</div><span class="spin spin--light"></span></div>';
  try {
    await loadMyProfile();
    if (!S.me || !S.me.profileComplete) { OB.d = null; OB.step = 1; showOnboarding(); return; }
    enterApp();
  } catch (e) {
    console.error(e);
    $('#view').innerHTML = '<div class="gate"><div class="gate__inner gate__inner--center"><div class="gate__logo">' + LOGO_SVG + '</div><p class="gate__sub">' + esc(friendlyError(e)) + '</p><button class="btn btn--light" data-act="signout-now">Sign out</button></div></div>';
  }
});
ACT['signout-now'] = () => auth.signOut();

window.addEventListener('pagehide', () => {
  // Best effort: stop showing me on the map when the app closes. Stale positions also expire after 20 minutes.
  if (S.available && S.me) { try { col('presence').doc(S.me.uid).set({ available: false }, { merge: true }); } catch (e) {} }
});
