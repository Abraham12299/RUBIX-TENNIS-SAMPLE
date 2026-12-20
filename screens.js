/* ============================================================
   RUBIX TENNIS — screens.js
   Live matches · chat · rankings · feed · profiles · courts · admin
   ============================================================ */

function pageHead(title, opts) {
  opts = opts || {};
  return '<div class="page-head">' +
    (opts.back ? '<button class="icon-btn" data-act="back" aria-label="Back">' + ico('back') + '</button>' : '') +
    '<h1 class="page-head__t">' + esc(title) + '</h1><div class="grow"></div>' + (opts.right || '') + '</div>';
}
function emptyCard(icon, title, sub, btn) {
  return '<div class="empty-card">' + ico(icon, 'ico--lg') + '<b>' + esc(title) + '</b>' + (sub ? '<span>' + esc(sub) + '</span>' : '') + (btn || '') + '</div>';
}

/* ============================================================
   LIVE MATCHES
   ============================================================ */
function scoreboardHTML(m, opts) {
  opts = opts || {};
  const s = scoreFromDoc(m);
  const players = [playerById(m.p1) || { uid: m.p1, name: m.p1Name }, playerById(m.p2) || { uid: m.p2, name: m.p2Name }];
  const live = m.status === 'live';
  const status = live ? '<span class="live-tag">LIVE</span>' :
    m.status === 'awaiting_confirm' ? '<span class="badge badge--amber">Awaiting confirmation</span>' :
    m.status === 'verified' ? '<span class="badge badge--green">Verified</span>' :
    m.status === 'disputed' ? '<span class="badge badge--red">Disputed</span>' : '<span class="badge">' + esc(m.status) + '</span>';
  const row = (i) => '<div class="sb__row ' + (s.winner === i && !live ? 'is-win' : '') + '">' +
    avatarHTML(players[i], opts.big ? 'sm' : 'xs') +
    '<div class="sb__name">' + esc(opts.big ? players[i].name : firstName(players[i])) + (live && s.server === i ? '<span class="serve" title="Serving"></span>' : '') + (!live && s.winner === i ? ' ' + ico('check', 'ico--xs') : '') + '</div>' +
    s.sets.map((x, si) => '<div class="sb__set ' + (live && si === s.sets.length - 1 ? 'is-cur' : '') + '">' + x[i] + '</div>').join('') +
    (live ? '<div class="sb__pts">' + pointLabel(s, i) + '</div>' : '') + '</div>';
  return '<div class="sb ' + (opts.big ? 'sb--big' : '') + '"' + (opts.link ? ' data-act="nav" data-to="#/match/' + m.id + '"' : '') + '>' +
    '<div class="sb__head">' + status + '<span>' + esc(m.courtName || 'Friendly') + ' · Best of ' + s.bestOf + (s.tb && live ? ' · Tie-break' : '') + '</span></div>' +
    row(0) + row(1) +
    (live && !s.tb && s.pts[0] >= 3 && s.pts[0] === s.pts[1] ? '<div class="sb__deuce">DEUCE</div>' : '') +
    '<div class="sb__foot">' + (live ? 'Updated ' + timeAgo(m.updatedAt) : dateShort(m.finishedAt || m.createdAt)) + '</div>' +
  '</div>';
}

function mountLive(el) {
  const draw = () => {
    const me = S.me.uid;
    const confirm = pendingConfirmations();
    const myLive = S.matches.filter(m => m.status === 'live' && (m.p1 === me || m.p2 === me));
    const live = watchableLive().filter(m => m.p1 !== me && m.p2 !== me);
    const recent = S.matches.filter(m => m.status === 'verified').sort((a, b) => toMs(b.finishedAt) - toMs(a.finishedAt)).slice(0, 18);
    const waiting = S.matches.filter(m => m.status === 'awaiting_confirm' && m.reportedBy === me);
    const toReview = typeof pendingReviews === 'function' ? pendingReviews().filter(x => !(x.kind === 'match' && confirm.some(c => c.id === x.id))) : [];
    el.innerHTML = '<div class="page">' +
      pageHead('Live', { right: '<button class="btn btn--dark btn--sm" data-act="start-match">' + ico('plus') + ' Score a match</button>' }) +
      reviewCardsHTML(toReview) +
      (confirm.length ? '<div class="sec">Confirm your results <small>' + confirm.length + '</small></div><div class="grid-cards">' +
        confirm.map(m => '<div class="card card--pad">' + scoreboardHTML(m, { link: true }) +
          '<div class="btn-row mt-s"><button class="btn btn--ghost" data-act="match-dispute" data-id="' + m.id + '">Dispute</button><button class="btn btn--primary" data-act="match-confirm" data-id="' + m.id + '">Confirm result</button></div></div>').join('') + '</div>' : '') +
      (myLive.length ? '<div class="sec">Your live match</div><div class="grid-cards">' + myLive.map(m => scoreboardHTML(m, { link: true })).join('') + '</div>' : '') +
      '<div class="sec">Live now <small>' + live.length + '</small></div>' +
      '<p class="muted small" style="margin:-4px 0 10px">You can follow national-team players and anyone you\'ve played against.</p>' +
      (live.length ? '<div class="grid-cards">' + live.map(m => scoreboardHTML(m, { link: true })).join('') + '</div>' : emptyCard('live', 'No matches live for you right now', 'Live matches of national players and people you\'ve played with show up here.')) +
      (waiting.length ? '<div class="sec">Waiting for opponent <small>' + waiting.length + '</small></div><div class="grid-cards">' + waiting.map(m => scoreboardHTML(m, { link: true })).join('') + '</div>' : '') +
      '<div class="sec">Recent results</div>' +
      (recent.length ? '<div class="grid-cards">' + recent.map(m => scoreboardHTML(m, { link: true })).join('') + '</div>' : emptyCard('trophy', 'No verified results yet', 'Results count for rankings once both players confirm.')) +
    '</div>';
  };
  draw();
  return onData(k => { if (['matches', 'players', 'tick', 'reviews', 'meetups'].includes(k)) draw(); });
}

function mountMatch(el, params) {
  const draw = () => {
    const m = S.matches.find(x => x.id === params.id);
    if (!m) { el.innerHTML = '<div class="page">' + pageHead('Match', { back: true }) + emptyCard('live', 'Match not found', 'It may have been deleted.') + '</div>'; return; }
    const me = S.me.uid, mine = m.p1 === me || m.p2 === me;
    if (m.status === 'live' && !canWatchMatch(m)) { el.innerHTML = '<div class="page page--narrow">' + pageHead('Match', { back: true }) + emptyCard('lock', 'This live match is private', 'You can watch live matches of national-team players and of people you\'ve played with.') + '</div>'; return; }
    const s = scoreFromDoc(m);
    const names = [firstName(playerById(m.p1) || { name: m.p1Name }), firstName(playerById(m.p2) || { name: m.p2Name })];
    const d = S.ratings.delta.get(m.id);
    let controls = '';
    if (m.status === 'live' && mine) {
      controls = '<div class="point-btns"><button class="btn btn--primary btn--xl" data-act="match-point" data-id="' + m.id + '" data-p="0">Point<br><b>' + esc(names[0]) + '</b></button>' +
        '<button class="btn btn--primary btn--xl" data-act="match-point" data-id="' + m.id + '" data-p="1">Point<br><b>' + esc(names[1]) + '</b></button></div>' +
        '<div class="btn-row mt-s"><button class="btn btn--ghost" data-act="match-undo" data-id="' + m.id + '"' + ((m.undo || []).length ? '' : ' disabled') + '>' + ico('undo') + ' Undo</button>' +
        '<button class="btn btn--ghost" data-act="match-server" data-id="' + m.id + '">Switch server</button>' +
        '<button class="btn btn--ghost" data-act="match-end" data-id="' + m.id + '">End match</button></div>';
    } else if (m.status === 'live') {
      controls = '<div class="watching"><span class="pulse-dot"></span>Watching live · updates automatically</div>';
    } else if (m.status === 'awaiting_confirm') {
      controls = mine && m.reportedBy !== me
        ? '<div class="notice">Your opponent submitted this result. Confirm it to update both players\' ratings.</div><div class="btn-row"><button class="btn btn--ghost" data-act="match-dispute" data-id="' + m.id + '">Dispute</button><button class="btn btn--primary" data-act="match-confirm" data-id="' + m.id + '">Confirm result</button></div>'
        : '<div class="notice">Waiting for ' + esc(m.reportedBy === m.p1 ? names[1] : names[0]) + ' to confirm. Ratings update once confirmed.</div>' +
          (mine ? '<button class="btn btn--ghost btn--block" data-act="match-withdraw" data-id="' + m.id + '">Withdraw result</button>' : '');
    } else if (m.status === 'verified' && d) {
      controls = '<div class="rating-change">' + [m.p1, m.p2].map((u, i) => '<div><span>' + esc(names[i]) + '</span><b class="' + (d[u] >= 0 ? 'up' : 'down') + '">' + (d[u] >= 0 ? '+' : '') + d[u] + '</b></div>').join('') + '</div>';
    } else if (m.status === 'disputed') {
      controls = '<div class="notice notice--red">This result was disputed and does not count. Talk it over in chat and log the correct score.</div>';
    }
    if (mine && ['verified', 'awaiting_confirm', 'disputed'].includes(m.status)) {
      const rv = S.myReviews.get(m.id), opp = m.p1 === me ? m.p2 : m.p1;
      controls += '<button class="btn btn--ghost btn--block mt-s" data-act="review-open" data-kind="match" data-id="' + m.id + '" data-other="' + opp + '">' + ico('star') + ' ' + (rv ? 'Your review: ' + rv.stars + '★ · edit' : 'Rate ' + esc(names[m.p1 === me ? 1 : 0])) + '</button>';
    }
    el.innerHTML = '<div class="page page--narrow">' +
      pageHead('Match', { back: true, right: '<button class="icon-btn" data-act="share-match" data-id="' + m.id + '" aria-label="Share">' + ico('share') + '</button>' }) +
      scoreboardHTML(m, { big: true }) + controls +
      '<div class="sec">Players</div><div class="card">' +
        [m.p1, m.p2].map(u => { const p = playerById(u) || { uid: u, name: u === m.p1 ? m.p1Name : m.p2Name }; return '<div class="row" data-act="nav" data-to="#/player/' + u + '">' + avatarHTML(p, 'sm') + '<div class="row__main"><div class="row__t">' + esc(p.name) + '<span class="lvl">' + esc(p.level || '') + '</span></div><div class="row__s">Rating ' + ratingOf(u) + ' · ' + statsOf(u).wins + '-' + statsOf(u).losses + '</div></div>' + ico('chev', 'muted') + '</div>'; }).join('') +
      '</div>' +
      (S.isAdmin ? '<button class="btn btn--danger btn--block mt" data-act="match-delete" data-id="' + m.id + '">Delete match (admin)</button>' : '') +
    '</div>';
  };
  draw();
  return onData(k => { if (k === 'matches' || k === 'players' || k === 'tick' || k === 'reviews') draw(); });
}

function reviewAfter(matchId) {
  const m = S.matches.find(x => x.id === matchId);
  if (m && !S.myReviews.get(matchId)) setTimeout(() => openReview({ kind: 'match', id: matchId, other: m.p1 === S.me.uid ? m.p2 : m.p1 }), 500);
}
async function matchTx(id, mutate) {
  const ref = col('matches').doc(id);
  let out = null;
  await db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new Error('Match no longer exists.');
    const data = snap.data();
    if (data.status !== 'live') throw new Error('Match is no longer live.');
    const before = scoreFromDoc(data);
    const after = mutate(before, data);
    if (!after) return;
    const patch = { ...scoreToDoc(after), undo: (data.undo || []).concat(JSON.stringify(scoreToDoc(before))).slice(-40), updatedAt: FV.serverTimestamp() };
    if (after.finished) Object.assign(patch, { status: 'awaiting_confirm', reportedBy: S.me.uid, finishedAt: FV.serverTimestamp() });
    tx.update(ref, patch);
    out = { before, after, data };
  });
  return out;
}

