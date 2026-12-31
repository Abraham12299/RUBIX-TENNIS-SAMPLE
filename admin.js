/* ============================================================
   RUBIX TENNIS — admin.js  (v7 admin console, from the Stitch designs)
   #/admin                 phone: admin home tiles · desktop: overview
   #/admin/<section>[/<id>] overview · approvals · reports · matches · players
                           national · courts · shop · coaches · communities
                           content · announcements · data · log
   Desktop: left sidebar + list/detail panels. Phone: tiles, lists, full-screen detail.
   ============================================================ */

const ADM_NAV = [
  { id: 'overview', label: 'Overview', icon: 'grid' },
  { id: 'approvals', label: 'Approvals', icon: 'inbox', badge: () => approvalItems().length },
  { id: 'reports', label: 'Reports', icon: 'flag', badge: () => AD.reports.filter(r => r.status === 'open').length },
  { id: 'matches', label: 'Matches', icon: 'live', badge: () => S.matches.filter(m => m.status === 'disputed').length },
  { id: 'players', label: 'Players', icon: 'users' },
  { id: 'national', label: 'National team', icon: 'trophy' },
  { id: 'courts', label: 'Courts', icon: 'ball', badge: () => S.courts.filter(c => c.status === 'pending').length },
  { id: 'shop', label: 'Shop', icon: 'bag', badge: () => Array.from(S.vendors.values()).filter(v => v.status === 'pending').length },
  { id: 'coaches', label: 'Coaches', icon: 'whistle', badge: () => Array.from(S.coaches.values()).filter(c => c.status === 'pending').length },
  { id: 'communities', label: 'Communities', icon: 'community', badge: () => S.communities.filter(c => c.status === 'pending').length },
  { id: 'content', label: 'Content', icon: 'feed' },
  { id: 'announcements', label: 'Announcements', icon: 'megaphone' },
  { id: 'features', label: 'Features', icon: 'bolt' },
  { id: 'data', label: 'Data and settings', icon: 'settings' },
  { id: 'log', label: 'Activity log', icon: 'log' }
];
const AD = {
  reports: [], log: [], ann: [], posts: null, reviews: new Map(),
  subs: [], live: false, redraw: null,
  f: { ap: 'all', rep: 'open', repType: 'all', match: 'disputed', pl: 'all', court: 'all', shop: 'vendors', coach: 'pending', comm: 'pending', log: 'all', annKind: 'all' },
  q: { pl: '', court: '', shop: '', content: '' }, sort: 'rating',
  nat: null, natDirty: false, cleanupCount: null
};

/* ---------- live data only the console needs ---------- */
function admStart() {
  if (AD.live) return;
  AD.live = true;
  const again = () => { if (AD.redraw) AD.redraw(); };
  AD.subs.push(col('reports').orderBy('createdAt', 'desc').limit(200).onSnapshot(s => { AD.reports = s.docs.map(d => ({ id: d.id, ...d.data() })); again(); }, e => console.warn('reports', e)));
  AD.subs.push(col('court_claims').where('status', '==', 'pending').onSnapshot(s => { AD.claims = s.docs.map(d => ({ id: d.id, ...d.data() })); again(); }, e => console.warn('court claims', e)));
  AD.subs.push(col('adminlog').orderBy('createdAt', 'desc').limit(150).onSnapshot(s => { AD.log = s.docs.map(d => ({ id: d.id, ...d.data() })); again(); }, e => console.warn('admin log', e)));
  AD.subs.push(col('announcements').orderBy('createdAt', 'desc').limit(30).onSnapshot(s => { AD.ann = s.docs.map(d => ({ id: d.id, ...d.data() })); again(); }, e => console.warn('announcements', e)));
}
function admStop() { AD.subs.forEach(u => { try { u(); } catch (e) {} }); AD.subs = []; AD.live = false; AD.posts = null; }

/* ---------- small helpers ---------- */
const nav = (to) => 'data-act="nav" data-to="' + to + '"';
const atag = (txt, kind) => '<span class="atag atag--' + (kind || 'grey') + '">' + esc(txt) + '</span>';
const pname = (uid) => (playerById(uid) || {}).name || 'Unknown player';
const admWide = () => matchMedia('(min-width: 960px)').matches;
const weekMs = 7 * 86400000;
function admDate(t) { const ms = toMs(t); return ms ? new Date(ms).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'; }
function setsText(m) { return (m.sets || []).filter(x => (x.a || 0) + (x.b || 0) > 0).map(x => x.a + '–' + x.b).join(', ') || '—'; }
function shortName(p) { const parts = String((p && p.name) || '?').split(' '); return parts[0] + (parts[1] ? ' ' + parts[1][0] + '.' : ''); }
function admEmpty(icon, title, sub) { return '<div class="adm-empty">' + ico(icon, 'ico--lg') + '<b>' + esc(title) + '</b>' + (sub ? '<span>' + esc(sub) + '</span>' : '') + '</div>'; }
function chipsHTML(key, items, cur) {
  return '<div class="adm-chips">' + items.map(([v, l, n]) => '<button class="adm-chip' + (cur === v ? ' is-on' : '') + '" data-act="adm-filter" data-k="' + key + '" data-v="' + v + '">' + esc(l) + (n != null ? ' (' + n + ')' : '') + '</button>').join('') + '</div>';
}
function segHTML(key, items, cur) {
  return '<div class="adm-seg">' + items.map(([v, l, n]) => '<button class="adm-seg__b' + (cur === v ? ' is-on' : '') + '" data-act="adm-filter" data-k="' + key + '" data-v="' + v + '">' + esc(l) + (n != null ? ' (' + n + ')' : '') + '</button>').join('') + '</div>';
}
function personCard(uid, label, extra) {
  const p = playerById(uid) || { uid, name: 'Unknown player' };
  return '<div class="adm-person"' + (p.uid ? ' ' + nav('#/admin/players/' + p.uid) : '') + '>' + avatarHTML(p, 'sm') +
    '<div class="grow">' + (label ? '<span class="adm-person__l">' + esc(label) + '</span>' : '') + '<b>' + esc(p.name) + '</b>' +
    '<span class="adm-person__s">' + esc([p.city, p.level ? lvlTag() + ' ' + p.level : ''].filter(Boolean).join(' · ')) + '</span></div>' + (extra || '') + '</div>';
}
function factGrid(rows) { return '<div class="adm-facts">' + rows.filter(r => r && r[1] !== '' && r[1] != null).map(([k, v]) => '<div class="adm-fact"><span>' + esc(k) + '</span><b>' + esc(v) + '</b></div>').join('') + '</div>'; }
function itemCard(o) {
  return '<button class="adm-item' + (o.sel ? ' is-sel' : '') + '" ' + nav(o.to) + '>' +
    '<div class="adm-item__top">' + (o.tag || '') + '<span class="adm-item__ago">' + esc(o.ago || '') + '</span>' + (admWide() ? '' : '<span class="adm-item__chev">' + ico('chev') + '</span>') + '</div>' +
    '<b class="adm-item__t">' + (o.titleHTML || esc(o.title)) + '</b>' + (o.sub ? '<span class="adm-item__s">' + esc(o.sub) + '</span>' : '') + (o.right ? '<span class="adm-item__r">' + o.right + '</span>' : '') + '</button>';
}
function split(listHTML, detailHTML, selected) {
  if (!admWide()) return selected ? '<div class="adm-detail adm-detail--solo">' + detailHTML + '</div>' : '<div class="adm-list">' + listHTML + '</div>';
  return '<div class="adm-split"><div class="adm-list">' + listHTML + '</div><div class="adm-detail">' + (detailHTML || admEmpty('inbox', 'Nothing selected', 'Pick an item on the left.')) + '</div></div>';
}
async function admTell(uid, text) { try { const chatId = await ensureChat(uid); await sendMessage(chatId, text, 'system'); } catch (e) { console.warn(e); } }
function reasonSheet(title, sub, okText, placeholder) {
  return new Promise(resolve => {
    let done = false;
    const m = openSheet('<h3 class="sheet-title">' + esc(title) + '</h3><p class="sheet-sub">' + esc(sub) + '</p>' +
      '<textarea class="input mt" id="rs-t" rows="3" maxlength="300" placeholder="' + esc(placeholder || '') + '"></textarea>' +
      '<div class="btn-row mt"><button class="btn btn--ghost" data-close>Cancel</button><button class="btn btn--danger" id="rs-go">' + esc(okText) + '</button></div>',
      { onClose: () => { if (!done) resolve(null); } });
    $('#rs-go', m.el).onclick = () => { done = true; const v = $('#rs-t', m.el).value.trim(); m.close(); resolve(v); };
  });
}

/* ============================================================
   SHELL
   ============================================================ */
function mountAdmin(el, p) {
  p = p || {};
  if (!S.isAdmin) { el.innerHTML = '<div class="page">' + pageHead('Admin', { back: true }) + emptyCard('lock', 'Admins only', '') + '</div>'; return; }
  admStart();
  // v8.1: choose which sport to run first (Tennis, Padel, Pickleball or all sports)
  if (!AD.sportChosen && typeof SPORT_IDS !== 'undefined') return mountAdminSportPick(el);
  let sec = p.sec || (admWide() ? 'overview' : 'home');
  if (sec !== 'home' && !ADM_NAV.some(n => n.id === sec)) sec = 'overview';
  const id = p.id || '';
  const FORM_VIEWS = () => AD.formLive || (sec === 'national' && AD.natDirty);
  let wasWide = admWide();

  const draw = () => {
    const act = document.activeElement, focus = act && el.contains(act) && act.id ? { id: act.id, s: act.selectionStart } : null;
    const scroll = $('.adm-main', el) ? $('.adm-main', el).scrollTop : 0;
    let view;
    try { view = sec === 'home' ? admHomeView() : ADM_VIEWS[sec](id); }
    catch (e) { console.error(e); view = { title: 'Admin', body: admEmpty('close', 'Something went wrong', friendlyError(e)) }; }
    el.innerHTML = admShellHTML(sec, id, view);
    AD.formLive = !!view.form; // a form on screen: don't redraw it under the admin's fingers
    if (view.after) view.after(el);
    const main = $('.adm-main', el); if (main) main.scrollTop = scroll;
    if (focus) { const f = document.getElementById(focus.id); if (f) { f.focus(); try { if (focus.s != null) f.setSelectionRange(focus.s, focus.s); } catch (e) {} } }
  };
  let t = null;
  AD.redraw = () => { if (FORM_VIEWS()) return; clearTimeout(t); t = setTimeout(draw, 120); };
  AD.draw = draw;
  draw();
  const off = onData(k => { if (k === 'features' && document.activeElement && document.activeElement.id === 'ax-minv') return; if (['players', 'matches', 'courts', 'vendors', 'coaches', 'communities', 'listings', 'presence', 'announcements', 'hitters', 'features'].includes(k)) AD.redraw(); });
  const onResize = debounce(() => { if (admWide() !== wasWide) { wasWide = admWide(); if (!p.sec && wasWide) sec = 'overview'; if (!p.sec && !wasWide) sec = 'home'; draw(); } }, 200);
  window.addEventListener('resize', onResize);
  return () => {
    off(); window.removeEventListener('resize', onResize); AD.redraw = null; AD.draw = null; AD.formLive = false; clearTimeout(t);
    if (!location.hash.startsWith('#/admin')) { admStop(); AD.nat = null; AD.natDirty = false; }
  };
}
function admShellHTML(sec, id, view) {
  const wide = admWide();
  const side = '<aside class="adm-side">' +
    '<div class="adm-brand" ' + nav('#/admin') + '><img src="logo-sm.png" alt=""><span>' + esc(admSportName()) + '</span><em>Admin</em></div>' + admSportSwitchHTML() +
    '<nav class="adm-nav">' + ADM_NAV.map(n => { const c = n.badge ? n.badge() : 0; return '<button class="adm-nav__a' + (sec === n.id ? ' is-on' : '') + '" ' + nav('#/admin/' + n.id) + '>' + ico(n.icon) + '<span>' + n.label + '</span>' + (c ? '<em class="adm-count">' + (c > 99 ? '99+' : c) + '</em>' : '') + '</button>'; }).join('') + '</nav>' +
    '<button class="adm-back" ' + nav('#/discover') + '>' + ico('arrowLeft') + ' Back to RUBIX</button></aside>';
  const backTo = id ? '#/admin/' + sec : '#/admin';
  const top = '<div class="adm-top">' + (sec === 'home' ? '<div class="adm-brand adm-brand--top"><img src="logo-sm.png" alt=""><span>' + esc(admSportName()) + '</span><em>Admin</em></div>' + admSportSwitchHTML()
    : '<button class="adm-iconbtn" ' + nav(backTo) + ' aria-label="Back">' + ico('arrowLeft') + '</button><b class="adm-top__t">' + esc(view.title) + '</b><em class="adm-pill adm-pill--mint">Admin</em>') +
    '<div class="grow"></div><button class="adm-backpill" ' + nav('#/discover') + '>' + ico('arrowLeft') + ' Back to RUBIX</button></div>';
  const head = '<div class="adm-head"><div class="grow"><h1>' + esc(view.title) + (view.pill ? ' ' + view.pill : '') + '</h1>' + (view.sub ? '<p>' + esc(view.sub) + '</p>' : '') + '</div>' + (view.right ? '<div class="adm-head__r">' + view.right + '</div>' : '') + '</div>';
  return '<div class="adm' + (wide ? ' adm--wide' : '') + '">' + (wide ? side : '') +
    '<main class="adm-main">' + (wide ? '' : top) + '<div class="adm-wrap">' + (sec === 'home' ? '' : (wide || !id ? head : '')) + view.body + '</div></main></div>';
}
function admHomeView() {
  const total = approvalItems().length + AD.reports.filter(r => r.status === 'open').length + S.matches.filter(m => m.status === 'disputed').length;
  return {
    title: 'Admin home',
    body: '<div class="adm-head adm-head--home"><h1>Admin home</h1><span class="muted">' + (total ? total + ' action' + (total === 1 ? '' : 's') + ' pending' : 'Nothing waiting') + '</span></div>' +
      '<div class="adm-tiles">' + ADM_NAV.map((n, i) => { const c = n.badge ? n.badge() : 0; return '<button class="adm-tile' + (i === 0 ? ' adm-tile--dark' : '') + (n.id === 'data' || n.id === 'log' ? ' adm-tile--row' : '') + '" ' + nav('#/admin/' + n.id) + '>' + ico(n.icon) + (c ? '<em class="adm-count">' + c + '</em>' : '') + '<span>' + n.label + '</span>' + (n.id === 'data' || n.id === 'log' ? ico('chev', 'adm-tile__chev') : '') + '</button>'; }).join('') + '</div>'
  };
}
const ADM_VIEWS = {};

/* ============================================================
   OVERVIEW
   ============================================================ */
ADM_VIEWS.overview = () => {
  const now = nowMs(), players = Array.from(S.players.values());
  const ap = approvalItems().length, rep = AD.reports.filter(r => r.status === 'open').length, dis = S.matches.filter(m => m.status === 'disputed').length;
  const action = (label, n, to, btn, tone) => '<button class="adm-action" ' + nav(to) + '><span>' + label + '</span><b>' + n + '</b>' + (n ? '<em class="adm-pill adm-pill--' + tone + '">' + btn + '</em>' : '<em class="adm-pill">All clear</em>') + ico('chev') + '</button>';
  const stat = (label, v, extra) => '<div class="adm-stat"><span>' + label + '</span><b>' + v + '</b>' + (extra || '') + '</div>';
  const fresh = Array.from(S.presence.values()).filter(presenceFresh).length;
  const live = S.matches.filter(m => m.status === 'live').length;
  const weekMatches = S.matches.filter(m => m.status !== 'abandoned' && now - toMs(m.createdAt) < weekMs).length;
  const newWeek = players.filter(p => now - toMs(p.createdAt) < weekMs).length;
  const weeks = (list, getT) => {
    const out = [];
    for (let i = 5; i >= 0; i--) {
      const end = now - i * weekMs, start = end - weekMs;
      out.push({ label: new Date(start).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), n: list.filter(x => { const t = getT(x); return t >= start && t < end; }).length });
    }
    return out;
  };
  const chart = (title, data, tone) => {
    const max = Math.max(1, ...data.map(d => d.n));
    return '<div class="adm-card adm-chart"><div class="adm-card__h"><h3>' + title + '</h3><span class="adm-chart__now adm-chart__now--' + tone + '">' + data[5].n + ' this week</span></div>' +
      '<div class="adm-bars">' + data.map((d, i) => '<div class="adm-bar' + (i === 5 ? ' is-now' : i >= 4 ? ' is-recent' : '') + ' adm-bar--' + tone + '"><i style="height:' + Math.max(4, Math.round(d.n / max * 100)) + '%" title="' + d.n + '"></i><span>' + d.n + '</span><small>' + d.label + '</small></div>').join('') + '</div></div>';
  };
  const events = [];
  players.forEach(p => events.push({ t: toMs(p.createdAt), tag: atag('Sign-up', 'mint'), text: esc(p.name) + ' joined' + (p.city ? ' in ' + esc(p.city) : '') + ' (' + lvlTag() + ' ' + esc(p.level || '—') + ')', to: '#/admin/players/' + p.uid }));
  S.matches.slice(0, 60).forEach(m => events.push({ t: toMs(m.createdAt), tag: atag('Match', 'lime'), text: esc(pname(m.p1)) + ' vs ' + esc(pname(m.p2)) + ' · ' + (m.status === 'live' ? 'live' : m.status === 'disputed' ? 'disputed' : m.status === 'verified' ? 'verified ' + setsText(m) : esc(m.status)) + (m.courtName ? ' at ' + esc(m.courtName) : ''), to: '#/admin/matches/' + m.id }));
  AD.reports.slice(0, 40).forEach(r => events.push({ t: toMs(r.createdAt), tag: atag('Report', 'red'), text: esc(pname(r.reporterId)) + ' reported ' + esc(pname(r.targetId)), to: '#/admin/reports/' + r.id }));
  const recent = events.filter(e => e.t).sort((a, b) => b.t - a.t).slice(0, 8);
  return {
    title: 'Overview', pill: '<em class="adm-pill adm-pill--mint">Admin</em>',
    sub: 'RUBIX TENNIS across Ghana, live from Firebase.',
    body: '<div class="adm-actions">' + action('Approvals waiting', ap, '#/admin/approvals', 'Open queue', 'red') + action('Open reports', rep, '#/admin/reports', 'Review', 'red') + action('Disputed matches', dis, '#/admin/matches', 'Resolve', 'peach') + '</div>' +
      '<div class="adm-stats">' + stat('Total players', players.length.toLocaleString()) + stat('New this week', (newWeek ? '+' : '') + newWeek) + stat('Available now', fresh) + stat('Live matches now', live, live ? '<em class="adm-pill adm-pill--lime">Live</em>' : '') + '</div>' +
      '<div class="adm-stats adm-stats--3">' + stat('Matches this week', weekMatches) + stat('Vendors', Array.from(S.vendors.values()).filter(v => v.status === 'approved').length) + stat('Coaches', Array.from(S.coaches.values()).filter(c => c.status === 'approved').length) + '</div>' +
      '<div class="adm-two">' + chart('New players per week', weeks(players, p => toMs(p.createdAt)), 'green') + chart('Matches per week', weeks(S.matches.filter(m => m.status !== 'abandoned'), m => toMs(m.createdAt)), 'orange') + '</div>' +
      '<div class="adm-card"><div class="adm-card__h"><h3>Recent activity</h3><span class="muted small">Sign-ups, matches and reports</span></div>' +
        (recent.length ? recent.map(e => '<button class="adm-act" ' + nav(e.to) + '>' + e.tag + '<span class="grow">' + e.text + '</span><small>' + timeAgo(e.t) + '</small></button>').join('') : admEmpty('clock', 'No activity yet', '')) + '</div>'
  };
};

