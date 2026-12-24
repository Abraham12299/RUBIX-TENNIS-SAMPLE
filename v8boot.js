/* ============================================================
   RUBIX TENNIS — v8boot.js
   Connects the v8 parts to the router, the data listeners and the
   navigation. Loaded last.
   ============================================================ */
ROUTES.push(
  [/^#\/sports$/, (el) => mountSportPicker(el), { tab: 'discover' }],
  [/^#\/username$/, (el) => mountHandlePicker(el, 'change'), { tab: 'me' }],
  [/^#\/find$/, (el) => mountFindPlayers(el), { tab: 'chats' }],
  [/^#\/alerts$/, (el) => mountNotifCentre(el), { tab: 'me' }],
  [/^#\/alerts\/settings$/, (el) => mountNotifSettings(el), { tab: 'me' }],
  [/^#\/alerts\/turn-on$/, (el) => mountTurnOnAlerts(el), { tab: 'me' }],
  [/^#\/alerts\/iphone$/, (el) => mountIphoneGuide(el), { tab: 'me' }],
  [/^#\/group\/new$/, (el) => mountNewGroup(el), { tab: 'chats' }],
  [/^#\/group\/([\w-]+)\/info$/, (el, m) => mountGroupInfo(el, { id: m[1] }), { tab: 'chats' }],
  [/^#\/group\/([\w-]+)\/requests$/, (el, m) => mountJoinRequests(el, { id: m[1] }), { tab: 'chats' }],
  [/^#\/groups$/, (el) => mountOpenGroups(el), { tab: 'chats' }],
  [/^#\/g\/([a-z0-9]+)$/, (el, m) => mountGroupInvite(el, { code: m[1] }), { tab: 'chats' }],
  [/^#\/hitter$/, (el) => mountBecomeHitter(el), { tab: 'me' }],
  [/^#\/club\/([\w-]+)\/share$/, (el, m) => mountClubShare(el, { id: m[1] }), { tab: 'community' }],
  [/^#\/call\/([\w-]+)$/, () => { setTimeout(() => navigate('#/chats'), 0); }, { tab: 'chats' }],
  [/^#\/rally$/, () => { setTimeout(() => { if (rallyAllowed()) location.href = rallyURL(); else { toast('RUBIX RALLY is closed right now.', 'error'); navigate('#/discover'); } }, 0); }, { tab: 'me' }]
);

/* group chats: muted chats don't count towards the Chats badge */
unreadChats = function () {
  if (!S.me) return 0;
  return S.chats.filter(c => c.lastSenderId && c.lastSenderId !== S.me.uid && toMs(c.updatedAt) > ((c.lastRead || {})[S.me.uid] || 0) && !chatMuted(c)).length;
};

/* older accounts pick a username on their next visit; drafts come back after a refresh */
const _renderRoute = renderRoute;
renderRoute = function () {
  if (S.user && S.me && S.me.profileComplete && !S.me.handle && !banActive(S.me)) {
    if (cleanup) { try { cleanup(); } catch (e) {} cleanup = null; }
    document.body.className = 'route-onboard';
    $('#topnav').hidden = true; $('#tabbar').hidden = true;
    mountHandlePicker($('#view'), 'first');
    return;
  }
  // the front page: pick Tennis, Padel or Pickleball each time RUBIX opens
  if (typeof needsSportPick === 'function' && needsSportPick()) { location.replace('#/sports'); return; }
  if ($('#topnav') && S.me && S.me.handle) { $('#topnav').hidden = false; $('#tabbar').hidden = false; }
  _renderRoute();
  if (typeof paintSportBrand === 'function') paintSportBrand();
  if (!DRAFTS.restored && S.me && S.me.profileComplete) { DRAFTS.restored = true; setTimeout(() => restoreDrafts($('#view')), 500); }
  paintUpdatePill();
};

/* navigation: a dot on "Me" for unread notifications */
const _paintNav = paintNav;
paintNav = function () {
  _paintNav();
  const n = typeof unreadNotifs === 'function' ? unreadNotifs() : 0;
  $$('#tabbar .tab, #topnav .topnav__me').forEach(b => {
    if ((b.dataset.to || '') !== '#/me') return;
    const host = b.querySelector('.tab__i') || b;
    const old = host.querySelector('.nbadge--me'); if (old) old.remove();
    if (n && b.classList.contains('tab')) host.insertAdjacentHTML('beforeend', '<span class="nbadge nbadge--me">' + (n > 9 ? '9+' : n) + '</span>');
  });
  const me = $('#topnav .topnav__me');
  if (me && !$('#topnav .bell-btn')) me.insertAdjacentHTML('beforebegin', '<button class="icon-btn icon-btn--flat bell-btn" data-act="nav" data-to="#/alerts" aria-label="Notifications">' + ico('bell') + (n ? '<span class="nbadge">' + (n > 9 ? '9+' : n) + '</span>' : '') + '</button>');
};

/* more listeners when the app starts */
const _startData = startData;
startData = function () {
  _startData();
  notifsStart(); featuresStart(); callsStart(); hittersStart();
  setTimeout(() => {
    if (!S.me) return;
    let wasOn = ''; try { wasOn = localStorage.getItem('rubix-push'); } catch (e) {}
    if (wasOn === 'on' && typeof Notification !== 'undefined' && Notification.permission === 'granted') pushSubscribe(true); // keeps the phone's address and settings fresh
    maybeAskAlerts();
  }, 4000);
};

/* "results to confirm": tell the other player once, by push */
const RESULT_SENT = new Set((() => { try { return JSON.parse(localStorage.getItem('rubix-result-sent') || '[]'); } catch (e) { return []; } })());
onData(k => {
  if (!S.me) return;
  if (k === 'matches') {
    S.matches.filter(m => m.status === 'awaiting_confirm' && m.reportedBy === S.me.uid && !RESULT_SENT.has(m.id) && nowMs() - (toMs(m.finishedAt) || nowMs()) < 6 * 3600000).forEach(m => {
      RESULT_SENT.add(m.id);
      const other = opponentsOf(m, S.me.uid)[0];
      notify([other], { kind: 'result', title: 'Confirm your result', body: uname(S.me) + ' reported ' + (typeof scoreLine === 'function' ? scoreLine(m, other) : 'your match'), hash: '#/match/' + m.id });
    });
    try { localStorage.setItem('rubix-result-sent', JSON.stringify(Array.from(RESULT_SENT).slice(-80))); } catch (e) {}
  }
  if (k === 'presence' || k === 'tick') watchFree();
  if (k === 'notifs' || k === 'features') paintNav();
  if (k === 'players' && S.me && S.me.handle && document.body.classList.contains('route-onboard') && S.me.profileComplete) renderRoute();
});

/* the phone's pull-down-to-refresh is the most common accidental refresh */
document.documentElement.classList.add('no-pull');

/* a push that arrives while RUBIX is on screen shows as a small banner (not for the chat you're reading) */
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', (e) => {
  const d = e.data && e.data.type === 'push' ? e.data.data : null;
  if (!d || (d.hash && d.hash === location.hash)) return;
  toast((d.title || 'RUBIX') + (d.body ? ' · ' + String(d.body).slice(0, 60) : ''));
});

/* v7's "while RUBIX is open in the background" alerts step aside once real push alerts are on, so nothing shows twice */
const _alertUser = alertUser;
alertUser = function (title, body, tag, hash) { if (typeof pushOn === 'function' && pushOn()) return; _alertUser(title, body, tag, hash); };

/* ---------- Android fixes (v8.1) ----------
   1. Tapping a button on Android "focuses" it, and Chrome then scrolls any box to show it, even boxes that are
      not meant to scroll (like the Discover panel when it is tucked down). Buttons no longer take focus on tap.
   2. If a box that cannot be scrolled by hand gets scrolled anyway, it is put straight back. */
document.addEventListener('mousedown', (e) => {
  const t = e.target;
  if (!t || !t.closest || t.closest('input, textarea, select, [contenteditable], .leaflet-container, label')) return;
  if (t.closest('button, [data-act], a.btn, .x8-btn, .seg__b')) e.preventDefault();
}, true);
document.addEventListener('scroll', (e) => {
  const el = e.target;
  if (!el || el === document || !el.nodeType || el.scrollTop === 0 && el.scrollLeft === 0) return;
  const cs = getComputedStyle(el);
  if ((cs.overflowY === 'hidden' || cs.overflowY === 'clip') && el.scrollTop) el.scrollTop = 0;
  if ((cs.overflowX === 'hidden' || cs.overflowX === 'clip') && el.scrollLeft) el.scrollLeft = 0;
}, true);
