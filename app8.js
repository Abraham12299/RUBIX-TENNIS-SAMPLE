/* ============================================================
   RUBIX TENNIS — app8.js (v8)
   New collections and icons · drafts that survive a refresh ·
   updates without a forced refresh · admin feature switches
   (RUBIX RALLY) · small shared helpers for the v8 screens.
   ============================================================ */
const APP_VERSION = '8.4.2';
window.ACT = window.ACT || {};
Object.assign(COL, {
  notifs: 'rubix_notifs', calls: 'rubix_calls', hitters: 'rubix_hitters',
  handles: 'rubix_handles', settings: 'rubix_settings', invites: 'rubix_invites'
});
Object.assign(ICONS, {
  refresh: '<path d="M20 11a8 8 0 0 0-14.6-4.5L4 8"/><path d="M4 3.5V8h4.5"/><path d="M4 13a8 8 0 0 0 14.6 4.5L20 16"/><path d="M20 20.5V16h-4.5"/>',
  chevDown: '<path d="M6 9.5 12 15.5l6-6"/>',
  phone: '<path d="M5 3.5h3.5l1.8 4.5-2.3 1.5a12 12 0 0 0 6.5 6.5l1.5-2.3 4.5 1.8V19a1.5 1.5 0 0 1-1.5 1.5A16.5 16.5 0 0 1 3.5 5 1.5 1.5 0 0 1 5 3.5Z"/>',
  phoneOff: '<path d="M3 13.5c4.9-4.4 13.1-4.4 18 0l-2.2 2.6-3.4-1.4-.4-2.8a10 10 0 0 0-6 0l-.4 2.8-3.4 1.4L3 13.5Z"/>',
  video: '<rect x="3" y="6.5" width="12.5" height="11" rx="2.5"/><path d="m15.5 10.5 5.5-3v9l-5.5-3"/>',
  videoOff: '<path d="M3 3l18 18"/><path d="M15.5 13.5v1.5a2.5 2.5 0 0 1-2.5 2.5H5.5A2.5 2.5 0 0 1 3 15V9a2.5 2.5 0 0 1 2.5-2.5h1.5M10 6.5h3a2.5 2.5 0 0 1 2.5 2.5v1.5l5.5-3v9"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>',
  micOff: '<path d="M3 3l18 18"/><path d="M9 9v2a3 3 0 0 0 5 2.2M15 10V6a3 3 0 0 0-5.8-1M5.5 11a6.5 6.5 0 0 0 10.6 5M18.5 11a6.4 6.4 0 0 1-.6 2.7M12 17.5V21"/>',
  speaker: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  flip: '<path d="M4 8.5A8 8 0 0 1 18.5 6M20 15.5A8 8 0 0 1 5.5 18"/><path d="M18.5 2.5V6H15M5.5 21.5V18H9"/>',
  reply: '<path d="M9.5 6 3.5 12l6 6"/><path d="M3.5 12h10a7 7 0 0 1 7 7v1"/>',
  pinned: '<path d="M9 3.5h6l-1 5 3.5 3.5h-11L10 8.5l-1-5ZM12 12v8.5"/>',
  attach: '<path d="m20 11.5-7.8 7.8a5 5 0 0 1-7-7l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4l7.8-7.8"/>',
  bellOff: '<path d="M3 3l18 18"/><path d="M8.6 4.4A6 6 0 0 1 18 9.5V14l1.5 2.5M15.5 18.5H4l2-3V10M10 21h4"/>',
  exit: '<path d="M14.5 4.5h4a1.5 1.5 0 0 1 1.5 1.5v12a1.5 1.5 0 0 1-1.5 1.5h-4"/><path d="M10 16.5 14.5 12 10 7.5M14.5 12H3.5"/>',
  groupAdd: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.5 3-5.5 6.5-5.5s6.5 2 6.5 5.5M19 8v6M16 11h6"/>',
  shareUp: '<path d="M12 15V3.5M7.5 8 12 3.5 16.5 8"/><path d="M5.5 11.5v7A1.5 1.5 0 0 0 7 20h10a1.5 1.5 0 0 0 1.5-1.5v-7"/>',
  radar: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.3"/><path d="M12 12 18.5 5.5"/>',
  gamepad: '<rect x="2.5" y="7" width="19" height="11" rx="5.5"/><path d="M7.5 10.5v4M5.5 12.5h4"/><circle cx="15.5" cy="11.5" r="1"/><circle cx="18" cy="13.5" r="1"/>'
});

