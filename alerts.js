/* ============================================================
   RUBIX TENNIS — alerts.js (v8)
   Push alerts that arrive even when RUBIX is closed (Supabase Edge
   Function + web push), the notification centre, notification
   settings, the "Turn on alerts" prompt and the iPhone guide,
   2-hour session reminders, and the small Supabase helper.
   ============================================================ */
const CFG = window.RUBIX_CONFIG || {};
const SB = { url: String(CFG.supabaseUrl || '').trim().replace(/\/(rest\/v1\/?)?$/, '').replace(/\/$/, ''), key: String(CFG.supabaseKey || '').trim() };
function sbReady() { return /^https:\/\/.+/.test(SB.url) && !!SB.key && !/^sb_secret_/.test(SB.key); }
function pushReady() { return sbReady() && !!CFG.vapidPublicKey && 'serviceWorker' in navigator && 'PushManager' in window; }

/* call the one RUBIX Edge Function. It checks your Firebase sign-in itself. */
async function sbCall(action, data) {
  if (!sbReady()) throw new Error('Supabase is not set up yet (config.js).');
  const token = await auth.currentUser.getIdToken();
  const r = await fetch(SB.url + '/functions/v1/rubix-api', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SB.key, Authorization: 'Bearer ' + token },
    body: JSON.stringify(Object.assign({ action }, data || {}))
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || ('Supabase answered ' + r.status));
  return j;
}
function sbQuiet(action, data) { if (sbReady() && auth.currentUser) sbCall(action, data).catch(e => console.warn('supabase ' + action, e.message)); }

/* ---------- notification preferences ---------- */
const NOTIF_KINDS = [
  ['nearby', 'Requests near you', 'near_me'],
  ['accepted', 'Accepted requests', 'check'],
  ['results', 'Results to confirm', 'live'],
  ['messages', 'Messages & calls', 'chat'],
  ['groups', 'Group & community messages', 'users'],
  ['reminders', 'Session reminders (2h before)', 'calendar']
];
function notifPrefs() {
  const d = { mute: false, nearby: true, accepted: true, results: true, messages: true, groups: true, reminders: true, quiet: false, qFrom: '22:00', qTo: '07:00' };
  return Object.assign(d, (S.me && S.me.notif) || {});
}
function tzOffsetMin() { return -new Date().getTimezoneOffset(); }
async function saveNotifPrefs(p) {
  await col('players').doc(S.me.uid).update({ notif: p });
  S.me.notif = p;
  sbQuiet('prefs', { prefs: p, tz: tzOffsetMin() });
}

/* ---------- push subscription ---------- */
function b64urlToBytes(s) { const p = '='.repeat((4 - s.length % 4) % 4); const b = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, c => c.charCodeAt(0)); }
function isIOS() { return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
function needsHomeScreen() { return isIOS() && !isStandalone(); }
async function pushSubscribe(quiet) {
  if (needsHomeScreen()) { if (!quiet) navigate('#/alerts/iphone'); return false; }
  const ok = await askAlerts(quiet); // browser permission (privacy.js)
  if (!ok) return false;
  if (!pushReady()) { if (!quiet) toast('Alerts are on while RUBIX is open. Closed-app alerts start once the admin finishes the Supabase setup.', 'ok'); return true; }
  try {
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64urlToBytes(CFG.vapidPublicKey) });
    await sbCall('subscribe', { sub: sub.toJSON(), prefs: notifPrefs(), tz: tzOffsetMin(), ua: navigator.userAgent.slice(0, 120) });
    try { localStorage.setItem('rubix-push', 'on'); } catch (e) {}
    if (!quiet) toast('Alerts on for this phone ✓', 'ok');
    emit('theme');
    return true;
  } catch (e) { console.warn('push', e); if (!quiet) toast('Could not turn on alerts: ' + e.message, 'error'); return false; }
}
async function pushUnsubscribe() {
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) { sbQuiet('unsubscribe', { endpoint: sub.endpoint }); await sub.unsubscribe(); }
  } catch (e) {}
  try { localStorage.setItem('rubix-push', 'off'); localStorage.setItem('rubix-alerts', 'off'); } catch (e) {}
}
function pushOn() { return alertsOn() && (!pushReady() || localStorage.getItem('rubix-push') === 'on'); }

/* ---------- send an alert to other players ----------
   Writes it to their notification centre (Firestore) and asks Supabase to
   push it to their phones. Supabase checks each person's settings and quiet hours. */