function openStartMatch(opts) {
  opts = opts || {};
  const recentIds = S.chats.map(c => (c.participants || []).find(p => p !== S.me.uid)).filter(Boolean);
  const players = Array.from(S.players.values()).filter(p => p.uid !== S.me.uid && !p.banned)
    .sort((a, b) => (recentIds.indexOf(a.uid) + 1 || 999) - (recentIds.indexOf(b.uid) + 1 || 999) || a.name.localeCompare(b.name));
  const st = { mode: 'live', opp: opts.opp || '', bestOf: 3, server: 0, court: opts.court || '' };
  const courts = allCourts();
  const m = openSheet(
    '<h3 class="sheet-title">Score a match</h3>' +
    '<div class="seg"><button class="seg__b is-on" data-mode="live">Score live</button><button class="seg__b" data-mode="log">Log a result</button></div>' +
    '<label class="label">Opponent</label><input class="input" id="sm-q" placeholder="Search players…">' +
    '<div class="pick-list" id="sm-list"></div>' +
    '<div id="sm-live"><div class="form-row"><div><label class="label">Format</label><select class="input" id="sm-bo"><option value="3">Best of 3 sets</option><option value="1">1 set</option><option value="5">Best of 5 sets</option></select></div>' +
    '<div><label class="label">First to serve</label><select class="input" id="sm-srv"><option value="0">Me</option><option value="1">Opponent</option></select></div></div></div>' +
    '<div id="sm-log" hidden><label class="label">Score (your games first)</label><input class="input" id="sm-score" placeholder="e.g. 6-4 3-6 7-5"><p class="muted small mt-s">Your opponent confirms before it counts.</p></div>' +
    '<label class="label">Court (optional)</label><select class="input" id="sm-court"><option value="">—</option>' + courts.map(c => '<option value="' + c.id + '"' + (st.court === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('') + '</select>' +
    '<button class="btn btn--dark btn--block btn--lg mt" id="sm-go">Start live scoring</button>', { wide: false });
  const list = $('#sm-list', m.el);
  const paintList = () => {
    const q = $('#sm-q', m.el).value.trim().toLowerCase();
    const rows = players.filter(p => !q || p.name.toLowerCase().includes(q)).slice(0, 40);
    list.innerHTML = rows.map(p => '<button type="button" class="pick ' + (st.opp === p.uid ? 'is-on' : '') + '" data-uid="' + p.uid + '">' + avatarHTML(p, 'xs') + '<span>' + esc(p.name) + '</span><span class="lvl">' + esc(p.level) + '</span></button>').join('') || '<p class="muted small">No players found.</p>';
  };
  paintList();
  $('#sm-q', m.el).oninput = paintList;
  list.onclick = (e) => { const b = e.target.closest('[data-uid]'); if (b) { st.opp = b.dataset.uid; paintList(); } };
  $$('[data-mode]', m.el).forEach(b => b.onclick = () => {
    st.mode = b.dataset.mode;
    $$('[data-mode]', m.el).forEach(x => x.classList.toggle('is-on', x === b));
    $('#sm-live', m.el).hidden = st.mode !== 'live'; $('#sm-log', m.el).hidden = st.mode !== 'log';
    $('#sm-go', m.el).textContent = st.mode === 'live' ? 'Start live scoring' : 'Submit result';
  });
  if (opts.mode === 'log') $('[data-mode=log]', m.el).click();
  $('#sm-go', m.el).onclick = (e) => busy(e.currentTarget, async () => {
    if (!st.opp) return toast('Choose your opponent.', 'error');
    const opp = playerById(st.opp);
    const courtId = $('#sm-court', m.el).value; const court = courtId ? courtById(courtId) : null;
    const base = { p1: S.me.uid, p2: opp.uid, p1Name: S.me.name, p2Name: opp.name, courtId: court ? court.id : null, courtName: court ? court.name : null, createdBy: S.me.uid, undo: [], createdAt: FV.serverTimestamp(), updatedAt: FV.serverTimestamp() };
    try {
      if (st.mode === 'live') {
        const sc = newScore(Number($('#sm-bo', m.el).value), Number($('#sm-srv', m.el).value));
        const ref = await col('matches').add({ ...base, ...scoreToDoc(sc), status: 'live', reportedBy: null });
        m.close(); navigate('#/match/' + ref.id);
      } else {
        const sets = parseScoreText($('#sm-score', m.el).value);
        if (!sets) return toast('Enter the score like 6-4 3-6 7-5', 'error');
        const won = sets.filter(x => x[0] > x[1]).length, lost = sets.filter(x => x[1] > x[0]).length;
        if (won === lost) return toast('The score needs a winner.', 'error');
        const ref = await col('matches').add({ ...base, sets: sets.map(([a, b]) => ({ a, b })), ptsA: 0, ptsB: 0, tiebreak: false, server: 0, bestOf: sets.length >= 4 ? 5 : 3, winner: won > lost ? 0 : 1, status: 'awaiting_confirm', reportedBy: S.me.uid, finishedAt: FV.serverTimestamp() });
        m.close(); toast('Result sent to ' + firstName(opp) + ' to confirm', 'ok'); navigate('#/match/' + ref.id);
        setTimeout(() => openReview({ kind: 'match', id: ref.id, other: opp.uid }), 700);
      }
    } catch (err) { toast(friendlyError(err), 'error'); }
  });
}

Object.assign(ACT, {
  'start-match': (el) => openStartMatch({ opp: el.dataset.opp || '', court: el.dataset.court || '' }),
  'match-point': async (el) => {
    try {
      const r = await matchTx(el.dataset.id, s => scorePoint(s, Number(el.dataset.p)));
      if (r && r.after.finished) {
        toast('Game, set and match! Sent to your opponent to confirm.', 'ok');
        const md = r.data; setTimeout(() => openReview({ kind: 'match', id: el.dataset.id, other: md.p1 === S.me.uid ? md.p2 : md.p1 }), 900);
      }
    } catch (e) { toast(friendlyError(e), 'error'); }
  },
  'match-server': (el) => matchTx(el.dataset.id, s => ({ ...s, server: 1 - s.server })).catch(e => toast(friendlyError(e), 'error')),
  'match-undo': async (el) => {
    const ref = col('matches').doc(el.dataset.id);
    try {
      await db.runTransaction(async tx => {
        const snap = await tx.get(ref);
        const undo = (snap.data().undo || []).slice();
        if (!undo.length || snap.data().status !== 'live') return;
        tx.update(ref, { ...JSON.parse(undo.pop()), undo, updatedAt: FV.serverTimestamp() });
      });
    } catch (e) { toast(friendlyError(e), 'error'); }
  },
  'match-end': (el) => {
    const m = S.matches.find(x => x.id === el.dataset.id);
    const iAmP1 = m.p1 === S.me.uid;
    const opp = playerById(iAmP1 ? m.p2 : m.p1) || { name: 'Opponent' };
    const sh = openSheet('<h3 class="sheet-title">End match</h3><p class="sheet-sub">Use this for retirements or when you stop early.</p>' +
      '<div class="stack"><button class="btn btn--ghost btn--block" data-w="me">' + esc(firstName(opp)) + ' retired — I win</button>' +
      '<button class="btn btn--ghost btn--block" data-w="opp">I retired — ' + esc(firstName(opp)) + ' wins</button>' +
      '<button class="btn btn--danger btn--block" data-w="none">Abandon — no result</button></div>');
    sh.el.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-w]'); if (!b) return;
      const w = b.dataset.w;
      try {
        if (w === 'none') await col('matches').doc(m.id).update({ status: 'abandoned', updatedAt: FV.serverTimestamp() });
        else await matchTx(m.id, s => ({ ...s, finished: true, winner: (w === 'me') === iAmP1 ? 0 : 1 }));
        sh.close();
        if (w !== 'none') setTimeout(() => openReview({ kind: 'match', id: m.id, other: iAmP1 ? m.p2 : m.p1 }), 600);
      } catch (err) { toast(friendlyError(err), 'error'); }
    });
  },
  'match-confirm': async (el) => {
    try { await col('matches').doc(el.dataset.id).update({ status: 'verified', confirmedBy: S.me.uid, confirmedAt: FV.serverTimestamp(), updatedAt: FV.serverTimestamp() }); toast('Result confirmed — ratings updated', 'ok'); reviewAfter(el.dataset.id); }
    catch (e) { toast(friendlyError(e), 'error'); }
  },
  'match-dispute': async (el) => {
    if (!(await confirmSheet('Dispute this result?', 'It won\'t count towards rankings.', 'Dispute', true))) return;
    try { await col('matches').doc(el.dataset.id).update({ status: 'disputed', confirmedBy: S.me.uid, confirmedAt: FV.serverTimestamp(), updatedAt: FV.serverTimestamp() }); reviewAfter(el.dataset.id); }
    catch (e) { toast(friendlyError(e), 'error'); }
  },
  'match-withdraw': async (el) => {
    try { await col('matches').doc(el.dataset.id).update({ status: 'abandoned', updatedAt: FV.serverTimestamp() }); toast('Result withdrawn'); }
    catch (e) { toast(friendlyError(e), 'error'); }
  },
  'match-delete': async (el) => {
    if (!(await confirmSheet('Delete this match?', 'This removes it for everyone.', 'Delete', true))) return;
    await col('matches').doc(el.dataset.id).delete(); history.back();
  },
  'share-match': (el) => {
    const url = location.origin + location.pathname + '#/match/' + el.dataset.id;
    if (navigator.share) navigator.share({ title: 'RUBIX live match', url }).catch(() => {}); else copyText(url);
  }
});

/* ============================================================
   CHATS
   ============================================================ */
