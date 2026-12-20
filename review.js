/* ============================================================
   RUBIX TENNIS — review.js
   After a match (or a meet-up that never got a score) each player
   gets a review box: confirm or log the score, rate the other player,
   tick what went well or badly, leave a private note for admins,
   report a problem — or skip.
   Reviews live in rubix_reviews/{matchOrRequestId}_{reviewerUid}.
   ============================================================ */

const REVIEW = { autoShown: new Set(), timer: null };
const REVIEW_TAGS_GOOD = ['On time', 'Good sport', 'Fair line calls', 'Right level', 'Would play again'];
const REVIEW_TAGS_BAD = ['Late', 'No-show', 'Poor sportsmanship', 'Level not as stated'];
const REVIEW_WINDOW_MS = 14 * 86400000;     // reviews can be left for 14 days
const REVIEW_AUTO_MS = 4 * 86400000;        // the box pops up by itself for 4 days

function reviewSkipSet() { try { return new Set(JSON.parse(localStorage.getItem('rubix-review-skip') || '[]')); } catch (e) { return new Set(); } }
function skipReview(id) {
  const s = reviewSkipSet(); s.add(id);
  try { localStorage.setItem('rubix-review-skip', JSON.stringify(Array.from(s).slice(-200))); } catch (e) {}
  emit('reviews');
}
function myReviewOf(sourceId) { return S.myReviews.get(sourceId) || null; }

/* Matches and meet-ups I still haven't reviewed (newest first) */
function pendingReviews(windowMs) {
  if (!S.me || !S.ready.myReviews) return [];
  const me = S.me.uid, skip = reviewSkipSet(), since = nowMs() - (windowMs || REVIEW_WINDOW_MS), out = [];
  S.matches.forEach(m => {
    if (!['verified', 'awaiting_confirm', 'disputed'].includes(m.status)) return;
    if (m.p1 !== me && m.p2 !== me) return;
    const t = toMs(m.finishedAt || m.updatedAt || m.createdAt);
    if (t && t < since) return;
    if (myReviewOf(m.id) || skip.has(m.id)) return;
    out.push({ kind: 'match', id: m.id, other: m.p1 === me ? m.p2 : m.p1, t: t || nowMs() });
  });
  (S.meetups || []).forEach(mt => {
    if (typeof meetLive === 'function' && meetLive(mt)) return;              // still on: review after it ends
    const t = toMs(mt.createdAt);
    if (t && t < since) return;
    const other = (mt.participants || []).find(p => p !== me);
    if (!other || myReviewOf(mt.id) || skip.has(mt.id)) return;
    const scored = S.matches.some(m => [m.p1, m.p2].includes(me) && [m.p1, m.p2].includes(other) && toMs(m.createdAt) >= t - 3600000);
    if (scored) return;                                                       // the match review covers it
    out.push({ kind: 'meet', id: mt.id, other, t: t || nowMs() });
  });
  return out.sort((a, b) => b.t - a.t);
}

