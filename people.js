/* ============================================================
   RUBIX TENNIS — people.js (v8)
   Usernames: unique @username shown first, the real (Google) name
   always shown underneath. Username can change once every 30 days;
   the old one is reserved for 30 days and shown as "previously @…".
   Find players by @username, real name, old username or RUBIX ID.
   ============================================================ */
const HANDLE_DAYS = 30;
const HANDLE_MS = HANDLE_DAYS * 86400000;
const HANDLE_RESERVED = ['admin', 'admins', 'rubix', 'rubixtennis', 'rubix_tennis', 'support', 'help', 'official', 'duketennis', 'moderator', 'staff', 'coach', 'null', 'undefined', 'everyone', 'here'];

function cleanHandle(v) { return String(v || '').trim().replace(/^@+/, '').toLowerCase(); }
function handleProblem(h) {
  if (!h) return 'Choose a username.';
  if (h.length < 3) return 'At least 3 characters.';
  if (h.length > 20) return 'At most 20 characters.';
  if (!/^[a-z0-9][a-z0-9_.]*$/.test(h)) return 'Use letters, numbers, _ and . only, starting with a letter or number.';
  if (/[._]{2}/.test(h) || /[._]$/.test(h)) return 'No double dots or underscores, and no dot or underscore at the end.';
  if (HANDLE_RESERVED.includes(h)) return 'That username is reserved.';
  return '';
}
/* the @username and the real name together — use this anywhere a player is named */
function uname(p) { return p && p.handle ? '@' + p.handle : ((p && p.name) || 'Player'); }
function nameHTML(p, opts) {
  opts = opts || {};
  if (!p) return '<span class="nm"><b>Player</b></span>';
  const prev = p.prevHandle && toMs(p.prevHandleUntil) > nowMs() ? '<em class="nm__prev">previously @' + esc(p.prevHandle) + '</em>' : '';
  if (!p.handle) return '<span class="nm"><b>' + esc(p.name || 'Player') + '</b>' + (opts.extra ? '<small>' + opts.extra + '</small>' : '') + '</span>';
  return '<span class="nm"><b>@' + esc(p.handle) + '</b><small>' + esc(p.name || '') + (opts.extra ? ' · ' + opts.extra : '') + '</small>' + (opts.prev ? prev : '') + '</span>';
}
function playerByHandle(h) { h = cleanHandle(h); return Array.from(((S.raw && S.raw.players && S.raw.players.size) ? S.raw.players : S.players).values()).find(p => p.handle === h) || null; }

async function handleTaken(h) {
  const s = await db.collection('rubix_handles').doc(h).get().catch(() => null);
  if (!s || !s.exists) return false;
  const d = s.data();
  if (d.uid === S.user.uid) return false;
  if (d.releasedAt && toMs(d.releasedAt) + HANDLE_MS < nowMs()) return false; // a released name is free again after 30 days
  return true;
}
function handleSuggestions(name) {
  const parts = String(name || 'player').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, '').split(/\s+/).filter(Boolean);
  const first = (parts[0] || 'player').slice(0, 12), last = (parts[1] || '').slice(0, 8);
  const city = String((S.me && S.me.city) || '').toLowerCase().replace(/[^a-z]/g, '').slice(0, 8);
  const n = String(Math.floor(Math.random() * 900) + 100);
  return Array.from(new Set([first + n, last ? first + '_' + last : first + '_tennis', city ? first + '_' + city : first + '_rubix', first + '_tennis'])).filter(h => !handleProblem(h)).slice(0, 3);
}
/* claim a username (first time or a monthly change) in one batch, so two people can't take the same one */
async function claimHandle(h) {
  const uid = S.user.uid, old = S.me && S.me.handle;
  if (old === h) return;
  if (old && toMs(S.me.handleChangedAt) + HANDLE_MS > nowMs()) throw new Error('You can change your username again on ' + dateShort(toMs(S.me.handleChangedAt) + HANDLE_MS) + '.');
  if (await handleTaken(h)) throw new Error('@' + h + ' is taken. Try another.');
  const b = db.batch();
  b.set(db.collection('rubix_handles').doc(h), { uid, createdAt: FV.serverTimestamp(), releasedAt: null });
  const upd = { handle: h, handleChangedAt: FV.serverTimestamp(), updatedAt: FV.serverTimestamp() };
  if (old) {
    b.set(db.collection('rubix_handles').doc(old), { uid, releasedAt: FV.serverTimestamp() }, { merge: true });
    upd.prevHandle = old; upd.prevHandleUntil = firebase.firestore.Timestamp.fromMillis(nowMs() + HANDLE_MS);
  }
  b.update(col('players').doc(uid), upd);
  await b.commit();
  S.me = Object.assign({}, S.me, { handle: h, handleChangedAt: firebase.firestore.Timestamp.now() }, old ? { prevHandle: old, prevHandleUntil: upd.prevHandleUntil } : {});
}