function otherInChat(c) { const ids = c.participants || c.id.replace(/^dm_/, '').split('_'); return ids.find(p => p !== S.me.uid) || ids[0]; }
function chatListHTML(activeId) {
  if (!S.chats.length) return emptyCard('chat', 'No conversations yet', 'Message a player from the map or their profile.');
  return S.chats.map(c => {
    const other = playerById(otherInChat(c)) || { uid: otherInChat(c), name: 'Player' };
    const unread = c.lastSenderId && c.lastSenderId !== S.me.uid && toMs(c.updatedAt) > ((c.lastRead || {})[S.me.uid] || 0);
    return '<div class="chat-item ' + (c.id === activeId ? 'is-on' : '') + (unread ? ' is-unread' : '') + '" data-act="nav" data-to="#/chat/' + c.id + '">' +
      '<div class="av-wrap">' + avatarHTML(other, 'sm') + (isAvailable(other.uid) ? '<span class="av-online"></span>' : '') + '</div>' +
      '<div class="chat-item__main"><div class="chat-item__top"><b>' + esc(other.name) + '</b><span>' + timeAgo(c.updatedAt) + '</span></div>' +
      '<div class="chat-item__prev">' + (c.lastSenderId === S.me.uid ? 'You: ' : '') + esc(c.lastMessage || 'Say hello 👋') + '</div></div>' +
      (unread ? '<span class="unread-dot"></span>' : '') + '</div>';
  }).join('');
}
function mountChats(el, params) {
  const id = params.id || null;
  el.innerHTML = '<div class="chats ' + (id ? 'has-open' : '') + '">' +
    '<section class="chats__list">' + pageHead('Chats') + '<div id="chatList" class="chat-list"></div></section>' +
    '<section class="chats__view" id="chatView">' + (id ? '' : '<div class="chat-placeholder">' + ico('chat', 'ico--lg') + '<b>Your messages</b><span>Pick a conversation, or message a player from the map.</span></div>') + '</section></div>';
  const paintList = () => { const l = $('#chatList'); if (l) l.innerHTML = chatListHTML(id); };
  paintList();
  const offs = [onData(k => { if (['chats', 'players', 'presence', 'tick'].includes(k)) paintList(); })];
  if (id) offs.push(mountChatView($('#chatView'), id));
  return () => offs.forEach(f => f && f());
}
function mountChatView(el, chatId) {
  const otherId = (() => { const c = S.chats.find(x => x.id === chatId); return c ? otherInChat(c) : chatId.replace(/^dm_/, '').split('_').find(p => p !== S.me.uid); })();
  const headHTML = () => {
    const other = playerById(otherId) || { uid: otherId, name: '…' };
    return '<button class="icon-btn icon-btn--flat chatv__back" data-act="nav" data-to="#/chats" aria-label="Back">' + ico('back') + '</button>' +
      '<div class="row-flex grow" data-act="nav" data-to="#/player/' + otherId + '" style="cursor:pointer">' + avatarHTML(other, 'sm') +
      '<div class="grow"><b>' + esc(other.name) + '</b><div class="muted small">' + (isAvailable(otherId) ? '<span class="dot dot--on"></span>Available now' : 'NTRP ' + esc(other.level || '—')) + '</div></div></div>' +
      (typeof activeMeetWith === 'function' && activeMeetWith(otherId) ? '<button class="icon-btn icon-btn--route" data-act="nav" data-to="#/meet/' + activeMeetWith(otherId).id + '" title="Live route" aria-label="Live route">' + ico('nav') + '</button>' : '') +
      '<button class="icon-btn" data-act="invite" data-id="' + otherId + '" title="Invite to play" aria-label="Invite to play">' + ico('send') + '</button>' +
      '<button class="icon-btn" data-act="start-match" data-opp="' + otherId + '" title="Score a match" aria-label="Score a match">' + ico('live') + '</button>';
  };
  const other = playerById(otherId) || { uid: otherId, name: 'Player' };
  const blocked = isBlocked(otherId);
  el.innerHTML = '<div class="chatv">' +
    '<div class="chatv__head" id="chatHead">' + headHTML() + '</div>' +
    '<div class="chatv__msgs" id="msgs"><div class="loading"><span class="spin"></span></div></div>' +
    (blocked ? '<div class="chatv__blocked">You can\'t message this player.</div>' :
    '<form class="chatv__input" id="chatForm"><input id="chatInput" placeholder="Message…" autocomplete="off" maxlength="1000"><button type="submit" class="send-btn" aria-label="Send">' + ico('send') + '</button></form>') +
  '</div>';
  const offHead = onData(k => { if (k === 'players' || k === 'presence' || k === 'meetups') { const h = $('#chatHead'); if (h) h.innerHTML = headHTML(); } });
  const box = $('#msgs');
  const ref = col('chats').doc(chatId);
  let lastMark = 0;
  const markRead = () => { if (nowMs() - lastMark < 1500) return; lastMark = nowMs(); ref.update({ ['lastRead.' + S.me.uid]: nowMs() }).catch(() => {}); };
  const unsub = ref.collection('messages').onSnapshot(snap => {
    const msgs = snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(m => isFresh(m.createdAt)).sort((a, b) => (toMs(a.createdAt) || nowMs()) - (toMs(b.createdAt) || nowMs()));
    const near = box.scrollHeight - box.scrollTop - box.clientHeight < 140;
    let lastDay = '';
    box.innerHTML = msgs.length ? msgs.map(m => {
      const day = new Date(toMs(m.createdAt) || nowMs()).toDateString();
      const sep = day !== lastDay ? '<div class="day-sep">' + (day === new Date().toDateString() ? 'Today' : dateShort(m.createdAt)) + '</div>' : '';
      lastDay = day;
      if (m.type === 'system') return sep + '<div class="msg-sys">' + esc(m.text) + '</div>';
      const mine = m.senderId === S.me.uid;
      return sep + '<div class="msg ' + (mine ? 'msg--me' : 'msg--them') + '">' + esc(m.text) + '<span class="msg__t">' + (m.createdAt ? clock(m.createdAt) : 'sending…') + '</span></div>';
    }).join('') : '<div class="chat-placeholder small">' + avatarHTML(other, 'lg') + '<b>Say hi to ' + esc(firstName(other)) + '</b><span>Agree a time and court, then score the match live.</span></div>';
    if (near || snap.docChanges().some(c => c.type === 'added' && c.doc.data().senderId === S.me.uid)) box.scrollTop = box.scrollHeight;
    markRead();
  }, err => { box.innerHTML = '<div class="empty">' + esc(friendlyError(err)) + '</div>'; });
  setTimeout(() => { box.scrollTop = box.scrollHeight; }, 200);
  const form = $('#chatForm');
  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const inp = $('#chatInput'); const text = inp.value.trim();
      if (!text) return;
      inp.value = '';
      try {
        const snap = await ref.get().catch(() => null);
        if (!snap || !snap.exists) await ensureChat(otherId);
        await sendMessage(chatId, text);
      } catch (err) { inp.value = text; toast(friendlyError(err), 'error'); }
    });
    if (matchMedia('(pointer: fine)').matches) $('#chatInput').focus();
  }
  return () => { unsub(); offHead(); };
}
ACT['message'] = async (el, e) => {
  if (e) e.stopPropagation();
  const uid = el.dataset.id;
  if (isBlocked(uid)) return toast('You can\'t message this player.', 'error');
  try { const id = await ensureChat(uid); navigate('#/chat/' + id); } catch (err) { toast(friendlyError(err), 'error'); }
};

/* ============================================================
   RANKINGS (Elo from verified matches + admin-managed national team)
   ============================================================ */
const RK = { list: 'general', q: '', region: 'All', level: 'All', club: null };
function mountRankings(el) {
  const draw = () => {
    const regions = ['All'].concat(Array.from(new Set(Array.from(S.players.values()).map(p => p.region).filter(Boolean))).sort());
    const levels = ['All', '≤3.0', '3.5', '4.0', '4.5', '5.0+'];
    const myClubs = communitiesOf(S.me.uid);
    if (RK.list === 'club' && !myClubs.length) RK.list = 'general';
    const club = RK.list === 'club' ? (myClubs.find(c => c.id === RK.club) || myClubs[0]) : null;
    let list = RK.list === 'national'
      ? Array.from(S.players.values()).filter(p => p.isNational).sort((a, b) => (a.rankN || 99) - (b.rankN || 99))
      : club ? generalRanking().filter(p => (club.memberIds || []).includes(p.uid))
      : generalRanking();
    const fullOrder = list.map(p => p.uid);
    if (RK.region !== 'All') list = list.filter(p => p.region === RK.region);
    if (RK.level !== 'All') list = list.filter(p => { const l = parseFloat(p.level); return RK.level === '≤3.0' ? l <= 3 : RK.level === '5.0+' ? l >= 5 : String(p.level) === RK.level; });
    if (RK.q) list = list.filter(p => p.name.toLowerCase().includes(RK.q.toLowerCase()));
    const myRank = fullOrder.indexOf(S.me.uid) + 1;
    el.innerHTML = '<div class="page">' + pageHead('Rankings') +
      '<div class="seg"><button class="seg__b ' + (RK.list === 'general' ? 'is-on' : '') + '" data-act="rk-list" data-v="general">RUBIX ladder</button>' +
        (myClubs.length ? '<button class="seg__b ' + (RK.list === 'club' ? 'is-on' : '') + '" data-act="rk-list" data-v="club">My community</button>' : '') +
        '<button class="seg__b ' + (RK.list === 'national' ? 'is-on' : '') + '" data-act="rk-list" data-v="national">National team</button></div>' +
      (club && myClubs.length > 1 ? '<div class="chips-scroll">' + myClubs.map(c => '<button class="chip ' + (c.id === club.id ? 'is-on' : '') + '" data-act="rk-club" data-v="' + c.id + '">' + esc(c.name) + '</button>').join('') + '</div>' : '') +
      (club ? '<div class="notice">Ranked by RUBIX rating among the ' + (club.memberIds || []).length + ' members of <b data-act="nav" data-to="#/club/' + club.id + '" style="cursor:pointer">' + esc(club.name) + '</b>.</div>' : '') +
      (RK.list === 'general' && myRank ? '<div class="my-rank" data-act="nav" data-to="#/me">' + avatarHTML(S.me, 'sm') + '<div class="grow"><b>You\'re #' + myRank + '</b><div class="small">Rating ' + ratingOf(S.me.uid) + ' · ' + statsOf(S.me.uid).wins + '-' + statsOf(S.me.uid).losses + ' · win confirmed matches to climb</div></div>' + ico('chev') + '</div>' : '') +
      (RK.list === 'national' ? '<div class="notice">The national team is managed by RUBIX admins.</div>' : '') +
      '<div class="search">' + ico('search') + '<input id="rkq" placeholder="Search players…" value="' + esc(RK.q) + '"></div>' +
      '<div class="chips-scroll">' + regions.map(r => '<button class="chip ' + (RK.region === r ? 'is-on' : '') + '" data-act="rk-region" data-v="' + esc(r) + '">' + esc(r === 'All' ? 'All regions' : r) + '</button>').join('') + '</div>' +
      '<div class="chips-scroll">' + levels.map(l => '<button class="chip ' + (RK.level === l ? 'is-on' : '') + '" data-act="rk-level" data-v="' + l + '">' + (l === 'All' ? 'Any level' : 'NTRP ' + l) + '</button>').join('') + '</div>' +
      '<div class="card">' + (list.length ? list.map(p => {
        const rank = RK.list === 'national' ? (p.rankN || '—') : fullOrder.indexOf(p.uid) + 1;
        const prev = S.ratings.weekAgoRank.get(p.uid), move = RK.list === 'general' && prev ? prev - rank : 0;
        const st = statsOf(p.uid);
        return '<div class="rankrow ' + (p.uid === S.me.uid ? 'is-me' : '') + '" data-act="nav" data-to="#/player/' + p.uid + '">' +
          '<div class="rankrow__n ' + (rank <= 3 ? 'is-top' : '') + '">' + rank + '</div>' + avatarHTML(p, 'sm') +
          '<div class="rankrow__info"><div class="rankrow__name">' + esc(p.name) + '</div><div class="rankrow__meta">' + esc(p.region || '') + ' · NTRP ' + esc(p.level) + ' · ' + st.wins + '-' + st.losses + '</div></div>' +
          '<div class="rankrow__pts"><b>' + ratingOf(p.uid) + '</b>' + (move ? '<span class="' + (move > 0 ? 'up' : 'down') + '">' + (move > 0 ? '▲' : '▼') + Math.abs(move) + '</span>' : '<span class="muted">–</span>') + '</div></div>';
      }).join('') : emptyCard('trophy', RK.list === 'national' ? 'No national team players yet' : 'No players match', '')) + '</div>' +
    '</div>';
    const q = $('#rkq');
    q.oninput = debounce(() => { RK.q = q.value; const pos = q.selectionStart; draw(); const nq = $('#rkq'); nq.focus(); nq.setSelectionRange(pos, pos); }, 200);
  };
  draw();
  return onData(k => { if (['players', 'matches', 'communities'].includes(k) && document.activeElement && document.activeElement.id !== 'rkq') draw(); });
}
Object.assign(ACT, {
  'rk-list': (el) => { RK.list = el.dataset.v; renderRoute(); },
  'rk-region': (el) => { RK.region = el.dataset.v; renderRoute(); },
  'rk-level': (el) => { RK.level = el.dataset.v; renderRoute(); },
  'rk-club': (el) => { RK.club = el.dataset.v; renderRoute(); }
});

/* ============================================================
   FEED
   ============================================================ */
