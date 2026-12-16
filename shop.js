/* ============================================================
   RUBIX TENNIS — shop.js
   Vendors (apply → admin approves) · gear listings · shop · item pages
   · member ID card with scannable QR · QR scanner
   ============================================================ */

/* ============================================================
   SHOP
   ============================================================ */
const SHOP = { q: '', cat: 'All', sort: 'near' };
function listingCard(l) {
  const v = vendorOf(l.sellerId) || {};
  const d = haversineKm(S.myLoc, l.lat != null ? l : v);
  return '<div class="lcard" data-act="nav" data-to="#/item/' + l.id + '">' +
    '<div class="lcard__img">' + (l.thumb ? '<img src="' + esc(l.thumb) + '" alt="" loading="lazy">' : ico('bag')) +
      (l.status === 'reserved' ? '<span class="badge badge--amber">Reserved</span>' : l.status === 'sold' ? '<span class="badge badge--dark">Sold</span>' : '') + '</div>' +
    '<div class="lcard__body"><div class="lcard__p">' + money(l.price) + '</div><div class="lcard__t">' + esc(l.title) + '</div>' +
    '<div class="lcard__m">' + esc(l.condition || '') + ' · ' + esc(v.businessName || 'Vendor') + (d != null ? ' · ' + fmtKm(d) : '') + '</div></div></div>';
}
function myVendorStatusHTML() {
  const v = vendorOf(S.me.uid);
  if (!v) return '<button class="shop-cta" data-act="nav" data-to="#/sell"><span class="shop-cta__i">' + ico('store') + '</span><span class="grow"><b>Sell your tennis gear</b><small>Apply once to become a RUBIX vendor. Listing is free.</small></span>' + ico('chev') + '</button>';
  if (v.status === 'approved') return '<button class="shop-cta shop-cta--ok" data-act="nav" data-to="#/sell"><span class="shop-cta__i">' + ico('store') + '</span><span class="grow"><b>' + esc(v.businessName) + '</b><small>Your vendor dashboard · list new gear</small></span>' + ico('chev') + '</button>';
  if (v.status === 'pending') return '<button class="shop-cta" data-act="nav" data-to="#/sell"><span class="shop-cta__i">' + ico('clock') + '</span><span class="grow"><b>Vendor application under review</b><small>An admin will approve it shortly.</small></span>' + ico('chev') + '</button>';
  return '';
}
function mountShop(el) {
  const draw = () => {
    let items = activeListings();
    const total = items.length;
    if (SHOP.cat !== 'All') items = items.filter(l => l.category === SHOP.cat);
    if (SHOP.q) { const q = SHOP.q.toLowerCase(); items = items.filter(l => (l.title + ' ' + (l.description || '') + ' ' + ((vendorOf(l.sellerId) || {}).businessName || '')).toLowerCase().includes(q)); }
    const dist = (l) => haversineKm(S.myLoc, l.lat != null ? l : vendorOf(l.sellerId));
    if (SHOP.sort === 'near') items.sort((a, b) => (dist(a) ?? 9999) - (dist(b) ?? 9999));
    if (SHOP.sort === 'new') items.sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt));
    if (SHOP.sort === 'low') items.sort((a, b) => a.price - b.price);
    if (SHOP.sort === 'high') items.sort((a, b) => b.price - a.price);
    el.innerHTML = '<div class="page">' +
      pageHead('Shop', { back: !matchMedia('(min-width: 900px)').matches, right: '<button class="btn btn--dark btn--sm" data-act="nav" data-to="#/sell">' + ico('tag') + ' Sell</button>' }) +
      myVendorStatusHTML() +
      '<div class="search">' + ico('search') + '<input id="shopq" placeholder="Search rackets, shoes, strings…" value="' + esc(SHOP.q) + '"></div>' +
      '<div class="chips-scroll">' + ['All'].concat(SHOP_CATEGORIES).map(c => '<button class="chip ' + (SHOP.cat === c ? 'is-on' : '') + '" data-act="shop-cat" data-v="' + c + '">' + c + '</button>').join('') + '</div>' +
      '<div class="row-flex shop-bar"><span class="muted small grow">' + items.length + ' of ' + total + ' items</span>' +
        '<select class="input input--sm" id="shopSort"><option value="near">Nearest</option><option value="new">Newest</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option></select></div>' +
      (items.length ? '<div class="lgrid">' + items.map(listingCard).join('') + '</div>'
        : emptyCard('bag', total ? 'Nothing matches' : 'No gear for sale yet', total ? 'Try another category or search.' : 'Approved vendors can list rackets, shoes, strings and more. Be the first!',
          total ? '' : '<button class="btn btn--dark btn--sm" data-act="nav" data-to="#/sell">Start selling</button>')) +
    '</div>';
    $('#shopSort').value = SHOP.sort;
    $('#shopSort').onchange = (e) => { SHOP.sort = e.target.value; draw(); };
    const q = $('#shopq');
    q.oninput = debounce(() => { SHOP.q = q.value; const pos = q.selectionStart; draw(); const n = $('#shopq'); n.focus(); n.setSelectionRange(pos, pos); }, 250);
  };
  draw();
  return onData(k => { if (['listings', 'vendors', 'myLoc'].includes(k) && (!document.activeElement || document.activeElement.id !== 'shopq')) draw(); });
}

function mountSeller(el, params) {
  const draw = () => {
    const v = vendorOf(params.uid), p = playerById(params.uid) || { uid: params.uid, name: 'Vendor' };
    if (!v || v.status !== 'approved') { el.innerHTML = '<div class="page">' + pageHead('Shop', { back: true }) + emptyCard('store', 'This shop isn\'t open', 'The vendor may be under review or no longer selling.') + '</div>'; return; }
    const items = activeListings().filter(l => l.sellerId === params.uid);
    const sold = S.listings.filter(l => l.sellerId === params.uid && l.status === 'sold').length;
    const d = haversineKm(S.myLoc, v);
    el.innerHTML = '<div class="page">' + pageHead(v.businessName, { back: true }) +
      '<div class="vendor-hero"><div class="sq sq--lg sq--shop">' + ico('store') + '</div><div class="grow">' +
        '<div class="badges" style="margin-top:0"><span class="badge badge--green">' + ico('check', 'ico--xs') + ' Verified vendor</span><span class="badge">' + esc(v.kind || 'Seller') + '</span>' + (sold ? '<span class="badge">' + sold + ' sold</span>' : '') + '</div>' +
        (v.about ? '<p class="bio">' + esc(v.about) + '</p>' : '') +
        '<div class="muted small mt-s">' + (v.address ? ico('pin', 'ico--xs') + ' ' + esc(v.address) + (d != null ? ' · ' + fmtKm(d) : '') : '') + '</div>' +
        '<div class="row-flex mt-s" data-act="nav" data-to="#/player/' + p.uid + '" style="cursor:pointer">' + avatarHTML(p, 'xs') + '<span class="small"><b>' + esc(p.name) + '</b> runs this shop</span></div>' +
      '</div></div>' +
      (params.uid !== S.me.uid ? '<div class="btn-row">' + (waNumber(v.phone) ? '<button class="btn btn--wa" data-act="vendor-wa" data-id="' + p.uid + '">' + ico('wa') + ' WhatsApp shop</button>' : '<button class="btn btn--ghost" disabled>No WhatsApp yet</button>') +
        (v.lat != null ? '<a class="btn btn--ghost" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=' + v.lat + ',' + v.lng + '">' + ico('nav') + ' Directions</a>' : '') + '</div>' : '') +
      '<div class="sec">For sale <small>' + items.length + '</small></div>' +
      (items.length ? '<div class="lgrid">' + items.map(listingCard).join('') + '</div>' : emptyCard('bag', 'Nothing listed right now', '')) +
    '</div>';
  };
  draw();
  return onData(k => { if (['listings', 'vendors', 'players'].includes(k)) draw(); });
}

