/* ============================================================
   RUBIX TENNIS — shop.js
   Vendors (apply → admin approves) · gear listings · shop · item pages
   · member ID card with scannable QR · QR scanner
   ============================================================ */

/* ============================================================
   SHOP
   Category + New/Thrift are always visible. "Specs" opens brand,
   size, grip, gender and price filters. Shoes are grouped by size,
   everything else by brand ("All" is grouped by category).
   ============================================================ */
const SHOP = { sport: 'All', q: '', cat: 'All', cond: 'All', specs: false, brand: 'All', size: 'All', grip: 'All', gender: 'All', price: 'All', sort: 'near', view: 'group', saved: false };
const PRICE_BANDS = [['All', 'Any price', 0, Infinity], ['u200', 'Under 200', 0, 200], ['200', '200 – 500', 200, 500], ['500', '500 – 1,000', 500, 1000], ['1000', '1,000+', 1000, Infinity]];
let SHOP_REDRAW = null;

function sizeLabel(l) { return l.size ? (l.category === 'Shoes' ? 'EU ' + l.size : l.size) : ''; }
function listingSpecs(l) {
  const bits = [];
  if (l.brand) bits.push(l.brand);
  if (l.size) bits.push(sizeLabel(l));
  if (l.grip) bits.push('Grip ' + l.grip);
  if (l.gender && l.gender !== 'Unisex') bits.push(l.gender);
  return bits.join(' · ');
}
function condLabel(l) { return condType(l) === 'New' ? 'New' : 'Thrift' + (l.condition && THRIFT_GRADES.includes(l.condition) ? ' · ' + l.condition : ''); }
function condBadge(l) { return '<span class="badge ' + (condType(l) === 'New' ? 'badge--green' : 'badge--thrift') + '">' + esc(condLabel(l)) + '</span>'; }

/* v8.1: one shop for all three sports. A product can suit several (all-court shoes, bags, clothes). */
const SHOP_SPORTS = [['tennis', 'Tennis', 'T'], ['padel', 'Padel', 'P'], ['pickle', 'Pickleball', 'PB']];
function listingSports(l) { const a = Array.isArray(l.sports) ? l.sports.filter(s => ['tennis', 'padel', 'pickle'].includes(s)) : []; return a.length ? a : ['tennis']; }
function sportMarksHTML(l, big) {
  const a = listingSports(l);
  if (a.length === 3) return '<span class="spm spm--all' + (big ? ' spm--big' : '') + '" title="Tennis, padel and pickleball">' + (big ? 'All courts' : 'All') + '</span>';
  return SHOP_SPORTS.filter(([k]) => a.includes(k)).map(([k, n, s]) => '<span class="spm spm--' + k + (big ? ' spm--big' : '') + '" title="' + n + '">' + (big ? n : s) + '</span>').join('');
}
function listingCard(l) {
  const v = vendorOf(l.sellerId) || {};
  const d = haversineKm(S.myLoc, l.lat != null ? l : v);
  return '<div class="lcard" data-act="nav" data-to="#/item/' + l.id + '">' +
    '<div class="lcard__img">' + (l.thumb ? '<img src="' + esc(l.thumb) + '" alt="" loading="lazy">' : ico('bag')) +
      (l.status === 'reserved' ? '<span class="badge badge--amber">Reserved</span>' : l.status === 'sold' ? '<span class="badge badge--dark">Sold</span>' : '') +
      '<span class="lcard__cond ' + (condType(l) === 'New' ? 'is-new' : '') + '">' + esc(condType(l)) + '</span>' +
      (isSaved(l.id) ? '<span class="lcard__saved">' + ico('heart') + '</span>' : '') + '<span class="lcard__sp">' + sportMarksHTML(l) + '</span></div>' +
    '<div class="lcard__body"><div class="lcard__p">' + money(l.price) + '</div><div class="lcard__t">' + esc(l.title) + '</div>' +
    (listingSpecs(l) ? '<div class="lcard__spec">' + esc(listingSpecs(l)) + '</div>' : '') +
    '<div class="lcard__m">' + esc(v.businessName || 'Vendor') + (d != null ? ' · ' + fmtKm(d) : '') + '</div></div></div>';
}
function myVendorStatusHTML() {
  const v = vendorOf(S.me.uid);
  if (!v) return '<button class="shop-cta" data-act="nav" data-to="#/sell"><span class="shop-cta__i">' + ico('store') + '</span><span class="grow"><b>Sell your gear</b><small>Apply once to become a RUBIX vendor. Listing is free.</small></span>' + ico('chev') + '</button>';
  if (v.status === 'approved') return '<button class="shop-cta shop-cta--ok" data-act="nav" data-to="#/sell"><span class="shop-cta__i">' + ico('store') + '</span><span class="grow"><b>' + esc(v.businessName) + '</b><small>Your vendor dashboard · list new gear</small></span>' + ico('chev') + '</button>';
  if (v.status === 'pending') return '<button class="shop-cta" data-act="nav" data-to="#/sell"><span class="shop-cta__i">' + ico('clock') + '</span><span class="grow"><b>Vendor application under review</b><small>An admin will approve it shortly.</small></span>' + ico('chev') + '</button>';
  return '';
}