function postCardHTML(p, opts) {
  opts = opts || {};
  const a = playerById(p.authorId) || { uid: p.authorId, name: 'Player' };
  const liked = (p.likes || []).includes(S.me.uid);
  return '<article class="post ' + (p.authorId === S.me.uid ? 'is-mine' : '') + '">' +
    '<div class="post__head" data-act="nav" data-to="#/player/' + a.uid + '">' + avatarHTML(a, 'sm') +
      '<div class="grow"><div class="post__name">' + esc(a.name) + (a.isNational ? '<span class="badge badge--green">NAT</span>' : '') + '</div><div class="post__time">' + timeAgo(p.createdAt) + (p.editedAt ? ' · Edited' : '') + '</div></div>' +
      '<button class="icon-btn icon-btn--flat" data-act="post-menu" data-id="' + p.id + '" aria-label="More">' + ico('dots') + '</button></div>' +
    (p.text ? '<div class="post__text">' + esc(p.text) + '</div>' : '') +
    (p.image ? '<div class="post__img" data-act="lightbox" data-src="' + esc(p.image) + '"><img src="' + esc(p.image) + '" alt="" loading="lazy"></div>' : '') +
    '<div class="post__foot"><button class="post__a ' + (liked ? 'is-on' : '') + '" data-act="post-like" data-id="' + p.id + '">' + ico('heart') + '<span>' + (p.likes || []).length + '</span></button>' +
    '<button class="post__a" data-act="nav" data-to="#/post/' + p.id + '">' + ico('chat') + '<span>' + (p.commentCount || 0) + '</span></button>' +
    '<button class="post__a" data-act="post-share" data-id="' + p.id + '">' + ico('share') + '<span>Share</span></button></div>' +
  '</article>';
}
const POSTS = new Map();
function mountFeed(el) {
  el.innerHTML = '<div class="page page--narrow">' + pageHead('Feed', { back: !matchMedia('(min-width: 900px)').matches }) +
    '<div class="composer-bar" data-act="compose">' + avatarHTML(S.me, 'sm') + '<span>Share a win, a court tip, or find players…</span><b class="btn btn--primary btn--sm">Post</b></div>' +
    '<div id="feedList"><div class="loading"><span class="spin"></span></div></div></div>';
  const unsub = col('posts').orderBy('createdAt', 'desc').limit(60).onSnapshot(snap => {
    const posts = snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(p => !isBlocked(p.authorId) && isFresh(p.createdAt));
    posts.forEach(p => POSTS.set(p.id, p));
    const box = $('#feedList'); if (!box) return;
    box.innerHTML = '<p class="muted small" style="margin:0 0 10px">Posts, comments and chats disappear after ' + RETAIN_DAYS + ' days.</p>' + (posts.length ? posts.map(p => postCardHTML(p)).join('') : emptyCard('feed', 'No posts yet', 'Be the first to share something with the RUBIX community.'));
  }, err => { const box = $('#feedList'); if (box) box.innerHTML = '<div class="empty">' + esc(friendlyError(err)) + '</div>'; });
  const off = onData(k => { if (k === 'players') { const box = $('#feedList'); if (box && POSTS.size) {} } });
  return () => { unsub(); off(); };
}
function mountPost(el, params) {
  el.innerHTML = '<div class="page page--narrow">' + pageHead('Post', { back: true }) + '<div id="postBox"><div class="loading"><span class="spin"></span></div></div>' +
    '<div class="sec">Comments</div><div id="cmts"></div>' +
    '<form class="comment-input" id="cmtForm">' + avatarHTML(S.me, 'xs') + '<input class="input" id="cmtText" placeholder="Add a comment…" maxlength="400"><button class="send-btn" type="submit" aria-label="Send">' + ico('send') + '</button></form></div>';
  const ref = col('posts').doc(params.id);
  const u1 = ref.onSnapshot(s => {
    const box = $('#postBox'); if (!box) return;
    if (!s.exists) { box.innerHTML = emptyCard('feed', 'Post not found', 'It may have been deleted.'); return; }
    const p = { id: s.id, ...s.data() }; POSTS.set(p.id, p);
    if (!isFresh(p.createdAt)) { box.innerHTML = emptyCard('feed', 'This post has expired', 'Posts disappear after ' + RETAIN_DAYS + ' days.'); return; }
    box.innerHTML = postCardHTML(p);
  });
  const u2 = ref.collection('comments').onSnapshot(snap => {
    const box = $('#cmts'); if (!box) return;
    const cs = snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(c => isFresh(c.createdAt)).sort((a, b) => (toMs(a.createdAt) || nowMs()) - (toMs(b.createdAt) || nowMs()));
    box.innerHTML = cs.length ? cs.map(c => { const a = playerById(c.authorId) || { uid: c.authorId, name: 'Player' };
      return '<div class="cmt">' + avatarHTML(a, 'xs') + '<div class="grow"><div class="cmt__bubble"><b>' + esc(a.name) + '</b><div>' + esc(c.text) + '</div></div><div class="cmt__t">' + timeAgo(c.createdAt) +
        (c.authorId === S.me.uid || S.isAdmin ? ' · <button class="link" data-act="cmt-del" data-post="' + params.id + '" data-id="' + c.id + '">Delete</button>' : '') + '</div></div></div>'; }).join('')
      : '<p class="muted small">No comments yet. Start the conversation.</p>';
  });
  $('#cmtForm').onsubmit = async (e) => {
    e.preventDefault();
    const inp = $('#cmtText'), text = inp.value.trim(); if (!text) return;
    inp.value = '';
    try {
      await ref.collection('comments').add({ authorId: S.me.uid, text, createdAt: FV.serverTimestamp(), expireAt: expireAt() });
      await ref.update({ commentCount: FV.increment(1) });
    } catch (err) { inp.value = text; toast(friendlyError(err), 'error'); }
  };
  return () => { u1(); u2(); };
}
function openComposer(post) {
  const st = { image: post ? post.image || null : null };
  const m = openSheet('<h3 class="sheet-title">' + (post ? 'Edit post' : 'New post') + '</h3>' +
    '<div class="row-flex mt-s">' + avatarHTML(S.me, 'sm') + '<div><b>' + esc(S.me.name) + '</b><div class="muted small">Public · RUBIX community</div></div></div>' +
    '<textarea class="input composer-text" id="pc-text" maxlength="500" placeholder="Talk about your game, gear, or ask for players…">' + esc(post ? post.text : '') + '</textarea>' +
    '<div id="pc-img"></div>' +
    '<div class="row-flex mt-s"><button class="btn btn--ghost btn--sm" id="pc-pick">' + ico('image') + ' Photo</button><div class="grow"></div><span class="muted small" id="pc-count">0 / 500</span></div>' +
    '<button class="btn btn--dark btn--block btn--lg mt" id="pc-go">' + (post ? 'Save' : 'Post') + '</button>');
  const ta = $('#pc-text', m.el);
  const paint = () => {
    $('#pc-img', m.el).innerHTML = st.image ? '<div class="pc-preview"><img src="' + st.image + '" alt=""><button class="pc-x" id="pc-x" aria-label="Remove">' + ico('close') + '</button></div>' : '';
    const x = $('#pc-x', m.el); if (x) x.onclick = () => { st.image = null; paint(); };
    $('#pc-count', m.el).textContent = ta.value.length + ' / 500';
  };
  paint(); ta.oninput = paint;
  if (matchMedia('(pointer: fine)').matches) ta.focus();
  $('#pc-pick', m.el).onclick = async () => { const f = await pickImage(); if (!f) return; try { st.image = await compressImage(f, 1080, 0.78); paint(); } catch (e) { toast(e.message, 'error'); } };
  $('#pc-go', m.el).onclick = (e) => busy(e.currentTarget, async () => {
    const text = ta.value.trim();
    if (!text && !st.image) return toast('Add some text or a photo.', 'error');
    try {
      if (post) await col('posts').doc(post.id).update({ text, image: st.image || null, editedAt: FV.serverTimestamp() });
      else await col('posts').add({ authorId: S.me.uid, text, image: st.image || null, likes: [], commentCount: 0, createdAt: FV.serverTimestamp(), expireAt: expireAt() });
      m.close(); toast(post ? 'Post updated' : 'Posted', 'ok');
      if (!post && location.hash !== '#/feed') navigate('#/feed');
    } catch (err) { toast(friendlyError(err), 'error'); }
  });
}
Object.assign(ACT, {
  'compose': () => openComposer(null),
  'post-like': async (el) => {
    const p = POSTS.get(el.dataset.id); if (!p) return;
    const liked = (p.likes || []).includes(S.me.uid);
    try { await col('posts').doc(p.id).update({ likes: liked ? FV.arrayRemove(S.me.uid) : FV.arrayUnion(S.me.uid) }); } catch (e) { toast(friendlyError(e), 'error'); }
  },
  'post-share': (el) => { const url = location.origin + location.pathname + '#/post/' + el.dataset.id; if (navigator.share) navigator.share({ title: 'RUBIX TENNIS', url }).catch(() => {}); else copyText(url); },
  'post-menu': (el, e) => {
    e.stopPropagation();
    const p = POSTS.get(el.dataset.id); if (!p) return;
    const mine = p.authorId === S.me.uid;
    const sh = openSheet('<div class="action-list">' +
      (mine ? '<button data-a="edit">' + ico('edit') + ' Edit post</button><button data-a="del" class="danger">' + ico('trash') + ' Delete post</button>' : '<button data-a="report" class="danger">' + ico('flag') + ' Report post</button>') +
      (S.isAdmin && !mine ? '<button data-a="del" class="danger">' + ico('trash') + ' Delete (admin)</button>' : '') +
      '<button data-close>' + ico('close') + ' Cancel</button></div>');
    sh.el.onclick = async (ev) => {
      const b = ev.target.closest('[data-a]'); if (!b) return;
      sh.close();
      if (b.dataset.a === 'edit') openComposer(p);
      if (b.dataset.a === 'report') openReport(p.authorId, 'Post: ' + (p.text || '').slice(0, 80));
      if (b.dataset.a === 'del' && await confirmSheet('Delete this post?', 'This can\'t be undone.', 'Delete', true)) {
        try { await col('posts').doc(p.id).delete(); toast('Post deleted'); if (location.hash.startsWith('#/post/')) history.back(); } catch (err) { toast(friendlyError(err), 'error'); }
      }
    };
  },
  'cmt-del': async (el) => {
    try { await col('posts').doc(el.dataset.post).collection('comments').doc(el.dataset.id).delete(); await col('posts').doc(el.dataset.post).update({ commentCount: FV.increment(-1) }); } catch (e) { toast(friendlyError(e), 'error'); }
  },
  'lightbox': (el) => {
    const w = document.createElement('div');
    w.className = 'lightbox'; w.innerHTML = '<img src="' + esc(el.dataset.src) + '" alt=""><button class="icon-btn lightbox__x" aria-label="Close">' + ico('close') + '</button>';
    w.onclick = () => w.remove(); document.body.appendChild(w);
  }
});

/* ============================================================
   PROFILE (me + other players)
   ============================================================ */