/* ============================================================
   APPROVALS (courts · vendors · coaches · communities)
   ============================================================ */
const KIND_TAG = { claim: ['Club claim', 'mint'], court: ['Court', 'peach'], vendor: ['Vendor', 'mint'], coach: ['Coach', 'lime'], community: ['Community', 'grey'], hitter: ['Hitter', 'lime'] };
function approvalItems() {
  const out = [];
  S.courts.filter(c => c.status === 'pending').forEach(c => { const by = playerById(c.submittedBy) || {}; out.push({ key: 'ct-' + c.id, kind: 'court', id: c.id, title: c.name, sub: [by.name || '—', c.address].filter(Boolean).join(' · '), at: toMs(c.createdAt) }); });
  S.vendors.forEach(v => { if (v.status === 'pending') out.push({ key: 'vd-' + v.uid, kind: 'vendor', id: v.uid, title: v.businessName || 'Vendor', sub: [pname(v.uid), v.address].filter(Boolean).join(' · '), at: toMs(v.submittedAt) }); });
  S.coaches.forEach(c => { if (c.status === 'pending') out.push({ key: 'co-' + c.uid, kind: 'coach', id: c.uid, title: pname(c.uid) + (c.levels ? ' (' + c.levels + ')' : ''), sub: (c.courtIds || []).map(id => (courtById(id) || {}).name).filter(Boolean).join(', '), at: toMs(c.submittedAt) }); });
  S.communities.filter(c => c.status === 'pending').forEach(c => out.push({ key: 'cm-' + c.id, kind: 'community', id: c.id, title: c.name, sub: [pname(c.headId), c.city].filter(Boolean).join(' · '), at: toMs(c.createdAt) }));
  (AD.claims || []).filter(c => S.sport === 'all' || (c.sport || 'tennis') === S.sport).forEach(c => out.push({ key: 'cl-' + c.id, kind: 'claim', id: c.id, title: (c.courtName || 'Court') + ' · ' + (c.role || 'Manager'), sub: pname(c.uid) + (c.contactPhone ? ' · ' + c.contactPhone : ''), at: toMs(c.createdAt) }));
  if (typeof hitterAdminQueue === 'function') hitterAdminQueue().forEach(h => out.push({ key: 'ht-' + h.id, kind: 'hitter', id: h.id, title: uname(playerById(h.uid)) + ' · ' + rateText(h), sub: ((courtById(h.courtId) || {}).name || h.courtName || '') + (h.coachStatus === 'approved' ? ' · coach approved' : ' · no coach at this court'), at: toMs(h.coachAt) || toMs(h.createdAt) }));
  return out.sort((a, b) => a.at - b.at);
}
ADM_VIEWS.approvals = (id) => {
  const all = approvalItems();
  const counts = k => all.filter(x => x.kind === k).length;
  const list = all.filter(x => AD.f.ap === 'all' || x.kind === AD.f.ap);
  let sel = list.find(x => x.key === id) || all.find(x => x.key === id);
  if (!sel && admWide()) sel = list[0];
  const listHTML = chipsHTML('ap', [['all', 'All', all.length], ['court', 'Court', counts('court')], ['vendor', 'Vendor', counts('vendor')], ['coach', 'Coach', counts('coach')], ['community', 'Community', counts('community')], ['hitter', 'Hitter', counts('hitter')], ['claim', 'Club claim', counts('claim')]], AD.f.ap) +
    (list.length ? list.map(x => itemCard({ to: '#/admin/approvals/' + x.key, sel: sel && sel.key === x.key, tag: atag(KIND_TAG[x.kind][0], KIND_TAG[x.kind][1]), ago: timeAgo(x.at), title: x.title, sub: x.sub })).join('') : admEmpty('check', 'Nothing waiting', 'New courts, vendors, coaches and communities appear here.'));
  let after = null;
  let detail = '';
  if (sel) {
    const head = (title) => '<div class="adm-dhead">' + atag(KIND_TAG[sel.kind][0], KIND_TAG[sel.kind][1]) + '<span class="muted small">Submitted ' + (sel.at ? admDate(sel.at) + ' (' + timeAgo(sel.at) + ')' : '') + '</span><h2>' + esc(title) + '</h2></div>';
    const actions = '<div class="adm-dactions"><button class="abtn abtn--lime" data-act="ax-approve" data-kind="' + sel.kind + '" data-id="' + sel.id + '">' + ico('check') + ' Approve</button><button class="abtn abtn--outline-red" data-act="ax-reject" data-kind="' + sel.kind + '" data-id="' + sel.id + '">' + ico('close') + ' Reject</button></div>';
    if (sel.kind === 'court') {
      const c = S.courts.find(x => x.id === sel.id) || {};
      detail = head(c.name) + '<div class="adm-media"><div class="adm-photos" id="ap-photos">' + (c.thumb ? '<img src="' + esc(c.thumb) + '" alt="">' : '<div class="adm-photo-empty">' + ico('image') + '<span>No photos</span></div>') + '</div>' +
        '<button class="adm-mapcard" ' + nav('#/court/' + c.id) + '>' + ico('pin') + '<span>' + esc(c.address || 'View on map') + '</span><small>Open court page</small></button></div>' +
        personCard(c.submittedBy, 'Submitted by') +
        factGrid([['Surface type', (c.surface || '—') + (c.courtCount ? ' (' + c.courtCount + ' courts)' : '')], ['Lighting & hours', [c.lights ? 'Floodlit' : 'No floodlights', c.hours].filter(Boolean).join(' · ')], ['Location', c.address || '—'], ['Notes', c.notes || '—']]) + actions;
      after = (root) => col('courts').doc(c.id).collection('photos').doc('main').get().then(s => { const pics = s.exists ? (s.data().photos || []) : []; const box = $('#ap-photos', root); if (box && pics.length) box.innerHTML = pics.map(p => '<img src="' + esc(p) + '" alt="" data-act="lightbox" data-src="' + esc(p) + '">').join(''); }).catch(() => {});
    }
    if (sel.kind === 'vendor') {
      const v = S.vendors.get(sel.id) || {};
      detail = head(v.businessName || 'Vendor') + personCard(v.uid, 'Applicant') +
        factGrid([['Type', v.kind || '—'], ['Sells', (v.categories || []).join(', ') || '—'], ['Phone', v.phone || '—'], ['Pickup / address', (v.address || '—') + (v.lat != null ? ' · pin on map' : '')]]) +
        (v.about ? '<div class="adm-note"><span>About</span>' + esc(v.about) + '</div>' : '') + actions;
    }
    if (sel.kind === 'coach') {
      const c = S.coaches.get(sel.id) || {};
      detail = head(pname(c.uid)) + personCard(c.uid, 'Applicant') +
        factGrid([['Rate', c.rate ? money(c.rate) + '/hr' : '—'], ['Levels', c.levels || '—'], ['Phone', c.phone || '—'], ['Courts', (c.courtIds || []).map(id => (courtById(id) || {}).name).filter(Boolean).join(', ') || '—']]) +
        (c.about ? '<div class="adm-note"><span>About their coaching</span>' + esc(c.about) + '</div>' : '') + actions;
    }
    if (sel.kind === 'claim') {
      const cl = (AD.claims || []).find(x => x.id === sel.id) || {}, ct = courtById(cl.courtId) || (S.raw.courts || []).find(x => x.id === cl.courtId) || {};
      detail = head(cl.courtName || ct.name || 'Court') + personCard(cl.uid, 'Wants to manage this court') +
        factGrid([['Court', ct.name || cl.courtName || '—'], ['Role', cl.role || '—'], ['Name players see', cl.contactName || '—'], ['Booking phone', cl.contactPhone || '—'], ['Sport', (SPORTS[cl.sport] || {}).name || 'Tennis'], ['Current manager', ct.managerId ? pname(ct.managerId) : 'None']]) +
        (cl.note ? '<div class="adm-note"><span>How to check</span>' + esc(cl.note) + '</div>' : '') +
        '<div class="adm-note adm-note--grey"><span>Before approving</span>Call the club line or visit to confirm this person really works there. Approving lets them change the court\'s hours, prices, photos and booking contact.</div>' +
        '<button class="adm-mapcard" ' + nav('#/court/' + cl.courtId) + '>' + ico('pin') + '<span>' + esc(ct.address || 'Court page') + '</span><small>Open court page</small></button>' + actions;
    }
    if (sel.kind === 'hitter') {
      const h = (S.hitters || []).find(x => x.id === sel.id) || {};
      const coach = h.coachBy ? playerById(h.coachBy) : null;
      detail = head(uname(playerById(h.uid))) + personCard(h.uid, 'Applicant') +
        factGrid([['Court', (courtById(h.courtId) || {}).name || h.courtName || '—'], ['Rate', rateText(h)], ['Levels', h.levels || '—'], ['Available', h.availability || '—'],
          ['Coach approval', h.coachStatus === 'none' && coachesForCourt(h.courtId).some(c => c.uid !== h.uid) ? '⚠ Skipped, but this court has a coach now — consider declining so they reapply' : h.coachStatus === 'approved' ? 'Approved by ' + (coach ? uname(coach) + ' (' + coach.name + ')' : 'coach') + (h.coachAt ? ' · ' + admDate(toMs(h.coachAt)) + ', ' + timeAgo(h.coachAt) : '') : 'No coach at this court — admin approves directly'],
          ['Other courts', (S.hitters || []).filter(x => x.uid === h.uid && x.id !== h.id).map(x => ((courtById(x.courtId) || {}).name || x.courtName) + (hitterLive(x) ? ' ✓' : '')).join(', ') || '—']]) +
        (h.bio ? '<div class="adm-note"><span>Bio</span>' + esc(h.bio) + '</div>' : '') +
        '<div class="adm-dactions"><button class="abtn abtn--lime" data-act="ht-admin" data-v="approved" data-id="' + h.id + '">' + ico('check') + ' Approve</button><button class="abtn abtn--outline-red" data-act="ht-admin" data-v="declined" data-id="' + h.id + '">' + ico('close') + ' Decline</button></div>';
    }
    if (sel.kind === 'community') {
      const c = communityById(sel.id) || {};
      detail = head(c.name) + personCard(c.headId, 'Head (applicant)') +
        factGrid([['City', [c.city, c.region].filter(Boolean).join(', ') || '—'], ['Joining', c.joinPolicy === 'open' ? 'Open to all' : 'Head approves'], ['Levels', c.levels || '—'], ['Home court', c.homeCourtName || '—']]) +
        (c.about ? '<div class="adm-note"><span>About</span>' + esc(c.about) + '</div>' : '') + actions;
    }
  }
  return { title: 'Approvals', pill: all.length ? '<em class="adm-pill adm-pill--red">' + all.length + ' waiting</em>' : '', right: '<span class="adm-sorted">' + ico('filter') + ' Oldest first</span>', body: split(listHTML, detail, !!id), after };
};

/* ============================================================
   REPORTS
   ============================================================ */
