/* ============================================================
   RUBIX TENNIS — data.js
   Admin → Data: export everything RUBIX needs to rebuild itself
   (players, shops, listings, coaches, courts, matches + head-to-heads,
   reviews, reports, communities) as one JSON file, and import it again.
   Documents keep their IDs, and player documents are keyed by the login
   (uid), so after an import each player sees their own profile, shop,
   matches and communities again as soon as they sign in.
   Not exported on purpose: chats, messages, feed posts and board posts
   (private and/or set to disappear), live locations, open requests.
   ============================================================ */

const EXPORT_SET = [
  { key: 'players', label: 'Players' },
  { key: 'vendors', label: 'Shops (vendors)' },
  { key: 'listings', label: 'Shop listings', sub: ['photos'] },
  { key: 'coaches', label: 'Coaches' },
  { key: 'courts', label: 'Courts', sub: ['photos'] },
  { key: 'matches', label: 'Matches' },
  { key: 'reviews', label: 'Player reviews' },
  { key: 'reports', label: 'Reports' },
  { key: 'communities', label: 'Communities', sub: ['events', 'requests'] }
];
const PHOTO_SUBS = new Set(['photos']);

function encodeVal(v) {
  if (v == null || typeof v !== 'object') return v;
  if (v instanceof firebase.firestore.Timestamp) return { __ts: v.toMillis() };
  if (v instanceof firebase.firestore.GeoPoint) return { __geo: [v.latitude, v.longitude] };
  if (Array.isArray(v)) return v.map(encodeVal);
  const o = {}; Object.keys(v).forEach(k => { o[k] = encodeVal(v[k]); }); return o;
}
function decodeVal(v) {
  if (v == null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map(decodeVal);
  if (typeof v.__ts === 'number' && Object.keys(v).length === 1) return firebase.firestore.Timestamp.fromMillis(v.__ts);
  if (Array.isArray(v.__geo) && Object.keys(v).length === 1) return new firebase.firestore.GeoPoint(v.__geo[0], v.__geo[1]);
  const o = {}; Object.keys(v).forEach(k => { o[k] = decodeVal(v[k]); }); return o;
}
function downloadFile(name, text, type) {
  const blob = new Blob([text], { type: type || 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
const stamp = () => new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');

/* head-to-head table from the exported matches (verified results only) */
function headToHeadFrom(matchRows, names) {
  const pairs = new Map();
  matchRows.forEach(r => {
    const m = r.data; if (m.status !== 'verified' || m.winner == null) return;
    const [a, b] = [m.p1, m.p2].sort(), k = a + '|' + b;
    if (!pairs.has(k)) pairs.set(k, { playerA: a, nameA: names.get(a) || m.p1Name || '', playerB: b, nameB: names.get(b) || m.p2Name || '', played: 0, winsA: 0, winsB: 0, lastPlayed: 0 });
    const p = pairs.get(k), w = m.winner === 0 ? m.p1 : m.p2;
    p.played++; if (w === a) p.winsA++; else p.winsB++;
    const t = (m.finishedAt && m.finishedAt.__ts) || (m.createdAt && m.createdAt.__ts) || 0;
    if (t > p.lastPlayed) p.lastPlayed = t;
  });
  return Array.from(pairs.values()).sort((x, y) => y.played - x.played).map(p => ({ ...p, lastPlayed: p.lastPlayed ? new Date(p.lastPlayed).toISOString() : null }));
}

async function exportAll(opts, progress) {
  const out = { app: 'RUBIX TENNIS', format: 1, project: firebaseConfig.projectId, exportedAt: new Date().toISOString(), exportedBy: S.user.email || S.user.uid,
    includesPhotos: !!opts.photos, note: 'Import from Admin → Data. Documents keep their IDs; players are keyed by their login uid.', summary: {}, collections: {} };
  for (const c of EXPORT_SET) {
    progress('Reading ' + c.label.toLowerCase() + '…');
    const snap = await col(c.key).get();
    const subs = (c.sub || []).filter(s => opts.photos || !PHOTO_SUBS.has(s));
    const rows = [];
    for (let i = 0; i < snap.docs.length; i += 25) {           // read sub-collections 25 documents at a time
      const chunk = snap.docs.slice(i, i + 25);
      const done = await Promise.all(chunk.map(async d => {
        const row = { id: d.id, data: encodeVal(d.data()) };
        for (const s of subs) {
          const ss = await d.ref.collection(s).get().catch(() => null);
          if (ss && ss.size) { row.sub = row.sub || {}; row.sub[s] = ss.docs.map(x => ({ id: x.id, data: encodeVal(x.data()) })); }
        }
        return row;
      }));
      rows.push(...done);
    }
    out.collections[COL[c.key]] = rows;
    out.summary[COL[c.key]] = rows.length;
  }
  // derived, read-only tables (ratings are always recomputed from matches, so these are for reference)
  const names = new Map((out.collections[COL.players] || []).map(r => [r.id, r.data.name || '']));
  out.headToHead = headToHeadFrom(out.collections[COL.matches] || [], names);
  out.rankings = generalRanking().map((p, i) => ({ rank: i + 1, uid: p.uid, name: p.name, rating: ratingOf(p.uid), ...statsOf(p.uid) }));
  out.summary.headToHead = out.headToHead.length;
  return out;
}

function playersCSV() {
  const cols = ['uid', 'name', 'memberNo', 'city', 'region', 'level', 'hand', 'surface', 'rating', 'played', 'wins', 'losses', 'national', 'role', 'banned', 'vendor', 'coach', 'communities', 'joined'];
  const q = (v) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const rows = Array.from(S.players.values()).sort((a, b) => a.name.localeCompare(b.name)).map(p => {
    const st = statsOf(p.uid);
    return [p.uid, p.name, memberNo(p.uid), p.city, p.region, p.level, p.hand, p.surface, ratingOf(p.uid), st.played, st.wins, st.losses, p.isNational ? 'yes' : '', p.role || 'player', p.banned ? 'yes' : '',
      isVendor(p.uid) ? vendorOf(p.uid).businessName : '', isCoach(p.uid) ? 'yes' : '', communitiesOf(p.uid).map(c => c.name).join(' / '),
      toMs(p.createdAt) ? new Date(toMs(p.createdAt)).toISOString().slice(0, 10) : ''].map(q).join(',');
  });
  return '\ufeff' + cols.join(',') + '\n' + rows.join('\n');
}

/* Import: add or update documents (never deletes). Writes go in batches under the 500-write / 10 MB limits. */
const IMPORTABLE = new Set(EXPORT_SET.map(c => COL[c.key]));
function importPlan(json) {
  if (!json || json.app !== 'RUBIX TENNIS' || !json.collections) throw new Error('This isn\'t a RUBIX export file.');
  const writes = [], counts = {};
  Object.keys(json.collections).forEach(name => {
    if (!IMPORTABLE.has(name)) return;
    (json.collections[name] || []).forEach(row => {
      if (!row || !row.id || typeof row.data !== 'object') return;
      const ref = db.collection(name).doc(String(row.id));
      writes.push({ ref, data: row.data });
      counts[name] = (counts[name] || 0) + 1;
      Object.keys(row.sub || {}).forEach(s => (row.sub[s] || []).forEach(x => {
        if (x && x.id && typeof x.data === 'object') { writes.push({ ref: ref.collection(s).doc(String(x.id)), data: x.data }); counts[name + ' › ' + s] = (counts[name + ' › ' + s] || 0) + 1; }
      }));
    });
  });
  return { writes, counts };
}
async function runImport(plan, progress) {
  let batch = db.batch(), ops = 0, bytes = 0, done = 0;
  const flush = async () => { if (!ops) return; await batch.commit(); done += ops; progress(done + ' / ' + plan.writes.length); batch = db.batch(); ops = 0; bytes = 0; };
  for (const w of plan.writes) {
    const size = JSON.stringify(w.data).length;
    if (ops >= 400 || bytes + size > 8 * 1024 * 1024) await flush();
    batch.set(w.ref, decodeVal(w.data), { merge: true });
    ops++; bytes += size;
  }
  await flush();
  return done;
}

function adminDataHTML() {
  const n = (k) => k === 'players' ? S.players.size : k === 'vendors' ? S.vendors.size : k === 'coaches' ? S.coaches.size : k === 'listings' ? S.listings.length : k === 'courts' ? S.courts.length : k === 'communities' ? S.communities.length : k === 'matches' ? S.matches.length + (S.matches.length >= 400 ? '+' : '') : '';
  return '<div class="card card--pad data-card"><div class="row-flex"><span class="sq">' + ico('download') + '</span><div class="grow"><b>Export everything</b><div class="muted small">One JSON file with the data RUBIX needs to rebuild itself.</div></div></div>' +
      '<div class="badges">' + EXPORT_SET.map(c => '<span class="badge">' + c.label + (n(c.key) !== '' ? ' · ' + n(c.key) : '') + '</span>').join('') + '<span class="badge">Head-to-heads</span><span class="badge">Rankings</span></div>' +
      '<label class="row-flex mt small"><input type="checkbox" id="dx-photos"> Include listing and court photos (much bigger file)</label>' +
      '<p class="muted small mt-s">Not included: chats, messages, feed and board posts (private and set to disappear), live locations and open play requests.</p>' +
      '<div class="btn-row mt"><button class="btn btn--dark" data-act="data-export">' + ico('download') + ' Export JSON</button><button class="btn btn--ghost" data-act="data-csv">Players (CSV)</button></div></div>' +
    '<div class="card card--pad data-card"><div class="row-flex"><span class="sq">' + ico('upload') + '</span><div class="grow"><b>Import a RUBIX export</b><div class="muted small">Adds and updates documents. Nothing is deleted.</div></div></div>' +
      '<p class="muted small mt-s">Everything keeps its ID, so players see their own profile, shop, matches and communities again when they sign in. ' +
      'To move to a new Firebase project, export the logins too (<code>firebase auth:export</code> → <code>auth:import</code>) so every player keeps the same uid.</p>' +
      '<button class="btn btn--ghost btn--block mt" data-act="data-import">' + ico('upload') + ' Choose export file…</button></div>';
}

Object.assign(ACT, {
  'data-export': (el) => busy(el, async () => {
    const photos = !!($('#dx-photos') || {}).checked;
    const t = toast; let last = 0;
    try {
      const out = await exportAll({ photos }, (msg) => { if (nowMs() - last > 1500) { last = nowMs(); t(msg); } });
      const text = JSON.stringify(out);
      downloadFile('RUBIX-export-' + stamp() + '.json', text);
      toast('Exported ' + Object.values(out.summary).reduce((a, b) => a + b, 0) + ' records (' + (text.length / 1048576).toFixed(1) + ' MB)', 'ok');
    } catch (e) { toast(friendlyError(e), 'error'); }
  }),
  'data-csv': () => { downloadFile('RUBIX-players-' + stamp() + '.csv', playersCSV(), 'text/csv;charset=utf-8'); toast('Players exported', 'ok'); },
  'data-import': () => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = 'application/json,.json';
    input.onchange = () => {
      const f = input.files && input.files[0]; if (!f) return;
      const reader = new FileReader();
      reader.onerror = () => toast('Could not read the file.', 'error');
      reader.onload = () => {
        let plan, json;
        try { json = JSON.parse(reader.result); plan = importPlan(json); } catch (e) { return toast(e.message || 'Not a valid JSON file.', 'error'); }
        if (!plan.writes.length) return toast('Nothing to import in that file.', 'error');
        const other = json.project && json.project !== firebaseConfig.projectId;
        const m = openSheet('<h3 class="sheet-title">Import RUBIX data</h3>' +
          '<p class="sheet-sub">From ' + esc(json.project || 'unknown project') + ' · exported ' + esc((json.exportedAt || '').slice(0, 16).replace('T', ' ')) + (json.exportedBy ? ' by ' + esc(json.exportedBy) : '') + '</p>' +
          (other ? '<div class="notice">This file comes from another Firebase project. Players only see their data if their logins were moved with the same uid.</div>' : '') +
          '<div class="card card--pad mt">' + Object.keys(plan.counts).map(k => '<div class="info-row"><span class="grow">' + esc(k) + '</span><b>' + plan.counts[k] + '</b></div>').join('') + '</div>' +
          '<p class="muted small mt-s">' + plan.writes.length + ' documents will be added or updated. Existing documents with the same ID are overwritten field by field. Nothing is deleted.</p>' +
          '<button class="btn btn--dark btn--block btn--lg mt" id="di-go">Import ' + plan.writes.length + ' documents</button>', { wide: true });
        $('#di-go', m.el).onclick = (e) => {
          const btn = e.currentTarget;
          busy(btn, async () => {
            try {
              const n = await runImport(plan, (p) => { btn.innerHTML = '<span class="spin"></span> ' + p; });
              m.close(); toast('Imported ' + n + ' documents', 'ok');
            } catch (err) { toast(friendlyError(err), 'error'); }
          });
        };
      };
      reader.readAsText(f);
    };
    input.click();
  }
});
