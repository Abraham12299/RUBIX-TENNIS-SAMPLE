/* ============================================================
   RUBIX TENNIS — core.js
   Firebase (shared DUKETENNIS project) · utilities · data layer
   · tennis scoring · ratings · auth · onboarding
   ============================================================ */

/* ---------- Firebase (same project as DUKETENNIS) ---------- */
const firebaseConfig = {
  apiKey: "AIzaSyAbWWK4e0TGCFoBQIgofxwUlgdHh1ty70o",
  authDomain: "duketennis-gh.firebaseapp.com",
  databaseURL: "https://duketennis-gh-default-rtdb.firebaseio.com",
  projectId: "duketennis-gh",
  storageBucket: "duketennis-gh.firebasestorage.app",
  messagingSenderId: "1060208106177",
  appId: "1:1060208106177:web:cb703ca666a492688b5240",
  measurementId: "G-1W1L3JMZ82"
};
// v8.6: one main admin only. Coaches approve hitters for their own courts; nobody else gets admin.
const ADMIN_EMAILS = ['abrahamsosu16@gmail.com'];

firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.firestore();
const FV = firebase.firestore.FieldValue;
try { db.enablePersistence({ synchronizeTabs: true }).catch(() => {}); } catch (e) {}

/* RUBIX keeps its own collections so DUKETENNIS data is untouched */
const COL = {
  players: 'rubix_players', presence: 'rubix_presence', requests: 'rubix_requests',
  chats: 'rubix_chats', matches: 'rubix_matches', courts: 'rubix_courts',
  posts: 'rubix_posts', reports: 'rubix_reports',
  vendors: 'rubix_vendors', listings: 'rubix_listings', coaches: 'rubix_coaches', meetups: 'rubix_meetups',
  reviews: 'rubix_reviews', communities: 'rubix_communities',
  announcements: 'rubix_announcements', adminlog: 'rubix_adminlog'
};
const col = (k) => db.collection(COL[k]);

const ACCRA = { lat: 5.6037, lng: -0.1870 };
const PRESENCE_FRESH_MS = 20 * 60 * 1000;
const REQUEST_RADIUS_KM = 25;
const LEVELS = ['1.0','1.5','2.0','2.5','3.0','3.5','4.0','4.5','5.0','5.5','6.0'];
const SURFACES = ['Hard','Clay','Grass','Indoor'];
const PLAYSTYLES = ['Baseliner','Serve & Volley','All-Court','Counterpuncher','Big Server','Doubles Specialist'];
const INTERESTS = ['Singles','Doubles','Social','Coaching','Competitive','Training'];
const CURRENCY = 'GH₵';
const SHOP_CATEGORIES = ['Rackets', 'Shoes', 'Apparel', 'Bags', 'Strings', 'Balls', 'Accessories', 'Other'];
const CONDITIONS = ['New', 'Like new', 'Good', 'Fair'];
/* Shop specs. Condition is "New" or "Thrift" (pre-owned, graded Like new / Good / Fair). */
const THRIFT_GRADES = ['Like new', 'Good', 'Fair'];
const BRANDS_BY_CAT = {
  Rackets: ['Wilson', 'Head', 'Babolat', 'Yonex', 'Prince', 'Tecnifibre', 'Dunlop', 'Bullpadel', 'Nox', 'Adidas', 'Siux', 'Selkirk', 'JOOLA', 'Franklin', 'Paddletek'],
  Shoes: ['Nike', 'Adidas', 'Asics', 'New Balance', 'Babolat', 'Head', 'Wilson', 'K-Swiss', 'Lotto', 'Diadora', 'Fila', 'Puma', 'Yonex'],
  Apparel: ['Nike', 'Adidas', 'Lacoste', 'Under Armour', 'Puma', 'Fila', 'Asics', 'New Balance', 'Head', 'Wilson', 'Babolat', 'Yonex'],
  Bags: ['Wilson', 'Head', 'Babolat', 'Yonex', 'Nike', 'Adidas', 'Tecnifibre'],
  Strings: ['Luxilon', 'Solinco', 'Babolat', 'Wilson', 'Head', 'Tecnifibre', 'Yonex', 'Prince'],
  Balls: ['Wilson', 'Head', 'Dunlop', 'Babolat', 'Slazenger', 'Penn', 'Tecnifibre', 'Bullpadel', 'Franklin', 'Onix', 'Dura Fast'],
  Accessories: ['Wilson', 'Head', 'Babolat', 'Yonex', 'Nike', 'Adidas', 'Tourna'],
  Other: []
};
const SHOE_SIZES = (() => { const a = []; for (let s = 35; s <= 48; s += 0.5) a.push(String(s)); return a; })(); // EU sizes
const APPAREL_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', 'Kids'];
const GRIPS = ['G0', 'G1', 'G2', 'G3', 'G4', 'G5'];
const GRIP_INCH = { G0: '4"', G1: '4 1/8"', G2: '4 1/4"', G3: '4 3/8"', G4: '4 1/2"', G5: '4 5/8"' };
const GENDERS = ['Men', 'Women', 'Unisex', 'Kids'];
/* Chats, messages, posts and comments disappear after 30 days.
   Each one carries an expireAt date; a Firestore TTL policy deletes it (see README),
   and the app also hides anything older than 30 days straight away. */
const RETAIN_DAYS = 30;
const RETAIN_MS = RETAIN_DAYS * 86400000;
function expireAt() { return firebase.firestore.Timestamp.fromMillis(Date.now() + RETAIN_MS); }
function isFresh(t) { const ms = toMs(t); return !ms || nowMs() - ms < RETAIN_MS; }
// DUKETENNIS coaches (matched by Gmail in the DUKETENNIS users list) — the booking contacts for the club court.
const DUKE_COACH_EMAILS = { 'abrahamsosu16@gmail.com': 'Abraham', 'abrahamsosu59@gmail.com': 'Abraham', 'duketennis4@gmail.com': 'George' };
const DUKETENNIS_URL = ''; // optional: your DUKETENNIS web address, e.g. https://yourname.github.io/DUKETENNIS/ — adds a "Book on DUKETENNIS" button
const REGIONS = ['Greater Accra','Ashanti','Central','Eastern','Western','Volta','Northern','Upper East','Upper West','Bono','Ahafo','Oti','Savannah','North East','Western North','Bono East'];

/* ============================================================
   ICONS
   ============================================================ */