const REPORT_TYPE = { noshow: 'No-show', harass: 'Harassment', fake: 'Fake profile', spam: 'Spam', other: 'Other', review: 'Review' };
function reportGroup(r) {
  if (r.refKind === 'court' || r.type === 'court') return 'court';
  if (r.refKind === 'post' || /^Post:/.test(r.context || '')) return 'post';
  if (r.refKind === 'listing' || /^Listing:/.test(r.context || '')) return 'listing';
  if (r.type === 'noshow') return 'noshow';
  if (r.type === 'review') return 'review';
  return 'behaviour';
}
const GROUP_TAG = { court: ['Court info', 'peach'], noshow: ['No-show', 'peach'], behaviour: ['Behaviour', 'red'], review: ['Review', 'grey'], post: ['Post', 'grey'], listing: ['Listing', 'mint'] };
ADM_VIEWS.reports = (id) => {
  const open = AD.reports.filter(r => r.status === 'open'), done = AD.reports.filter(r => r.status !== 'open');
  const base = AD.f.rep === 'open' ? open : done;
  const list = base.filter(r => (AD.f.repType === 'all' || reportGroup(r) === AD.f.repType) && (S.sport === 'all' || !r.sport || r.sport === S.sport));
  let r = AD.reports.find(x => x.id === id);
  if (!r && admWide()) r = list[0];
  const listHTML = chipsHTML('repType', [['all', 'All'], ['noshow', 'No-show'], ['behaviour', 'Behaviour'], ['review', 'Review'], ['post', 'Post'], ['listing', 'Listing'], ['court', 'Court info']], AD.f.repType) +
    (list.length ? list.map(x => { const g = GROUP_TAG[reportGroup(x)]; return itemCard({ to: '#/admin/reports/' + x.id, sel: r && r.id === x.id, tag: atag(g[0], g[1]), ago: timeAgo(x.createdAt), title: reportGroup(x) === 'court' ? ((courtById(x.targetId) || {}).name || String(x.context || '').replace(/^Court:\s*/, '')) : pname(x.targetId), sub: 'Reported by ' + pname(x.reporterId) + (x.context ? ' · ' + String(x.context).replace(/^(Post|Listing):\s*/, '').slice(0, 40) : '') }); }).join('')
      : admEmpty('flag', AD.f.rep === 'open' ? 'No open reports' : 'No resolved reports', ''));
  let detail = '';
  if (r && reportGroup(r) === 'court') detail = courtReportDetail(r);
  else if (r) {
    const t = playerById(r.targetId) || { uid: r.targetId, name: 'Removed player' };
    const banned = banActive(t);
    const earlier = AD.reports.filter(x => x.targetId === r.targetId && x.id !== r.id);
    const matches = S.matches.filter(m => m.status === 'verified' && inMatch(m, r.targetId)).slice(0, 3);
    const g = reportGroup(r);
    detail = '<div class="adm-pair">' + personCard(r.reporterId, 'Reporter') +
      '<div class="adm-person adm-person--hot" ' + nav('#/admin/players/' + t.uid) + '>' + avatarHTML(t, 'sm') + '<div class="grow"><span class="adm-person__l">Reported player</span><b>' + esc(t.name) + '</b><span class="adm-roles">' + (banned ? atag(t.banUntil ? 'Banned to ' + dateShort(t.banUntil) : 'Banned', 'red') : atag('Active', 'mint')) + '</span></div></div></div>' +
      '<div class="adm-note adm-note--grey"><span>' + esc(REPORT_TYPE[r.type] || r.type || 'Report') + ' · report note</span>' + (r.text ? '“' + esc(r.text) + '”' : '<i>No note.</i>') + '</div>' +
      (r.context ? '<div class="adm-where">' + ico('pin') + '<span>Where it happened: ' + esc(r.context) + '</span>' +
        (r.refKind === 'post' ? '<button class="abtn abtn--sm abtn--outline" ' + nav('#/post/' + r.refId) + '>Open post</button>' : '') +
        (r.refKind === 'listing' ? '<button class="abtn abtn--sm abtn--outline" ' + nav('#/item/' + r.refId) + '>Open listing</button>' : '') + '</div>' : '') +
      '<div class="adm-two adm-two--tight"><div class="adm-mini"><b>Earlier reports (' + earlier.length + ')</b>' + (earlier.length ? earlier.slice(0, 4).map(x => '<span>' + admDate(x.createdAt) + ' · ' + esc(REPORT_TYPE[x.type] || x.type) + (x.action ? ' (' + esc(x.action) + ')' : '') + '</span>').join('') : '<span>None</span>') + '</div>' +
        '<div class="adm-mini"><b>Recent matches</b>' + (matches.length ? matches.map(m => '<span>vs ' + esc(opponentsOf(m, r.targetId).map(pname).join(' & ')) + ' · ' + setsText(m) + ' (' + dateShort(m.finishedAt || m.createdAt) + ')</span>').join('') : '<span>No verified matches</span>') + '</div></div>' +
      (r.status === 'open'
        ? '<div class="adm-dactions adm-dactions--wrap"><button class="abtn abtn--outline" data-act="ax-rep" data-a="dismissed" data-id="' + r.id + '">Dismiss</button>' +
          '<button class="abtn abtn--peach" data-act="ax-warn" data-id="' + r.id + '">Send warning</button>' +
          (banned ? '<button class="abtn abtn--outline" data-act="ax-unban" data-uid="' + t.uid + '">Unban</button>' : '<button class="abtn abtn--red" data-act="ax-ban" data-uid="' + t.uid + '" data-report="' + r.id + '">Ban</button>') +
          (g === 'post' && r.refId ? '<button class="abtn abtn--outline-red" data-act="ax-post-del" data-id="' + r.refId + '" data-report="' + r.id + '">Delete post</button>' : '') +
          (g === 'listing' && r.refId ? '<button class="abtn abtn--outline-red" data-act="ax-listing-del" data-id="' + r.refId + '" data-report="' + r.id + '">Remove listing</button>' : '') + '</div>'
        : '<div class="adm-resolved">' + ico('check') + '<span>Resolved: <b>' + esc(r.action || 'resolved') + '</b>' + (r.resolvedBy ? ' by ' + esc(pname(r.resolvedBy)) : '') + (r.resolvedAt ? ' · ' + timeAgo(r.resolvedAt) : '') + '</span>' +
          (banned ? '<button class="abtn abtn--sm abtn--outline" data-act="ax-unban" data-uid="' + t.uid + '">Unban</button>' : '') + '</div>');
  }
  return { title: 'Reports & moderation', pill: open.length ? '<em class="adm-pill adm-pill--red">' + open.length + ' open</em>' : '', right: segHTML('rep', [['open', 'Open', open.length], ['done', 'Resolved', done.length]], AD.f.rep), body: split(listHTML, detail, !!id) };
};

/* ============================================================
   MATCHES & DISPUTES
   ============================================================ */
ADM_VIEWS.matches = (id) => {
  const by = { disputed: S.matches.filter(m => m.status === 'disputed'), waiting: S.matches.filter(m => m.status === 'awaiting_confirm'), live: S.matches.filter(m => m.status === 'live'), all: S.matches.slice(0, 120) };
  const list = by[AD.f.match] || by.all;
  let m = S.matches.find(x => x.id === id);
  if (!m && admWide()) m = list[0];
  const stTag = (x) => x.status === 'disputed' ? atag('Disputed', 'red') : x.status === 'awaiting_confirm' ? atag('Waiting', 'amber') : x.status === 'live' ? atag('Live', 'lime') : x.status === 'verified' ? atag('Verified', 'mint') : x.status === 'void' ? atag('Void', 'grey') : atag(x.status, 'grey');
  const listHTML = list.length ? list.map(x => {
    const a = playerById(x.p1) || { uid: x.p1, name: x.p1Name || '?' }, b = playerById(x.p2) || { uid: x.p2, name: x.p2Name || '?' };
    return '<button class="adm-item adm-item--match' + (m && m.id === x.id ? ' is-sel' : '') + '" ' + nav('#/admin/matches/' + x.id) + '>' +
      '<div class="adm-item__top"><span class="adm-avs">' + avatarHTML(a, 'xs') + avatarHTML(b, 'xs') + '</span><b class="adm-item__t">' + esc(shortName(a)) + ' vs ' + esc(shortName(b)) + '</b>' + stTag(x) + '</div>' +
      '<div class="adm-item__row"><span class="adm-item__s">' + esc(x.courtName || 'Friendly') + ' · ' + timeAgo(x.updatedAt || x.createdAt) + '</span><b class="adm-score">' + setsText(x) + '</b></div></button>';
  }).join('') : admEmpty('live', AD.f.match === 'disputed' ? 'No disputed matches' : 'No matches here', '');
  let detail = '';
  if (m) {
    const a = playerById(m.p1) || { uid: m.p1, name: m.p1Name || '?' }, b = playerById(m.p2) || { uid: m.p2, name: m.p2Name || '?' };
    const sets = (m.sets || []).filter(x => (x.a || 0) + (x.b || 0) > 0);
    const row = (p, k, win) => '<div class="adm-sb__row' + (win ? ' is-win' : '') + '">' + avatarHTML(p, 'sm') + '<b>' + esc(p.name) + '</b><span>' + (sets.length ? sets.map(x => x[k]).join(' · ') : '—') + '</span></div>';
    detail = '<div class="adm-dhead adm-dhead--row"><div class="grow"><span class="muted small">' + esc(m.courtName || 'Friendly') + ' · best of ' + (m.bestOf || 3) + ' · ' + admDate(m.createdAt) + '</span><h2>' + esc(a.name) + ' vs ' + esc(b.name) + '</h2></div>' + stTag(m) + '</div>' +
      '<div class="adm-sb">' + row(a, 'a', m.winner === 0) + row(b, 'b', m.winner === 1) + '</div>' +
      (m.reportedBy ? '<div class="adm-line"><span>Submitted by</span><b>' + esc(pname(m.reportedBy)) + ' · ' + timeAgo(m.finishedAt || m.updatedAt) + '</b></div>' : '') +
      (m.status === 'disputed' ? '<div class="adm-note adm-note--red"><span>Disputed by ' + esc(pname(m.confirmedBy)) + '</span>' + (m.disputeReason ? '“' + esc(m.disputeReason) + '”' : '<i>No reason given.</i>') + '</div>' : '') +
      (m.adminFixedBy ? '<div class="adm-line"><span>Score set by admin</span><b>' + esc(pname(m.adminFixedBy)) + '</b></div>' : '') +
      '<div class="adm-dactions adm-dactions--grid">' +
        (m.status !== 'live' ? '<button class="abtn abtn--outline" data-act="ax-match-score" data-id="' + m.id + '">Set correct score</button>' : '<button class="abtn abtn--outline" ' + nav('#/match/' + m.id) + '>Watch live</button>') +
        (['disputed', 'awaiting_confirm', 'void'].includes(m.status) ? '<button class="abtn abtn--lime" data-act="ax-match-verify" data-id="' + m.id + '">Mark verified</button>' : '<button class="abtn abtn--outline" ' + nav('#/match/' + m.id) + '>Open match page</button>') +
        (m.status !== 'void' ? '<button class="abtn abtn--peach" data-act="ax-match-void" data-id="' + m.id + '">Void match</button>' : '<span></span>') +
        '<button class="abtn abtn--outline-red" data-act="ax-match-del" data-id="' + m.id + '">Delete</button></div>';
  }
  return {
    title: 'Matches & disputes', pill: by.disputed.length ? '<em class="adm-pill adm-pill--red">' + by.disputed.length + ' disputed</em>' : '',
    right: segHTML('match', [['disputed', 'Disputed', by.disputed.length], ['waiting', 'Waiting for confirmation', by.waiting.length], ['live', 'Live now', by.live.length], ['all', 'All', null]], AD.f.match),
    body: (admWide() ? '' : '<div class="adm-scrollx">' + segHTML('match', [['disputed', 'Disputed', by.disputed.length], ['waiting', 'Waiting', by.waiting.length], ['live', 'Live', by.live.length], ['all', 'All', null]], AD.f.match) + '</div>') + split(listHTML, detail, !!id)
  };
};

/* ============================================================
   PLAYERS + PLAYER DETAIL
   ============================================================ */
