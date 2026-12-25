/* ============================================================
   RUBIX TENNIS — courtinfo.js  (v7)
   Opening hours, prices and photos for a court.
   Who can change them: RUBIX admins, approved coaches who coach at
   that court, and the court's booking contact (managerId).
   The DUKETENNIS club court (id "duke") keeps its RUBIX details in
   rubix_courts/duke; until a coach sets them, it shows the hours and
   court rates from the DUKETENNIS booking app.
   ============================================================ */

const WEEK_DAYS = [['mon', 'Monday'], ['tue', 'Tuesday'], ['wed', 'Wednesday'], ['thu', 'Thursday'], ['fri', 'Friday'], ['sat', 'Saturday'], ['sun', 'Sunday']];
const DAY_SHORT = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' };
const PRICE_UNITS = [['hour', 'per hour'], ['session', 'per session'], ['person', 'per person'], ['day', 'per day'], ['month', 'per month']];
const PRICE_PRESETS = ['Court hire', 'Court hire (floodlit)', 'Private coaching', 'Group lesson', 'Kids class', 'Ball machine', 'Racket hire', 'Monthly membership'];
const COURT_INFO_KEYS = ['week', 'hours', 'prices', 'priceNote', 'surface', 'courtCount', 'lights', 'cover', 'notes', 'thumb', 'photoCount'];

const pad2 = (n) => String(n).padStart(2, '0');
function hm(t) { const p = String(t || '0:0').split(':').map(Number); return (p[0] || 0) * 60 + (p[1] || 0); }
function fmtTime(t) {
  const mins = hm(t), h24 = Math.floor(mins / 60) % 24, m = mins % 60;
  const h = h24 % 12 || 12, ap = h24 < 12 ? 'AM' : 'PM';
  return h + (m ? ':' + pad2(m) : '') + ' ' + ap;
}
function dayKeyOf(d) { return ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][d.getDay()]; }
function dayOpen(e) { return !!(e && !e.closed && e.o && e.c); }
function timeOptions(sel, withMidnight) {
  const out = [];
  for (let m = 0; m < 24 * 60; m += 30) out.push(pad2(Math.floor(m / 60)) + ':' + pad2(m % 60));
  if (withMidnight) out.push('24:00');
  return out.map(t => '<option value="' + t + '"' + (t === sel ? ' selected' : '') + '>' + (t === '24:00' ? 'Midnight' : fmtTime(t)) + '</option>').join('');
}

