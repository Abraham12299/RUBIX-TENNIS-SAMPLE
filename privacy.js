/* ============================================================
   RUBIX TENNIS — privacy.js
   Privacy & Terms page (#/privacy) · phone alerts while RUBIX is open
   in the background (play requests, accepted requests, messages).
   Edit CONTACT_EMAIL and MIN_AGE below before launch.
   ============================================================ */
const CONTACT_EMAIL = '';   // e.g. 'hello@rubixtennis.com' — shown on the privacy page
const MIN_AGE = 16;         // minimum age to use RUBIX on your own

function privacyHTML() {
  const contact = CONTACT_EMAIL ? '<a href="mailto:' + esc(CONTACT_EMAIL) + '">' + esc(CONTACT_EMAIL) + '</a>' : 'a RUBIX admin (Me → Safety → report a problem)';
  const sec = (t, body) => '<div class="card card--pad legal"><h2>' + t + '</h2>' + body + '</div>';
  return '<div class="legal-intro"><p>RUBIX TENNIS helps players find partners, courts, coaches and gear in Ghana. This page explains, in plain words, what the app stores, who can see it, and the rules everyone agrees to. Last updated 20 December 2026.</p></div>' +
    sec('What RUBIX stores', '<ul>' +
      '<li><b>Your profile</b>: name, photo, cover, NTRP level, hand, surface, city, region, bio, playstyle and the communities you join.</li>' +
      '<li><b>Your sign-in</b>: your email address (Google or email and password, through Google Firebase). RUBIX never sees your password.</li>' +
      '<li><b>Your games</b>: matches you score or log, confirmations, ratings worked out from confirmed results, and reviews.</li>' +
      '<li><b>What you post</b>: chats, feed posts, comments, community board posts, shop listings, vendor and coach details, court suggestions and reports.</li></ul>') +
    sec('Your location', '<ul>' +
      '<li><b>Only while you are “Available”.</b> Your position is rounded to about 200 m on your phone before it is saved, and shown on the map to other signed-in players. Go offline any time; you also disappear after 20 minutes without an update.</li>' +
      '<li><b>Live route (meet-up).</b> After a play request is accepted, your exact location is shared only with that one partner, only after you tap “Share my live location”, and it stops when either of you ends the meet-up or after 3 hours.</li>' +
      '<li>Your exact location is never shown on your profile and never sold.</li></ul>') +
    sec('Who can see what', '<ul>' +
      '<li>Other players see your profile, rankings, match results, review stars and tags (not who left them), your posts and your shop.</li>' +
      '<li>Chats are visible only to the two people in them. Community boards are visible only to members.</li>' +
      '<li>RUBIX admins can see reports, private notes left with reviews, and everything needed to keep the app safe. Admins can export the app’s data (not chats or posts) to back it up.</li></ul>') +
    sec('How long we keep it', '<ul>' +
      '<li>Chats, messages, feed posts, comments and community board posts disappear after ' + RETAIN_DAYS + ' days.</li>' +
      '<li>Live locations are cleared when you go offline or a meet-up ends.</li>' +
      '<li>Delete your account any time from Me → Edit profile → Delete my RUBIX account. Your profile, availability and posts are removed. Confirmed match results stay so your opponents’ records stay correct; they show your name as it was.</li></ul>') +
    sec('Playing safe — rules for everyone', '<ul>' +
      '<li>You must be ' + MIN_AGE + ' or older to use RUBIX on your own. Younger players need a parent or guardian to manage their account.</li>' +
      '<li>Use your real name and a real photo. One account per person.</li>' +
      '<li>Meet at public courts, tell someone where you are going, and leave if anything feels wrong. Report and block anyone who makes you uncomfortable.</li>' +
      '<li>Score honestly. Logging fake results, harassment, hate, spam or scams gets accounts banned.</li></ul>') +
    sec('Buying and selling', '<ul>' +
      '<li>Vendors are approved by RUBIX admins, but sales happen directly between buyer and seller. RUBIX does not take payments or hold money and is not part of the sale.</li>' +
      '<li>Sellers must only list genuine items they have the right to sell, and describe condition honestly (New or Thrift).</li>' +
      '<li>See the item before you pay. Never send money to someone you have not met.</li></ul>') +
    sec('Your rights and contact', '<p class="small">You can see and change your profile at any time, and delete your account in the app. RUBIX aims to handle personal data in line with Ghana’s Data Protection Act, 2012 (Act 843). For questions, corrections or data requests, contact ' + contact + '.</p>' +
      '<p class="small muted mt-s">RUBIX TENNIS shares its sign-in with DUKETENNIS (same Firebase project). RUBIX’s own data is kept separately from DUKETENNIS bookings and attendance.</p>');
}
function mountPrivacy(el) {
  el.innerHTML = '<div class="page page--narrow">' + pageHead('Privacy & Terms', { back: true }) + privacyHTML() + '</div>';
}
/* shown before sign-in (no app chrome) */
ACT['privacy-open'] = () => {
  const m = openSheet('<h3 class="sheet-title">Privacy &amp; Terms</h3><div class="legal-sheet">' + privacyHTML() + '</div><button class="btn btn--dark btn--block btn--lg mt" data-close>Close</button>', { wide: true });
  return m;
};

/* ---------------- phone alerts while the app is open in the background ----------------
   Not push notifications: they only arrive while RUBIX is still open (for example in another
   tab, or minimised). Full push needs Firebase Cloud Messaging and a paid Firebase plan. */
function alertsSupported() { return 'Notification' in window; }
function alertsOn() { return alertsSupported() && Notification.permission === 'granted' && localStorage.getItem('rubix-alerts') !== 'off'; }
async function askAlerts(quiet) {
  if (!alertsSupported()) { if (!quiet) toast('This browser can\'t show alerts. Install RUBIX to your home screen and try again.', 'error'); return false; }
  if (Notification.permission === 'denied') { if (!quiet) toast('Alerts are blocked for this site — allow them in your browser settings.', 'error'); return false; }
  const p = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
  if (p === 'granted') { try { localStorage.setItem('rubix-alerts', 'on'); } catch (e) {} if (!quiet) toast('Alerts on for this phone', 'ok'); emit('theme'); return true; }
  return false;
}
function alertUser(title, body, tag, hash) {
  if (!alertsOn() || document.visibilityState === 'visible') return;
  const opts = { body: body || '', tag: tag || 'rubix', icon: 'icon-192.png', badge: 'favicon-32.png', data: { hash: hash || '#/discover' }, renotify: true, vibrate: [120, 60, 120] };
  const plain = () => { try { const n = new Notification(title, opts); n.onclick = () => { window.focus(); if (hash) navigate(hash); n.close(); }; } catch (e) {} };
  if ('serviceWorker' in navigator && navigator.serviceWorker.controller) navigator.serviceWorker.ready.then(reg => reg.showNotification(title, opts)).catch(plain);
  else plain();
}
ACT['alerts-toggle'] = async () => {
  if (alertsOn()) { try { localStorage.setItem('rubix-alerts', 'off'); } catch (e) {} toast('Alerts off for this phone'); emit('theme'); return; }
  await askAlerts(false);
};
/* the service worker asks the page to open the right screen when an alert is tapped */
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', (e) => { if (e.data && e.data.type === 'open' && e.data.hash) navigate(e.data.hash); });
