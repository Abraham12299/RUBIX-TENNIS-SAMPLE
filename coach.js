/* ============================================================
   RUBIX TENNIS — coach.js
   Coach applications (player applies → admin approves) · coaches show
   at their courts, online or offline · admin clean-up of 30-day content
   ============================================================ */

function coachFormHTML(c) {
  c = c || {};
  const courts = allCourts();
  const picked = c.courtIds || [];
  return '<label class="label">Courts you coach at (players see you when they select these courts)</label>' +
    '<div class="chips-wrap" data-g="courts">' + (courts.length ? courts.map(x => '<button type="button" class="fchip ' + (picked.includes(x.id) ? 'is-on' : '') + '" data-v="' + esc(x.id) + '">' + esc(x.name) + (x.duke ? ' · DUKETENNIS' : '') + '</button>').join('') : '<span class="muted small">No courts yet — add your court first from Courts → Add court.</span>') + '</div>' +
    '<div class="form-row"><div><label class="label">Rate per hour (' + CURRENCY + ', optional)</label><input class="input" id="co-rate" type="number" min="0" step="5" value="' + (c.rate || '') + '" placeholder="e.g. 150"></div>' +
    '<div><label class="label">Phone / WhatsApp</label><input class="input" id="co-phone" type="tel" value="' + esc(c.phone || '') + '" placeholder="024 000 0000"></div></div>' +
    '<label class="label">Levels you teach</label><input class="input" id="co-levels" maxlength="60" value="' + esc(c.levels || '') + '" placeholder="e.g. Beginners to NTRP 4.0, juniors">' +
    '<label class="label">About your coaching</label><textarea class="input" id="co-about" rows="3" maxlength="400" placeholder="Experience, certificates, what a session looks like…">' + esc(c.about || '') + '</textarea>';
}
function bindCoachForm(root, c) {
  const st = { courts: ((c && c.courtIds) || []).slice() };
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-g=courts] .fchip'); if (!b) return;
    const i = st.courts.indexOf(b.dataset.v); if (i > -1) st.courts.splice(i, 1); else st.courts.push(b.dataset.v);
    b.classList.toggle('is-on');
  });
  return () => ({
    courtIds: st.courts, rate: Number($('#co-rate', root).value) || 0, phone: $('#co-phone', root).value.trim(),
    levels: $('#co-levels', root).value.trim(), about: $('#co-about', root).value.trim(),
    name: S.me.name, photo: S.me.photo || ''
  });
}