/* ---------- username picker (sign-up step 2, and for older accounts on their next visit) ---------- */
function handlePickerHTML(mode) {
  const me = S.me || {};
  const sug = handleSuggestions(me.name);
  const change = mode === 'change';
  const nextOk = !me.handleChangedAt || toMs(me.handleChangedAt) + HANDLE_MS <= nowMs();
  const nextDate = me.handleChangedAt ? dateShort(toMs(me.handleChangedAt) + HANDLE_MS) : '';
  return '<div class="x8 x8-page x8-narrow">' +
    '<header class="x8-top">' + (change ? '<button class="x8-iconbtn" data-act="nav" data-to="#/me" aria-label="Back">' + ico('arrowLeft') + '</button><h1>Change username</h1>' : '<span class="x8-pill">RUBIX · Step 2 of 2</span>') + '</header>' +
    (change ? '<section class="x8-card x8-row"><div class="grow"><small class="x8-lbl">Current username</small><div class="x8-h2">@' + esc(me.handle || '') + '</div><div class="muted">' + esc(me.name || '') + '</div></div><span class="x8-pill">' + memberNo(me.uid || S.user.uid) + '</span></section>' :
      '<section class="x8-card"><h1 class="x8-h1">Choose your username</h1><p class="muted">Players find you by your @username. Your real name (<b>' + esc(me.name || '') + '</b>) always shows right underneath, so people can still recognise you.</p></section>') +
    '<section class="x8-card stack">' +
      '<label class="x8-lbl" for="hd-in">' + (change ? 'New username' : 'Username') + '</label>' +
      '<div class="x8-at"><span>@</span><input id="hd-in" class="x8-input" maxlength="20" autocomplete="off" autocapitalize="none" spellcheck="false" value="' + esc(change ? '' : (sug[0] || '')) + '"' + (change && !nextOk ? ' disabled' : '') + '></div>' +
      '<div id="hd-msg" class="x8-check"></div>' +
      (change ? '' : '<div><small class="x8-lbl">Suggestions</small><div class="x8-chips">' + sug.map(s => '<button type="button" class="x8-chip" data-act="hd-pick" data-v="' + esc(s) + '">@' + esc(s) + '</button>').join('') + '</div></div>') +
      '<div class="x8-note">' + ico('clock') + '<div>' + (change ? (nextOk ? 'You can change it once every ' + HANDLE_DAYS + ' days. “Previously @' + esc(me.handle || '') + '” shows on your profile for ' + HANDLE_DAYS + ' days.' : 'You can change it again on <b>' + esc(nextDate) + '</b>.') : 'You can change it later, once every ' + HANDLE_DAYS + ' days.') + '</div></div>' +
      '<button class="x8-btn x8-btn--lime x8-btn--block" id="hd-save"' + (change && !nextOk ? ' disabled' : '') + '>' + (change ? 'Save new username' : 'Continue to RUBIX') + '</button>' +
    '</section></div>';
}
function mountHandlePicker(el, mode) {
  el.innerHTML = handlePickerHTML(mode);
  const inp = $('#hd-in', el), msg = $('#hd-msg', el), save = $('#hd-save', el);
  let ok = false, seq = 0;
  const check = debounce(async () => {
    const h = cleanHandle(inp.value), my = ++seq;
    const bad = handleProblem(h);
    if (bad) { ok = false; msg.className = 'x8-check is-bad'; msg.innerHTML = ico('close') + '<span>' + esc(bad) + '</span>'; return; }
    if (S.me && h === S.me.handle) { ok = false; msg.className = 'x8-check'; msg.textContent = 'That is your username now.'; return; }
    msg.className = 'x8-check'; msg.innerHTML = '<span class="spin"></span><span>Checking @' + esc(h) + '…</span>';
    const taken = await handleTaken(h);
    if (my !== seq) return;
    ok = !taken;
    msg.className = 'x8-check ' + (taken ? 'is-bad' : 'is-ok');
    msg.innerHTML = ico(taken ? 'close' : 'check') + '<span>@' + esc(h) + (taken ? ' is taken' : ' is available') + '</span>';
  }, 350);
  if (inp && !inp.disabled) { inp.addEventListener('input', () => { inp.value = inp.value.replace(/\s/g, '').toLowerCase(); check(); }); check(); }
  el.addEventListener('click', e => { const b = e.target.closest('[data-act="hd-pick"]'); if (b) { e.stopPropagation(); inp.value = b.dataset.v; check(); } }, true);
  save && save.addEventListener('click', () => busy(save, async () => {
    const h = cleanHandle(inp.value);
    const bad = handleProblem(h);
    if (bad) return toast(bad, 'error');
    try {
      await claimHandle(h);
      toast(mode === 'change' ? 'Username changed to @' + h : 'Welcome, @' + h + ' 🎾', 'ok');
      if (mode === 'change') navigate('#/me'); else renderRoute();
    } catch (err) { toast(err.message && !err.code ? err.message : friendlyError(err), 'error'); check(); }
  }));
}