function playerRoles(p) {
  const r = [];
  if (banActive(p)) r.push(atag(p.banUntil ? 'Banned (to ' + dateShort(p.banUntil) + ')' : 'Banned', 'red'));
  if (p.role === 'admin') r.push(atag('Admin', 'mint'));
  if (p.isNational) r.push(atag('National #' + (p.rankN || '?'), 'lime'));
  if (isCoach(p.uid)) r.push(atag('Coach', 'peach'));
  if (isVendor(p.uid)) r.push(atag('Vendor', 'grey'));
  return r.join('');
}
ADM_VIEWS.players = (id) => {
  if (id) return playerDetailView(id);
  const all = Array.from(S.players.values());
  const q = AD.q.pl.toLowerCase().trim();
  const f = AD.f.pl;
  let list = all.filter(p => (!q || [p.name, p.city, p.region, memberNo(p.uid)].some(x => String(x || '').toLowerCase().includes(q))) &&
    (f === 'all' || (f === 'admins' && p.role === 'admin') || (f === 'national' && p.isNational) || (f === 'coaches' && isCoach(p.uid)) || (f === 'vendors' && isVendor(p.uid)) || (f === 'banned' && banActive(p))));
  list.sort(AD.sort === 'name' ? (a, b) => a.name.localeCompare(b.name) : AD.sort === 'joined' ? (a, b) => toMs(b.createdAt) - toMs(a.createdAt) : (a, b) => ratingOf(b.uid) - ratingOf(a.uid));
  const n = (fn) => all.filter(fn).length;
  const chips = chipsHTML('pl', [['all', 'All'], ['admins', 'Admins', n(p => p.role === 'admin')], ['national', 'National team', n(p => p.isNational)], ['coaches', 'Coaches', n(p => isCoach(p.uid))], ['vendors', 'Vendors', n(p => isVendor(p.uid))], ['banned', 'Banned', n(p => banActive(p))]], f);
  const shown = list.slice(0, 300);
  const table = admWide()
    ? '<div class="adm-table"><div class="adm-tr adm-tr--h"><span>Player</span><span>City</span><span>Rating</span><span>Roles</span><span>Joined</span><span>Action</span></div>' +
      shown.map(p => '<div class="adm-tr" ' + nav('#/admin/players/' + p.uid) + '><span class="adm-tp">' + avatarHTML(p, 'sm') + '<span><b>' + esc(p.name) + '</b><small>' + memberNo(p.uid) + '</small></span></span><span>' + esc(p.city || '—') + '</span><span class="adm-elo">' + ratingOf(p.uid).toLocaleString() + ' Elo · ' + esc(p.level || '—') + '</span><span class="adm-roles">' + (playerRoles(p) || '<span class="muted small">Member</span>') + '</span><span class="muted">' + admDate(p.createdAt) + '</span><span><button class="abtn abtn--sm abtn--outline">View</button></span></div>').join('') + '</div>'
    : '<div class="adm-cards">' + shown.map(p => '<button class="adm-prow" ' + nav('#/admin/players/' + p.uid) + '>' + avatarHTML(p, 'sm') + '<span class="grow"><b>' + esc(p.name) + '</b><small>' + esc(p.city || '—') + ' · ' + ratingOf(p.uid) + ' Elo · ' + esc(p.level || '') + '</small><span class="adm-roles">' + playerRoles(p) + '</span></span>' + ico('chev') + '</button>').join('') + '</div>';
  return {
    title: 'Players', pill: '<em class="adm-pill adm-pill--mint">' + all.length.toLocaleString() + ' total</em>',
    right: '<div class="adm-search">' + ico('search') + '<input id="adm-q-pl" data-q="pl" placeholder="Search name, city, member no…" value="' + esc(AD.q.pl) + '"></div>' +
      '<label class="adm-sort"><span>Sort:</span><select id="adm-sort" data-sort="1"><option value="rating"' + (AD.sort === 'rating' ? ' selected' : '') + '>Rating (Elo)</option><option value="name"' + (AD.sort === 'name' ? ' selected' : '') + '>Name</option><option value="joined"' + (AD.sort === 'joined' ? ' selected' : '') + '>Joined</option></select></label>',
    body: chips + (list.length ? table + (list.length > 300 ? '<p class="muted small mt-s">Showing 300 of ' + list.length + '. Search to narrow it down.</p>' : '') : admEmpty('users', 'No players match', ''))
  };
};
function ratingHistory(uid) {
  const verified = S.matches.filter(m => m.status === 'verified' && m.winner != null).sort((a, b) => toMs(a.finishedAt || a.createdAt) - toMs(b.finishedAt || b.createdAt));
  const r = new Map(), pts = [{ t: 0, v: BASE_RATING }];
  verified.forEach(m => {
    const ra = r.get(m.p1) || BASE_RATING, rb = r.get(m.p2) || BASE_RATING;
    const da = Math.round(32 * ((m.winner === 0 ? 1 : 0) - 1 / (1 + Math.pow(10, (rb - ra) / 400))));
    r.set(m.p1, ra + da); r.set(m.p2, rb - da);
    if (inMatch(m, uid)) pts.push({ t: toMs(m.finishedAt || m.createdAt), v: r.get(uid) });
  });
  return pts;
}
function ratingChartSVG(pts) {
  if (pts.length < 2) return '<p class="muted small">No verified matches yet, so the rating is still ' + BASE_RATING + '.</p>';
  const W = 560, H = 150, pad = 26, vs = pts.map(p => p.v), lo = Math.min(...vs) - 10, hi = Math.max(...vs) + 10;
  const x = (i) => pad + i * (W - pad * 2) / (pts.length - 1), y = (v) => H - pad - (v - lo) / (hi - lo) * (H - pad * 2);
  const line = pts.map((p, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(p.v).toFixed(1)).join(' ');
  const last = pts[pts.length - 1];
  return '<svg class="adm-rchart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Rating over time">' +
    '<line x1="' + pad + '" x2="' + (W - pad) + '" y1="' + y(BASE_RATING) + '" y2="' + y(BASE_RATING) + '" class="adm-rchart__base"/>' +
    '<path d="' + line + '" class="adm-rchart__line"/>' +
    pts.map((p, i) => '<circle cx="' + x(i).toFixed(1) + '" cy="' + y(p.v).toFixed(1) + '" r="' + (i === pts.length - 1 ? 5 : 3) + '" class="adm-rchart__dot' + (i === pts.length - 1 ? ' is-last' : '') + '"/>').join('') +
    '<text x="' + (x(pts.length - 1) - 6) + '" y="' + (y(last.v) - 10) + '" text-anchor="end" class="adm-rchart__lbl">' + last.v + '</text>' +
    '<text x="' + pad + '" y="' + (H - 6) + '" class="adm-rchart__ax">Start</text><text x="' + (W - pad) + '" y="' + (H - 6) + '" text-anchor="end" class="adm-rchart__ax">Now · ' + (pts.length - 1) + ' matches</text></svg>';
}
function playerDetailView(uid) {
  const p = playerById(uid);
  if (!p) return { title: 'Player', body: admEmpty('user', 'Player not found', 'They may have deleted their account.') };
  const st = statsOf(uid), banned = banActive(p);
  const matches = ((S.raw && S.raw.matches) || S.matches).filter(m => inMatch(m, uid)).slice(0, 10);
  const reports = AD.reports.filter(r => r.targetId === uid);
  const comms = S.communities.filter(c => (c.memberIds || []).includes(uid));
  const reviews = AD.reviews.get(uid);
  const sw = (act, on, label, sub) => '<button class="adm-switch' + (on ? ' is-on' : '') + '" data-act="' + act + '" data-uid="' + uid + '"><span class="grow"><b>' + label + '</b><small>' + sub + '</small></span><i></i></button>';
  return {
    title: p.name,
    body: '<div class="adm-phead">' + avatarHTML(p, 'xl') + '<div class="grow"><h2>' + esc(p.name) + '</h2><p class="muted">' + esc([p.city, p.region].filter(Boolean).join(', ')) + ' · ' + lvlTag() + ' ' + esc(p.level || '—') + ' · ' + memberNo(uid) + '</p><div class="adm-roles">' + (playerRoles(p) || atag('Member', 'grey')) + '</div></div>' +
      '<div class="adm-phead__btns"><button class="abtn abtn--outline" data-act="message" data-id="' + uid + '">' + ico('chat') + ' Message</button><button class="abtn abtn--outline" ' + nav('#/player/' + uid) + '>' + ico('eye') + ' Public profile</button></div></div>' +
      '<div class="adm-stats">' + '<div class="adm-stat"><span>Elo rating</span><b>' + ratingOf(uid).toLocaleString() + '</b></div><div class="adm-stat"><span>Matches</span><b>' + st.played + '</b></div><div class="adm-stat"><span>Won – lost</span><b>' + st.wins + '–' + st.losses + '</b></div><div class="adm-stat"><span>Joined</span><b class="adm-stat__sm">' + admDate(p.createdAt) + '</b></div></div>' +
      '<div class="adm-two adm-two--wide"><div class="adm-col">' +
        '<div class="adm-card"><div class="adm-card__h"><h3>Rating over time</h3></div>' + ratingChartSVG(ratingHistory(uid)) + '</div>' +
        '<div class="adm-card"><div class="adm-card__h"><h3>Matches</h3><span class="muted small">' + matches.length + ' recent</span></div>' + (matches.length ? matches.map(m => '<button class="adm-act" ' + nav('#/admin/matches/' + m.id) + '>' + atag(m.status === 'awaiting_confirm' ? 'Waiting' : m.status, m.status === 'verified' ? 'mint' : m.status === 'disputed' ? 'red' : 'grey') + '<span class="grow">vs ' + esc(pname(m.p1 === uid ? m.p2 : m.p1)) + ' · ' + setsText(m) + '</span><small>' + dateShort(m.finishedAt || m.createdAt) + '</small></button>').join('') : '<p class="muted small">No matches yet.</p>') + '</div>' +
        '<div class="adm-card"><div class="adm-card__h"><h3>Reviews from opponents</h3></div><div id="adm-reviews">' + (reviews ? (reviews.length ? '<div class="adm-revsum"><b>' + (reviews.reduce((n, r) => n + r.stars, 0) / reviews.length).toFixed(1) + '★</b><span>' + reviews.length + ' review' + (reviews.length === 1 ? '' : 's') + '</span></div>' + reviews.slice(0, 5).map(r => '<div class="adm-act"><span class="adm-stars">' + '★'.repeat(r.stars) + '</span><span class="grow">' + esc((r.tags || []).join(', ') || 'No tags') + '</span><small>' + esc(pname(r.reviewerId)) + '</small></div>').join('') : '<p class="muted small">No reviews yet.</p>') : '<div class="loading"><span class="spin"></span></div>') + '</div></div>' +
      '</div><div class="adm-col">' +
        '<div class="adm-card"><div class="adm-card__h"><h3>Roles</h3></div>' +
          '<p class="muted small" style="margin:0 0 8px">Admin is only the main RUBIX account. Coaches approve hitters for their own courts.</p>' +
          sw('ax-role-national', !!p.isNational, 'National team', p.isNational ? 'Rank #' + (p.rankN || '?') + ' · change order in National team' : 'Adds them to the end of the national list') +
          (banned ? '<div class="adm-banbox"><b>Banned' + (p.banUntil ? ' until ' + esc(banEndText(p)) : ' permanently') + '</b>' + (p.banReason ? '<span>' + esc(p.banReason) + '</span>' : '') + '<button class="abtn abtn--outline" data-act="ax-unban" data-uid="' + uid + '">Unban</button></div>'
            : '<button class="abtn abtn--red abtn--block mt-s" data-act="ax-ban" data-uid="' + uid + '">' + ico('block') + ' Ban player</button>') +
          (p.warnings ? '<p class="muted small mt-s">Warnings sent: ' + p.warnings + '</p>' : '') + '</div>' +
        '<div class="adm-card"><div class="adm-card__h"><h3>Reports about them</h3><span class="muted small">' + reports.length + '</span></div>' + (reports.length ? reports.slice(0, 6).map(r => '<button class="adm-act" ' + nav('#/admin/reports/' + r.id) + '>' + atag(GROUP_TAG[reportGroup(r)][0], GROUP_TAG[reportGroup(r)][1]) + '<span class="grow">' + esc(r.status === 'open' ? 'Open' : (r.action || 'resolved')) + '</span><small>' + timeAgo(r.createdAt) + '</small></button>').join('') : '<p class="muted small">No reports.</p>') + '</div>' +
        '<div class="adm-card"><div class="adm-card__h"><h3>Communities, shop and coaching</h3></div>' +
          factGrid([['Communities', comms.map(c => c.name).join(', ') || 'None'], ['Shop', (vendorOf(uid) || {}).status ? (vendorOf(uid).businessName || 'Shop') + ' · ' + vendorOf(uid).status : 'Not a vendor'], ['Coaching', (coachOf(uid) || {}).status ? coachOf(uid).status : 'Not a coach'], ['Plays', [p.hand ? p.hand + '-handed' : '', p.surface].filter(Boolean).join(' · ')]]) + '</div>' +
      '</div></div>',
    after: () => {
      if (reviews) return;
      col('reviews').where('targetId', '==', uid).get().then(s => {
        AD.reviews.set(uid, s.docs.map(d => d.data()).sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt)));
        if (AD.redraw) AD.redraw();
      }).catch(() => { AD.reviews.set(uid, []); });
    }
  };
}

/* ============================================================
   NATIONAL TEAM (drag to reorder, or use the arrows)
   ============================================================ */
ADM_VIEWS.national = () => {
  if (!AD.nat) AD.nat = Array.from(S.players.values()).filter(p => p.isNational).sort((a, b) => (a.rankN || 999) - (b.rankN || 999)).map(p => p.uid);
  const rows = AD.nat.map(uid => playerById(uid)).filter(Boolean);
  return {
    title: 'National team', pill: '<em class="adm-pill adm-pill--gold">' + ico('crown', 'ico--xs') + ' ' + rows.length + ' players</em>',
    sub: 'Drag players, or use the arrows, to set the national ranking. Save when you’re done.',
    right: '<button class="abtn abtn--outline" data-act="ax-nat-add">' + ico('plus') + ' Add player</button>' + (AD.natDirty ? '<button class="abtn abtn--outline" data-act="ax-nat-reset">Undo changes</button>' : '') + '<button class="abtn abtn--dark" data-act="ax-nat-save"' + (AD.natDirty ? '' : ' disabled') + '>' + ico('check') + ' Save order</button>',
    body: rows.length ? '<div class="adm-nat" id="adm-nat">' + rows.map((p, i) => '<div class="adm-natrow" draggable="true" data-uid="' + p.uid + '">' +
        '<span class="adm-natrow__drag">' + ico('drag') + '</span><b class="adm-natrow__rank">' + (i + 1) + '</b>' + avatarHTML(p, 'sm') +
        '<span class="grow"><b>' + esc(p.name) + ' <span class="adm-crown">' + ico('crown', 'ico--xs') + '</span></b><small>' + ratingOf(p.uid) + ' Elo · ' + lvlTag() + ' ' + esc(p.level || '—') + ' · ' + esc(p.city || '') + '</small></span>' +
        '<button class="adm-iconbtn" data-act="ax-nat-move" data-i="' + i + '" data-d="-1" aria-label="Move up"' + (i === 0 ? ' disabled' : '') + '>' + ico('up') + '</button>' +
        '<button class="adm-iconbtn" data-act="ax-nat-move" data-i="' + i + '" data-d="1" aria-label="Move down"' + (i === rows.length - 1 ? ' disabled' : '') + '>' + ico('down') + '</button>' +
        '<button class="adm-iconbtn adm-iconbtn--red" data-act="ax-nat-remove" data-i="' + i + '" aria-label="Remove from national team">' + ico('close') + '</button></div>').join('') + '</div>'
      : admEmpty('trophy', 'No national team players yet', 'Add players to build the ranking.'),
    after: (root) => {
      const box = $('#adm-nat', root); if (!box) return;
      let dragUid = null;
      box.addEventListener('dragstart', e => { const r = e.target.closest('.adm-natrow'); if (!r) return; dragUid = r.dataset.uid; r.classList.add('is-drag'); try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragUid); } catch (er) {} });
      box.addEventListener('dragover', e => { e.preventDefault(); const r = e.target.closest('.adm-natrow'); $$('.adm-natrow', box).forEach(x => x.classList.toggle('is-over', x === r && r.dataset.uid !== dragUid)); });
      box.addEventListener('drop', e => {
        e.preventDefault(); const r = e.target.closest('.adm-natrow'); if (!r || !dragUid || r.dataset.uid === dragUid) return;
        const from = AD.nat.indexOf(dragUid), to = AD.nat.indexOf(r.dataset.uid);
        AD.nat.splice(from, 1); AD.nat.splice(to, 0, dragUid);
        AD.natDirty = true; renderRoute();
      });
      box.addEventListener('dragend', () => $$('.adm-natrow', box).forEach(x => x.classList.remove('is-drag', 'is-over')));
    }
  };
};

/* ============================================================
   COURTS (all courts + full editor)
   ============================================================ */
ADM_VIEWS.courts = (id) => {
  if (id) return courtEditView(id);
  const real = S.courts.filter(c => c.status !== 'club');
  const duke = allCourts().find(c => c.duke);
  const q = AD.q.court.toLowerCase().trim();
  const f = AD.f.court;
  let list = f === 'osm' ? S.osmCourts.slice() : (f === 'club' ? (duke ? [duke] : []) : real.concat(duke ? [duke] : []))
    .filter(c => f === 'all' || f === 'club' || f === 'osm' || c.status === f);
  if (q) list = list.filter(c => [c.name, c.address].some(x => String(x || '').toLowerCase().includes(q)));
  list.sort((a, b) => (a.status === 'pending' ? -1 : 0) - (b.status === 'pending' ? -1 : 0) || String(a.name).localeCompare(b.name));
  const n = (st) => real.filter(c => c.status === st).length;
  const statusTag = (c) => c.osm ? atag('OpenStreetMap', 'grey') : c.duke ? atag('RUBIX club court', 'lime') : c.status === 'pending' ? atag('Pending', 'amber') : c.status === 'rejected' ? atag('Rejected', 'red') : atag('Approved', 'mint');
  const contact = (c) => c.duke ? 'DUKETENNIS coaches' : c.managerId ? pname(c.managerId) : c.contactName || '—';
  const rows = list.map(c => {
    const stt = openState(courtInfo(c).week);
    return '<div class="adm-courtrow" ' + (c.osm ? '' : nav('#/admin/courts/' + c.id)) + '>' +
      '<span class="adm-courtrow__img">' + (c.thumb ? '<img src="' + esc(c.thumb) + '" alt="">' : ico('ball')) + '</span>' +
      '<span class="adm-courtrow__main"><b>' + esc(c.name) + '</b><small>' + esc(c.address || (c.osm ? 'From OpenStreetMap' : '—')) + '</small><span class="adm-roles">' + statusTag(c) + (c.surface ? atag(c.surface + (c.courtCount ? ' · ' + c.courtCount : ''), 'grey') : '') + '</span></span>' +
      '<span class="adm-courtrow__hrs">' + (stt ? '<b class="' + (stt.open ? 'is-open' : 'is-closed') + '">' + (stt.open ? 'Open now' : 'Closed now') + '</b>' : '<span class="muted small">No hours</span>') + '<small>' + esc(priceFromText(c) || 'No prices') + '</small></span>' +
      '<span class="adm-courtrow__who"><small>Booking contact</small><b>' + esc(contact(c)) + '</b></span>' +
      (c.osm ? '<button class="abtn abtn--sm abtn--outline" data-act="court-from-osm" data-id="' + c.id + '">' + ico('plus') + ' Add to RUBIX</button>' : '<button class="abtn abtn--sm abtn--outline">' + (c.status === 'pending' ? 'Review' : 'Edit') + '</button>') + '</div>';
  }).join('');
  return {
    title: 'Courts', pill: n('pending') ? '<em class="adm-pill adm-pill--red">' + n('pending') + ' pending</em>' : '<em class="adm-pill adm-pill--mint">' + (real.length + (duke ? 1 : 0)) + ' courts</em>',
    right: '<div class="adm-search">' + ico('search') + '<input id="adm-q-court" data-q="court" placeholder="Search courts…" value="' + esc(AD.q.court) + '"></div><button class="abtn abtn--dark" data-act="court-submit">' + ico('plus') + ' Add court</button>',
    body: (typeof clubImportHTML === 'function' ? clubImportHTML() : '') + chipsHTML('court', [['all', 'All'], ['pending', 'Pending', n('pending')], ['approved', 'Approved', n('approved')], ['rejected', 'Rejected', n('rejected')], ['club', 'RUBIX club court'], ['osm', 'From OpenStreetMap', S.osmCourts.length]], f) +
      (f === 'osm' && !S.osmCourts.length ? admEmpty('compass', 'No OpenStreetMap courts loaded', 'Open Discover and move the map. Courts found nearby show here, ready to add.') :
        list.length ? '<div class="adm-courts">' + rows + '</div>' : admEmpty('ball', 'No courts match', ''))
  };
};
function courtEditView(id) {
  const c = courtById(id) || S.courts.find(x => x.id === id);
  if (!c) return { title: 'Court', body: (id === 'duke' && !S.dukeClub) || !S.courts.length ? '<div class="loading"><span class="spin"></span></div>' : admEmpty('ball', 'Court not found', '') };
  const stTag = c.duke ? atag('RUBIX club court', 'lime') : c.status === 'pending' ? atag('Pending', 'amber') : c.status === 'rejected' ? atag('Rejected', 'red') : atag('Approved', 'mint');
  let mgr = null;
  return {
    form: true, title: c.name, pill: stTag, sub: [c.address, c.submittedBy ? 'added by ' + pname(c.submittedBy) : ''].filter(Boolean).join(' · '),
    right: '<button class="abtn abtn--outline" ' + nav('#/court/' + c.id) + '>' + ico('eye') + ' Court page</button><button class="abtn abtn--dark" id="adm-court-save">' + ico('check') + ' Save court</button>',
    body: courtManagerHTML(c, true) +
      (c.duke ? '' : '<section class="cm-card cm-card--status"><div class="cm-card__h"><h3>Listing status</h3>' + stTag + '</div>' +
        '<p class="muted small">' + (c.status === 'approved' ? 'Visible on the RUBIX map. Players nearby can find it and see its hours and prices.' : c.status === 'pending' ? 'Waiting for review. Only the person who added it and admins can see it.' : 'Rejected' + (c.rejectReason ? ': ' + esc(c.rejectReason) : '') + '.') + '</p>' +
        '<div class="adm-dactions">' + (c.status !== 'approved' ? '<button class="abtn abtn--lime" data-act="ax-approve" data-kind="court" data-id="' + c.id + '">' + ico('check') + ' Approve</button>' : '') +
        (c.status === 'pending' ? '<button class="abtn abtn--outline-red" data-act="ax-reject" data-kind="court" data-id="' + c.id + '">Reject</button>' : '') +
        '<button class="abtn abtn--outline-red" data-act="ax-court-del" data-id="' + c.id + '">' + ico('trash') + ' Delete court</button></div></section>') +
      '<div class="cm-savebar"><button class="btn btn--dark btn--block btn--lg" id="adm-court-save2">' + ico('check') + ' Save court</button></div>',
    after: (root) => {
      mgr = bindCourtManager(root, c, { admin: true });
      const go = (e) => busy(e.currentTarget, async () => { await mgr.save(); });
      $('#adm-court-save', root).onclick = go; const b2 = $('#adm-court-save2', root); if (b2) b2.onclick = go;
    }
  };
}