async function notify(toUids, n) {
  const to = Array.from(new Set([].concat(toUids || []))).filter(u => u && u !== S.me.uid).slice(0, 300);
  if (!to.length) return;
  const doc = { from: S.me.uid, kind: n.kind || 'info', title: String(n.title || 'RUBIX').slice(0, 80), body: String(n.body || '').slice(0, 180), hash: n.hash || '#/discover', read: false, createdAt: FV.serverTimestamp(), expireAt: expireAt() };
  if (n.sport) doc.sport = n.sport; // v8.2: the alert belongs to one sport
  if (n.centre !== false) {
    for (let i = 0; i < to.length; i += 400) {
      const b = db.batch();
      to.slice(i, i + 400).forEach(u => b.set(col('notifs').doc(), Object.assign({ to: u }, doc)));
      b.commit().catch(e => console.warn('notifs', e));
    }
  }
  sbQuiet('push', { to, kind: doc.kind, title: doc.title, body: doc.body, hash: doc.hash, tag: n.tag || doc.kind, ttl: n.ttl || 3600, urgent: !!n.urgent });
}

/* ---------- reminders 2 hours before a session ---------- */
function remindAt(key, whenMs, title, body, hash) {
  const at = whenMs - 2 * 3600000;
  if (at < nowMs() + 60000) return;
  sbQuiet('remind', { key, at, title, body, hash });
}
function remindCancel(key) { sbQuiet('unremind', { key }); }

