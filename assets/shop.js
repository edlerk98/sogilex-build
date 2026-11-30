// Sogilex Products (redesigned 2026-11-30 after the owner tried the first version and a clickable mockup).
// The owner edits their Shop page itself: what they see is what customers see. Tap an item (or "+ Add item") and a
// panel opens with everything about it, photos uploaded right there; tap the title to rename the page; "Look" holds
// the button color, light/dark, grid/list, photo shape, button text and the page link. Each Save updates the page
// in place and saves to the account; once the Shop is online every save updates it too.
// Stored as before (039/041): shops (draft) -> publish_shop -> online_shops -> the Worker builds /shop.
// No AI anywhere: every word, price and link is exactly what was typed. Links: https://, mailto: or tel: only.
(() => {
  const SUPABASE_URL = 'https://sdltqbctuieyjlujsdhj.supabase.co';
  const PUBLISHABLE_KEY = 'sb_publishable_SLyXLfw7hZQTL_xEpofo8g_XgKZZStM'; // public by design; RLS protects data
  const $ = (id) => document.getElementById(id);
  const db = window.supabase.createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
    auth: window.SogilexAuth ? window.SogilexAuth.clientOptions() : { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit' },
  });
  if (window.SogilexUpgrade) SogilexUpgrade.init(db);
  const UP = (m) => !!(window.SogilexUpgrade && window.SogilexUpgrade.offer(m));
  const within = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
  async function session() { try { const { data } = await within(db.auth.getSession(), 10000); return data.session; } catch { return null; } }

  // Limits match 041 shop_check.
  const MAX_CATS = 20, MAX_ITEMS = 100, MAX_PHOTOS = 3, MAX_VALUES = 16, MAX_OPTIONS = 2;
  const LINK_OK = /^(https:\/\/[^\s<>"'`]+|mailto:[^\s<>"'`@]+@[^\s<>"'`@]+|tel:\+?[0-9 ().-]{7,20})$/;
  const BUTTONS = ['Buy', 'Order', 'Book', 'Get a quote', 'Contact us'];
  const SWATCHES = ['#221A26', '#2F6F5E', '#27467F', '#8E3B24', '#A8345A', '#6B4FA0', '#B86E00', '#1F6E8C'];
  const uid8 = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random())).replace(/-/g, '').slice(0, 8);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const str = (v, n) => String(v == null ? '' : v).slice(0, n);
  const vals = (a) => (Array.isArray(a) ? a : []).map((x) => str(x, 24).trim()).filter(Boolean).slice(0, MAX_VALUES);
  const splitList = (v) => String(v || '').split(',').map((x) => x.trim().slice(0, 24)).filter(Boolean).slice(0, MAX_VALUES);

  let uid = null;
  let logoColor = null;
  let shop = null;
  const blankShop = () => ({ name: '', intro: '', button: 'Buy', link: '', look: { accent: 'logo', bg: 'light', layout: 'grid', shape: 'square', home: 'show' }, categories: [] });
  function normalize(d) {
    const s = { ...blankShop(), ...(d || {}) };
    s.name = str(s.name, 60); s.intro = str(s.intro, 160);
    s.button = BUTTONS.includes(s.button) ? s.button : 'Buy';
    s.link = str(s.link, 500);
    const L = { ...blankShop().look, ...(s.look || {}) };
    s.look = {
      accent: L.accent === 'logo' || /^#[0-9a-fA-F]{6}$/.test(L.accent) ? L.accent : 'logo',
      bg: L.bg === 'dark' ? 'dark' : 'light', layout: L.layout === 'list' ? 'list' : 'grid',
      shape: ['tall', 'wide'].includes(L.shape) ? L.shape : 'square',
      home: L.home === 'hide' ? 'hide' : 'show', // up to 6 items on the website's home page
    };
    s.categories = (Array.isArray(s.categories) ? s.categories : []).slice(0, MAX_CATS).map((c) => ({
      id: c.id || uid8(), name: str(c.name, 60),
      items: (Array.isArray(c.items) ? c.items : []).filter((it) => it && String(it.name || '').trim()).map((it) => {
        let options = (Array.isArray(it.options) ? it.options : []).map((o) => ({ label: str(o && o.label, 24), values: vals(o && o.values) }));
        if (!options.length) { // lists saved before options existed
          if (vals(it.sizes).length) options.push({ label: 'Size', values: vals(it.sizes) });
          if (vals(it.colors).length) options.push({ label: 'Color', values: vals(it.colors) });
        }
        return { id: it.id || uid8(), name: str(it.name, 80), price: str(it.price, 24), desc: str(it.desc, 400),
          photos: (Array.isArray(it.photos) ? it.photos : []).filter((x) => typeof x === 'string').slice(0, MAX_PHOTOS),
          options: options.filter((o) => o.label.trim() && o.values.length).slice(0, MAX_OPTIONS), sold: !!it.sold, buy: str(it.buy, 500) };
      }),
    }));
    // A brand-new shop starts with one category, ready for its first item.
    if (!s.categories.length) s.categories = [{ id: uid8(), name: 'Products', items: [] }];
    return s;
  }
  const itemCount = () => shop.categories.reduce((n, c) => n + c.items.length, 0);
  const accentColor = () => (shop.look.accent === 'logo' ? logoColor || '#221A26' : shop.look.accent);
  function onColor(hex) { // white or dark text on the button, whichever reads better
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return 1.05 / (L + 0.05) >= (L + 0.05) / 0.05 ? '#FFFFFF' : '#17121B';
  }

  // ---------- photos: uploaded from an item, kept in the business's photo library ----------
  let library = []; let links = {};
  async function loadPhotos(force) {
    if (!window.SogilexPhotos) return;
    try { library = await SogilexPhotos.list(db); links = await SogilexPhotos.links(db, uid, library, force); } catch { /* shown without previews */ }
  }
  const thumb = (id) => links[id + ':t'] || links[id] || null;

  // ---------- the page, exactly as customers will see it ----------
  function render() {
    const root = $('shop'); const L = shop.look; const ac = accentColor();
    root.className = 'shop' + (L.bg === 'dark' ? ' dark' : '') + (L.layout === 'list' ? ' list' : '');
    root.style.setProperty('--ac', ac); root.style.setProperty('--on', onColor(ac));
    root.style.setProperty('--ratio', L.shape === 'tall' ? '4/5' : L.shape === 'wide' ? '4/3' : '1');
    const card = (c, it) => {
      const link = it.buy || shop.link;
      const img = it.photos[0] && thumb(it.photos[0]) ? `<img src="${esc(thumb(it.photos[0]))}" alt="">` : '<span>Add a photo</span>';
      return `<button class="card${it.sold ? ' sold' : ''}" type="button" data-edit="${c.id}|${it.id}" aria-label="Change ${esc(it.name)}">
        <span class="edit-chip" aria-hidden="true">Edit</span><span class="ph">${img}</span>
        <span class="bd"><span class="nm">${esc(it.name)}</span>${it.price ? `<span class="pr">${esc(it.price)}</span>` : ''}${it.desc ? `<span class="ds">${esc(it.desc)}</span>` : ''}
        ${it.options.map((o) => `<span class="op"><b>${esc(o.label)}:</b> ${esc(o.values.join(', '))}</span>`).join('')}
        ${it.sold ? '<span class="sold-l">Sold out</span>' : link && LINK_OK.test(link) ? `<span class="buy">${esc(shop.button)}</span>` : ''}</span></button>`;
    };
    root.innerHTML = `
      <h1 class="s-title editable" tabindex="0" role="button" data-page aria-label="Change the page title">${esc(shop.name || 'Shop')}</h1>
      <p class="s-intro editable${shop.intro ? '' : ' s-intro-empty'}" tabindex="0" role="button" data-page>${esc(shop.intro || 'Add a line about your shop')}</p>
      <nav class="tabs" aria-label="Categories">${shop.categories.length > 1 ? shop.categories.map((c) => `<button class="tab" type="button" data-jump="${c.id}">${esc(c.name || 'Products')}</button>`).join('') : ''}
        <button class="tab add" type="button" data-addcat${shop.categories.length >= MAX_CATS ? ' disabled' : ''}>+ Category</button></nav>
      ${shop.categories.map((c) => `<section class="cat" id="cat-${c.id}">
        <div class="cat-h"><h2>${esc(c.name || 'Products')}</h2><button type="button" data-cat="${c.id}">Rename or move</button></div>
        <div class="grid">${c.items.map((it) => card(c, it)).join('')}
          <button class="add-card" type="button" data-add="${c.id}"${itemCount() >= MAX_ITEMS ? ' disabled' : ''}>${itemCount() >= MAX_ITEMS ? '100 items is the most for now' : '+ Add item'}</button></div></section>`).join('')}`;
    paintBar();
  }

  // ---------- saving and going online ----------
  let online = { can_publish: false, slug: null, site_slug: null, menu_slug: null };
  async function loadOnline() {
    try { const { data, error } = await db.rpc('my_shop').abortSignal(AbortSignal.timeout(8000)); if (error) throw error; online = data || online; } catch { /* stays as is */ }
  }
  function paintBar() {
    const live = $('shop-live');
    if (online.slug) {
      const url = `https://${online.slug}.sogilex.net/shop`;
      live.innerHTML = `Online at <a href="${esc(url)}" target="_blank" rel="noopener">${esc(url.replace('https://', ''))} ↗</a>`;
      live.hidden = false; $('online-btn').textContent = 'Online ✓';
    } else { live.hidden = true; $('online-btn').textContent = 'Put online'; }
  }
  function say(t) { $('save-state').textContent = t; }
  // What goes online: text trimmed, empty categories left out.
  function clean() {
    return { name: shop.name.trim(), intro: shop.intro.trim(), button: shop.button, link: shop.link.trim(), look: { ...shop.look },
      categories: shop.categories.map((c) => ({ id: c.id, name: c.name.trim(), items: c.items.map((it) => ({ ...it, options: it.options.map((o) => ({ label: o.label.trim(), values: o.values })) })) })).filter((c) => c.items.length) };
  }
  async function save(msg) {
    say('Saving…');
    try {
      const { error } = await db.from('shops').upsert({ user_id: uid, data: shop, updated_at: new Date().toISOString() }).abortSignal(AbortSignal.timeout(10000));
      if (error) throw error;
      say('Saved');
      if (msg) toast(msg);
    } catch { say("Couldn't save. Check your connection."); toast("Couldn't save. Check your connection and try again."); return false; }
    if (online.slug) await publish(true);
    return true;
  }
  async function publish(quiet) {
    try {
      const { data, error } = await db.rpc('publish_shop', { p_data: clean() }).abortSignal(AbortSignal.timeout(10000));
      if (error) throw error;
      online.slug = data.slug; paintBar();
      if (!quiet) toast('Your Shop page is online. Changes show within a minute.');
      syncPhotos();
      return true;
    } catch (e) { toast((e && e.message) || "Couldn't update your Shop page. Check your connection."); UP(e && e.message); return false; }
  }
  // The Shop page's photos are copied by the publishing service with the owner's sign-in, in rounds of up to 45.
  let syncedPhotos = null;
  async function syncPhotos() {
    const key = online.slug + '|' + clean().categories.flatMap((c) => c.items.flatMap((it) => it.photos)).join(',');
    if (key === syncedPhotos) return;
    try {
      const s = await session(); if (!s) return;
      for (let round = 0; round < 8; round++) {
        const res = await fetch('https://api.sogilex.net/shop-photos', { method: 'POST', headers: { Authorization: `Bearer ${s.access_token}`, 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(30000) });
        if (!res.ok) return;
        const j = await res.json(); if (!j.more) break;
      }
      syncedPhotos = key;
    } catch { /* tried again on the next save */ }
  }

  // ---------- panels ----------
  let lastFocus = null;
  function open(html, onReady) {
    lastFocus = document.activeElement;
    const s = $('sheet'); s.innerHTML = html; s.hidden = false; $('scrim').hidden = false;
    s.onclick = null; s.onchange = null; s.oninput = null;
    if (onReady) onReady(s);
    const f = s.querySelector('input:not([type=file]), textarea, select, button'); if (f) f.focus();
  }
  function close() { $('sheet').hidden = true; $('scrim').hidden = true; $('sheet').innerHTML = ''; if (lastFocus && lastFocus.focus) lastFocus.focus(); }
  function toast(t) { const el = $('toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { el.hidden = true; }, 4200); }
  $('scrim').addEventListener('click', close);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('sheet').hidden) close(); });

  // One item: everything about it, photos uploaded right here.
  function editItem(catId, itemId) {
    const cat = shop.categories.find((c) => c.id === catId);
    const orig = itemId ? cat.items.find((i) => i.id === itemId) : null;
    const idx = orig ? cat.items.indexOf(orig) : -1;
    const it = orig ? JSON.parse(JSON.stringify(orig)) : { id: uid8(), name: '', price: '', desc: '', photos: [], options: [], sold: false, buy: '' };
    let where = catId; let picking = false; let busy = false;
    const optText = it.options.map((o) => ({ label: o.label, values: o.values.join(', ') }));
    const draw = (s) => {
      const lib = library.filter((p) => !it.photos.includes(p.id));
      s.innerHTML = `
        <h2 id="sheet-h">${orig ? 'Change item' : 'New item'}</h2>
        <p class="sub">Changes show on your page as soon as you press Save.</p>
        <div class="f"><span class="lbl">Photos (up to 3)</span><div class="photos">
          ${it.photos.map((p, i) => `<div class="thumb">${thumb(p) ? `<img src="${esc(thumb(p))}" alt="Photo ${i + 1}">` : ''}<button type="button" data-rmphoto="${i}" aria-label="Remove photo ${i + 1}">×</button></div>`).join('')}
          ${it.photos.length < MAX_PHOTOS ? `<label class="add-photo${busy ? ' busy' : ''}" for="i-file">${busy ? 'Uploading…' : '+ Add photo'}</label><input id="i-file" type="file" accept="image/*" hidden${busy ? ' disabled' : ''}>` : ''}</div>
          ${it.photos.length < MAX_PHOTOS && lib.length ? `<button class="linkish" type="button" data-pick>${picking ? 'Hide your photos' : 'Or choose from your photos'}</button>` : ''}
          ${picking ? `<div class="pick">${lib.map((p) => `<button type="button" class="pick-ph" data-use="${p.id}" aria-label="Use ${esc(p.name || 'this photo')}">${thumb(p.id) ? `<img src="${esc(thumb(p.id))}" alt="">` : ''}</button>`).join('')}</div>` : ''}
          <p class="hint" id="i-photo-hint">From your phone or computer.</p></div>
        <div class="f"><label for="i-name">Name</label><input class="in" id="i-name" maxlength="80" value="${esc(it.name)}" placeholder="What you sell, a product or a service"></div>
        <div class="row2"><div class="f"><label for="i-price">Price</label><input class="in" id="i-price" maxlength="24" value="${esc(it.price)}" placeholder='$25, or "Ask us"'></div>
          <div class="f"><label for="i-cat">Category</label><select class="in" id="i-cat">${shop.categories.map((c) => `<option value="${c.id}"${c.id === where ? ' selected' : ''}>${esc(c.name || 'Products')}</option>`).join('')}</select></div></div>
        <div class="f"><label for="i-desc">Description (optional)</label><textarea class="in" id="i-desc" maxlength="400" placeholder="What it is, what it's made of, or what's included">${esc(it.desc)}</textarea></div>
        <div class="f"><span class="lbl">Choices customers pick from (optional)</span>
          ${optText.map((o, i) => `<div class="opt"><input class="in" id="i-ol${i}" maxlength="24" value="${esc(o.label)}" placeholder="Like Size or Flavor" aria-label="Choice name"><input class="in" id="i-ov${i}" maxlength="400" value="${esc(o.values)}" placeholder="Small, Medium, Large" aria-label="Choices, with commas"><button type="button" data-rmopt="${i}" aria-label="Remove these choices">×</button></div>`).join('')}
          ${optText.length < MAX_OPTIONS ? `<button class="linkish" type="button" data-addopt>+ Add choices, like size or flavor</button>` : ''}</div>
        <label class="check"><input type="checkbox" id="i-sold"${it.sold ? ' checked' : ''}> Sold out</label>
        <div class="f"><label for="i-buy">Where the "${esc(shop.button)}" button goes (optional)</label><input class="in" id="i-buy" maxlength="500" value="${esc(it.buy)}" inputmode="url" autocomplete="off" spellcheck="false" placeholder="https://, mailto: or tel:">
          <p class="hint" id="i-buy-hint">${shop.link ? 'Leave it empty to use your page link (in Look).' : 'Your Square, Etsy, Shopify or booking page. Leave it empty for no button.'}</p></div>
        <div class="actions"><button class="btn" type="button" data-save>Save</button><button class="btn btn-secondary" type="button" data-close>Cancel</button>${orig ? '<button class="btn btn-secondary danger" type="button" data-del>Delete</button>' : ''}</div>
        <div id="i-confirm"></div>`;
    };
    const read = (s) => {
      it.name = s.querySelector('#i-name').value; it.price = s.querySelector('#i-price').value; it.desc = s.querySelector('#i-desc').value;
      it.sold = s.querySelector('#i-sold').checked; it.buy = s.querySelector('#i-buy').value.trim(); where = s.querySelector('#i-cat').value;
      optText.forEach((o, i) => { o.label = s.querySelector('#i-ol' + i).value; o.values = s.querySelector('#i-ov' + i).value; });
    };
    open('', (s) => {
      draw(s);
      s.onchange = async (e) => {
        if (e.target.id !== 'i-file' || !e.target.files[0] || !window.SogilexPhotos) return;
        read(s); busy = true; draw(s);
        try {
          const row = await SogilexPhotos.add(db, uid, e.target.files[0]);
          library.push(row); links = await SogilexPhotos.links(db, uid, library); it.photos.push(row.id);
          busy = false; draw(s);
        } catch (err) { busy = false; draw(s); const h = s.querySelector('#i-photo-hint'); h.textContent = (err && err.message) || "That photo didn't upload. Try again."; h.classList.add('err'); }
      };
      s.onclick = async (e) => {
        const t = e.target.closest('button'); if (!t) return;
        if (t.dataset.close !== undefined) return close();
        if (t.dataset.pick !== undefined) { read(s); picking = !picking; return draw(s); }
        if (t.dataset.use) { read(s); if (it.photos.length < MAX_PHOTOS) it.photos.push(t.dataset.use); picking = false; return draw(s); }
        if (t.dataset.rmphoto !== undefined) { read(s); it.photos.splice(+t.dataset.rmphoto, 1); return draw(s); }
        if (t.dataset.addopt !== undefined) { read(s); optText.push({ label: '', values: '' }); draw(s); return s.querySelector('#i-ol' + (optText.length - 1)).focus(); }
        if (t.dataset.rmopt !== undefined) { read(s); optText.splice(+t.dataset.rmopt, 1); return draw(s); }
        if (t.dataset.del !== undefined) {
          s.querySelector('#i-confirm').innerHTML = `<div class="confirm"><p>Delete <b>${esc(it.name || 'this item')}</b> from your page?</p><div class="row"><button class="btn btn-secondary danger small" type="button" data-delyes>Yes, delete</button><button class="btn btn-secondary small" type="button" data-delno>Keep it</button></div></div>`;
          return;
        }
        if (t.dataset.delno !== undefined) { s.querySelector('#i-confirm').innerHTML = ''; return; }
        if (t.dataset.delyes !== undefined) { cat.items = cat.items.filter((i) => i.id !== it.id); close(); render(); return save(`Deleted "${it.name || 'item'}".`); }
        if (t.dataset.save !== undefined) {
          if (busy) return;
          read(s);
          if (!it.name.trim()) { const n = s.querySelector('#i-name'); n.setAttribute('aria-invalid', 'true'); n.placeholder = 'Give it a name first'; n.focus(); return; }
          if (it.buy && !LINK_OK.test(it.buy)) { const n = s.querySelector('#i-buy'); n.setAttribute('aria-invalid', 'true'); const h = s.querySelector('#i-buy-hint'); h.textContent = 'Use a link starting with https://, or mailto: or tel:'; h.classList.add('err'); n.focus(); return; }
          it.name = it.name.trim().slice(0, 80); it.price = it.price.trim().slice(0, 24); it.desc = it.desc.trim().slice(0, 400);
          it.options = optText.map((o) => ({ label: o.label.trim().slice(0, 24), values: splitList(o.values) })).filter((o) => o.label && o.values.length);
          cat.items = cat.items.filter((i) => i.id !== it.id);
          if (orig && where === catId) cat.items.splice(idx, 0, it); else shop.categories.find((c) => c.id === where).items.push(it);
          close(); render(); save(`Saved "${it.name}".`);
        }
      };
    });
  }

  // The page title and the line under it.
  function editPage() {
    open(`<h2 id="sheet-h">Page title</h2><p class="sub">The big title at the top of your Shop page.</p>
      <div class="f"><label for="p-title">Title</label><input class="in" id="p-title" maxlength="60" value="${esc(shop.name)}" placeholder="Shop, Our products, Services and prices"></div>
      <div class="f"><label for="p-intro">A line under it (optional)</label><input class="in" id="p-intro" maxlength="160" value="${esc(shop.intro)}" placeholder="Free local pickup. Call for custom orders."></div>
      <div class="actions"><button class="btn" type="button" id="p-save">Save</button><button class="btn btn-secondary" type="button" id="p-x">Cancel</button></div>`,
    (s) => {
      s.querySelector('#p-x').onclick = close;
      s.querySelector('#p-save').onclick = () => { shop.name = s.querySelector('#p-title').value.trim(); shop.intro = s.querySelector('#p-intro').value.trim(); close(); render(); save('Saved the page title.'); };
    });
  }

  // A category: new, renamed, moved or deleted.
  function editCat(catId) {
    const c = catId ? shop.categories.find((x) => x.id === catId) : null;
    open(`<h2 id="sheet-h">${c ? 'Category' : 'New category'}</h2><p class="sub">Categories become the buttons across the top of your page.</p>
      <div class="f"><label for="c-name">Name</label><input class="in" id="c-name" maxlength="60" value="${c ? esc(c.name) : ''}" placeholder="Best sellers, Gifts, Services"></div>
      <div class="actions"><button class="btn" type="button" id="c-save">Save</button><button class="btn btn-secondary" type="button" id="c-x">Cancel</button></div>
      ${c && shop.categories.length > 1 ? '<div class="row" style="margin-top:12px"><button class="btn btn-secondary small" type="button" id="c-up">Move left</button><button class="btn btn-secondary small" type="button" id="c-down">Move right</button><button class="btn btn-secondary small danger" type="button" id="c-del">Delete category</button></div>' : ''}
      <div id="c-confirm"></div>`,
    (s) => {
      s.querySelector('#c-x').onclick = close;
      s.querySelector('#c-save').onclick = () => {
        const v = s.querySelector('#c-name').value.trim(); if (!v) { s.querySelector('#c-name').setAttribute('aria-invalid', 'true'); return; }
        if (c) c.name = v; else shop.categories.push({ id: uid8(), name: v, items: [] });
        close(); render(); save(c ? 'Saved.' : `Added "${v}". Now add items to it.`);
      };
      if (!c || shop.categories.length < 2) return;
      const moveBy = (d) => { const i = shop.categories.indexOf(c), j = i + d; if (j < 0 || j >= shop.categories.length) return; [shop.categories[i], shop.categories[j]] = [shop.categories[j], shop.categories[i]]; render(); save('Moved.'); };
      s.querySelector('#c-up').onclick = () => moveBy(-1); s.querySelector('#c-down').onclick = () => moveBy(1);
      s.querySelector('#c-del').onclick = () => {
        s.querySelector('#c-confirm').innerHTML = `<div class="confirm"><p>Delete <b>${esc(c.name)}</b> and its ${c.items.length} item${c.items.length === 1 ? '' : 's'}?</p><div class="row"><button class="btn btn-secondary danger small" type="button" id="c-yes">Yes, delete</button><button class="btn btn-secondary small" type="button" id="c-no">Keep it</button></div></div>`;
        s.querySelector('#c-no').onclick = () => { s.querySelector('#c-confirm').innerHTML = ''; };
        s.querySelector('#c-yes').onclick = () => { shop.categories = shop.categories.filter((x) => x !== c); close(); render(); save('Deleted.'); };
      };
    });
  }

  // Look: how the page looks, in one short panel; the page changes behind it as you tap. Saved when you press Done.
  function editLook() {
    const L = shop.look;
    const draw = (s) => {
      const pick = (k, v, t, extra) => `<button class="choice${extra || ''}" type="button" aria-pressed="${L[k] === v}" data-k="${k}" data-v="${v}"${k === 'accent' && v !== 'logo' ? ` style="background:${v}" aria-label="Color ${v}"` : ''}>${t}</button>`;
      s.innerHTML = `<h2 id="sheet-h">Look</h2><p class="sub">Your page changes behind this panel as you tap.</p>
        <div class="f"><span class="lbl">Button color</span><div class="choices">${pick('accent', 'logo', `<i class="dot" style="background:${logoColor || '#221A26'}"></i>From my logo`)}${SWATCHES.map((c) => pick('accent', c, '', ' sw')).join('')}
          <label class="choice any"><input type="color" id="l-any" value="${/^#/.test(L.accent) ? L.accent : '#2F6F5E'}"> Any color</label></div></div>
        <div class="f"><span class="lbl">Background</span><div class="choices">${pick('bg', 'light', 'Light')}${pick('bg', 'dark', 'Dark')}</div></div>
        <div class="f"><span class="lbl">Layout</span><div class="choices">${pick('layout', 'grid', 'Grid, big photos')}${pick('layout', 'list', 'List, small photos')}</div></div>
        <div class="f"><span class="lbl">Photo shape</span><div class="choices">${pick('shape', 'square', 'Square')}${pick('shape', 'tall', 'Tall')}${pick('shape', 'wide', 'Wide')}</div></div>
        <div class="f"><span class="lbl">On your website's home page</span><div class="choices">${pick('home', 'show', 'Show 6 items')}${pick('home', 'hide', "Don't show items")}</div><p class="hint">Your website's menu bar always gets a Shop button. "Show 6 items" also adds a few of your items above your Contact section, with photos first and sold-out items left out.</p></div>
        <div class="f"><label for="l-btn">Button text</label><select class="in" id="l-btn">${BUTTONS.map((b) => `<option${b === shop.button ? ' selected' : ''}>${b}</option>`).join('')}</select></div>
        <div class="f"><label for="l-link">Page link: where buttons go when an item has no link of its own (optional)</label><input class="in" id="l-link" value="${esc(shop.link)}" inputmode="url" autocomplete="off" spellcheck="false" placeholder="https://, mailto: or tel:"><p class="hint" id="l-hint">Your online store, booking page, email (mailto:you@yourbusiness.com) or phone (tel:+15551234567).</p></div>
        <div class="actions"><button class="btn" type="button" data-done>Done</button></div>
        ${online.slug ? '<div class="f" style="margin-top:18px"><button class="btn btn-secondary small danger" type="button" data-offline>Take my Shop page offline</button></div>' : ''}<div id="l-confirm"></div>`;
    };
    open('', (s) => {
      draw(s);
      s.onclick = async (e) => {
        const t = e.target.closest('button'); if (!t) return;
        if (t.dataset.done !== undefined) {
          const v = s.querySelector('#l-link').value.trim();
          if (v && !LINK_OK.test(v)) { const h = s.querySelector('#l-hint'); h.textContent = 'Use a link starting with https://, or mailto: or tel:'; h.classList.add('err'); s.querySelector('#l-link').setAttribute('aria-invalid', 'true'); return; }
          shop.link = v; shop.button = s.querySelector('#l-btn').value; close(); render(); return save('Saved the look.');
        }
        if (t.dataset.offline !== undefined) {
          s.querySelector('#l-confirm').innerHTML = '<div class="confirm"><p>Take your Shop page offline? Your items stay saved here.</p><div class="row"><button class="btn btn-secondary danger small" type="button" data-offyes>Take it offline</button><button class="btn btn-secondary small" type="button" data-offno>Keep it online</button></div></div>';
          return;
        }
        if (t.dataset.offno !== undefined) { s.querySelector('#l-confirm').innerHTML = ''; return; }
        if (t.dataset.offyes !== undefined) {
          try { const { error } = await db.rpc('unpublish_shop'); if (error) throw error; online.slug = null; close(); render(); toast('Your Shop page is offline.'); }
          catch { toast("Couldn't take it offline. Try again."); }
          return;
        }
        if (t.dataset.k) { L[t.dataset.k] = t.dataset.v; render(); const keep = s.querySelector('#l-link').value; const btn = s.querySelector('#l-btn').value; draw(s); s.querySelector('#l-link').value = keep; s.querySelector('#l-btn').value = btn; }
      };
      s.oninput = (e) => { if (e.target.id === 'l-any') { L.accent = e.target.value; render(); } };
      s.onchange = (e) => { if (e.target.id === 'l-btn') { shop.button = e.target.value; render(); } };
    });
  }

  // Put online: explains what's missing in plain words, or publishes.
  function putOnline() {
    if (online.slug) return editLook();
    if (!online.can_publish) {
      return open(`<h2 id="sheet-h">Put it online</h2><p class="sub">A Shop page on your website comes with the Do it yourself plan and our website plans.</p>
        <div class="actions"><a class="btn" href="../account/#sec-plan">See plans</a><button class="btn btn-secondary" type="button" id="o-x">Close</button></div>`, (s) => { s.querySelector('#o-x').onclick = close; });
    }
    const home = online.site_slug || online.menu_slug;
    if (!home) {
      return open(`<h2 id="sheet-h">Put it online</h2><p class="sub">Your Shop page goes on your website, so publish your website first. Then come back and press Put online.</p>
        <div class="actions"><a class="btn" href="../">Open Websites</a><button class="btn btn-secondary" type="button" id="o-x">Close</button></div>`, (s) => { s.querySelector('#o-x').onclick = close; });
    }
    if (!itemCount()) return toast('Add at least one item first: tap "+ Add item".');
    open(`<h2 id="sheet-h">Put it online</h2><p class="sub">Your Shop page will be at <b>${esc(home)}.sogilex.net/shop</b>, and it updates by itself whenever you change something here.</p>
      <p class="hint">Your website gets a Shop button in its menu bar by itself, plus a few of your items on its home page (you can turn that off in Look).</p>
      <div class="actions"><button class="btn" type="button" id="o-go">Put it online</button><button class="btn btn-secondary" type="button" id="o-x">Not yet</button></div>`,
    (s) => {
      s.querySelector('#o-x').onclick = close;
      s.querySelector('#o-go').onclick = async (e) => { e.target.disabled = true; e.target.textContent = 'Putting it online…'; if (await publish()) { close(); render(); } else { e.target.disabled = false; e.target.textContent = 'Put it online'; } };
    });
  }

  // ---------- wiring ----------
  $('shop').addEventListener('click', (e) => {
    const t = e.target.closest('[data-edit],[data-add],[data-page],[data-cat],[data-addcat],[data-jump]'); if (!t || t.disabled) return;
    if (t.dataset.edit) { const [c, i] = t.dataset.edit.split('|'); return editItem(c, i); }
    if (t.dataset.add) return editItem(t.dataset.add, null);
    if (t.dataset.page !== undefined) return editPage();
    if (t.dataset.cat) return editCat(t.dataset.cat);
    if (t.dataset.addcat !== undefined) return editCat(null);
    if (t.dataset.jump) { const sec = document.getElementById('cat-' + t.dataset.jump); if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  });
  $('shop').addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset && e.target.dataset.page !== undefined) { e.preventDefault(); editPage(); } });
  $('look-btn').onclick = editLook;
  $('online-btn').onclick = putOnline;
  $('tip-x').onclick = () => { $('shop-tip').hidden = true; try { localStorage.setItem('sogilex:shop-tip', '1'); } catch { /* fine */ } };
  try { if (localStorage.getItem('sogilex:shop-tip')) $('shop-tip').hidden = true; } catch { /* fine */ }
  // The bar sits just under Build's own header while you scroll.
  const hdr = document.querySelector('header.top');
  const fitBar = () => { if (hdr) document.documentElement.style.setProperty('--hdr', hdr.offsetHeight + 'px'); };
  window.addEventListener('resize', fitBar); fitBar();

  $('signout').addEventListener('click', async () => { try { await within(db.auth.signOut(), 8000); } catch { /* cleared locally */ } location.reload(); });
  $('pwbtn').addEventListener('click', () => { SogilexAuth.mountPasswordForm($('pw-mount'), { client: db }); $('pwdialog').showModal(); });
  (async () => {
    const s = await session();
    if (!s) {
      $('signin').hidden = false;
      SogilexAuth.mountSignIn($('signin-mount'), { client: db, redirectTo: location.href.split('#')[0], onSignedIn: () => location.reload() });
      return;
    }
    uid = s.user.id;
    $('signout').hidden = false; $('pwbtn').hidden = false;
    try { if (window.SogilexBrand) { const kit = await SogilexBrand.load(db, uid); logoColor = kit && Array.isArray(kit.colors) && /^#[0-9a-fA-F]{6}$/.test(kit.colors[0]) ? kit.colors[0] : null; } } catch { /* no logo color */ }
    await Promise.all([loadOnline(), loadPhotos()]);
    try {
      const { data, error } = await db.from('shops').select('data').eq('user_id', uid).maybeSingle().abortSignal(AbortSignal.timeout(10000));
      if (error) throw error;
      shop = normalize(data && data.data);
      say(data ? 'Saved' : '');
    } catch { shop = normalize(null); say("Couldn't load your items. Refresh to try again."); }
    $('editor').hidden = false;
    fitBar();
    render();
    // Photo links last an hour: refresh them quietly while the page stays open.
    setInterval(async () => { await loadPhotos(true); if ($('sheet').hidden) render(); }, 40 * 60 * 1000);
  })();
})();