/* ---------- reading a court's details (with the DUKETENNIS fallback) ---------- */
function courtInfo(c) {
  if (!c) return { week: null, prices: [], note: '', source: '' };
  let week = c.week && WEEK_DAYS.some(([k]) => c.week[k]) ? c.week : null;
  let prices = Array.isArray(c.prices) ? c.prices.filter(p => p && p.label) : [];
  let source = '';
  if (c.duke && S.dukeInfo) {
    const d = S.dukeInfo;
    if (!week && d.openHour != null) {
      week = {};
      WEEK_DAYS.forEach(([k]) => { week[k] = { o: pad2(d.openHour) + ':00', c: pad2(d.closeHour) + ':00' }; });
      source = 'DUKETENNIS';
    }
    if (!prices.length) {
      const rates = Array.from(new Set((d.courts || []).map(x => Number(x.rate) || 0).filter(Boolean))).sort((a, b) => a - b);
      if (rates.length) {
        prices = [{ label: rates.length > 1 ? 'Court hire (from)' : 'Court hire', amount: rates[0], unit: 'hour' }];
        if (Number(d.peakSurcharge)) prices.push({ label: 'Peak hours (from ' + fmtTime(pad2(d.peakFrom) + ':00') + ')', amount: Number(d.peakSurcharge), unit: 'hour', extra: true });
        source = 'DUKETENNIS';
      }
    }
  }
  return { week, prices, note: c.priceNote || '', source };
}
function openState(week) {
  if (!week) return null;
  const now = new Date(), t = now.getHours() * 60 + now.getMinutes();
  const today = week[dayKeyOf(now)];
  if (dayOpen(today) && t >= hm(today.o) && t < hm(today.c)) return { open: true, label: 'Open now · until ' + fmtTime(today.c) };
  for (let i = 0; i < 8; i++) {
    const d = new Date(now.getTime() + i * 86400000), k = dayKeyOf(d), e = week[k];
    if (!dayOpen(e) || (i === 0 && t >= hm(e.o))) continue;
    return { open: false, label: 'Closed · opens ' + (i === 0 ? 'at ' : i === 1 ? 'tomorrow ' : DAY_SHORT[k] + ' ') + fmtTime(e.o) };
  }
  return { open: false, label: 'Closed' };
}
// "Mon–Fri · 6 AM – 9 PM", grouped where consecutive days share the same hours
function weekLines(week) {
  if (!week) return [];
  const sig = (e) => dayOpen(e) ? e.o + '-' + e.c : 'closed';
  const out = [];
  WEEK_DAYS.forEach(([k]) => {
    const e = week[k], last = out[out.length - 1];
    if (last && last.sig === sig(e)) { last.to = k; last.keys.push(k); }
    else out.push({ from: k, to: k, keys: [k], sig: sig(e), text: dayOpen(e) ? fmtTime(e.o) + ' – ' + (e.c === '24:00' ? 'Midnight' : fmtTime(e.c)) : 'Closed' });
  });
  return out.map(g => ({ days: DAY_SHORT[g.from] + (g.to !== g.from ? '–' + DAY_SHORT[g.to] : ''), text: g.text, today: g.keys.includes(dayKeyOf(new Date())), closed: g.sig === 'closed' }));
}
function hoursSummaryText(week) {
  const l = weekLines(week);
  if (!l.length) return '';
  return l.length === 1 ? (l[0].days === 'Mon–Sun' ? 'Daily ' : l[0].days + ' ') + l[0].text : l.map(x => x.days + ' ' + x.text).join(' · ');
}
function unitLabel(u) { const f = PRICE_UNITS.find(x => x[0] === u); return f ? f[1] : ''; }
function unitShort(u) { return { hour: '/hr', session: '/session', person: '/person', day: '/day', month: '/month' }[u] || ''; }
function priceFromText(c) {
  const hire = courtInfo(c).prices.filter(p => p.unit === 'hour' && !p.extra && /court/i.test(p.label));
  if (!hire.length) return '';
  return 'From ' + money(Math.min(...hire.map(p => Number(p.amount) || 0))) + '/hr';
}
function courtStatusBadge(c) {
  const st = openState(courtInfo(c).week);
  if (st) return '<span class="badge ' + (st.open ? 'badge--open' : 'badge--closed') + '">' + (st.open ? 'Open now' : 'Closed now') + '</span>';
  return c.hours ? '<span class="badge">' + esc(c.hours) + '</span>' : '';
}

/* ---------- who can manage a court ---------- */
function canManageCourt(c) {
  if (!c || c.osm || !S.me) return false;
  if (S.isAdmin) return true;
  if (!c.duke && c.status && c.status !== 'approved') return false;
  const co = coachOf(S.me.uid);
  if (co && co.status === 'approved' && (co.courtIds || []).includes(c.id)) return true;
  return !!(c.managerId && c.managerId === S.me.uid);
}
function managedCourts() { return allCourts().filter(c => !c.osm && canManageCourt(c) && (!S.isAdmin || coachCourtIds().includes(c.id))); }
function coachCourtIds() { const co = S.me && coachOf(S.me.uid); return co && co.status === 'approved' ? (co.courtIds || []) : []; }