/* ---------- notification centre data ---------- */
function notifsStart() {
  S.notifs = S.notifs || [];
  const u = col('notifs').where('to', '==', S.me.uid).limit(120).onSnapshot(snap => {
    S.notifs = snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(n => isFresh(n.createdAt)).sort((a, b) => (toMs(b.createdAt) || nowMs()) - (toMs(a.createdAt) || nowMs()));
    emit('notifs');
  }, e => console.warn('notifs', e));
  S.unsubs.push(u);
}
function notifInSport(n) { return !n.sport || typeof S.sport === 'undefined' || S.sport === 'all' || n.sport === S.sport; }
function unreadNotifs() { return (S.notifs || []).filter(n => !n.read && notifInSport(n)).length; }
const NOTIF_ICON = { announcement: 'megaphone', application: 'inbox', result: 'live', results: 'live', message: 'chat', messages: 'chat', groups: 'users', call: 'phone', missed: 'phone', nearby: 'pin', accepted: 'check', reminder: 'calendar', reminders: 'calendar', hitter: 'ball', join: 'users', info: 'bell' };
function mountNotifCentre(el) {
  const paint = () => {
    const list = (S.notifs || []).filter(notifInSport);
    el.innerHTML = '<div class="x8 x8-page">' +
      '<header class="x8-top"><button class="x8-iconbtn" data-act="back" aria-label="Back">' + ico('arrowLeft') + '</button><h1>Notifications</h1>' +
      (unreadNotifs() ? '<span class="x8-pill">' + unreadNotifs() + ' new</span>' : '') + '<span class="grow"></span>' +
      (unreadNotifs() ? '<button class="x8-btn x8-btn--ghost x8-btn--sm" data-act="notif-allread">Mark all read</button>' : '') +
      '<button class="x8-iconbtn" data-act="nav" data-to="#/alerts/settings" aria-label="Notification settings">' + ico('settings') + '</button></header>' +
      (!pushOn() ? '<button class="x8-card x8-row x8-card--lime" data-act="nav" data-to="#/alerts/turn-on">' + ico('bell') + '<span class="grow"><b>Turn on alerts</b><small class="x8-sub">Get requests, messages and calls even when RUBIX is closed.</small></span>' + ico('chev') + '</button>' : '') +
      (list.length ? '<div class="x8-list">' + list.map(n => {
        const from = n.from ? playerById(n.from) : null;
        return '<button class="x8-notif' + (n.read ? '' : ' is-new') + '" data-act="notif-open" data-id="' + n.id + '" data-to="' + esc(n.hash || '') + '">' +
          '<span class="x8-notif__i x8-notif__i--' + esc(n.kind) + '">' + (from && ['message', 'messages', 'groups', 'call', 'missed', 'join'].includes(n.kind) ? avatarHTML(from, 'sm') : ico(NOTIF_ICON[n.kind] || 'bell')) + '</span>' +
          '<span class="grow"><b>' + esc(n.title) + '</b><span class="x8-sub">' + esc(n.body) + '</span><small class="x8-time">' + timeAgo(n.createdAt) + '</small></span></button>';
      }).join('') + '</div>' : '<div class="x8-empty">' + ico('bell', 'ico--lg') + '<b>You\'re all caught up</b><span>Requests, results, messages and reminders show here.</span></div>') +
    '</div>';
  };
  paint();
  return onData(k => { if (k === 'notifs' || k === 'players' || k === 'theme') paint(); });
}
function mountNotifSettings(el) {
  const p = notifPrefs();
  const sw = (k, label, sub) => '<label class="x8-switchrow"><span class="grow"><b>' + label + '</b>' + (sub ? '<small class="x8-sub">' + sub + '</small>' : '') + '</span><input type="checkbox" class="x8-switch" data-k="' + k + '"' + (p[k] ? ' checked' : '') + '></label>';
  el.innerHTML = '<div class="x8 x8-page x8-narrow">' +
    '<header class="x8-top"><button class="x8-iconbtn" data-act="nav" data-to="#/alerts" aria-label="Back">' + ico('arrowLeft') + '</button><h1>Notification settings</h1></header>' +
    '<section class="x8-card">' + (pushOn()
      ? '<div class="x8-row"><span class="x8-dot x8-dot--on"></span><span class="grow"><b>Alerts are on for this phone</b><small class="x8-sub">' + (pushReady() ? 'They arrive even when RUBIX is closed.' : 'They show while RUBIX is open.') + '</small></span><button class="x8-btn x8-btn--ghost x8-btn--sm" data-act="push-off">Turn off</button></div>'
      : '<div class="x8-row"><span class="x8-dot"></span><span class="grow"><b>Alerts are off for this phone</b></span><button class="x8-btn x8-btn--lime x8-btn--sm" data-act="nav" data-to="#/alerts/turn-on">Turn on</button></div>') + '</section>' +
    '<section class="x8-card">' + sw('mute', 'Mute all alerts', 'Pause every RUBIX push notification') + '</section>' +
    (typeof SPORT_IDS !== 'undefined' ? '<section class="x8-card" id="ns-sports"><h3 class="x8-h3">Sports</h3><p class="x8-sub">Each sport sends its own alerts: requests, results, reminders, chats and groups. Switch off the sports you don\'t want to hear from. A call ringing right now always comes through.</p>' +
      (SPORTS[S.sport] ? '<button type="button" class="x8-btn x8-btn--ghost x8-btn--sm mt-s" id="ns-only">' + ico('check', 'ico--xs') + ' Only ' + esc(SPORTS[S.sport].brand) + '</button>' : '') +
      SPORT_IDS.map(s => '<label class="x8-switchrow"><span class="sp-mini">' + sportCourtSVG(s) + '</span><span class="grow"><b>' + esc(SPORTS[s].brand) + '</b><small class="x8-sub">' + esc(SPORTS[s].name) + ' alerts</small></span><input type="checkbox" class="x8-switch ns-sport" data-s="' + s + '"' + (followsSportAlerts(S.meRaw || S.me, s) ? ' checked' : '') + '></label>').join('') + '</section>' : '') +
    '<section class="x8-card" id="ns-types"><h3 class="x8-h3">Alert types</h3>' + NOTIF_KINDS.map(k => sw(k[0], k[1])).join('') + '</section>' +
    '<section class="x8-card">' + sw('quiet', 'Quiet hours', 'Silence alerts overnight (calls still ring)') +
      '<div class="x8-grid2 mt-s"><label class="x8-timebox"><small>From</small><input type="time" id="ns-from" value="' + esc(p.qFrom) + '"></label><label class="x8-timebox"><small>Until</small><input type="time" id="ns-to" value="' + esc(p.qTo) + '"></label></div></section>' +
  '</div>';
  const save = debounce(() => {
    const n = notifPrefs();
    $$('.x8-switch[data-k]', el).forEach(i => { n[i.dataset.k] = i.checked; });
    const sports = $$('.ns-sport', el).filter(i => i.checked).map(i => i.dataset.s);
    if ($$('.ns-sport', el).length) { if (!sports.length) { toast('Keep at least one sport switched on, or use Mute all alerts.', 'error'); $('.ns-sport', el).checked = true; sports.push($('.ns-sport', el).dataset.s); } n.sports = sports; }
    n.qFrom = $('#ns-from', el).value || '22:00'; n.qTo = $('#ns-to', el).value || '07:00';
    $('#ns-types', el).classList.toggle('is-off', n.mute);
    saveNotifPrefs(n).then(() => toast('Saved', 'ok')).catch(e => toast(friendlyError(e), 'error'));
  }, 400);
  $('#ns-types', el).classList.toggle('is-off', p.mute);
  const only = $('#ns-only', el);
  if (only) only.onclick = () => { $$('.ns-sport', el).forEach(i => { i.checked = i.dataset.s === S.sport; }); save(); };
  el.addEventListener('change', save);
}
function mountTurnOnAlerts(el) {
  el.innerHTML = '<div class="x8 x8-page x8-narrow x8-center"><section class="x8-card x8-hero">' +
    '<div class="x8-bigicon x8-bigicon--lime">' + ico('bell') + '</div><h1 class="x8-h1">Turn on alerts</h1>' +
    '<p class="muted">Never miss a hit, a match result or a court update on RUBIX.</p>' +
    '<div class="x8-benefits">' + NOTIF_KINDS.filter(k => k[0] !== 'groups').map(k => '<div>' + '<span class="x8-bicon">' + ico(k[2] === 'near_me' ? 'nav' : k[2]) + '</span>' + k[1] + '</div>').join('') + '</div>' +
    '<button class="x8-btn x8-btn--lime x8-btn--block" data-act="push-on">Turn on</button>' +
    '<button class="x8-btn x8-btn--ghost x8-btn--block mt-s" data-act="push-later">Not now</button></section></div>';
}
function mountIphoneGuide(el) {
  const step = (n, icon, t, s, lime) => '<article class="x8-card x8-row"><span class="x8-bicon' + (lime ? ' x8-bicon--lime' : '') + '">' + ico(icon) + '</span><span class="grow"><small class="x8-lbl">Step ' + n + '</small><b>' + t + '</b><small class="x8-sub">' + s + '</small></span></article>';
  el.innerHTML = '<div class="x8 x8-page x8-narrow">' +
    '<header class="x8-top"><button class="x8-iconbtn" data-act="back" aria-label="Back">' + ico('arrowLeft') + '</button><span class="x8-pill">iPhone only</span></header>' +
    '<div class="x8-center-text"><div class="x8-bigicon">' + ico('ball') + '</div><h1 class="x8-h1">Add RUBIX to your Home Screen</h1><p class="muted">iPhones only send alerts to apps on the Home Screen. Follow these 3 steps in Safari.</p></div>' +
    step(1, 'share', 'Tap the Share button', 'At the bottom of Safari') +
    step(2, 'plus', 'Tap “Add to Home Screen”', 'Scroll down in the share sheet, then tap Add') +
    step(3, 'bell', 'Open RUBIX from the icon', 'Then go to Me → Alerts and tap Turn on', true) +
    '<button class="x8-btn x8-btn--lime x8-btn--block mt" data-act="nav" data-to="#/discover">Got it</button></div>';
}