/* Pop the box up once per item per session, when nothing else is open */
function maybeAutoReview() {
  clearTimeout(REVIEW.timer);
  REVIEW.timer = setTimeout(() => {
    // only on "home" screens, never over the shop, a form or a chat
    const h = location.hash || '#/discover';
    if (!S.me || !S.me.profileComplete || $('.modal') || !/^#\/(discover|live|me|rankings|match\/)/.test(h)) return;
    const next = pendingReviews(REVIEW_AUTO_MS).find(x => !REVIEW.autoShown.has(x.id));
    if (next) openReview(next);
  }, 2500);
}

function reviewCardsHTML(list) {
  if (!list.length) return '';
  return '<div class="sec">Rate your recent games <small>' + list.length + '</small></div>' + list.slice(0, 6).map(x => {
    const p = playerById(x.other) || { uid: x.other, name: 'Player' };
    return '<div class="row review-row">' + avatarHTML(p, 'sm') +
      '<div class="row__main"><div class="row__t">' + esc(p.name) + '</div><div class="row__s">' + (x.kind === 'match' ? 'Match' : 'Meet-up') + ' · ' + timeAgo(x.t) + '</div></div>' +
      '<button class="btn btn--ghost btn--sm" data-act="review-skip" data-id="' + x.id + '">Skip</button>' +
      '<button class="btn btn--primary btn--sm" data-act="review-open" data-kind="' + x.kind + '" data-id="' + x.id + '" data-other="' + x.other + '">' + ico('star') + ' Review</button></div>';
  }).join('');
}

function reviewScoreHTML(item) {
  const me = S.me.uid;
  if (item.kind === 'match') {
    const m = S.matches.find(x => x.id === item.id);
    if (!m) return '';
    const s = scoreFromDoc(m), iWon = m.winner != null && (m.winner === 0) === (m.p1 === me);
    const status = m.status === 'verified' ? '<span class="badge badge--green">Confirmed</span>' : m.status === 'disputed' ? '<span class="badge badge--red">Disputed</span>' : '<span class="badge badge--amber">Awaiting confirmation</span>';
    const needMe = m.status === 'awaiting_confirm' && m.reportedBy !== me;
    return '<div class="review-score"><div class="row-flex"><div class="grow"><div class="muted small">Score (yours first)</div><b class="review-score__v">' + scoreLine(m, me) + '</b>' +
        (m.winner != null ? ' <span class="badge ' + (iWon ? 'badge--green' : '') + '">' + (iWon ? 'You won' : 'You lost') + '</span>' : '') + '</div>' + status + '</div>' +
      (needMe ? '<div class="btn-row mt-s"><button class="btn btn--ghost btn--sm" data-rv="dispute">Dispute score</button><button class="btn btn--primary btn--sm" data-rv="confirm">Confirm score</button></div>' : '') +
      (s && m.status === 'disputed' ? '<p class="muted small mt-s">Disputed scores don\'t count. Agree the right score in chat and log it again.</p>' : '') +
    '</div>';
  }
  return '<div class="review-score"><div class="muted small">No score was logged for this game.</div>' +
    '<button class="btn btn--dark btn--sm mt-s" data-rv="log">' + ico('trophy') + ' Log the score</button></div>';
}

function openReview(item) {
  if (!item || !S.me) return;
  REVIEW.autoShown.add(item.id);
  const other = playerById(item.other) || { uid: item.other, name: 'your opponent' };
  const prev = myReviewOf(item.id);
  const st = { stars: prev ? prev.stars : 0, tags: prev ? (prev.tags || []).slice() : [] };
  const tagBtn = (t, bad) => '<button type="button" class="fchip ' + (bad ? 'fchip--bad' : '') + '" data-tag="' + esc(t) + '">' + esc(t) + '</button>';
  const m = openSheet(
    '<div class="row-flex">' + avatarHTML(other, 'md') + '<div class="grow"><h3 class="sheet-title">How was it with ' + esc(firstName(other)) + '?</h3>' +
      '<div class="muted small">' + (item.kind === 'match' ? 'Your match' : 'Your meet-up') + ' · only takes a few seconds</div></div></div>' +
    '<div id="rv-score">' + reviewScoreHTML(item) + '</div>' +
    '<label class="label">Rate ' + esc(firstName(other)) + '</label>' +
    '<div class="stars" id="rv-stars">' + [1, 2, 3, 4, 5].map(n => '<button type="button" class="star-btn" data-star="' + n + '" aria-label="' + n + ' star' + (n > 1 ? 's' : '') + '">' + ico('star') + '</button>').join('') + '<span class="muted small" id="rv-starlbl"></span></div>' +
    '<label class="label">What stood out? (optional)</label>' +
    '<div class="chips-wrap" id="rv-tags">' + REVIEW_TAGS_GOOD.map(t => tagBtn(t)).join('') + REVIEW_TAGS_BAD.map(t => tagBtn(t, true)).join('') + '</div>' +
    '<label class="label">Private note for RUBIX admins (optional)</label>' +
    '<textarea class="input" id="rv-note" rows="2" maxlength="500" placeholder="Only admins see this. Use it if something went wrong."></textarea>' +
    '<p class="muted small mt-s">Other players see your stars and tags on ' + esc(firstName(other)) + '\'s profile, not who left them.</p>' +
    '<div class="btn-row mt"><button class="btn btn--ghost" data-rv="skip">' + (prev ? 'Close' : 'Skip') + '</button><button class="btn btn--dark" data-rv="submit">' + (prev ? 'Update review' : 'Submit review') + '</button></div>' +
    '<button class="link danger-link mt" data-rv="report">' + ico('flag', 'ico--xs') + ' Report a problem with ' + esc(firstName(other)) + '</button>');
  const labels = ['', 'Bad', 'Not great', 'OK', 'Good', 'Excellent'];
  const paint = () => {
    $$('[data-star]', m.el).forEach(b => b.classList.toggle('is-on', Number(b.dataset.star) <= st.stars));
    $('#rv-starlbl', m.el).textContent = labels[st.stars] || 'Tap to rate';
    $$('[data-tag]', m.el).forEach(b => b.classList.toggle('is-on', st.tags.includes(b.dataset.tag)));
  };
  paint();
  const off = onData(k => { if (k === 'matches') { const box = $('#rv-score', m.el); if (box) box.innerHTML = reviewScoreHTML(item); } });
  const close = () => { off(); m.close(); };
  m.el.addEventListener('click', async (e) => {
    const sb = e.target.closest('[data-star]'); if (sb) { st.stars = Number(sb.dataset.star); paint(); return; }
    const tb = e.target.closest('[data-tag]'); if (tb) { const t = tb.dataset.tag, i = st.tags.indexOf(t); if (i > -1) st.tags.splice(i, 1); else st.tags.push(t); paint(); return; }
    const b = e.target.closest('[data-rv]'); if (!b) return;
    const a = b.dataset.rv;
    if (a === 'skip') { if (!prev) skipReview(item.id); close(); return; }
    if (a === 'report') { close(); openReport(other.uid, (item.kind === 'match' ? 'Match ' : 'Meet-up ') + item.id); return; }
    if (a === 'log') { close(); openStartMatch({ opp: other.uid, mode: 'log' }); return; }
    if (a === 'confirm' || a === 'dispute') {
      try {
        await col('matches').doc(item.id).update({ status: a === 'confirm' ? 'verified' : 'disputed', confirmedBy: S.me.uid, confirmedAt: FV.serverTimestamp(), updatedAt: FV.serverTimestamp() });
        toast(a === 'confirm' ? 'Score confirmed — ratings updated' : 'Score disputed', a === 'confirm' ? 'ok' : '');
      } catch (err) { toast(friendlyError(err), 'error'); }
      return;
    }
    if (a === 'submit') {
      if (!st.stars) return toast('Tap the stars to rate ' + firstName(other) + '.', 'error');
      const note = $('#rv-note', m.el).value.trim();
      await busy(b, async () => {
        try {
          const ref = col('reviews').doc(item.id + '_' + S.me.uid);
          if (prev) await ref.update({ stars: st.stars, tags: st.tags, updatedAt: FV.serverTimestamp() });
          else await ref.set({ kind: item.kind, sourceId: item.id, reviewerId: S.me.uid, targetId: other.uid, stars: st.stars, tags: st.tags, createdAt: FV.serverTimestamp() });
          if (note || st.tags.includes('No-show')) {
            await col('reports').add({ reporterId: S.me.uid, targetId: other.uid, type: st.tags.includes('No-show') ? 'noshow' : 'review', text: note,
              context: 'Review after ' + (item.kind === 'match' ? 'match ' : 'meet-up ') + item.id + ' · ' + st.stars + '★' + (st.tags.length ? ' · ' + st.tags.join(', ') : ''),
              status: 'open', createdAt: FV.serverTimestamp() }).catch(() => {});
          }
          close(); toast('Thanks — review saved', 'ok');
        } catch (err) { toast(friendlyError(err), 'error'); }
      });
    }
  });
}

/* Profile summary: average stars and most-mentioned tags */
function reviewSummaryHTML(list) {
  if (!list || !list.length) return '';
  const avg = list.reduce((s, r) => s + (r.stars || 0), 0) / list.length;
  const tags = new Map(); list.forEach(r => (r.tags || []).forEach(t => tags.set(t, (tags.get(t) || 0) + 1)));
  const top = Array.from(tags.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5);
  return '<div class="rv-sum"><div class="rv-sum__n"><b>' + avg.toFixed(1) + '</b>' + ico('star') + '</div><div class="grow"><b>Player reviews</b><div class="muted small">' + list.length + ' review' + (list.length === 1 ? '' : 's') + ' from opponents</div>' +
    (top.length ? '<div class="badges">' + top.map(([t, n]) => '<span class="badge ' + (REVIEW_TAGS_BAD.includes(t) ? 'badge--red' : '') + '">' + esc(t) + ' · ' + n + '</span>').join('') + '</div>' : '') + '</div></div>';
}

Object.assign(ACT, {
  'review-open': (el) => openReview({ kind: el.dataset.kind, id: el.dataset.id, other: el.dataset.other }),
  'review-skip': (el) => skipReview(el.dataset.id)
});