/* ---------- item page ---------- */
function mountItem(el, params) {
  let photos = null;
  const draw = () => {
    const l = listingById(params.id);
    if (!l) { el.innerHTML = '<div class="page">' + pageHead('Item', { back: true }) + emptyCard('bag', 'Item not found', 'It may have been removed.') + '</div>'; return; }
    const v = vendorOf(l.sellerId) || {}, seller = playerById(l.sellerId) || { uid: l.sellerId, name: 'Seller' };
    const mine = l.sellerId === S.me.uid;
    const pics = (photos && photos.length ? photos : l.thumb ? [l.thumb] : []);
    const d = haversineKm(S.myLoc, l.lat != null ? l : v);
    el.innerHTML = '<div class="page page--narrow">' + pageHead('Item', { back: true, right: '<button class="icon-btn" data-act="item-share" data-id="' + l.id + '" aria-label="Share">' + ico('share') + '</button>' }) +
      '<div class="gallery">' + (pics.length ? pics.map(src => '<div class="gallery__s" data-act="lightbox" data-src="' + esc(src) + '"><img src="' + esc(src) + '" alt=""></div>').join('') : '<div class="gallery__s gallery__s--empty">' + ico('bag', 'ico--lg') + '</div>') + '</div>' +
      (pics.length > 1 ? '<div class="gallery__dots">' + pics.map(() => '<span></span>').join('') + '</div>' : '') +
      '<div class="item-head"><div class="grow"><h2 class="item-title">' + esc(l.title) + '</h2>' +
        '<div class="badges"><span class="badge">' + esc(l.category) + '</span><span class="badge">' + esc(l.condition) + '</span>' +
        (l.status === 'reserved' ? '<span class="badge badge--amber">Reserved</span>' : '') + (l.status === 'sold' ? '<span class="badge badge--dark">Sold</span>' : '') + '</div></div>' +
        '<div class="item-price">' + money(l.price) + '</div></div>' +
      (l.description ? '<p class="bio">' + esc(l.description) + '</p>' : '') +
      '<div class="card card--pad mt"><div class="info-row">' + ico('nav') + '<div><b>Pickup / delivery</b><div class="muted small">' + esc(l.delivery || 'Arrange with the seller') + (d != null ? ' · ' + fmtKm(d) + ' away' : '') + '</div></div></div>' +
        '<div class="info-row">' + ico('wa') + '<div><b>Deal on WhatsApp</b><div class="muted small">Price, pickup and payment are agreed directly with the vendor on WhatsApp' + (waNumber(v.phone) ? ' (' + esc(fmtWa(v.phone)) + ')' : '') + '.</div></div></div>' +
        '<div class="info-row">' + ico('shield') + '<div><b>Pay safely</b><div class="muted small">Meet in a public place, check the item, then pay (cash or Mobile Money). Never pay before you\'ve seen it.</div></div></div></div>' +
      '<div class="seller-card" data-act="nav" data-to="#/seller/' + l.sellerId + '"><div class="sq sq--shop">' + ico('store') + '</div><div class="grow"><b>' + esc(v.businessName || seller.name) + '</b><div class="muted small">' + ico('check', 'ico--xs') + ' Verified vendor · ' + esc(seller.name) + '</div></div>' + ico('chev', 'muted') + '</div>' +
      (mine ? '<div class="sec">Manage listing</div><div class="btn-row"><button class="btn btn--ghost" data-act="nav" data-to="#/sell/edit/' + l.id + '">' + ico('edit') + ' Edit</button>' +
          (l.status === 'active' ? '<button class="btn btn--ghost" data-act="item-status" data-id="' + l.id + '" data-v="reserved">Mark reserved</button>' : l.status === 'reserved' ? '<button class="btn btn--ghost" data-act="item-status" data-id="' + l.id + '" data-v="active">Back on sale</button>' : '') + '</div>' +
          '<div class="btn-row mt-s">' + (l.status !== 'sold' ? '<button class="btn btn--primary" data-act="item-status" data-id="' + l.id + '" data-v="sold">' + ico('check') + ' Mark sold</button>' : '<button class="btn btn--ghost" data-act="item-status" data-id="' + l.id + '" data-v="active">Relist</button>') +
          '<button class="btn btn--danger" data-act="item-delete" data-id="' + l.id + '">' + ico('trash') + ' Delete</button></div>'
        : l.status === 'sold' ? '<div class="notice">This item has been sold.</div>' :
          '<div class="buy-bar"><div><div class="item-price">' + money(l.price) + '</div><div class="muted small">' + esc(l.condition) + '</div></div>' +
          (waNumber(v.phone) ? '<button class="btn btn--wa btn--lg grow" data-act="item-contact" data-id="' + l.id + '">' + ico('wa') + ' Chat on WhatsApp</button>' : '<button class="btn btn--dark btn--lg grow" disabled>Seller not reachable yet</button>') + '</div>' +
          '<p class="muted small mt-s center-text">The deal continues in ' + esc(v.businessName || 'the vendor') + '\'s WhatsApp DM. Meet in public, check the item, then pay.</p>' +
          '<button class="link mt" data-act="item-report" data-id="' + l.id + '">Report this listing</button>') +
      (S.isAdmin && !mine ? '<button class="btn btn--danger btn--block mt" data-act="item-delete" data-id="' + l.id + '">Remove listing (admin)</button>' : '') +
    '</div>';
  };
  draw();
  const unsub = col('listings').doc(params.id).collection('photos').doc('main').onSnapshot(s => { photos = s.exists ? (s.data().photos || []) : []; draw(); }, () => {});
  const off = onData(k => { if (['listings', 'vendors'].includes(k)) draw(); });
  return () => { unsub(); off(); };
}