/* ---------- small helpers for the v8 screens ---------- */
function x8Head(title, back, right) {
  return '<header class="x8-top"><button class="x8-iconbtn" data-act="' + (back ? 'nav' : 'back') + '"' + (back ? ' data-to="' + back + '"' : '') + ' aria-label="Back">' + ico('arrowLeft') + '</button><h1>' + title + '</h1><span class="grow"></span>' + (right || '') + '</header>';
}
function x8Empty(icon, title, sub, btn) { return '<div class="x8-empty">' + ico(icon, 'ico--lg') + '<b>' + esc(title) + '</b>' + (sub ? '<span>' + esc(sub) + '</span>' : '') + (btn || '') + '</div>'; }
function qrSVG(text, px) {
  try { const q = qrcode(0, 'M'); q.addData(text); q.make(); return q.createSvgTag({ cellSize: Math.max(2, Math.round((px || 200) / (q.getModuleCount() + 8))), margin: 4, scalable: true }); }
  catch (e) { return '<div class="x8-empty">QR code unavailable</div>'; }
}
function appLink(hash) { return location.origin + location.pathname + hash; }
async function shareLink(title, url) {
  if (navigator.share) { try { await navigator.share({ title, text: title, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  await copyText(url);
}
function downloadQR(svgHost, name) {
  const svg = svgHost && svgHost.querySelector('svg'); if (!svg) return;
  const img = new Image(), size = 720;
  img.onload = () => {
    const c = document.createElement('canvas'); c.width = c.height = size;
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, size, size); x.drawImage(img, 0, 0, size, size);
    const a = document.createElement('a'); a.href = c.toDataURL('image/png'); a.download = (name || 'rubix-qr') + '.png'; a.click();
  };
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg));
}
function randCode(n) { const a = 'abcdefghjkmnpqrstuvwxyz23456789'; return Array.from(crypto.getRandomValues(new Uint32Array(n)), v => a[v % a.length]).join(''); }

/* ============================================================
   DRAFTS — what you type survives a refresh, a crash or an update
   ============================================================ */
const DRAFTS = { key: 'rubix-drafts', restored: false, lastHash: location.hash };
function draftsAll() { try { return JSON.parse(localStorage.getItem(DRAFTS.key) || '{}'); } catch (e) { return {}; } }
function draftsSave(all) {
  const cut = nowMs() - 7 * 86400000; // drafts older than a week are dropped
  Object.keys(all).forEach(k => { if (!all[k] || all[k].t < cut) delete all[k]; });
  try { localStorage.setItem(DRAFTS.key, JSON.stringify(all)); } catch (e) {}
}
function draftKeyOf(el) {
  if (el.dataset.draft) return el.dataset.draft;
  if (!el.id || el.dataset.nodraft != null) return null;
  return 'p:' + (location.hash || '#/discover') + '|' + el.id;
}
function draftGet(key) { const d = draftsAll()[key]; return d ? d.v : ''; }
function draftSet(key, v) { const all = draftsAll(); if (v && String(v).trim()) all[key] = { v: String(v).slice(0, 5000), t: nowMs() }; else delete all[key]; draftsSave(all); }
function draftClear(key) { draftSet(key, ''); }
const draftField = (el) => el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && ['text', 'number', 'email', 'tel', 'url', 'time', 'date', ''].includes(el.type))) && el.closest('#view, .modal') && el.type !== 'password';
document.addEventListener('input', (e) => {
  const el = e.target; if (!draftField(el)) return;
  const k = draftKeyOf(el); if (!k) return;
  clearTimeout(el._dt); el._dt = setTimeout(() => draftSet(k, el.value), 450);
}, true);
/* fields of a page you left normally are forgotten; chat drafts stay (like WhatsApp) */
window.addEventListener('hashchange', () => {
  const prev = DRAFTS.lastHash || '#/discover'; DRAFTS.lastHash = location.hash;
  const all = draftsAll(); let changed = false;
  Object.keys(all).forEach(k => { if (k.startsWith('p:' + prev + '|')) { delete all[k]; changed = true; } });
  if (changed) draftsSave(all);
});
function restoreDrafts(root) {
  const all = draftsAll(); let n = 0;
  $$('input, textarea', root).forEach(el => {
    if (!draftField(el)) return;
    const k = draftKeyOf(el); if (!k || !all[k]) return;
    if (el.value && el.value !== el.defaultValue) return;
    el.value = all[k].v; el.dispatchEvent(new Event('input', { bubbles: true })); n++;
  });
  if (n) toast('Draft restored ✓', 'ok');
}
/* warn before closing the tab with unsent chat text (phones that support it) */
window.addEventListener('beforeunload', (e) => {
  const c = document.querySelector('#chatInput');
  if (c && c.value.trim() && !UPD.applying) { e.preventDefault(); e.returnValue = ''; }
});

/* ============================================================
   UPDATES — new versions download in the background and switch over
   when it is safe (app in the background, or between screens)
   ============================================================ */
