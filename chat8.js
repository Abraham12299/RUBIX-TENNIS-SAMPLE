/* ============================================================
   RUBIX TENNIS — chat8.js (v8)
   WhatsApp-style chats: Chats · Groups · Communities · Calls tabs,
   replies, @mentions, photos, pinned message, delete for everyone,
   a typing box that grows to 6 lines, groups with several admins,
   "only admins can send / edit", approve new members, invite link
   and QR code, mute, 256 members max, community group chats.
   Everything disappears after 30 days.
   ============================================================ */
const GROUP_MAX = 256;
const CH8 = { tab: 'chats', q: '', reply: null, newGroup: null, photoPick: null };
function chatKind(c) { return (c && c.kind) || (String(c && c.id).startsWith('dm_') ? 'dm' : 'dm'); }
function isGroupChat(c) { return c && (c.kind === 'group' || c.kind === 'community'); }
function chatById(id) { return S.chats.find(c => c.id === id) || null; }
function isChatAdmin(c, uid) { uid = uid || S.me.uid; if (!c) return false; if (c.kind === 'community') { const cm = communityById(c.communityId); return !!(cm && isCommStaff(cm, uid)) || (c.admins || []).includes(uid); } return (c.admins || []).includes(uid); }
function chatMuted(c, p) { p = p || S.me; const u = ((p && p.mutes) || {})[c.id]; return !!u && u > nowMs(); }
function chatTitle(c) {
  if (!c) return 'Chat';
  if (c.kind === 'group') return c.name || 'Group';
  if (c.kind === 'community') { const cm = communityById(c.communityId); return (cm && cm.name) || c.name || 'Community'; }
  return uname(playerById(otherInChat(c)));
}
function chatAvatarHTML(c, size) {
  if (c.kind === 'group') return c.photo ? '<img class="x8-gav x8-gav--' + (size || 'md') + '" src="' + esc(c.photo) + '" alt="">' : '<span class="x8-gav x8-gav--' + (size || 'md') + ' x8-gav--icon">' + ico('users') + '</span>';
  if (c.kind === 'community') { const cm = communityById(c.communityId); return cm ? commLogoHTML(cm, size === 'lg' ? 'lg' : 'md') : '<span class="x8-gav x8-gav--' + (size || 'md') + ' x8-gav--icon">' + ico('community') + '</span>'; }
  const o = playerById(otherInChat(c)) || { uid: otherInChat(c), name: 'Player' };
  return avatarHTML(o, size === 'lg' ? 'lg' : 'md');
}
function chatUnread(c) { return c.lastSenderId && c.lastSenderId !== S.me.uid && toMs(c.updatedAt) > ((c.lastRead || {})[S.me.uid] || 0); }

/* ============================================================
   CHATS HOME
   ============================================================ */
function chatRowHTML(c, activeId) {
  const unread = chatUnread(c), muted = chatMuted(c);
  const grp = isGroupChat(c);
  const other = !grp ? playerById(otherInChat(c)) : null;
  const who = c.lastSenderId === S.me.uid ? 'You: ' : (grp && c.lastSenderId ? (uname(playerById(c.lastSenderId)) + ': ') : '');
  return '<button class="x8-chatrow' + (c.id === activeId ? ' is-on' : '') + (unread ? ' is-unread' : '') + '" data-act="nav" data-to="#/chat/' + c.id + '">' +
    '<span class="av-wrap">' + chatAvatarHTML(c) + (other && isAvailable(other.uid) ? '<span class="av-online"></span>' : '') + '</span>' +
    '<span class="grow"><span class="x8-chatrow__top">' + (grp ? '<b>' + esc(chatTitle(c)) + '</b>' : nameHTML(other || { name: 'Player' })) +
      '<small class="' + (unread ? 'is-hot' : '') + '">' + timeAgo(c.updatedAt) + '</small></span>' +
    '<span class="x8-chatrow__prev"><span class="grow">' + esc(who) + esc(c.lastMessage || (grp ? 'Group created' : 'Say hello 👋')) + '</span>' +
      (muted ? ico('bellOff', 'ico--xs') : '') + (unread ? '<em class="x8-badge' + (muted ? ' x8-badge--grey' : '') + '">•</em>' : '') + '</span></span></button>';
}
function mountChats(el, params) {
  const id = params.id || null;
  if (params.tab) CH8.tab = params.tab;
  el.innerHTML = '<div class="chats x8-chats ' + (id ? 'has-open' : '') + '">' +
    '<section class="chats__list x8"><header class="x8-top x8-top--chats"><span class="x8-pill">RUBIX</span><h1>Chats</h1><span class="grow"></span>' +
      '<button class="x8-iconbtn" data-act="ch-search" aria-label="Search chats">' + ico('search') + '</button></header>' +
      '<div id="ch-searchbox"' + (CH8.q ? '' : ' hidden') + '><label class="x8-search">' + ico('search') + '<input id="ch-q" type="search" placeholder="Search @username, groups or messages…" value="' + esc(CH8.q) + '" data-nodraft></label></div>' +
      '<nav class="x8-tabs" id="ch-tabs"></nav><div id="chatList" class="x8-list"></div>' +
      '<div class="x8-fab-wrap"><div id="ch-newmenu" class="x8-menu" hidden>' +
        '<button data-act="nav" data-to="#/find">' + ico('chat') + ' New chat</button>' +
        '<button data-act="nav" data-to="#/group/new">' + ico('groupAdd') + ' New group</button>' +
        '<button data-act="nav" data-to="#/groups">' + ico('search') + ' Open groups</button>' +
        '<button data-act="ch-joinlink">' + ico('qr') + ' Join with a link or code</button></div>' +
      '<button class="x8-fab" data-act="ch-new">' + ico('plus') + ' New</button></div></section>' +
    '<section class="chats__view" id="chatView">' + (id ? '' : '<div class="chat-placeholder">' + ico('chat', 'ico--lg') + '<b>Your messages</b><span>Pick a conversation, or start a chat or group.</span></div>') + '</section></div>';
  const paintTabs = () => {
    const n = (k) => S.chats.filter(c => (k === 'chats' ? true : c.kind === (k === 'groups' ? 'group' : 'community')) && chatUnread(c) && !chatMuted(c)).length;
    const missed = (S.calls || []).filter(c => c.status === 'missed' && c.to === S.me.uid && !c.seen).length;
    $('#ch-tabs', el).innerHTML = [['chats', 'Chats', n('chats')], ['groups', 'Groups', n('groups')], ['communities', 'Communities', n('communities')], ['calls', 'Calls', missed]]
      .map(t => '<button class="' + (CH8.tab === t[0] ? 'is-on' : '') + '" data-act="ch-tab" data-v="' + t[0] + '">' + t[1] + (t[2] ? '<em>' + t[2] + '</em>' : '') + '</button>').join('');
  };
  const paintList = () => {
    paintTabs();
    const box = $('#chatList', el); if (!box) return;
    const q = CH8.q.trim().toLowerCase().replace(/^@/, '');
    if (CH8.tab === 'calls') { box.innerHTML = typeof callsListHTML === 'function' ? callsListHTML() : ''; return; }
    let list = S.chats.filter(c => CH8.tab === 'chats' ? true : c.kind === (CH8.tab === 'groups' ? 'group' : 'community'));
    if (q) list = list.filter(c => { const o = !isGroupChat(c) ? playerById(otherInChat(c)) : null; return [chatTitle(c), c.lastMessage, o && o.name, o && o.handle].some(x => String(x || '').toLowerCase().includes(q)); });
    let extra = '';
    if (CH8.tab === 'communities') {
      const mine = communitiesOf(S.me.uid).filter(cm => !S.chats.some(c => c.id === 'cm_' + cm.id));
      extra = mine.map(cm => '<button class="x8-chatrow" data-act="cm-chat" data-id="' + cm.id + '"><span class="av-wrap">' + commLogoHTML(cm, 'md') + '</span><span class="grow"><span class="x8-chatrow__top"><b>' + esc(cm.name) + '</b></span><span class="x8-chatrow__prev">Tap to open the community chat</span></span></button>').join('');
    }
    box.innerHTML = list.length || extra ? list.map(c => chatRowHTML(c, id)).join('') + extra :
      CH8.tab === 'groups' ? x8Empty('users', 'No groups yet', 'Create one for your hitting crew, or find an open group.', '<div class="x8-btnrow"><button class="x8-btn x8-btn--lime x8-btn--sm" data-act="nav" data-to="#/group/new">New group</button><button class="x8-btn x8-btn--ghost x8-btn--sm" data-act="nav" data-to="#/groups">Open groups</button></div>') :
      CH8.tab === 'communities' ? x8Empty('community', 'No community chats', 'Join a community to chat with its members.', '<button class="x8-btn x8-btn--lime x8-btn--sm" data-act="nav" data-to="#/communities">Find communities</button>') :
      x8Empty('chat', 'No conversations yet', 'Message a player from the map, their profile, or tap New.');
  };
  paintList();
  const qi = $('#ch-q', el); qi && qi.addEventListener('input', () => { CH8.q = qi.value; paintList(); });
  const offs = [onData(k => { if (['chats', 'players', 'presence', 'tick', 'calls', 'communities'].includes(k)) paintList(); })];
  if (id) offs.push(mountChatView($('#chatView', el), id));
  return () => offs.forEach(f => f && f());
}

/* ============================================================
   ONE CHAT
   ============================================================ */