function mountCoach(el) {
  const draw = () => {
    const c = coachOf(S.me.uid);
    const status = c ? c.status : 'none';
    // a coach of another sport can add this sport to their coaching in one tap
    const other = !c && S.raw && S.raw.coaches.get(S.me.uid);
    if (other && other.status === 'approved' && typeof SP === 'function') {
      el.innerHTML = '<div class="page page--narrow">' + pageHead('Coaching', { back: true }) + '<div class="status-card status-card--ok">' + ico('whistle', 'ico--lg') + '<b>You coach ' + esc(courtSportsOf(other).map(x => SP(x).name).join(' & ')) + ' on RUBIX</b><span>Add ' + esc(SP().name) + ' and players in ' + esc(SP().brand) + ' will see you too.</span></div>' +
        '<button class="btn btn--dark btn--block btn--lg mt" data-act="coach-add-sport">Also coach ' + esc(SP().name.toLowerCase()) + '</button></div>';
      return;
    }
    const banner = status === 'approved' ? '<div class="status-card status-card--ok">' + ico('whistle', 'ico--lg') + '<b>You\'re a verified RUBIX coach</b><span>Players see you on the courts you picked — online or offline — and can message you to book or pair up.</span></div>'
      : status === 'pending' ? '<div class="status-card">' + ico('clock', 'ico--lg') + '<b>Application under review</b><span>An admin will check it shortly. You\'ll get a message in Chats.</span></div>'
      : status === 'suspended' ? '<div class="status-card">' + ico('lock', 'ico--lg') + '<b>Your coach listing is paused</b><span>Contact a RUBIX admin to reopen it.</span></div>'
      : '<div class="promo"><div class="promo__eyebrow">RUBIX COACHES</div><h2>Get booked at your courts</h2><p>Apply once. When an admin approves you, players who select your courts see your profile, rate and contact — even when you\'re offline.</p></div>';
    const rejected = status === 'rejected' ? '<div class="notice notice--red"><b>Your last application wasn\'t approved.</b>' + (c.rejectReason ? ' Reason: ' + esc(c.rejectReason) : '') + ' Update it and apply again.</div>' : '';
    const mine = status === 'approved' ? (c.courtIds || []).map(id => courtById(id)).filter(Boolean) : [];
    const manage = mine.length ? '<div class="sec">Your courts <small>' + mine.length + '</small></div><p class="muted small" style="margin:-4px 0 10px">Set opening hours, prices and photos. Players see them on the court page and the map.</p><div class="card">' +
      mine.map(ct => { const st = openState(courtInfo(ct).week); return '<div class="row" data-act="nav" data-to="#/court/' + ct.id + '/manage"><div class="thumb">' + (ct.thumb ? '<img src="' + esc(ct.thumb) + '" alt="">' : ico('ball')) + '</div>' +
        '<div class="row__main"><div class="row__t">' + esc(ct.name) + (ct.duke ? ' <span class="badge badge--dark">DUKETENNIS</span>' : '') + '</div><div class="row__s">' + (st ? esc(st.label) : 'No hours set yet') + (priceFromText(ct) ? ' · ' + priceFromText(ct) : '') + '</div></div>' +
        '<span class="btn btn--ghost btn--sm">' + ico('edit') + ' Manage</span></div>'; }).join('') + '</div>' : '';
    el.innerHTML = '<div class="page page--narrow">' + pageHead(status === 'approved' ? 'My coaching profile' : 'Become a coach', { back: true }) + banner + rejected + (status === 'approved' && typeof coachHitterRequestsHTML === 'function' ? '<div id="co-hit">' + coachHitterRequestsHTML() + '</div>' : '') + manage +
      (status === 'suspended' ? '' : '<div id="coform">' + coachFormHTML(c) + '</div>' +
        (status === 'none' || status === 'rejected' ? '<label class="row-flex mt small"><input type="checkbox" id="co-ok"> I coach tennis and the details above are true.</label>' : '') +
        '<button class="btn btn--dark btn--block btn--lg mt" id="co-go">' + (status === 'approved' ? 'Save changes' : status === 'pending' ? 'Update application' : 'Submit application') + '</button>' +
        (status === 'pending' || status === 'approved' ? '<button class="link danger-link mt" id="co-del">' + (status === 'approved' ? 'Stop coaching on RUBIX' : 'Withdraw application') + '</button>' : '')) +
    '</div>';
    if (status === 'suspended') return;
    const read = bindCoachForm($('#coform'), c);
    $('#co-go').onclick = (e) => busy(e.currentTarget, async () => {
      const d = read();
      if (!d.courtIds.length) return toast('Pick at least one court.', 'error');
      const ok = $('#co-ok');
      if (ok && !ok.checked) return toast('Please confirm your details.', 'error');
      try {
        if (status === 'none' || status === 'rejected') await col('coaches').doc(S.me.uid).set({ uid: S.me.uid, ...d, sports: [(typeof curSport === 'function' ? curSport() : 'tennis')], status: 'pending', rejectReason: '', submittedAt: FV.serverTimestamp(), updatedAt: FV.serverTimestamp() });
        else await col('coaches').doc(S.me.uid).update({ ...d, updatedAt: FV.serverTimestamp() });
        toast(status === 'approved' ? 'Coaching profile saved' : 'Application sent — an admin will review it', 'ok');
      } catch (err) { toast(friendlyError(err), 'error'); }
    });
    const del = $('#co-del');
    if (del) del.onclick = async () => {
      if (!(await confirmSheet(status === 'approved' ? 'Stop coaching on RUBIX?' : 'Withdraw your application?', 'You can apply again later.', 'Yes', true))) return;
      try { await col('coaches').doc(S.me.uid).delete(); toast('Done'); } catch (err) { toast(friendlyError(err), 'error'); }
    };
  };
  let last = null;
  const sig = () => { const c = coachOf(S.me.uid); return (c ? c.status + (c.rejectReason || '') : 'none') + '|' + allCourts().length + '|' + ((c && c.courtIds) || []).join(','); };
  const maybe = () => { if (!S.ready.coaches) { el.innerHTML = '<div class="loading"><span class="spin"></span></div>'; return; } const n = sig(); if (n !== last) { last = n; draw(); } };
  maybe();
  return onData(k => { if (k === 'coaches' || k === 'courts') maybe(); if (k === 'hitters' || k === 'players') { const h = $('#co-hit'); if (h && typeof coachHitterRequestsHTML === 'function') h.innerHTML = coachHitterRequestsHTML(); } });
}