/* ============================================================
   SELL: vendor application · vendor dashboard · listing editor
   ============================================================ */
function vendorFormHTML(v) {
  v = v || {};
  return '<label class="label">Shop or seller name</label><input class="input" id="vf-name" maxlength="50" value="' + esc(v.businessName || S.me.name) + '" placeholder="e.g. Ace Gear Accra">' +
    '<label class="label">You are a…</label><div class="chips-wrap" data-g="kind">' + ['Individual seller', 'Sports shop', 'Stringer', 'Coach'].map(k => '<button type="button" class="fchip ' + ((v.kind || 'Individual seller') === k ? 'is-on' : '') + '" data-v="' + k + '">' + k + '</button>').join('') + '</div>' +
    '<label class="label">What you sell</label><div class="chips-wrap" data-g="cats">' + SHOP_CATEGORIES.map(c => '<button type="button" class="fchip ' + ((v.categories || []).includes(c) ? 'is-on' : '') + '" data-v="' + c + '">' + c + '</button>').join('') + '</div>' +
    '<label class="label">About your shop</label><textarea class="input" id="vf-about" rows="3" maxlength="400" placeholder="What do you sell? Do you string rackets? Delivery?">' + esc(v.about || '') + '</textarea>' +
    '<label class="label">WhatsApp number — buyers chat with you here</label><div class="wa-input">' + ico('wa') + '<input class="input" id="vf-phone" type="tel" inputmode="tel" value="' + esc(v.phone ? fmtWa(v.phone) : '') + '" placeholder="e.g. 024 412 3456 or +233 24 412 3456"></div>' +
    '<p class="muted small mt-s">All deals continue in your WhatsApp DM. Use a number that has WhatsApp.</p>' +
    '<label class="label">Pickup area / shop address</label><input class="input" id="vf-addr" value="' + esc(v.address || '') + '" placeholder="e.g. Osu, Oxford Street">' +
    '<label class="label">Shop on the map (optional)</label><div class="court-map court-map--pick" id="vfMap"></div>' +
    '<div class="row-flex mt-s"><button type="button" class="btn btn--ghost btn--sm" id="vf-here">' + ico('locate') + ' Use my location</button><button type="button" class="btn btn--ghost btn--sm" id="vf-clear">Remove pin</button><span class="muted small grow">Tap the map to place your shop.</span></div>';
}
function bindVendorForm(root, v) {
  const st = { kind: (v && v.kind) || 'Individual seller', cats: ((v && v.categories) || []).slice(), lat: v ? v.lat : null, lng: v ? v.lng : null };
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-g] .fchip'); if (!b) return;
    const g = b.parentElement.dataset.g;
    if (g === 'kind') { st.kind = b.dataset.v; $$('[data-g=kind] .fchip', root).forEach(x => x.classList.toggle('is-on', x === b)); }
    if (g === 'cats') { const i = st.cats.indexOf(b.dataset.v); if (i > -1) st.cats.splice(i, 1); else st.cats.push(b.dataset.v); b.classList.toggle('is-on'); }
  });
  let map = null, marker = null, dead = false;
  const pin = (lat, lng) => { st.lat = lat; st.lng = lng; if (!map) return; if (marker) marker.setLatLng([lat, lng]); else marker = L.marker([lat, lng], { draggable: true, icon: L.divIcon({ className: 'mk', html: '<div class="mpin mpin--shop is-sel">' + ico('store') + '</div>', iconSize: [34, 34], iconAnchor: [17, 17] }) }).addTo(map).on('dragend', ev => { const ll = ev.target.getLatLng(); st.lat = ll.lat; st.lng = ll.lng; }); };
  if (window.L && $('#vfMap', root)) {
    const c = st.lat != null ? st : S.myLoc || ACCRA;
    map = L.map($('#vfMap', root), { attributionControl: false }).setView([c.lat, c.lng], st.lat != null || S.myLoc ? 16 : 12);
    addBaseTiles(map);
    map.on('click', e => pin(e.latlng.lat, e.latlng.lng));
    if (st.lat != null) pin(st.lat, st.lng);
    setTimeout(() => { if (!dead && map) map.invalidateSize(); }, 250);
  }
  $('#vf-here', root).onclick = async () => { const loc = await getLocation(true); if (loc) { pin(loc.lat, loc.lng); if (map) map.setView([loc.lat, loc.lng], 17); } };
  $('#vf-clear', root).onclick = () => { st.lat = st.lng = null; if (marker) { marker.remove(); marker = null; } };
  return {
    read: () => ({
      businessName: $('#vf-name', root).value.trim(), kind: st.kind, categories: st.cats,
      about: $('#vf-about', root).value.trim(), phone: waNumber($('#vf-phone', root).value), address: $('#vf-addr', root).value.trim(),
      lat: st.lat, lng: st.lng
    }),
    destroy: () => { dead = true; if (map) { try { map.remove(); } catch (e) {} map = null; } }
  };
}