/* ============================================================
   SHOP (vendors + listings)
   ============================================================ */
ADM_VIEWS.shop = () => {
  const vendors = Array.from(S.vendors.values()).sort((a, b) => (a.status === 'pending' ? -1 : 0) - (b.status === 'pending' ? -1 : 0) || String(a.businessName).localeCompare(b.businessName));
  const q = AD.q.shop.toLowerCase().trim();
  const vTag = (s) => s === 'approved' ? atag('Approved', 'mint') : s === 'pending' ? atag('Pending', 'amber') : s === 'suspended' ? atag('Suspended', 'red') : atag(s || '—', 'grey');
  let body = '';
  if (AD.f.shop === 'vendors') {
    const list = vendors.filter(v => !q || [v.businessName, pname(v.uid), v.address].some(x => String(x || '').toLowerCase().includes(q)));
    body = list.length ? '<div class="adm-rows">' + list.map(v => {
      const items = S.listings.filter(l => l.sellerId === v.uid).length;
      return '<div class="adm-vrow">' + avatarHTML(playerById(v.uid) || { uid: v.uid, name: v.businessName }, 'sm') +
        '<span class="grow"><b>' + esc(v.businessName || 'Shop') + '</b><small>' + esc(pname(v.uid)) + ' · ' + esc(v.kind || '') + ' · ' + items + ' listing' + (items === 1 ? '' : 's') + '</small><span class="adm-roles">' + vTag(v.status) + (v.categories || []).slice(0, 3).map(c => atag(c, 'grey')).join('') + '</span></span>' +
        '<span class="adm-vrow__btns">' + (v.status === 'pending' ? '<button class="abtn abtn--sm abtn--outline" ' + nav('#/admin/approvals/vd-' + v.uid) + '>Review</button>' : '<button class="abtn abtn--sm abtn--outline" ' + nav('#/seller/' + v.uid) + '>View shop</button>') +
        (v.status === 'approved' ? '<button class="abtn abtn--sm abtn--outline-red" data-act="ax-status" data-kind="vendor" data-id="' + v.uid + '" data-v="suspended">Suspend</button>' : v.status === 'suspended' ? '<button class="abtn abtn--sm abtn--lime" data-act="ax-status" data-kind="vendor" data-id="' + v.uid + '" data-v="approved">Reinstate</button>' : '') + '</span></div>';
    }).join('') + '</div>' : admEmpty('store', 'No vendors', '');
  } else {
    const reported = new Set(AD.reports.filter(r => r.refKind === 'listing' && r.status === 'open').map(r => r.refId));
    const list = S.listings.filter(l => !q || [l.title, pname(l.sellerId), l.brand].some(x => String(x || '').toLowerCase().includes(q)));
    body = list.length ? '<div class="adm-lgrid">' + list.map(l => '<div class="adm-lcard' + (l.status === 'hidden' ? ' is-dim' : '') + '">' +
      '<div class="adm-lcard__img" ' + nav('#/item/' + l.id) + '>' + (l.thumb ? '<img src="' + esc(l.thumb) + '" alt="" loading="lazy">' : ico('bag')) + (reported.has(l.id) ? '<em class="atag atag--red">Reported</em>' : '') + '</div>' +
      '<div class="adm-lcard__b"><b>' + esc(l.title) + '</b><span class="adm-lcard__p">' + money(l.price) + '</span><small>' + esc(pname(l.sellerId)) + ' · ' + timeAgo(l.createdAt) + '</small>' +
      '<span class="adm-roles">' + atag(l.status === 'hidden' ? 'Hidden' : l.status === 'sold' ? 'Sold' : l.status === 'reserved' ? 'Reserved' : 'Active', l.status === 'hidden' ? 'red' : l.status === 'active' ? 'mint' : 'grey') + '</span>' +
      '<div class="adm-lcard__btns">' + (l.status === 'hidden' ? '<button class="abtn abtn--sm abtn--outline" data-act="ax-listing-hide" data-id="' + l.id + '" data-v="active">Unhide</button>' : '<button class="abtn abtn--sm abtn--outline" data-act="ax-listing-hide" data-id="' + l.id + '" data-v="hidden">Hide</button>') +
      '<button class="abtn abtn--sm abtn--outline-red" data-act="ax-listing-del" data-id="' + l.id + '">Remove</button></div></div></div>').join('') + '</div>' : admEmpty('bag', 'No listings', '');
  }
  return {
    title: 'Shop', right: '<div class="adm-search">' + ico('search') + '<input id="adm-q-shop" data-q="shop" placeholder="Search ' + (AD.f.shop === 'vendors' ? 'vendors' : 'listings') + '…" value="' + esc(AD.q.shop) + '"></div>',
    body: segHTML('shop', [['vendors', 'Vendors', vendors.length], ['listings', 'Listings', S.listings.length]], AD.f.shop) + '<div class="mt"></div>' + body
  };
};

/* ============================================================
   COACHES · COMMUNITIES (list + detail)
   ============================================================ */
ADM_VIEWS.coaches = (id) => {
  const all = Array.from(S.coaches.values());
  const n = (s) => all.filter(c => c.status === s).length;
  const list = all.filter(c => AD.f.coach === 'all' || c.status === AD.f.coach).sort((a, b) => toMs(a.submittedAt) - toMs(b.submittedAt));
  let c = S.coaches.get(id);
  if (!c && admWide()) c = list[0];
  const stTag = (s) => s === 'approved' ? atag('Approved', 'mint') : s === 'pending' ? atag('Pending', 'amber') : s === 'suspended' ? atag('Paused', 'red') : atag('Rejected', 'grey');
  const listHTML = chipsHTML('coach', [['pending', 'Pending', n('pending')], ['approved', 'Approved', n('approved')], ['suspended', 'Paused', n('suspended')], ['rejected', 'Rejected', n('rejected')], ['all', 'All', all.length]], AD.f.coach) +
    (list.length ? list.map(x => itemCard({ to: '#/admin/coaches/' + x.uid, sel: c && c.uid === x.uid, tag: stTag(x.status), ago: timeAgo(x.submittedAt), title: pname(x.uid), sub: [(x.rate ? money(x.rate) + '/hr' : ''), x.levels].filter(Boolean).join(' · ') })).join('') : admEmpty('whistle', 'No coaches here', ''));
  let detail = '';
  if (c) {
    const courts = (c.courtIds || []).map(cid => courtById(cid)).filter(Boolean);
    detail = '<div class="adm-dhead adm-dhead--row"><div class="grow"><h2>' + esc(pname(c.uid)) + '</h2><span class="muted small">Applied ' + admDate(c.submittedAt) + '</span></div>' + stTag(c.status) + '</div>' + personCard(c.uid, 'Player profile') +
      factGrid([['Rate', c.rate ? money(c.rate) + '/hr' : '—'], ['Levels', c.levels || '—'], ['Phone', c.phone || '—'], ['Status', c.status + (c.rejectReason ? ' · ' + c.rejectReason : '')]]) +
      '<div class="adm-mini mt-s"><b>Courts (' + courts.length + ')</b>' + (courts.length ? courts.map(ct => '<span class="adm-mini__row"><span>' + esc(ct.name) + '</span><button class="abtn abtn--sm abtn--outline" ' + nav('#/admin/courts/' + ct.id) + '>Hours &amp; prices</button></span>').join('') : '<span>None</span>') + '</div>' +
      (c.about ? '<div class="adm-note"><span>About their coaching</span>' + esc(c.about) + '</div>' : '') +
      '<div class="adm-dactions">' + (c.status === 'pending' ? '<button class="abtn abtn--lime" data-act="ax-approve" data-kind="coach" data-id="' + c.uid + '">' + ico('check') + ' Approve</button><button class="abtn abtn--outline-red" data-act="ax-reject" data-kind="coach" data-id="' + c.uid + '">Reject</button>'
        : c.status === 'approved' ? '<button class="abtn abtn--peach" data-act="ax-status" data-kind="coach" data-id="' + c.uid + '" data-v="suspended">Pause</button>'
        : '<button class="abtn abtn--lime" data-act="ax-approve" data-kind="coach" data-id="' + c.uid + '">' + (c.status === 'suspended' ? 'Reinstate' : 'Approve') + '</button>') + '</div>';
  }
  return { title: 'Coaches', pill: n('pending') ? '<em class="adm-pill adm-pill--red">' + n('pending') + ' waiting</em>' : '', body: split(listHTML, detail, !!id) };
};
ADM_VIEWS.communities = (id) => {
  const all = S.communities;
  const n = (s) => all.filter(c => c.status === s).length;
  const list = all.filter(c => AD.f.comm === 'all' || c.status === AD.f.comm).sort((a, b) => String(a.name).localeCompare(b.name));
  let c = communityById(id);
  if (!c && admWide()) c = list[0];
  const stTag = (s) => s === 'approved' ? atag('Approved', 'mint') : s === 'pending' ? atag('Pending', 'amber') : s === 'suspended' ? atag('Suspended', 'red') : atag('Rejected', 'grey');
  const listHTML = chipsHTML('comm', [['pending', 'Pending', n('pending')], ['approved', 'Approved', n('approved')], ['suspended', 'Suspended', n('suspended')], ['rejected', 'Rejected', n('rejected')], ['all', 'All', all.length]], AD.f.comm) +
    (list.length ? list.map(x => itemCard({ to: '#/admin/communities/' + x.id, sel: c && c.id === x.id, tag: stTag(x.status), ago: (x.memberIds || []).length + ' members', title: x.name, sub: [pname(x.headId), x.city].filter(Boolean).join(' · ') })).join('') : admEmpty('community', 'No communities here', ''));
  let detail = '';
  if (c) {
    detail = '<div class="adm-dhead adm-dhead--row">' + (typeof commLogoHTML === 'function' ? commLogoHTML(c, 'sm') : '') + '<div class="grow"><h2>' + esc(c.name) + '</h2><span class="muted small">' + esc([c.city, c.region].filter(Boolean).join(', ')) + '</span></div>' + stTag(c.status) + '</div>' +
      personCard(c.headId, 'Head') +
      factGrid([['Members', String((c.memberIds || []).length)], ['Assistants', (c.assistants || []).map(pname).join(', ') || 'None'], ['Joining', c.joinPolicy === 'open' ? 'Open to all' : 'Head approves'], ['Home court', c.homeCourtName || '—']]) +
      (c.about ? '<div class="adm-note"><span>About</span>' + esc(c.about) + '</div>' : '') +
      '<div class="adm-dactions adm-dactions--wrap"><button class="abtn abtn--outline" ' + nav('#/club/' + c.id) + '>' + ico('eye') + ' View</button>' +
      (c.status === 'pending' ? '<button class="abtn abtn--lime" data-act="ax-approve" data-kind="community" data-id="' + c.id + '">' + ico('check') + ' Approve</button><button class="abtn abtn--outline-red" data-act="ax-reject" data-kind="community" data-id="' + c.id + '">Reject</button>' : '') +
      (c.status === 'approved' ? '<button class="abtn abtn--outline" data-act="club-adm-head" data-id="' + c.id + '">Change head</button><button class="abtn abtn--peach" data-act="ax-status" data-kind="community" data-id="' + c.id + '" data-v="suspended">Suspend</button>' : '') +
      (c.status === 'suspended' || c.status === 'rejected' ? '<button class="abtn abtn--lime" data-act="ax-status" data-kind="community" data-id="' + c.id + '" data-v="approved">Reinstate</button>' : '') + '</div>';
  }
  return { title: 'Communities', pill: n('pending') ? '<em class="adm-pill adm-pill--red">' + n('pending') + ' waiting</em>' : '', body: split(listHTML, detail, !!id) };
};

/* ============================================================
   CONTENT (feed posts)
   ============================================================ */
ADM_VIEWS.content = () => {
  const load = () => col('posts').orderBy('createdAt', 'desc').limit(100).get().then(s => { AD.posts = s.docs.map(d => ({ id: d.id, ...d.data() })); if (AD.redraw) AD.redraw(); }).catch(e => { AD.posts = []; toast(friendlyError(e), 'error'); });
  if (AD.posts == null) { AD.posts = undefined; load(); }
  const reported = new Map();
  AD.reports.filter(r => r.refKind === 'post' && r.status === 'open').forEach(r => reported.set(r.refId, (reported.get(r.refId) || 0) + 1));
  const q = AD.q.content.toLowerCase().trim();
  const list = (AD.posts || []).filter(p => !q || [p.text, pname(p.authorId)].some(x => String(x || '').toLowerCase().includes(q)))
    .sort((a, b) => (reported.get(b.id) || 0) - (reported.get(a.id) || 0) || toMs(b.createdAt) - toMs(a.createdAt));
  return {
    title: 'Content', sub: 'Feed posts from the last 30 days, reported posts first.',
    right: '<div class="adm-search">' + ico('search') + '<input id="adm-q-content" data-q="content" placeholder="Search posts…" value="' + esc(AD.q.content) + '"></div><button class="abtn abtn--outline" data-act="ax-posts-reload">Refresh</button>',
    body: AD.posts === undefined ? '<div class="loading"><span class="spin"></span></div>' : list.length ? '<div class="adm-posts">' + list.map(p => {
      const a = playerById(p.authorId) || { uid: p.authorId, name: 'Removed player' };
      return '<div class="adm-post">' + '<div class="adm-post__h">' + avatarHTML(a, 'sm') + '<span class="grow"><b>' + esc(a.name) + '</b><small>' + timeAgo(p.createdAt) + ' · ' + (p.likes || []).length + ' likes · ' + (p.commentCount || 0) + ' comments</small></span>' + (reported.get(p.id) ? atag('Reported ×' + reported.get(p.id), 'red') : '') + '</div>' +
        (p.text ? '<p class="adm-post__t">' + esc(p.text) + '</p>' : '') + (p.image ? '<img class="adm-post__img" src="' + esc(p.image) + '" alt="" loading="lazy" data-act="lightbox" data-src="' + esc(p.image) + '">' : '') +
        '<div class="adm-dactions"><button class="abtn abtn--sm abtn--outline" ' + nav('#/post/' + p.id) + '>Open</button><button class="abtn abtn--sm abtn--outline" ' + nav('#/admin/players/' + a.uid) + '>Author</button><button class="abtn abtn--sm abtn--outline-red" data-act="ax-post-del" data-id="' + p.id + '">' + ico('trash') + ' Delete</button></div></div>';
    }).join('') + '</div>' : admEmpty('feed', 'No posts', 'Posts disappear after 30 days.')
  };
};