const ICONS = {
  pin:'<path d="M12 21.5s7-6 7-11.5a7 7 0 1 0-14 0c0 5.5 7 11.5 7 11.5Z"/><circle cx="12" cy="10" r="2.6"/>',
  trophy:'<path d="M7.5 4h9v5.5a4.5 4.5 0 0 1-9 0V4Z"/><path d="M7.5 5.5H4.5v1.8a3.2 3.2 0 0 0 3.2 3.2M16.5 5.5h3v1.8a3.2 3.2 0 0 1-3.2 3.2"/><path d="M12 14v3.5M9 20.5h6M10.2 17.5h3.6"/>',
  ball:'<circle cx="12" cy="12" r="9"/><path d="M5.3 6.4A9 9 0 0 1 12 21M18.7 6.4A9 9 0 0 0 12 21"/>',
  user:'<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c0-3.9 3.4-6 7.5-6s7.5 2.1 7.5 6"/>',
  users:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.5 3-5.5 6.5-5.5s6.5 2 6.5 5.5"/><circle cx="17" cy="9" r="3"/><path d="M22 19c0-2.8-2.2-4.5-5-4.5"/>',
  back:'<path d="M14.5 5.5 8 12l6.5 6.5"/>',
  search:'<circle cx="11" cy="11" r="7"/><path d="M20.5 20.5 16.5 16.5"/>',
  star:'<path d="m12 3.5 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17.5l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3.5Z"/>',
  chev:'<path d="M9.5 5.5 16 12l-6.5 6.5"/>',
  plus:'<path d="M12 5.5v13M5.5 12h13"/>',
  send:'<path d="M20.5 3.5 3.5 10.5l7 2.5 2.5 7 7.5-16.5Z"/>',
  chat:'<path d="M20.5 12c0 4.1-3.8 7.4-8.5 7.4-1 0-2-.15-2.9-.42L4.5 20.5l1.3-3.6A6.9 6.9 0 0 1 3.5 12C3.5 7.9 7.3 4.6 12 4.6s8.5 3.3 8.5 7.4Z"/>',
  check:'<path d="M5 12.8 9.6 17.4 19 7.5"/>',
  calendar:'<rect x="3.5" y="5.5" width="17" height="15" rx="3.5"/><path d="M3.5 10.5h17M8.5 3.5v4M15.5 3.5v4"/>',
  bolt:'<path d="M13.5 3 5 13.5h6L10.5 21 19 10.5h-6L13.5 3Z"/>',
  shield:'<path d="M12 3.5 5 6.5v5c0 4.4 3 8 7 9.5 4-1.5 7-5.1 7-9.5v-5l-7-3Z"/><path d="m9 12 2 2 4-4"/>',
  settings:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
  undo:'<path d="M3.5 8.5h10a6.5 6.5 0 0 1 0 13H8"/><path d="M8 4 3.5 8.5 8 13"/>',
  trash:'<path d="M4.5 6.5h15M9.5 6.5V5a1.5 1.5 0 0 1 1.5-1.5h2A1.5 1.5 0 0 1 14.5 5v1.5M6.5 6.5 7.5 20a2 2 0 0 0 2 1.9h5a2 2 0 0 0 2-1.9l1-13.5"/>',
  edit:'<path d="M12 20.5h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7.5 18.5l-4 1 1-4 12-12Z"/>',
  camera:'<path d="M4.5 7.5h3l2-2.5h5l2 2.5h3a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18V9a1.5 1.5 0 0 1 1.5-1.5Z"/><circle cx="12" cy="13" r="3.5"/>',
  lock:'<rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
  compass:'<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5 5-2Z"/>',
  power:'<path d="M18.4 6.6a9 9 0 1 1-12.8 0"/><path d="M12 3v9"/>',
  image:'<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.7"/><path d="m4.5 17 5-5 4 4 3-2.5 3.5 3.5"/>',
  heart:'<path d="M12 20.5s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10.5c0 5.5-7 10-7 10Z"/>',
  share:'<circle cx="6" cy="12" r="3"/><circle cx="18" cy="6" r="3"/><circle cx="18" cy="18" r="3"/><path d="M8.5 10.5 15.5 7M8.5 13.5l7 3.5"/>',
  block:'<circle cx="12" cy="12" r="9"/><path d="m5.5 5.5 13 13"/>',
  flag:'<path d="M5 21V4M5 4h13l-2.5 4L18 12H5"/>',
  chart:'<path d="M3.5 20.5h17"/><rect x="5.5" y="12" width="3" height="6" rx="1"/><rect x="10.5" y="7" width="3" height="11" rx="1"/><rect x="15.5" y="3" width="3" height="15" rx="1"/>',
  bell:'<path d="M18 16V11a6 6 0 1 0-12 0v5l-2 3h16l-2-3ZM10 21h4"/>',
  moon:'<path d="M20 15A8 8 0 0 1 9 4a9 9 0 1 0 11 11Z"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  crown:'<path d="M3 8.5l3 9h12l3-9-5 3-4-6-4 6-5-3Z"/>',
  dots:'<circle cx="6" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="18" cy="12" r="1.5"/>',
  close:'<path d="M6 6l12 12M18 6 6 18"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 16v-4.5M12 8h.01"/>',
  whistle:'<circle cx="8.5" cy="14.5" r="5"/><path d="M12 10.5 21 6v4l-7.6 2.6"/>',
  locate:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/><circle cx="12" cy="12" r="7.5"/>',
  nav:'<path d="M3 11l19-9-9 19-2-8-8-2z"/>',
  live:'<circle cx="12" cy="12" r="2.2"/><path d="M16.2 7.8a6 6 0 0 1 0 8.4M7.8 16.2a6 6 0 0 1 0-8.4M19.1 4.9a10 10 0 0 1 0 14.2M4.9 19.1a10 10 0 0 1 0-14.2"/>',
  feed:'<rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="M7.5 8.5h9M7.5 12h9M7.5 15.5h5"/>',
  copy:'<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  bag:'<path d="M5 8h14l-1 12.5H6L5 8Z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/>',
  qr:'<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><path d="M13.5 13.5h3v3h-3zM17.5 17.5h3v3h-3zM13.5 19.5v1M19.5 13.5h1"/>',
  scan:'<path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16M4 12h16"/>',
  tag:'<path d="M3.5 12.5V4.5a1 1 0 0 1 1-1h8l8 8-9 9-8-8Z"/><circle cx="8.5" cy="8.5" r="1.5"/>',
  download:'<path d="M12 4v11M7 10.5 12 15.5l5-5M4.5 19.5h15"/>',
  filter:'<path d="M3.5 5.5h17l-6.5 7.5v5.5l-4 2v-7.5l-6.5-7.5Z"/>',
  upload:'<path d="M12 15.5V4.5M7 9l5-5 5 5M4.5 19.5h15"/>',
  megaphone:'<path d="M3.5 10v4h3l7 4.5v-13L6.5 10h-3Z"/><path d="M17 9a4 4 0 0 1 0 6M19.5 6.5a7.5 7.5 0 0 1 0 11"/>',
  inbox:'<path d="M3.5 13.5 6 5.5h12l2.5 8v5a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5v-5Z"/><path d="M3.5 13.5h5l1 2h5l1-2h5"/>',
  drag:'<circle cx="9" cy="6" r="1.3"/><circle cx="15" cy="6" r="1.3"/><circle cx="9" cy="12" r="1.3"/><circle cx="15" cy="12" r="1.3"/><circle cx="9" cy="18" r="1.3"/><circle cx="15" cy="18" r="1.3"/>',
  up:'<path d="M6 15l6-6 6 6"/>',
  down:'<path d="M6 9l6 6 6-6"/>',
  eye:'<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/>',
  community:'<circle cx="12" cy="7.5" r="3"/><circle cx="5" cy="10" r="2.3"/><circle cx="19" cy="10" r="2.3"/><path d="M6.5 20c0-3.2 2.5-5.5 5.5-5.5s5.5 2.3 5.5 5.5M1.5 18c0-2.2 1.6-3.8 3.5-3.8M22.5 18c0-2.2-1.6-3.8-3.5-3.8"/>',
  log:'<path d="M5 4.5h14v15H5z"/><path d="M8.5 9h7M8.5 12.5h7M8.5 16h4"/>',
  arrowLeft:'<path d="M19 12H5M11 6l-6 6 6 6"/>',
  grid:'<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>',
  layers:'<path d="m12 3.5 9 5-9 5-9-5 9-5Z"/><path d="m3 13.5 9 5 9-5"/>',
  store:'<path d="M4 9.5 5.5 4h13L20 9.5M4 9.5h16M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0M5.5 12v8.5h13V12M10 20.5v-5h4v5"/>',
  google:'<path d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.9h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.4Z" fill="#4285F4" stroke="none"/><path d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22Z" fill="#34A853" stroke="none"/><path d="M6.4 14c-.2-.6-.3-1.3-.3-2s.1-1.4.3-2V7.4H3.1a10 10 0 0 0 0 9.2L6.4 14Z" fill="#FBBC05" stroke="none"/><path d="M12 5.9c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.4L6.4 10c.8-2.3 3-4.1 5.6-4.1Z" fill="#EA4335" stroke="none"/>'
};
function ico(n, cls) {
  return '<svg class="ico ' + (cls || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[n] || '') + '</svg>';
}

