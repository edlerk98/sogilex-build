// Sogilex Products: what a business sells (products or services), in categories, for a Shop page on their website
// (https://<name>.sogilex.net/shop, built by the Worker from this text). For any kind of shop: each item has options the
// owner names ("Size", "Flavor", "Scent"...), one button text for the page (Buy, Order, Book, Get a quote, Contact us),
// and a link per item or one link for the whole page. No AI anywhere: every word, price and link is exactly what was
// typed. Links are checked here, by the database (041 shop_check) and by the Worker: https, mailto: or tel: only.
// Saved like Menus: the draft in `shops`, autosaved; once the Shop is online every save updates it too.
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
  const LAYOUTS = [['grid', 'Grid, big photos'], ['list', 'List, small photos']];
  const SHAPES = [['square', 'Square'], ['tall', 'Tall'], ['wide', 'Wide']];
  const newId = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random())).slice(0, 8);
  const blankItem = () => ({ id: newId(), name: '', price: '', desc: '', photos: [], options: [], sold: false, buy: '' });
  const blankLook = () => ({ accent: 'logo', bg: 'light', layout: 'grid', shape: 'square' });
  const blankShop = () => ({ name: '', intro: '', button: 'Buy', link: '', look: blankLook(), categories: [{ id: newId(), name: '', items: [blankItem()] }] });
  let shop = blankShop();
  let uid = null;
  let logoColor = null; // the first color of the owner's logo (brand kit), for "From my logo"
  let openItem = null; // the item whose details are open in the form

  const str = (v, n) => String(v == null ? '' : v).slice(0, n);
  const list = (a) => (Array.isArray(a) ? a : []).map((x) => str(x, 24)).filter((x) => x.trim()).slice(0, MAX_VALUES);
  function normalize(d) {
    const s = { ...blankShop(), ...(d || {}) };
    s.name = str(s.name, 60); s.intro = str(s.intro, 160);
    s.button = BUTTONS.includes(s.button) ? s.button : 'Buy';
    s.link = str(s.link, 500);
    const L = { ...blankLook(), ...(s.look || {}) };
    s.look = {
      accent: L.accent === 'logo' || /^#[0-9a-fA-F]{6}$/.test(L.accent) ? L.accent : 'logo',
      bg: L.bg === 'dark' ? 'dark' : 'light',
      layout: L.layout === 'list' ? 'list' : 'grid',
      shape: ['tall', 'wide'].includes(L.shape) ? L.shape : 'square',
    };
    s.categories = (Array.isArray(s.categories) ? s.categories : []).slice(0, MAX_CATS).map((c) => ({
      id: c.id || newId(), name: str(c.name, 60),
      items: (Array.isArray(c.items) ? c.items : []).map((it) => {
        // Lists saved before options existed (sizes, colors) become options named "Size" and "Color".
        let options = (Array.isArray(it.options) ? it.options : []).map((o) => ({ label: str(o && o.label, 24), values: list(o && o.values) }));
        if (!options.length) {
          if (list(it.sizes).length) options.push({ label: 'Size', values: list(it.sizes) });
          if (list(it.colors).length) options.push({ label: 'Color', values: list(it.colors) });
        }
        return {
          id: it.id || newId(), name: str(it.name, 80), price: str(it.price, 24), desc: str(it.desc, 400),
          photos: (Array.isArray(it.photos) ? it.photos : []).filter((x) => typeof x === 'string').slice(0, MAX_PHOTOS),
          options: options.slice(0, MAX_OPTIONS), sold: !!it.sold, buy: str(it.buy, 500),
        };
      }),
    }));
    if (!s.categories.length) s.categories = blankShop().categories;
    return s;
  }
  const itemCount = () => shop.categories.reduce((n, c) => n + c.items.length, 0);
  const splitList = (v) => v.split(',').map((x) => x.trim().slice(0, 24)).filter(Boolean).slice(0, MAX_VALUES);
  const accentColor = () => (shop.look.accent === 'logo' ? logoColor || '#221A26' : shop.look.accent);

  // ---------- small DOM helper (same as Menus) ----------
  function h(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else if (k === 'value') n.value = v;
      else if (k === 'checked') n.checked = !!v;
      else n.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat()) if (c !== null && c !== undefined && c !== false) n.append(c);
    return n;
  }
  function field(obj, key, attrs, tag) {
    return h(tag || 'input', { class: 'input', ...(tag ? {} : { type: 'text' }), value: obj[key] || '', ...attrs, oninput: (e) => { obj[key] = e.target.value; changed(); } });
  }
  // A link box that says right away when the link can't be used.
  function linkField(obj, key, id, hintText) {
    const hint = h('p', { class: 'mhint', id: id + '-hint', text: hintText });
    const n = field(obj, key, { id, maxlength: '500', inputmode: 'url', autocomplete: 'off', spellcheck: 'false', placeholder: 'https://', 'aria-describedby': id + '-hint' });
    const check = () => {
      const v = obj[key].trim(); const bad = v && !LINK_OK.test(v);
      n.setAttribute('aria-invalid', String(!!bad));
      hint.textContent = bad ? 'Use a full web address starting with https://, or mailto:you@yourbusiness.com, or tel:+15551234567' : hintText;
      hint.classList.toggle('err', !!bad);
    };
    n.addEventListener('input', check); n.addEventListener('blur', check);
    return [n, hint];
  }

  // ---------- photos (the account's photo library, shared with the website and menu) ----------
  let photos = []; let photoBox = null; let photoBoxEl = null; let photosOpen = false;
  const photoLink = (id) => (photoBox && (photoBox.links[id + ':t'] || photoBox.links[id])) || null;
  function startPhotos() {
    if (!window.SogilexPhotos || photoBoxEl) return;
    photoBoxEl = h('div', { class: 'm-photos' });
    photoBox = SogilexPhotos.mount(photoBoxEl, {
      db, uid,
      onChange: (next) => {
        const had = photos.length;
        photos = next;
        const ids = new Set(next.map((p) => p.id));
        shop.categories.forEach((c) => c.items.forEach((it) => { it.photos = it.photos.filter((id) => ids.has(id)); }));
        if (had !== next.length) renderEditor(); else document.querySelectorAll('.s-photo-sel').forEach((s) => s._fill && s._fill());
        renderPreview();
      },
    });
  }
  function photoSelect(it, i) {
    const sel = h('select', { class: 'mselect s-photo-sel', 'aria-label': `Photo ${i + 1}`, onchange: (e) => {
      const v = e.target.value; const next = it.photos.slice(); if (v) next[i] = v; else next.splice(i, 1);
      it.photos = next.filter(Boolean).slice(0, MAX_PHOTOS); changed(true); renderEditor();
    } });
    const fill = () => sel.replaceChildren(h('option', { value: '', text: i === 0 ? 'No photo' : 'None' }),
      ...photos.map((p, n) => h('option', { value: p.id, selected: it.photos[i] === p.id ? true : null, text: (p.name || '').trim() || `Photo ${n + 1}` })));
    sel._fill = fill; fill();
    return sel;
  }

  // ---------- going online (https://<name>.sogilex.net/shop) ----------
  let online = { can_publish: false, slug: null, site_slug: null, menu_slug: null };
  const shopUrl = (slug) => `https://${slug}.sogilex.net/shop`;
  async function loadOnline() {
    try {
      const { data, error } = await db.rpc('my_shop').abortSignal(AbortSignal.timeout(8000));
      if (error) throw error;
      online = data || online;
    } catch { /* stays hidden */ }
  }
  function onlineSay(text, err) { const el = $('s-online-status'); if (el) { el.textContent = text; el.classList.toggle('err', !!err); } }
  function badLink() {
    if (shop.link.trim() && !LINK_OK.test(shop.link.trim())) return 'the page link (under Your Shop page)';
    for (const c of shop.categories) for (const it of c.items) if (it.buy.trim() && !LINK_OK.test(it.buy.trim())) return `the link for ${it.name.trim() || 'an item'}`;
    return null;
  }
  async function publishOnline() {
    const bad = badLink();
    if (bad) { onlineSay(`Not updated yet: ${bad} can't be used. Use https://, mailto: or tel:`, true); return false; }
    try {
      const { data, error } = await db.rpc('publish_shop', { p_data: clean() }).abortSignal(AbortSignal.timeout(10000));
      if (error) throw error;
      online.slug = data.slug;
      onlineSay('Up to date. Changes show online within a minute.');
      syncPhotos();
      return true;
    } catch (e) { onlineSay((e && e.message) || "Couldn't update your Shop page. Check your connection.", true); UP(e && e.message); return false; }
  }
  // The Shop page's photos are copied by the publishing service (api.sogilex.net) with the owner's sign-in: only when
  // the photos used change, and in rounds (at most 45 new photos a call; it answers more: true until done).
  let syncedPhotos = null;
  async function syncPhotos() {
    const key = online.slug + '|' + clean().categories.flatMap((c) => c.items.flatMap((it) => it.photos)).join(',');
    if (key === syncedPhotos) return;
    try {
      const s = await session();
      if (!s) return;
      for (let round = 0; round < 8; round++) {
        const res = await fetch('https://api.sogilex.net/shop-photos', {
          method: 'POST', headers: { Authorization: `Bearer ${s.access_token}`, 'Content-Type': 'application/json' }, body: '{}',
          signal: AbortSignal.timeout(30000),
        });
        if (!res.ok) return;
        const j = await res.json();
        if (!j.more) break;
      }
      syncedPhotos = key;
    } catch { /* tried again on the next save */ }
  }
  // What goes online: empty items, empty categories and empty options are left out; text trimmed.
  function clean() {
    return {
      name: shop.name.trim(), intro: shop.intro.trim(), button: shop.button, link: shop.link.trim(), look: { ...shop.look },
      categories: shop.categories.map((c) => ({
        id: c.id, name: c.name.trim(),
        items: c.items.filter((it) => it.name.trim()).map((it) => ({
          id: it.id, name: it.name.trim(), price: it.price.trim(), desc: it.desc.trim(), photos: it.photos, sold: it.sold, buy: it.buy.trim(),
          options: it.options.map((o) => ({ label: o.label.trim(), values: o.values })).filter((o) => o.label && o.values.length),
        })),
      })).filter((c) => c.items.length),
    };
  }
  function onlineGroup() {
    const status = h('p', { class: 'mhint mread-status', id: 's-online-status', role: 'status', 'aria-live': 'polite' });
    const head = h('h3', { text: 'Put it online' });
    if (!online.can_publish) {
      return h('div', { class: 'mgroup' }, head,
        h('p', { class: 'mhint' }, 'A Shop page on your website comes with the Do it yourself plan and our website plans. ', h('a', { href: '../account/#sec-plan', class: 'linkbtn', text: 'See plans' })));
    }
    const home = online.site_slug || online.menu_slug;
    if (!online.slug) {
      if (!home) {
        return h('div', { class: 'mgroup' }, head,
          h('p', { class: 'mhint' }, 'Your Shop page goes on your website. ', h('a', { href: '../', class: 'linkbtn', text: 'Publish your website first' }), ', then come back here.'));
      }
      return h('div', { class: 'mgroup' }, head,
        h('p', { class: 'mhint', text: `Your items go on their own page of your website, at ${home}.sogilex.net/shop. It updates by itself whenever you change something here.` }),
        h('button', { type: 'button', class: 'btn mread-btn', text: 'Put my Shop online', onclick: async (e) => {
          if (!clean().categories.length) { onlineSay('Add at least one item with a name first (under Your items, at the top).', true); return; }
          e.target.disabled = true;
          if (await publishOnline()) renderEditor(); else e.target.disabled = false;
        } }),
        status);
    }
    const url = shopUrl(online.slug);
    return h('div', { class: 'mgroup' }, head,
      h('p', { class: 'mhint' }, 'Live at ', h('a', { href: url, target: '_blank', rel: 'noopener', class: 'qr-test', text: url.replace('https://', '') + ' ↗' }), '. It updates by itself when you change something here.'),
      h('p', { class: 'mhint', text: 'To link to it from your website, open Websites and ask: "Add a Shop link to my menu bar that goes to /shop".' }),
      h('div', { class: 'mrow' },
        h('button', { type: 'button', class: 'iconbtn danger', text: 'Take it offline', onclick: async () => {
          if (!confirm(`Take ${url.replace('https://', '')} offline? Your items stay saved here.`)) return;
          try { const { error } = await db.rpc('unpublish_shop'); if (error) throw error; online.slug = null; renderEditor(); }
          catch { onlineSay("Couldn't take it offline. Try again.", true); }
        } })),
      status);
  }

  // ---------- the form ----------
  function move(arr, i, d) { const j = i + d; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; changed(true); renderEditor(); }
  function optionsEditor(it, id) {
    const rows = it.options.map((o, oi) => h('div', { class: 's-opt' },
      h('div', { class: 'field' }, h('label', { for: `${id}-ol${oi}`, text: 'Option name' }),
        h('input', { class: 'input', type: 'text', id: `${id}-ol${oi}`, value: o.label, maxlength: '24', placeholder: oi === 0 ? 'e.g. Size, Flavor, Scent' : 'e.g. Color, Strength', oninput: (e) => { o.label = e.target.value; changed(); } })),
      h('div', { class: 'field' }, h('label', { for: `${id}-ov${oi}`, text: 'Choices, with commas' }),
        h('input', { class: 'input', type: 'text', id: `${id}-ov${oi}`, value: o.values.join(', '), maxlength: '400', placeholder: 'e.g. Small, Medium, Large', oninput: (e) => { o.values = splitList(e.target.value); changed(); } })),
      h('button', { type: 'button', class: 'iconbtn danger s-opt-x', 'aria-label': `Remove option ${o.label || oi + 1}`, text: '×', onclick: () => { it.options.splice(oi, 1); changed(true); renderEditor(); } })));
    return h('div', { class: 'field' },
      h('span', { class: 's-label', text: 'Options (optional)' }),
      rows,
      it.options.length < MAX_OPTIONS ? h('button', { type: 'button', class: 'linkbtn s-opt-add', text: it.options.length ? '+ Add another option' : '+ Add an option, like size or flavor', onclick: () => {
        it.options.push({ label: '', values: [] }); changed(true); renderEditor();
        const n = document.getElementById(`${id}-ol${it.options.length - 1}`); if (n) n.focus();
      } }) : null);
  }
  function itemEditor(c, it, i) {
    const isOpen = openItem === it.id;
    const summary = h('div', { class: 's-item-row' },
      h('button', { type: 'button', class: 's-item-toggle', 'aria-expanded': String(isOpen), onclick: () => { openItem = isOpen ? null : it.id; renderEditor(); } },
        h('span', { class: 's-item-name', text: it.name.trim() || 'New item: tap to fill in' }),
        h('span', { class: 's-item-meta', text: [it.price.trim(), it.sold ? 'Sold out' : '', it.photos.length ? `${it.photos.length} photo${it.photos.length > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ') })),
      h('button', { type: 'button', class: 'iconbtn', 'aria-label': 'Move item up', text: '↑', onclick: () => move(c.items, i, -1) }),
      h('button', { type: 'button', class: 'iconbtn', 'aria-label': 'Move item down', text: '↓', onclick: () => move(c.items, i, 1) }),
      h('button', { type: 'button', class: 'iconbtn danger', 'aria-label': 'Remove item', text: '×', onclick: () => {
        if ((it.name.trim() || it.price.trim()) && !confirm(`Remove ${it.name.trim() || 'this item'}?`)) return;
        c.items.splice(i, 1); changed(true); renderEditor();
      } }));
    if (!isOpen) return h('div', { class: 's-item' }, summary);
    const id = 's-' + it.id;
    const nPhotos = Math.min(MAX_PHOTOS, it.photos.length + 1);
    return h('div', { class: 's-item open' }, summary,
      h('div', { class: 's-item-fields' },
        h('div', { class: 'field' }, h('label', { for: id + '-name', text: 'Item name' }), field(it, 'name', { id: id + '-name', maxlength: '80', placeholder: 'What you sell, e.g. a product or a service' })),
        h('div', { class: 'field' }, h('label', { for: id + '-price', text: 'Price (as you want it shown)' }), field(it, 'price', { id: id + '-price', maxlength: '24', placeholder: '$25, or "From $89", or "Ask us"' })),
        h('div', { class: 'field' }, h('label', { for: id + '-desc', text: 'Description (optional)' }), field(it, 'desc', { id: id + '-desc', maxlength: '400', rows: '3', placeholder: "What it is, what it's made of, or what's included" }, 'textarea')),
        photos.length
          ? h('div', { class: 'field' }, h('span', { class: 's-label', text: 'Photos (up to 3)' }), h('div', { class: 'mrow' }, [...Array(nPhotos)].map((_, n) => photoSelect(it, n))))
          : h('p', { class: 'mhint' }, 'No photos yet. Open ', h('button', { type: 'button', class: 'linkbtn', text: 'Your photos', onclick: () => { photosOpen = true; renderEditor(); const d = $('s-photos'); if (d) d.scrollIntoView({ block: 'start', behavior: 'smooth' }); } }), ' below to add some.'),
        optionsEditor(it, id),
        h('label', { class: 'mini' }, h('input', { type: 'checkbox', checked: it.sold, onchange: (e) => { it.sold = e.target.checked; changed(true); renderEditor(); } }), 'Sold out (shows "Sold out" instead of the button)'),
        h('div', { class: 'field' }, h('label', { for: id + '-buy', text: `Link for the "${shop.button}" button (optional)` }),
          ...linkField(it, 'buy', id + '-buy', shop.link.trim() ? 'Leave it empty to use your page link.' : 'Your Square, Etsy, Shopify or booking page. Leave it empty for no button.'))));
  }
  function categoryEditor(c, ci) {
    const id = 'c-' + c.id;
    return h('div', { class: 'mgroup s-cat' },
      h('div', { class: 'mrow' },
        h('label', { class: 'sr-only', for: id, text: 'Category name' }),
        field(c, 'name', { id, maxlength: '60', placeholder: 'Category name, e.g. Best sellers' }),
        h('button', { type: 'button', class: 'iconbtn', 'aria-label': 'Move category up', text: '↑', onclick: () => move(shop.categories, ci, -1) }),
        h('button', { type: 'button', class: 'iconbtn', 'aria-label': 'Move category down', text: '↓', onclick: () => move(shop.categories, ci, 1) }),
        h('button', { type: 'button', class: 'iconbtn danger', 'aria-label': 'Remove category', text: '×', onclick: () => {
          if (c.items.some((it) => it.name.trim()) && !confirm(`Remove ${c.name.trim() || 'this category'} and its ${c.items.length} item${c.items.length > 1 ? 's' : ''}?`)) return;
          shop.categories.splice(ci, 1); if (!shop.categories.length) shop.categories = blankShop().categories; changed(true); renderEditor();
        } })),
      c.items.map((it, i) => itemEditor(c, it, i)),
      h('button', { type: 'button', class: 'btn btn-secondary s-add', text: '+ Add an item', disabled: itemCount() >= MAX_ITEMS ? true : null, onclick: () => {
        const it = blankItem(); c.items.push(it); openItem = it.id; changed(true); renderEditor();
        const n = document.getElementById('s-' + it.id + '-name'); if (n) n.focus();
      } }));
  }
  function pageGroup() {
    const sel = h('select', { class: 'mselect', id: 's-button', onchange: (e) => { shop.button = e.target.value; changed(true); renderEditor(); } },
      BUTTONS.map((b) => h('option', { value: b, selected: shop.button === b ? true : null, text: b })));
    return h('details', { class: 'mgroup s-fold', open: true },
      h('summary', { text: 'Your Shop page' }),
      h('div', { class: 'field' }, h('label', { for: 's-name', text: 'Page title' }), field(shop, 'name', { id: 's-name', maxlength: '60', placeholder: 'e.g. Shop, Our products, Services and prices' }),
        h('p', { class: 'mhint', text: 'The big title at the top of the page. Your items go under "Your items" above.' })),
      h('div', { class: 'field' }, h('label', { for: 's-intro', text: 'A line under the title (optional)' }), field(shop, 'intro', { id: 's-intro', maxlength: '160', placeholder: 'e.g. Free local pickup. Call for custom orders.' })),
      h('div', { class: 'field' }, h('label', { for: 's-button', text: 'Button on each item' }), sel),
      h('div', { class: 'field' }, h('label', { for: 's-link', text: 'Page link (optional)' }),
        ...linkField(shop, 'link', 's-link', 'Used for every item without its own link: your online store, a booking page, mailto:you@yourbusiness.com or tel:+15551234567.')));
  }
  function lookGroup() {
    const L = shop.look;
    const pick = (key, value, label, extra) => h('button', { type: 'button', class: 'choice' + ((extra && extra.cls) || ''), 'aria-pressed': String(L[key] === value),
      style: extra && extra.style, 'aria-label': extra && extra.aria, title: extra && extra.aria, onclick: () => { L[key] = value; changed(true); renderEditor(); } }, label);
    const custom = h('input', { type: 'color', class: 's-color', 'aria-label': 'Any color', value: /^#/.test(L.accent) ? L.accent : '#2F6F5E',
      onchange: (e) => { L.accent = e.target.value; changed(true); renderEditor(); } });
    return h('details', { class: 'mgroup s-fold', open: true },
      h('summary', { text: 'Look' }),
      h('div', { class: 'choice-label', text: 'Button and accent color' }),
      h('div', { class: 'choices' },
        pick('accent', 'logo', 'From my logo', { cls: ' s-sw-logo', style: logoColor ? `--sw:${logoColor}` : null }),
        SWATCHES.map((c) => pick('accent', c, '', { cls: ' s-sw', style: `--sw:${c}`, aria: c })),
        h('label', { class: 'choice s-sw-any', 'aria-pressed': String(/^#/.test(L.accent) && !SWATCHES.includes(L.accent)) }, custom, 'Any color')),
      h('div', { class: 'choice-label', text: 'Background' }),
      h('div', { class: 'choices' }, pick('bg', 'light', 'Light'), pick('bg', 'dark', 'Dark')),
      h('div', { class: 'choice-label', text: 'Layout' }),
      h('div', { class: 'choices' }, LAYOUTS.map(([v, t]) => pick('layout', v, t))),
      h('div', { class: 'choice-label', text: 'Photo shape' }),
      h('div', { class: 'choices' }, SHAPES.map(([v, t]) => pick('shape', v, t))));
  }
  function renderEditor() {
    const root = $('fields');
    const wrap = h('div', { class: 'mfields' });
    // 1. What they sell comes first.
    wrap.append(h('div', { class: 's-section-h' }, h('h3', { text: 'Your items' }),
      h('p', { class: 'mhint', text: 'Put what you sell in categories. Tap an item to fill it in.' })));
    shop.categories.forEach((c, ci) => wrap.append(categoryEditor(c, ci)));
    const full = itemCount() >= MAX_ITEMS;
    wrap.append(h('div', { class: 'mrow' },
      h('button', { type: 'button', class: 'btn btn-secondary', text: '+ Add a category', disabled: shop.categories.length >= MAX_CATS ? true : null, onclick: () => {
        const c = { id: newId(), name: '', items: [blankItem()] }; shop.categories.push(c); openItem = c.items[0].id; changed(true); renderEditor();
        const n = document.getElementById('c-' + c.id); if (n) n.focus();
      } }),
      h('span', { class: 'mini', text: `${itemCount()} of ${MAX_ITEMS} items${full ? " (that's the most for now)" : ''}` })));
    // 2. Photos, folded away until needed.
    if (uid && photoBoxEl) {
      const d = h('details', { class: 'mgroup s-fold', id: 's-photos', open: photosOpen ? true : null },
        h('summary', { text: `Your photos (${photos.length} of 200)` }),
        h('p', { class: 'mhint', text: 'The same photo library your website and menu use. Add photos here, then pick up to 3 for each item.' }),
        photoBoxEl);
      d.addEventListener('toggle', () => { photosOpen = d.open; });
      wrap.append(d);
    }
    // 3. The page itself, then its look, then going online.
    wrap.append(pageGroup(), lookGroup(), onlineGroup());
    // Keep focus where it was when the form is rebuilt.
    const had = document.activeElement && document.activeElement.id;
    root.replaceChildren(wrap);
    if (had && document.getElementById(had)) document.getElementById(had).focus();
  }

  // ---------- preview (the same layout the Shop page will have) ----------
  function renderPreview() {
    const root = $('shop-preview');
    const d = clean();
    root.className = `shop-sheet look-${d.look.bg} layout-${d.look.layout} shape-${d.look.shape}`;
    root.style.setProperty('--ac', accentColor());
    const card = (it) => {
      const img = it.photos[0] && photoLink(it.photos[0]);
      const link = it.buy || d.link;
      return h('article', { class: 'shop-card' + (it.sold ? ' sold' : '') },
        img ? h('img', { class: 'shop-img', src: img, alt: '' }) : h('div', { class: 'shop-img shop-noimg', 'aria-hidden': 'true' }),
        h('div', { class: 'shop-body' },
          h('h4', { text: it.name }),
          it.price ? h('p', { class: 'shop-price', text: it.price }) : null,
          it.desc ? h('p', { class: 'shop-desc', text: it.desc }) : null,
          it.options.map((o) => h('p', { class: 'shop-opts' }, h('span', { text: o.label + ': ' }), o.values.join(', '))),
          it.sold ? h('p', { class: 'shop-sold', text: 'Sold out' }) : link && LINK_OK.test(link) ? h('span', { class: 'shop-buy', text: d.button }) : null));
    };
    root.replaceChildren(...[
      h('header', { class: 'shop-head' }, h('h3', { text: d.name || 'Shop' }), d.intro ? h('p', { text: d.intro }) : null),
      d.categories.length > 1 ? h('nav', { class: 'shop-tabs', 'aria-label': 'Categories' }, d.categories.map((c) => h('span', { text: c.name || 'Products' }))) : null,
      d.categories.length ? d.categories.map((c) => h('section', { class: 'shop-cat' }, h('h4', { class: 'shop-cat-h', text: c.name || 'Products' }), h('div', { class: 'shop-grid' }, c.items.map(card))))
        : h('p', { class: 'mhint shop-empty', text: 'Add an item with a name (under Your items) to see it here.' })].flat().filter(Boolean));
  }

  // ---------- saving ----------
  let saveTimer = null; let previewTimer = null;
  function changed(now) {
    $('save-state').textContent = 'Saving…';
    clearTimeout(saveTimer); saveTimer = setTimeout(save, 900);
    clearTimeout(previewTimer); previewTimer = setTimeout(renderPreview, now ? 0 : 150);
  }
  async function save() {
    if (!uid) return;
    try {
      const { error } = await db.from('shops').upsert({ user_id: uid, data: shop, updated_at: new Date().toISOString() }).abortSignal(AbortSignal.timeout(10000));
      if (error) throw error;
      $('save-state').textContent = 'Saved';
    } catch { $('save-state').textContent = "Couldn't save. Check your connection."; return; }
    if (online.slug) publishOnline(); // keep the Shop page in step
  }
  window.addEventListener('beforeunload', (e) => { if (uid && $('save-state').textContent === 'Saving…') { save(); e.preventDefault(); } });

  // ---------- start ----------
  $('signout').addEventListener('click', async () => { try { await within(db.auth.signOut(), 8000); } catch { /* cleared locally */ } location.reload(); });
  $('pwbtn').addEventListener('click', () => { SogilexAuth.mountPasswordForm($('pw-mount'), { client: db }); $('pwdialog').showModal(); });
  (async () => {
    renderPreview();
    const s = await session();
    if (!s) {
      $('signin').hidden = false;
      SogilexAuth.mountSignIn($('signin-mount'), { client: db, redirectTo: location.href.split('#')[0], onSignedIn: () => location.reload() });
      return;
    }
    uid = s.user.id;
    try { if (window.SogilexBrand) { const kit = await SogilexBrand.load(db, uid); logoColor = kit && Array.isArray(kit.colors) && /^#[0-9a-fA-F]{6}$/.test(kit.colors[0]) ? kit.colors[0] : null; } } catch { /* no logo color */ }
    startPhotos();
    await loadOnline();
    $('signout').hidden = false; $('pwbtn').hidden = false;
    try {
      const { data, error } = await db.from('shops').select('data').eq('user_id', uid).maybeSingle().abortSignal(AbortSignal.timeout(10000));
      if (error) throw error;
      if (data && data.data) shop = normalize(data.data);
      $('save-state').textContent = data ? 'Saved' : '';
    } catch { $('save-state').textContent = "Couldn't load your items. Refresh to try again."; }
    // The first empty item starts open, so it's obvious where to type.
    const firstEmpty = shop.categories.flatMap((c) => c.items).find((it) => !it.name.trim());
    openItem = firstEmpty ? firstEmpty.id : null;
    $('editor').hidden = false;
    renderEditor();
    renderPreview();
  })();
})();