/* ---------- court page card ---------- */
function courtHoursPricesHTML(c) {
  if (!c || c.osm) return '';
  const info = courtInfo(c), manage = canManageCourt(c);
  const st = openState(info.week), lines = weekLines(info.week);
  const has = lines.length || info.prices.length || info.note;
  const btn = manage ? '<button class="btn btn--ghost btn--sm" data-act="nav" data-to="#/court/' + c.id + '/manage">' + ico('edit') + ' Manage court</button>' : '';
  if (!has) return manage ? '<div class="sec">Hours &amp; prices</div><div class="ci-empty">' + ico('clock', 'ico--lg') + '<div><b>No hours or prices yet</b><span>Players see these on the court page and the map.</span></div><button class="btn btn--dark btn--sm" data-act="nav" data-to="#/court/' + c.id + '/manage">Add hours &amp; prices</button></div>' : '';
  return '<div class="sec sec--row"><span>Hours &amp; prices</span>' + btn + '</div>' +
    '<div class="card card--pad ci">' +
      (st ? '<div class="ci__state ' + (st.open ? 'is-open' : 'is-closed') + '"><span class="ci__dot"></span>' + esc(st.label) + '</div>' : '') +
      (lines.length ? '<div class="ci__hours">' + lines.map(l => '<div class="ci__row' + (l.today ? ' is-today' : '') + (l.closed ? ' is-closed' : '') + '"><span>' + l.days + (l.today ? ' <em>today</em>' : '') + '</span><b>' + esc(l.text) + '</b></div>').join('') + '</div>' : '') +
      (info.prices.length ? '<div class="ci__prices">' + info.prices.map(p => '<div class="ci__price"><span>' + esc(p.label) + '</span><b>' + (p.extra ? '+ ' : '') + money(p.amount) + '<small>' + unitShort(p.unit) + '</small></b></div>').join('') + '</div>' : '') +
      (info.note ? '<p class="ci__note">' + esc(info.note) + '</p>' : '') +
      (info.source ? '<p class="muted small mt-s">From the ' + info.source + ' booking app.' + (manage ? ' Tap Manage court to set RUBIX hours and prices.' : '') + '</p>' : '') +
    '</div>';
}

/* ============================================================
   COURT MANAGER (coach / court contact / admin)
   ============================================================ */
function courtManagerHTML(c, admin) {
  const info = courtInfo(c);
  const week = c.week && WEEK_DAYS.some(([k]) => c.week[k]) ? c.week : (info.source ? info.week : null);
  const dayRow = ([k, name]) => {
    const e = (week && week[k]) || { o: '06:00', c: '21:00', closed: !week };
    const open = dayOpen(e) || (!week);
    return '<div class="cm-day" data-day="' + k + '">' +
      '<label class="cm-day__name"><input type="checkbox" class="cm-open"' + (open && !(week && e.closed) ? ' checked' : '') + '><span>' + name + '</span></label>' +
      '<select class="input cm-o" aria-label="' + name + ' opens">' + timeOptions(e.o || '06:00') + '</select>' +
      '<span class="cm-to">to</span>' +
      '<select class="input cm-c" aria-label="' + name + ' closes">' + timeOptions(e.c || '21:00', true) + '</select>' +
      '<span class="cm-closed">Closed</span></div>';
  };
  const photosCard = '<section class="cm-card"><div class="cm-card__h"><h3>Photos</h3><span class="muted small">Up to ' + COURT_PHOTOS_MAX + ' · the first is the cover</span></div><div class="photos photos--lg" id="cm-photos"><div class="loading"><span class="spin"></span></div></div></section>';
  const hoursCard = '<section class="cm-card"><div class="cm-card__h"><h3>Opening hours</h3><div class="btn-row btn-row--tight"><button type="button" class="btn btn--ghost btn--sm" id="cm-copy-wk">Mon to all weekdays</button><button type="button" class="btn btn--ghost btn--sm" id="cm-copy-all">Mon to every day</button></div></div>' +
    '<div class="cm-days" id="cm-days">' + WEEK_DAYS.map(dayRow).join('') + '</div>' +
    (info.source && !(c.week && WEEK_DAYS.some(([k]) => c.week[k])) ? '<p class="muted small mt-s">Filled in from the DUKETENNIS booking app. Save to keep them on RUBIX.</p>' : '') + '</section>';
  const pricesCard = '<section class="cm-card"><div class="cm-card__h"><h3>Prices</h3><span class="muted small">' + CURRENCY + '</span></div>' +
    '<div id="cm-prices"></div>' +
    '<div class="chips-wrap mt-s" id="cm-presets">' + PRICE_PRESETS.map(p => '<button type="button" class="fchip" data-preset="' + esc(p) + '">' + ico('plus', 'ico--xs') + ' ' + esc(p) + '</button>').join('') + '</div>' +
    '<button type="button" class="btn btn--ghost btn--sm mt-s" id="cm-add-price">' + ico('plus') + ' Add another price</button>' +
    '<label class="label">Booking and payment note</label><input class="input" id="cm-pnote" maxlength="200" value="' + esc(c.priceNote || '') + '" placeholder="e.g. Pay at the front desk · Mobile Money accepted · book a day ahead"></section>';
  const specsCard = '<section class="cm-card"><div class="cm-card__h"><h3>Court details</h3></div>' +
    (admin ? '<label class="label">Court name</label><input class="input" id="cm-name" value="' + esc(c.name || '') + '"' + (c.duke ? ' disabled' : '') + '>' +
      '<label class="label">Address / landmark</label><input class="input" id="cm-addr" value="' + esc(c.address || '') + '"' + (c.duke ? ' disabled' : '') + '>' +
      (c.duke ? '<p class="muted small mt-s">Name, address and map pin come from the DUKETENNIS app (Admin → Map).</p>' : '') : '') +
    '<div class="form-row"><div><label class="label">Surface</label><select class="input" id="cm-surface">' + (typeof sportSurfaces === 'function' ? sportSurfaces().concat(c.surface && !sportSurfaces().includes(c.surface) ? [c.surface] : []) : SURFACES).map(s => '<option' + (s === (c.surface || 'Hard') ? ' selected' : '') + '>' + s + '</option>').join('') + '</select></div>' +
    '<div><label class="label">Number of courts</label><input class="input" id="cm-count" type="number" min="1" max="40" value="' + (c.courtCount || '') + '" placeholder="e.g. 4"></div></div>' +
    '<label class="row-flex mt-s small cm-check"><input type="checkbox" id="cm-lights"' + (c.lights ? ' checked' : '') + '> Floodlights for night play</label>' +
    '<label class="label">Cover</label><select class="input" id="cm-cover">' + ['Open air', 'Roofed', 'Indoor'].map(o => '<option' + (o === (c.cover || 'Open air') ? ' selected' : '') + '>' + o + '</option>').join('') + '</select>' +
    '<label class="label">Notes for players</label><textarea class="input" id="cm-notes" rows="3" maxlength="300" placeholder="Shoes, parking, changing rooms, ball machine…">' + esc(c.notes || '') + '</textarea></section>';
  const contactCard = admin && !c.duke ? '<section class="cm-card">' + courtContactFields(c) + '</section>' : '';
  return '<div class="cm-grid"><div class="cm-col">' + photosCard + hoursCard + pricesCard + '</div><div class="cm-col">' + specsCard + contactCard + '</div></div>';
}