/* ---------- find players ---------- */
const FIND = { q: '' };
function mountFindPlayers(el) {
  el.innerHTML = '<div class="x8 x8-page">' +
    '<header class="x8-top"><button class="x8-iconbtn" data-act="back" aria-label="Back">' + ico('arrowLeft') + '</button><h1>Find players</h1></header>' +
    '<label class="x8-search">' + ico('search') + '<input id="fp-q" type="search" placeholder="Search @username, name or RUBIX ID…" autocomplete="off" value="' + esc(FIND.q) + '"></label>' +
    '<div id="fp-list" class="x8-list mt"></div></div>';
  const paint = () => {
    const q = FIND.q.trim().toLowerCase().replace(/^@/, '');
    const all = Array.from(S.players.values()).filter(p => p.uid !== S.me.uid && !banActive(p) && !isBlocked(p.uid));
    let list = !q ? all.sort((a, b) => (distanceTo(a.uid) ?? 999) - (distanceTo(b.uid) ?? 999)).slice(0, 30) :
      all.filter(p => [p.handle, p.name, p.prevHandle, memberNo(p.uid), memberNo(p.uid).replace(/-/g, '')].some(x => String(x || '').toLowerCase().includes(q.replace(/^rbx/, 'rbx'))))
        .sort((a, b) => ((b.handle || '').startsWith(q) ? 1 : 0) - ((a.handle || '').startsWith(q) ? 1 : 0)).slice(0, 60);
    $('#fp-list', el).innerHTML = list.length ? list.map(p => '<button class="x8-item" data-act="nav" data-to="#/player/' + p.uid + '">' + avatarHTML(p, 'md') +
      '<span class="grow">' + nameHTML(p, { prev: true }) + '<small class="x8-sub">' + esc([p.city, lvlTag() + ' ' + (p.level || '—')].filter(Boolean).join(' · ')) + '</small></span><span class="x8-pill x8-pill--soft">' + memberNo(p.uid) + '</span></button>').join('')
      : '<div class="x8-empty">' + ico('search', 'ico--lg') + '<b>No players found</b><span>Try their @username, real name or RUBIX ID.</span></div>';
  };
  const inp = $('#fp-q', el);
  inp.addEventListener('input', () => { FIND.q = inp.value; paint(); });
  paint();
  if (matchMedia('(pointer: fine)').matches) inp.focus();
  return onData(k => { if (k === 'players' || k === 'presence') paint(); });
}