/* ---------- admin: coach applications ---------- */
function adminCoachesHTML() {
  const all = Array.from(S.coaches.values());
  const pending = all.filter(c => c.status === 'pending').sort((a, b) => toMs(a.submittedAt) - toMs(b.submittedAt));
  const others = all.filter(c => c.status === 'approved' || c.status === 'suspended');
  const card = (c, actions) => {
    const p = playerById(c.uid) || { uid: c.uid, name: c.name || '—' };
    const courts = (c.courtIds || []).map(id => (courtById(id) || {}).name).filter(Boolean);
    return '<div class="card card--pad"><div class="row-flex">' + avatarHTML(p, 'sm') + '<div class="grow"><b>' + esc(p.name) + '</b><div class="muted small">' +
      (c.rate ? money(c.rate) + '/hr · ' : '') + esc(c.levels || '') + (c.submittedAt ? ' · ' + timeAgo(c.submittedAt) : '') + '</div></div>' +
      (c.status === 'suspended' ? '<span class="badge badge--red">Paused</span>' : c.status === 'approved' ? '<span class="badge badge--green">Approved</span>' : '') + '</div>' +
      '<div class="badges">' + courts.map(n => '<span class="badge">' + esc(n) + '</span>').join('') + '</div>' +
      (c.about ? '<p class="bio">' + esc(c.about) + '</p>' : '') +
      (c.phone ? '<div class="muted small mt-s">' + esc(c.phone) + '</div>' : '') +
      '<div class="btn-row mt-s">' + actions + '</div></div>';
  };
  return '<div class="sec">Waiting for approval <small>' + pending.length + '</small></div>' +
    (pending.length ? pending.map(c => card(c, '<button class="btn btn--ghost" data-act="nav" data-to="#/player/' + c.uid + '">Profile</button><button class="btn btn--danger" data-act="coach-reject" data-id="' + c.uid + '">Reject</button><button class="btn btn--primary" data-act="coach-approve" data-id="' + c.uid + '">Approve</button>')).join('') : emptyCard('whistle', 'No coach applications waiting', '')) +
    '<div class="sec">Coaches <small>' + others.length + '</small></div>' +
    others.map(c => card(c, '<button class="btn btn--ghost" data-act="nav" data-to="#/player/' + c.uid + '">Profile</button>' +
      (c.status === 'approved' ? '<button class="btn btn--danger" data-act="coach-suspend" data-id="' + c.uid + '">Pause</button>' : '<button class="btn btn--primary" data-act="coach-approve" data-id="' + c.uid + '">Reinstate</button>'))).join('');
}