function renderMsgText(m, c) {
  let t = esc(m.text || '');
  t = t.replace(/(^|\s)@([a-z0-9_.]{3,20})/g, (all, sp, h) => { const p = playerByHandle(h); return p ? sp + '<b class="x8-mention" data-act="nav" data-to="#/player/' + p.uid + '">@' + h + '</b>' : all; });
  t = t.replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
  return t;
}
function msgHTML(m, c, prevSender) {
  if (m.type === 'system') return '<div class="msg-sys">' + esc(m.text) + '</div>';
  const mine = m.senderId === S.me.uid, grp = isGroupChat(c);
  const sender = playerById(m.senderId) || { uid: m.senderId, name: 'Member' };
  if (m.deletedAt) return '<div class="msg ' + (mine ? 'msg--me' : 'msg--them') + ' msg--deleted" data-mid="' + m.id + '">' + ico('block', 'ico--xs') + ' This message was deleted<span class="msg__t">' + clock(m.createdAt) + '</span></div>';
  const showName = grp && !mine && prevSender !== m.senderId;
  return '<div class="msg ' + (mine ? 'msg--me' : 'msg--them') + (m.type === 'photo' && !m.once ? ' msg--photo' : '') + '" data-mid="' + m.id + '" data-act="msg-menu" data-id="' + m.id + '">' +
    (showName ? '<b class="msg__who" style="color:hsl(' + hashHue(m.senderId) + ' 55% 42%)">' + esc(uname(sender)) + '</b>' : '') +
    (m.replyTo ? '<span class="msg__reply" data-act="msg-jump" data-id="' + esc(m.replyTo.id) + '"><b>' + esc(m.replyTo.who || '') + '</b>' + esc(m.replyTo.text || '📷 Photo') + '</span>' : '') +
    (m.type === 'photo' && m.once ? onceBubbleHTML(m, c, mine) : m.type === 'photo' ? '<img class="msg__img" src="' + esc(m.photo) + '" alt="Photo" loading="lazy" data-act="photo-view" data-id="' + m.id + '">' : '') +
    (m.text && !m.once ? '<span class="msg__text">' + renderMsgText(m, c) + '</span>' : '') +
    '<span class="msg__t">' + (m.editedAt ? '<i class="msg__edited">edited</i>' : '') + (m.createdAt ? clock(m.createdAt) : 'sending…') + '</span></div>';
}
function mountChatView(el, chatId) {
  const isDM = chatId.startsWith('dm_');
  const otherId = isDM ? dmPeople(chatId).find(p => p !== S.me.uid) : null;
  const ref = col('chats').doc(chatId);
  let msgs = [], chatDoc = chatById(chatId);
  CH8.reply = null;
  const canSend = () => {
    const c = chatById(chatId) || chatDoc;
    if (isDM) return !isBlocked(otherId);
    if (!c || !(c.participants || []).includes(S.me.uid)) return false;
    return !(c.settings && c.settings.adminsSend) || isChatAdmin(c);
  };
  const headHTML = () => {
    const c = chatById(chatId) || chatDoc || { id: chatId, kind: isDM ? 'dm' : 'group', participants: [] };
    if (isDM) {
      const o = playerById(otherId) || { uid: otherId, name: '…' };
      const talked = !!(c && c.lastMessage);
      return '<button class="x8-iconbtn chatv__back" data-act="nav" data-to="#/chats" aria-label="Back">' + ico('arrowLeft') + '</button>' +
        '<button class="x8-chathead" data-act="nav" data-to="#/player/' + otherId + '">' + avatarHTML(o, 'sm') + '<span class="grow">' + nameHTML(o) +
        '<small class="x8-sub">' + (isAvailable(otherId) ? '<span class="dot dot--on"></span>Available now' : lvlTag() + ' ' + esc(o.level || '—')) + '</small></span></button>' +
        (typeof activeMeetWith === 'function' && activeMeetWith(otherId) ? '<button class="x8-iconbtn" data-act="nav" data-to="#/meet/' + activeMeetWith(otherId).id + '" title="Live route" aria-label="Live route">' + ico('nav') + '</button>' : '') +
        (talked && !isBlocked(otherId) ? '<button class="x8-iconbtn" data-act="call-start" data-id="' + otherId + '" data-kind="voice" aria-label="Voice call">' + ico('phone') + '</button><button class="x8-iconbtn" data-act="call-start" data-id="' + otherId + '" data-kind="video" aria-label="Video call">' + ico('video') + '</button>' : '') +
        '<button class="x8-iconbtn" data-act="chat-more" data-id="' + chatId + '" aria-label="More">' + ico('dots') + '</button>';
    }
    const n = (c.participants || []).length;
    return '<button class="x8-iconbtn chatv__back" data-act="nav" data-to="#/chats" aria-label="Back">' + ico('arrowLeft') + '</button>' +
      '<button class="x8-chathead" data-act="nav" data-to="#/group/' + chatId + '/info">' + chatAvatarHTML(c, 'sm') + '<span class="grow"><b>' + esc(chatTitle(c)) + '</b><small class="x8-sub">' + (c.kind === 'community' ? 'Community · ' : 'Group · ') + n + ' member' + (n === 1 ? '' : 's') + (chatMuted(c) ? ' · muted' : '') + '</small></span></button>' +
      '<button class="x8-iconbtn" data-act="nav" data-to="#/group/' + chatId + '/info" aria-label="Group info">' + ico('info') + '</button>';
  };
  const pinHTML = () => {
    const c = chatById(chatId) || chatDoc;
    return c && c.pinned && c.pinned.id ? '<button class="x8-pinbar" data-act="msg-jump" data-id="' + esc(c.pinned.id) + '">' + ico('pinned') + '<span class="grow"><b>Pinned</b>' + esc(c.pinned.text || '📷 Photo') + '</span></button>' : '';
  };
  const inputHTML = () => {
    const c = chatById(chatId) || chatDoc;
    if (isDM && isBlocked(otherId)) return '<div class="chatv__blocked">You can\'t message this player.</div>';
    if (!isDM && c && !(c.participants || []).includes(S.me.uid)) return '<div class="chatv__blocked">You are not a member of this ' + (c.kind === 'community' ? 'community chat' : 'group') + '.</div>';
    if (!canSend()) return '<div class="chatv__blocked">' + ico('lock', 'ico--xs') + ' Only admins can send messages</div>';
    return '<div id="replyBar"></div><form class="x8-compose" id="chatForm">' +
      '<button type="button" class="x8-iconbtn x8-iconbtn--flat" data-act="chat-photo" aria-label="Send a photo">' + ico('image') + '</button>' +
      '<textarea id="chatInput" rows="1" placeholder="Message" maxlength="2000" data-draft="chat:' + chatId + '"></textarea>' +
      '<button type="submit" class="x8-send" aria-label="Send">' + ico('send') + '</button></form>';
  };
  el.innerHTML = '<div class="chatv x8">' +
    '<div class="chatv__head x8-chatv__head" id="chatHead">' + headHTML() + '</div><div id="pinBar">' + pinHTML() + '</div>' +
    '<div class="chatv__msgs" id="msgs"><div class="loading"><span class="spin"></span></div></div>' +
    '<div id="chatFoot">' + inputHTML() + '</div></div>';
  const box = $('#msgs', el);
  let lastMark = 0;
  const markRead = () => { if (nowMs() - lastMark < 1500) return; lastMark = nowMs(); const c = chatById(chatId); if (c && (c.participants || []).includes(S.me.uid)) ref.update({ ['lastRead.' + S.me.uid]: nowMs() }).catch(() => {}); };
  const paintMsgs = (scrollMine) => {
    const c = chatById(chatId) || chatDoc || { kind: isDM ? 'dm' : 'group' };
    const near = box.scrollHeight - box.scrollTop - box.clientHeight < 160;
    let lastDay = '', prev = null;
    box.innerHTML = msgs.length ? msgs.map(m => {
      const day = new Date(toMs(m.createdAt) || nowMs()).toDateString();
      const sep = day !== lastDay ? '<div class="day-sep">' + (day === new Date().toDateString() ? 'Today' : dateShort(m.createdAt)) + '</div>' : '';
      if (day !== lastDay) prev = null;
      lastDay = day;
      const h = sep + msgHTML(m, c, prev); prev = m.type === 'system' ? null : m.senderId; return h;
    }).join('') + '<div class="x8-retain">' + ico('clock', 'ico--xs') + ' Messages disappear after ' + RETAIN_DAYS + ' days</div>' :
      (isDM ? '<div class="chat-placeholder small">' + avatarHTML(playerById(otherId) || { uid: otherId, name: '?' }, 'lg') + '<b>Say hi to ' + esc(uname(playerById(otherId))) + '</b><span>Agree a time and court, then score the match live. Calls unlock after your first messages.</span></div>'
        : '<div class="chat-placeholder small">' + ico('users', 'ico--lg') + '<b>' + esc(chatTitle(c)) + '</b><span>Say hello to the group. Use @username to mention someone.</span></div>');
    if (near || scrollMine) box.scrollTop = box.scrollHeight;
  };
  const unsub = ref.collection('messages').orderBy('createdAt', 'desc').limit(200).onSnapshot(snap => {
    msgs = snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(m => isFresh(m.createdAt)).reverse();
    S.chatMsgs = { id: chatId, list: msgs };
    paintMsgs(snap.docChanges().some(c => c.type === 'added' && c.doc.data().senderId === S.me.uid));
    markRead();
  }, err => { box.innerHTML = '<div class="empty">' + esc(err.code === 'permission-denied' ? (isDM ? 'You can\'t open this chat.' : 'You are not a member of this group.') : friendlyError(err)) + '</div>'; });
  if (!isDM && !chatDoc) ref.get().then(s => { if (s.exists) { chatDoc = { id: s.id, ...s.data() }; $('#chatHead', el).innerHTML = headHTML(); $('#pinBar', el).innerHTML = pinHTML(); $('#chatFoot', el).innerHTML = inputHTML(); bindForm(); } }).catch(() => {});
  setTimeout(() => { box.scrollTop = box.scrollHeight; }, 200);
  const offHead = onData(k => {
    if (['players', 'presence', 'meetups', 'chats', 'communities'].includes(k)) {
      const h = $('#chatHead', el); if (h) h.innerHTML = headHTML();
      const p = $('#pinBar', el); if (p) p.innerHTML = pinHTML();
      if (k === 'chats') { const foot = $('#chatFoot', el), had = !!$('#chatForm', el); if (foot && had !== canSend()) { foot.innerHTML = inputHTML(); bindForm(); } }
    }
  });
  function autoGrow(t) { t.style.height = 'auto'; const lh = parseFloat(getComputedStyle(t).lineHeight) || 20; t.style.height = Math.min(t.scrollHeight, lh * 6 + 22) + 'px'; t.style.overflowY = t.scrollHeight > lh * 6 + 22 ? 'auto' : 'hidden'; }
  function bindForm() {
    const form = $('#chatForm', el); if (!form) return;
    const inp = $('#chatInput', el);
    const d = draftGet('chat:' + chatId); if (d && !inp.value) inp.value = d;
    autoGrow(inp);
    inp.addEventListener('input', () => autoGrow(inp));
    // Enter sends the message; Shift+Enter (on a computer) starts a new line
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (form.requestSubmit) form.requestSubmit(); else form.dispatchEvent(new Event('submit', { cancelable: true })); } });
    inp.setAttribute('enterkeyhint', 'send');
    paintReply();
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const text = inp.value.trim(); if (!text) return;
      const reply = CH8.reply;
      inp.value = ''; autoGrow(inp); draftClear('chat:' + chatId); CH8.reply = null; paintReply();
      try { await postToChat(chatId, { text, replyTo: reply }); }
      catch (err) { inp.value = text; autoGrow(inp); toast(friendlyError(err), 'error'); }
    });
    if (matchMedia('(pointer: fine)').matches) inp.focus();
  }
  function paintReply() {
    const rb = $('#replyBar', el); if (!rb) return;
    const r = CH8.reply;
    rb.innerHTML = r ? '<div class="x8-replybar">' + ico('reply') + '<span class="grow"><b>Replying to ' + esc(r.who) + '</b>' + esc(r.text || '📷 Photo') + '</span><button class="x8-iconbtn x8-iconbtn--flat" data-act="reply-cancel" aria-label="Cancel reply">' + ico('close') + '</button></div>' : '';
  }
  CH8.paintReply = paintReply;
  bindForm();
  return () => { unsub(); offHead(); CH8.paintReply = null; };
}