function shopBase() { // category, condition and saved: always applied
  let items = activeListings();
  if (SHOP.saved) items = items.filter(l => isSaved(l.id));
  if (SHOP.sport !== 'All') items = items.filter(l => listingSports(l).includes(SHOP.sport));
  if (SHOP.cat !== 'All') items = items.filter(l => l.category === SHOP.cat);
  if (SHOP.cond !== 'All') items = items.filter(l => condType(l) === SHOP.cond);
  if (SHOP.q) {
    const q = SHOP.q.toLowerCase();
    items = items.filter(l => [l.title, l.description, l.brand, l.category, sizeLabel(l), l.grip, (vendorOf(l.sellerId) || {}).businessName].join(' ').toLowerCase().includes(q));
  }
  return items;
}
function shopSpecFilter(items, skip) { // the "Specs" filters; skip one so its own chip counts stay useful
  if (!SHOP.specs) return items;
  const band = PRICE_BANDS.find(b => b[0] === SHOP.price);
  return items.filter(l =>
    (skip === 'brand' || SHOP.brand === 'All' || (l.brand || 'Other') === SHOP.brand) &&
    (skip === 'size' || SHOP.size === 'All' || String(l.size || '') === SHOP.size) &&
    (skip === 'grip' || SHOP.grip === 'All' || l.grip === SHOP.grip) &&
    (skip === 'gender' || SHOP.gender === 'All' || l.gender === SHOP.gender || (l.gender === 'Unisex' && SHOP.gender !== 'Kids')) &&
    (skip === 'price' || !band || band[0] === 'All' || (l.price >= band[2] && l.price < band[3])));
}
function shopSort(items) {
  const dist = (l) => haversineKm(S.myLoc, l.lat != null ? l : vendorOf(l.sellerId));
  const a = items.slice();
  if (SHOP.sort === 'near') a.sort((x, y) => (dist(x) ?? 9999) - (dist(y) ?? 9999) || toMs(y.createdAt) - toMs(x.createdAt));
  if (SHOP.sort === 'new') a.sort((x, y) => toMs(y.createdAt) - toMs(x.createdAt));
  if (SHOP.sort === 'low') a.sort((x, y) => x.price - y.price);
  if (SHOP.sort === 'high') a.sort((x, y) => y.price - x.price);
  return a;
}
function countBy(items, fn) { const m = new Map(); items.forEach(l => { const k = fn(l); if (k) m.set(k, (m.get(k) || 0) + 1); }); return m; }
function shopChipRow(label, field, opts) {
  if (opts.length <= 1) return '';
  return '<div class="spec-row"><span class="spec-row__l">' + label + '</span><div class="chips-scroll">' + opts.map(([v, t, n]) =>
    '<button class="chip ' + (SHOP[field] === v ? 'is-on' : '') + '" data-act="shop-set" data-f="' + field + '" data-v="' + esc(v) + '">' + esc(t) + (n != null ? ' <small>' + n + '</small>' : '') + '</button>').join('') + '</div></div>';
}
function shopGroupKey(l) {
  if (SHOP.cat === 'All') return l.category || 'Other';
  if (SHOP.cat === 'Shoes') return l.size ? 'EU ' + l.size : 'Size not given';
  return l.brand || 'Other brands';
}
function shopGroups(items) {
  const g = new Map();
  items.forEach(l => { const k = shopGroupKey(l); if (!g.has(k)) g.set(k, []); g.get(k).push(l); });
  const keys = Array.from(g.keys());
  const last = (k) => /not given|Other/.test(k) ? 1 : 0;
  if (SHOP.cat === 'All') keys.sort((a, b) => SHOP_CATEGORIES.indexOf(a) - SHOP_CATEGORIES.indexOf(b));
  else if (SHOP.cat === 'Shoes') keys.sort((a, b) => last(a) - last(b) || parseFloat(a.slice(3)) - parseFloat(b.slice(3)));
  else keys.sort((a, b) => last(a) - last(b) || g.get(b).length - g.get(a).length || a.localeCompare(b));
  return keys.map(k => ({ key: k, items: g.get(k) }));
}
function groupPick(key) { // tapping "See all" on a group turns it into a filter
  if (SHOP.cat === 'All') return 'data-f="cat" data-v="' + esc(key) + '"';
  if (SHOP.cat === 'Shoes') return key.startsWith('EU ') ? 'data-f="size" data-v="' + esc(key.slice(3)) + '"' : '';
  return key === 'Other brands' ? 'data-f="brand" data-v="Other"' : 'data-f="brand" data-v="' + esc(key) + '"';
}