/* ask once, a little after the player first uses the app */
function maybeAskAlerts() {
  if (!S.me || pushOn()) return;
  let st = ''; try { st = localStorage.getItem('rubix-ask-alerts') || ''; } catch (e) {}
  if (st && nowMs() - Number(st) < 7 * 86400000) return; // "Not now" waits a week
  setTimeout(() => {
    if (!S.me || pushOn() || (location.hash || '').startsWith('#/alerts') || $('.modal')) return;
    try { localStorage.setItem('rubix-ask-alerts', String(nowMs())); } catch (e) {}
    navigate('#/alerts/turn-on');
  }, 25000);
}

Object.assign(ACT, {
  'push-on': (el) => busy(el, async () => { const ok = await pushSubscribe(false); if (ok && !needsHomeScreen()) navigate('#/alerts'); }),
  'push-later': () => { try { localStorage.setItem('rubix-ask-alerts', String(nowMs())); } catch (e) {} navigate('#/discover'); },
  'push-off': async () => { await pushUnsubscribe(); toast('Alerts off for this phone'); emit('theme'); renderRoute(); },
  'notif-open': (el) => {
    const id = el.dataset.id; col('notifs').doc(id).update({ read: true }).catch(() => {});
    if (el.dataset.to) navigate(el.dataset.to);
  },
  'notif-allread': () => {
    const b = db.batch(); (S.notifs || []).filter(n => !n.read).slice(0, 400).forEach(n => b.update(col('notifs').doc(n.id), { read: true }));
    b.commit().catch(() => {});
  }
});