function mountProfile(el, params) {
  const uid = params.uid || S.me.uid;
  let posts = [], reviews = [];
  const draw = () => {
    const p = playerById(uid);
    if (!p) { el.innerHTML = '<div class="page">' + pageHead('Player', { back: true }) + emptyCard('user', 'Player not found', '') + '</div>'; return; }
    const isMe = uid === S.me.uid;
    const st = statsOf(uid), pct = st.played ? Math.round(st.wins / st.played * 100) : 0;
    const rank = generalRanking().findIndex(x => x.uid === uid) + 1;
    const history = S.matches.filter(m => (m.p1 === uid || m.p2 === uid) && ['verified', 'awaiting_confirm', 'live'].includes(m.status)).slice(0, 15);
    const blockedByMe = (S.me.blocked || []).includes(uid);
    const hero = '<div class="hero">' +
      '<div class="hero__cover" style="' + (p.cover ? 'background-image:url(' + esc(p.cover) + ')' : '') + '"></div>' +
      '<div class="hero__inner">' +
        '<div class="hero__top"><div class="hero__av">' + avatarHTML(p, 'xl') + (isAvailable(uid) ? '<span class="av-online av-online--lg"></span>' : '') + '</div>' +
        (isMe ? '<button class="btn btn--light btn--sm" data-act="nav" data-to="#/edit">' + ico('edit') + ' Edit</button>' : '<button class="icon-btn icon-btn--glass" data-act="player-menu" data-id="' + uid + '" aria-label="More">' + ico('dots') + '</button>') + '</div>' +
        '<h1 class="hero__name">' + esc(p.name) + '</h1>' +
        '<div class="hero__loc">' + ico('pin', 'ico--xs') + ' ' + esc(p.city || '—') + ' · ' + esc(p.region || '') + (isAvailable(uid) && !isMe ? ' · <span class="dot dot--on"></span>Available' + (distanceTo(uid) != null ? ' ' + fmtKm(distanceTo(uid)) : '') : '') + '</div>' +
        '<div class="hero__id">' + ico('qr', 'ico--xs') + ' ' + memberNo(uid) + ' · RUBIX member since ' + (toMs(p.createdAt) ? new Date(toMs(p.createdAt)).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }) : '—') + '</div>' +
        '<div class="badges">' + '<span class="badge badge--green">NTRP ' + esc(p.level) + '</span>' +
          (isCoach(uid) ? '<span class="badge badge--green">' + ico('whistle', 'ico--xs') + ' Coach' + (coachOf(uid).rate ? ' · ' + money(coachOf(uid).rate) + '/hr' : '') + '</span>' : '') +
          (isVendor(uid) ? '<span class="badge badge--glass" data-act="nav" data-to="#/seller/' + uid + '" style="cursor:pointer">' + ico('store', 'ico--xs') + ' ' + esc(vendorOf(uid).businessName) + '</span>' : '') +
          (p.isNational ? '<span class="badge badge--gold">' + ico('crown', 'ico--xs') + ' National #' + (p.rankN || '') + '</span>' : '') +
          (p.role === 'admin' || (isMe && S.isAdmin) ? '<span class="badge badge--dark">Admin</span>' : '') +
          '<span class="badge badge--glass">' + esc(p.hand) + '-handed</span><span class="badge badge--glass">' + esc(p.surface) + '</span>' +
          communitiesOf(uid).map(c => '<span class="badge badge--glass" data-act="nav" data-to="#/club/' + c.id + '" style="cursor:pointer">' + ico('users', 'ico--xs') + ' ' + esc(c.name) + (commRole(c, uid) === 'head' ? ' · Head' : commRole(c, uid) === 'assistant' ? ' · Assistant' : '') + '</span>').join('') + '</div>' +
        (p.bio ? '<p class="hero__bio">' + esc(p.bio) + '</p>' : '') +
        (!isMe ? '<div class="hero__actions">' + (blockedByMe ? '<button class="btn btn--light" data-act="unblock" data-id="' + uid + '">Unblock</button>' :
          '<button class="btn btn--primary" data-act="invite" data-id="' + uid + '">' + ico('send') + ' Invite to play</button><button class="btn btn--glass" data-act="message" data-id="' + uid + '">' + ico('chat') + ' Message</button>') + '</div>' : '') +
      '</div></div>';
    el.innerHTML = '<div class="page page--profile">' + (isMe ? '' : '<div class="float-back"><button class="icon-btn" data-act="back" aria-label="Back">' + ico('back') + '</button></div>') + hero +
      '<div class="profile-body">' +
      '<div class="stats"><div class="stat stat--hl"><b>' + ratingOf(uid) + '</b><span>Rating' + (rank ? ' · #' + rank : '') + '</span></div><div class="stat"><b>' + st.played + '</b><span>Matches</span></div><div class="stat"><b>' + st.wins + '</b><span>Wins</span></div><div class="stat"><b>' + pct + '%</b><span>Win rate</span></div></div>' +
      '<div class="winbar"><div style="width:' + pct + '%"></div></div>' +
      (st.streak >= 2 ? '<div class="streak">🔥 ' + st.streak + '-match win streak · best ' + st.best + '</div>' : '') +
      reviewSummaryHTML(reviews) +
      (!isMe ? headToHeadHTML(uid) : '') +
      ((p.playstyle || []).length || (p.interests || []).length ? '<div class="badges">' + (p.playstyle || []).concat(p.interests || []).map(x => '<span class="badge">' + esc(x) + '</span>').join('') + '</div>' : '') +
      (isMe ? '<div class="btn-row mt"><button class="btn btn--dark" data-act="nav" data-to="#/id">' + ico('qr') + ' My RUBIX ID</button><button class="btn btn--ghost" data-act="scan">' + ico('scan') + ' Scan a player</button></div>' : '') +
      (isMe ? meMenuHTML() : '') +
      (isVendor(uid) && activeListings().some(l => l.sellerId === uid) ? '<div class="sec">For sale <small><button class="link" data-act="nav" data-to="#/seller/' + uid + '">See shop</button></small></div><div class="lgrid">' + activeListings().filter(l => l.sellerId === uid).slice(0, 4).map(listingCard).join('') + '</div>' : '') +
      '<div class="sec">Match history <small>' + history.length + '</small></div>' +
      (history.length ? history.map(m => gameRow(m, uid)).join('') : emptyCard('trophy', 'No matches yet', isMe ? 'Score a match with a partner to start your record.' : '')) +
      '<div class="sec">Posts <small>' + posts.length + '</small></div>' +
      (posts.length ? posts.map(x => postCardHTML(x)).join('') : (isMe ? '<button class="composer-bar" data-act="compose">' + avatarHTML(S.me, 'sm') + '<span>Share your first post</span></button>' : '<p class="muted small">No posts yet.</p>')) +
      '</div></div>';
  };
  draw();
  const unsub = col('posts').where('authorId', '==', uid).limit(30).onSnapshot(snap => {
    posts = snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(p => isFresh(p.createdAt)).sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt));
    posts.forEach(p => POSTS.set(p.id, p)); draw();
  }, () => {});
  const unsubR = col('reviews').where('targetId', '==', uid).limit(300).onSnapshot(snap => { reviews = snap.docs.map(d => d.data()); draw(); }, () => {});
  const off = onData(k => { if (['players', 'matches', 'presence', 'theme', 'vendors', 'listings', 'coaches', 'communities'].includes(k)) draw(); });
  return () => { unsub(); unsubR(); off(); };
}
/* head-to-head between me and another player (verified matches only) */
function headToHead(a, b) {
  const ms = S.matches.filter(m => m.status === 'verified' && m.winner != null && [m.p1, m.p2].includes(a) && [m.p1, m.p2].includes(b));
  const aw = ms.filter(m => (m.winner === 0 ? m.p1 : m.p2) === a).length;
  return { played: ms.length, a: aw, b: ms.length - aw, last: ms.sort((x, y) => toMs(y.finishedAt || y.createdAt) - toMs(x.finishedAt || x.createdAt))[0] || null };
}
function headToHeadHTML(uid) {
  const h = headToHead(S.me.uid, uid);
  if (!h.played) return '';
  const p = playerById(uid) || { name: 'Player' };
  return '<div class="h2h"><div class="h2h__side"><b>' + h.a + '</b><span>You</span></div><div class="h2h__mid"><small>HEAD TO HEAD</small>' + h.played + ' match' + (h.played > 1 ? 'es' : '') +
    (h.last ? '<small>Last: ' + scoreLine(h.last, S.me.uid) + '</small>' : '') + '</div><div class="h2h__side"><b>' + h.b + '</b><span>' + esc(firstName(p)) + '</span></div></div>';
}
function gameRow(m, uid) {
  const isP1 = m.p1 === uid, opp = playerById(isP1 ? m.p2 : m.p1) || { name: isP1 ? m.p2Name : m.p1Name };
  const won = m.winner != null && (m.winner === 0) === isP1;
  const res = m.status === 'live' ? '<div class="game__res game__res--live">●</div>' : m.status !== 'verified' ? '<div class="game__res game__res--pend">?</div>' : '<div class="game__res game__res--' + (won ? 'w' : 'l') + '">' + (won ? 'W' : 'L') + '</div>';
  const d = S.ratings.delta.get(m.id);
  return '<div class="game" data-act="nav" data-to="#/match/' + m.id + '">' + res +
    '<div class="game__main"><div class="game__vs">vs ' + esc(opp.name) + '</div><div class="game__meta">' + dateShort(m.finishedAt || m.createdAt) + (m.courtName ? ' · ' + esc(m.courtName) : '') + (m.status === 'awaiting_confirm' ? ' · awaiting confirmation' : '') + '</div></div>' +
    '<div class="game__score">' + scoreLine(m, uid) + (d && d[uid] != null ? '<small class="' + (d[uid] >= 0 ? 'up' : 'down') + '">' + (d[uid] >= 0 ? '+' : '') + d[uid] + '</small>' : '') + '</div></div>';
}
function meMenuHTML() {
  const row = (icon, t, s, act, extra) => '<button class="menu-row" ' + act + '><span class="menu-row__i">' + ico(icon) + '</span><span class="grow"><b>' + t + '</b><small>' + s + '</small></span>' + (extra || ico('chev', 'muted')) + '</button>';
  return '<div class="menu">' +
    row('qr', 'My RUBIX ID', 'Your member card and QR code to share', 'data-act="nav" data-to="#/id"') +
    row('bag', 'Shop', 'Buy tennis gear from verified vendors', 'data-act="nav" data-to="#/shop"') +
    row('store', isVendor(S.me.uid) ? 'My shop' : (vendorOf(S.me.uid) || {}).status === 'pending' ? 'Vendor application' : 'Sell gear', isVendor(S.me.uid) ? 'Manage your listings' : 'Become a verified vendor', 'data-act="nav" data-to="#/sell"') +
    row('whistle', isCoach(S.me.uid) ? 'My coaching profile' : (coachOf(S.me.uid) || {}).status === 'pending' ? 'Coach application' : 'Become a coach', isCoach(S.me.uid) ? 'Your courts, rate and contact' : 'Get listed at your courts so players can book you', 'data-act="nav" data-to="#/coach"') +
    row('users', 'Communities', communitiesOf(S.me.uid).length ? communitiesOf(S.me.uid).map(c => c.name).join(' · ') : 'Join a community or start your own', 'data-act="nav" data-to="#/communities"') +
    row('feed', 'Feed', 'Posts from players near you', 'data-act="nav" data-to="#/feed"') +
    row('ball', 'Courts', 'Browse courts or add yours', 'data-act="nav" data-to="#/courts"') +
    row('shield', 'Safety & blocked players', 'Tips, blocked list, report a problem', 'data-act="nav" data-to="#/safety"') +
    (alertsSupported() ? row('bell', 'Alerts on this phone', alertsOn() ? 'On · requests and messages while RUBIX is open' : 'Get a phone alert for requests and messages', 'data-act="alerts-toggle"', '<span class="toggle ' + (alertsOn() ? 'is-on' : '') + '"></span>') : '') +
    row('info', 'Privacy & Terms', 'What RUBIX stores and the rules for everyone', 'data-act="nav" data-to="#/privacy"') +
    row(currentTheme() === 'dark' ? 'sun' : 'moon', 'Dark mode', currentTheme() === 'dark' ? 'On' : 'Off', 'data-act="theme"', '<span class="toggle ' + (currentTheme() === 'dark' ? 'is-on' : '') + '"></span>') +
    (S.isAdmin ? row('crown', 'Admin', 'Courts, reports, communities, export & import', 'data-act="nav" data-to="#/admin"') : '') +
    row('power', 'Sign out', S.user.email || '', 'data-act="signout"') +
  '</div>';
}
function openReport(uid, context) {
  const p = playerById(uid) || { name: 'this player' };
  const st = { type: 'noshow' };
  const types = [['noshow', 'No-show'], ['harass', 'Harassment'], ['fake', 'Fake profile'], ['spam', 'Spam'], ['other', 'Other']];
  const m = openSheet('<h3 class="sheet-title">Report ' + esc(p.name) + '</h3><p class="sheet-sub">Reports go to RUBIX admins. ' + esc(firstName(p)) + ' won\'t see who reported them.</p>' +
    '<div class="chips-wrap">' + types.map(([v, l]) => '<button type="button" class="fchip" data-t="' + v + '">' + l + '</button>').join('') + '</div>' +
    '<label class="label">What happened?</label><textarea class="input" id="rp-text" rows="3" maxlength="600"></textarea>' +
    '<button class="btn btn--danger btn--block btn--lg mt" id="rp-go">Send report</button>');
  const paint = () => $$('[data-t]', m.el).forEach(b => b.classList.toggle('is-on', b.dataset.t === st.type));
  paint(); m.el.addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) { st.type = b.dataset.t; paint(); } });
  $('#rp-go', m.el).onclick = (e) => busy(e.currentTarget, async () => {
    try {
      await col('reports').add({ reporterId: S.me.uid, targetId: uid, type: st.type, text: $('#rp-text', m.el).value.trim(), context: context || '', status: 'open', createdAt: FV.serverTimestamp() });
      m.close(); toast('Report sent. Thank you.', 'ok');
    } catch (err) { toast(friendlyError(err), 'error'); }
  });
}
Object.assign(ACT, {
  'player-menu': (el) => {
    const uid = el.dataset.id, blocked = (S.me.blocked || []).includes(uid);
    const sh = openSheet('<div class="action-list"><button data-a="share">' + ico('share') + ' Share profile</button>' +
      '<button data-a="report" class="danger">' + ico('flag') + ' Report</button>' +
      '<button data-a="block" class="danger">' + ico('block') + ' ' + (blocked ? 'Unblock' : 'Block') + '</button>' +
      '<button data-close>' + ico('close') + ' Cancel</button></div>');
    sh.el.onclick = async (e) => {
      const b = e.target.closest('[data-a]'); if (!b) return; sh.close();
      if (b.dataset.a === 'share') { const url = location.origin + location.pathname + '#/player/' + uid; if (navigator.share) navigator.share({ url }).catch(() => {}); else copyText(url); }
      if (b.dataset.a === 'report') openReport(uid);
      if (b.dataset.a === 'block') { if (blocked) ACT.unblock({ dataset: { id: uid } }); else if (await confirmSheet('Block ' + (playerById(uid) || {}).name + '?', 'They won\'t be able to message you or send you requests.', 'Block', true)) { await col('players').doc(S.me.uid).update({ blocked: FV.arrayUnion(uid) }); toast('Blocked'); } }
    };
  },
  'unblock': async (el) => { await col('players').doc(S.me.uid).update({ blocked: FV.arrayRemove(el.dataset.id) }); toast('Unblocked'); },
  'theme': () => setTheme(currentTheme() === 'dark' ? 'light' : 'dark'),
  'signout': async () => {
    if (!(await confirmSheet('Sign out?', '', 'Sign out'))) return;
    if (S.available) await setAvailable(false);
    await auth.signOut();
  }
});