function mountShop(el) {
  const draw = () => {
    const all = activeListings();
    const base = shopBase();
    const items = shopSort(shopSpecFilter(base));
    const cats = countBy(all, l => l.category);
    const conds = countBy(SHOP.cat === 'All' ? all : all.filter(l => l.category === SHOP.cat), condType);
    const specCount = ['brand', 'size', 'grip', 'gender', 'price'].filter(f => SHOP[f] !== 'All').length;
    let specs = '';
    if (SHOP.specs) {
      const brands = countBy(shopSpecFilter(base, 'brand'), l => l.brand || 'Other');
      const sizes = countBy(shopSpecFilter(base, 'size'), l => l.size ? String(l.size) : '');
      const grips = countBy(shopSpecFilter(base, 'grip'), l => l.grip);
      const genders = countBy(shopSpecFilter(base, 'gender'), l => l.gender);
      const sizeOrder = SHOP.cat === 'Apparel' ? (a, b) => APPAREL_SIZES.indexOf(a) - APPAREL_SIZES.indexOf(b) : (a, b) => (parseFloat(a) || 99) - (parseFloat(b) || 99) || a.localeCompare(b);
      const opt = (m, order, fmt) => [['All', 'All']].concat(Array.from(m.keys()).sort(order).map(k => [k, fmt ? fmt(k) : k, m.get(k)]));
      specs = '<div class="spec-box">' +
        shopChipRow('Brand', 'brand', opt(brands, (a, b) => (a === 'Other') - (b === 'Other') || brands.get(b) - brands.get(a) || a.localeCompare(b))) +
        (SHOP.cat === 'All' || SHOP.cat === 'Shoes' || SHOP.cat === 'Apparel' ? shopChipRow('Size', 'size', opt(sizes, sizeOrder, k => /^\d/.test(k) ? 'EU ' + k : k)) : '') +
        (SHOP.cat === 'All' || SHOP.cat === 'Rackets' ? shopChipRow('Grip', 'grip', opt(grips, (a, b) => a.localeCompare(b), k => k + ' · ' + (GRIP_INCH[k] || ''))) : '') +
        shopChipRow('For', 'gender', opt(genders, (a, b) => GENDERS.indexOf(a) - GENDERS.indexOf(b))) +
        shopChipRow('Price', 'price', PRICE_BANDS.map(b => [b[0], b[0] === 'All' ? b[1] : CURRENCY + ' ' + b[1]])) +
        (specCount ? '<button class="link" data-act="shop-clear">Clear filters</button>' : '<p class="muted small">Pick a category to see its sizes and brands.</p>') +
      '</div>';
    }
    const body = !items.length
      ? emptyCard('bag', all.length ? 'Nothing matches' : 'No gear for sale yet', all.length ? 'Try another category, size or brand.' : 'Approved vendors can list rackets, shoes, strings and more. Be the first!',
          all.length ? '<button class="btn btn--ghost btn--sm" data-act="shop-clear" data-all="1">Show everything</button>' : '<button class="btn btn--dark btn--sm" data-act="nav" data-to="#/sell">Start selling</button>')
      : SHOP.view === 'grid' ? '<div class="lgrid">' + items.map(listingCard).join('') + '</div>'
      : shopGroups(items).map(g => {
          const pick = g.items.length > 4 ? groupPick(g.key) : '';
          return '<div class="group-head"><b>' + esc(g.key) + '</b><small>' + g.items.length + '</small>' + (pick ? '<button class="link" data-act="shop-set" ' + pick + ' data-specs="1">See all</button>' : '') + '</div>' +
            '<div class="lrow">' + g.items.slice(0, 12).map(listingCard).join('') + '</div>';
        }).join('');
    const groupWord = SHOP.cat === 'All' ? 'category' : SHOP.cat === 'Shoes' ? 'size' : 'brand';
    el.innerHTML = '<div class="page">' +
      pageHead('Shop', { back: !matchMedia('(min-width: 900px)').matches, right: '<button class="btn btn--dark btn--sm" data-act="nav" data-to="#/sell">' + ico('tag') + ' Sell</button>' }) +
      myVendorStatusHTML() +
      '<div class="seg seg--sm shop-sports">' + [['All', 'All sports']].concat(SHOP_SPORTS.map(([k, n]) => [k, n])).map(([k, n]) => '<button class="seg__b ' + (SHOP.sport === k ? 'is-on' : '') + '" data-act="shop-set" data-f="sport" data-v="' + k + '">' + (k !== 'All' ? '<span class="spm spm--' + k + '">' + SHOP_SPORTS.find(x => x[0] === k)[2] + '</span>' : '') + n + '<small>' + (k === 'All' ? all.length : all.filter(l => listingSports(l).includes(k)).length) + '</small></button>').join('') + '</div>' +
      '<div class="search">' + ico('search') + '<input id="shopq" placeholder="Search rackets, paddles, shoes, brands…" value="' + esc(SHOP.q) + '"></div>' +
      '<div class="chips-scroll">' + ['All'].concat(SHOP_CATEGORIES.filter(c => cats.get(c) || c === SHOP.cat)).map(c => '<button class="chip ' + (SHOP.cat === c ? 'is-on' : '') + '" data-act="shop-set" data-f="cat" data-v="' + c + '">' + c + (c !== 'All' ? ' <small>' + (cats.get(c) || 0) + '</small>' : '') + '</button>').join('') + '</div>' +
      '<div class="shop-bar2">' +
        '<div class="seg seg--sm seg--inline">' + [['All', 'All'], ['New', 'New'], ['Thrift', 'Thrift']].map(([v, t]) => '<button class="seg__b ' + (SHOP.cond === v ? 'is-on' : '') + '" data-act="shop-set" data-f="cond" data-v="' + v + '">' + t + (v !== 'All' && conds.get(v) ? ' · ' + conds.get(v) : '') + '</button>').join('') + '</div>' +
        '<button class="chip chip--tool ' + (SHOP.specs ? 'is-on' : '') + '" data-act="shop-specs">' + ico('filter', 'ico--xs') + ' Specs' + (specCount ? ' · ' + specCount : '') + '</button>' +
        '<button class="chip chip--tool ' + (SHOP.saved ? 'is-on' : '') + '" data-act="shop-saved">' + ico('heart', 'ico--xs') + ' Saved</button>' +
      '</div>' + specs +
      '<div class="row-flex shop-bar"><span class="muted small grow">' + items.length + ' of ' + all.length + ' items</span>' +
        '<button class="icon-btn icon-btn--flat" data-act="shop-view" title="' + (SHOP.view === 'grid' ? 'Group by ' + groupWord : 'Show as one grid') + '" aria-label="Change layout">' + ico(SHOP.view === 'grid' ? 'layers' : 'grid') + '</button>' +
        '<select class="input input--sm" id="shopSort"><option value="near">Nearest</option><option value="new">Newest</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option></select></div>' +
      (SHOP.view === 'group' && items.length ? '<p class="muted small" style="margin:-4px 0 8px">Grouped by ' + groupWord + '. Scroll a row sideways for more.</p>' : '') +
      body +
    '</div>';
    $('#shopSort').value = SHOP.sort;
    $('#shopSort').onchange = (e) => { SHOP.sort = e.target.value; draw(); };
    const q = $('#shopq');
    q.oninput = debounce(() => { SHOP.q = q.value; const pos = q.selectionStart; draw(); const n = $('#shopq'); n.focus(); n.setSelectionRange(pos, pos); }, 250);
  };
  SHOP_REDRAW = draw;
  draw();
  const off = onData(k => { if (['listings', 'vendors', 'myLoc', 'players'].includes(k) && (!document.activeElement || document.activeElement.id !== 'shopq')) draw(); });
  return () => { off(); SHOP_REDRAW = null; };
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
      (params.uid !== S.me.uid ? '<div class="btn-row"><button class="btn btn--dark" data-act="message" data-id="' + p.uid + '">' + ico('chat') + ' Message</button>' +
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
    const mine = l.sellerId === S.me.uid, saved = isSaved(l.id);
    const pics = (photos && photos.length ? photos : l.thumb ? [l.thumb] : []);
    const d = haversineKm(S.myLoc, l.lat != null ? l : v);
    const wa = !mine && v.phone ? waLink(v.phone, 'Hello, I saw "' + l.title + '" (' + money(l.price) + ') on RUBIX TENNIS. Is it still available?') : '';
    const spec = [['For sports', listingSports(l).map(s => SHOP_SPORTS.find(x => x[0] === s)[1]).join(', ')], ['Category', l.category], ['Brand', l.brand], ['Size', sizeLabel(l)], ['Grip', l.grip ? l.grip + ' · ' + (GRIP_INCH[l.grip] || '') : ''], ['For', l.gender], ['Condition', condLabel(l)]].filter(x => x[1]);
    const similar = activeListings().filter(x => x.id !== l.id && x.category === l.category)
      .map(x => ({ x, s: (x.brand && x.brand === l.brand ? 2 : 0) + (x.size && String(x.size) === String(l.size) ? 3 : 0) + (condType(x) === condType(l) ? 1 : 0) }))
      .sort((a, b) => b.s - a.s).slice(0, 8).map(o => o.x);
    el.innerHTML = '<div class="page page--narrow">' + pageHead('Item', { back: true, right:
        '<button class="icon-btn ' + (saved ? 'is-saved' : '') + '" data-act="item-save" data-id="' + l.id + '" aria-label="' + (saved ? 'Remove from saved' : 'Save') + '">' + ico('heart') + '</button>' +
        '<button class="icon-btn" data-act="item-share" data-id="' + l.id + '" aria-label="Share">' + ico('share') + '</button>' }) +
      '<div class="gallery">' + (pics.length ? pics.map(src => '<div class="gallery__s" data-act="lightbox" data-src="' + esc(src) + '"><img src="' + esc(src) + '" alt=""></div>').join('') : '<div class="gallery__s gallery__s--empty">' + ico('bag', 'ico--lg') + '</div>') + '</div>' +
      (pics.length > 1 ? '<div class="gallery__dots">' + pics.map(() => '<span></span>').join('') + '</div>' : '') +
      '<div class="item-head"><div class="grow"><h2 class="item-title">' + esc(l.title) + '</h2>' +
        '<div class="badges">' + sportMarksHTML(l, true) + condBadge(l) + (l.brand ? '<span class="badge">' + esc(l.brand) + '</span>' : '') + (l.size ? '<span class="badge">' + esc(sizeLabel(l)) + '</span>' : '') +
        (l.status === 'reserved' ? '<span class="badge badge--amber">Reserved</span>' : '') + (l.status === 'sold' ? '<span class="badge badge--dark">Sold</span>' : '') + '</div></div>' +
        '<div class="item-price">' + money(l.price) + '</div></div>' +
      (l.description ? '<p class="bio">' + esc(l.description) + '</p>' : '') +
      '<div class="spec-table">' + spec.map(([k, val]) => '<div><span>' + k + '</span><b>' + esc(val) + '</b></div>').join('') + '</div>' +
      '<div class="card card--pad mt"><div class="info-row">' + ico('nav') + '<div><b>Pickup / delivery</b><div class="muted small">' + esc(l.delivery || 'Arrange with the seller') + (d != null ? ' · ' + fmtKm(d) + ' away' : '') + '</div></div></div>' +
        '<div class="info-row">' + ico('shield') + '<div><b>Pay safely</b><div class="muted small">Meet in a public place, check the item, then pay (cash or Mobile Money). Never pay before you\'ve seen it.</div></div></div>' +
        (condType(l) === 'Thrift' ? '<div class="info-row">' + ico('info') + '<div><b>Thrift item</b><div class="muted small">Pre-owned. Ask the seller for extra photos of any wear before you meet.</div></div></div>' : '') + '</div>' +
      '<div class="seller-card" data-act="nav" data-to="#/seller/' + l.sellerId + '"><div class="sq sq--shop">' + ico('store') + '</div><div class="grow"><b>' + esc(v.businessName || seller.name) + '</b><div class="muted small">' + ico('check', 'ico--xs') + ' Verified vendor · ' + esc(seller.name) + '</div></div>' + ico('chev', 'muted') + '</div>' +
      (mine ? '<div class="sec">Manage listing</div><div class="btn-row"><button class="btn btn--ghost" data-act="nav" data-to="#/sell/edit/' + l.id + '">' + ico('edit') + ' Edit</button>' +
          (l.status === 'active' ? '<button class="btn btn--ghost" data-act="item-status" data-id="' + l.id + '" data-v="reserved">Mark reserved</button>' : l.status === 'reserved' ? '<button class="btn btn--ghost" data-act="item-status" data-id="' + l.id + '" data-v="active">Back on sale</button>' : '') + '</div>' +
          '<div class="btn-row mt-s">' + (l.status !== 'sold' ? '<button class="btn btn--primary" data-act="item-status" data-id="' + l.id + '" data-v="sold">' + ico('check') + ' Mark sold</button>' : '<button class="btn btn--ghost" data-act="item-status" data-id="' + l.id + '" data-v="active">Relist</button>') +
          '<button class="btn btn--danger" data-act="item-delete" data-id="' + l.id + '">' + ico('trash') + ' Delete</button></div>'
        : l.status === 'sold' ? '<div class="notice">This item has been sold.</div>' :
          '<div class="btn-row mt"><button class="btn btn--ghost" data-act="item-offer" data-id="' + l.id + '">' + ico('tag') + ' Make an offer</button>' +
            (wa ? '<a class="btn btn--ghost" target="_blank" rel="noopener" href="' + esc(wa) + '">WhatsApp</a>' : '') + '</div>' +
          '<div class="buy-bar"><div><div class="item-price">' + money(l.price) + '</div><div class="muted small">' + esc(condLabel(l)) + '</div></div>' +
          '<button class="btn btn--dark btn--lg grow" data-act="item-contact" data-id="' + l.id + '">' + ico('chat') + ' Message seller</button></div>' +
          '<button class="link mt" data-act="item-report" data-id="' + l.id + '">Report this listing</button>') +
      (S.isAdmin && !mine ? '<button class="btn btn--danger btn--block mt" data-act="item-delete" data-id="' + l.id + '">Remove listing (admin)</button>' : '') +
      (similar.length ? '<div class="sec">Similar ' + esc(l.category.toLowerCase()) + '</div><div class="lrow">' + similar.map(listingCard).join('') + '</div>' : '') +
    '</div>';
  };
  draw();
  const unsub = col('listings').doc(params.id).collection('photos').doc('main').onSnapshot(s => { photos = s.exists ? (s.data().photos || []) : []; draw(); }, () => {});
  const off = onData(k => { if (['listings', 'vendors', 'players'].includes(k)) draw(); });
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
    '<label class="label">Phone / WhatsApp (shown to buyers)</label><input class="input" id="vf-phone" type="tel" value="' + esc(v.phone || '') + '" placeholder="+233 …">' +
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
    if (typeof lockFormMap === 'function') lockFormMap(map);
    if (st.lat != null) pin(st.lat, st.lng);
    setTimeout(() => { if (!dead && map) map.invalidateSize(); }, 250);
  }
  $('#vf-here', root).onclick = async () => { const loc = await getLocation(true); if (loc) { pin(loc.lat, loc.lng); if (map) map.setView([loc.lat, loc.lng], 17); } };
  $('#vf-clear', root).onclick = () => { st.lat = st.lng = null; if (marker) { marker.remove(); marker = null; } };
  return {
    read: () => ({
      businessName: $('#vf-name', root).value.trim(), kind: st.kind, categories: st.cats,
      about: $('#vf-about', root).value.trim(), phone: $('#vf-phone', root).value.trim(), address: $('#vf-addr', root).value.trim(),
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
        '<div class="promo"><div class="promo__eyebrow">RUBIX SHOP</div><h2>Sell tennis, padel and pickleball gear to players near you</h2><p>Apply once. When an admin approves you, your listings go live in the shop and your shop appears on the map. Listing is free — buyers contact you in RUBIX chat.</p></div>' +
        (v && v.status === 'rejected' ? '<div class="notice notice--red"><b>Your last application wasn\'t approved.</b>' + (v.rejectReason ? ' Reason: ' + esc(v.rejectReason) : '') + ' You can update it and apply again.</div>' : '') +
        '<div id="vform">' + vendorFormHTML(v) + '</div>' +
        '<label class="row-flex mt small"><input type="checkbox" id="vf-ok"> I only sell genuine items I have the right to sell, and I\'ll describe them honestly.</label>' +
        '<button class="btn btn--dark btn--block btn--lg mt" id="vf-go">Submit application</button></div>';
      form = bindVendorForm($('#vform'), v);
      $('#vf-go').onclick = (e) => busy(e.currentTarget, async () => {
        const d = form.read();
        if (d.businessName.length < 2) return toast('Enter your shop or seller name.', 'error');
        if (!d.categories.length) return toast('Choose what you sell.', 'error');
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
        $('#vf-save').onclick = (e) => busy(e.currentTarget, async () => { try { await col('vendors').doc(S.me.uid).update({ ...form.read(), updatedAt: FV.serverTimestamp() }); toast('Application updated', 'ok'); } catch (err) { toast(friendlyError(err), 'error'); } });
        $('#vf-withdraw').onclick = async () => { if (await confirmSheet('Withdraw your application?', '', 'Withdraw', true)) { await col('vendors').doc(S.me.uid).delete(); toast('Application withdrawn'); } };
      }
      return;
    }
    // approved → dashboard
    const mine = S.listings.filter(l => l.sellerId === S.me.uid);
    const count = (st) => mine.filter(l => l.status === st).length;
    el.innerHTML = '<div class="page">' + pageHead('My shop', { back: true, right: '<button class="btn btn--primary btn--sm" data-act="nav" data-to="#/sell/new">' + ico('plus') + ' New listing</button>' }) +
      (typeof bulkLoad === 'function' && bulkLoad() && (bulkLoad().drafts || []).length
        ? '<button class="bulk-resume" data-act="nav" data-to="#/sell/bulk">' + ico('edit') + '<span class="grow"><b>Finish your ' + bulkLoad().drafts.length + ' draft item' + (bulkLoad().drafts.length === 1 ? '' : 's') + '</b><small>Saved on this phone</small></span>' + ico('chev', 'muted') + '</button>'
        : '<button class="bulk-resume" data-act="nav" data-to="#/sell/bulk">' + ico('camera') + '<span class="grow"><b>Add many items at once</b><small>Pick up to 30 photos, then fill in each item</small></span>' + ico('chev', 'muted') + '</button>') +
      '<div class="vendor-hero"><div class="sq sq--lg sq--shop">' + ico('store') + '</div><div class="grow"><div class="h2">' + esc(v.businessName) + '</div>' +
        '<div class="badges"><span class="badge badge--green">' + ico('check', 'ico--xs') + ' Verified vendor</span><span class="badge">' + esc(v.kind) + '</span>' + (v.lat != null ? '<span class="badge">On the map</span>' : '') + '</div></div></div>' +
      '<div class="stats stats--3"><div class="stat stat--hl"><b>' + count('active') + '</b><span>For sale</span></div><div class="stat"><b>' + count('reserved') + '</b><span>Reserved</span></div><div class="stat"><b>' + count('sold') + '</b><span>Sold</span></div></div>' +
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
  const e0 = editing || {};
  const cat0 = e0.category || (v.categories || [])[0] || 'Rackets';
  const knownBrand = (b, cat) => !b || (BRANDS_BY_CAT[cat] || []).includes(b);
  const st = {
    category: cat0, photos: [], sports: editing ? listingSports(editing) : [typeof curSport === 'function' ? curSport() : 'tennis'],
    brand: e0.brand ? (knownBrand(e0.brand, cat0) ? e0.brand : 'Other') : '', brandOther: e0.brand && !knownBrand(e0.brand, cat0) ? e0.brand : '',
    size: e0.size ? String(e0.size) : '', grip: e0.grip || '', gender: e0.gender || '',
    condType: editing ? condType(editing) : 'New', grade: e0.condition && THRIFT_GRADES.includes(e0.condition) ? e0.condition : 'Like new'
  };
  const chips = (g, vals, cur, fmt) => '<div class="chips-wrap" data-g="' + g + '">' + vals.map(x => '<button type="button" class="fchip ' + (cur === x ? 'is-on' : '') + '" data-v="' + esc(x) + '">' + esc(fmt ? fmt(x) : x) + '</button>').join('') + '</div>';
  const specsHTML = () => {
    const cat = st.category, brands = (BRANDS_BY_CAT[cat] || []).concat(['Other']);
    let h = '<label class="label">Brand' + (['Rackets', 'Shoes', 'Apparel'].includes(cat) ? '' : ' (optional)') + '</label>' + chips('brand', brands, st.brand) +
      (st.brand === 'Other' ? '<input class="input mt-s" id="le-brand-other" maxlength="30" placeholder="Brand name" value="' + esc(st.brandOther) + '">' : '');
    if (cat === 'Shoes') h += '<div class="form-row"><div><label class="label">Size (EU)</label><select class="input" id="le-size"><option value="">Choose…</option>' +
        SHOE_SIZES.map(s => '<option value="' + s + '"' + (st.size === s ? ' selected' : '') + '>EU ' + s + '</option>').join('') + '</select>' +
        '<p class="muted small mt-s">UK 8 ≈ EU 42 · US 9 ≈ EU 42.5</p></div><div><label class="label">For</label>' + chips('gender', GENDERS, st.gender) + '</div></div>';
    if (cat === 'Apparel') h += '<label class="label">Size</label>' + chips('size', APPAREL_SIZES, st.size) + '<label class="label">For</label>' + chips('gender', GENDERS, st.gender);
    if (cat === 'Rackets') h += '<label class="label">Grip size</label>' + chips('grip', GRIPS, st.grip, g => g + ' · ' + GRIP_INCH[g]);
    return h;
  };
  const condHTML = () => '<label class="label">Condition</label>' +
    '<div class="seg seg--sm" data-g="condType"><button type="button" class="seg__b fchip-like ' + (st.condType === 'New' ? 'is-on' : '') + '" data-v="New">New</button><button type="button" class="seg__b fchip-like ' + (st.condType === 'Thrift' ? 'is-on' : '') + '" data-v="Thrift">Thrift (pre-owned)</button></div>' +
    (st.condType === 'Thrift' ? chips('grade', THRIFT_GRADES, st.grade) : '');
  const readSpecs = () => {
    const o = $('#le-brand-other'); if (o) st.brandOther = o.value.trim();
    const s = $('#le-size'); if (s) st.size = s.value;
  };
  const paintSpecs = () => { readSpecs(); $('#le-specs').innerHTML = specsHTML(); };
  const paintCond = () => { $('#le-cond').innerHTML = condHTML(); };
  const paintPhotos = () => {
    $('#le-photos').innerHTML = st.photos.map((p, i) => '<div class="ph"><img src="' + p + '" alt=""><button type="button" class="ph__x" data-i="' + i + '" aria-label="Remove photo">' + ico('close') + '</button>' + (i === 0 ? '<span class="ph__main">Cover</span>' : '') + '</div>').join('') +
      (st.photos.length < 4 ? '<button type="button" class="ph ph--add" id="le-add">' + ico('camera') + '<span>Add photo</span></button>' : '');
  };
  el.innerHTML = '<div class="page page--narrow">' + pageHead(editing ? 'Edit listing' : 'New listing', { back: true }) +
    (editing ? '' : '<button class="bulk-tip" data-act="nav" data-to="#/sell/bulk">' + ico('camera', 'ico--xs') + ' Selling several items? <b>Add many at once</b></button>') +
    '<label class="label">Photos (up to 4 — the first is the cover)</label><div class="photos" id="le-photos"></div>' +
    '<label class="label">Title</label><input class="input" id="le-title" maxlength="70" placeholder="e.g. Wilson Pro Staff 97 v14" value="' + esc(e0.title || '') + '">' +
    '<label class="label">Which sports is it for?</label><div class="chips-wrap" data-g="sports">' + SHOP_SPORTS.map(([k, n, s]) => '<button type="button" class="fchip ' + (st.sports.includes(k) ? 'is-on' : '') + '" data-v="' + k + '"><span class="spm spm--' + k + '">' + s + '</span> ' + n + '</button>').join('') + '</div>' +
    '<p class="muted small mt-s">Pick all that fit. Many tennis shoes, bags and clothes also work on padel and pickleball courts.</p>' +
    '<label class="label">Category</label>' + chips('category', SHOP_CATEGORIES, st.category) +
    '<div id="le-specs"></div><div id="le-cond"></div>' +
    '<label class="label">Price (' + CURRENCY + ')</label><input class="input" id="le-price" type="number" inputmode="decimal" min="0" step="1" value="' + (editing ? editing.price : '') + '" placeholder="0">' +
    '<label class="label">Description</label><textarea class="input" id="le-desc" rows="4" maxlength="800" placeholder="How long you\'ve used it, any marks, what\'s included…">' + esc(e0.description || '') + '</textarea>' +
    '<label class="label">Pickup / delivery</label><input class="input" id="le-del" maxlength="100" value="' + esc(editing ? editing.delivery : (v.address ? 'Pickup at ' + v.address : '')) + '" placeholder="e.g. Pickup in Osu or delivery within Accra">' +
    '<button class="btn btn--dark btn--block btn--lg mt" id="le-save">' + (editing ? 'Save changes' : 'Publish listing') + '</button></div>';
  paintSpecs(); paintCond();
  if (editing) col('listings').doc(editing.id).collection('photos').doc('main').get().then(s => { st.photos = s.exists ? (s.data().photos || []) : editing.thumb ? [editing.thumb] : []; paintPhotos(); }).catch(() => paintPhotos());
  paintPhotos();
  const onClick = async (e) => {
    const chip = e.target.closest('[data-g] [data-v]');
    if (chip) {
      const g = chip.closest('[data-g]').dataset.g, val = chip.dataset.v;
      readSpecs();
      if (g === 'category') {
        if (st.category !== val) { st.category = val; if (!knownBrand(st.brand, val) && st.brand !== 'Other') st.brand = ''; st.size = ''; st.grip = ''; }
        $$('[data-g=category] .fchip').forEach(x => x.classList.toggle('is-on', x === chip)); paintSpecs(); return;
      }
      if (g === 'sports') { const on = st.sports.includes(val); if (on && st.sports.length === 1) return toast('Keep at least one sport.', 'error'); st.sports = on ? st.sports.filter(x => x !== val) : st.sports.concat(val); chip.classList.toggle('is-on', !on); return; }
      if (g === 'condType' || g === 'grade') { st[g] = val; paintCond(); return; }
      st[g] = st[g] === val && g !== 'brand' ? '' : val; // tap again to clear size / grip / gender
      paintSpecs(); return;
    }
    const x = e.target.closest('.ph__x'); if (x) { st.photos.splice(Number(x.dataset.i), 1); paintPhotos(); return; }
    if (e.target.closest('#le-add')) {
      const files = typeof pickImages === 'function' ? (await pickImages()).slice(0, 4 - st.photos.length) : [await pickImage()].filter(Boolean);
      for (const f of files) { try { st.photos.push(await compressImage(f, 1000, 0.75)); paintPhotos(); } catch (err) { toast(err.message, 'error'); } }
      return;
    }
    if (e.target.closest('#le-save')) {
      readSpecs();
      const title = $('#le-title').value.trim(), price = parseFloat($('#le-price').value);
      const brand = st.brand === 'Other' ? st.brandOther : st.brand;
      if (title.length < 3) return toast('Add a title.', 'error');
      if (['Rackets', 'Shoes', 'Apparel'].includes(st.category) && !brand) return toast('Choose the brand.', 'error');
      if ((st.category === 'Shoes' || st.category === 'Apparel') && !st.size) return toast('Choose the size.', 'error');
      if (isNaN(price) || price < 0) return toast('Enter a price.', 'error');
      if (!st.photos.length) return toast('Add at least one photo.', 'error');
      const keepSize = st.category === 'Shoes' || st.category === 'Apparel';
      await busy(e.target.closest('#le-save'), async () => {
        try {
          const thumb = await compressDataUrl(st.photos[0], 360, 0.7);
          const data = { title, titleLower: title.toLowerCase(), category: st.category, sports: SHOP_SPORTS.map(x => x[0]).filter(k => st.sports.includes(k)),
            brand: brand || '', size: keepSize ? st.size : '', sizeNum: st.category === 'Shoes' ? parseFloat(st.size) || null : null,
            grip: st.category === 'Rackets' ? st.grip : '', gender: keepSize ? st.gender : '',
            condType: st.condType, condition: st.condType === 'New' ? 'New' : st.grade,
            price: Math.round(price * 100) / 100,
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
  'shop-set': (el) => {
    const f = el.dataset.f, v = el.dataset.v;
    if (f === 'cat') { SHOP.cat = v; SHOP.brand = SHOP.size = SHOP.grip = SHOP.gender = 'All'; }
    else SHOP[f] = SHOP[f] === v && f !== 'cond' && f !== 'sport' ? 'All' : v; // tap a chosen chip again to clear it
    if (el.dataset.specs) { SHOP.specs = true; SHOP.view = 'grid'; }
    if (SHOP_REDRAW) SHOP_REDRAW(); else navigate('#/shop');
  },
  'shop-specs': () => { SHOP.specs = !SHOP.specs; if (SHOP_REDRAW) SHOP_REDRAW(); },
  'shop-saved': () => { SHOP.saved = !SHOP.saved; if (SHOP_REDRAW) SHOP_REDRAW(); },
  'shop-view': () => { SHOP.view = SHOP.view === 'grid' ? 'group' : 'grid'; if (SHOP_REDRAW) SHOP_REDRAW(); },
  'shop-clear': (el) => {
    SHOP.brand = SHOP.size = SHOP.grip = SHOP.gender = SHOP.price = 'All';
    if (el.dataset.all) { SHOP.cat = SHOP.cond = 'All'; SHOP.q = ''; SHOP.saved = false; }
    if (SHOP_REDRAW) SHOP_REDRAW();
  },
  'item-save': async (el) => {
    const id = el.dataset.id, on = isSaved(id);
    try {
      await col('players').doc(S.me.uid).update({ saved: on ? FV.arrayRemove(id) : FV.arrayUnion(id) });
      toast(on ? 'Removed from saved' : 'Saved — find it under Shop → Saved', on ? '' : 'ok');
    } catch (e) { toast(friendlyError(e), 'error'); }
  },
  'item-offer': (el) => {
    const l = listingById(el.dataset.id); if (!l) return;
    if (isBlocked(l.sellerId)) return toast('You can\'t message this seller.', 'error');
    const m = openSheet('<h3 class="sheet-title">Make an offer</h3><p class="sheet-sub">' + esc(l.title) + ' · listed at ' + money(l.price) + '. The seller gets your offer in chat.</p>' +
      '<label class="label">Your offer (' + CURRENCY + ')</label><input class="input" id="of-price" type="number" inputmode="decimal" min="1" value="' + Math.round(l.price * 0.9) + '">' +
      '<label class="label">Message (optional)</label><input class="input" id="of-note" maxlength="140" placeholder="e.g. Can pick up today in Osu">' +
      '<button class="btn btn--dark btn--block btn--lg mt" id="of-go">Send offer</button>');
    $('#of-go', m.el).onclick = (e) => busy(e.currentTarget, async () => {
      const p = parseFloat($('#of-price', m.el).value);
      if (!(p > 0)) return toast('Enter your offer.', 'error');
      try {
        const chatId = await ensureChat(l.sellerId);
        const note = $('#of-note', m.el).value.trim();
        await sendMessage(chatId, '💰 Offer for “' + l.title + '”: ' + money(p) + ' (listed at ' + money(l.price) + ')' + (note ? ' — ' + note : ''));
        m.close(); toast('Offer sent', 'ok'); navigate('#/chat/' + chatId);
      } catch (err) { toast(friendlyError(err), 'error'); }
    });
  },
  'item-contact': async (el) => {
    const l = listingById(el.dataset.id); if (!l) return;
    if (isBlocked(l.sellerId)) return toast('You can\'t message this seller.', 'error');
    try {
      const chatId = await ensureChat(l.sellerId);
      await sendMessage(chatId, '🛒 Interested in “' + l.title + '” · ' + money(l.price) + ' — is it still available?');
      navigate('#/chat/' + chatId);
    } catch (err) { toast(friendlyError(err), 'error'); }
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
  'item-report': (el) => { const l = listingById(el.dataset.id); if (l) openReport(l.sellerId, 'Listing: ' + l.title, { kind: 'listing', id: l.id }); }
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
      '<div class="muted small mt-s">' + (v.phone ? esc(v.phone) + ' · ' : '') + esc(v.address || 'No address') + (v.lat != null ? ' · pin on map' : '') + '</div>' +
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
      tellVendor(el.dataset.id, '✅ Your RUBIX vendor application was approved. Open Me → Sell gear to list your first item.');
      toast('Vendor approved', 'ok');
    } catch (e) { toast(friendlyError(e), 'error'); }
  },
  'vendor-reject': (el) => {
    const m = openSheet('<h3 class="sheet-title">Reject application</h3><p class="sheet-sub">The applicant sees this reason and can apply again.</p><textarea class="input mt" id="rj-reason" rows="3" maxlength="300" placeholder="e.g. Please add what you sell and a pickup area."></textarea><button class="btn btn--danger btn--block btn--lg mt" id="rj-go">Reject</button>');
    $('#rj-go', m.el).onclick = (e) => busy(e.currentTarget, async () => {
      const reason = $('#rj-reason', m.el).value.trim();
      try { await col('vendors').doc(el.dataset.id).update({ status: 'rejected', rejectReason: reason, reviewedBy: S.me.uid, reviewedAt: FV.serverTimestamp() });
        tellVendor(el.dataset.id, 'Your RUBIX vendor application needs changes' + (reason ? ': ' + reason : '.') + ' You can update it from Me → Sell gear.');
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
  return '<svg class="qr-svg" viewBox="0 0 ' + size + ' ' + size + '" shape-rendering="crispEdges" role="img" aria-label="QR code"><rect width="' + size + '" height="' + size + '" fill="#fff"/><path d="' + d + '" fill="#0A1220"/></svg>';
}
function idRole(p) { return p.isNational ? 'National Team' : p.role === 'admin' ? 'RUBIX Admin' : isVendor(p.uid) ? 'Verified Vendor' : 'Member'; }
function mountIdCard(el) {
  const draw = () => {
    const p = S.me, link = profileLink(p.uid);
    const since = toMs(p.createdAt) ? new Date(toMs(p.createdAt)).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }) : '—';
    el.innerHTML = '<div class="page page--narrow">' + pageHead('My RUBIX ID', { back: true }) +
      '<div class="idcard" id="idcard"><div class="idcard__inner">' +
        '<div class="idcard__top"><div class="idcard__brand"><span class="dot"></span>RUBIX TENNIS</div><span class="idcard__tag">' + esc(idRole(p)) + '</span></div>' +
        '<div class="idcard__body"><div class="idcard__photo">' + avatarHTML(p, 'lg') + '</div><div class="grow"><div class="idcard__name">' + esc(p.name) + '</div>' +
          '<div class="idcard__no">' + memberNo(p.uid) + '</div><div class="idcard__loc">' + esc(p.city || '') + (p.region ? ' · ' + esc(p.region) : '') + '</div>' +
          (communitiesOf(p.uid).length ? '<div class="idcard__loc">' + esc(communitiesOf(p.uid).map(c => c.name).join(' · ')) + '</div>' : '') + '</div></div>' +
        '<div class="idcard__qr">' + qrSVG(link) + '</div>' +
        '<div class="idcard__grid"><div class="idcard__cell"><span>' + lvlTag() + '</span><b>' + esc(p.level) + '</b></div><div class="idcard__cell"><span>Rating</span><b>' + ratingOf(p.uid) + '</b></div>' +
          '<div class="idcard__cell"><span>Plays</span><b>' + esc((p.hand || 'R')[0]) + 'H · ' + esc(p.surface || '') + '</b></div><div class="idcard__cell"><span>Since</span><b>' + since + '</b></div></div>' +
        '<div class="idcard__hint">Scan to view this player on RUBIX</div>' +
      '</div></div>' +
      '<div class="btn-row mt"><button class="btn btn--dark" data-act="id-share">' + ico('share') + ' Share ID</button><button class="btn btn--ghost" data-act="id-download">' + ico('download') + ' Save image</button></div>' +
      '<div class="btn-row mt-s"><button class="btn btn--ghost" data-act="id-copy">' + ico('copy') + ' Copy link</button><button class="btn btn--primary" data-act="scan">' + ico('scan') + ' Scan a code</button></div>' +
      '<p class="muted small mt center-text">Anyone who scans your code with their phone camera opens your RUBIX profile, where they can invite you to play or message you.</p>' +
    '</div>';
  };
  draw();
  return onData(k => { if (['players', 'matches', 'vendors', 'communities'].includes(k)) draw(); });
}
function idCardCanvas() {
  const p = S.me, link = profileLink(p.uid), m = qrMatrix(link);
  const W = 720, H = 1000, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#16233A'); g.addColorStop(1, '#0A1220');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.fillStyle = '#D8FF3D'; x.beginPath(); x.arc(60, 70, 9, 0, Math.PI * 2); x.fill();
  x.font = '900 30px Inter, Arial, sans-serif'; x.fillStyle = '#fff'; x.fillText('RUBIX TENNIS', 82, 81);
  x.font = '800 24px Inter, Arial, sans-serif'; x.fillStyle = '#D8FF3D'; x.textAlign = 'right'; x.fillText(idRole(p).toUpperCase(), W - 50, 81); x.textAlign = 'left';
  x.font = '900 52px Inter, Arial, sans-serif'; x.fillStyle = '#fff'; x.fillText(p.name.slice(0, 22), 50, 190);
  x.font = '700 30px Inter, Arial, sans-serif'; x.fillStyle = 'rgba(255,255,255,.6)'; x.fillText(memberNo(p.uid) + '  ·  ' + lvlTag() + ' ' + p.level, 50, 240);
  if (m) {
    const n = m.length, box = 520, cell = Math.floor(box / (n + 4)), size = cell * (n + 4), ox = Math.round((W - size) / 2), oy = 300;
    x.fillStyle = '#fff'; x.fillRect(ox, oy, size, size);
    x.fillStyle = '#0A1220';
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
    a.href = idCardCanvas().toDataURL('image/png'); a.download = 'RUBIX-ID-' + memberNo(S.me.uid) + '.png';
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
  const m = String(text).match(/#\/(player|item|match|seller|club)\/([\w-]+)/);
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