/* ============================================================
   ANNOUNCEMENTS
   ============================================================ */
function annCount(au) {
  const ps = Array.from(S.players.values());
  if (au.kind === 'community') return ((communityById(au.id) || {}).memberIds || []).length;
  if (au.kind === 'city') { const c = String(au.city || '').toLowerCase().trim(); return c ? ps.filter(p => [p.city, p.region].some(x => String(x || '').toLowerCase().includes(c))).length : 0; }
  return ps.length;
}
function annAudienceText(au, n) { return (au.kind === 'community' ? (communityById(au.id) || {}).name || au.name || 'Community' : au.kind === 'city' ? au.city || 'City' : 'All players') + ' (' + n.toLocaleString() + ')'; }
ADM_VIEWS.announcements = () => {
  const comms = approvedCommunities().sort((a, b) => a.name.localeCompare(b.name));
  const k = AD.f.annKind;
  return {
    form: true, title: 'Announcements',
    body: '<div class="adm-two adm-two--form"><div class="adm-card"><div class="adm-card__h"><h3>New announcement</h3></div>' +
      '<label class="adm-label">Audience</label>' + segHTML('annKind', [['all', 'All players'], ['community', 'One community'], ['city', 'One city']], k) +
      (k === 'community' ? '<select class="input mt-s" id="an-comm">' + (comms.length ? comms.map(c => '<option value="' + c.id + '">' + esc(c.name) + ' (' + (c.memberIds || []).length + ')</option>').join('') : '<option value="">No communities yet</option>') + '</select>' : '') +
      (k === 'city' ? '<input class="input mt-s" id="an-city" maxlength="40" placeholder="e.g. Accra, Kumasi, East Legon">' : '') +
      '<label class="adm-label">Title</label><input class="input" id="an-title" maxlength="80" placeholder="e.g. Saturday Accra Open ladder">' +
      '<label class="adm-label">Message</label><textarea class="input" id="an-body" rows="4" maxlength="400" placeholder="What players need to know"></textarea>' +
      '<div class="adm-formfoot"><span class="muted small">Shows once at the top of the app for each player. Kept for 30 days.</span><button class="abtn abtn--dark" data-act="ax-ann-send">' + ico('send') + ' Send announcement</button></div></div>' +
      '<div class="adm-col"><div class="adm-card"><div class="adm-card__h"><h3>Preview before sending</h3><em class="adm-pill adm-pill--lime" id="an-aud">All players</em></div>' +
        '<div class="ann ann--preview"><div class="ann__eyebrow">' + ico('megaphone') + ' RUBIX TENNIS</div><b class="ann__t" id="an-pt">Your title</b><p class="ann__b" id="an-pb">Your message shows here.</p></div></div>' +
      '<div class="adm-card"><div class="adm-card__h"><h3>Send history</h3></div>' + (AD.ann.length ? AD.ann.map(a => '<div class="adm-hist"><span class="grow"><b>' + esc(a.title) + '</b><small>' + esc(annAudienceText(a.audience || { kind: 'all' }, a.count || 0)) + ' · ' + admDate(a.createdAt) + ' · ' + esc(pname(a.createdBy)) + '</small></span><button class="adm-iconbtn adm-iconbtn--red" data-act="ax-ann-del" data-id="' + a.id + '" aria-label="Delete announcement">' + ico('trash') + '</button></div>').join('') : '<p class="muted small">Nothing sent yet.</p>') + '</div></div></div>',
    after: (root) => {
      const upd = () => {
        const t = $('#an-title', root).value.trim(), b = $('#an-body', root).value.trim();
        $('#an-pt', root).textContent = t || 'Your title'; $('#an-pb', root).textContent = b || 'Your message shows here.';
        const au = readAudience(root);
        $('#an-aud', root).textContent = annAudienceText(au, annCount(au));
      };
      root.addEventListener('input', (e) => { if (e.target.closest('.adm-two--form')) upd(); });
      root.addEventListener('change', (e) => { if (e.target.id === 'an-comm') upd(); });
      upd();
    }
  };
};
function readAudience(root) {
  const k = AD.f.annKind;
  if (k === 'community') { const id = ($('#an-comm', root) || {}).value || ''; return { kind: 'community', id, name: (communityById(id) || {}).name || '' }; }
  if (k === 'city') return { kind: 'city', city: (($('#an-city', root) || {}).value || '').trim() };
  return { kind: 'all' };
}

/* ============================================================
   DATA AND SETTINGS
   ============================================================ */
ADM_VIEWS.data = () => {
  const admins = Array.from(S.players.values()).filter(p => p.role === 'admin' && p.uid !== S.me.uid);
  return {
    title: 'Data and settings',
    body: '<div class="adm-two adm-two--wide"><div class="adm-col">' + (typeof adminDataHTML === 'function' ? adminDataHTML() : '') +
      '<div class="card card--pad data-card"><div class="row-flex"><span class="sq">' + ico('trash') + '</span><div class="grow"><b>Clean-up: content older than ' + RETAIN_DAYS + ' days</b><div class="muted small">Chats, messages, posts and comments are normally removed by the Firestore TTL policy (see README). Use this once for content made before it was switched on.</div></div></div>' +
        (AD.cleanupCount == null ? '<button class="btn btn--ghost btn--block mt" data-act="ax-cleanup-check">Check how much would be deleted</button>'
          : AD.cleanupCount === 'busy' ? '<div class="loading"><span class="spin"></span></div>'
          : '<div class="adm-cleanup"><div><b>' + AD.cleanupCount.posts + '</b><span>old posts</span></div><div><b>' + AD.cleanupCount.chats + '</b><span>old chats</span></div><div><b>' + AD.cleanupCount.msgs + '</b><span>old messages</span></div></div>' +
            (AD.cleanupCount.posts + AD.cleanupCount.chats + AD.cleanupCount.msgs ? '<button class="btn btn--danger btn--block mt" data-act="adm-cleanup">Delete ' + (AD.cleanupCount.posts + AD.cleanupCount.chats + AD.cleanupCount.msgs) + ' old items</button>' : '<p class="muted small mt-s">Nothing to clean up.</p>')) + '</div>' +
      '</div><div class="adm-col"><div class="adm-card"><div class="adm-card__h"><h3>Old admin labels</h3><span class="muted small">' + admins.length + '</span></div>' +
        admins.map(p => '<div class="adm-hist">' + avatarHTML(p, 'sm') + '<span class="grow"><b>' + esc(p.name) + (p.uid === S.me.uid ? ' (you)' : '') + '</b><small>' + esc(p.city || '') + '</small></span>' + (p.uid !== S.me.uid ? '<button class="abtn abtn--sm abtn--outline-red" data-act="ax-role-admin" data-uid="' + p.uid + '">Remove</button>' : '') + '</div>').join('') +
        (admins.length ? '<button class="btn btn--danger btn--block mt-s" data-act="ax-strip-admins">Remove admin from all ' + admins.length + '</button>' : '') + '<p class="muted small mt-s">Only the main RUBIX account (abrahamsosu16@gmail.com) is admin. Anyone listed here was made admin before; they no longer have admin powers, and this button just tidies up their old label.</p></div>' +
        '<div class="adm-card"><div class="adm-card__h"><h3>About this console</h3></div>' + factGrid([['Version', 'RUBIX TENNIS v7'], ['Firebase project', firebaseConfig.projectId], ['Players loaded', String(S.players.size)], ['Matches loaded', S.matches.length + ' (latest 400)']]) + '</div></div></div>'
  };
};

/* ============================================================
   ACTIVITY LOG
   ============================================================ */
const LOG_TEXT = {
  'court-approve': ['approved court', 'Approvals'], 'court-reject': ['rejected court', 'Approvals'], 'court-edit': ['edited court', 'Courts'], 'court-delete': ['deleted court', 'Courts'],
  'vendor-approve': ['approved vendor', 'Approvals'], 'vendor-reject': ['rejected vendor', 'Approvals'], 'vendor-suspended': ['suspended vendor', 'Moderation'], 'vendor-approved': ['reinstated vendor', 'Moderation'],
  'coach-approve': ['approved coach', 'Approvals'], 'coach-reject': ['rejected coach', 'Approvals'], 'coach-suspended': ['paused coach', 'Moderation'], 'coach-approved': ['reinstated coach', 'Moderation'],
  'community-approve': ['approved community', 'Approvals'], 'community-reject': ['rejected community', 'Approvals'], 'community-suspended': ['suspended community', 'Moderation'], 'community-approved': ['reinstated community', 'Moderation'],
  'report-dismissed': ['dismissed a report about', 'Moderation'], 'warn': ['warned', 'Moderation'], 'ban': ['banned', 'Moderation'], 'unban': ['unbanned', 'Moderation'],
  'post-delete': ['deleted a post by', 'Moderation'], 'listing-hidden': ['hid listing', 'Moderation'], 'listing-active': ['unhid listing', 'Moderation'], 'listing-delete': ['removed listing', 'Moderation'],
  'match-score': ['set the score of', 'Matches'], 'match-verify': ['verified', 'Matches'], 'match-void': ['voided', 'Matches'], 'match-delete': ['deleted match', 'Matches'],
  'role-admin': ['made admin:', 'Players'], 'role-player': ['removed admin from', 'Players'], 'national-add': ['added to national team:', 'Players'], 'national-remove': ['removed from national team:', 'Players'], 'national-save': ['saved the national ranking', 'Players'],
  'announce': ['sent announcement', 'Announcements'], 'community-head': ['changed the head of', 'Moderation'], 'ann-delete': ['deleted announcement', 'Announcements'], 'cleanup': ['cleaned up old content', 'Data'], 'import': ['imported data', 'Data']
};
ADM_VIEWS.log = () => {
  const groups = ['Approvals', 'Moderation', 'Matches', 'Players', 'Courts', 'Announcements', 'Data'];
  const list = AD.log.filter(x => AD.f.log === 'all' || (LOG_TEXT[x.action] || [, 'Other'])[1] === AD.f.log);
  const tone = { Approvals: 'mint', Moderation: 'red', Matches: 'lime', Players: 'grey', Courts: 'peach', Announcements: 'mint', Data: 'grey' };
  return {
    title: 'Activity log', sub: 'Who approved, rejected, banned or deleted what. Newest first.',
    body: chipsHTML('log', [['all', 'All']].concat(groups.map(g => [g, g])), AD.f.log) +
      (list.length ? '<div class="adm-card adm-card--flush">' + list.map(x => { const t = LOG_TEXT[x.action] || [x.action, 'Other']; return '<div class="adm-logrow">' + atag(t[1], tone[t[1]] || 'grey') + '<span class="grow"><b>' + esc(x.actorName || pname(x.actorId)) + '</b> ' + esc(t[0]) + ' <b>' + esc(x.label || '') + '</b>' + (x.detail ? '<small>' + esc(x.detail) + '</small>' : '') + '</span><small class="adm-logrow__t">' + (x.createdAt ? admDate(x.createdAt) + ' · ' + clock(x.createdAt) : 'now') + '</small></div>'; }).join('') + '</div>'
        : admEmpty('log', 'No admin actions yet', 'Actions taken in this console show here.'))
  };
};

/* ============================================================
   ACTIONS
   ============================================================ */