/* ---------- Edit profile ---------- */
function mountEdit(el) {
  const p = S.me;
  const d = { name: p.name, city: p.city || '', region: p.region || 'Greater Accra', bio: p.bio || '', level: p.level, hand: p.hand, surface: p.surface, playstyle: (p.playstyle || []).slice(), interests: (p.interests || []).slice(), photo: p.photo || '', cover: p.cover || '' };
  const chips = (f, vals, multi) => '<div class="chips-wrap">' + vals.map(v => '<button type="button" class="fchip ' + ((multi ? d[f].includes(v) : d[f] === v) ? 'is-on' : '') + '" data-f="' + f + '" data-v="' + esc(v) + '" data-multi="' + (multi ? 1 : 0) + '">' + esc(v) + '</button>').join('') + '</div>';
  const draw = () => {
    el.innerHTML = '<div class="page page--narrow">' + pageHead('Edit profile', { back: true }) +
      '<div class="edit-cover" style="' + (d.cover ? 'background-image:url(' + esc(d.cover) + ')' : '') + '"><button class="btn btn--glass btn--sm" data-e="cover">' + ico('camera') + ' Cover</button>' +
        '<div class="edit-av">' + avatarHTML({ uid: p.uid, name: d.name, photo: d.photo }, 'xl') + '<button class="edit-av__btn" data-e="photo" aria-label="Change photo">' + ico('camera') + '</button></div></div>' +
      (d.photo ? '<button class="link mt-s" data-e="rmphoto">Remove photo</button>' : '') +
      '<label class="label">Full name</label><input class="input" id="e-name" value="' + esc(d.name) + '" maxlength="40">' +
      '<div class="form-row"><div><label class="label">City / area</label><input class="input" id="e-city" value="' + esc(d.city) + '"></div>' +
      '<div><label class="label">Region</label><select class="input" id="e-region">' + REGIONS.map(r => '<option ' + (d.region === r ? 'selected' : '') + '>' + r + '</option>').join('') + '</select></div></div>' +
      '<label class="label">Bio</label><textarea class="input" id="e-bio" rows="3" maxlength="240">' + esc(d.bio) + '</textarea>' +
      '<label class="label">NTRP rating</label>' + chips('level', LEVELS) +
      '<label class="label">Dominant hand</label>' + chips('hand', ['Right', 'Left']) +
      '<label class="label">Favourite surface</label>' + chips('surface', SURFACES) +
      '<label class="label">Playstyle</label>' + chips('playstyle', PLAYSTYLES, true) +
      '<label class="label">Looking for</label>' + chips('interests', INTERESTS, true) +
      '<button class="btn btn--dark btn--block btn--lg mt" id="e-save">Save changes</button>' +
      '<button class="btn btn--ghost btn--block mt-s" data-act="back">Cancel</button>' +
      '<button class="link danger-link mt" id="e-del">Delete my RUBIX account</button></div>';
  };
  const read = () => { d.name = $('#e-name').value.trim(); d.city = $('#e-city').value.trim(); d.region = $('#e-region').value; d.bio = $('#e-bio').value.slice(0, 240); };
  draw();
  const onClick = async (e) => {
    const f = e.target.closest('[data-f]');
    if (f) { read(); const k = f.dataset.f, v = f.dataset.v; if (f.dataset.multi === '1') { const i = d[k].indexOf(v); if (i > -1) d[k].splice(i, 1); else d[k].push(v); } else d[k] = v; draw(); return; }
    const b = e.target.closest('[data-e]');
    if (b) {
      read();
      if (b.dataset.e === 'rmphoto') { d.photo = ''; draw(); return; }
      const file = await pickImage(); if (!file) return;
      try { if (b.dataset.e === 'photo') d.photo = await compressImage(file, 320, 0.82, true); else d.cover = await compressImage(file, 1200, 0.72); draw(); } catch (err) { toast(err.message, 'error'); }
      return;
    }
    if (e.target.closest('#e-save')) {
      read();
      if (d.name.length < 2) return toast('Enter your name.', 'error');
      await busy(e.target.closest('#e-save'), async () => {
        try {
          await col('players').doc(S.me.uid).update({ ...d, nameLower: d.name.toLowerCase(), updatedAt: FV.serverTimestamp() });
          if (S.available) col('presence').doc(S.me.uid).set({ name: d.name, level: d.level }, { merge: true }).catch(() => {});
          toast('Profile saved', 'ok'); navigate('#/me');
        } catch (err) { toast(friendlyError(err), 'error'); }
      });
    }
    if (e.target.closest('#e-del')) {
      if (communitiesOf(S.me.uid).some(c => c.headId === S.me.uid)) return toast('You head a community. Ask a RUBIX admin to hand it to someone else first.', 'error');
      if (!(await confirmSheet('Delete your RUBIX account?', 'Your profile, availability and posts are removed. Match results stay so opponents\' records stay correct. Your login still works for DUKETENNIS.', 'Delete', true))) return;
      try {
        const posts = await col('posts').where('authorId', '==', S.me.uid).get();
        await Promise.all(posts.docs.map(x => x.ref.delete()));
        await col('presence').doc(S.me.uid).delete().catch(() => {});
        await Promise.all(communitiesOf(S.me.uid).filter(c => c.headId !== S.me.uid).map(c => col('communities').doc(c.id).update({ memberIds: FV.arrayRemove(S.me.uid), assistants: FV.arrayRemove(S.me.uid), updatedAt: FV.serverTimestamp() }).catch(() => {})));
        await col('players').doc(S.me.uid).delete();
        toast('Account deleted'); await auth.signOut();
      } catch (err) { toast(friendlyError(err), 'error'); }
    }
  };
  el.addEventListener('click', onClick);
  return () => el.removeEventListener('click', onClick);
}

/* ---------- Safety ---------- */
function mountSafety(el) {
  const draw = () => {
    const blocked = (S.me.blocked || []).map(id => playerById(id) || { uid: id, name: 'Removed player' });
    el.innerHTML = '<div class="page page--narrow">' + pageHead('Safety', { back: true }) +
      '<div class="notice notice--red"><b>Play safe.</b> Meet at public courts, tell a friend where you\'re playing, and report anything that feels wrong.</div>' +
      '<button class="link mt-s" data-act="nav" data-to="#/privacy">Read the full Privacy &amp; Terms</button>' +
      '<div class="card card--pad"><b>How your location is protected</b><p class="muted small mt-s">Your position is only shared while you\'re "Available", and it\'s rounded to roughly 200 m before it leaves your phone. Go offline any time from the map.</p></div>' +
      '<div class="sec">Blocked players <small>' + blocked.length + '</small></div>' +
      (blocked.length ? '<div class="card">' + blocked.map(p => '<div class="row">' + avatarHTML(p, 'sm') + '<div class="row__main"><div class="row__t">' + esc(p.name) + '</div></div><button class="btn btn--ghost btn--sm" data-act="unblock" data-id="' + p.uid + '">Unblock</button></div>').join('') + '</div>' : '<p class="muted small">Nobody blocked.</p>') +
    '</div>';
  };
  draw();
  return onData(k => { if (k === 'players') draw(); });
}

/* ============================================================
   COURTS
   ============================================================ */