/* send a text or photo message: makes the chat if needed, notifies the others */
async function postToChat(chatId, m) {
  const isDM = chatId.startsWith('dm_');
  if (isDM) { const s = await col('chats').doc(chatId).get().catch(() => null); if (!s || !s.exists) await ensureChat(dmPeople(chatId).find(p => p !== S.me.uid)); }
  const c = chatById(chatId) || { id: chatId, participants: isDM ? dmPeople(chatId) : [] };
  const text = (m.text || '').slice(0, 2000);
  const mentions = Array.from(new Set((text.match(/@([a-z0-9_.]{3,20})/g) || []).map(h => playerByHandle(h)).filter(Boolean).map(p => p.uid)));
  const msg = { senderId: S.me.uid, text, type: m.photo ? 'photo' : 'text', createdAt: FV.serverTimestamp(), expireAt: expireAt() };
  if (m.photo) msg.photo = m.photo;
  if (m.photo && m.once) { msg.once = true; msg.text = ''; msg.openedBy = []; }
  if (m.replyTo) msg.replyTo = { id: m.replyTo.id, text: String(m.replyTo.text || '').slice(0, 120), who: m.replyTo.who || '' };
  if (mentions.length) msg.mentions = mentions;
  const ref = col('chats').doc(chatId);
  await ref.collection('messages').add(msg);
  const preview = m.photo && m.once ? '📷 Photo · view once' : m.photo ? '📷 Photo' + (text ? ' · ' + text : '') : text;
  await ref.update({ lastMessage: preview.slice(0, 140), lastSenderId: S.me.uid, updatedAt: FV.serverTimestamp(), ['lastRead.' + S.me.uid]: nowMs(), expireAt: expireAt() });
  // alerts: muted people only hear about it when they are @mentioned
  const others = (c.participants || []).filter(u => u !== S.me.uid);
  const to = others.filter(u => mentions.includes(u) || !chatMuted(c, playerById(u)));
  if (to.length && typeof notify === 'function') {
    const grp = isGroupChat(c);
    notify(to, { kind: grp ? 'groups' : 'messages', title: grp ? chatTitle(c) : uname(S.me), body: (grp ? uname(S.me) + ': ' : '') + preview.slice(0, 120), hash: '#/chat/' + chatId, tag: 'chat-' + chatId, centre: false });
  }
}
async function sysMessage(chatId, text) {
  const ref = col('chats').doc(chatId);
  await ref.collection('messages').add({ senderId: S.me.uid, text, type: 'system', createdAt: FV.serverTimestamp(), expireAt: expireAt() });
  await ref.update({ lastMessage: text.slice(0, 140), lastSenderId: S.me.uid, updatedAt: FV.serverTimestamp(), expireAt: expireAt() }).catch(() => {});
}

/* ---------- message actions: reply · copy · pin · delete for everyone · report ---------- */
function msgById(id) { return ((S.chatMsgs && S.chatMsgs.list) || []).find(m => m.id === id) || null; }
function openMsgMenu(id) {
  const m = msgById(id); if (!m || m.type === 'system' || m.deletedAt) return;
  const chatId = S.chatMsgs.id, c = chatById(chatId) || {};
  const mine = m.senderId === S.me.uid, admin = isChatAdmin(c), isDM = chatId.startsWith('dm_');
  const sender = playerById(m.senderId);
  const canPin = isDM || admin || !(c.settings && c.settings.adminsEdit);
  const sh = openSheet('<div class="x8-sheetmenu">' +
    '<div class="x8-sheetmsg">' + (m.type === 'photo' && !m.once ? '<img src="' + esc(m.photo) + '" alt="">' : '') + '<span>' + esc(m.once ? '📷 View-once photo' : (m.text || '').slice(0, 200)) + '</span></div>' +
    '<button data-v="reply">' + ico('reply') + ' Reply</button>' +
    (m.text && !m.once ? '<button data-v="copy">' + ico('copy') + ' Copy text</button>' : '') +
    (canEditMsg(m) ? '<button data-v="edit">' + ico('edit') + ' Edit message</button>' : '') +
    (canPin && !m.once ? '<button data-v="pin">' + ico('pinned') + ' ' + (c.pinned && c.pinned.id === m.id ? 'Unpin' : 'Pin') + ' message</button>' : '') +
    (mine || (admin && !isDM) ? '<button data-v="del" class="is-danger">' + ico('trash') + ' Delete for everyone</button>' : '') +
    (!mine ? '<button data-v="report" class="is-danger">' + ico('flag') + ' Report message</button>' : '') +
  '</div>');
  sh.el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-v]'); if (!b) return;
    sh.close();
    const v = b.dataset.v, ref = col('chats').doc(chatId);
    try {
      if (v === 'edit') openEditMsg(chatId, m, c);
      if (v === 'reply') { CH8.reply = { id: m.id, text: m.once ? '📷 View-once photo' : (m.text || ''), who: mine ? 'yourself' : uname(sender) }; CH8.paintReply && CH8.paintReply(); const i = $('#chatInput'); i && i.focus(); }
      if (v === 'copy') { await copyText(m.text); toast('Copied'); }
      if (v === 'pin') {
        const un = c.pinned && c.pinned.id === m.id;
        await ref.update({ pinned: un ? null : { id: m.id, text: (m.text || '').slice(0, 120) || '📷 Photo', by: S.me.uid } });
        if (!isDM) sysMessage(chatId, uname(S.me) + (un ? ' unpinned a message' : ' pinned a message')).catch(() => {});
      }
      if (v === 'del') { if (await confirmSheet('Delete for everyone?', 'The message is replaced with “This message was deleted” for everyone.', 'Delete', true)) { await ref.collection('messages').doc(m.id).update({ deletedAt: FV.serverTimestamp(), deletedBy: S.me.uid, text: '', photo: FV.delete() }); if (c.pinned && c.pinned.id === m.id) ref.update({ pinned: null }).catch(() => {}); } }
      if (v === 'report') openReport(m.senderId, 'message', { kind: 'message', id: chatId + '/' + m.id });
    } catch (err) { toast(friendlyError(err), 'error'); }
  });
}