/* ============================================================
   UTILITIES
   ============================================================ */
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const esc = (s) => s == null ? '' : String(s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
const nowMs = () => Date.now();
function toMs(t) { if (!t) return 0; if (typeof t === 'number') return t; if (t.toMillis) return t.toMillis(); if (t.toDate) return t.toDate().getTime(); const d = new Date(t); return isNaN(d) ? 0 : d.getTime(); }
function timeAgo(t) {
  const ms = toMs(t); if (!ms) return 'just now';
  const s = Math.floor((nowMs() - ms) / 1000);
  if (s < 45) return 'just now';
  if (s < 3600) return Math.floor(s / 60) + 'm ago';
  if (s < 86400) return Math.floor(s / 3600) + 'h ago';
  if (s < 604800) return Math.floor(s / 86400) + 'd ago';
  return new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}
function clock(t) { const ms = toMs(t); return ms ? new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''; }
function dateShort(t) { const ms = toMs(t); return ms ? new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : ''; }
function greeting() { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; }
function hashHue(str) { let h = 0; for (let i = 0; i < (str || '').length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0; return h % 360; }
function initials(name) { return String(name || '?').trim().split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('') || '?'; }
function firstName(p) { return ((p && p.name) || 'Player').split(' ')[0]; }
function haversineKm(a, b) {
  if (!a || !b || a.lat == null || b.lat == null) return null;
  const R = 6371, r = x => x * Math.PI / 180;
  const dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}
function fmtKm(km) { if (km == null) return ''; if (km < 1) return '~' + Math.max(100, Math.round(km * 10) * 100) + ' m'; return '~' + (km < 10 ? km.toFixed(1) : Math.round(km)) + ' km'; }
const blurCoord = (v) => +(Math.round(v / 0.002) * 0.002).toFixed(4); // ≈ 220 m grid
function levelLabel(v) { const n = parseFloat(v); if (n <= 1.5) return 'Beginner'; if (n <= 2.5) return 'Casual'; if (n <= 3.5) return 'Competitive'; if (n <= 4.5) return 'Advanced'; return 'Elite'; }
function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
function friendlyError(e) {
  if (!e) return 'Something went wrong.';
  if (e.code === 'permission-denied') return 'Permission denied — check the Firestore rules were published.';
  if (e.code === 'unavailable') return 'You appear to be offline.';
  return e.message || String(e);
}

function avatarHTML(p, size) {
  const cls = 'av ' + (size ? 'av--' + size : '');
  const uid = (p && (p.uid || p.id)) || 'x';
  const h = hashHue(uid);
  const style = '--c1:hsl(' + h + ' 70% 55%);--c2:hsl(' + ((h + 50) % 360) + ' 65% 38%)';
  const img = p && p.photo ? '<img src="' + esc(p.photo) + '" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">' : '';
  return '<div class="' + cls + '" style="' + style + '"><span class="av__ini">' + esc(initials(p && p.name)) + '</span>' + img + '</div>';
}

/* ---------- Toast ---------- */
function toast(msg, kind) {
  const root = $('#toast-root');
  const t = document.createElement('div');
  t.className = 'toast' + (kind ? ' toast--' + kind : '');
  t.textContent = msg;
  root.appendChild(t);
  requestAnimationFrame(() => t.classList.add('is-on'));
  setTimeout(() => { t.classList.remove('is-on'); setTimeout(() => t.remove(), 300); }, 2600);
}

/* ---------- Modal sheets (bottom sheet on phones, dialog on desktop) ---------- */
function openSheet(html, opts) {
  opts = opts || {};
  const root = $('#overlay-root');
  const wrap = document.createElement('div');
  wrap.className = 'modal';
  wrap.innerHTML = '<div class="modal__scrim"></div><div class="modal__card ' + (opts.wide ? 'modal__card--wide' : '') + '" role="dialog" aria-modal="true"><div class="modal__grab"></div>' + html + '</div>';
  let closed = false;
  const close = () => {
    if (closed) return; closed = true;
    wrap.classList.add('is-closing');
    document.removeEventListener('keydown', onKey);
    setTimeout(() => wrap.remove(), 200);
    if (opts.onClose) opts.onClose();
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  wrap.querySelector('.modal__scrim').addEventListener('click', close);
  document.addEventListener('keydown', onKey);
  root.appendChild(wrap);
  wrap.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) close(); });
  return { el: wrap.querySelector('.modal__card'), close };
}
function confirmSheet(title, body, okText, danger) {
  return new Promise(resolve => {
    let done = false;
    const m = openSheet(
      '<h3 class="sheet-title">' + esc(title) + '</h3>' +
      (body ? '<p class="sheet-sub">' + esc(body) + '</p>' : '') +
      '<div class="btn-row"><button class="btn btn--ghost" data-no>Cancel</button><button class="btn ' + (danger ? 'btn--danger' : 'btn--dark') + '" data-yes>' + esc(okText || 'Confirm') + '</button></div>',
      { onClose: () => { if (!done) resolve(false); } });
    m.el.querySelector('[data-yes]').onclick = () => { done = true; m.close(); resolve(true); };
    m.el.querySelector('[data-no]').onclick = () => { done = true; m.close(); resolve(false); };
  });
}
async function busy(btn, fn) {
  if (!btn) return fn();
  const html = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<span class="spin"></span>';
  try { return await fn(); } finally { btn.disabled = false; btn.innerHTML = html; }
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); }
  catch (e) { const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (er) {} ta.remove(); }
  toast('Copied');
}