function mountSell(el) {
  let form = null;
  const draw = () => {
    if (form) { form.destroy(); form = null; }
    const v = vendorOf(S.me.uid);
    if (!v || v.status === 'rejected') {
      el.innerHTML = '<div class="page page--narrow">' + pageHead('Become a vendor', { back: true }) +
        '<div class="promo"><div class="promo__eyebrow">RUBIX SHOP</div><h2>Sell tennis gear to players near you</h2><p>Apply once. When an admin approves you, your listings go live in the shop and your shop appears on the map. Listing is free — buyers tap “Chat on WhatsApp” and the deal continues in your WhatsApp DM.</p></div>' +
        (v && v.status === 'rejected' ? '<div class="notice notice--red"><b>Your last application wasn\'t approved.</b>' + (v.rejectReason ? ' Reason: ' + esc(v.rejectReason) : '') + ' You can update it and apply again.</div>' : '') +
        '<div id="vform">' + vendorFormHTML(v) + '</div>' +
        '<label class="row-flex mt small"><input type="checkbox" id="vf-ok"> I only sell genuine items I have the right to sell, and I\'ll describe them honestly.</label>' +
        '<button class="btn btn--dark btn--block btn--lg mt" id="vf-go">Submit application</button></div>';
      form = bindVendorForm($('#vform'), v);
      $('#vf-go').onclick = (e) => busy(e.currentTarget, async () => {
        const d = form.read();
        if (d.businessName.length < 2) return toast('Enter your shop or seller name.', 'error');
        if (!d.categories.length) return toast('Choose what you sell.', 'error');
        if (!d.phone) return toast('Enter a valid WhatsApp number — buyers contact you there.', 'error');
        if (!$('#vf-ok').checked) return toast('Please accept the seller promise.', 'error');
        try {
          await col('vendors').doc(S.me.uid).set({ uid: S.me.uid, ...d, status: 'pending', submittedAt: FV.serverTimestamp(), updatedAt: FV.serverTimestamp() }, { merge: true });
          toast('Application sent — an admin will review it', 'ok');
        } catch (err) { toast(friendlyError(err), 'error'); }
      });
      return;
    }
    if (v.status === 'pending' || v.status === 'suspended') {
      el.innerHTML = '<div class="page page--narrow">' + pageHead('Vendor', { back: true }) +
        '<div class="status-card">' + ico(v.status === 'pending' ? 'clock' : 'lock', 'ico--lg') +
        '<b>' + (v.status === 'pending' ? 'Application under review' : 'Your shop is suspended') + '</b>' +
        '<span>' + (v.status === 'pending' ? 'An admin will check ' + esc(v.businessName) + ' shortly. You\'ll get a message in Chats when it\'s approved.' : 'Your listings are hidden. Contact a RUBIX admin to reopen your shop.') + '</span></div>' +
        (v.status === 'pending' ? '<div class="sec">Your application</div><div id="vform">' + vendorFormHTML(v) + '</div><button class="btn btn--ghost btn--block mt" id="vf-save">Update application</button>' +
          '<button class="link danger-link mt" id="vf-withdraw">Withdraw application</button>' : '') + '</div>';
      if (v.status === 'pending') {
        form = bindVendorForm($('#vform'), v);
        $('#vf-save').onclick = (e) => busy(e.currentTarget, async () => { if (!form.read().phone) return toast('Enter a valid WhatsApp number.', 'error'); try { await col('vendors').doc(S.me.uid).update({ ...form.read(), updatedAt: FV.serverTimestamp() }); toast('Application updated', 'ok'); } catch (err) { toast(friendlyError(err), 'error'); } });
        $('#vf-withdraw').onclick = async () => { if (await confirmSheet('Withdraw your application?', '', 'Withdraw', true)) { await col('vendors').doc(S.me.uid).delete(); toast('Application withdrawn'); } };
      }
      return;
    }
    // approved → dashboard
    const mine = S.listings.filter(l => l.sellerId === S.me.uid);
    const count = (st) => mine.filter(l => l.status === st).length;
    el.innerHTML = '<div class="page">' + pageHead('My shop', { back: true, right: '<button class="btn btn--primary btn--sm" data-act="nav" data-to="#/sell/new">' + ico('plus') + ' New listing</button>' }) +
      '<div class="vendor-hero"><div class="sq sq--lg sq--shop">' + ico('store') + '</div><div class="grow"><div class="h2">' + esc(v.businessName) + '</div>' +
        '<div class="badges"><span class="badge badge--green">' + ico('check', 'ico--xs') + ' Verified vendor</span><span class="badge">' + esc(v.kind) + '</span>' + (v.lat != null ? '<span class="badge">On the map</span>' : '') + '</div></div></div>' +
      '<div class="stats stats--3"><div class="stat stat--hl"><b>' + count('active') + '</b><span>For sale</span></div><div class="stat"><b>' + count('reserved') + '</b><span>Reserved</span></div><div class="stat"><b>' + count('sold') + '</b><span>Sold</span></div></div>' +
      (waNumber(v.phone) ? '<div class="wa-strip">' + ico('wa') + '<span class="grow">Buyers reach you on WhatsApp <b>' + esc(fmtWa(v.phone)) + '</b></span><button class="link" data-act="vendor-edit">Change</button></div>'
        : '<div class="notice notice--red"><b>Add your WhatsApp number.</b> Buyers can\'t contact you until you do. <button class="link" data-act="vendor-edit">Add it now</button></div>') +
      '<div class="btn-row"><button class="btn btn--ghost" data-act="nav" data-to="#/seller/' + S.me.uid + '">View my shop</button><button class="btn btn--ghost" data-act="vendor-edit">' + ico('edit') + ' Shop details</button></div>' +
      '<div class="sec">My listings <small>' + mine.length + '</small></div>' +
      (mine.length ? '<div class="card">' + mine.map(l => '<div class="row" data-act="nav" data-to="#/item/' + l.id + '"><div class="thumb">' + (l.thumb ? '<img src="' + esc(l.thumb) + '" alt="">' : ico('bag')) + '</div>' +
        '<div class="row__main"><div class="row__t">' + esc(l.title) + '</div><div class="row__s">' + money(l.price) + ' · ' + esc(l.category) + ' · ' + timeAgo(l.createdAt) + '</div></div>' +
        '<span class="badge ' + (l.status === 'active' ? 'badge--green' : l.status === 'reserved' ? 'badge--amber' : 'badge--dark') + '">' + esc(l.status === 'active' ? 'For sale' : l.status) + '</span></div>').join('') + '</div>'
        : emptyCard('tag', 'No listings yet', 'Add photos, a price and a short description — it takes a minute.', '<button class="btn btn--dark btn--sm" data-act="nav" data-to="#/sell/new">Create your first listing</button>')) +
    '</div>';
  };
  const sig = () => { const v = vendorOf(S.me.uid); const st = v ? v.status : 'none'; return st === 'approved' ? st + JSON.stringify(S.listings.filter(l => l.sellerId === S.me.uid).map(l => [l.id, l.status, l.title, l.price])) + v.businessName : st; };
  let last = null;
  const maybeDraw = () => { if (!S.ready.vendors) { el.innerHTML = '<div class="loading"><span class="spin"></span></div>'; return; } const now = sig(); if (now !== last) { last = now; draw(); } };
  maybeDraw();
  const off = onData(k => { if (k === 'vendors' || k === 'listings') maybeDraw(); });
  return () => { off(); if (form) form.destroy(); };
}
ACT['vendor-edit'] = () => {
  const v = vendorOf(S.me.uid);
  const m = openSheet('<h3 class="sheet-title">Shop details</h3><div id="vform">' + vendorFormHTML(v) + '</div><button class="btn btn--dark btn--block btn--lg mt" id="vf-save">Save</button>', { wide: true });
  const form = bindVendorForm($('#vform', m.el), v);
  $('#vf-save', m.el).onclick = (e) => busy(e.currentTarget, async () => {
    const d = form.read();
    if (d.businessName.length < 2) return toast('Enter your shop name.', 'error');
    if (!d.phone) return toast('Enter a valid WhatsApp number — buyers contact you there.', 'error');
    try {
      await col('vendors').doc(S.me.uid).update({ ...d, updatedAt: FV.serverTimestamp() });
      const mine = S.listings.filter(l => l.sellerId === S.me.uid);
      await Promise.all(mine.map(l => col('listings').doc(l.id).update({ lat: d.lat, lng: d.lng }).catch(() => {})));
      form.destroy(); m.close(); toast('Shop details saved', 'ok');
    } catch (err) { toast(friendlyError(err), 'error'); }
  });
};