/* ---------- photos: preview + caption before sending, then a full-screen viewer ---------- */
async function photoForChat(file) {
  let q = 0.72, side = 1280, out = await compressImage(file, side, q);
  while (out.length > 140000 && side > 640) { side -= 200; q = Math.max(0.5, q - 0.06); out = await compressImage(file, side, q); }
  return out;
}
function openPhotoSend(chatId) {
  pickImage().then(async f => {
    if (!f) return;
    let data;
    try { data = await photoForChat(f); } catch (e) { return toast(e.message, 'error'); }
    const c = chatById(chatId);
    const sh = openSheet('<div class="x8"><div class="x8-row"><h3 class="sheet-title grow">Send photo</h3>' + (c && isGroupChat(c) ? '<span class="x8-pill">' + esc(chatTitle(c)) + '</span>' : '') + '</div>' +
      '<img class="x8-photoprev" src="' + data + '" alt="Photo to send">' +
      '<label class="x8-switchrow mt-s"><span class="x8-once-ic">1</span><span class="grow"><b>View once</b><small class="x8-sub">They can open it one time. No saving, no caption.</small></span><input type="checkbox" class="x8-switch" id="ph-once"></label>' +
      '<div id="ph-capwrap"><label class="x8-lbl mt-s" for="ph-cap">Caption</label><textarea id="ph-cap" class="x8-input" rows="2" maxlength="500" placeholder="Add a caption…" data-nodraft></textarea></div>' +
      '<div class="muted small mt-s">' + Math.round(data.length * 0.75 / 1024) + ' KB · photos disappear with the chat after ' + RETAIN_DAYS + ' days</div>' +
      '<button class="x8-btn x8-btn--lime x8-btn--block mt" id="ph-send">' + ico('send') + ' Send photo</button></div>');
    $('#ph-once', sh.el).onchange = (e) => { $('#ph-capwrap', sh.el).hidden = e.target.checked; $('#ph-send', sh.el).innerHTML = ico('send') + (e.target.checked ? ' Send view-once photo' : ' Send photo'); };
    $('#ph-send', sh.el).onclick = (e) => busy(e.currentTarget, async () => {
      const once = $('#ph-once', sh.el).checked;
      try { await postToChat(chatId, { photo: data, once, text: once ? '' : $('#ph-cap', sh.el).value.trim(), replyTo: CH8.reply }); CH8.reply = null; CH8.paintReply && CH8.paintReply(); sh.close(); }
      catch (err) { toast(friendlyError(err), 'error'); }
    });
  });
}
function openPhotoViewer(id) {
  const list = ((S.chatMsgs && S.chatMsgs.list) || []).filter(m => m.type === 'photo' && !m.deletedAt && !m.once);
  let i = Math.max(0, list.findIndex(m => m.id === id));
  if (!list.length) return;
  const root = document.createElement('div'); root.className = 'x8-viewer';
  const paint = () => {
    const m = list[i], p = playerById(m.senderId) || {};
    root.innerHTML = '<div class="x8-viewer__top"><span class="grow">' + nameHTML(p, { extra: clock(m.createdAt) }) + '</span><span class="x8-pill">' + (i + 1) + ' / ' + list.length + '</span><button class="x8-iconbtn" data-v="close" aria-label="Close">' + ico('close') + '</button></div>' +
      '<div class="x8-viewer__img"><img src="' + esc(m.photo) + '" alt="Photo">' +
      (list.length > 1 ? '<button class="x8-viewer__nav is-l" data-v="prev" aria-label="Previous photo">' + ico('back') + '</button><button class="x8-viewer__nav is-r" data-v="next" aria-label="Next photo">' + ico('chev') + '</button>' : '') + '</div>' +
      (m.text ? '<div class="x8-viewer__cap">' + esc(m.text) + '</div>' : '') +
      '<div class="x8-viewer__foot"><a class="x8-btn x8-btn--ghost x8-btn--sm" href="' + esc(m.photo) + '" download="rubix-photo.jpg">' + ico('download') + ' Save</a></div>';
  };
  paint();
  root.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; const v = b.dataset.v; if (v === 'close') root.remove(); if (v === 'prev') { i = (i - 1 + list.length) % list.length; paint(); } if (v === 'next') { i = (i + 1) % list.length; paint(); } });
  let sx = null;
  root.addEventListener('touchstart', e => { sx = e.touches[0].clientX; }, { passive: true });
  root.addEventListener('touchend', e => { if (sx == null) return; const dx = e.changedTouches[0].clientX - sx; sx = null; if (Math.abs(dx) > 50) { i = (i + (dx < 0 ? 1 : -1) + list.length) % list.length; paint(); } });
  document.addEventListener('keydown', function k(e) { if (!document.body.contains(root)) return document.removeEventListener('keydown', k); if (e.key === 'Escape') root.remove(); if (e.key === 'ArrowRight') { i = (i + 1) % list.length; paint(); } if (e.key === 'ArrowLeft') { i = (i - 1 + list.length) % list.length; paint(); } });
  document.body.appendChild(root);
}

/* ---------- edit a sent message (text only, within 15 minutes, like WhatsApp) ---------- */
const EDIT_WINDOW_MS = 15 * 60000;
function canEditMsg(m) {
  return !!m && m.senderId === S.me.uid && (m.type || 'text') === 'text' && !m.deletedAt && !!m.text && !!m.createdAt && nowMs() - toMs(m.createdAt) < EDIT_WINDOW_MS;
}
function openEditMsg(chatId, m, c) {
  const sh = openSheet('<div class="x8"><h3 class="sheet-title">Edit message</h3>' +
    '<textarea id="em-text" class="x8-input" rows="3" maxlength="2000" data-nodraft>' + esc(m.text) + '</textarea>' +
    '<div class="muted small mt-s">Everyone sees “edited” on the message. You can edit for 15 minutes after sending.</div>' +
    '<button class="x8-btn x8-btn--lime x8-btn--block mt" id="em-save">' + ico('check') + ' Save</button></div>');
  const ta = $('#em-text', sh.el);
  setTimeout(() => { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }, 60);
  ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#em-save', sh.el).click(); } });
  $('#em-save', sh.el).onclick = (e) => busy(e.currentTarget, async () => {
    const text = ta.value.trim().slice(0, 2000);
    if (!text) return toast('A message can’t be empty. Use Delete instead.', 'error');
    if (text === m.text) return sh.close();
    if (!canEditMsg(m)) { sh.close(); return toast('Messages can only be edited for 15 minutes.', 'error'); }
    const mentions = Array.from(new Set((text.match(/@([a-z0-9_.]{3,20})/g) || []).map(h => playerByHandle(h)).filter(Boolean).map(p => p.uid)));
    try {
      const ref = col('chats').doc(chatId);
      await ref.collection('messages').doc(m.id).update({ text, mentions, editedAt: FV.serverTimestamp() });
      if (c && c.lastSenderId === S.me.uid && c.lastMessage === String(m.text).slice(0, 140)) ref.update({ lastMessage: text.slice(0, 140) }).catch(() => {});
      if (c && c.pinned && c.pinned.id === m.id) ref.update({ 'pinned.text': text.slice(0, 120) }).catch(() => {});
      sh.close();
    } catch (err) { toast(friendlyError(err), 'error'); }
  });
}

/* ---------- view-once photos ---------- */
function onceOthers(c, m) { return ((c && c.participants) || []).filter(u => u !== m.senderId); }
function onceBubbleHTML(m, c, mine) {
  const opened = m.openedBy || [];
  const icon = '<span class="x8-once-ic' + (mine || opened.includes(S.me.uid) || !m.photo ? ' is-done' : '') + '">1</span>';
  if (mine) {
    const others = onceOthers(c, m), n = opened.filter(u => others.includes(u)).length;
    const st = !n ? 'View once' : isGroupChat(c) ? 'Opened by ' + n + (others.length ? ' of ' + others.length : '') : 'Opened';
    return '<span class="msg__once">' + icon + '<span><b>Photo</b><small>' + st + '</small></span></span>';
  }
  if (opened.includes(S.me.uid) || !m.photo) return '<span class="msg__once">' + icon + '<span><b>Opened</b><small>View-once photo</small></span></span>';
  return '<button class="msg__once is-new" data-act="once-open" data-id="' + m.id + '">' + icon + '<span><b>Photo</b><small>Tap to view once</small></span></button>';
}
async function openOncePhoto(id) {
  const m = msgById(id), chatId = S.chatMsgs && S.chatMsgs.id;
  if (!m || !m.once || !m.photo || m.senderId === S.me.uid || (m.openedBy || []).includes(S.me.uid)) return;
  const c = chatById(chatId) || {}, photo = m.photo, p = playerById(m.senderId) || {};
  const ref = col('chats').doc(chatId).collection('messages').doc(m.id);
  // mark it opened first; once every recipient has opened it, the photo itself is removed
  const opened = (m.openedBy || []).concat(S.me.uid), all = onceOthers(c, m).every(u => opened.includes(u));
  try { await ref.update(all ? { openedBy: FV.arrayUnion(S.me.uid), photo: FV.delete() } : { openedBy: FV.arrayUnion(S.me.uid) }); }
  catch (err) { return toast(friendlyError(err), 'error'); }
  const root = document.createElement('div'); root.className = 'x8-viewer x8-viewer--once';
  root.innerHTML = '<div class="x8-viewer__top"><span class="grow">' + nameHTML(p, { extra: clock(m.createdAt) }) + '</span><span class="x8-pill"><span class="x8-once-ic">1</span> View once</span><button class="x8-iconbtn" data-v="close" aria-label="Close">' + ico('close') + '</button></div>' +
    '<div class="x8-viewer__img"><img src="' + esc(photo) + '" alt="Photo" draggable="false"></div>' +
    '<div class="x8-viewer__cap">This photo disappears when you close it.</div>';
  const vis = () => { if (document.hidden) close(); };
  const close = () => { root.remove(); document.removeEventListener('visibilitychange', vis); };
  root.addEventListener('click', e => { if (e.target.closest('[data-v="close"]')) close(); });
  root.addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('visibilitychange', vis);
  document.body.appendChild(root);
}

/* ============================================================
   GROUPS — create · info · invite link & QR · join requests · open groups
   ============================================================ */
