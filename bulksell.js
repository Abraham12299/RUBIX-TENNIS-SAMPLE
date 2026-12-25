/* RUBIX v8.4 — add many shop items at once.
   1. Pick up to 30 photos in one go (shrunk on the phone, so it stays quick on mobile data).
   2. Choose: one product per photo, or group the photos that show the same item (up to 4 per item).
   3. Fill a short card for each draft; "Apply to all" sets category, sports, condition and pickup at once.
   Drafts are kept on this phone until they are published, so sellers can finish later.
   Each published item is a normal listing, exactly like one made with "New listing". */

const BULK = { max: 30, perItem: 4 };
function bulkKey() { return 'rubix-bulk-' + (S.me ? S.me.uid : ''); }
function bulkLoad() { try { return JSON.parse(localStorage.getItem(bulkKey()) || 'null'); } catch (e) { return null; } }
function bulkSave(st) {
  try { localStorage.setItem(bulkKey(), JSON.stringify({ step: st.step, photos: st.photos, groups: st.groups, drafts: st.drafts, all: st.all })); return true; }
  catch (e) { return false; } // phone storage full: the drafts still work until the page closes
}
function bulkClear() { try { localStorage.removeItem(bulkKey()); } catch (e) {} }

/* several photos from the gallery in one go */
function pickImages() {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = 'image/*'; input.multiple = true; input.style.display = 'none';
    input.onchange = () => { resolve(Array.from(input.files || [])); input.remove(); };
    document.body.appendChild(input); input.click();
  });
}