/* ---------- Images ---------- */
function pickImage() {
  return new Promise((resolve) => {
    const input = $('#file-input');
    input.value = '';
    input.onchange = () => resolve(input.files && input.files[0] ? input.files[0] : null);
    input.click();
  });
}
function compressImage(file, maxSide, quality, square) {
  return new Promise((resolve, reject) => {
    if (!file || !/^image\//.test(file.type)) return reject(new Error('Please choose an image.'));
    if (file.size > 15 * 1024 * 1024) return reject(new Error('Image is too large (max 15 MB).'));
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported image.'));
      img.onload = () => {
        let sx = 0, sy = 0, sw = img.width, sh = img.height;
        if (square) { const s = Math.min(sw, sh); sx = (sw - s) / 2; sy = (sh - s) / 2; sw = sh = s; }
        const scale = Math.min(1, maxSide / Math.max(sw, sh));
        const c = document.createElement('canvas');
        c.width = Math.round(sw * scale); c.height = Math.round(sh * scale);
        c.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

/* ============================================================
   STATE + REALTIME DATA
   ============================================================ */
const S = {
  user: null,          // firebase auth user
  me: null,            // my rubix_players doc
  isAdmin: false,
  players: new Map(),  // uid -> player
  presence: new Map(), // uid -> presence
  matches: [],
  chats: [],
  openRequests: [],
  myRequests: [],
  courts: [],
  dukeClub: null,
  vendors: new Map(),  // uid -> vendor application/profile
  communities: [],     // all communities (pending ones are only acted on by their head and admins)
  myReviews: new Map(),// sourceId (match or request id) -> my review
  coaches: new Map(),  // uid -> coach application/profile
  dukeCoaches: [],     // DUKETENNIS coaches (booking contacts for the club court)
  dukeInfo: null,      // DUKETENNIS opening hours + court rates (read-only fallback for the club court)
  announcements: [],   // admin announcements (newest first)
  listings: [],
  osmCourts: [],       // nearby courts found on OpenStreetMap (not stored)
  myLoc: null,         // precise, never uploaded
  locDenied: false,
  available: false,
  ratings: { rating: new Map(), stats: new Map(), delta: new Map(), weekAgoRank: new Map() },
  unsubs: [],
  ready: { players: false }
};
const listeners = new Set();
function onData(fn) { listeners.add(fn); return () => listeners.delete(fn); }
// a screen that redraws itself while an update is being sent out must not be sent the same update again (that froze the page)
function emit(kind) { Array.from(listeners).forEach(fn => { if (!listeners.has(fn)) return; try { fn(kind); } catch (e) { console.error(e); } }); }

function playerById(uid) {
  if (!uid) return null;
  if (S.me && uid === S.me.uid) return S.me;
  return S.players.get(uid) || null;
}
/* A ban can have an end date (banUntil). After it, the player is back automatically (the rules agree). */
function banActive(p) { return !!(p && p.banned && (!p.banUntil || toMs(p.banUntil) > nowMs())); }
function banEndText(p) { const ms = p && p.banUntil ? toMs(p.banUntil) : 0; return ms ? new Date(ms).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : ''; }
/* Admin activity log (rubix_adminlog): who approved, rejected, banned or deleted what */
function logAdmin(action, kind, id, label, detail) {
  if (!S.me || !S.isAdmin) return;
  col('adminlog').add({ action, kind: kind || '', targetId: id || '', label: String(label || '').slice(0, 120), detail: String(detail || '').slice(0, 300), actorId: S.me.uid, actorName: S.me.name || '', createdAt: FV.serverTimestamp() }).catch(e => console.warn('admin log', e));
}
function isBlocked(uid) { return !!(S.me && (S.me.blocked || []).includes(uid)) || !!(playerById(uid) && (playerById(uid).blocked || []).includes(S.me && S.me.uid)); }
function presenceFresh(p) { return p && p.available && (nowMs() - toMs(p.updatedAt) < PRESENCE_FRESH_MS || !p.updatedAt); }
function isAvailable(uid) { return presenceFresh(S.presence.get(uid)); }
function playerLoc(uid) { const p = S.presence.get(uid); return p && p.lat != null ? { lat: p.lat, lng: p.lng } : null; }
function distanceTo(uid) { return haversineKm(S.myLoc, playerLoc(uid)); }

function startData() {
  stopData();
  const uid = S.user.uid;
  const add = (u) => S.unsubs.push(u);
  const warn = (what) => (err) => console.warn(what, err);

  add(col('players').onSnapshot(snap => {
    S.players.clear();
    snap.docs.forEach(d => { const p = { uid: d.id, ...d.data() }; if (p.profileComplete) S.players.set(d.id, p); });
    const mine = snap.docs.find(d => d.id === uid);
    if (mine) S.me = { uid, ...mine.data() };
    S.isAdmin = ADMIN_EMAILS.includes((S.user.email || '').toLowerCase());
    S.ready.players = true;
    if (typeof sportViewPlayers === 'function') sportViewPlayers();
    recomputeRatings();
    emit('players');
  }, warn('players')));

  add(col('presence').onSnapshot(snap => {
    S.presence.clear();
    snap.docs.forEach(d => S.presence.set(d.id, d.data()));
    if (typeof scopeData === 'function') { S.raw.presence = new Map(S.presence); scopeData(['presence']); }
    emit('presence');
  }, warn('presence')));

  add(col('matches').orderBy('createdAt', 'desc').limit(400).onSnapshot(snap => {
    S.matches = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    if (typeof scopeData === 'function') { S.raw.matches = S.matches; S.matches = S.matches.filter(inSport); }
    recomputeRatings();
    emit('matches');
  }, warn('matches')));

  let chatsSeen = null;
  add(col('chats').where('participants', 'array-contains', uid).onSnapshot(snap => {
    S.chats = snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(c => isFresh(c.updatedAt))
      .sort((a, b) => toMs(b.updatedAt) - toMs(a.updatedAt));
    const now = new Map(S.chats.map(c => [c.id, toMs(c.updatedAt)]));
    if (chatsSeen && typeof alertUser === 'function') S.chats.forEach(c => {
      if (c.lastSenderId && c.lastSenderId !== uid && toMs(c.updatedAt) > (chatsSeen.get(c.id) || 0)) {
        const p = playerById(c.lastSenderId);
        alertUser((p ? firstName(p) : 'New message') + ' · RUBIX', c.lastMessage || 'New message', 'chat-' + c.id, '#/chat/' + c.id);
      }
    });
    chatsSeen = now;
    if (typeof scopeData === 'function') { S.raw.chats = S.chats; scopeData(['chats']); }
    emit('chats');
  }, warn('chats')));

  add(col('requests').where('status', '==', 'open').onSnapshot(snap => {
    S.openRequests = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    if (typeof scopeData === 'function') { S.raw.openRequests = S.openRequests; scopeData(['requests']); }
    emit('requests');
  }, warn('open requests')));

  add(col('requests').where('fromId', '==', uid).onSnapshot(snap => {
    const prev = new Map(S.myRequests.map(r => [r.id, r.status]));
    S.myRequests = snap.docs.map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt));
    S.myRequests.forEach(r => {
      if (prev.get(r.id) === 'open' && r.status === 'accepted') emit('accepted:' + r.id);
    });
    if (typeof scopeData === 'function') { S.raw.myRequests = S.myRequests; scopeData(['myRequests']); }
    emit('myRequests');
  }, warn('my requests')));

  add(col('vendors').onSnapshot(snap => {
    S.vendors.clear();
    snap.docs.forEach(d => S.vendors.set(d.id, { uid: d.id, ...d.data() }));
    S.ready.vendors = true;
    emit('vendors');
  }, warn('vendors')));

  add(col('listings').orderBy('createdAt', 'desc').limit(300).onSnapshot(snap => {
    S.listings = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    S.ready.listings = true;
    emit('listings');
  }, warn('listings')));

  add(col('coaches').onSnapshot(snap => {
    S.coaches.clear();
    snap.docs.forEach(d => S.coaches.set(d.id, { uid: d.id, ...d.data() }));
    if (typeof scopeData === 'function') { S.raw.coaches = new Map(S.coaches); scopeData(['coaches']); }
    S.ready.coaches = true;
    emit('coaches');
  }, warn('coaches')));

  add(col('communities').onSnapshot(snap => {
    S.communities = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    if (typeof scopeData === 'function') { S.raw.communities = S.communities; scopeData(['communities']); }
    S.ready.communities = true;
    emit('communities');
  }, warn('communities')));

  add(col('reviews').where('reviewerId', '==', uid).onSnapshot(snap => {
    S.myReviews = new Map(snap.docs.map(d => [d.data().sourceId, { id: d.id, ...d.data() }]));
    S.ready.myReviews = true;
    emit('reviews');
  }, warn('reviews')));

  // DUKETENNIS coaches for the club court's booking card (read-only, from the shared users list)
  db.collection('users').where('email', 'in', Object.keys(DUKE_COACH_EMAILS)).get().then(s => {
    const seen = new Set();
    S.dukeCoaches = s.docs.map(d => ({ uid: d.id, ...d.data() }))
      .sort((a, b) => toMs(b.lastActive) - toMs(a.lastActive))
      .filter(u => { const n = DUKE_COACH_EMAILS[(u.email || '').toLowerCase()]; if (!n || seen.has(n)) return false; seen.add(n); return true; })
      .map(u => ({ uid: u.uid, name: DUKE_COACH_EMAILS[u.email.toLowerCase()], fullName: u.name || '', photo: u.photoURL || '', phone: u.phone || '', email: u.email }));
    emit('courts');
  }).catch(() => {});

  add(col('courts').onSnapshot(snap => {
    S.courts = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    if (typeof scopeData === 'function') { S.raw.courts = S.courts; scopeData(['courts']); }
    emit('courts');
  }, warn('courts')));

  // DUKETENNIS club location (read-only) shows as a court pin
  db.collection('settings').doc('club').get().then(s => {
    if (!s.exists) return;
    const d = s.data();
    S.dukeInfo = Object.assign(S.dukeInfo || { courts: [] }, { openHour: d.openHour ?? 6, closeHour: d.closeHour ?? 20, peakFrom: d.peakFrom ?? 16, peakSurcharge: Number(d.peakSurcharge) || 0 });
    if (d.locationSet) S.dukeClub = { id: 'duke', ...d, status: 'approved', duke: true };
    emit('courts');
  }).catch(() => {});
  // DUKETENNIS court rates (read-only) — shown on the club court until a coach sets RUBIX prices
  db.collection('courts').get().then(s => {
    S.dukeInfo = Object.assign(S.dukeInfo || {}, { courts: s.docs.map(d => d.data()).filter(c => c.status !== 'maintenance' && c.status !== 'deleted').map(c => ({ name: c.name || '', rate: Number(c.rate) || 0 })) });
    emit('courts');
  }).catch(() => {});

  // admin announcements (newest first)
  add(col('announcements').orderBy('createdAt', 'desc').limit(10).onSnapshot(snap => {
    S.announcements = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    emit('announcements');
  }, warn('announcements')));

  if (typeof meetupsStart === 'function') meetupsStart();

  // refresh "freshness" filters every minute
  const t = setInterval(() => emit('tick'), 60000);
  S.unsubs.push(() => clearInterval(t));
}
function stopData() { S.unsubs.forEach(u => { try { u(); } catch (e) {} }); S.unsubs = []; }

function allCourts() {
  const list = S.courts.filter(c => c.status === 'approved' || (S.isAdmin && c.status === 'pending'));
  if (S.dukeClub && (typeof courtInSport !== 'function' || courtInSport({ sports: ['tennis'] }))) {
    // the club court's RUBIX details (photos, hours, prices) live in rubix_courts/duke (status "club")
    const extra = S.courts.find(c => c.id === 'duke') || {};
    const pick = {}; ['thumb', 'photoCount', 'week', 'hours', 'prices', 'priceNote', 'surface', 'courtCount', 'lights', 'notes'].forEach(k => { if (extra[k] != null && extra[k] !== '') pick[k] = extra[k]; });
    list.unshift({ id: 'duke', name: S.dukeClub.name || 'Rolider Sports Complex', address: S.dukeClub.address || 'Accra', lat: S.dukeClub.lat, lng: S.dukeClub.lng, surface: 'Hard', courtCount: null, hours: S.dukeClub.hours, ...pick, status: 'approved', duke: true });
  }
  return list;
}
function courtById(id) {
  if (id && String(id).startsWith('osm-')) return S.osmCourts.find(c => c.id === id) || [].concat(...Object.values(S.osmBySport || {})).find(c => c.id === id) || null;
  return allCourts().find(c => c.id === id) || S.courts.find(c => c.id === id) || null;
}

/* ---------- vendors / shop ---------- */
function money(n) { const v = Number(n) || 0; return CURRENCY + ' ' + v.toLocaleString('en-GH', { maximumFractionDigits: 2 }); }
function vendorOf(uid) { return S.vendors.get(uid) || null; }
function isVendor(uid) { const v = vendorOf(uid); return !!(v && v.status === 'approved'); }
function activeListings() {
  return S.listings.filter(l => (l.status === 'active' || l.status === 'reserved') && isVendor(l.sellerId) && !isBlocked(l.sellerId));
}
function listingById(id) { return S.listings.find(l => l.id === id) || null; }
function condType(l) { return l.condType || (!l.condition || l.condition === 'New' ? 'New' : 'Thrift'); } // older listings: anything not "New" is thrift
function isSaved(id) { return !!(S.me && (S.me.saved || []).includes(id)); }

/* ---------- communities ---------- */
function communityById(id) { return S.communities.find(c => c.id === id) || null; }
function approvedCommunities() { return S.communities.filter(c => c.status === 'approved'); }
function communitiesOf(uid) { return approvedCommunities().filter(c => (c.memberIds || []).includes(uid)); }
function commRole(c, uid) {
  if (!c || !uid) return null;
  if (c.headId === uid) return 'head';
  if ((c.assistants || []).includes(uid)) return 'assistant';
  if ((c.memberIds || []).includes(uid)) return 'member';
  return null;
}
function isCommStaff(c, uid) { const r = commRole(c, uid || (S.me && S.me.uid)); return c && c.status === 'approved' && (r === 'head' || r === 'assistant'); }

/* ---------- coaches ---------- */
function coachOf(uid) { return S.coaches.get(uid) || null; }
function isCoach(uid) { const c = coachOf(uid); return !!(c && c.status === 'approved'); }
function coachesForCourt(courtId) {
  return Array.from(S.coaches.values()).filter(c => c.status === 'approved' && (c.courtIds || []).includes(courtId) && !isBlocked(c.uid))
    .map(c => ({ c, p: playerById(c.uid) || { uid: c.uid, name: c.name || 'Coach', photo: c.photo || '' } }))
    .sort((a, b) => (isAvailable(b.p.uid) ? 1 : 0) - (isAvailable(a.p.uid) ? 1 : 0) || String(a.p.name).localeCompare(b.p.name));
}
function waLink(phone, text) {
  let d = String(phone || '').replace(/\D/g, '');
  if (d.startsWith('0')) d = '233' + d.slice(1);
  if (d.length === 9) d = '233' + d;
  return d.length >= 11 ? 'https://wa.me/' + d + (text ? '?text=' + encodeURIComponent(text) : '') : '';
}

/* ---------- who can watch a live match ----------
   Everyone sees live matches with a national-team player. Otherwise you see matches
   you're in, or ones with a player you've played against before. Admins see all. */
function playedWithSet() {
  const me = S.me && S.me.uid, set = new Set();
  if (!me) return set;
  ((S.raw && S.raw.matches) || S.matches).forEach(m => { if (typeof inMatch === 'function' ? inMatch(m, me) : (m.p1 === me || m.p2 === me)) [m.p1, m.p2, m.p1b, m.p2b].forEach(u => { if (u && u !== me) set.add(u); }); });
  return set;
}
function canWatchMatch(m, played) {
  if (!m || !S.me) return false;
  const me = S.me.uid;
  if (S.isAdmin || m.p1 === me || m.p2 === me || m.p1b === me || m.p2b === me) return true;
  const a = playerById(m.p1), b = playerById(m.p2);
  if ((a && a.isNational) || (b && b.isNational)) return true;
  played = played || playedWithSet();
  return played.has(m.p1) || played.has(m.p2);
}
function watchableLive() { const pw = playedWithSet(); return S.matches.filter(m => m.status === 'live' && canWatchMatch(m, pw)); }

/* ---------- member ID ---------- */
function memberNo(uid) {
  let h = 2166136261;
  for (let i = 0; i < uid.length; i++) { h ^= uid.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  const n = String(h % 100000000).padStart(8, '0');
  return 'RBX-' + n.slice(0, 4) + '-' + n.slice(4);
}
function profileLink(uid) { return location.origin + location.pathname + '#/player/' + uid; }

/* ============================================================
   RATINGS (Elo from verified matches — nobody can edit points directly)
   ============================================================ */
const BASE_RATING = 1200;
function recomputeRatings() {
  const verified = S.matches.filter(m => m.status === 'verified' && m.winner != null)
    .sort((a, b) => toMs(a.finishedAt || a.createdAt) - toMs(b.finishedAt || b.createdAt));
  const weekAgo = nowMs() - 7 * 86400000;
  const rating = new Map(), stats = new Map(), delta = new Map();
  let weekSnapshot = null;
  const st = (uid) => { if (!stats.has(uid)) stats.set(uid, { played: 0, wins: 0, losses: 0, streak: 0, best: 0 }); return stats.get(uid); };
  verified.forEach(m => {
    if (!weekSnapshot && toMs(m.finishedAt || m.createdAt) > weekAgo) weekSnapshot = new Map(rating);
    const a = m.p1, b = m.p2;
    const ra = rating.get(a) || BASE_RATING, rb = rating.get(b) || BASE_RATING;
    const ea = 1 / (1 + Math.pow(10, (rb - ra) / 400));
    const sa = m.winner === 0 ? 1 : 0;
    const K = 32;
    const da = Math.round(K * (sa - ea));
    rating.set(a, ra + da); rating.set(b, rb - da);
    delta.set(m.id, { [a]: da, [b]: -da });
    [[a, sa === 1], [b, sa === 0]].forEach(([u, won]) => {
      const s = st(u); s.played++;
      if (won) { s.wins++; s.streak = s.streak >= 0 ? s.streak + 1 : 1; s.best = Math.max(s.best, s.streak); }
      else { s.losses++; s.streak = s.streak <= 0 ? s.streak - 1 : -1; }
    });
  });
  if (!weekSnapshot) weekSnapshot = new Map(rating);
  const rankOf = (map) => {
    const ids = Array.from(S.players.keys());
    const sorted = ids.sort((x, y) => (map.get(y) || BASE_RATING) - (map.get(x) || BASE_RATING));
    const r = new Map(); sorted.forEach((id, i) => r.set(id, i + 1)); return r;
  };
  S.ratings = { rating, stats, delta, weekAgoRank: rankOf(weekSnapshot) };
}
function ratingOf(uid) { return S.ratings.rating.get(uid) || BASE_RATING; }
function statsOf(uid) { return S.ratings.stats.get(uid) || { played: 0, wins: 0, losses: 0, streak: 0, best: 0 }; }
function generalRanking() {
  return Array.from(S.players.values()).filter(p => !banActive(p))
    .sort((a, b) => ratingOf(b.uid) - ratingOf(a.uid) || statsOf(b.uid).wins - statsOf(a.uid).wins);
}
function matchScore(me, o) { // "AI" compatibility, as in the original RUBIX
  if (!me || !o) return 0;
  let s = 0;
  s += Math.max(0, 40 - Math.abs(parseFloat(me.level) - parseFloat(o.level)) * 12);
  if (o.surface === me.surface) s += 12;
  if (o.hand !== me.hand) s += 6;
  if (o.region === me.region) s += 10;
  if (isAvailable(o.uid)) s += 12;
  const d = distanceTo(o.uid); if (d != null) s += d < 2 ? 12 : d < 6 ? 7 : d < 15 ? 3 : 0;
  s += ((me.interests || []).filter(x => (o.interests || []).includes(x)).length) * 4;
  return Math.min(99, Math.round(s));
}

/* ============================================================
   TENNIS SCORING ENGINE (sets stored as [{a,b}] — Firestore has no nested arrays)
   ============================================================ */
function newScore(bestOf, server) { return { sets: [[0, 0]], pts: [0, 0], tb: false, server: server || 0, bestOf: bestOf || 3, finished: false, winner: null, tbFirstServer: null }; }
function scoreFromDoc(d) {
  return {
    sets: (d.sets && d.sets.length ? d.sets : [{ a: 0, b: 0 }]).map(s => [s.a || 0, s.b || 0]),
    pts: [d.ptsA || 0, d.ptsB || 0], tb: !!d.tiebreak, server: d.server || 0, bestOf: d.bestOf || 3,
    finished: d.status !== 'live', winner: d.winner == null ? null : d.winner, tbFirstServer: d.tbFirstServer == null ? null : d.tbFirstServer
  };
}
function scoreToDoc(s) {
  return { sets: s.sets.map(([a, b]) => ({ a, b })), ptsA: s.pts[0], ptsB: s.pts[1], tiebreak: s.tb, server: s.server, bestOf: s.bestOf, winner: s.winner, tbFirstServer: s.tbFirstServer };
}
function scorePoint(s0, i) {
  const s = JSON.parse(JSON.stringify(s0));
  if (s.finished) return s;
  const o = 1 - i;
  s.pts[i]++;
  if (s.tb) {
    if (s.pts[i] >= 7 && s.pts[i] - s.pts[o] >= 2) winGame(s, i);
    else if ((s.pts[0] + s.pts[1]) % 2 === 1) s.server = 1 - s.server;
  } else if (s.pts[i] >= 4 && s.pts[i] - s.pts[o] >= 2) winGame(s, i);
  return s;
}
function winGame(s, i) {
  const o = 1 - i, set = s.sets[s.sets.length - 1];
  set[i]++;
  const wasTb = s.tb;
  s.pts = [0, 0]; s.tb = false;
  s.server = wasTb && s.tbFirstServer != null ? 1 - s.tbFirstServer : 1 - s.server;
  if ((set[i] >= 6 && set[i] - set[o] >= 2) || set[i] === 7) {
    const won = s.sets.filter(x => x[i] > x[o]).length;
    if (won >= Math.ceil(s.bestOf / 2)) { s.finished = true; s.winner = i; }
    else s.sets.push([0, 0]);
  } else if (set[0] === 6 && set[1] === 6) { s.tb = true; s.tbFirstServer = s.server; }
}
function pointLabel(s, i) {
  if (s.tb) return String(s.pts[i]);
  const a = s.pts[i], b = s.pts[1 - i];
  if (a >= 3 && b >= 3) return a === b ? '40' : a > b ? 'AD' : '40';
  return ['0', '15', '30', '40'][Math.min(a, 3)];
}
function scoreLine(m, perspectiveUid) {
  const s = scoreFromDoc(m);
  const flip = perspectiveUid && perspectiveUid === m.p2;
  return s.sets.filter(x => x[0] + x[1] > 0).map(x => flip ? x[1] + '-' + x[0] : x[0] + '-' + x[1]).join(' ') || '—';
}
function parseScoreText(text) { // "6-4 3-6 7-5" -> [[6,4],[3,6],[7,5]]
  const sets = String(text || '').trim().split(/[\s,]+/).filter(Boolean).map(t => t.split(/[-–:]/).map(n => parseInt(n, 10)));
  if (!sets.length || sets.some(x => x.length !== 2 || x.some(n => isNaN(n) || n < 0 || n > 20))) return null;
  return sets;
}

/* ============================================================
   CHAT HELPERS
   ============================================================ */
function dmId(a, b, sport) { sport = sport || (typeof curSport === 'function' ? curSport() : 'tennis'); return 'dm_' + [a, b].sort().join('_') + (sport === 'tennis' ? '' : '_' + sport); } // v8.2: one chat per sport
function dmPeople(id) { return String(id || '').replace(/^dm_/, '').split('_').filter(x => x !== 'padel' && x !== 'pickle'); }
async function ensureChat(otherUid) {
  const id = dmId(S.me.uid, otherUid);
  const ref = col('chats').doc(id);
  const snap = await ref.get().catch(() => null);
  if (!snap || !snap.exists) {
    await ref.set({ participants: [S.me.uid, otherUid].sort(), lastMessage: '', lastSenderId: '', updatedAt: FV.serverTimestamp(), createdAt: FV.serverTimestamp(), lastRead: {}, expireAt: expireAt() });
  }
  return id;
}
async function sendMessage(chatId, text, type) {
  const ref = col('chats').doc(chatId);
  await ref.collection('messages').add({ senderId: S.me.uid, text, type: type || 'text', createdAt: FV.serverTimestamp(), expireAt: expireAt() });
  await ref.update({ lastMessage: text.slice(0, 140), lastSenderId: S.me.uid, updatedAt: FV.serverTimestamp(), ['lastRead.' + S.me.uid]: nowMs(), expireAt: expireAt() });
}
function unreadChats() {
  if (!S.me) return 0;
  return S.chats.filter(c => c.lastSenderId && c.lastSenderId !== S.me.uid && toMs(c.updatedAt) > ((c.lastRead || {})[S.me.uid] || 0)).length;
}
function pendingConfirmations() {
  if (!S.me) return [];
  return S.matches.filter(m => m.status === 'awaiting_confirm' && (m.p1 === S.me.uid || m.p2 === S.me.uid) && m.reportedBy !== S.me.uid);
}

/* ============================================================
   THEME
   ============================================================ */
function currentTheme() { return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'; }
function setTheme(t) {
  document.documentElement.setAttribute('data-theme', t);
  try { localStorage.setItem('rubix-theme', t); } catch (e) {}
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', t === 'dark' ? '#070C16' : '#0A1220');
  emit('theme');
}

/* ============================================================
   AUTH GATE
   ============================================================ */
function gateHTML(mode) {
  return '<div class="gate">' +
    '<div class="gate__glow"></div>' +
    '<div class="gate__inner">' +
      '<img class="gate__logo gate__logo--img" src="logo.png" alt="RUBIX TENNIS">' +
      '<h1 class="gate__title">RUBIX TENNIS</h1>' +
      '<p class="gate__sub">Find a hitting partner near you in minutes.<br>Chat, play, and score your match live.</p>' +
      '<div class="gate__card">' +
        '<button class="btn btn--light btn--block btn--lg" data-act="google-signin">' + ico('google') + ' Continue with Google</button>' +
        '<div class="gate__or"><span>or use email</span></div>' +
        '<form id="emailForm" class="stack">' +
          '<input class="input input--dark" type="email" id="authEmail" placeholder="Email" autocomplete="email" required>' +
          '<input class="input input--dark" type="password" id="authPass" placeholder="Password (6+ characters)" autocomplete="' + (mode === 'signup' ? 'new-password' : 'current-password') + '" minlength="6" required>' +
          '<button class="btn btn--primary btn--block btn--lg" type="submit">' + (mode === 'signup' ? 'Create account' : 'Sign in') + '</button>' +
        '</form>' +
        '<div class="gate__links">' +
          (mode === 'signup'
            ? '<button class="link" data-act="gate-mode" data-v="signin">Have an account? Sign in</button>'
            : '<button class="link" data-act="gate-mode" data-v="signup">New here? Create account</button><button class="link" data-act="reset-pass">Forgot password?</button>') +
        '</div>' +
      '</div>' +
      '<div class="gate__foot">SAME LOGIN AS DUKETENNIS · NO ADS · EVER</div>' +
      '<p class="gate__legal">By continuing you agree to the <button class="link" data-act="privacy-open">Privacy &amp; Terms</button>.</p>' +
    '</div>' +
  '</div>';
}
function isStandalone() { return navigator.standalone === true || matchMedia('(display-mode: standalone)').matches; }
async function googleSignIn() {
  const provider = new firebase.auth.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    if (isStandalone()) return await auth.signInWithRedirect(provider);
    await auth.signInWithPopup(provider);
  } catch (e) {
    if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment'].includes(e.code)) {
      try { await auth.signInWithRedirect(provider); } catch (e2) { toast(e2.message, 'error'); }
    } else if (!['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes(e.code)) toast(e.message, 'error');
  }
}
auth.getRedirectResult().catch(e => { if (e && e.code) toast(e.message, 'error'); });

async function loadMyProfile() {
  const ref = col('players').doc(S.user.uid);
  const snap = await ref.get();
  if (snap.exists) S.me = { uid: S.user.uid, ...snap.data() };
  else S.me = null;
  S.isAdmin = ADMIN_EMAILS.includes((S.user.email || '').toLowerCase());
  // the main admin's profile carries the admin label, so hitter approvals and other admin alerts reach them
  if (S.isAdmin && S.me && S.me.role !== 'admin') { ref.update({ role: 'admin' }).then(() => { S.me.role = 'admin'; }).catch(() => {}); }
}

/* ============================================================
   ONBOARDING WIZARD (adapted from the original RUBIX flow)
   ============================================================ */
const OB = { step: 1, d: null };
function blankDraft() {
  const u = S.user || {};
  // v8.2: no sport is chosen for the player: step 1 asks
  return { sport: '', photo: u.photoURL || '', name: u.displayName || '', level: '3.5', hand: 'Right', surface: 'Hard', side: 'Either', city: '', region: 'Greater Accra', bio: '', playstyle: [], interests: [] };
}
const OB_STYLES = { tennis: PLAYSTYLES, padel: ['Wall defender', 'Net player', 'All-court', 'Lob specialist', 'Smash hunter'], pickle: ['Dinker', 'Banger', 'All-court', 'Third-shot dropper', 'Speed-up player'] };
const OB_INTERESTS = { tennis: INTERESTS, padel: INTERESTS.filter(x => x !== 'Singles'), pickle: INTERESTS };

function onboardingHTML() {
  if (!OB.d) OB.d = blankDraft();
  const d = OB.d, step = OB.step;
  const prog = [1, 2, 3, 4, 5].map(n => '<div class="ob-prog__seg ' + (n < step ? 'is-done' : n === step ? 'is-on' : '') + '"></div>').join('');
  let body = '', foot = '';
  const chips = (field, values, multi) => '<div class="chips-wrap">' + values.map(v => {
    const on = multi ? d[field].includes(v) : d[field] === v;
    return '<button type="button" class="fchip ' + (on ? 'is-on' : '') + '" data-act="ob-' + (multi ? 'toggle' : 'set') + '" data-f="' + field + '" data-v="' + esc(v) + '">' + esc(v) + (field === 'hand' ? '-handed' : '') + '</button>';
  }).join('') + '</div>';

  const SPd = d.sport && typeof SPORTS !== 'undefined' ? SPORTS[d.sport] : null;
  if (step === 1) {
    body = '<div class="eyebrow">STEP 1 OF 5</div><h1 class="ob-title">What do you play?</h1>' +
      '<p class="ob-sub">Pick your main sport. Your profile, level and players will match it. You can add the other sports later from the top of the app.</p>' +
      '<div class="sp-cards ob-sports">' + (typeof SPORT_IDS !== 'undefined' ? SPORT_IDS : []).map(s => '<button type="button" class="sp-card sp-card--' + s + (d.sport === s ? ' is-picked' : '') + '" data-act="ob-sport" data-v="' + s + '">' +
        '<span class="sp-card__court">' + sportCourtSVG(s) + '</span><span class="sp-card__txt"><b>' + esc(SPORTS[s].brand) + '</b><small>' + esc(SPORTS[s].blurb) + '</small></span>' +
        '<span class="ob-tick">' + (d.sport === s ? ico('check') : '') + '</span></button>').join('') + '</div>';
    foot = '<button class="btn btn--ghost" data-act="signout">Sign out</button><button class="btn btn--dark" data-act="ob-next"' + (d.sport ? '' : ' disabled') + '>Continue</button>';
  }
  if (step === 2) {
    body = '<div class="eyebrow">STEP 2 OF 5</div><h1 class="ob-title">Your photo &amp; name</h1>' +
      '<p class="ob-sub">A clear photo helps players recognise you at the court.</p>' +
      '<button type="button" class="ob-avatar ' + (d.photo ? 'has-photo' : '') + '" data-act="ob-photo">' +
        (d.photo ? '<img src="' + esc(d.photo) + '" alt="" referrerpolicy="no-referrer">' : ico('camera')) +
        '<span>' + (d.photo ? 'Change photo' : 'Add photo') + '</span></button>' +
      '<label class="label">Full name</label><input class="input" id="ob-name" value="' + esc(d.name) + '" placeholder="e.g. Ama Owusu" autocomplete="name" maxlength="40">';
    foot = '<button class="btn btn--ghost" data-act="ob-back">Back</button><button class="btn btn--dark" data-act="ob-next">Continue</button>';
  }
  if (step === 3 && SPd) {
    const L = SPd.level, lv = parseFloat(d.level), pct = ((lv - L.min) / (L.max - L.min)) * 100;
    body = '<div class="eyebrow">STEP 3 OF 5</div><h1 class="ob-title">Your ' + esc(SPd.name.toLowerCase()) + ' game</h1>' +
      '<p class="ob-sub">We use this to match you with ' + esc(SPd.name.toLowerCase()) + ' players at the right level. It changes as you play.</p>' +
      '<label class="label">' + (d.sport === 'tennis' ? 'Tennis level (NTRP)' : esc(SPd.name) + ' level') + '</label>' +
      '<div class="slider"><div class="slider__track"><div class="slider__fill" style="width:' + pct + '%"></div><div class="slider__thumb" style="left:' + pct + '%"></div>' +
      '<input type="range" min="' + L.min + '" max="' + L.max + '" step="' + L.step + '" value="' + d.level + '" id="ob-level" aria-label="' + esc(SPd.name) + ' level"></div>' +
      '<div class="slider__label"><b>' + lv.toFixed(1) + '</b> · ' + esc(sportLevelLabel(d.sport, lv)) + '</div></div>' +
      '<div class="sp-help">' + LEVEL_HELP[d.sport].map(([a, b]) => '<div><b>' + a + '</b><span>' + esc(b) + '</span></div>').join('') + '</div>' +
      '<label class="label">Dominant hand</label>' + chips('hand', ['Right', 'Left']) +
      (d.sport === 'tennis' ? '<label class="label">Favourite surface</label>' + chips('surface', SURFACES) : '') +
      (d.sport === 'padel' ? '<label class="label">Which side do you play?</label>' + chips('side', ['Left', 'Right', 'Either']) : '');
    foot = '<button class="btn btn--ghost" data-act="ob-back">Back</button><button class="btn btn--dark" data-act="ob-next">Continue</button>';
  }
  if (step === 4) {
    body = '<div class="eyebrow">STEP 4 OF 5</div><h1 class="ob-title">Where do you play?</h1>' +
      '<p class="ob-sub">Used to suggest nearby players and courts. Your exact location is never shown.</p>' +
      '<div class="form-row"><div><label class="label">City / area</label><input class="input" id="ob-city" value="' + esc(d.city) + '" placeholder="e.g. East Legon"></div>' +
      '<div><label class="label">Region</label><select class="input" id="ob-region">' + REGIONS.map(r => '<option ' + (d.region === r ? 'selected' : '') + '>' + r + '</option>').join('') + '</select></div></div>' +
      '<label class="label">Short bio</label><textarea class="input" id="ob-bio" maxlength="240" rows="3" placeholder="What\'s your game like? What are you looking for?">' + esc(d.bio) + '</textarea>' +
      '<label class="label">Playstyle</label>' + chips('playstyle', OB_STYLES[d.sport] || PLAYSTYLES, true) +
      '<label class="label">Looking for</label>' + chips('interests', OB_INTERESTS[d.sport] || INTERESTS, true);
    foot = '<button class="btn btn--ghost" data-act="ob-back">Back</button><button class="btn btn--dark" data-act="ob-next">Continue</button>';
  }
  if (step === 5) {
    const preview = { uid: S.user.uid, name: d.name, photo: d.photo };
    body = '<div class="eyebrow">STEP 5 OF 5</div><h1 class="ob-title">All set, ' + esc(d.name.split(' ')[0] || 'friend') + '</h1>' +
      '<p class="ob-sub">This is how other players will see you. You can edit it any time.</p>' +
      '<div class="card card--pad"><div class="row-flex">' + avatarHTML(preview, 'xl') +
        '<div class="grow"><div class="h2">' + esc(d.name) + '</div><div class="muted small">' + ico('pin', 'ico--xs') + ' ' + esc(d.city || '—') + ' · ' + esc(d.region) + '</div>' +
        '<div class="badges">' + (SPd ? '<span class="badge badge--green">' + esc(SPd.brand) + '</span>' : '') + '<span class="badge badge--green">' + (d.sport === 'tennis' ? 'NTRP ' : 'Level ') + d.level + '</span><span class="badge">' + d.hand + '-handed</span>' + (d.sport === 'tennis' ? '<span class="badge">' + d.surface + '</span>' : d.sport === 'padel' && d.side !== 'Either' ? '<span class="badge">' + d.side + ' side</span>' : '') + '</div></div></div>' +
        (d.bio ? '<p class="bio">' + esc(d.bio) + '</p>' : '') +
        '<div class="badges">' + d.playstyle.concat(d.interests).map(x => '<span class="badge">' + esc(x) + '</span>').join('') + '</div>' +
      '</div>';
    body += '<p class="muted small mt">By publishing you confirm you are ' + (typeof MIN_AGE !== 'undefined' ? MIN_AGE : 16) + ' or older (or have a parent\'s permission) and agree to the <button type="button" class="link" data-act="privacy-open">Privacy &amp; Terms</button>.</p>';
    foot = '<button class="btn btn--ghost" data-act="ob-back">Edit</button><button class="btn btn--primary" data-act="ob-finish">Publish my profile</button>';
  }
  return '<div class="onboard"><div class="onboard__inner"><div class="ob-prog">' + prog + '</div><div class="onboard__body">' + body + '</div><div class="onboard__foot">' + foot + '</div></div></div>';
}
function readOnboardingInputs() {
  const d = OB.d;
  const v = (id) => { const el = document.getElementById(id); return el ? el.value : null; };
  if (v('ob-name') != null) d.name = v('ob-name').trim();
  if (v('ob-city') != null) d.city = v('ob-city').trim();
  if (v('ob-region') != null) d.region = v('ob-region');
  if (v('ob-bio') != null) d.bio = v('ob-bio').slice(0, 240);
}
