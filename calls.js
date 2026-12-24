/* ============================================================
   RUBIX TENNIS — calls.js (v8)
   WhatsApp-style 1:1 voice and video calls (WebRTC).
   Ringing and call set-up go through Firestore (rubix_calls);
   the sound and video go phone-to-phone, encrypted. When phones
   can't reach each other directly, a Cloudflare TURN relay (free,
   set up in Supabase) carries the call. The person you call gets a
   push alert even when RUBIX is closed.
   ============================================================ */
const RING_MS = 40000;
const CALL = { active: null, pc: null, local: null, remote: null, unsubs: [], timer: null, ringTimer: null, startAt: 0, muted: false, camOff: false, facing: 'user', poor: false, ringAudio: null, ice: null, iceAt: 0, seenIncoming: new Set(), negN: 0 };
window.CALL = CALL;

async function iceServers() {
  if (CALL.ice && nowMs() - CALL.iceAt < 6 * 3600000) return CALL.ice;
  let list = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
  // v8.2.1: free relay from Metered (Open Relay), set in config.js: meteredApp + meteredKey. No card needed.
  const C = window.RUBIX_CONFIG || {};
  const mApp = String(C.meteredApp || '').trim().replace(/^https?:\/\//, '').replace(/\.metered\.live.*$/, '').replace(/[^\w-]/g, '');
  const mKey = String(C.meteredKey || '').trim().replace(/^["']|["']$/g, '');
  if (mApp && mKey) {
    try {
      const r = await fetch('https://' + mApp + '.metered.live/api/v1/turn/credentials?apiKey=' + encodeURIComponent(mKey));
      const j = r.ok ? await r.json() : null;
      if (Array.isArray(j) && j.length) { CALL.ice = j.concat(list); CALL.iceAt = nowMs(); return CALL.ice; }
      console.warn('metered relay', r.status);
    } catch (e) { console.warn('metered relay', e.message); }
  }
  if (typeof sbReady === 'function' && sbReady()) {
    try { const r = await sbCall('turn', {}); if (r && r.iceServers) list = [].concat(r.iceServers); } catch (e) { console.warn('turn', e.message); }
  }
  CALL.ice = list; CALL.iceAt = nowMs();
  return list;
}

/* ---------- call history + incoming calls ---------- */
function callsStart() {
  S.calls = [];
  S.unsubs.push(col('calls').where('participants', 'array-contains', S.me.uid).limit(60).onSnapshot(snap => {
    S.calls = snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(c => isFresh(c.createdAt)).sort((a, b) => (toMs(b.createdAt) || nowMs()) - (toMs(a.createdAt) || nowMs()));
    const ring = S.calls.find(c => c.to === S.me.uid && c.status === 'ringing' && nowMs() - (toMs(c.createdAt) || nowMs()) < RING_MS);
    if (ring && !CALL.seenIncoming.has(ring.id)) {
      CALL.seenIncoming.add(ring.id);
      if (CALL.active) col('calls').doc(ring.id).update({ status: 'busy', endedAt: FV.serverTimestamp() }).catch(() => {});
      else showIncoming(ring);
    }
    // the caller hung up (or it timed out) while it was still ringing here
    if (CALL.incoming && !CALL.active) { const cur = S.calls.find(c => c.id === CALL.incoming.id); if (cur && cur.status !== 'ringing') { CALL.incoming = null; stopTone(); paintCall(); } }
    emit('calls');
  }, e => console.warn('calls', e)));
}
function callPartner(c) { return c.from === S.me.uid ? c.to : c.from; }
function callDur(c) { const s = Math.round((toMs(c.endedAt) - toMs(c.acceptedAt)) / 1000); return s > 0 ? (s >= 60 ? Math.round(s / 60) + ' min' : s + ' s') : ''; }
function callsListHTML() {
  const list = (S.calls || []).filter(c => typeof inSport !== 'function' || inSport(c));
  if (!list.length) return x8Empty('phone', 'No calls yet', 'Call a player from your chat once you have messaged each other.');
  return list.map(c => {
    const other = playerById(callPartner(c)) || { uid: callPartner(c), name: 'Player' };
    const out = c.from === S.me.uid, missed = !out && (c.status === 'missed' || c.status === 'busy');
    const label = (missed ? 'Missed ' : out ? 'Outgoing ' : 'Incoming ') + (c.kind === 'video' ? 'video' : 'voice') + (callDur(c) ? ' · ' + callDur(c) : '') + ' · ' + timeAgo(c.createdAt);
    return '<div class="x8-chatrow x8-callrow">' + avatarHTML(other, 'md') + '<span class="grow">' + nameHTML(other) +
      '<span class="x8-callrow__l' + (missed ? ' is-missed' : '') + '">' + ico(out ? 'send' : 'phone', 'ico--xs') + ' ' + label + '</span></span>' +
      '<button class="x8-iconbtn" data-act="call-start" data-id="' + other.uid + '" data-kind="' + (c.kind || 'voice') + '" aria-label="Call back">' + ico(c.kind === 'video' ? 'video' : 'phone') + '</button></div>';
  }).join('');
}
function markCallsSeen() { (S.calls || []).filter(c => c.to === S.me.uid && c.status === 'missed' && !c.seen).forEach(c => col('calls').doc(c.id).update({ seen: true }).catch(() => {})); }

/* ---------- media + connection ---------- */
async function getMedia(kind) {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('This browser can\'t make calls. Try Chrome or Safari.');
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: kind === 'video' ? { facingMode: CALL.facing, width: { ideal: 640 }, height: { ideal: 480 } } : false });
  } catch (e) {
    throw new Error(e.name === 'NotAllowedError' ? 'Allow the microphone' + (kind === 'video' ? ' and camera' : '') + ' for RUBIX, then try again.' : 'Could not start the ' + (kind === 'video' ? 'camera' : 'microphone') + ': ' + e.message);
  }
}
async function makePC(callId, mySide) {
  const pc = new RTCPeerConnection({ iceServers: await iceServers(), iceCandidatePoolSize: 2 });
  const ref = col('calls').doc(callId);
  const mine = ref.collection(mySide === 'from' ? 'c_from' : 'c_to'), theirs = ref.collection(mySide === 'from' ? 'c_to' : 'c_from');
  pc.onicecandidate = e => { if (e.candidate) mine.add(e.candidate.toJSON()).catch(() => {}); };
  CALL.remote = new MediaStream();
  pc.ontrack = e => { e.streams[0] ? e.streams[0].getTracks().forEach(t => { if (!CALL.remote.getTracks().includes(t)) CALL.remote.addTrack(t); }) : CALL.remote.addTrack(e.track); paintCall(); attachMedia(); };
  pc.onconnectionstatechange = () => {
    const s = pc.connectionState;
    if (s === 'connected' && !CALL.startAt) { CALL.startAt = nowMs(); paintCall(); }
    CALL.poor = s === 'disconnected' || s === 'failed';
    if (s === 'connected') CALL.poor = false;
    if (s === 'failed' && mySide === 'from' && !CALL.retried) {
      CALL.retried = true;
      (async () => { try { const o = await pc.createOffer({ iceRestart: true }); await pc.setLocalDescription(o); await ref.update({ reneg: { by: S.me.uid, type: 'offer', sdp: o.sdp, n: ++CALL.negN } }); } catch (e) { console.warn('retry', e); } })();
    }
    paintCall();
  };
  pc.onnegotiationneeded = async () => {
    if (!CALL.startAt || pc.signalingState !== 'stable') return; // the first offer/answer is done by hand
    try { const o = await pc.createOffer(); await pc.setLocalDescription(o); await ref.update({ reneg: { by: S.me.uid, type: 'offer', sdp: o.sdp, n: ++CALL.negN } }); } catch (e) { console.warn('reneg', e); }
  };
  // Routes from the other phone can arrive before its offer/answer has been read: keep them and add them afterwards.
  const waiting = [];
  const addRoute = (c) => pc.addIceCandidate(new RTCIceCandidate(c)).catch(e => console.warn('route', e && e.message));
  CALL.flushRoutes = () => { while (waiting.length && pc.remoteDescription) addRoute(waiting.shift()); };
  CALL.unsubs.push(theirs.onSnapshot(s => s.docChanges().forEach(ch => {
    if (ch.type !== 'added') return;
    if (pc.remoteDescription) addRoute(ch.doc.data()); else waiting.push(ch.doc.data());
  })));
  return pc;
}