Object.assign(ACT, {
  'coach-approve': async (el) => {
    try {
      await col('coaches').doc(el.dataset.id).update({ status: 'approved', reviewedBy: S.me.uid, reviewedAt: FV.serverTimestamp(), rejectReason: '' });
      tellVendor(el.dataset.id, '✅ You\'re now a verified RUBIX coach. Players who select your courts can see you and message you to book.');
      toast('Coach approved', 'ok');
    } catch (e) { toast(friendlyError(e), 'error'); }
  },
  'coach-reject': (el) => {
    const m = openSheet('<h3 class="sheet-title">Reject coach application</h3><p class="sheet-sub">The applicant sees this reason and can apply again.</p><textarea class="input mt" id="cr-reason" rows="3" maxlength="300"></textarea><button class="btn btn--danger btn--block btn--lg mt" id="cr-go">Reject</button>');
    $('#cr-go', m.el).onclick = (e) => busy(e.currentTarget, async () => {
      const reason = $('#cr-reason', m.el).value.trim();
      try {
        await col('coaches').doc(el.dataset.id).update({ status: 'rejected', rejectReason: reason, reviewedBy: S.me.uid, reviewedAt: FV.serverTimestamp() });
        tellVendor(el.dataset.id, 'Your RUBIX coach application needs changes' + (reason ? ': ' + reason : '.') + ' Update it from Me → Become a coach.');
        m.close(); toast('Application rejected');
      } catch (err) { toast(friendlyError(err), 'error'); }
    });
  },
  'coach-suspend': async (el) => {
    if (!(await confirmSheet('Pause this coach?', 'They stop showing at their courts until reinstated.', 'Pause', true))) return;
    try { await col('coaches').doc(el.dataset.id).update({ status: 'suspended', reviewedBy: S.me.uid, reviewedAt: FV.serverTimestamp() }); toast('Coach paused'); } catch (e) { toast(friendlyError(e), 'error'); }
  },
  // One-off clean-up of content older than 30 days (for content created before expireAt was added)
  'adm-cleanup': (el) => busy(el, async () => {
    if (!(await confirmSheet('Delete old content?', 'Removes posts, comments, chats and messages older than ' + RETAIN_DAYS + ' days for everyone. This can\'t be undone.', 'Delete', true))) return;
    const cutoff = firebase.firestore.Timestamp.fromMillis(Date.now() - RETAIN_MS);
    let n = 0;
    const delAll = async (docs) => { for (let i = 0; i < docs.length; i += 400) { const b = db.batch(); docs.slice(i, i + 400).forEach(d => b.delete(d.ref)); await b.commit(); n += Math.min(400, docs.length - i); } };
    try {
      const posts = await col('posts').where('createdAt', '<', cutoff).get();
      for (const p of posts.docs) { const cm = await p.ref.collection('comments').get(); await delAll(cm.docs); }
      await delAll(posts.docs);
      const chats = await col('chats').get();
      for (const c of chats.docs) {
        const old = await c.ref.collection('messages').where('createdAt', '<', cutoff).get();
        await delAll(old.docs);
        if (toMs(c.data().updatedAt) && toMs(c.data().updatedAt) < cutoff.toMillis()) { const rest = await c.ref.collection('messages').get(); await delAll(rest.docs); await c.ref.delete(); n++; }
      }
      toast('Removed ' + n + ' old item' + (n === 1 ? '' : 's'), 'ok'); logAdmin('cleanup', 'data', '', n + ' items'); if (typeof AD !== 'undefined') { AD.cleanupCount = null; renderRoute(); }
    } catch (e) { toast(friendlyError(e), 'error'); }
  })
});

/* v8.1: an approved coach of one sport adds another sport */
ACT['coach-add-sport'] = (el) => busy(el, async () => {
  try { await col('coaches').doc(S.me.uid).update({ sports: FV.arrayUnion(curSport()), updatedAt: FV.serverTimestamp() }); toast('You now coach ' + SP().name.toLowerCase() + ' on RUBIX', 'ok'); }
  catch (e) { toast(friendlyError(e), 'error'); }
});