function mountBulkSell(el) {
  if (!S.ready.vendors || !S.ready.listings) {
    el.innerHTML = '<div class="loading"><span class="spin"></span></div>';
    const off = onData(k => { if ((k === 'vendors' || k === 'listings') && S.ready.vendors && S.ready.listings) { off(); renderRoute(); } });
    return off;
  }
  if (!isVendor(S.me.uid)) { navigate('#/sell'); return; }
  const v = vendorOf(S.me.uid);
  const sport0 = typeof curSport === 'function' ? curSport() : 'tennis';
  const saved = bulkLoad();
  const st = saved && saved.photos && saved.photos.length ? saved : {
    step: 'pick', photos: [], groups: [], drafts: [],
    all: { category: (v.categories || [])[0] || 'Rackets', sports: [sport0], condType: 'New', delivery: v.address ? 'Pickup at ' + v.address : '' }
  };
  st.sel = new Set();
  let busyPick = false;

  const draftFrom = (photoIdx) => ({ photos: photoIdx.map(i => st.photos[i]), title: '', price: '', brand: '', size: '', gender: '', grip: '', desc: '',
    category: st.all.category, sports: st.all.sports.slice(), condType: st.all.condType, grade: 'Like new', delivery: st.all.delivery });

  /* ---------- step 1: pick ---------- */
  const pickHTML = () =>
    '<div class="bulk-hero">' + ico('camera', 'ico--lg') + '<h2>Add many items at once</h2>' +
      '<p class="muted">Pick up to ' + BULK.max + ' photos from your gallery. Next, choose whether each photo is its own item, or group photos of the same item.</p>' +
      '<button class="btn btn--dark btn--lg btn--block mt" data-act="bulk-pick">' + ico('plus') + ' Choose photos</button>' +
      '<p class="muted small mt">Tip: in your gallery, tap and hold one photo, then tap the others to select many.</p></div>';

  /* ---------- step 2: one each, or group ---------- */
  const groupOf = (i) => st.groups.findIndex(g => g.includes(i));
  const arrangeHTML = () => {
    const nGroups = st.groups.length, loose = st.photos.length - st.groups.reduce((a, g) => a + g.length, 0);
    return '<div class="bulk-step">' +
      '<div class="bulk-choice">' +
        '<button class="bulk-opt" data-act="bulk-each">' + ico('copy') + '<span class="grow"><b>One item per photo</b><small>' + st.photos.length + ' photos → ' + st.photos.length + ' items</small></span>' + ico('chev', 'muted') + '</button>' +
      '</div>' +
      '<div class="sec">Or group photos of the same item</div>' +
      '<p class="muted small">Tap the photos that show one item (up to ' + BULK.perItem + '), then tap <b>Group</b>. Photos you don\'t group become one item each.</p>' +
      '<div class="bulk-grid">' + st.photos.map((p, i) => {
        const g = groupOf(i), on = st.sel.has(i);
        return '<button type="button" class="bulk-ph' + (on ? ' is-sel' : '') + (g >= 0 ? ' is-grp' : '') + '" data-ph="' + i + '"' + (g >= 0 ? ' style="--gc:' + GRP_COLORS[g % GRP_COLORS.length] + '"' : '') + '>' +
          '<img src="' + p + '" alt="">' + (g >= 0 ? '<span class="bulk-ph__g">Item ' + (g + 1) + '</span>' : '') + (on ? '<span class="bulk-ph__tick">' + ico('check') + '</span>' : '') + '</button>';
      }).join('') + '</div>' +
      '<div class="bulk-bar">' +
        '<button class="btn btn--ghost" data-act="bulk-addmore"' + (st.photos.length >= BULK.max ? ' disabled' : '') + '>' + ico('plus') + ' Photos</button>' +
        (st.sel.size ? '<button class="btn btn--primary" data-act="bulk-group">Group ' + st.sel.size + '</button>' : '') +
        '<button class="btn btn--dark grow" data-act="bulk-next">Next · ' + (nGroups + loose) + ' item' + (nGroups + loose === 1 ? '' : 's') + '</button>' +
      '</div></div>';
  };

  /* ---------- step 3: fill the drafts ---------- */
  const ready = (d) => d.title.trim().length >= 3 && d.price !== '' && !isNaN(parseFloat(d.price)) && parseFloat(d.price) >= 0 &&
    (!['Rackets', 'Shoes', 'Apparel'].includes(d.category) || d.brand.trim()) && (!['Shoes', 'Apparel'].includes(d.category) || d.size);
  const draftHTML = (d, i) => {
    const sizes = d.category === 'Shoes' ? SHOE_SIZES.map(s => ['' + s, 'EU ' + s]) : d.category === 'Apparel' ? APPAREL_SIZES.map(s => [s, s]) : null;
    return '<div class="bulk-card' + (ready(d) ? ' is-ready' : '') + '" data-d="' + i + '">' +
      '<div class="bulk-card__top"><div class="bulk-card__pics">' + d.photos.map((p, k) => '<img src="' + p + '" alt=""' + (k ? ' class="sm"' : '') + '>').join('') + '</div>' +
        '<div class="grow"><span class="bulk-card__n">Item ' + (i + 1) + ' of ' + st.drafts.length + '</span>' + (ready(d) ? '<span class="badge badge--green">' + ico('check', 'ico--xs') + ' Ready</span>' : '<span class="badge">Needs details</span>') + '</div>' +
        '<button type="button" class="icon-btn" data-act="bulk-del" data-d="' + i + '" aria-label="Remove item">' + ico('trash') + '</button></div>' +
      '<input class="input" data-f="title" maxlength="70" placeholder="Title, e.g. Nike Court Zoom Vapor" value="' + esc(d.title) + '">' +
      '<div class="form-row"><div><input class="input" data-f="price" type="number" inputmode="decimal" min="0" placeholder="Price (' + CURRENCY + ')" value="' + esc(d.price) + '"></div>' +
        '<div><select class="input" data-f="category">' + SHOP_CATEGORIES.map(c => '<option' + (c === d.category ? ' selected' : '') + '>' + esc(c) + '</option>').join('') + '</select></div></div>' +
      (['Rackets', 'Shoes', 'Apparel', 'Balls', 'Bags'].includes(d.category) ? '<input class="input mt-s" data-f="brand" list="bulk-brands-' + esc(d.category) + '" maxlength="30" placeholder="Brand' + (['Rackets', 'Shoes', 'Apparel'].includes(d.category) ? '' : ' (optional)') + '" value="' + esc(d.brand) + '">' : '') +
      (sizes ? '<div class="form-row mt-s"><div><select class="input" data-f="size"><option value="">Size…</option>' + sizes.map(([val, lab]) => '<option value="' + val + '"' + (d.size === val ? ' selected' : '') + '>' + lab + '</option>').join('') + '</select></div>' +
        '<div><select class="input" data-f="gender"><option value="">For…</option>' + GENDERS.map(g => '<option' + (d.gender === g ? ' selected' : '') + '>' + g + '</option>').join('') + '</select></div></div>' : '') +
      '<div class="bulk-card__row">' + SHOP_SPORTS.map(([k, n, s]) => '<button type="button" class="fchip fchip--sm' + (d.sports.includes(k) ? ' is-on' : '') + '" data-sp="' + k + '"><span class="spm spm--' + k + '">' + s + '</span></button>').join('') +
        '<span class="grow"></span><button type="button" class="fchip fchip--sm' + (d.condType === 'New' ? ' is-on' : '') + '" data-cond="New">New</button><button type="button" class="fchip fchip--sm' + (d.condType === 'Thrift' ? ' is-on' : '') + '" data-cond="Thrift">Thrift</button></div>' +
      '<details class="bulk-more"' + (d.desc ? ' open' : '') + '><summary>Description (optional)</summary><textarea class="input" data-f="desc" rows="2" maxlength="800" placeholder="Any marks, what\'s included…">' + esc(d.desc) + '</textarea></details>' +
    '</div>';
  };
  const fillHTML = () => {
    const n = st.drafts.length, r = st.drafts.filter(ready).length;
    return '<div class="bulk-step">' +
      '<div class="card card--pad bulk-all"><b>Apply to all ' + n + ' items</b>' +
        '<div class="form-row mt-s"><div><select class="input" id="ba-cat"><option value="">Category…</option>' + SHOP_CATEGORIES.map(c => '<option>' + esc(c) + '</option>').join('') + '</select></div>' +
          '<div><select class="input" id="ba-cond"><option value="">Condition…</option><option>New</option><option value="Thrift">Thrift (pre-owned)</option></select></div></div>' +
        '<div class="bulk-card__row mt-s">' + SHOP_SPORTS.map(([k, nm, s]) => '<button type="button" class="fchip fchip--sm' + (st.all.sports.includes(k) ? ' is-on' : '') + '" data-allsp="' + k + '"><span class="spm spm--' + k + '">' + s + '</span> ' + nm + '</button>').join('') + '</div>' +
        '<input class="input mt-s" id="ba-del" maxlength="100" placeholder="Pickup / delivery for all" value="' + esc(st.all.delivery || '') + '">' +
        '<button class="btn btn--ghost btn--block mt-s" data-act="bulk-apply">Apply to all</button></div>' +
      st.drafts.map(draftHTML).join('') +
      Object.keys(BRANDS_BY_CAT).map(cat => '<datalist id="bulk-brands-' + esc(cat) + '">' + BRANDS_BY_CAT[cat].map(b => '<option value="' + esc(b) + '">').join('') + '</datalist>').join('') +
      '<div class="bulk-bar bulk-bar--sticky"><span class="bulk-count"><b id="bulk-r">' + r + '</b> of ' + n + ' ready</span>' +
        '<button class="btn btn--dark grow" data-act="bulk-publish"' + (r ? '' : ' disabled') + '>Publish ' + (r === n ? 'all ' : '') + r + '</button></div>' +
      '<p class="muted small mt-s center">Unfinished items stay saved on this phone. Come back any time from My shop.</p></div>';
  };

  const draw = () => {
    const titles = { pick: 'Add many items', arrange: 'Group your photos', fill: 'Item details' };
    el.innerHTML = '<div class="page page--narrow bulk">' + pageHead(titles[st.step], { back: true }) +
      (st.step === 'pick' ? pickHTML() : st.step === 'arrange' ? arrangeHTML() : fillHTML()) + '</div>';
  };
  const paintReady = () => {
    const r = st.drafts.filter(ready).length, n = st.drafts.length;
    const rb = $('#bulk-r', el); if (rb) rb.textContent = r;
    const pb = $('[data-act="bulk-publish"]', el); if (pb) { pb.disabled = !r; pb.textContent = 'Publish ' + (r === n ? 'all ' : '') + r; }
    $$('.bulk-card', el).forEach(c => { const d = st.drafts[+c.dataset.d]; if (!d) return; const ok = ready(d); c.classList.toggle('is-ready', ok);
      const b = $('.bulk-card__top .badge', c); if (b) { b.className = 'badge' + (ok ? ' badge--green' : ''); b.innerHTML = ok ? ico('check', 'ico--xs') + ' Ready' : 'Needs details'; } });
  };

  async function addPhotos() {
    if (busyPick) return;
    const room = BULK.max - st.photos.length;
    if (room <= 0) return toast('Up to ' + BULK.max + ' photos at a time.', 'error');
    const files = (await pickImages()).slice(0, room);
    if (!files.length) return;
    busyPick = true;
    const t = toastLive('Preparing photos…');
    let done = 0, failed = 0;
    for (const f of files) {
      try { st.photos.push(await compressImage(f, 1000, 0.72)); } catch (e) { failed++; }
      done++; t.set('Preparing photo ' + done + ' of ' + files.length + '…');
    }
    t.close(); busyPick = false;
    if (failed) toast(failed + ' photo' + (failed > 1 ? 's' : '') + ' could not be read.', 'error');
    if (st.photos.length) { st.step = 'arrange'; if (!bulkSave(st)) toast('Your phone is low on space, so these drafts won\'t be kept if you leave.', 'error'); draw(); }
  }
  const toItems = (each) => {
    if (each) st.groups = [];
    const used = new Set(st.groups.flat());
    const items = st.groups.map(g => g.slice());
    st.photos.forEach((p, i) => { if (!used.has(i)) items.push([i]); });
    st.drafts = items.map(draftFrom); st.step = 'fill'; st.sel.clear();
    bulkSave(st); draw(); window.scrollTo(0, 0);
  };

  const onClick = async (e) => {
    const a = e.target.closest('[data-act]');
    const act = a && a.dataset.act;
    if (act === 'bulk-pick' || act === 'bulk-addmore') return addPhotos();
    if (act === 'bulk-each') return toItems(true);
    if (act === 'bulk-next') return toItems(false);
    const ph = e.target.closest('[data-ph]');
    if (ph) {
      const i = +ph.dataset.ph, g = groupOf(i);
      if (g >= 0) { st.groups[g] = st.groups[g].filter(x => x !== i); st.groups = st.groups.filter(x => x.length > 1); } // a group of one photo is a single item again
      else if (st.sel.has(i)) st.sel.delete(i);
      else if (st.sel.size >= BULK.perItem) toast('Up to ' + BULK.perItem + ' photos per item.', 'error');
      else st.sel.add(i);
      draw(); return;
    }
    if (act === 'bulk-group') {
      if (st.sel.size < 2) return toast('Pick at least 2 photos of the same item.', 'error');
      st.groups.push(Array.from(st.sel).sort((x, y) => x - y)); st.sel.clear(); bulkSave(st); draw(); return;
    }
    // drafts
    const card = e.target.closest('.bulk-card'), d = card ? st.drafts[+card.dataset.d] : null;
    if (act === 'bulk-del') {
      const i = +a.dataset.d; st.drafts.splice(i, 1); bulkSave(st);
      if (!st.drafts.length) { bulkClear(); navigate('#/sell'); return; }
      draw(); return;
    }
    const sp = e.target.closest('[data-sp]');
    if (sp && d) { const k = sp.dataset.sp, on = d.sports.includes(k); if (on && d.sports.length === 1) return toast('Keep at least one sport.', 'error'); d.sports = on ? d.sports.filter(x => x !== k) : d.sports.concat(k); sp.classList.toggle('is-on', !on); bulkSave(st); return; }
    const cd = e.target.closest('[data-cond]');
    if (cd && d) { d.condType = cd.dataset.cond; $$('[data-cond]', card).forEach(x => x.classList.toggle('is-on', x === cd)); bulkSave(st); return; }
    const asp = e.target.closest('[data-allsp]');
    if (asp) { const k = asp.dataset.allsp, on = st.all.sports.includes(k); if (on && st.all.sports.length === 1) return; st.all.sports = on ? st.all.sports.filter(x => x !== k) : st.all.sports.concat(k); asp.classList.toggle('is-on', !on); return; }
    if (act === 'bulk-apply') {
      const cat = $('#ba-cat', el).value, cond = $('#ba-cond', el).value, del = $('#ba-del', el).value.trim();
      st.drafts.forEach(x => { if (cat) { if (x.category !== cat) { x.size = ''; x.gender = ''; } x.category = cat; } if (cond) x.condType = cond; x.sports = st.all.sports.slice(); if (del) x.delivery = del; });
      if (cat) st.all.category = cat; if (cond) st.all.condType = cond; st.all.delivery = del;
      bulkSave(st); draw(); toast('Applied to all ' + st.drafts.length + ' items', 'ok'); return;
    }
    if (act === 'bulk-publish') return publishAll(a);
  };
  const onInput = (e) => {
    const f = e.target.dataset && e.target.dataset.f, card = e.target.closest('.bulk-card');
    if (!f || !card) return;
    const d = st.drafts[+card.dataset.d]; if (!d) return;
    d[f] = e.target.value;
    if (f === 'category') { d.size = ''; d.gender = ''; bulkSave(st); const i = +card.dataset.d; card.outerHTML = draftHTML(d, i); paintReady(); return; }
    bulkSave(st); paintReady();
  };

  async function publishAll(btn) {
    const ready_ = st.drafts.map((d, i) => [d, i]).filter(([d]) => ready(d));
    if (!ready_.length) return;
    await busy(btn, async () => {
      let ok = 0, fail = 0; const done = new Set();
      for (const [d, i] of ready_) {
        try {
          const price = parseFloat(d.price), keepSize = d.category === 'Shoes' || d.category === 'Apparel';
          const thumb = await compressDataUrl(d.photos[0], 360, 0.7);
          const data = { title: d.title.trim(), titleLower: d.title.trim().toLowerCase(), category: d.category, sports: SHOP_SPORTS.map(x => x[0]).filter(k => d.sports.includes(k)),
            brand: d.brand.trim(), size: keepSize ? d.size : '', sizeNum: d.category === 'Shoes' ? parseFloat(d.size) || null : null,
            grip: '', gender: keepSize ? d.gender : '', condType: d.condType, condition: d.condType === 'New' ? 'New' : (d.grade || 'Like new'),
            price: Math.round(price * 100) / 100, description: (d.desc || '').trim(), delivery: (d.delivery || '').trim(), thumb, photoCount: d.photos.length,
            lat: v.lat != null ? v.lat : null, lng: v.lng != null ? v.lng : null, updatedAt: FV.serverTimestamp(),
            sellerId: S.me.uid, status: 'active', createdAt: FV.serverTimestamp() };
          const id = (await col('listings').add(data)).id;
          await col('listings').doc(id).collection('photos').doc('main').set({ photos: d.photos });
          ok++; done.add(i);
        } catch (err) { fail++; console.warn('bulk publish', err); }
      }
      st.drafts = st.drafts.filter((d, i) => !done.has(i));
      if (st.drafts.length) { bulkSave(st); draw(); } else bulkClear();
      toast(ok + ' item' + (ok === 1 ? ' is' : 's are') + ' live in the shop' + (fail ? ' · ' + fail + ' failed, try again' : '') + (st.drafts.length && !fail ? ' · ' + st.drafts.length + ' still to finish' : ''), fail ? 'error' : 'ok');
      if (!st.drafts.length) navigate('#/sell');
    });
  }

  draw();
  el.addEventListener('click', onClick);
  el.addEventListener('input', onInput);
  el.addEventListener('change', onInput);
  return () => { el.removeEventListener('click', onClick); el.removeEventListener('input', onInput); el.removeEventListener('change', onInput); };
}
const GRP_COLORS = ['#1D5FA8', '#C0582F', '#2E7D5B', '#8A3FB0', '#B8791E', '#0F7F86'];

/* a toast whose text can change while work runs */
function toastLive(text) {
  const root = document.getElementById('toast-root') || document.body;
  const t = document.createElement('div'); t.className = 'toast toast--live'; t.textContent = text; root.appendChild(t); requestAnimationFrame(() => t.classList.add('is-on'));
  return { set: (x) => { t.textContent = x; }, close: () => t.remove() };
}