function mountCourts(el) {
  const draw = () => {
    const cs = allCourts().map(c => ({ c, d: haversineKm(S.myLoc, c) })).sort((a, b) => (a.d ?? 999) - (b.d ?? 999));
    const mine = S.courts.filter(c => c.status === 'pending' && c.submittedBy === S.me.uid && !S.isAdmin);
    el.innerHTML = '<div class="page">' + pageHead('Courts', { back: !matchMedia('(min-width: 900px)').matches, right: '<button class="btn btn--dark btn--sm" data-act="court-submit">' + ico('plus') + ' Add court</button>' }) +
      (mine.length ? '<div class="notice">' + mine.length + ' court' + (mine.length > 1 ? 's' : '') + ' you added ' + (mine.length > 1 ? 'are' : 'is') + ' waiting for admin approval.</div>' : '') +
      (cs.length ? '<div class="grid-cards">' + cs.map(({ c, d }) => '<div class="court-card" data-act="' + (c.duke ? 'disc-open-court' : 'nav') + '" data-to="#/court/' + c.id + '" data-id="' + c.id + '">' +
        '<div class="court-card__img" style="--h:' + hashHue(c.id) + '">' + (c.thumb ? '<img src="' + esc(c.thumb) + '" alt="" loading="lazy">' : ico('ball')) + (c.status === 'pending' ? '<span class="badge badge--amber">Pending</span>' : '') + '</div>' +
        '<div class="court-card__body"><b>' + esc(c.name) + '</b><div class="muted small">' + esc(c.address || '') + '</div>' +
        '<div class="badges">' + (c.surface ? '<span class="badge">' + esc(c.surface) + '</span>' : '') + (c.courtCount ? '<span class="badge">' + c.courtCount + ' courts</span>' : '') + (d != null ? '<span class="badge">' + fmtKm(d) + '</span>' : '') + (c.duke ? '<span class="badge badge--dark">DUKETENNIS</span>' : '') + '</div></div></div>').join('') + '</div>'
        : emptyCard('ball', 'No courts yet', 'Add the courts you play at so others can find games there.', '<button class="btn btn--dark btn--sm" data-act="court-submit">Add a court</button>')) +
    '</div>';
  };
  draw();
  return onData(k => { if (['courts', 'myLoc'].includes(k)) draw(); });
}
function mountCourt(el, params) {
  let miniMap = null, courtPhotos = null;
  if (params.id && !String(params.id).startsWith('osm-') && params.id !== 'duke') {
    col('courts').doc(params.id).collection('photos').doc('main').get().then(s => { courtPhotos = s.exists ? (s.data().photos || []) : []; draw(); }).catch(() => {});
  }
  const draw = () => {
    const c = courtById(params.id);
    if (miniMap) { miniMap.remove(); miniMap = null; }
    if (!c) { el.innerHTML = '<div class="page">' + pageHead('Court', { back: true }) + emptyCard('ball', 'Court not found', '') + '</div>'; return; }
    const near = Array.from(S.players.values()).filter(p => p.uid !== S.me.uid && isAvailable(p.uid) && haversineKm(playerLoc(p.uid), c) != null && haversineKm(playerLoc(p.uid), c) < 3);
    const live = watchableLive().filter(m => m.courtId === c.id);
    el.innerHTML = '<div class="page page--narrow">' + pageHead(c.name, { back: true }) +
      courtGalleryHTML(c, courtPhotos) +
      '<div class="court-map" id="courtMap"></div>' +
      '<div class="card card--pad"><div class="muted">' + ico('pin', 'ico--xs') + ' ' + esc(c.address || '') + (haversineKm(S.myLoc, c) != null ? ' · ' + fmtKm(haversineKm(S.myLoc, c)) : '') + '</div>' +
        '<div class="badges">' + (c.surface ? '<span class="badge">' + esc(c.surface) + '</span>' : '') + (c.courtCount ? '<span class="badge">' + c.courtCount + ' courts</span>' : '') + (c.hours ? '<span class="badge">' + esc(c.hours) + '</span>' : '') + (c.lights ? '<span class="badge">Floodlights</span>' : '') + '</div>' +
        (c.notes ? '<p class="bio">' + esc(c.notes) + '</p>' : '') + '</div>' +
      courtContactHTML(c) + courtCoachesHTML(c) +
      '<button class="btn btn--dark btn--block btn--lg mt" data-act="find-partner" data-court="' + c.id + '">' + ico('search') + ' Find a partner here</button>' +
      '<a class="btn btn--ghost btn--block mt-s" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=' + c.lat + ',' + c.lng + '">' + ico('nav') + ' Directions</a>' +
      (live.length ? '<div class="sec">Live here</div>' + live.map(m => scoreboardHTML(m, { link: true })).join('') : '') +
      '<div class="sec">Available nearby <small>' + near.length + '</small></div>' +
      (near.length ? '<div class="card">' + near.map(p => playerRow(p, distanceTo(p.uid), true)).join('') + '</div>' : '<p class="muted small">No one is available near this court right now.</p>') +
      (S.isAdmin && !c.duke ? '<div class="sec">Admin</div><div class="btn-row">' + (c.status === 'pending' ? '<button class="btn btn--primary" data-act="court-approve" data-id="' + c.id + '">Approve</button>' : '') + '<button class="btn btn--ghost" data-act="court-edit" data-id="' + c.id + '">' + ico('edit') + ' Edit court</button><button class="btn btn--danger" data-act="court-delete" data-id="' + c.id + '">Delete</button></div>' : '') +
    '</div>';
    if (window.L && c.lat != null) {
      miniMap = L.map('courtMap', { zoomControl: false, attributionControl: false, dragging: !L.Browser.mobile, scrollWheelZoom: false }).setView([c.lat, c.lng], 16);
      addBaseTiles(miniMap);
      L.marker([c.lat, c.lng], { icon: L.divIcon({ className: 'mk', html: '<div class="mpin mpin--court is-sel">' + ico('ball') + '</div>', iconSize: [34, 34], iconAnchor: [17, 17] }) }).addTo(miniMap);
      setTimeout(() => miniMap && miniMap.invalidateSize(), 250);
    }
  };
  draw();
  const off = onData(k => { if (['courts', 'presence', 'matches', 'coaches'].includes(k)) draw(); });
  return () => { off(); if (miniMap) miniMap.remove(); };
}
function openCourtSubmit(pre) {
  pre = pre || {};
  const surf = SURFACES.find(x => (pre.surface || '').toLowerCase().includes(x.toLowerCase()));
  const st = { lat: null, lng: null, surface: surf || 'Hard' };
  const m = openSheet('<h3 class="sheet-title">Add a court</h3><p class="sheet-sub">' + (S.isAdmin ? 'As admin, it goes live immediately.' : 'An admin reviews it before it appears for everyone.') + '</p>' +
    '<label class="label">Court name</label><input class="input" id="cs-name" placeholder="e.g. Legon Sports Stadium courts" value="' + esc(pre.name || '') + '">' +
    '<label class="label">Address / landmark</label><input class="input" id="cs-addr" placeholder="Street, area">' +
    '<label class="label">Location — tap the map to drop the pin</label><div class="court-map court-map--pick" id="csMap"></div>' +
    '<button type="button" class="btn btn--ghost btn--sm mt-s" id="cs-here">' + ico('locate') + ' Use my location</button>' +
    '<label class="label">Surface</label><div class="chips-wrap">' + SURFACES.map(s => '<button type="button" class="fchip" data-s="' + s + '">' + s + '</button>').join('') + '</div>' +
    '<div class="form-row"><div><label class="label">Number of courts</label><input class="input" id="cs-count" type="number" min="1" max="40" value="' + (pre.courtCount || 2) + '"></div><div><label class="label">Hours</label><input class="input" id="cs-hours" placeholder="6am – 9pm"></div></div>' +
    '<label class="row-flex mt-s small"><input type="checkbox" id="cs-lights"> Floodlights for night play</label>' +
    '<label class="label">Notes</label><textarea class="input" id="cs-notes" rows="2" maxlength="300" placeholder="Fees, parking, how to book…"></textarea>' +
    '<label class="label">Photos (up to ' + COURT_PHOTOS_MAX + ' — the first is the cover)</label><div class="photos" id="cs-photos"></div>' +
    (S.isAdmin ? courtContactFields({}) : '') +
    '<button class="btn btn--dark btn--block btn--lg mt" id="cs-go">' + (S.isAdmin ? 'Add court' : 'Submit for review') + '</button>', { wide: true });
  const paintS = () => $$('[data-s]', m.el).forEach(b => b.classList.toggle('is-on', b.dataset.s === st.surface));
  paintS(); m.el.addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (b) { st.surface = b.dataset.s; paintS(); } });
  const photos = bindCourtPhotos($('#cs-photos', m.el), []);
  let map = null, marker = null;
  const setPin = (lat, lng) => { st.lat = lat; st.lng = lng; if (marker) marker.setLatLng([lat, lng]); else marker = L.marker([lat, lng], { draggable: true, icon: L.divIcon({ className: 'mk', html: '<div class="mpin mpin--court is-sel">' + ico('ball') + '</div>', iconSize: [34, 34], iconAnchor: [17, 17] }) }).addTo(map).on('dragend', ev => { const ll = ev.target.getLatLng(); st.lat = ll.lat; st.lng = ll.lng; }); };
  if (window.L) {
    const c = S.myLoc || ACCRA;
    map = L.map($('#csMap', m.el), { zoomControl: true, attributionControl: false }).setView([c.lat, c.lng], S.myLoc ? 16 : 12);
    addBaseTiles(map);
    map.on('click', e => setPin(e.latlng.lat, e.latlng.lng));
    if (pre.lat != null) { map.setView([pre.lat, pre.lng], 17); setPin(pre.lat, pre.lng); }
    setTimeout(() => map.invalidateSize(), 250);
  }
  $('#cs-here', m.el).onclick = async () => { const loc = await getLocation(true); if (loc && map) { setPin(loc.lat, loc.lng); map.setView([loc.lat, loc.lng], 17); } };
  $('#cs-go', m.el).onclick = (e) => busy(e.currentTarget, async () => {
    const name = $('#cs-name', m.el).value.trim();
    if (!name) return toast('Enter the court name.', 'error');
    if (st.lat == null) return toast('Tap the map to place the court.', 'error');
    try {
      const pics = photos.list();
      const thumb = pics.length ? await compressDataUrl(pics[0], 420, 0.7) : '';
      const ref = await col('courts').add({ name, address: $('#cs-addr', m.el).value.trim(), lat: st.lat, lng: st.lng, surface: st.surface, thumb, photoCount: pics.length,
        courtCount: parseInt($('#cs-count', m.el).value, 10) || 1, hours: $('#cs-hours', m.el).value.trim(), lights: $('#cs-lights', m.el).checked,
        notes: $('#cs-notes', m.el).value.trim(), status: S.isAdmin ? 'approved' : 'pending', submittedBy: S.me.uid, createdAt: FV.serverTimestamp(),
        ...(S.isAdmin ? readCourtContact(m.el) : {}) });
      if (pics.length) await ref.collection('photos').doc('main').set({ photos: pics });
      if (map) map.remove();
      m.close(); toast(S.isAdmin ? 'Court added' : 'Thanks! An admin will review it.', 'ok');
    } catch (err) { toast(friendlyError(err), 'error'); }
  });
}
/* ---------- court photos (stored in rubix_courts/{id}/photos/main, cover thumb on the court) ---------- */
const COURT_PHOTOS_MAX = 3;
function bindCourtPhotos(box, initial) {
  const st = { photos: (initial || []).slice(0, COURT_PHOTOS_MAX) };
  const paint = () => {
    box.innerHTML = st.photos.map((p, i) => '<div class="ph"><img src="' + p + '" alt=""><button type="button" class="ph__x" data-i="' + i + '" aria-label="Remove photo">' + ico('close') + '</button>' + (i === 0 ? '<span class="ph__main">Cover</span>' : '') + '</div>').join('') +
      (st.photos.length < COURT_PHOTOS_MAX ? '<button type="button" class="ph ph--add" data-add="1">' + ico('camera') + '<span>Add photo</span></button>' : '');
  };
  box.addEventListener('click', async (e) => {
    const x = e.target.closest('.ph__x'); if (x) { st.photos.splice(Number(x.dataset.i), 1); paint(); return; }
    if (e.target.closest('[data-add]')) {
      const f = await pickImage(); if (!f) return;
      try { st.photos.push(await compressImage(f, 1000, 0.72)); paint(); } catch (err) { toast(err.message, 'error'); }
    }
  });
  paint();
  return { list: () => st.photos.slice() };
}
function courtGalleryHTML(c, photos) {
  const pics = photos && photos.length ? photos : c.thumb ? [c.thumb] : [];
  if (!pics.length) return '';
  return '<div class="gallery court-gallery">' + pics.map(src => '<div class="gallery__s" data-act="lightbox" data-src="' + esc(src) + '"><img src="' + esc(src) + '" alt=""></div>').join('') + '</div>' +
    (pics.length > 1 ? '<div class="gallery__dots">' + pics.map(() => '<span></span>').join('') + '</div>' : '');
}

/* booking contact for a court (admin sets it) */
function bookingContactOptions(sel) {
  const people = Array.from(S.players.values()).filter(p => !p.banned && (isCoach(p.uid) || p.role === 'admin' || S.dukeCoaches.some(k => k.uid === p.uid) || p.uid === sel))
    .sort((a, b) => a.name.localeCompare(b.name));
  return '<option value="">— Nobody (use name & phone below) —</option>' + people.map(p => '<option value="' + p.uid + '"' + (sel === p.uid ? ' selected' : '') + '>' + esc(p.name) + (isCoach(p.uid) ? ' · Coach' : ' · Admin') + '</option>').join('');
}
function courtContactFields(c) {
  return '<div class="sec">Booking contact</div><p class="muted small" style="margin-top:-6px">Players who select this court see this person and can message, call or WhatsApp them to book.</p>' +
    '<label class="label">Coach / admin on RUBIX</label><select class="input" id="cc-manager">' + bookingContactOptions(c.managerId || '') + '</select>' +
    '<div class="form-row"><div><label class="label">Contact name</label><input class="input" id="cc-name" value="' + esc(c.contactName || '') + '" placeholder="e.g. Coach Kofi"></div>' +
    '<div><label class="label">Phone / WhatsApp</label><input class="input" id="cc-phone" type="tel" value="' + esc(c.contactPhone || '') + '" placeholder="024 000 0000"></div></div>' +
    '<label class="label">How to book</label><input class="input" id="cc-note" maxlength="160" value="' + esc(c.bookingNote || '') + '" placeholder="e.g. GH₵80/hr · book a day ahead">';
}
function readCourtContact(root) {
  return { managerId: $('#cc-manager', root).value || null, contactName: $('#cc-name', root).value.trim(), contactPhone: $('#cc-phone', root).value.trim(), bookingNote: $('#cc-note', root).value.trim() };
}
function openCourtEdit(c) {
  const m = openSheet('<h3 class="sheet-title">Edit court</h3>' +
    '<label class="label">Court name</label><input class="input" id="ce-name" value="' + esc(c.name) + '">' +
    '<label class="label">Address / landmark</label><input class="input" id="ce-addr" value="' + esc(c.address || '') + '">' +
    '<div class="form-row"><div><label class="label">Number of courts</label><input class="input" id="ce-count" type="number" min="1" max="40" value="' + (c.courtCount || 1) + '"></div><div><label class="label">Hours</label><input class="input" id="ce-hours" value="' + esc(c.hours || '') + '"></div></div>' +
    '<label class="label">Notes</label><textarea class="input" id="ce-notes" rows="2" maxlength="300">' + esc(c.notes || '') + '</textarea>' +
    '<label class="label">Photos (up to ' + COURT_PHOTOS_MAX + ' — the first is the cover)</label><div class="photos" id="ce-photos"><div class="loading"><span class="spin"></span></div></div>' +
    courtContactFields(c) +
    '<button class="btn btn--dark btn--block btn--lg mt" id="ce-go">Save court</button>', { wide: true });
  let photos = null;
  col('courts').doc(c.id).collection('photos').doc('main').get().then(s => { photos = bindCourtPhotos($('#ce-photos', m.el), s.exists ? (s.data().photos || []) : (c.thumb ? [c.thumb] : [])); })
    .catch(() => { photos = bindCourtPhotos($('#ce-photos', m.el), c.thumb ? [c.thumb] : []); });
  $('#ce-go', m.el).onclick = (e) => busy(e.currentTarget, async () => {
    const name = $('#ce-name', m.el).value.trim();
    if (!name) return toast('Enter the court name.', 'error');
    try {
      if (photos) {
        const pics = photos.list();
        await col('courts').doc(c.id).collection('photos').doc('main').set({ photos: pics });
        await col('courts').doc(c.id).update({ thumb: pics.length ? await compressDataUrl(pics[0], 420, 0.7) : '', photoCount: pics.length });
      }
      await col('courts').doc(c.id).update({ name, address: $('#ce-addr', m.el).value.trim(), courtCount: parseInt($('#ce-count', m.el).value, 10) || 1,
        hours: $('#ce-hours', m.el).value.trim(), notes: $('#ce-notes', m.el).value.trim(), ...readCourtContact(m.el), updatedAt: FV.serverTimestamp() });
      m.close(); toast('Court saved', 'ok');
    } catch (err) { toast(friendlyError(err), 'error'); }
  });
}
Object.assign(ACT, {
  'court-edit': (el) => { const c = courtById(el.dataset.id); if (c) openCourtEdit(c); },
  'court-submit': () => openCourtSubmit({}),
  'disc-open-court': (el) => { DISC.filter = 'courts'; DISC.selected = { type: 'court', id: el.dataset.id }; navigate('#/discover'); setTimeout(() => selectItem('court', el.dataset.id), 400); },
  'court-approve': async (el) => { await col('courts').doc(el.dataset.id).update({ status: 'approved', approvedBy: S.me.uid }); toast('Court approved', 'ok'); },
  'court-reject': async (el) => { await col('courts').doc(el.dataset.id).delete(); toast('Court rejected'); },
  'court-delete': async (el) => { if (await confirmSheet('Delete this court?', '', 'Delete', true)) { await col('courts').doc(el.dataset.id).delete(); history.back(); } }
});