function bindCourtManager(root, c, opts) {
  opts = opts || {};
  const info = courtInfo(c);
  const st = { prices: (Array.isArray(c.prices) && c.prices.length ? c.prices : info.source ? info.prices.filter(p => !p.extra) : []).map(p => ({ label: p.label, amount: p.amount, unit: p.unit || 'hour' })) };
  if (!st.prices.length) st.prices.push({ label: 'Court hire', amount: '', unit: 'hour' });
  let photos = null, firstPhotos = '[]';

  const priceBox = $('#cm-prices', root);
  const readPrices = () => $$('.cm-price', priceBox).map(r => ({ label: $('.cm-pl', r).value.trim(), amount: $('.cm-pa', r).value, unit: $('.cm-pu', r).value }));
  const paintPrices = () => {
    priceBox.innerHTML = st.prices.map((p, i) => '<div class="cm-price" data-i="' + i + '">' +
      '<input class="input cm-pl" maxlength="60" value="' + esc(p.label) + '" placeholder="What it is" aria-label="Price name">' +
      '<div class="cm-pa-wrap"><span>' + CURRENCY + '</span><input class="input cm-pa" type="number" min="0" step="1" inputmode="decimal" value="' + esc(p.amount) + '" placeholder="0" aria-label="Amount"></div>' +
      '<select class="input cm-pu" aria-label="Unit">' + PRICE_UNITS.map(([v, l]) => '<option value="' + v + '"' + (v === p.unit ? ' selected' : '') + '>' + l + '</option>').join('') + '</select>' +
      '<button type="button" class="icon-btn icon-btn--flat cm-px" data-i="' + i + '" aria-label="Remove price">' + ico('trash') + '</button></div>').join('') ||
      '<p class="muted small">No prices yet. Add court hire or coaching below.</p>';
  };
  paintPrices();
  priceBox.addEventListener('click', (e) => { const x = e.target.closest('.cm-px'); if (!x) return; st.prices = readPrices(); st.prices.splice(Number(x.dataset.i), 1); paintPrices(); });
  $('#cm-add-price', root).onclick = () => { st.prices = readPrices(); st.prices.push({ label: '', amount: '', unit: 'hour' }); paintPrices(); const l = $$('.cm-pl', priceBox).pop(); if (l) l.focus(); };
  $('#cm-presets', root).addEventListener('click', (e) => {
    const b = e.target.closest('[data-preset]'); if (!b) return;
    st.prices = readPrices();
    const label = b.dataset.preset, unit = /membership/i.test(label) ? 'month' : /group|kids/i.test(label) ? 'session' : 'hour';
    const empty = st.prices.find(p => !p.label && !p.amount);
    if (empty) { empty.label = label; empty.unit = unit; } else st.prices.push({ label, amount: '', unit });
    paintPrices();
    const rows = $$('.cm-price', priceBox), idx = st.prices.findIndex(p => p.label === label);
    if (rows[idx]) $('.cm-pa', rows[idx]).focus();
  });

  // opening hours
  const days = $('#cm-days', root);
  const paintDay = (row) => row.classList.toggle('is-closed', !$('.cm-open', row).checked);
  $$('.cm-day', days).forEach(paintDay);
  days.addEventListener('change', (e) => { const row = e.target.closest('.cm-day'); if (row) paintDay(row); });
  const copyMon = (keys) => {
    const mon = $('.cm-day[data-day=mon]', days);
    keys.forEach(k => { const r = $('.cm-day[data-day=' + k + ']', days); $('.cm-open', r).checked = $('.cm-open', mon).checked; $('.cm-o', r).value = $('.cm-o', mon).value; $('.cm-c', r).value = $('.cm-c', mon).value; paintDay(r); });
    toast('Copied Monday’s hours');
  };
  $('#cm-copy-wk', root).onclick = () => copyMon(['tue', 'wed', 'thu', 'fri']);
  $('#cm-copy-all', root).onclick = () => copyMon(['tue', 'wed', 'thu', 'fri', 'sat', 'sun']);
  const readWeek = () => {
    const w = {};
    for (const [k, name] of WEEK_DAYS) {
      const r = $('.cm-day[data-day=' + k + ']', days);
      if (!$('.cm-open', r).checked) { w[k] = { closed: true }; continue; }
      const o = $('.cm-o', r).value, cl = $('.cm-c', r).value;
      if (hm(cl) <= hm(o)) throw new Error(name + ': closing time must be after opening time.');
      w[k] = { o, c: cl };
    }
    return w;
  };

  // photos (rubix_courts/{id}/photos/main)
  const loadPhotos = (list) => { photos = bindCourtPhotos($('#cm-photos', root), list); firstPhotos = JSON.stringify(photos.list()); };
  col('courts').doc(c.id).collection('photos').doc('main').get()
    .then(s => loadPhotos(s.exists ? (s.data().photos || []) : (c.thumb ? [c.thumb] : [])))
    .catch(() => loadPhotos(c.thumb ? [c.thumb] : []));

  const save = async () => {
    let week;
    try { week = readWeek(); } catch (e) { toast(e.message, 'error'); return false; }
    const prices = readPrices().filter(p => p.label || p.amount).map(p => ({ label: p.label, amount: Math.max(0, Number(p.amount) || 0), unit: p.unit }));
    if (prices.some(p => !p.label)) { toast('Give every price a name.', 'error'); return false; }
    const data = {
      week, hours: hoursSummaryText(week), prices, priceNote: $('#cm-pnote', root).value.trim(),
      surface: $('#cm-surface', root).value, courtCount: parseInt($('#cm-count', root).value, 10) || null,
      lights: $('#cm-lights', root).checked, cover: ($('#cm-cover', root) || {}).value || 'Open air', notes: $('#cm-notes', root).value.trim(),
      infoUpdatedBy: S.me.uid, infoUpdatedAt: FV.serverTimestamp(), updatedAt: FV.serverTimestamp()
    };
    const pics = photos ? photos.list() : null;
    const picsChanged = pics && JSON.stringify(pics) !== firstPhotos;
    if (picsChanged) {
      const size = pics.reduce((n, p) => n + p.length, 0);
      if (size > 900000) { toast('These photos are too large together. Remove one and try again.', 'error'); return false; }
      data.thumb = pics.length ? await compressDataUrl(pics[0], 420, 0.7) : '';
      data.photoCount = pics.length;
    }
    if (opts.admin && !c.duke) {
      const name = $('#cm-name', root).value.trim();
      if (!name) { toast('Enter the court name.', 'error'); return false; }
      Object.assign(data, { name, address: $('#cm-addr', root).value.trim(), ...readCourtContact(root) });
    }
    try {
      if (c.duke) await col('courts').doc('duke').set({ ...data, status: 'club' }, { merge: true });
      else await col('courts').doc(c.id).update(data);
      if (picsChanged) { await col('courts').doc(c.id).collection('photos').doc('main').set({ photos: pics }); firstPhotos = JSON.stringify(pics); }
      if (opts.admin && typeof logAdmin === 'function') logAdmin('court-edit', 'court', c.id, c.name);
      toast('Court saved', 'ok');
      return true;
    } catch (err) { toast(friendlyError(err), 'error'); return false; }
  };
  return { save };
}