/* ---------- listing editor ---------- */
function mountListingEditor(el, params) {
  if (!S.ready.vendors || !S.ready.listings) {
    el.innerHTML = '<div class="loading"><span class="spin"></span></div>';
    const off = onData(k => { if ((k === 'vendors' || k === 'listings') && S.ready.vendors && S.ready.listings) { off(); renderRoute(); } });
    return off;
  }
  const editing = params.id ? listingById(params.id) : null;
  if (!isVendor(S.me.uid)) { navigate('#/sell'); return; }
  if (params.id && (!editing || editing.sellerId !== S.me.uid)) { el.innerHTML = '<div class="page">' + pageHead('Edit listing', { back: true }) + emptyCard('bag', 'Listing not found', '') + '</div>'; return; }
  const v = vendorOf(S.me.uid);
  if (!waNumber(v.phone)) { el.innerHTML = '<div class="page page--narrow">' + pageHead('New listing', { back: true }) + emptyCard('wa', 'Add your WhatsApp number first', 'Buyers contact you on WhatsApp, so your shop needs a number before you list items.', '<button class="btn btn--dark btn--sm" data-act="vendor-edit">Add WhatsApp number</button>') + '</div>'; return; }
  const st = { category: editing ? editing.category : (v.categories || [])[0] || 'Rackets', condition: editing ? editing.condition : 'Like new', photos: [] };
  const paintPhotos = () => {
    $('#le-photos').innerHTML = st.photos.map((p, i) => '<div class="ph"><img src="' + p + '" alt=""><button type="button" class="ph__x" data-i="' + i + '" aria-label="Remove photo">' + ico('close') + '</button>' + (i === 0 ? '<span class="ph__main">Cover</span>' : '') + '</div>').join('') +
      (st.photos.length < 4 ? '<button type="button" class="ph ph--add" id="le-add">' + ico('camera') + '<span>Add photo</span></button>' : '');
  };
  el.innerHTML = '<div class="page page--narrow">' + pageHead(editing ? 'Edit listing' : 'New listing', { back: true }) +
    '<label class="label">Photos (up to 4 — the first is the cover)</label><div class="photos" id="le-photos"></div>' +
    '<label class="label">Title</label><input class="input" id="le-title" maxlength="70" placeholder="e.g. Wilson Pro Staff 97 v14, grip 3" value="' + esc(editing ? editing.title : '') + '">' +
    '<label class="label">Category</label><div class="chips-wrap" data-g="category">' + SHOP_CATEGORIES.map(c => '<button type="button" class="fchip ' + (st.category === c ? 'is-on' : '') + '" data-v="' + c + '">' + c + '</button>').join('') + '</div>' +
    '<label class="label">Condition</label><div class="chips-wrap" data-g="condition">' + CONDITIONS.map(c => '<button type="button" class="fchip ' + (st.condition === c ? 'is-on' : '') + '" data-v="' + c + '">' + c + '</button>').join('') + '</div>' +
    '<label class="label">Price (' + CURRENCY + ')</label><input class="input" id="le-price" type="number" inputmode="decimal" min="0" step="1" value="' + (editing ? editing.price : '') + '" placeholder="0">' +
    '<label class="label">Description</label><textarea class="input" id="le-desc" rows="4" maxlength="800" placeholder="Size, grip, how long you\'ve used it, any marks…">' + esc(editing ? editing.description : '') + '</textarea>' +
    '<label class="label">Pickup / delivery</label><input class="input" id="le-del" maxlength="100" value="' + esc(editing ? editing.delivery : (v.address ? 'Pickup at ' + v.address : '')) + '" placeholder="e.g. Pickup in Osu or delivery within Accra">' +
    '<button class="btn btn--dark btn--block btn--lg mt" id="le-save">' + (editing ? 'Save changes' : 'Publish listing') + '</button></div>';
  if (editing) col('listings').doc(editing.id).collection('photos').doc('main').get().then(s => { st.photos = s.exists ? (s.data().photos || []) : editing.thumb ? [editing.thumb] : []; paintPhotos(); }).catch(() => paintPhotos());
  paintPhotos();
  const onClick = async (e) => {
    const chip = e.target.closest('[data-g] .fchip');
    if (chip) { const g = chip.parentElement.dataset.g; st[g] = chip.dataset.v; $$('[data-g=' + g + '] .fchip').forEach(x => x.classList.toggle('is-on', x === chip)); return; }
    const x = e.target.closest('.ph__x'); if (x) { st.photos.splice(Number(x.dataset.i), 1); paintPhotos(); return; }
    if (e.target.closest('#le-add')) {
      const f = await pickImage(); if (!f) return;
      try { st.photos.push(await compressImage(f, 1000, 0.75)); paintPhotos(); } catch (err) { toast(err.message, 'error'); }
      return;
    }
    if (e.target.closest('#le-save')) {
      const title = $('#le-title').value.trim(), price = parseFloat($('#le-price').value);
      if (title.length < 3) return toast('Add a title.', 'error');
      if (isNaN(price) || price < 0) return toast('Enter a price.', 'error');
      if (!st.photos.length) return toast('Add at least one photo.', 'error');
      await busy(e.target.closest('#le-save'), async () => {
        try {
          const thumb = await compressDataUrl(st.photos[0], 360, 0.7);
          const data = { title, titleLower: title.toLowerCase(), category: st.category, condition: st.condition, price: Math.round(price * 100) / 100,
            description: $('#le-desc').value.trim(), delivery: $('#le-del').value.trim(), thumb, photoCount: st.photos.length,
            lat: v.lat != null ? v.lat : null, lng: v.lng != null ? v.lng : null, updatedAt: FV.serverTimestamp() };
          let id = editing && editing.id;
          if (editing) await col('listings').doc(id).update(data);
          else id = (await col('listings').add({ ...data, sellerId: S.me.uid, status: 'active', createdAt: FV.serverTimestamp() })).id;
          await col('listings').doc(id).collection('photos').doc('main').set({ photos: st.photos });
          toast(editing ? 'Listing updated' : 'Your item is live in the shop', 'ok');
          navigate('#/item/' + id);
        } catch (err) { toast(friendlyError(err), 'error'); }
      });
    }
  };
  el.addEventListener('click', onClick);
  return () => el.removeEventListener('click', onClick);
}
function compressDataUrl(dataUrl, maxSide, quality) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, maxSide / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); resolve(c.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

Object.assign(ACT, {
  'shop-cat': (el) => { SHOP.cat = el.dataset.v; renderRoute(); },
  'item-contact': (el) => {
    const l = listingById(el.dataset.id); if (!l) return;
    if (isBlocked(l.sellerId)) return toast('You can\'t contact this seller.', 'error');
    const v = vendorOf(l.sellerId) || {};
    const url = waLink(v.phone, 'Hi ' + (v.businessName || '') + '! I saw your “' + l.title + '” (' + money(l.price) + ') on RUBIX TENNIS. Is it still available?\n' + location.origin + location.pathname + '#/item/' + l.id);
    if (!url) return toast('This vendor hasn\'t added a WhatsApp number yet.', 'error');
    window.open(url, '_blank', 'noopener');
  },
  'vendor-wa': (el) => {
    const v = vendorOf(el.dataset.id) || {};
    const url = waLink(v.phone, 'Hi ' + (v.businessName || '') + '! I found your shop on RUBIX TENNIS.');
    if (!url) return toast('This vendor hasn\'t added a WhatsApp number yet.', 'error');
    window.open(url, '_blank', 'noopener');
  },
  'item-status': async (el) => {
    try { await col('listings').doc(el.dataset.id).update({ status: el.dataset.v, updatedAt: FV.serverTimestamp(), ...(el.dataset.v === 'sold' ? { soldAt: FV.serverTimestamp() } : {}) }); toast(el.dataset.v === 'sold' ? 'Marked as sold 🎉' : el.dataset.v === 'reserved' ? 'Marked reserved' : 'Back on sale', 'ok'); }
    catch (e) { toast(friendlyError(e), 'error'); }
  },
  'item-delete': async (el) => {
    if (!(await confirmSheet('Delete this listing?', 'It will be removed from the shop.', 'Delete', true))) return;
    try { await col('listings').doc(el.dataset.id).collection('photos').doc('main').delete().catch(() => {}); await col('listings').doc(el.dataset.id).delete(); toast('Listing deleted'); navigate('#/sell'); }
    catch (e) { toast(friendlyError(e), 'error'); }
  },
  'item-share': (el) => { const l = listingById(el.dataset.id); const url = location.origin + location.pathname + '#/item/' + el.dataset.id; if (navigator.share) navigator.share({ title: l ? l.title : 'RUBIX shop', text: l ? l.title + ' · ' + money(l.price) : '', url }).catch(() => {}); else copyText(url); },
  'item-report': (el) => { const l = listingById(el.dataset.id); if (l) openReport(l.sellerId, 'Listing: ' + l.title + ' (' + l.id + ')'); }
});

/* ---------- admin: vendor applications ---------- */
function adminVendorsHTML() {
  const all = Array.from(S.vendors.values());
  const pending = all.filter(v => v.status === 'pending').sort((a, b) => toMs(a.submittedAt) - toMs(b.submittedAt));
  const others = all.filter(v => v.status === 'approved' || v.status === 'suspended');
  const vcard = (v, actions) => { const p = playerById(v.uid) || { uid: v.uid, name: '—' };
    return '<div class="card card--pad"><div class="row-flex">' + avatarHTML(p, 'sm') + '<div class="grow"><b>' + esc(v.businessName) + '</b><div class="muted small">' + esc(p.name) + ' · ' + esc(v.kind || '') + (v.submittedAt ? ' · ' + timeAgo(v.submittedAt) : '') + '</div></div>' +
      (v.status === 'suspended' ? '<span class="badge badge--red">Suspended</span>' : v.status === 'approved' ? '<span class="badge badge--green">Approved</span>' : '') + '</div>' +
      '<div class="badges">' + (v.categories || []).map(c => '<span class="badge">' + esc(c) + '</span>').join('') + '</div>' +
      (v.about ? '<p class="bio">' + esc(v.about) + '</p>' : '') +
      '<div class="muted small mt-s">' + (waNumber(v.phone) ? 'WhatsApp ' + esc(fmtWa(v.phone)) + ' · ' : '<b style="color:var(--red)">No WhatsApp number</b> · ') + esc(v.address || 'No address') + (v.lat != null ? ' · pin on map' : '') + '</div>' +
      '<div class="btn-row mt-s">' + actions + '</div></div>'; };
  return '<div class="sec">Waiting for approval <small>' + pending.length + '</small></div>' +
    (pending.length ? pending.map(v => vcard(v, '<button class="btn btn--ghost" data-act="nav" data-to="#/player/' + v.uid + '">Profile</button><button class="btn btn--danger" data-act="vendor-reject" data-id="' + v.uid + '">Reject</button><button class="btn btn--primary" data-act="vendor-approve" data-id="' + v.uid + '">Approve</button>')).join('') : emptyCard('store', 'No applications waiting', '')) +
    '<div class="sec">Vendors <small>' + others.length + '</small></div>' +
    others.map(v => vcard(v, '<button class="btn btn--ghost" data-act="nav" data-to="#/seller/' + v.uid + '">View shop</button>' +
      (v.status === 'approved' ? '<button class="btn btn--danger" data-act="vendor-suspend" data-id="' + v.uid + '">Suspend</button>' : '<button class="btn btn--primary" data-act="vendor-approve" data-id="' + v.uid + '">Reinstate</button>'))).join('');
}
async function tellVendor(uid, text) {
  try { const chatId = await ensureChat(uid); await sendMessage(chatId, text, 'system'); } catch (e) { console.warn(e); }
}
Object.assign(ACT, {
  'vendor-approve': async (el) => {
    try {
      await col('vendors').doc(el.dataset.id).update({ status: 'approved', reviewedBy: S.me.uid, reviewedAt: FV.serverTimestamp(), rejectReason: '' });
      tellVendor(el.dataset.id, '✅ Your RUBIX vendor application was approved. Open Profile → My shop to list your first item. Buyers will contact you on WhatsApp.');
      toast('Vendor approved', 'ok');
    } catch (e) { toast(friendlyError(e), 'error'); }
  },
  'vendor-reject': (el) => {
    const m = openSheet('<h3 class="sheet-title">Reject application</h3><p class="sheet-sub">The applicant sees this reason and can apply again.</p><textarea class="input mt" id="rj-reason" rows="3" maxlength="300" placeholder="e.g. Please add what you sell and a pickup area."></textarea><button class="btn btn--danger btn--block btn--lg mt" id="rj-go">Reject</button>');
    $('#rj-go', m.el).onclick = (e) => busy(e.currentTarget, async () => {
      const reason = $('#rj-reason', m.el).value.trim();
      try { await col('vendors').doc(el.dataset.id).update({ status: 'rejected', rejectReason: reason, reviewedBy: S.me.uid, reviewedAt: FV.serverTimestamp() });
        tellVendor(el.dataset.id, 'Your RUBIX vendor application needs changes' + (reason ? ': ' + reason : '.') + ' You can update it from Profile → Sell gear.');
        m.close(); toast('Application rejected'); } catch (err) { toast(friendlyError(err), 'error'); }
    });
  },
  'vendor-suspend': async (el) => {
    if (!(await confirmSheet('Suspend this vendor?', 'Their listings are hidden from the shop and map until reinstated.', 'Suspend', true))) return;
    try { await col('vendors').doc(el.dataset.id).update({ status: 'suspended', reviewedBy: S.me.uid, reviewedAt: FV.serverTimestamp() }); toast('Vendor suspended'); } catch (e) { toast(friendlyError(e), 'error'); }
  }
});

/* ============================================================
   MEMBER ID CARD + QR
   ============================================================ */
function qrMatrix(text) {
  if (typeof qrcode !== 'function') return null;
  const q = qrcode(0, 'M'); q.addData(text); q.make();
  const n = q.getModuleCount(), m = [];
  for (let r = 0; r < n; r++) { m.push([]); for (let c = 0; c < n; c++) m[r].push(q.isDark(r, c)); }
  return m;
}
function qrSVG(text) {
  const m = qrMatrix(text);
  if (!m) return '<div class="qr-missing">QR unavailable offline</div>';
  const n = m.length, pad = 2, size = n + pad * 2;
  let d = '';
  m.forEach((row, r) => row.forEach((on, c) => { if (on) d += 'M' + (c + pad) + ' ' + (r + pad) + 'h1v1h-1z'; }));
  return '<svg class="qr-svg" viewBox="0 0 ' + size + ' ' + size + '" shape-rendering="crispEdges" role="img" aria-label="QR code"><rect width="' + size + '" height="' + size + '" fill="#fff"/><path d="' + d + '" fill="#0B3D2E"/></svg>';
}
function idRole(p) { return p.isNational ? 'National Team' : p.role === 'admin' ? 'RUBIX Admin' : isVendor(p.uid) ? 'Verified Vendor' : 'Member'; }
function mountIdCard(el) {
  const draw = () => {
    const p = S.me, link = profileLink(p.uid);
    const since = toMs(p.createdAt) ? new Date(toMs(p.createdAt)).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }) : '—';
    el.innerHTML = '<div class="page page--narrow">' + pageHead('My RUBIX ID', { back: true }) +
      (p.userId ? '' : '<button class="id-cta" data-act="id-create"><span class="id-cta__i">' + ico('user') + '</span><span class="grow"><b>Create your user ID</b><small>Built from your Gmail: @' + esc(gmailBase(S.user.email)) + ' — players can always find you, even if you change your name.</small></span>' + ico('chev') + '</button>') +
      '<div class="idcard" id="idcard"><div class="idcard__inner">' +
        '<div class="idcard__top"><div class="idcard__brand"><span class="dot"></span>RUBIX TENNIS</div><span class="idcard__tag">' + esc(idRole(p)) + '</span></div>' +
        '<div class="idcard__body"><div class="idcard__photo">' + avatarHTML(p, 'lg') + '</div><div class="grow"><div class="idcard__name">' + esc(p.name) + '</div>' +
          (p.userId ? '<div class="idcard__uid">' + esc(handleOf(p)) + '</div>' : '') + '<div class="idcard__no">' + memberNo(p.uid) + '</div><div class="idcard__loc">' + esc(p.city || '') + (p.region ? ' · ' + esc(p.region) : '') + '</div></div></div>' +
        '<div class="idcard__qr">' + qrSVG(link) + '</div>' +
        '<div class="idcard__grid"><div class="idcard__cell"><span>NTRP</span><b>' + esc(p.level) + '</b></div><div class="idcard__cell"><span>Rating</span><b>' + ratingOf(p.uid) + '</b></div>' +
          '<div class="idcard__cell"><span>Plays</span><b>' + esc((p.hand || 'R')[0]) + 'H · ' + esc(p.surface || '') + '</b></div><div class="idcard__cell"><span>Since</span><b>' + since + '</b></div></div>' +
        '<div class="idcard__hint">Scan to view this player on RUBIX</div>' +
      '</div></div>' +
      '<div class="btn-row mt"><button class="btn btn--dark" data-act="id-share">' + ico('share') + ' Share ID</button><button class="btn btn--ghost" data-act="id-download">' + ico('download') + ' Save image</button></div>' +
      '<div class="btn-row mt-s"><button class="btn btn--ghost" data-act="id-copy">' + ico('copy') + ' Copy link</button><button class="btn btn--primary" data-act="scan">' + ico('scan') + ' Scan a code</button></div>' +
      '<p class="muted small mt center-text">Anyone who scans your code with their phone camera opens your RUBIX profile, where they can invite you to play or message you.</p>' +
    '</div>';
  };
  draw();
  return onData(k => { if (['players', 'matches', 'vendors'].includes(k)) draw(); });
}
function idCardCanvas() {
  const p = S.me, link = profileLink(p.uid), m = qrMatrix(link);
  const W = 720, H = 1000, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#11523E'); g.addColorStop(1, '#0B3D2E');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.fillStyle = '#C7F464'; x.beginPath(); x.arc(60, 70, 9, 0, Math.PI * 2); x.fill();
  x.font = '900 30px Inter, Arial, sans-serif'; x.fillStyle = '#fff'; x.fillText('RUBIX TENNIS', 82, 81);
  x.font = '800 24px Inter, Arial, sans-serif'; x.fillStyle = '#C7F464'; x.textAlign = 'right'; x.fillText(idRole(p).toUpperCase(), W - 50, 81); x.textAlign = 'left';
  x.font = '900 52px Inter, Arial, sans-serif'; x.fillStyle = '#fff'; x.fillText(p.name.slice(0, 22), 50, 190);
  x.font = '700 30px Inter, Arial, sans-serif'; x.fillStyle = 'rgba(255,255,255,.6)'; x.fillText((p.userId ? '@' + p.userId + '  ·  ' : memberNo(p.uid) + '  ·  ') + 'NTRP ' + p.level, 50, 240);
  if (m) {
    const n = m.length, box = 520, cell = Math.floor(box / (n + 4)), size = cell * (n + 4), ox = Math.round((W - size) / 2), oy = 300;
    x.fillStyle = '#fff'; x.fillRect(ox, oy, size, size);
    x.fillStyle = '#0B3D2E';
    m.forEach((row, r) => row.forEach((on, col2) => { if (on) x.fillRect(ox + (col2 + 2) * cell, oy + (r + 2) * cell, cell, cell); }));
  }
  x.font = '700 26px Inter, Arial, sans-serif'; x.fillStyle = 'rgba(255,255,255,.65)'; x.textAlign = 'center';
  x.fillText('Scan to view this player on RUBIX', W / 2, 900);
  return c;
}
Object.assign(ACT, {
  'id-copy': () => copyText(profileLink(S.me.uid)),
  'id-download': () => {
    const a = document.createElement('a');
    a.href = idCardCanvas().toDataURL('image/png'); a.download = 'RUBIX-ID-' + (S.me.userId || memberNo(S.me.uid)) + '.png';
    document.body.appendChild(a); a.click(); a.remove();
  },
  'id-share': async () => {
    const url = profileLink(S.me.uid);
    try {
      const blob = await new Promise(r => idCardCanvas().toBlob(r, 'image/png'));
      const file = blob ? new File([blob], 'RUBIX-ID.png', { type: 'image/png' }) : null;
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'My RUBIX ID', text: 'Play tennis with me on RUBIX: ' + url }); return; }
      if (navigator.share) { await navigator.share({ title: 'My RUBIX ID', text: 'Play tennis with me on RUBIX', url }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    copyText(url);
  }
});