const UPD = { reg: null, waiting: null, applying: false, minVersion: '' };
function verCmp(a, b) { const x = String(a || '0').split('.').map(Number), y = String(b || '0').split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); } return 0; }
function updateBusy() { return !!(window.CALL && CALL.active) || document.body.classList.contains('route-banned'); }
function applyUpdate() {
  if (!UPD.waiting || UPD.applying) return;
  UPD.applying = true;
  UPD.waiting.postMessage({ type: 'skip' });
  setTimeout(() => location.reload(), 3000); // if the browser never reports the switch
}
function paintUpdatePill() {
  let el = $('#upd-root');
  if (!el) { el = document.createElement('div'); el.id = 'upd-root'; document.body.appendChild(el); }
  el.innerHTML = UPD.waiting && !UPD.applying && S.me ? '<button class="upd-pill" data-act="upd-now">' + ico('download') + ' New version ready · Update</button>' : '';
}
ACT['upd-now'] = () => applyUpdate();
function watchUpdates(reg) {
  UPD.reg = reg;
  const ready = (w) => { UPD.waiting = w; paintUpdatePill(); if (verCmp(APP_VERSION, UPD.minVersion) < 0 && !updateBusy()) applyUpdate(); };
  if (reg.waiting && navigator.serviceWorker.controller) ready(reg.waiting);
  reg.addEventListener('updatefound', () => {
    const w = reg.installing; if (!w) return;
    w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) ready(w); });
  });
  setInterval(() => reg.update().catch(() => {}), 30 * 60000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && UPD.waiting && !updateBusy()) applyUpdate(); // switch while you're away; drafts are saved
    if (document.visibilityState === 'visible') reg.update().catch(() => {});
  });
}
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (UPD.applying) location.reload(); });
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').then(watchUpdates).catch(e => console.warn('Service worker not registered:', e)));
}
/* a "must update" version set by the admin applies at the next screen change */
window.addEventListener('hashchange', () => { if (UPD.waiting && verCmp(APP_VERSION, UPD.minVersion) < 0 && !updateBusy()) applyUpdate(); });

/* ============================================================
   FEATURE SWITCHES (admin) — RUBIX RALLY
   ============================================================ */
const FEAT = { rally: { openUntil: 0 }, app: { minVersion: '' }, loaded: false };
function featuresStart() {
  S.unsubs.push(col('settings').doc('features').onSnapshot(s => {
    const d = s.exists ? s.data() : {};
    FEAT.rally = Object.assign({ openUntil: 0 }, d.rally || {});
    FEAT.app = Object.assign({ minVersion: '' }, d.app || {});
    UPD.minVersion = FEAT.app.minVersion || '';
    FEAT.loaded = true;
    if (verCmp(APP_VERSION, UPD.minVersion) < 0) { if (UPD.waiting) { if (!updateBusy()) applyUpdate(); } else if (UPD.reg) UPD.reg.update().catch(() => {}); }
    emit('features');
  }, e => console.warn('features', e)));
  let wasOpen = null;
  const t = setInterval(() => { const o = rallyOpenToAll(); if (wasOpen !== null && o !== wasOpen) emit('features'); wasOpen = o; }, 5000); // the window closes by itself
  S.unsubs.push(() => clearInterval(t));
}
/* Phones' clocks are often a few minutes off. RUBIX checks the real time from the web server once,
   so the RALLY countdown is the same on every phone. */
const CLOCK = { skew: 0 };
function syncClock() {
  const t0 = Date.now();
  fetch(location.pathname + '?t=' + t0, { method: 'HEAD', cache: 'no-store' }).then(r => {
    const d = Date.parse(r.headers.get('date') || ''); if (!d) return;
    const t1 = Date.now(); CLOCK.skew = d + 500 - (t0 + t1) / 2; // the server's time is rounded down to the second
  }).catch(() => {});
}
syncClock(); setInterval(syncClock, 30 * 60000);
function realNow() { return Date.now() + CLOCK.skew; }
function rallyEnd() { const r = FEAT.rally || {}; const at = toMs(r.openedAt); return at && r.minutes ? at + r.minutes * 60000 : toMs(r.openUntil); }
function rallyOpenToAll() { return rallyEnd() > realNow(); }
function rallyAllowed() { return !!S.isAdmin || rallyOpenToAll(); }
function rallyLeftText() { const s = Math.max(0, Math.ceil((rallyEnd() - realNow()) / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
/* the countdown on every RALLY tile ticks every second */
setInterval(() => { const els = document.querySelectorAll('.rally-left'); if (!els.length) return; const t = rallyLeftText(); els.forEach(e => { e.textContent = t; }); }, 1000);
function rallyURL() {
  const q = new URLSearchParams({ name: (S.me && (S.me.handle || firstName(S.me))) || '', uid: (S.me && S.me.uid) || '' });
  const sp = typeof curSport === 'function' ? curSport() : 'tennis';
  return 'rally/index.html' + (sp === 'padel' || sp === 'pickle' ? '?sport=' + sp : '') + '#' + q.toString();
}
ACT['rally-open'] = () => {
  if (!rallyAllowed()) return toast('RUBIX RALLY is closed right now.', 'error');
  location.href = rallyURL();
};
function rallyTileHTML() {
  if (!S.me || !rallyAllowed()) return '';
  return '<button class="rally-tile" data-act="rally-open">' + ico('gamepad') + '<span class="grow"><b>Play RUBIX RALLY</b><small>' + (rallyOpenToAll() ? 'Open to everyone · <span class="rally-left">' + rallyLeftText() + '</span> left' : 'Admin preview · hidden from players') + '</small></span>' + ico('chev') + '</button>';
}