/* coach / court contact view: #/court/<id>/manage */
function mountCourtManage(el, params) {
  // courts, the club court and coach approvals load in the background: wait for them, then draw the form once
  let done = false, off = null;
  const tryDraw = () => {
    if (done) return;
    const c = courtById(params.id);
    const ready = S.ready.coaches && (params.id !== 'duke' || S.dukeClub);
    if (!c && !ready) { el.innerHTML = '<div class="loading"><span class="spin"></span></div>'; return; }
    done = true; if (off) { off(); off = null; }
    drawCourtManage(el, c);
  };
  off = onData(k => { if (['courts', 'coaches'].includes(k)) tryDraw(); });
  const t = setTimeout(() => { if (!done) { done = true; if (off) off(); drawCourtManage(el, courtById(params.id)); } }, 6000);
  tryDraw();
  return () => { clearTimeout(t); if (off) off(); };
}
function drawCourtManage(el, c) {
  if (!c) { el.innerHTML = '<div class="page">' + pageHead('Manage court', { back: true }) + emptyCard('ball', 'Court not found', '') + '</div>'; return; }
  if (!canManageCourt(c)) { el.innerHTML = '<div class="page page--narrow">' + pageHead('Manage court', { back: true }) + emptyCard('lock', 'Only this court’s coaches can change it', 'Approved RUBIX coaches who coach here, the court’s booking contact and admins can set its hours, prices and photos.') + '</div>'; return; }
  el.innerHTML = '<div class="page cm-page">' +
    '<div class="cm-head"><button class="icon-btn" data-act="back" aria-label="Back">' + ico('back') + '</button>' +
      '<div class="grow"><h1 class="cm-head__t">' + esc(c.name) + '</h1><div class="muted small">' + esc(c.address || '') + '</div>' +
      '<div class="badges">' + (c.duke ? '<span class="badge badge--dark">DUKETENNIS club court</span>' : '<span class="badge badge--green">On the RUBIX map</span>') + (S.isAdmin ? '<span class="badge">Admin</span>' : '<span class="badge">Coach</span>') + '</div></div>' +
      '<button class="btn btn--dark cm-save" id="cm-save">' + ico('check') + ' Save court</button></div>' +
    '<p class="muted small cm-lead">Players see these hours, prices and photos on the court page and on the map.</p>' +
    courtManagerHTML(c, S.isAdmin) +
    '<div class="cm-savebar"><button class="btn btn--dark btn--block btn--lg" id="cm-save2">' + ico('check') + ' Save court</button></div>' +
  '</div>';
  const mgr = bindCourtManager(el, c, { admin: S.isAdmin });
  const go = (e) => busy(e.currentTarget, async () => { if (await mgr.save()) navigate('#/court/' + c.id); });
  $('#cm-save', el).onclick = go; $('#cm-save2', el).onclick = go;
}