/* ============================================================
   ADMIN (courts · reports · players / national team)
   ============================================================ */
const ADM = { tab: 'courts', q: '' };
function mountAdmin(el) {
  if (!S.isAdmin) { el.innerHTML = '<div class="page">' + pageHead('Admin', { back: true }) + emptyCard('lock', 'Admins only', '') + '</div>'; return; }
  let reports = [];
  const draw = () => {
    const pending = S.courts.filter(c => c.status === 'pending');
    const open = reports.filter(r => r.status === 'open');
    const pendingVendors = Array.from(S.vendors.values()).filter(v => v.status === 'pending').length;
    const pendingCoaches = Array.from(S.coaches.values()).filter(v => v.status === 'pending').length;
    const pendingComms = S.communities.filter(c => c.status === 'pending').length;
    let body = '';
    if (ADM.tab === 'courts') {
      body = pending.length ? pending.map(c => { const by = playerById(c.submittedBy) || {}; return '<div class="card card--pad"><b>' + esc(c.name) + '</b><div class="muted small">' + esc(c.address || '') + ' · ' + esc(c.surface) + ' · ' + (c.courtCount || 1) + ' courts · by ' + esc(by.name || '—') + '</div>' + (c.notes ? '<p class="bio">' + esc(c.notes) + '</p>' : '') +
        '<div class="btn-row mt-s"><button class="btn btn--ghost" data-act="nav" data-to="#/court/' + c.id + '">View on map</button><button class="btn btn--danger" data-act="court-reject" data-id="' + c.id + '">Reject</button><button class="btn btn--primary" data-act="court-approve" data-id="' + c.id + '">Approve</button></div></div>'; }).join('')
        : emptyCard('ball', 'No courts waiting', 'New court submissions appear here.');
    }
    if (ADM.tab === 'reports') {
      body = reports.length ? reports.map(r => { const a = playerById(r.reporterId) || { name: '?' }, t = playerById(r.targetId) || { uid: r.targetId, name: 'Removed player' };
        return '<div class="card card--pad ' + (r.status !== 'open' ? 'is-dim' : '') + '"><div class="row-flex"><span class="badge badge--red">' + esc(r.type) + '</span><span class="muted small">' + timeAgo(r.createdAt) + '</span><div class="grow"></div>' + (r.status !== 'open' ? '<span class="badge">' + esc(r.action || 'resolved') + '</span>' : '') + '</div>' +
          '<div class="mt-s small">' + esc(a.name) + ' reported <b data-act="nav" data-to="#/player/' + t.uid + '" style="cursor:pointer">' + esc(t.name) + '</b></div>' +
          (r.text ? '<p class="bio">“' + esc(r.text) + '”</p>' : '') + (r.context ? '<p class="muted small">' + esc(r.context) + '</p>' : '') +
          (r.status === 'open' ? '<div class="btn-row mt-s"><button class="btn btn--ghost" data-act="rep-resolve" data-id="' + r.id + '" data-a="dismissed">Dismiss</button><button class="btn btn--ghost" data-act="rep-resolve" data-id="' + r.id + '" data-a="warned">Warned</button><button class="btn btn--danger" data-act="rep-resolve" data-id="' + r.id + '" data-a="banned" data-target="' + r.targetId + '">Ban player</button></div>' : '') + '</div>'; }).join('')
        : emptyCard('flag', 'No reports', '');
    }
    if (ADM.tab === 'vendors') body = adminVendorsHTML();
    if (ADM.tab === 'coaches') body = adminCoachesHTML();
    if (ADM.tab === 'communities') body = adminCommunitiesHTML();
    if (ADM.tab === 'data') body = adminDataHTML();
    if (ADM.tab === 'cleanup') body = '<div class="card card--pad"><b>Remove content older than ' + RETAIN_DAYS + ' days</b><p class="muted small mt-s">New chats, messages, posts and comments are deleted automatically by Firestore once the TTL policy is on (see README). Use this once to clear older content created before the update.</p><button class="btn btn--danger btn--block mt" data-act="adm-cleanup">Clean up now</button></div>';
    if (ADM.tab === 'players') {
      const list = Array.from(S.players.values()).filter(p => !ADM.q || p.name.toLowerCase().includes(ADM.q.toLowerCase())).sort((a, b) => (b.isNational - a.isNational) || a.name.localeCompare(b.name));
      body = '<div class="search">' + ico('search') + '<input id="admq" placeholder="Search players…" value="' + esc(ADM.q) + '"></div><div class="card">' + list.map(p =>
        '<div class="row">' + avatarHTML(p, 'sm') + '<div class="row__main"><div class="row__t">' + esc(p.name) + (p.banned ? '<span class="badge badge--red">Banned</span>' : '') + (p.role === 'admin' ? '<span class="badge badge--dark">Admin</span>' : '') + '</div><div class="row__s">NTRP ' + esc(p.level) + ' · rating ' + ratingOf(p.uid) + (p.isNational ? ' · National #' + (p.rankN || '?') : '') + '</div></div>' +
        '<button class="btn btn--ghost btn--sm" data-act="adm-player" data-id="' + p.uid + '">Manage</button></div>').join('') + '</div>';
    }
    el.innerHTML = '<div class="page">' + pageHead('Admin', { back: true }) +
      '<div class="seg seg--scroll"><button class="seg__b ' + (ADM.tab === 'courts' ? 'is-on' : '') + '" data-act="adm-tab" data-v="courts">Courts' + (pending.length ? ' · ' + pending.length : '') + '</button>' +
      '<button class="seg__b ' + (ADM.tab === 'reports' ? 'is-on' : '') + '" data-act="adm-tab" data-v="reports">Reports' + (open.length ? ' · ' + open.length : '') + '</button>' +
      '<button class="seg__b ' + (ADM.tab === 'vendors' ? 'is-on' : '') + '" data-act="adm-tab" data-v="vendors">Vendors' + (pendingVendors ? ' · ' + pendingVendors : '') + '</button>' +
      '<button class="seg__b ' + (ADM.tab === 'coaches' ? 'is-on' : '') + '" data-act="adm-tab" data-v="coaches">Coaches' + (pendingCoaches ? ' · ' + pendingCoaches : '') + '</button>' +
      '<button class="seg__b ' + (ADM.tab === 'communities' ? 'is-on' : '') + '" data-act="adm-tab" data-v="communities">Communities' + (pendingComms ? ' · ' + pendingComms : '') + '</button>' +
      '<button class="seg__b ' + (ADM.tab === 'players' ? 'is-on' : '') + '" data-act="adm-tab" data-v="players">Players</button>' +
      '<button class="seg__b ' + (ADM.tab === 'data' ? 'is-on' : '') + '" data-act="adm-tab" data-v="data">Data</button>' +
      '<button class="seg__b ' + (ADM.tab === 'cleanup' ? 'is-on' : '') + '" data-act="adm-tab" data-v="cleanup">Clean-up</button></div>' + body + '</div>';
    const q = $('#admq'); if (q) q.oninput = debounce(() => { ADM.q = q.value; const pos = q.selectionStart; draw(); const n = $('#admq'); n.focus(); n.setSelectionRange(pos, pos); }, 200);
  };
  draw();
  const unsub = col('reports').orderBy('createdAt', 'desc').limit(100).onSnapshot(s => { reports = s.docs.map(d => ({ id: d.id, ...d.data() })); draw(); }, () => {});
  const off = onData(k => { if (['courts', 'players', 'vendors', 'coaches', 'communities'].includes(k) && (!document.activeElement || document.activeElement.id !== 'admq')) draw(); });
  return () => { unsub(); off(); };
}
Object.assign(ACT, {
  'adm-tab': (el) => { ADM.tab = el.dataset.v; renderRoute(); },
  'rep-resolve': async (el) => {
    try {
      if (el.dataset.a === 'banned') {
        if (!(await confirmSheet('Ban this player?', 'They can\'t post, message or send requests, and are hidden from the map.', 'Ban', true))) return;
        await col('players').doc(el.dataset.target).update({ banned: true });
        await col('presence').doc(el.dataset.target).set({ available: false }, { merge: true }).catch(() => {});
      }
      await col('reports').doc(el.dataset.id).update({ status: 'resolved', action: el.dataset.a, resolvedBy: S.me.uid, resolvedAt: FV.serverTimestamp() });
      toast('Report ' + el.dataset.a);
    } catch (e) { toast(friendlyError(e), 'error'); }
  },
  'adm-player': (el) => {
    const p = playerById(el.dataset.id);
    const m = openSheet('<div class="row-flex">' + avatarHTML(p, 'md') + '<div><h3 class="sheet-title">' + esc(p.name) + '</h3><div class="muted small">' + esc(p.city || '') + ' · NTRP ' + esc(p.level) + '</div></div></div>' +
      '<label class="row-flex mt"><input type="checkbox" id="ap-nat" ' + (p.isNational ? 'checked' : '') + '> <b>National team</b></label>' +
      '<label class="label">National rank</label><input class="input" id="ap-rank" type="number" min="1" value="' + (p.rankN || '') + '">' +
      '<label class="row-flex mt"><input type="checkbox" id="ap-admin" ' + (p.role === 'admin' ? 'checked' : '') + '> <b>Admin</b></label>' +
      '<label class="row-flex mt-s"><input type="checkbox" id="ap-ban" ' + (p.banned ? 'checked' : '') + '> <b>Banned</b></label>' +
      '<button class="btn btn--dark btn--block btn--lg mt" id="ap-save">Save</button>');
    $('#ap-save', m.el).onclick = (e) => busy(e.currentTarget, async () => {
      const nat = $('#ap-nat', m.el).checked;
      try {
        await col('players').doc(p.uid).update({ isNational: nat, rankN: nat ? (parseInt($('#ap-rank', m.el).value, 10) || null) : null, role: $('#ap-admin', m.el).checked ? 'admin' : 'player', banned: $('#ap-ban', m.el).checked });
        m.close(); toast('Saved', 'ok');
      } catch (err) { toast(friendlyError(err), 'error'); }
    });
  }
});