/* ---------- start / answer / end ---------- */
async function startCall(otherUid, kind) {
  if (CALL.active) return toast('You are already in a call.', 'error');
  if (isBlocked(otherUid)) return toast('You can\'t call this player.', 'error');
  const other = playerById(otherUid);
  const ref = col('calls').doc();
  CALL.active = { id: ref.id, from: S.me.uid, to: otherUid, kind, status: 'calling', mine: 'from' };
  paintCall();
  try {
    CALL.local = await getMedia(kind);
    CALL.pc = await makePC(ref.id, 'from');
    CALL.local.getTracks().forEach(t => CALL.pc.addTrack(t, CALL.local));
    const offer = await CALL.pc.createOffer(); await CALL.pc.setLocalDescription(offer);
    await ref.set({ from: S.me.uid, to: otherUid, participants: [S.me.uid, otherUid], kind, sport: typeof curSport === 'function' ? curSport() : 'tennis', status: 'ringing', offer: { type: offer.type, sdp: offer.sdp }, createdAt: FV.serverTimestamp(), expireAt: expireAt() });
    CALL.active.status = 'ringing';
    notify([otherUid], { kind: 'call', title: (kind === 'video' ? 'Video call' : 'Voice call') + ' · ' + uname(S.me), body: 'Tap to answer', hash: '#/call/' + ref.id, tag: 'call-' + ref.id, urgent: true, ttl: 45, centre: false });
    playTone('ringback');
    watchCall(ref.id);
    CALL.ringTimer = setTimeout(async () => {
      if (CALL.active && CALL.active.id === ref.id && CALL.active.status === 'ringing') {
        await ref.update({ status: 'missed', endedAt: FV.serverTimestamp() }).catch(() => {});
        notify([otherUid], { kind: 'missed', title: 'Missed ' + (kind === 'video' ? 'video' : 'voice') + ' call', body: uname(S.me) + ' called you', hash: '#/chat/' + dmId(S.me.uid, otherUid) });
        endLocal('No answer');
      }
    }, RING_MS);
    attachMedia(); paintCall();
  } catch (e) { endLocal(); toast(e.message || friendlyError(e), 'error'); }
}
function watchCall(id) {
  const ref = col('calls').doc(id);
  CALL.unsubs.push(ref.onSnapshot(async s => {
    if (!s.exists || !CALL.active || CALL.active.id !== id) return;
    const d = s.data();
    if (CALL.active.mine === 'from' && d.answer && CALL.pc && !CALL.pc.currentRemoteDescription) {
      try { await CALL.pc.setRemoteDescription(new RTCSessionDescription(d.answer)); CALL.flushRoutes && CALL.flushRoutes(); } catch (e) { console.warn(e); }
    }
    if (d.reneg && d.reneg.by !== S.me.uid && d.reneg.n > (CALL.lastNeg || 0) && CALL.pc) {
      CALL.lastNeg = d.reneg.n;
      try {
        if (d.reneg.type === 'offer') { await CALL.pc.setRemoteDescription({ type: 'offer', sdp: d.reneg.sdp }); const a = await CALL.pc.createAnswer(); await CALL.pc.setLocalDescription(a); CALL.negN = d.reneg.n; await ref.update({ reneg: { by: S.me.uid, type: 'answer', sdp: a.sdp, n: d.reneg.n } }); }
        else await CALL.pc.setRemoteDescription({ type: 'answer', sdp: d.reneg.sdp });
      } catch (e) { console.warn('reneg in', e); }
    }
    if (d.kind && d.kind !== CALL.active.kind) { CALL.active.kind = d.kind; paintCall(); }
    if (d.status === 'accepted' && CALL.active.status !== 'accepted') { CALL.active.status = 'accepted'; clearTimeout(CALL.ringTimer); stopTone(); paintCall(); }
    if (['declined', 'ended', 'missed', 'busy'].includes(d.status) && d.endedBy !== S.me.uid) endLocal(d.status === 'declined' ? 'Call declined' : d.status === 'busy' ? 'They are on another call' : d.status === 'missed' ? '' : 'Call ended');
  }));
}
async function answerCall(id) {
  stopTone();
  const ref = col('calls').doc(id);
  const s = await ref.get(); if (!s.exists) return endLocal();
  const d = s.data();
  if (d.status !== 'ringing') { endLocal(d.status === 'ended' ? 'Call ended' : 'Missed call'); return; }
  CALL.active = { id, from: d.from, to: d.to, kind: d.kind, status: 'connecting', mine: 'to' };
  paintCall();
  try {
    CALL.local = await getMedia(d.kind);
    CALL.pc = await makePC(id, 'to');
    CALL.local.getTracks().forEach(t => CALL.pc.addTrack(t, CALL.local));
    await CALL.pc.setRemoteDescription(new RTCSessionDescription(d.offer));
    CALL.flushRoutes && CALL.flushRoutes();
    const ans = await CALL.pc.createAnswer(); await CALL.pc.setLocalDescription(ans);
    await ref.update({ answer: { type: ans.type, sdp: ans.sdp }, status: 'accepted', acceptedAt: FV.serverTimestamp() });
    CALL.active.status = 'accepted';
    watchCall(id); attachMedia(); paintCall();
  } catch (e) { toast(e.message || friendlyError(e), 'error'); hangUp('declined'); }
}
async function hangUp(status) {
  const a = CALL.active; if (!a) return;
  const st = status || (a.status === 'accepted' ? 'ended' : a.mine === 'to' ? 'declined' : 'ended');
  try { await col('calls').doc(a.id).update({ status: st, endedAt: FV.serverTimestamp(), endedBy: S.me.uid }); } catch (e) {}
  endLocal(st === 'declined' ? '' : 'Call ended');
}
function endLocal(msg) {
  clearTimeout(CALL.ringTimer); clearInterval(CALL.timer); stopTone();
  CALL.unsubs.forEach(u => { try { u(); } catch (e) {} }); CALL.unsubs = [];
  try { CALL.pc && CALL.pc.close(); } catch (e) {}
  try { CALL.local && CALL.local.getTracks().forEach(t => t.stop()); } catch (e) {}
  Object.assign(CALL, { active: null, pc: null, local: null, remote: null, startAt: 0, muted: false, camOff: false, poor: false, negN: 0, lastNeg: 0, retried: false, flushRoutes: null });
  const root = $('#call-root'); if (root) root.innerHTML = '';
  document.body.classList.remove('in-call');
  if (msg) toast(msg);
}