const ADM_REF = { claim: (id) => col('court_claims').doc(id), court: (id) => col('courts').doc(id), vendor: (id) => col('vendors').doc(id), coach: (id) => col('coaches').doc(id), community: (id) => col('communities').doc(id) };
function admLabel(kind, id) {
  if (kind === 'claim') return ((AD.claims || []).find(c => c.id === id) || {}).courtName || 'court';
  if (kind === 'court') return (S.courts.find(c => c.id === id) || {}).name || 'court';
  if (kind === 'vendor') return (S.vendors.get(id) || {}).businessName || pname(id);
  if (kind === 'coach') return pname(id);
  if (kind === 'community') return (communityById(id) || {}).name || 'community';
  return '';
}
function admOwner(kind, id) {
  if (kind === 'claim') return ((AD.claims || []).find(c => c.id === id) || {}).uid;
  if (kind === 'court') return (S.courts.find(c => c.id === id) || {}).submittedBy;
  if (kind === 'community') return (communityById(id) || {}).headId;
  return id;
}
const APPROVE_MSG = {
  claim: (n) => '✅ You now manage "' + n + '" on RUBIX. Open the court page → Manage your court to set hours, prices, photos and booking.',
  court: (n) => '✅ Your court "' + n + '" is approved and now on the RUBIX map. Thank you!',
  vendor: () => '✅ Your RUBIX vendor application was approved. Open Me → Sell gear to list your first item.',
  coach: () => '✅ You\'re now a verified RUBIX coach. Players who select your courts can see you and message you to book. You can also set your courts\' hours, prices and photos from Me → My coaching profile.',
  community: (n) => '✅ ' + n + ' is approved! You\'re its Head. Open Me → Communities to invite members, pick up to 5 assistants and add sessions.'
};
const REJECT_MSG = {
  claim: (n, r) => 'Your claim for "' + n + '" wasn\'t approved' + (r ? ': ' + r : '.') + ' You can send it again from the court page.',
  court: (n, r) => 'Your court "' + n + '" wasn\'t approved' + (r ? ': ' + r : '.') + ' You can add it again with the changes.',
  vendor: (n, r) => 'Your RUBIX vendor application needs changes' + (r ? ': ' + r : '.') + ' You can update it from Me → Sell gear.',
  coach: (n, r) => 'Your RUBIX coach application needs changes' + (r ? ': ' + r : '.') + ' Update it from Me → Become a coach.',
  community: (n, r) => 'Your community "' + n + '" needs changes' + (r ? ': ' + r : '.') + ' You can update it from Me → Communities.'
};
async function setReport(id, action, extra) {
  if (!id) return;
  try { await col('reports').doc(id).update({ status: 'resolved', action, resolvedBy: S.me.uid, resolvedAt: FV.serverTimestamp(), ...(extra || {}) }); } catch (e) { console.warn(e); }
}
function banSheet(uid, reportId) {
  const p = playerById(uid) || { name: 'this player' };
  const st = { days: 7 };
  const m = openSheet('<h3 class="sheet-title">Ban ' + esc(p.name) + '?</h3><p class="sheet-sub">They can\'t post, message, send requests or appear on the map. They see the end date and your reason.</p>' +
    '<div class="adm-seg adm-seg--full mt-s" id="bn-len">' + [[7, '7 days'], [30, '30 days'], [0, 'Permanent']].map(([d, l]) => '<button type="button" class="adm-seg__b' + (d === 7 ? ' is-on' : '') + '" data-d="' + d + '">' + l + '</button>').join('') + '</div>' +
    '<label class="label">Reason they will see</label><textarea class="input" id="bn-r" rows="3" maxlength="200" placeholder="e.g. Repeated no-shows after confirming matches."></textarea>' +
    '<div class="btn-row mt"><button class="btn btn--ghost" data-close>Cancel</button><button class="btn btn--danger" id="bn-go">Ban player</button></div>');
  $('#bn-len', m.el).onclick = (e) => { const b = e.target.closest('[data-d]'); if (!b) return; st.days = Number(b.dataset.d); $$('#bn-len .adm-seg__b', m.el).forEach(x => x.classList.toggle('is-on', x === b)); };
  $('#bn-go', m.el).onclick = (e) => busy(e.currentTarget, async () => {
    const reason = $('#bn-r', m.el).value.trim();
    const until = st.days ? firebase.firestore.Timestamp.fromMillis(nowMs() + st.days * 86400000) : null;
    try {
      await col('players').doc(uid).update({ banned: true, banUntil: until, banReason: reason, bannedBy: S.me.uid, bannedAt: FV.serverTimestamp() });
      await col('presence').doc(uid).set({ available: false }, { merge: true }).catch(() => {});
      if (reportId) await setReport(reportId, 'banned', { banDays: st.days || null });
      logAdmin('ban', 'player', uid, p.name, (st.days ? st.days + ' days' : 'permanent') + (reason ? ' · ' + reason : ''));
      m.close(); toast(p.name + ' is banned', 'ok');
    } catch (err) { toast(friendlyError(err), 'error'); }
  });
}
Object.assign(ACT, {
  'adm-filter': (el) => { AD.f[el.dataset.k] = el.dataset.v; const s = location.hash.split('/'); if (s.length > 3 && !['pl', 'shop', 'court', 'annKind', 'log'].includes(el.dataset.k)) navigate('#/admin/' + s[2]); else renderRoute(); },
  'ax-approve': async (el) => {
    const { kind, id } = el.dataset, name = admLabel(kind, id);
    await busy(el, async () => {
      try {
        // v8.3: approving a club claim hands the court to the claimant and marks it verified
        if (kind === 'claim') { const cl = (AD.claims || []).find(c => c.id === id); if (cl) await col('courts').doc(cl.courtId).update({ managerId: cl.uid, verified: true, contactName: cl.contactName || '', contactPhone: cl.contactPhone || '', contactRole: cl.role || 'Manager', updatedAt: FV.serverTimestamp() }); }
        await ADM_REF[kind](id).update({ status: 'approved', rejectReason: '', reviewedBy: S.me.uid, reviewedAt: FV.serverTimestamp(), ...(kind === 'court' ? { approvedBy: S.me.uid } : {}) });
        const owner = admOwner(kind, id); if (owner) admTell(owner, APPROVE_MSG[kind](name));
        logAdmin(kind + '-approve', kind, id, name);
        toast(KIND_TAG[kind][0] + ' approved', 'ok');
        if (location.hash.startsWith('#/admin/approvals')) navigate('#/admin/approvals');
      } catch (e) { toast(friendlyError(e), 'error'); }
    });
  },
  'ax-reject': async (el) => {
    const { kind, id } = el.dataset, name = admLabel(kind, id);
    const reason = await reasonSheet('Reject ' + name + '?', 'The applicant sees this reason and can apply again.', 'Reject', 'e.g. Please add a photo and the opening hours.');
    if (reason == null) return;
    try {
      await ADM_REF[kind](id).update({ status: 'rejected', rejectReason: reason, reviewedBy: S.me.uid, reviewedAt: FV.serverTimestamp() });
      const owner = admOwner(kind, id); if (owner) admTell(owner, REJECT_MSG[kind](name, reason));
      logAdmin(kind + '-reject', kind, id, name, reason);
      toast('Rejected');
      if (location.hash.startsWith('#/admin/approvals')) navigate('#/admin/approvals');
    } catch (e) { toast(friendlyError(e), 'error'); }
  },
  'ax-status': async (el) => {
    const { kind, id, v } = el.dataset, name = admLabel(kind, id);
    if (v === 'suspended' && !(await confirmSheet((kind === 'coach' ? 'Pause ' : 'Suspend ') + name + '?', kind === 'vendor' ? 'Their listings are hidden from the shop and map until reinstated.' : kind === 'coach' ? 'They stop showing at their courts until reinstated.' : 'It disappears for members until reinstated.', kind === 'coach' ? 'Pause' : 'Suspend', true))) return;
    try { await ADM_REF[kind](id).update({ status: v, reviewedBy: S.me.uid, reviewedAt: FV.serverTimestamp() }); logAdmin(kind + '-' + v, kind, id, name); toast(v === 'approved' ? 'Reinstated' : kind === 'coach' ? 'Paused' : 'Suspended'); }
    catch (e) { toast(friendlyError(e), 'error'); }
  },
  'ax-court-del': async (el) => {
    const id = el.dataset.id, name = admLabel('court', id);
    if (!(await confirmSheet('Delete ' + name + '?', 'It disappears from the map for everyone. Past matches keep the court name.', 'Delete court', true))) return;
    try { await col('courts').doc(id).delete(); logAdmin('court-delete', 'court', id, name); toast('Court deleted'); navigate('#/admin/courts'); } catch (e) { toast(friendlyError(e), 'error'); }
  },
  // reports
  'ax-rep': async (el) => { const r = AD.reports.find(x => x.id === el.dataset.id); await setReport(el.dataset.id, el.dataset.a); if (r) logAdmin('report-' + el.dataset.a, 'player', r.targetId, pname(r.targetId)); toast('Report dismissed'); },
  'ax-warn': (el) => {
    const r = AD.reports.find(x => x.id === el.dataset.id); if (!r) return;
    const p = playerById(r.targetId) || { name: 'there' };
    const m = openSheet('<h3 class="sheet-title">Send a warning to ' + esc(p.name) + '</h3><p class="sheet-sub">It arrives in their Chats as a message from you. The report is marked as resolved.</p>' +
      '<textarea class="input mt" id="wn-t" rows="5" maxlength="600">' + esc('Hi ' + firstName(p) + ', this is a warning from the RUBIX TENNIS admins. We received a report about ' + (REPORT_TYPE[r.type] || 'your behaviour').toLowerCase() + '. Please follow the community rules. Another report may lead to a ban.') + '</textarea>' +
      '<div class="btn-row mt"><button class="btn btn--ghost" data-close>Cancel</button><button class="btn btn--dark" id="wn-go">Send warning</button></div>');
    $('#wn-go', m.el).onclick = (e) => busy(e.currentTarget, async () => {
      const text = $('#wn-t', m.el).value.trim(); if (!text) return;
      try {
        await admTell(r.targetId, '⚠️ ' + text);
        await col('players').doc(r.targetId).update({ warnings: FV.increment(1), lastWarnedAt: FV.serverTimestamp() }).catch(() => {});
        await setReport(r.id, 'warned');
        logAdmin('warn', 'player', r.targetId, p.name, REPORT_TYPE[r.type] || '');
        m.close(); toast('Warning sent', 'ok');
      } catch (err) { toast(friendlyError(err), 'error'); }
    });
  },
  'ax-ban': (el) => banSheet(el.dataset.uid, el.dataset.report),
  'ax-unban': async (el) => {
    const uid = el.dataset.uid, p = playerById(uid) || { name: 'this player' };
    if (!(await confirmSheet('Unban ' + p.name + '?', 'They can use RUBIX again straight away.', 'Unban'))) return;
    try { await col('players').doc(uid).update({ banned: false, banUntil: null, banReason: '' }); logAdmin('unban', 'player', uid, p.name); toast(p.name + ' is unbanned', 'ok'); } catch (e) { toast(friendlyError(e), 'error'); }
  },
  'ax-post-del': async (el) => {
    if (!(await confirmSheet('Delete this post?', 'It\'s removed for everyone. This can\'t be undone.', 'Delete', true))) return;
    try {
      const post = (AD.posts || []).find(p => p.id === el.dataset.id);
      await col('posts').doc(el.dataset.id).delete();
      if (el.dataset.report) await setReport(el.dataset.report, 'post deleted');
      AD.reports.filter(r => r.refKind === 'post' && r.refId === el.dataset.id && r.status === 'open' && r.id !== el.dataset.report).forEach(r => setReport(r.id, 'post deleted'));
      if (AD.posts) AD.posts = AD.posts.filter(p => p.id !== el.dataset.id);
      logAdmin('post-delete', 'post', el.dataset.id, post ? pname(post.authorId) : '', post ? String(post.text || '').slice(0, 80) : '');
      toast('Post deleted'); if (AD.redraw) AD.redraw();
    } catch (e) { toast(friendlyError(e), 'error'); }
  },
  'ax-posts-reload': () => { AD.posts = null; renderRoute(); },
  'ax-listing-hide': async (el) => {
    const l = listingById(el.dataset.id); if (!l) return;
    try { await col('listings').doc(l.id).update({ status: el.dataset.v, hiddenBy: el.dataset.v === 'hidden' ? S.me.uid : null }); logAdmin('listing-' + el.dataset.v, 'listing', l.id, l.title); toast(el.dataset.v === 'hidden' ? 'Listing hidden' : 'Listing visible again'); } catch (e) { toast(friendlyError(e), 'error'); }
  },
  'ax-listing-del': async (el) => {
    const l = listingById(el.dataset.id);
    if (!(await confirmSheet('Remove this listing?', 'It\'s deleted from the shop for everyone.', 'Remove', true))) return;
    try {
      await col('listings').doc(el.dataset.id).delete();
      if (el.dataset.report) await setReport(el.dataset.report, 'listing removed');
      logAdmin('listing-delete', 'listing', el.dataset.id, l ? l.title : '');
      toast('Listing removed');
    } catch (e) { toast(friendlyError(e), 'error'); }
  },
  // matches
  'ax-match-score': (el) => {
    const m0 = S.matches.find(x => x.id === el.dataset.id); if (!m0) return;
    const a = pname(m0.p1), b = pname(m0.p2);
    const m = openSheet('<h3 class="sheet-title">Set the correct score</h3><p class="sheet-sub">Write each set as ' + esc(firstName({ name: a })) + '’s games first, then ' + esc(firstName({ name: b })) + '’s. The match becomes verified and both ratings update.</p>' +
      '<label class="label">Score (' + esc(a) + ' – ' + esc(b) + ')</label><input class="input" id="ms-s" value="' + esc((m0.sets || []).filter(x => x.a + x.b).map(x => x.a + '-' + x.b).join(' ')) + '" placeholder="e.g. 6-4 3-6 7-5">' +
      '<p class="muted small mt-s" id="ms-w"></p>' +
      '<div class="btn-row mt"><button class="btn btn--ghost" data-close>Cancel</button><button class="btn btn--dark" id="ms-go">Save and verify</button></div>');
    const win = () => { const sets = parseScoreText($('#ms-s', m.el).value); if (!sets) return null; const wa = sets.filter(x => x[0] > x[1]).length, wb = sets.filter(x => x[1] > x[0]).length; return wa === wb ? null : { sets, w: wa > wb ? 0 : 1 }; };
    const paint = () => { const r = win(); $('#ms-w', m.el).textContent = r ? 'Winner: ' + (r.w === 0 ? a : b) : 'Enter a score with a clear winner.'; };
    $('#ms-s', m.el).oninput = paint; paint();
    $('#ms-go', m.el).onclick = (e) => busy(e.currentTarget, async () => {
      const r = win(); if (!r) return toast('Enter a score with a clear winner.', 'error');
      try {
        await col('matches').doc(m0.id).update({ sets: r.sets.map(([x, y]) => ({ a: x, b: y })), winner: r.w, status: 'verified', ptsA: 0, ptsB: 0, tiebreak: false, adminFixedBy: S.me.uid, adminFixedAt: FV.serverTimestamp(), finishedAt: m0.finishedAt || FV.serverTimestamp(), updatedAt: FV.serverTimestamp() });
        logAdmin('match-score', 'match', m0.id, a + ' vs ' + b, r.sets.map(x => x.join('-')).join(' '));
        m.close(); toast('Score saved — ratings updated', 'ok');
      } catch (err) { toast(friendlyError(err), 'error'); }
    });
  },
  'ax-match-verify': async (el) => {
    const m = S.matches.find(x => x.id === el.dataset.id); if (!m) return;
    let w = m.winner;
    if (w == null) { const sets = (m.sets || []).filter(x => x.a + x.b > 0); const wa = sets.filter(x => x.a > x.b).length, wb = sets.filter(x => x.b > x.a).length; w = wa === wb ? null : wa > wb ? 0 : 1; }
    if (w == null) return toast('This score has no clear winner. Use “Set correct score”.', 'error');
    if (!(await confirmSheet('Mark this result as verified?', 'It counts for rankings and both players’ ratings update.', 'Verify'))) return;
    try { await col('matches').doc(m.id).update({ status: 'verified', winner: w, adminFixedBy: S.me.uid, adminFixedAt: FV.serverTimestamp(), finishedAt: m.finishedAt || FV.serverTimestamp(), updatedAt: FV.serverTimestamp() }); logAdmin('match-verify', 'match', m.id, pname(m.p1) + ' vs ' + pname(m.p2)); toast('Match verified', 'ok'); } catch (e) { toast(friendlyError(e), 'error'); }
  },
  'ax-match-void': async (el) => {
    const m = S.matches.find(x => x.id === el.dataset.id); if (!m) return;
    if (!(await confirmSheet('Void this match?', 'It stays in history but doesn’t count for rankings.', 'Void match', true))) return;
    try { await col('matches').doc(m.id).update({ status: 'void', adminFixedBy: S.me.uid, adminFixedAt: FV.serverTimestamp(), updatedAt: FV.serverTimestamp() }); logAdmin('match-void', 'match', m.id, pname(m.p1) + ' vs ' + pname(m.p2)); toast('Match voided'); } catch (e) { toast(friendlyError(e), 'error'); }
  },
  'ax-match-del': async (el) => {
    const m = S.matches.find(x => x.id === el.dataset.id); if (!m) return;
    if (!(await confirmSheet('Delete this match?', 'It’s removed for everyone, and ratings are worked out again without it.', 'Delete', true))) return;
    try { await col('matches').doc(m.id).delete(); logAdmin('match-delete', 'match', m.id, pname(m.p1) + ' vs ' + pname(m.p2)); toast('Match deleted'); navigate('#/admin/matches'); } catch (e) { toast(friendlyError(e), 'error'); }
  },
  // players
  'ax-role-admin': async (el) => {
    const p = playerById(el.dataset.uid); if (!p) return;
    const make = p.role !== 'admin';
    if (!(await confirmSheet(make ? 'Make ' + p.name + ' an admin?' : 'Remove ' + p.name + ' as admin?', make ? 'They can open this console, approve, ban and delete.' : 'They lose access to this console. (The three DUKETENNIS coach emails always stay admins.)', make ? 'Make admin' : 'Remove admin', !make))) return;
    try { await col('players').doc(p.uid).update({ role: make ? 'admin' : 'player' }); if (typeof sbQuiet === 'function') sbQuiet('set-admin', { uid: p.uid, admin: !!make }); logAdmin(make ? 'role-admin' : 'role-player', 'player', p.uid, p.name); toast('Saved', 'ok'); } catch (e) { toast(friendlyError(e), 'error'); }
  },
  'ax-role-national': async (el) => {
    const p = playerById(el.dataset.uid); if (!p) return;
    const add = !p.isNational;
    if (!(await confirmSheet(add ? 'Add ' + p.name + ' to the national team?' : 'Remove ' + p.name + ' from the national team?', add ? 'They go to the end of the national ranking. Reorder it in National team.' : 'The other players keep their order.', add ? 'Add' : 'Remove', !add))) return;
    const nats = Array.from(S.players.values()).filter(x => x.isNational && x.uid !== p.uid).sort((a, b) => (a.rankN || 999) - (b.rankN || 999));
    try {
      const batch = db.batch();
      if (add) batch.update(col('players').doc(p.uid), { isNational: true, rankN: nats.length + 1 });
      else { batch.update(col('players').doc(p.uid), { isNational: false, rankN: null }); nats.forEach((x, i) => { if (x.rankN !== i + 1) batch.update(col('players').doc(x.uid), { rankN: i + 1 }); }); }
      await batch.commit(); AD.nat = null; AD.natDirty = false;
      logAdmin(add ? 'national-add' : 'national-remove', 'player', p.uid, p.name); toast('Saved', 'ok');
    } catch (e) { toast(friendlyError(e), 'error'); }
  },
  // national team
  'ax-nat-move': (el) => { const i = Number(el.dataset.i), j = i + Number(el.dataset.d); if (j < 0 || j >= AD.nat.length) return; [AD.nat[i], AD.nat[j]] = [AD.nat[j], AD.nat[i]]; AD.natDirty = true; renderRoute(); },
  'ax-nat-remove': (el) => { AD.nat.splice(Number(el.dataset.i), 1); AD.natDirty = true; renderRoute(); },
  'ax-nat-reset': () => { AD.nat = null; AD.natDirty = false; renderRoute(); },
  'ax-nat-add': () => {
    const m = openSheet('<h3 class="sheet-title">Add to the national team</h3><div class="search mt-s">' + ico('search') + '<input id="na-q" placeholder="Search players…" autocomplete="off"></div><div class="pick-list" id="na-list"></div>', { wide: true });
    const paint = () => {
      const q = $('#na-q', m.el).value.toLowerCase().trim();
      const list = Array.from(S.players.values()).filter(p => !AD.nat.includes(p.uid) && !banActive(p) && (!q || p.name.toLowerCase().includes(q))).sort((a, b) => ratingOf(b.uid) - ratingOf(a.uid)).slice(0, 30);
      $('#na-list', m.el).innerHTML = list.map(p => '<button type="button" class="pick" data-uid="' + p.uid + '">' + avatarHTML(p, 'xs') + '<span>' + esc(p.name) + ' · ' + ratingOf(p.uid) + ' Elo</span></button>').join('') || '<p class="muted small">No players found.</p>';
    };
    $('#na-q', m.el).oninput = debounce(paint, 150); paint();
    $('#na-list', m.el).onclick = (e) => { const b = e.target.closest('[data-uid]'); if (!b) return; AD.nat.push(b.dataset.uid); AD.natDirty = true; m.close(); renderRoute(); };
  },
  'ax-nat-save': (el) => busy(el, async () => {
    const before = Array.from(S.players.values()).filter(p => p.isNational);
    try {
      const batch = db.batch();
      AD.nat.forEach((uid, i) => batch.update(col('players').doc(uid), { isNational: true, rankN: i + 1 }));
      before.filter(p => !AD.nat.includes(p.uid)).forEach(p => batch.update(col('players').doc(p.uid), { isNational: false, rankN: null }));
      await batch.commit();
      logAdmin('national-save', 'national', '', AD.nat.length + ' players', AD.nat.slice(0, 5).map(pname).join(', '));
      AD.natDirty = false; AD.nat = null; toast('National ranking saved', 'ok'); renderRoute();
    } catch (e) { toast(friendlyError(e), 'error'); }
  }),
  // announcements
  'ax-ann-send': async (el) => {
    const root = $('#view');
    const title = $('#an-title', root).value.trim(), body = $('#an-body', root).value.trim();
    const au = readAudience(root), n = annCount(au);
    if (!title || !body) return toast('Add a title and a message.', 'error');
    if (au.kind === 'community' && !au.id) return toast('Pick a community.', 'error');
    if (au.kind === 'city' && !au.city) return toast('Type a city or area.', 'error');
    if (!(await confirmSheet('Send to ' + annAudienceText(au, n) + '?', '“' + title + '” shows once at the top of the app for each of them.', 'Send announcement'))) return;
    await busy(el, async () => {
      try {
        await col('announcements').add({ title, body, audience: au, count: n, createdBy: S.me.uid, createdAt: FV.serverTimestamp(), expireAt: expireAt() });
        logAdmin('announce', 'announcement', '', title, annAudienceText(au, n));
        $('#an-title', root).value = ''; $('#an-body', root).value = ''; toast('Announcement sent', 'ok'); renderRoute();
      } catch (e) { toast(friendlyError(e), 'error'); }
    });
  },
  'ax-ann-del': async (el) => {
    const a = AD.ann.find(x => x.id === el.dataset.id);
    if (!(await confirmSheet('Delete this announcement?', 'Players who haven’t seen it yet won’t see it.', 'Delete', true))) return;
    try { await col('announcements').doc(el.dataset.id).delete(); logAdmin('ann-delete', 'announcement', el.dataset.id, a ? a.title : ''); toast('Deleted'); } catch (e) { toast(friendlyError(e), 'error'); }
  },
  // clean-up preview
  'ax-cleanup-check': async () => {
    AD.cleanupCount = 'busy'; renderRoute();
    const cutoff = firebase.firestore.Timestamp.fromMillis(nowMs() - RETAIN_MS);
    try {
      const posts = await col('posts').where('createdAt', '<', cutoff).get();
      const chats = await col('chats').get();
      let oldChats = 0, msgs = 0;
      for (const c of chats.docs) {
        const old = toMs(c.data().updatedAt) && toMs(c.data().updatedAt) < cutoff.toMillis();
        if (old) oldChats++;
        else msgs += (await c.ref.collection('messages').where('createdAt', '<', cutoff).get()).size;
      }
      AD.cleanupCount = { posts: posts.size, chats: oldChats, msgs };
    } catch (e) { AD.cleanupCount = null; toast(friendlyError(e), 'error'); }
    renderRoute();
  }
});
document.addEventListener('input', (e) => {
  const k = e.target.dataset && e.target.dataset.q;
  if (!k || !location.hash.startsWith('#/admin')) return;
  AD.q[k] = e.target.value;
  clearTimeout(AD._qt); AD._qt = setTimeout(() => (AD.draw ? AD.draw() : renderRoute()), 220);
});
document.addEventListener('change', (e) => {
  if (e.target.dataset && e.target.dataset.sort && location.hash.startsWith('#/admin')) { AD.sort = e.target.value; renderRoute(); }
});