function contactsForGroup() {
  const ids = new Set();
  S.chats.forEach(c => (c.participants || []).forEach(u => ids.add(u)));
  communitiesOf(S.me.uid).forEach(cm => (cm.memberIds || []).forEach(u => ids.add(u)));
  ids.delete(S.me.uid);
  return Array.from(ids).map(playerById).filter(p => p && !isBlocked(p.uid) && !banActive(p));
}
function mountNewGroup(el) {
  const st = CH8.newGroup = CH8.newGroup || { step: 1, sel: [], q: '', name: '', desc: '', photo: '', open: false, approve: true };
  const paint = () => {
    const q = st.q.trim().toLowerCase().replace(/^@/, '');
    let people = q ? Array.from(S.players.values()).filter(p => p.uid !== S.me.uid && !isBlocked(p.uid) && [p.handle, p.name].some(x => String(x || '').toLowerCase().includes(q))).slice(0, 40) : contactsForGroup().slice(0, 60);
    el.innerHTML = '<div class="x8 x8-page">' +
      '<header class="x8-top"><button class="x8-iconbtn" data-act="ng-back" aria-label="Back">' + ico('arrowLeft') + '</button><span class="grow"><h1>New group</h1><small class="x8-sub">Step ' + st.step + ' of 2 · ' + (st.step === 1 ? 'Add members' : 'Name & photo') + '</small></span></header>' +
      (st.step === 1 ?
        '<label class="x8-search">' + ico('search') + '<input id="ng-q" type="search" placeholder="Search players or @username…" value="' + esc(st.q) + '" data-nodraft></label>' +
        '<small class="x8-lbl mt">Selected (' + st.sel.length + ')</small><div class="x8-chips">' + (st.sel.length ? st.sel.map(u => { const p = playerById(u) || { uid: u, name: '?' }; return '<button class="x8-chip x8-chip--on" data-act="ng-toggle" data-id="' + u + '">' + avatarHTML(p, 'xs') + esc(uname(p)) + ' ' + ico('close', 'ico--xs') + '</button>'; }).join('') : '<span class="muted small">You can also add people later with the invite link.</span>') + '</div>' +
        '<small class="x8-lbl mt">' + (q ? 'Results' : 'People you chat or play with') + '</small><div class="x8-list">' + (people.length ? people.map(p => '<button class="x8-item" data-act="ng-toggle" data-id="' + p.uid + '">' + avatarHTML(p, 'md') + '<span class="grow">' + nameHTML(p, { extra: lvlTag() + ' ' + esc(p.level || '—') }) + '</span><span class="x8-tick' + (st.sel.includes(p.uid) ? ' is-on' : '') + '">' + ico('check') + '</span></button>').join('') : '<div class="muted small">Search by @username to add someone.</div>') + '</div>' +
        '<div class="x8-bottombar"><button class="x8-btn x8-btn--lime x8-btn--block" data-act="ng-next">Next: group details ' + ico('chev') + '</button></div>'
      :
        '<section class="x8-card x8-row"><button class="x8-photopick" data-act="ng-photo">' + (st.photo ? '<img src="' + esc(st.photo) + '" alt="">' : ico('camera')) + '</button><span class="grow"><b>Group photo</b><small class="x8-sub">Tap to pick a court or club photo</small></span></section>' +
        '<section class="x8-card stack"><label class="x8-lbl" for="ng-name">Group name</label><input id="ng-name" class="x8-input" maxlength="50" placeholder="e.g. Osu 6pm Hitters" value="' + esc(st.name) + '">' +
          '<label class="x8-lbl" for="ng-desc">Description</label><textarea id="ng-desc" class="x8-input" rows="3" maxlength="300" placeholder="Courts, days, level…">' + esc(st.desc) + '</textarea></section>' +
        '<section class="x8-card"><label class="x8-switchrow"><span class="grow"><b>Approve new members</b><small class="x8-sub">Admins approve people who join with the link</small></span><input type="checkbox" class="x8-switch" id="ng-approve"' + (st.approve ? ' checked' : '') + '></label>' +
          '<label class="x8-switchrow"><span class="grow"><b>List in Open groups</b><small class="x8-sub">Anyone on RUBIX can find this group and ask to join</small></span><input type="checkbox" class="x8-switch" id="ng-open"' + (st.open ? ' checked' : '') + '></label></section>' +
        '<div class="x8-card x8-row"><span class="grow">Members added</span><span class="x8-pill">' + (st.sel.length + 1) + ' incl. you</span></div>' +
        '<div class="x8-bottombar"><button class="x8-btn x8-btn--lime x8-btn--block" data-act="ng-create">' + ico('check') + ' Create group</button></div>') +
    '</div>';
    const qi = $('#ng-q', el); if (qi) qi.addEventListener('input', debounce(() => { st.q = qi.value; paint(); const n = $('#ng-q', el); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250));
  };
  const read = () => { const n = $('#ng-name', el); if (n) { st.name = n.value.trim(); st.desc = $('#ng-desc', el).value.trim(); st.approve = $('#ng-approve', el).checked; st.open = $('#ng-open', el).checked; } };
  const h = (e) => {
    const b = e.target.closest('[data-act^="ng-"]'); if (!b) return;
    e.stopPropagation(); e.preventDefault();
    const a = b.dataset.act;
    if (a === 'ng-back') { read(); if (st.step === 2) { st.step = 1; paint(); } else { CH8.newGroup = null; navigate('#/chats'); } }
    if (a === 'ng-toggle') { const i = st.sel.indexOf(b.dataset.id); if (i > -1) st.sel.splice(i, 1); else if (st.sel.length < GROUP_MAX - 1) st.sel.push(b.dataset.id); paint(); }
    if (a === 'ng-next') { st.step = 2; paint(); }
    if (a === 'ng-photo') { read(); pickImage().then(async f => { if (!f) return; try { st.photo = await compressImage(f, 320, 0.8, true); paint(); } catch (err) { toast(err.message, 'error'); } }); }
    if (a === 'ng-create') { read(); busy(b, () => createGroup(st)); }
  };
  el.addEventListener('click', h, true);
  paint();
  const off = onData(k => { if ((k === 'players' || k === 'chats' || k === 'communities') && st.step === 1 && !(document.activeElement && el.contains(document.activeElement) && document.activeElement.tagName === 'INPUT')) paint(); });
  return () => { off(); el.removeEventListener('click', h, true); };
}
async function createGroup(st) {
  if (st.name.length < 2) return toast('Give the group a name.', 'error');
  const ref = col('chats').doc(), code = randCode(8);
  const members = [S.me.uid].concat(st.sel).slice(0, GROUP_MAX);
  const doc = { kind: 'group', sport: typeof curSport === 'function' ? curSport() : 'tennis', name: st.name, desc: st.desc, photo: st.photo || '', participants: members, admins: [S.me.uid], createdBy: S.me.uid,
    settings: { adminsSend: false, adminsEdit: true, approve: !!st.approve, open: !!st.open }, inviteCode: code, city: S.me.city || '',
    pinned: null, lastMessage: uname(S.me) + ' created the group', lastSenderId: S.me.uid, lastRead: { [S.me.uid]: nowMs() },
    createdAt: FV.serverTimestamp(), updatedAt: FV.serverTimestamp(), expireAt: expireAt() };
  try {
    await ref.set(doc);
    await col('invites').doc(code).set(invitePreview(Object.assign({ id: ref.id }, doc)));
    await ref.collection('messages').add({ senderId: S.me.uid, text: uname(S.me) + ' created the group “' + st.name + '”', type: 'system', createdAt: FV.serverTimestamp(), expireAt: expireAt() });
    if (st.sel.length) notify(st.sel, { kind: 'groups', title: st.name, body: uname(S.me) + ' added you to the group', hash: '#/chat/' + ref.id });
    CH8.newGroup = null;
    toast('Group created', 'ok');
    navigate('#/chat/' + ref.id);
  } catch (e) { toast(friendlyError(e), 'error'); }
}
function invitePreview(c) {
  return { chatId: c.id, name: c.name || '', desc: (c.desc || '').slice(0, 300), photo: c.photo || '', memberCount: (c.participants || []).length,
    approve: !!(c.settings && c.settings.approve), open: !!(c.settings && c.settings.open), city: c.city || '', createdBy: c.createdBy || S.me.uid, updatedAt: FV.serverTimestamp() };
}
function syncInvite(c) { if (c && c.kind === 'group' && c.inviteCode) col('invites').doc(c.inviteCode).set(invitePreview(c)).catch(e => console.warn('invite', e)); }

function mountGroupInfo(el, params) {
  const chatId = params.id;
  let reqs = [], media = [];
  const paint = () => {
    const c = chatById(chatId);
    if (!c) { el.innerHTML = '<div class="x8 x8-page">' + x8Head('Group info', '#/chats') + '<div class="loading"><span class="spin"></span></div></div>'; return; }
    const admin = isChatAdmin(c), comm = c.kind === 'community', cm = comm ? communityById(c.communityId) : null;
    const canEdit = admin || !(c.settings && c.settings.adminsEdit);
    const mute = ((S.me.mutes || {})[chatId]) || 0, n = (c.participants || []).length;
    const muteLbl = mute > nowMs() ? (mute > nowMs() + 3e11 ? 'Always' : 'Until ' + new Date(mute).toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit' })) : 'Off';
    const link = c.inviteCode ? appLink('#/g/' + c.inviteCode) : '';
    const members = (c.participants || []).map(u => playerById(u) || { uid: u, name: 'Member' }).sort((a, b) => (isChatAdmin(c, b.uid) ? 1 : 0) - (isChatAdmin(c, a.uid) ? 1 : 0));
    el.innerHTML = '<div class="x8 x8-page">' + x8Head(comm ? 'Community chat info' : 'Group info', '#/chat/' + chatId, canEdit && !comm ? '<button class="x8-iconbtn" data-act="gi-edit" aria-label="Edit group">' + ico('edit') + '</button>' : '') +
      '<section class="x8-card x8-hero">' + chatAvatarHTML(c, 'lg') + '<h2 class="x8-h1">' + esc(chatTitle(c)) + '</h2><p class="muted">' + (comm ? 'Community' : 'Group') + ' · ' + n + ' member' + (n === 1 ? '' : 's') + (c.city ? ' · ' + esc(c.city) : '') + '</p>' +
        ((comm ? cm && cm.about : c.desc) ? '<p class="x8-desc">' + esc(comm ? cm.about : c.desc) + '</p>' : '') +
        (comm && cm ? '<button class="x8-btn x8-btn--ghost x8-btn--sm" data-act="nav" data-to="#/club/' + cm.id + '">Open community page</button>' : '') +
        '<div class="x8-mute"><div class="x8-row"><span class="grow">' + ico('bellOff', 'ico--xs') + ' Mute notifications</span><small>' + muteLbl + '</small></div><div class="x8-seg">' +
          [['8h', '8 hours', 8 * 3600000], ['1w', '1 week', 7 * 86400000], ['al', 'Always', 9e14], ['off', 'Off', 0]].map(o => '<button data-act="gi-mute" data-ms="' + o[2] + '"' + ((o[2] === 0 && mute <= nowMs()) ? ' class="is-on"' : '') + '>' + o[1] + '</button>').join('') + '</div></div></section>' +
      '<section class="x8-card"><div class="x8-row"><h3 class="x8-h3 grow">Media from chat</h3><small class="muted">' + media.length + '</small></div>' +
        (media.length ? '<div class="x8-media">' + media.slice(0, 8).map(m => '<img src="' + esc(m.photo) + '" alt="" data-act="gi-media" data-id="' + m.id + '">').join('') + '</div>' : '<p class="muted small">Photos shared in the chat show here.</p>') + '</section>' +
      (!comm && c.inviteCode ? '<section class="x8-card"><div class="x8-row"><h3 class="x8-h3 grow">Invite link &amp; QR code</h3><button class="x8-pill" data-act="nav" data-to="#/g/' + c.inviteCode + '">Preview</button></div>' +
        '<div class="x8-invite"><div class="x8-qr" id="gi-qr">' + qrSVG(link, 120) + '</div><div class="grow"><b class="x8-link">' + esc(link.replace(/^https?:\/\//, '')) + '</b><small class="x8-sub">' + (c.settings && c.settings.approve ? 'People with this link can ask to join. An admin approves them.' : 'Anyone with this link can join the group.') + '</small></div></div>' +
        '<div class="x8-btnrow x8-btnrow--3"><button class="x8-btn x8-btn--ghost x8-btn--sm" data-act="gi-copy">' + ico('copy') + ' Copy</button><button class="x8-btn x8-btn--ghost x8-btn--sm" data-act="gi-share">' + ico('share') + ' Share</button>' +
        (admin ? '<button class="x8-btn x8-btn--ghost x8-btn--sm" data-act="gi-reset">' + ico('undo') + ' Reset</button>' : '<button class="x8-btn x8-btn--ghost x8-btn--sm" data-act="gi-dlqr">' + ico('download') + ' QR</button>') + '</div></section>' : '') +
      (admin && !comm ? '<section class="x8-card"><div class="x8-row"><h3 class="x8-h3 grow">Group settings</h3><span class="x8-pill">Admins only</span></div>' +
        [['adminsSend', 'Only admins can send messages'], ['adminsEdit', 'Only admins can edit group info'], ['approve', 'Approve new members'], ['open', 'List in Open groups']]
          .map(s => '<label class="x8-switchrow"><span class="grow">' + s[1] + '</span><input type="checkbox" class="x8-switch" data-act="gi-set" data-k="' + s[0] + '"' + ((c.settings || {})[s[0]] ? ' checked' : '') + '></label>').join('') +
        '<button class="x8-item" data-act="nav" data-to="#/group/' + chatId + '/requests"><span class="grow"><b>Join requests</b></span>' + (reqs.length ? '<span class="x8-pill x8-pill--lime">' + reqs.length + ' pending</span>' : '<small class="muted">None</small>') + ico('chev') + '</button></section>' : '') +
      (admin && comm ? '<section class="x8-card"><label class="x8-switchrow"><span class="grow"><b>Only staff can send messages</b><small class="x8-sub">Head and assistants of the community</small></span><input type="checkbox" class="x8-switch" data-act="gi-set" data-k="adminsSend"' + ((c.settings || {}).adminsSend ? ' checked' : '') + '></label></section>' : '') +
      '<section class="x8-card"><h3 class="x8-h3">' + n + ' member' + (n === 1 ? '' : 's') + '</h3>' +
        (admin && !comm ? '<button class="x8-item" data-act="gi-add">' + '<span class="x8-gav x8-gav--sm x8-gav--icon">' + ico('groupAdd') + '</span><span class="grow"><b>Add members</b></span></button>' : '') +
        members.slice(0, 300).map(p => '<button class="x8-item" data-act="gi-member" data-id="' + p.uid + '">' + avatarHTML(p, 'sm') + '<span class="grow">' + nameHTML(p) + '</span>' + (isChatAdmin(c, p.uid) ? '<span class="x8-pill">' + (comm ? (roleBadgeText(cm, p.uid) || 'Admin') : 'Admin') + '</span>' : p.uid === S.me.uid ? '<small class="muted">You</small>' : ico('dots')) + '</button>').join('') + '</section>' +
      '<section class="x8-stack">' + (comm ? '' : '<button class="x8-btn x8-btn--outline-red x8-btn--block" data-act="gi-exit">' + ico('exit') + ' Exit group</button>') +
        '<button class="x8-btn x8-btn--red x8-btn--block" data-act="gi-report">' + ico('flag') + ' Report ' + (comm ? 'chat' : 'group') + '</button></section>' +
    '</div>';
  };
  const ref = col('chats').doc(chatId);
  const offs = [];
  const c0 = chatById(chatId);
  if (c0 && isChatAdmin(c0)) offs.push(ref.collection('requests').onSnapshot(s => { reqs = s.docs.map(d => ({ id: d.id, ...d.data() })); paint(); }, () => {}));
  ref.collection('messages').where('type', '==', 'photo').limit(60).get().then(s => { media = s.docs.map(d => ({ id: d.id, ...d.data() })).filter(m => !m.deletedAt && !m.once && isFresh(m.createdAt)).sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt)); S.chatMsgs = { id: chatId, list: media }; paint(); }).catch(() => {});
  offs.push(onData(k => { if (['chats', 'players', 'communities'].includes(k)) paint(); }));
  const h = (e) => {
    const b = e.target.closest('[data-act^="gi-"]'); if (!b) return;
    e.stopPropagation(); if (b.tagName !== 'INPUT') e.preventDefault();
    groupInfoAction(b, chatId).catch(err => toast(friendlyError(err), 'error'));
  };
  el.addEventListener('click', h, true);
  paint();
  return () => { offs.forEach(f => f && f()); el.removeEventListener('click', h, true); };
}
function roleBadgeText(cm, uid) { const r = cm ? commRole(cm, uid) : ''; return r === 'head' ? 'Head' : r === 'assistant' ? 'Assistant' : ''; }
async function groupInfoAction(b, chatId) {
  const a = b.dataset.act, c = chatById(chatId); if (!c) return;
  const ref = col('chats').doc(chatId), admin = isChatAdmin(c);
  if (a === 'gi-mute') {
    const ms = Number(b.dataset.ms);
    await col('players').doc(S.me.uid).update({ ['mutes.' + chatId]: ms ? nowMs() + ms : FV.delete() });
    toast(ms ? 'Muted' : 'Unmuted');
  }
  if (a === 'gi-media') openPhotoViewer(b.dataset.id);
  if (a === 'gi-copy') { await copyText(appLink('#/g/' + c.inviteCode)); toast('Link copied'); }
  if (a === 'gi-share') await shareLink('Join “' + c.name + '” on RUBIX TENNIS', appLink('#/g/' + c.inviteCode));
  if (a === 'gi-dlqr') downloadQR($('#gi-qr'), 'rubix-' + (c.name || 'group').replace(/\W+/g, '-'));
  if (a === 'gi-reset' && admin) {
    if (!await confirmSheet('Reset the invite link?', 'The old link and QR code stop working. Share the new one with people you want to invite.', 'Reset link')) return;
    const code = randCode(8), old = c.inviteCode;
    await ref.update({ inviteCode: code });
    await col('invites').doc(code).set(invitePreview(Object.assign({}, c, { inviteCode: code })));
    if (old) col('invites').doc(old).delete().catch(() => {});
    toast('New invite link made', 'ok');
  }
  if (a === 'gi-set' && admin) {
    const settings = Object.assign({}, c.settings || {}, { [b.dataset.k]: b.checked });
    await ref.update({ settings });
    syncInvite(Object.assign({}, c, { settings }));
    if (b.dataset.k === 'adminsSend') sysMessage(chatId, uname(S.me) + (b.checked ? ' changed this chat so only admins can send messages' : ' allowed all members to send messages')).catch(() => {});
  }
  if (a === 'gi-edit') openGroupEdit(c);
  if (a === 'gi-add' && admin) openAddMembers(c);
  if (a === 'gi-member') openMemberSheet(c, b.dataset.id);
  if (a === 'gi-exit') {
    if (!await confirmSheet('Exit “' + c.name + '”?', 'You stop getting its messages. You can come back with the invite link.', 'Exit group', true)) return;
    const left = (c.participants || []).filter(u => u !== S.me.uid);
    let admins = (c.admins || []).filter(u => u !== S.me.uid);
    if (!admins.length && left.length) admins = [left[0]]; // the group never ends up without an admin
    await sysMessage(chatId, uname(S.me) + ' left');
    await ref.update({ participants: FV.arrayRemove(S.me.uid), admins });
    syncInvite(Object.assign({}, c, { participants: left }));
    toast('You left the group');
    navigate('#/chats');
  }
  if (a === 'gi-report') openReport(c.createdBy || ((c.admins || [])[0]) || '', 'group', { kind: 'group', id: chatId });
}
function openGroupEdit(c) {
  const st = { photo: c.photo || '' };
  const sh = openSheet('<div class="x8"><h3 class="sheet-title">Edit group</h3>' +
    '<div class="x8-row mt"><button class="x8-photopick" id="ge-photo">' + (st.photo ? '<img src="' + esc(st.photo) + '" alt="">' : ico('camera')) + '</button><span class="muted small grow">Tap to change the photo</span></div>' +
    '<label class="x8-lbl mt" for="ge-name">Group name</label><input id="ge-name" class="x8-input" maxlength="50" value="' + esc(c.name || '') + '" data-nodraft>' +
    '<label class="x8-lbl mt-s" for="ge-desc">Description</label><textarea id="ge-desc" class="x8-input" rows="3" maxlength="300" data-nodraft>' + esc(c.desc || '') + '</textarea>' +
    '<button class="x8-btn x8-btn--lime x8-btn--block mt" id="ge-save">Save</button></div>');
  $('#ge-photo', sh.el).onclick = () => pickImage().then(async f => { if (!f) return; st.photo = await compressImage(f, 320, 0.8, true); $('#ge-photo', sh.el).innerHTML = '<img src="' + st.photo + '" alt="">'; });
  $('#ge-save', sh.el).onclick = (e) => busy(e.currentTarget, async () => {
    const name = $('#ge-name', sh.el).value.trim(), desc = $('#ge-desc', sh.el).value.trim();
    if (name.length < 2) return toast('Give the group a name.', 'error');
    await col('chats').doc(c.id).update({ name, desc, photo: st.photo });
    syncInvite(Object.assign({}, c, { name, desc, photo: st.photo }));
    if (name !== c.name) sysMessage(c.id, uname(S.me) + ' renamed the group to “' + name + '”').catch(() => {});
    sh.close(); toast('Saved', 'ok');
  });
}
function openAddMembers(c) {
  let q = '';
  const sh = openSheet('<div class="x8"><h3 class="sheet-title">Add members</h3><label class="x8-search mt">' + ico('search') + '<input id="am-q" type="search" placeholder="Search @username or name…" data-nodraft></label><div id="am-list" class="x8-list mt-s"></div></div>');
  const paint = () => {
    const qq = q.trim().toLowerCase().replace(/^@/, '');
    const list = (qq ? Array.from(S.players.values()).filter(p => [p.handle, p.name].some(x => String(x || '').toLowerCase().includes(qq))) : contactsForGroup())
      .filter(p => p.uid !== S.me.uid && !(c.participants || []).includes(p.uid) && !isBlocked(p.uid)).slice(0, 40);
    $('#am-list', sh.el).innerHTML = list.length ? list.map(p => '<button class="x8-item" data-id="' + p.uid + '">' + avatarHTML(p, 'sm') + '<span class="grow">' + nameHTML(p) + '</span>' + ico('plus') + '</button>').join('') : '<p class="muted small">No one to add. Try searching by @username.</p>';
  };
  $('#am-q', sh.el).addEventListener('input', e => { q = e.target.value; paint(); });
  sh.el.addEventListener('click', async e => {
    const b = e.target.closest('[data-id]'); if (!b) return;
    const cur = chatById(c.id) || c;
    if ((cur.participants || []).length >= GROUP_MAX) return toast('Groups can have up to ' + GROUP_MAX + ' members.', 'error');
    const p = playerById(b.dataset.id);
    try {
      await col('chats').doc(c.id).update({ participants: FV.arrayUnion(p.uid) });
      syncInvite(Object.assign({}, cur, { participants: (cur.participants || []).concat(p.uid) }));
      await sysMessage(c.id, uname(S.me) + ' added ' + uname(p));
      notify([p.uid], { kind: 'groups', title: c.name, body: uname(S.me) + ' added you to the group', hash: '#/chat/' + c.id });
      b.remove(); toast(uname(p) + ' added', 'ok');
    } catch (err) { toast(friendlyError(err), 'error'); }
  });
  paint();
}
function openMemberSheet(c, uid) {
  if (uid === S.me.uid) return navigate('#/me');
  const p = playerById(uid) || { uid, name: 'Member' };
  const admin = isChatAdmin(c), theyAdmin = isChatAdmin(c, uid), comm = c.kind === 'community';
  const sh = openSheet('<div class="x8-sheetmenu"><div class="x8-row">' + avatarHTML(p, 'md') + '<span class="grow">' + nameHTML(p) + '</span></div>' +
    '<button data-v="msg">' + ico('chat') + ' Message</button><button data-v="profile">' + ico('user') + ' View profile</button>' +
    (admin && !comm ? '<button data-v="admin">' + ico('shield') + ' ' + (theyAdmin ? 'Dismiss as admin' : 'Make admin') + '</button>' : '') +
    (admin && !theyAdmin ? '<button data-v="remove" class="is-danger">' + ico('close') + ' Remove from ' + (comm ? 'chat' : 'group') + '</button>' : '') + '</div>');
  sh.el.addEventListener('click', async e => {
    const b = e.target.closest('[data-v]'); if (!b) return; sh.close();
    const ref = col('chats').doc(c.id);
    try {
      if (b.dataset.v === 'msg') { const id = await ensureChat(uid); navigate('#/chat/' + id); }
      if (b.dataset.v === 'profile') navigate('#/player/' + uid);
      if (b.dataset.v === 'admin') {
        if (theyAdmin && (c.admins || []).length <= 1) return toast('A group needs at least one admin.', 'error');
        await ref.update({ admins: theyAdmin ? FV.arrayRemove(uid) : FV.arrayUnion(uid) });
        sysMessage(c.id, uname(S.me) + (theyAdmin ? ' dismissed ' + uname(p) + ' as admin' : ' made ' + uname(p) + ' an admin')).catch(() => {});
      }
      if (b.dataset.v === 'remove') {
        if (!await confirmSheet('Remove ' + uname(p) + '?', 'They stop getting this chat\'s messages.', 'Remove', true)) return;
        await ref.update({ participants: FV.arrayRemove(uid), admins: FV.arrayRemove(uid) });
        syncInvite(Object.assign({}, c, { participants: (c.participants || []).filter(x => x !== uid) }));
        sysMessage(c.id, uname(S.me) + ' removed ' + uname(p)).catch(() => {});
      }
    } catch (err) { toast(friendlyError(err), 'error'); }
  });
}
function mountJoinRequests(el, params) {
  const chatId = params.id, ref = col('chats').doc(chatId);
  let reqs = null;
  const paint = () => {
    const c = chatById(chatId);
    el.innerHTML = '<div class="x8 x8-page">' + x8Head('Join requests', '#/group/' + chatId + '/info') + '<p class="muted mb">' + esc(c ? c.name : '') + (reqs ? ' · ' + reqs.length + ' pending' : '') + '</p>' +
      (reqs == null ? '<div class="loading"><span class="spin"></span></div>' : reqs.length ? reqs.map(r => { const p = playerById(r.uid) || { uid: r.uid, name: 'Player' };
        return '<article class="x8-card"><div class="x8-row">' + avatarHTML(p, 'md') + '<span class="grow">' + nameHTML(p) + '</span><span class="x8-pill">' + esc(levelLabel(p.level || 3)) + ' ' + esc(p.level || '') + '</span></div>' +
          (r.note ? '<p class="small mt-s">“' + esc(r.note) + '”</p>' : '') +
          '<div class="x8-btnrow"><button class="x8-btn x8-btn--ghost x8-btn--red-text" data-act="jr-no" data-id="' + r.uid + '">Decline</button><button class="x8-btn x8-btn--lime" data-act="jr-yes" data-id="' + r.uid + '">Approve</button></div></article>'; }).join('')
        : x8Empty('users', 'No requests', 'People who ask to join with the invite link show here.')) + '</div>';
  };
  const unsub = ref.collection('requests').onSnapshot(s => { reqs = s.docs.map(d => ({ uid: d.id, ...d.data() })).sort((a, b) => toMs(a.createdAt) - toMs(b.createdAt)); paint(); }, err => { el.innerHTML = '<div class="x8 x8-page">' + x8Head('Join requests', '#/chats') + x8Empty('lock', 'Only admins can see join requests', friendlyError(err)) + '</div>'; });
  const h = async (e) => {
    const b = e.target.closest('[data-act="jr-yes"],[data-act="jr-no"]'); if (!b) return;
    e.stopPropagation(); e.preventDefault();
    const uid = b.dataset.id, c = chatById(chatId), p = playerById(uid) || { name: 'Player' };
    await busy(b, async () => {
      try {
        if (b.dataset.act === 'jr-yes') {
          if ((c.participants || []).length >= GROUP_MAX) return toast('The group is full (' + GROUP_MAX + ').', 'error');
          await ref.update({ participants: FV.arrayUnion(uid) });
          syncInvite(Object.assign({}, c, { participants: (c.participants || []).concat(uid) }));
          await sysMessage(chatId, uname(S.me) + ' approved ' + uname(p));
          notify([uid], { kind: 'join', title: c.name, body: 'Your request to join was approved', hash: '#/chat/' + chatId });
        } else notify([uid], { kind: 'join', title: c.name, body: 'Your request to join was declined', hash: '#/groups' });
        await ref.collection('requests').doc(uid).delete();
      } catch (err) { toast(friendlyError(err), 'error'); }
    });
  };
  el.addEventListener('click', h, true);
  paint();
  return () => { unsub(); el.removeEventListener('click', h, true); };
}
async function joinGroup(inv, code, note) {
  const ref = col('chats').doc(inv.chatId);
  if (inv.approve) {
    await ref.collection('requests').doc(S.me.uid).set({ uid: S.me.uid, note: note || '', code: code || '', createdAt: FV.serverTimestamp() });
    notify([inv.createdBy], { kind: 'join', title: inv.name, body: uname(S.me) + ' asked to join the group', hash: '#/group/' + inv.chatId + '/requests' });
    toast('Request sent. An admin will approve it.', 'ok');
    return 'requested';
  }
  if ((inv.memberCount || 0) >= GROUP_MAX) throw new Error('This group is full (' + GROUP_MAX + ' members).');
  await ref.update({ participants: FV.arrayUnion(S.me.uid), joinCode: code || '' });
  await sysMessage(inv.chatId, uname(S.me) + ' joined using the invite link');
  col('invites').doc(code).update({ memberCount: FV.increment(1) }).catch(() => {});
  toast('You joined “' + inv.name + '”', 'ok');
  navigate('#/chat/' + inv.chatId);
  return 'joined';
}
function mountGroupInvite(el, params) {
  const code = params.code;
  el.innerHTML = '<div class="x8 x8-page x8-narrow">' + x8Head('', '#/chats', '<span class="x8-pill">RUBIX Invite</span>') + '<div class="loading"><span class="spin"></span></div></div>';
  let pending = false;
  Promise.all([col('invites').doc(code).get(), null]).then(async ([s]) => {
    if (!s.exists) { el.innerHTML = '<div class="x8 x8-page x8-narrow">' + x8Head('Invite', '#/chats') + x8Empty('lock', 'This invite link doesn\'t work', 'It may have been reset by a group admin. Ask for a new link.') + '</div>'; return; }
    const inv = s.data();
    const mine = chatById(inv.chatId);
    if (mine && (mine.participants || []).includes(S.me.uid)) return navigate('#/chat/' + inv.chatId);
    if (inv.approve) { const r = await col('chats').doc(inv.chatId).collection('requests').doc(S.me.uid).get().catch(() => null); pending = !!(r && r.exists); }
    const faces = [];
    el.innerHTML = '<div class="x8 x8-page x8-narrow">' + x8Head('', '#/chats', '<span class="x8-pill">RUBIX Invite</span>') +
      '<section class="x8-card x8-hero">' + (inv.photo ? '<img class="x8-gav x8-gav--xl" src="' + esc(inv.photo) + '" alt="">' : '<span class="x8-gav x8-gav--xl x8-gav--icon">' + ico('users') + '</span>') +
      '<h1 class="x8-h1">' + esc(inv.name) + '</h1><p class="muted">' + (inv.memberCount || 0) + ' members' + (inv.city ? ' · ' + esc(inv.city) : '') + '</p>' +
      (inv.desc ? '<p class="x8-desc">' + esc(inv.desc) + '</p>' : '') + faces.join('') +
      (pending ? '<div class="x8-btn x8-btn--ghost x8-btn--block is-static">' + ico('clock') + ' Request sent · waiting for an admin</div>' :
        inv.approve ? '<label class="x8-lbl" for="gj-note">Message to the admins (optional)</label><input id="gj-note" class="x8-input" maxlength="140" placeholder="e.g. I play at Accra Lawn most evenings" data-nodraft><button class="x8-btn x8-btn--lime x8-btn--block mt-s" id="gj-go">' + ico('groupAdd') + ' Request to join</button>'
        : '<button class="x8-btn x8-btn--lime x8-btn--block" id="gj-go">' + ico('groupAdd') + ' Join group</button>') + '</section></div>';
    const go = $('#gj-go', el);
    go && (go.onclick = () => busy(go, async () => { try { const r = await joinGroup(inv, code, ($('#gj-note', el) || {}).value); if (r === 'requested') mountGroupInvite(el, params); } catch (err) { toast(err.message && !err.code ? err.message : friendlyError(err), 'error'); } }));
  }).catch(err => { el.innerHTML = '<div class="x8 x8-page">' + x8Head('Invite', '#/chats') + x8Empty('close', 'Could not open the invite', friendlyError(err)) + '</div>'; });
}
const OG = { q: '', list: null };
function mountOpenGroups(el) {
  const paint = () => {
    const q = OG.q.trim().toLowerCase();
    const list = (OG.list || []).filter(g => !q || [g.name, g.desc, g.city].some(x => String(x || '').toLowerCase().includes(q)));
    el.innerHTML = '<div class="x8 x8-page">' + x8Head('Open groups', '#/chats') +
      '<label class="x8-search">' + ico('search') + '<input id="og-q" type="search" placeholder="Search groups (e.g. Accra Sunday Doubles)…" value="' + esc(OG.q) + '" data-nodraft></label><div class="x8-list mt">' +
      (OG.list == null ? '<div class="loading"><span class="spin"></span></div>' : list.length ? list.map(g => {
        const member = (chatById(g.chatId) || { participants: [] }).participants.includes(S.me.uid);
        return '<article class="x8-card"><div class="x8-row x8-row--top">' + (g.photo ? '<img class="x8-gav x8-gav--md x8-gav--sq" src="' + esc(g.photo) + '" alt="">' : '<span class="x8-gav x8-gav--md x8-gav--sq x8-gav--icon">' + ico('users') + '</span>') +
          '<span class="grow"><b>' + esc(g.name) + '</b><small class="x8-sub">' + (g.memberCount || 0) + ' members' + (g.city ? ' · ' + esc(g.city) : '') + (g.approve ? ' · approval needed' : '') + '</small>' + (g.desc ? '<span class="x8-desc small">' + esc(g.desc) + '</span>' : '') + '</span></div>' +
          (member ? '<button class="x8-btn x8-btn--ghost x8-btn--block" data-act="nav" data-to="#/chat/' + g.chatId + '">Open chat</button>' : '<button class="x8-btn x8-btn--lime x8-btn--block" data-act="nav" data-to="#/g/' + g.code + '">' + ico('groupAdd') + ' ' + (g.approve ? 'Request to join' : 'Join') + '</button>') + '</article>';
      }).join('') : x8Empty('users', q ? 'No groups match' : 'No open groups yet', 'Create a group and switch on “List in Open groups”.', '<button class="x8-btn x8-btn--lime x8-btn--sm" data-act="nav" data-to="#/group/new">New group</button>')) + '</div></div>';
    const i = $('#og-q', el); i.addEventListener('input', () => { OG.q = i.value; const pos = i.selectionStart; paint(); const n = $('#og-q', el); n.focus(); n.setSelectionRange(pos, pos); });
  };
  col('invites').where('open', '==', true).limit(150).get().then(s => {
    const here = (S.me.city || '').toLowerCase();
    OG.list = s.docs.map(d => ({ code: d.id, ...d.data() })).sort((a, b) => ((b.city || '').toLowerCase() === here ? 1 : 0) - ((a.city || '').toLowerCase() === here ? 1 : 0) || (b.memberCount || 0) - (a.memberCount || 0));
    paint();
  }).catch(err => { OG.list = []; paint(); toast(friendlyError(err), 'error'); });
  paint();
  return onData(k => { if (k === 'chats') paint(); });
}

/* ---------- community chats: one per community, members join it automatically ---------- */
async function openCommunityChat(cmId) {
  const cm = communityById(cmId);
  if (!cm) return toast('Community not found.', 'error');
  if (!(cm.memberIds || []).includes(S.me.uid)) return toast('Join the community to use its chat.', 'error');
  const id = 'cm_' + cmId, ref = col('chats').doc(id);
  const s = await ref.get().catch(() => null);
  if (!s || !s.exists) {
    await ref.set({ kind: 'community', sport: cm.sport || 'tennis', communityId: cmId, name: cm.name, participants: [S.me.uid], admins: [cm.headId].concat(cm.assistants || []).filter(Boolean),
      settings: { adminsSend: false }, pinned: null, lastMessage: '', lastSenderId: '', lastRead: {}, createdAt: FV.serverTimestamp(), updatedAt: FV.serverTimestamp(), expireAt: expireAt() });
  } else if (!(s.data().participants || []).includes(S.me.uid)) {
    await ref.update({ participants: FV.arrayUnion(S.me.uid) });
  }
  navigate('#/chat/' + id);
}

Object.assign(ACT, {
  'ch-tab': (el) => { CH8.tab = el.dataset.v; if (CH8.tab === 'calls' && typeof markCallsSeen === 'function') markCallsSeen(); renderRoute(); },
  'ch-search': () => { const b = $('#ch-searchbox'); if (b) { b.hidden = !b.hidden; if (!b.hidden) $('#ch-q').focus(); } },
  'ch-new': () => { const m = $('#ch-newmenu'); if (m) m.hidden = !m.hidden; },
  'ch-joinlink': () => {
    const sh = openSheet('<div class="x8"><h3 class="sheet-title">Join with a link or code</h3><p class="sheet-sub">Paste a RUBIX group link, or type the code at the end of it.</p><input id="jl-in" class="x8-input mt" placeholder="…/#/g/abcd2345" data-nodraft><button class="x8-btn x8-btn--lime x8-btn--block mt" id="jl-go">Open invite</button></div>');
    $('#jl-go', sh.el).onclick = () => { const v = $('#jl-in', sh.el).value.trim(); const m = v.match(/#\/g\/([a-z0-9]+)/i) || v.match(/^([a-z0-9]{6,12})$/i); if (!m) return toast('That doesn\'t look like a RUBIX group link.', 'error'); sh.close(); navigate('#/g/' + m[1].toLowerCase()); };
  },
  'msg-menu': (el, e) => { if (e && e.target.closest('a, .x8-mention, [data-act="photo-view"], [data-act="once-open"], [data-act="msg-jump"]')) return; openMsgMenu(el.dataset.id); },
  'msg-jump': (el, e) => { if (e) e.stopPropagation(); const t = document.querySelector('[data-mid="' + el.dataset.id + '"]'); if (t) { t.scrollIntoView({ behavior: 'smooth', block: 'center' }); t.classList.add('is-flash'); setTimeout(() => t.classList.remove('is-flash'), 1400); } else toast('That message is no longer here.'); },
  'reply-cancel': () => { CH8.reply = null; CH8.paintReply && CH8.paintReply(); },
  'once-open': (el, e) => { if (e) e.stopPropagation(); openOncePhoto(el.dataset.id); },
  'photo-view': (el, e) => { if (e) e.stopPropagation(); openPhotoViewer(el.dataset.id); },
  'chat-photo': () => { const id = (location.hash.match(/#\/chat\/([\w-]+)/) || [])[1]; if (id) openPhotoSend(id); },
  'cm-chat': (el) => openCommunityChat(el.dataset.id),
  'chat-more': (el) => {
    const chatId = el.dataset.id, otherId = dmPeople(chatId).find(p => p !== S.me.uid), c = chatById(chatId) || { id: chatId };
    const muted = chatMuted(c);
    const sh = openSheet('<div class="x8-sheetmenu">' +
      '<button data-v="invite">' + ico('send') + ' Invite to play</button><button data-v="score">' + ico('live') + ' Score a match</button>' +
      '<button data-v="profile">' + ico('user') + ' View profile</button>' +
      '<button data-v="mute">' + ico('bellOff') + ' ' + (muted ? 'Unmute' : 'Mute for 8 hours') + '</button>' +
      '<button data-v="report" class="is-danger">' + ico('flag') + ' Report</button></div>');
    sh.el.addEventListener('click', async e => {
      const b = e.target.closest('[data-v]'); if (!b) return; sh.close();
      const v = b.dataset.v;
      if (v === 'invite') openRequestForm({ toId: otherId });
      if (v === 'score') openStartMatch({ opp: otherId });
      if (v === 'profile') navigate('#/player/' + otherId);
      if (v === 'mute') col('players').doc(S.me.uid).update({ ['mutes.' + chatId]: muted ? FV.delete() : nowMs() + 8 * 3600000 }).then(() => toast(muted ? 'Unmuted' : 'Muted for 8 hours')).catch(err => toast(friendlyError(err), 'error'));
      if (v === 'report') openReport(otherId, 'chat', { kind: 'chat', id: chatId });
    });
  }
});