/* ---------- ringing sounds (WebAudio, no files) ---------- */
function playTone(kind) {
  stopTone();
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const g = ctx.createGain(); g.gain.value = kind === 'ring' ? 0.12 : 0.05; g.connect(ctx.destination);
    const beep = () => {
      const o = ctx.createOscillator(); o.frequency.value = kind === 'ring' ? 660 : 440; o.connect(g); o.start(); o.stop(ctx.currentTime + (kind === 'ring' ? 0.5 : 1));
      if (kind === 'ring') { const o2 = ctx.createOscillator(); o2.frequency.value = 880; o2.connect(g); o2.start(ctx.currentTime + 0.6); o2.stop(ctx.currentTime + 1.1); if (navigator.vibrate) navigator.vibrate([400, 200, 400]); }
    };
    beep();
    CALL.ringAudio = { ctx, t: setInterval(beep, kind === 'ring' ? 2200 : 3000) };
  } catch (e) {}
}
function stopTone() { if (CALL.ringAudio) { clearInterval(CALL.ringAudio.t); try { CALL.ringAudio.ctx.close(); } catch (e) {} CALL.ringAudio = null; } if (navigator.vibrate) navigator.vibrate(0); }

/* ---------- the call screens ---------- */
function showIncoming(c) {
  CALL.incoming = c;
  playTone('ring');
  if (typeof alertUser === 'function') alertUser((c.kind === 'video' ? 'Video call' : 'Voice call') + ' · RUBIX', uname(playerById(c.from)) + ' is calling', 'call-' + c.id, '#/call/' + c.id);
  paintCall();
  setTimeout(() => { if (CALL.incoming && CALL.incoming.id === c.id && !CALL.active) { CALL.incoming = null; stopTone(); paintCall(); } }, Math.max(3000, RING_MS - (nowMs() - (toMs(c.createdAt) || nowMs()))));
}
function fmtClock(ms) { const s = Math.floor(ms / 1000); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); }
function paintCall() {
  let root = $('#call-root');
  if (!root) { root = document.createElement('div'); root.id = 'call-root'; document.body.appendChild(root); }
  const a = CALL.active, inc = !a && CALL.incoming;
  document.body.classList.toggle('in-call', !!(a || inc));
  if (!a && !inc) { root.innerHTML = ''; return; }
  if (inc) {
    const p = playerById(inc.from) || { uid: inc.from, name: 'Player' };
    root.innerHTML = '<div class="x8 x8-call x8-call--incoming"><div class="x8-call__top"><span class="x8-pill">RUBIX ' + (inc.kind === 'video' ? 'Video' : 'Voice') + ' Call</span></div>' +
      '<div class="x8-call__who"><div class="x8-call__ring">' + avatarHTML(p, 'xl') + '</div><h1>' + esc(uname(p)) + '</h1><p>' + esc(p.name || '') + '</p><p class="x8-call__st">Incoming RUBIX ' + (inc.kind === 'video' ? 'video' : 'voice') + ' call…</p></div>' +
      '<div class="x8-call__ans"><span><button class="x8-round x8-round--red" data-act="call-decline" data-id="' + inc.id + '" aria-label="Decline call">' + ico('phoneOff') + '</button><small>Decline</small></span>' +
      '<span><button class="x8-round x8-round--lime" data-act="call-accept" data-id="' + inc.id + '" aria-label="Accept call">' + ico(inc.kind === 'video' ? 'video' : 'phone') + '</button><small>Accept</small></span></div></div>';
    return;
  }
  const other = playerById(a.mine === 'from' ? a.to : a.from) || { uid: '', name: 'Player' };
  const video = a.kind === 'video';
  const st = a.status === 'accepted' ? (CALL.startAt ? fmtClock(nowMs() - CALL.startAt) : 'Connecting…') : a.status === 'ringing' ? 'Ringing…' : a.status === 'connecting' ? 'Connecting…' : 'Calling…';
  const ctrl = (act, icon, label, on, cls) => '<button class="x8-ctl' + (on ? ' is-on' : '') + (cls ? ' ' + cls : '') + '" data-act="' + act + '"><span>' + ico(icon) + '</span><small>' + label + '</small></button>';
  const canSpeaker = 'setSinkId' in HTMLMediaElement.prototype;
  root.innerHTML = '<div class="x8 x8-call' + (video ? ' x8-call--video' : '') + '">' +
    (video ? '<video id="call-remote" class="x8-call__remote" autoplay playsinline></video>' : '<audio id="call-remote" autoplay></audio>') +
    '<div class="x8-call__top"><button class="x8-iconbtn" data-act="call-min" aria-label="Minimise">' + ico('down') + '</button><span class="x8-pill">' + ico('lock', 'ico--xs') + ' RUBIX Encrypted</span><span style="width:44px"></span></div>' +
    (CALL.poor ? '<div class="x8-call__poor">' + ico('live', 'ico--xs') + ' Poor connection · ' + (video ? 'Video quality reduced' : 'Reconnecting…') + '</div>' : '') +
    (video ? '<div class="x8-call__tag"><b>' + esc(uname(other)) + '</b><small>' + esc(other.name || '') + ' · <span id="call-clock">' + st + '</span></small></div><video id="call-self" class="x8-call__self" autoplay playsinline muted></video>'
      : '<div class="x8-call__who">' + avatarHTML(other, 'xl') + '<h1>' + esc(uname(other)) + '</h1><p>' + esc(other.name || '') + '</p><p class="x8-call__st" id="call-clock">' + st + '</p></div>') +
    '<div class="x8-call__bar">' +
      (video ? ctrl('call-flip', 'flip', 'Flip') : '') +
      ctrl('call-mute', CALL.muted ? 'micOff' : 'mic', CALL.muted ? 'Unmute' : 'Mute', CALL.muted) +
      (video ? ctrl('call-cam', CALL.camOff ? 'videoOff' : 'video', CALL.camOff ? 'Cam on' : 'Cam off', CALL.camOff) : (canSpeaker ? ctrl('call-speaker', 'speaker', 'Speaker', CALL.speaker) : '') + (a.status === 'accepted' ? ctrl('call-tovideo', 'video', 'Video') : '')) +
      ctrl('call-end', 'phoneOff', 'End', false, 'is-end') +
    '</div></div>';
  attachMedia();
  clearInterval(CALL.timer);
  CALL.timer = setInterval(() => { const c = $('#call-clock'); if (c && CALL.startAt && CALL.active && CALL.active.status === 'accepted') c.textContent = fmtClock(nowMs() - CALL.startAt); }, 1000);
}
function attachMedia() {
  const r = $('#call-remote'); if (r && CALL.remote && r.srcObject !== CALL.remote) { r.srcObject = CALL.remote; r.play && r.play().catch(() => {}); }
  const s = $('#call-self'); if (s && CALL.local && s.srcObject !== CALL.local) s.srcObject = CALL.local;
}
async function switchToVideo() {
  if (!CALL.active || !CALL.pc) return;
  try {
    const v = await navigator.mediaDevices.getUserMedia({ video: { facingMode: CALL.facing, width: { ideal: 640 } } });
    const t = v.getVideoTracks()[0];
    CALL.local.addTrack(t); CALL.pc.addTrack(t, CALL.local);
    CALL.active.kind = 'video';
    col('calls').doc(CALL.active.id).update({ kind: 'video' }).catch(() => {});
    paintCall();
  } catch (e) { toast('Could not start the camera: ' + e.message, 'error'); }
}
async function flipCamera() {
  if (!CALL.local || !CALL.pc) return;
  CALL.facing = CALL.facing === 'user' ? 'environment' : 'user';
  try {
    const v = await navigator.mediaDevices.getUserMedia({ video: { facingMode: CALL.facing } });
    const nt = v.getVideoTracks()[0], old = CALL.local.getVideoTracks()[0];
    const sender = CALL.pc.getSenders().find(s => s.track && s.track.kind === 'video');
    if (sender) await sender.replaceTrack(nt);
    if (old) { CALL.local.removeTrack(old); old.stop(); }
    CALL.local.addTrack(nt); attachMedia();
  } catch (e) { toast('Could not switch camera.', 'error'); }
}