/* ============================================================
   FEATURES (v8) — RUBIX RALLY switch and "must update" version
   ============================================================ */
ADM_VIEWS.features = () => {
  const open = typeof rallyOpenToAll === 'function' && rallyOpenToAll();
  const by = FEAT.rally.by ? playerById(FEAT.rally.by) : null;
  const body = '<div class="adm-cols">' +
    '<div class="adm-card"><div class="adm-card__h"><h3>' + ico('gamepad') + ' RUBIX RALLY</h3>' + (open ? '<span class="atag atag--lime">Open to everyone · <span class="rally-left">' + rallyLeftText() + '</span></span>' : atag('Admins only', 'grey')) + '</div>' +
      '<p class="muted small">The 3D tennis game with phone rackets, phone matches and the TV party. Hidden from players unless you open it. Admins can always play, including against the bots.</p>' +
      '<div class="adm-feat">' +
        '<button class="abtn abtn--lime" data-act="ax-rally" data-min="5">' + ico('bolt') + ' Open to everyone for 5 minutes</button>' +
        '<button class="abtn abtn--outline" data-act="ax-rally" data-min="15">15 minutes</button>' +
        '<button class="abtn abtn--outline" data-act="ax-rally" data-min="60">1 hour</button>' +
        (open ? '<button class="abtn abtn--outline-red" data-act="ax-rally" data-min="0">' + ico('close') + ' Close now</button>' : '') + '</div>' +
      '<p class="muted small mt">When the time runs out, RALLY closes by itself. Matches already being played finish first; no new matches can start.' + (by ? ' Last opened by ' + esc(uname(by)) + (FEAT.rally.at ? ' ' + timeAgo(FEAT.rally.at) : '') + '.' : '') + '</p>' +
      '<div class="adm-feat mt"><button class="abtn abtn--outline" data-act="rally-open">' + ico('gamepad') + ' Play RALLY now</button><a class="abtn abtn--outline" href="rally/controller.html" target="_blank" rel="noopener">Phone racket page</a><a class="abtn abtn--outline" href="setup.html" target="_blank" rel="noopener">Supabase setup</a></div></div>' +
    '<div class="adm-card"><div class="adm-card__h"><h3>' + ico('download') + ' App updates</h3>' + atag('This app: v' + APP_VERSION, 'mint') + '</div>' +
      '<p class="muted small">Updates normally switch over by themselves when a player leaves the app and comes back. For an urgent fix, set a "must update" version: anyone older updates at their next screen change (their drafts are saved first).</p>' +
      '<label class="adm-lbl">Must update to at least</label><div class="adm-feat"><input class="ainput" id="ax-minv" placeholder="e.g. ' + APP_VERSION + '" value="' + esc(FEAT.app.minVersion || '') + '"><button class="abtn abtn--dark" data-act="ax-minv">Save</button></div></div>' +
  '</div>';
  return { title: 'Features', body };
};
Object.assign(ACT, {
  'ax-rally': (el) => busy(el, async () => {
    const min = Number(el.dataset.min);
    // the end time is worked out from Firebase's own clock, so a wrong clock on the admin's phone can't stretch it
    await col('settings').doc('features').set({ rally: { openedAt: FV.serverTimestamp(), minutes: min, openUntil: min ? realNow() + min * 60000 : 0, by: S.me.uid, at: FV.serverTimestamp() } }, { merge: true });
    logAdmin(min ? 'rally-open' : 'rally-close', 'feature', 'rally', 'RUBIX RALLY', min ? min + ' minutes' : 'closed');
    toast(min ? 'RUBIX RALLY is open to everyone for ' + min + ' minutes' : 'RUBIX RALLY closed', 'ok');
  }),
  'ax-minv': (el) => busy(el, async () => {
    const v = ($('#ax-minv') || {}).value.trim();
    if (v && !/^\d+\.\d+\.\d+$/.test(v)) return toast('Use a version like 8.0.1', 'error');
    await col('settings').doc('features').set({ app: { minVersion: v } }, { merge: true });
    logAdmin('min-version', 'feature', 'app', 'App version', v || 'none');
    toast(v ? 'Everyone older than v' + v + ' will update' : 'Cleared', 'ok');
  })
});

/* ============================================================
   SPORT CHOICE (v8.1) — pick the sport to run; "All sports" shows everything together
   ============================================================ */
function admSportName() { return S.sport === 'all' ? 'RUBIX · All sports' : SP().brand; }
function admSportSwitchHTML() { return '<button type="button" class="adm-sportbtn" data-act="adm-sport">' + ico('refresh') + '<span>Switch sport</span></button>'; }
function admWaitingFor(s) {
  const is = (d) => s === 'all' || sportOf(d) === s, cs = (c) => s === 'all' || courtSportsOf(c).includes(s);
  const courts = S.raw.courts.filter(c => c.status === 'pending' && cs(c)).length;
  const coaches = Array.from(S.raw.coaches.values()).filter(c => c.status === 'pending' && cs(c)).length;
  const comms = S.raw.communities.filter(c => c.status === 'pending' && is(c)).length;
  const hit = S.raw.hitters.filter(h => is(h) && h.adminStatus === 'pending' && h.coachStatus !== 'pending' && h.coachStatus !== 'declined').length;
  const live = S.raw.matches.filter(m => is(m) && m.status === 'live').length;
  const disputed = S.raw.matches.filter(m => is(m) && m.status === 'disputed').length;
  const players = Array.from(S.raw.players.values()).filter(p => s === 'all' || playsSport(p, s)).length;
  return { waiting: courts + coaches + comms + hit, disputed, live, players };
}
function mountAdminSportPick(el) {
  const paint = () => {
    const card = (s, title, sub, svg) => { const w = admWaitingFor(s); return '<button type="button" class="asp-card asp-card--' + s + '" data-s="' + s + '"><span class="asp-card__court">' + svg + '</span>' +
      '<span class="grow"><b>' + esc(title) + '</b><small>' + esc(sub) + '</small><span class="asp-card__stats"><i class="' + (w.waiting ? 'is-hot' : '') + '">' + w.waiting + ' waiting</i>' + (w.disputed ? '<i class="is-red">' + w.disputed + ' disputed</i>' : '') + '<i>' + w.live + ' live</i><i>' + w.players + ' players</i></span></span>' + ico('chev') + '</button>'; };
    el.innerHTML = '<div class="asp-page"><div class="asp-head"><img src="logo.png" alt=""><div><small>RUBIX ADMIN</small><h1>Which sport are you running?</h1></div></div>' +
      '<div class="asp-cards">' + SPORT_IDS.map(s => card(s, SPORTS[s].brand, 'Approvals, players, courts, matches and communities for ' + SPORTS[s].name.toLowerCase(), sportCourtSVG(s))).join('') +
      card('all', 'All sports', 'Everything together: players, reports, announcements, the shop and settings', '<svg viewBox="0 0 120 200" aria-hidden="true"><rect x="4" y="4" width="112" height="192" rx="6" fill="#0B3D2E"/><circle cx="60" cy="70" r="22" fill="#C7F464"/><circle cx="40" cy="130" r="16" fill="#3B82C4"/><circle cx="82" cy="138" r="18" fill="#1D5FA8"/></svg>') + '</div>' +
      '<button class="btn btn--ghost btn--block mt" data-act="nav" data-to="#/discover">' + ico('arrowLeft') + ' Back to the app</button></div>';
  };
  paint();
  const off = onData(k => { if (['courts', 'coaches', 'communities', 'hitters', 'matches', 'players'].includes(k)) paint(); });
  const h = (e) => { const b = e.target.closest('.asp-card'); if (!b) return; AD.sportChosen = true; AD.prevSport = AD.prevSport || S.sport; setSport(b.dataset.s); renderRoute(); };
  el.addEventListener('click', h);
  return () => { off(); el.removeEventListener('click', h); };
}
ACT['adm-sport'] = () => { AD.sportChosen = false; renderRoute(); };
// leaving the admin console from "All sports" puts the app back on the player's own sport
window.addEventListener('hashchange', () => {
  if (!/^#\/admin/.test(location.hash) && S.sport === 'all') { let s = 'tennis'; try { s = localStorage.getItem('rubix-sport') || 'tennis'; } catch (e) {} setSport(s); AD.sportChosen = false; }
});

/* v8.3: a player says a court's info is wrong */
function courtReportDetail(r) {
  const c = courtById(r.targetId) || (S.raw.courts || []).find(x => x.id === r.targetId) || {};
  return personCard(r.reporterId, 'Reported by') +
    '<div class="adm-note adm-note--grey"><span>' + esc((r.issues || []).join(' · ') || 'Wrong info') + '</span>' + (r.text ? '“' + esc(r.text) + '”' : '<i>No details.</i>') + '</div>' +
    factGrid([['Court', c.name || String(r.context || '').replace(/^Court:\s*/, '') || '—'], ['Address', c.address || '—'], ['Sport', (SPORTS[r.sport] || {}).name || 'Tennis'], ['Manager', c.managerId ? pname(c.managerId) : 'None']]) +
    (r.status === 'open'
      ? '<div class="adm-dactions adm-dactions--wrap"><button class="abtn abtn--outline" ' + nav('#/court/' + r.targetId + '/manage') + '>' + ico('edit') + ' Edit court</button>' +
        '<button class="abtn abtn--lime" data-act="ax-rep" data-a="fixed" data-id="' + r.id + '">' + ico('check') + ' Mark fixed</button>' +
        '<button class="abtn abtn--outline" data-act="ax-rep" data-a="dismissed" data-id="' + r.id + '">Dismiss</button></div>'
      : '<div class="adm-resolved">' + ico('check') + '<span>Resolved: <b>' + esc(r.action || 'resolved') + '</b>' + (r.resolvedBy ? ' by ' + esc(pname(r.resolvedBy)) : '') + '</span></div>');
}

ACT['ax-strip-admins'] = async (el) => {
  if (!S.isAdmin) return;
  const list = Array.from(S.players.values()).filter(p => p.role === 'admin' && p.uid !== S.me.uid);
  if (!list.length) return;
  if (!(await confirmSheet('Remove admin from ' + list.length + '?', list.map(p => '• ' + p.name).join('\n'), 'Remove'))) return;
  let ok = 0;
  for (const p of list) { try { await col('players').doc(p.uid).update({ role: 'player' }); if (typeof sbQuiet === 'function') sbQuiet('set-admin', { uid: p.uid, admin: false }); ok++; } catch (e) {} }
  logAdmin('role-player', 'player', '', ok + ' players');
  toast('Admin removed from ' + ok, 'ok'); if (typeof renderRoute === 'function') renderRoute();
};