/* ---------- scanner ---------- */
function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (document.querySelector('script[src="' + src + '"]')) return resolve();
    const s = document.createElement('script'); s.src = src; s.onload = resolve; s.onerror = () => reject(new Error('Could not load the scanner.'));
    document.head.appendChild(s);
  });
}
function handleScanned(text) {
  const m = String(text).match(/#\/(player|item|match|seller|u)\/([\w.-]+)/);
  if (!m) { toast('That isn\'t a RUBIX code.', 'error'); return false; }
  navigate('#/' + m[1] + '/' + m[2]);
  return true;
}
ACT.scan = async () => {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return toast('Camera isn\'t available here — use your phone\'s camera app to scan.', 'error');
  const wrap = document.createElement('div');
  wrap.className = 'scanner';
  wrap.innerHTML = '<video playsinline muted></video><div class="scanner__frame"></div><div class="scanner__hint">Point at a RUBIX QR code</div><button class="icon-btn scanner__x" aria-label="Close">' + ico('close') + '</button>';
  document.body.appendChild(wrap);
  const video = wrap.querySelector('video');
  let stream = null, stopped = false;
  const stop = () => { stopped = true; if (stream) stream.getTracks().forEach(t => t.stop()); wrap.remove(); };
  wrap.querySelector('.scanner__x').onclick = stop;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    video.srcObject = stream; await video.play();
  } catch (e) { stop(); return toast('Camera permission was refused.', 'error'); }
  let detector = null;
  if ('BarcodeDetector' in window) { try { detector = new BarcodeDetector({ formats: ['qr_code'] }); } catch (e) { detector = null; } }
  if (!detector) { try { await loadScript('https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js'); } catch (e) { stop(); return toast(e.message, 'error'); } }
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
  const tick = async () => {
    if (stopped) return;
    if (video.readyState >= 2) {
      let text = null;
      try {
        if (detector) { const codes = await detector.detect(video); if (codes.length) text = codes[0].rawValue; }
        else {
          const w = video.videoWidth, h = video.videoHeight, s = Math.min(1, 640 / Math.max(w, h));
          canvas.width = Math.round(w * s); canvas.height = Math.round(h * s);
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const res = window.jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
          if (res) text = res.data;
        }
      } catch (e) {}
      if (text) { if (navigator.vibrate) navigator.vibrate(80); stop(); handleScanned(text); return; }
    }
    setTimeout(() => requestAnimationFrame(tick), 120);
  };
  tick();
};