Object.assign(ACT, {
  'call-start': (el, e) => { if (e) e.stopPropagation(); return startCall(el.dataset.id, el.dataset.kind || 'voice'); },
  'call-accept': (el) => { const id = el.dataset.id; CALL.incoming = null; return answerCall(id); },
  'call-decline': (el) => { const id = el.dataset.id; CALL.incoming = null; stopTone(); paintCall(); col('calls').doc(id).update({ status: 'declined', endedAt: FV.serverTimestamp(), endedBy: S.me.uid }).catch(() => {}); },
  'call-end': () => hangUp(),
  'call-mute': () => { CALL.muted = !CALL.muted; (CALL.local ? CALL.local.getAudioTracks() : []).forEach(t => { t.enabled = !CALL.muted; }); paintCall(); },
  'call-cam': () => { CALL.camOff = !CALL.camOff; (CALL.local ? CALL.local.getVideoTracks() : []).forEach(t => { t.enabled = !CALL.camOff; }); paintCall(); },
  'call-flip': () => flipCamera(),
  'call-tovideo': () => switchToVideo(),
  'call-speaker': async () => {
    const r = $('#call-remote'); if (!r || !r.setSinkId) return;
    try { const devs = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audiooutput'); CALL.speaker = !CALL.speaker; const d = devs.find(x => /speaker/i.test(x.label)) || devs[CALL.speaker ? devs.length - 1 : 0]; if (d) await r.setSinkId(d.deviceId); paintCall(); } catch (e) { toast('Use your phone\'s volume buttons to switch to speaker.'); }
  },
  'call-min': () => { const c = $('.x8-call'); if (c) c.classList.toggle('is-min'); }
});
window.addEventListener('pagehide', () => { if (CALL.active) { try { col('calls').doc(CALL.active.id).update({ status: CALL.active.status === 'accepted' ? 'ended' : 'missed', endedAt: FV.serverTimestamp(), endedBy: S.me.uid }); } catch (e) {} } });
