/* RUBIX RALLY gate — only RUBIX admins can play, unless an admin has opened RALLY to everyone
   (Admin → Features → "Open to everyone for 5 minutes"). When the time runs out, matches already
   being played finish first; then RALLY closes. Your RUBIX username is filled in for you. */
(function () {
  const ADMIN_EMAILS = ['abrahamsosu16@gmail.com', 'abrahamsosu59@gmail.com', 'duketennis4@gmail.com'];
  const isPad = /controller\.html/.test(location.pathname);
  const cfg = {
    apiKey: 'AIzaSyAbWWK4e0TGCFoBQIgofxwUlgdHh1ty70o', authDomain: 'duketennis-gh.firebaseapp.com', projectId: 'duketennis-gh',
    storageBucket: 'duketennis-gh.firebasestorage.app', messagingSenderId: '1060208106177', appId: '1:1060208106177:web:cb703ca666a492688b5240'
  };
  const G = { admin: false, end: 0, user: null, ready: false, closed: null, skew: 0 };
  // phones' clocks can be minutes off: use the web server's time so the countdown matches every phone
  (function sync() { const t0 = Date.now(); fetch('index.html?t=' + t0, { method: 'HEAD', cache: 'no-store' }).then(r => { const d = Date.parse(r.headers.get('date') || ''); if (d) G.skew = d + 500 - (t0 + Date.now()) / 2; }).catch(() => {}); })();
  const now = () => Date.now() + G.skew;
  const css = '#rgate{position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;padding:24px;background:radial-gradient(120% 80% at 50% 0%,#15563F,#0B3D2E 60%,#06251B);color:#fff;font:600 16px/1.4 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;text-align:center}' +
    '#rgate .b{max-width:360px}#rgate h1{font-size:26px;margin:12px 0 6px}#rgate p{opacity:.85;font-weight:500;margin:0 0 18px}#rgate a{display:inline-block;background:#C7F464;color:#0B3D2E;text-decoration:none;font-weight:800;padding:13px 22px;border-radius:999px}' +
    '#rgate .s{width:34px;height:34px;border-radius:50%;border:4px solid rgba(255,255,255,.25);border-top-color:#C7F464;animation:rg 1s linear infinite;margin:0 auto}@keyframes rg{to{transform:rotate(360deg)}}' +
    '#rtime{position:fixed;left:50%;transform:translateX(-50%);top:8px;z-index:99998;background:rgba(11,61,46,.9);color:#C7F464;font:700 12px system-ui,sans-serif;padding:5px 12px;border-radius:999px;pointer-events:none}';
  document.head.insertAdjacentHTML('beforeend', '<style>' + css + '</style>');
  const box = document.createElement('div'); box.id = 'rgate';
  const show = (html) => { box.innerHTML = '<div class="b">' + html + '</div>'; if (!box.isConnected) document.body.appendChild(box); };
  const hide = () => box.remove();
  show('<div class="s"></div><p style="margin-top:14px">Opening RUBIX RALLY…</p>');

  /* name from RUBIX (#name=…&uid=…) */
  function useName(n) {
    n = String(n || '').replace(/\s+/g, ' ').trim().slice(0, 14);
    if (!n) return;
    try {
      if (isPad) { const p = JSON.parse(localStorage.getItem('rubixPad') || '{}'); p.name = n; localStorage.setItem('rubixPad', JSON.stringify(p)); const i = document.getElementById('name'); if (i && !i.value) i.value = n; }
      else if (typeof S !== 'undefined' && S && S.name !== n) { S.name = n; if (typeof save === 'function') save(); if (typeof topBar === 'function' && !document.getElementById('menu').classList.contains('hide')) topBar(); }
    } catch (e) {}
  }
  const hp = new URLSearchParams(location.hash.slice(1));
  if (hp.get('name')) { if (isPad) useName(hp.get('name')); else window.addEventListener('load', () => useName(hp.get('name'))); }

  const playing = () => { try { return !isPad && ((typeof M !== 'undefined' && M) || (typeof PARTY !== 'undefined' && PARTY.playing)); } catch (e) { return false; } };
  const left = () => { const s = Math.max(0, Math.ceil((G.end - now()) / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  function check() {
    if (!G.ready) return;
    const open = G.end > now();
    let t = document.getElementById('rtime');
    if (!G.admin && open) { if (!t) { t = document.createElement('div'); t.id = 'rtime'; document.body.appendChild(t); } t.textContent = 'RUBIX RALLY open for everyone · ' + left(); }
    else if (t) t.remove();
    if (G.admin || open) { hide(); G.closed = null; return; }
    if (playing()) { if (t) t.remove(); return; } // the match in progress finishes first
    show('<div style="font-size:44px">🎾</div><h1>RUBIX RALLY is closed</h1><p>It opens when a RUBIX admin is showing it off. Ask at the court, or check back later.</p><a href="../index.html#/discover">Back to RUBIX TENNIS</a>');
  }

  const load = (src) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
  const base = 'https://www.gstatic.com/firebasejs/10.7.1/';
  load(base + 'firebase-app-compat.js').then(() => Promise.all([load(base + 'firebase-auth-compat.js'), load(base + 'firebase-firestore-compat.js')])).then(() => {
    if (!firebase.apps.length) firebase.initializeApp(cfg);
    firebase.auth().onAuthStateChanged(async (u) => {
      G.user = u;
      if (!u) { G.ready = true; show('<div style="font-size:44px">🎾</div><h1>Sign in first</h1><p>RUBIX RALLY is part of RUBIX TENNIS. Sign in there, then open RALLY again.</p><a href="../index.html">Open RUBIX TENNIS</a>'); return; }
      const db = firebase.firestore();
      let role = '', claim = false, me = null;
      try { claim = !!(await u.getIdTokenResult()).claims.admin; } catch (e) {}
      try { const s = await db.collection('rubix_players').doc(u.uid).get(); me = s.exists ? s.data() : null; role = me && me.role; } catch (e) {}
      G.admin = claim || role === 'admin' || ADMIN_EMAILS.includes((u.email || '').toLowerCase());
      if (!hp.get('name') && me) { const n = me.handle || String(me.name || '').split(' ')[0]; if (document.readyState === 'complete') useName(n); else window.addEventListener('load', () => useName(n)); }
      db.collection('rubix_settings').doc('features').onSnapshot(s => {
        const d = s.exists ? s.data() : {};
        const r = d.rally || {}, ms = (v) => v && v.toMillis ? v.toMillis() : Number(v) || 0;
        G.end = ms(r.openedAt) && r.minutes ? ms(r.openedAt) + r.minutes * 60000 : ms(r.openUntil);
        G.ready = true; check();
      }, () => { G.ready = true; check(); });
    });
  }).catch(() => show('<h1>No connection</h1><p>RUBIX RALLY needs the internet to check it is open. Try again.</p><a href="">Try again</a>'));
  setInterval(check, 1000);
})();