/* ============================================================
   RUBIX USER ID (created any time after sign-up, built from Gmail)
   ============================================================ */
ACT['id-create'] = () => {
  const email = (S.user && S.user.email) || '';
  const base = gmailBase(email);
  const cur = S.me.userId || '';
  const curTag = cur.indexOf(base + '-') === 0 ? cur.slice(base.length + 1) : '';
  const m = openSheet('<h3 class="sheet-title">' + (cur ? 'Your user ID' : 'Create your user ID') + '</h3>' +
    '<p class="sheet-sub">Your ID comes from your Gmail (' + esc(email) + '), so players can always find you — even if you change your name. You can add a short tag if you like.</p>' +
    '<div class="id-build"><span class="id-build__base">@' + esc(base) + '</span><span class="id-build__dash">-</span><input class="input" id="idtag" maxlength="15" placeholder="tag (optional)" value="' + esc(curTag) + '" autocapitalize="off" autocomplete="off" spellcheck="false"></div>' +
    '<div class="id-preview">Your ID will be <b id="idprev"></b></div>' +
    '<p class="muted small mt-s">Tag: 2–15 letters or numbers. Players can search for your ID, and your QR code links to it.</p>' +
    '<button class="btn btn--dark btn--block btn--lg mt" id="id-save">' + (cur ? 'Save user ID' : 'Create user ID') + '</button>');
  const inp = $('#idtag', m.el);
  const tag = () => inp.value.trim().toLowerCase().replace(/^-+/, '');
  const paint = () => { $('#idprev', m.el).textContent = '@' + makeUserId(email, tag()); };
  paint(); inp.oninput = paint;
  $('#id-save', m.el).onclick = (e) => busy(e.currentTarget, async () => {
    const t = tag();
    if (!validIdTag(t)) return toast('The tag can only use 2–15 letters or numbers.', 'error');
    const id = makeUserId(email, t);
    if (Array.from(S.players.values()).some(p => p.uid !== S.me.uid && p.userId === id)) return toast('@' + id + ' is taken — try another tag.', 'error');
    try {
      await col('players').doc(S.me.uid).update({ userId: id, updatedAt: FV.serverTimestamp() });
      S.me.userId = id;
      m.close(); toast('Your user ID is @' + id, 'ok'); renderRoute();
    } catch (err) { toast(friendlyError(err), 'error'); }
  });
};
