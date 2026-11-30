// Sogilex Build: "Switch business". Each business is its own Sogilex account (its own website, menu, photos, logo,
// invoices and plan); this lets one person keep several of them signed in on this browser and move between them
// from the Account menu. Owner's choice (2026-11-30, option B): no change to how anything is stored. A done-for-you
// client can later be handed their business by changing that account's email.
//
// How: the active sign-in stays where it always is (the shared .sogilex.com cookie, SogilexAuth). The others are kept
// in this browser's storage for build.sogilex.com ("sogilex:accounts"): id, email, a name, and their saved session.
// Switching saves the active one (its newest copy, read from the cookie) and puts the chosen one in its place, then
// reloads. "Add a business" sets the active one aside (without signing it out) so the sign-in form appears.
// "Sign out" in a tool signs that business out for good and takes it off the list.
// The list never leaves this browser; "Remove from this list" forgets one here (it stays signed in nowhere else).
(() => {
  if (!window.SogilexAuth) return;
  const KEY = 'sogilex:accounts';
  const MAX = 30;
  const { cookieStorage, STORAGE_KEY } = window.SogilexAuth;

  const load = () => { try { const a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a.filter((x) => x && x.id && x.session) : []; } catch { return []; } };
  const store = (list) => { try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX))); return true; } catch { return false; } };
  function active() {
    try {
      const raw = cookieStorage.getItem(STORAGE_KEY);
      const s = raw && JSON.parse(raw);
      const u = s && (s.user || (s.currentSession && s.currentSession.user));
      return u && u.id ? { id: u.id, email: u.email || '', raw } : null;
    } catch { return null; }
  }
  // The active business is always on the list, with its newest session (tokens change as they refresh).
  function keepActive() {
    const a = active();
    if (!a) return load();
    const list = load();
    const i = list.findIndex((x) => x.id === a.id);
    const prev = i >= 0 ? list[i] : {};
    const entry = { id: a.id, email: a.email, name: prev.name || '', session: a.raw, seen: Date.now() };
    if (i >= 0) list[i] = entry; else list.unshift(entry);
    store(list);
    return list;
  }
  const label = (x) => (x.name || '').trim() || x.email || 'Business';

  function switchTo(id) {
    const list = keepActive();
    const to = list.find((x) => x.id === id);
    if (!to) return;
    cookieStorage.setItem(STORAGE_KEY, to.session);
    location.reload();
  }
  function addBusiness() {
    keepActive();
    cookieStorage.removeItem(STORAGE_KEY); // set aside, not signed out: it stays on the list
    try { sessionStorage.setItem('sogilex:adding', '1'); } catch { /* fine */ }
    location.reload();
  }
  function forget(id) {
    const a = active();
    store(load().filter((x) => x.id !== id));
    if (a && a.id === id) { cookieStorage.removeItem(STORAGE_KEY); location.reload(); return; }
    openDialog();
  }
  function rename(id) {
    const list = load(); const x = list.find((y) => y.id === id);
    if (!x) return;
    const v = prompt('Name this business (only you see this, in this list):', x.name || '');
    if (v === null) return;
    x.name = v.trim().slice(0, 40); store(list); openDialog(); paintSummary();
  }

  // ---------- the list ----------
  let dialog = null;
  function h(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat()) if (c !== null && c !== undefined && c !== false) n.append(c);
    return n;
  }
  function openDialog() {
    const a = active();
    const list = a ? keepActive() : load();
    if (!dialog) {
      dialog = h('dialog', { class: 'pwdialog sx-switch', 'aria-labelledby': 'sx-switch-h' });
      document.body.append(dialog);
    }
    const rows = list.map((x) => {
      const here = a && a.id === x.id;
      return h('li', { class: 'sx-biz' + (here ? ' here' : '') },
        h('div', { class: 'sx-biz-main' },
          h('span', { class: 'sx-biz-name', text: label(x) }),
          x.name ? h('span', { class: 'sx-biz-mail', text: x.email }) : null,
          here ? h('span', { class: 'sx-biz-mail', text: 'Open now' }) : null),
        here ? null : h('button', { type: 'button', class: 'btn btn-secondary sx-biz-go', text: 'Switch', onclick: () => switchTo(x.id) }),
        h('button', { type: 'button', class: 'navmenu-btn sx-biz-small', text: 'Rename', 'aria-label': `Rename ${label(x)}`, onclick: () => rename(x.id) }),
        h('button', { type: 'button', class: 'navmenu-btn sx-biz-small', text: 'Remove', 'aria-label': `Remove ${label(x)} from this list`, onclick: () => {
          if (confirm(`Remove ${label(x)} from this list? It isn't deleted. You can add it back by signing in with ${x.email}.`)) forget(x.id);
        } }));
    });
    dialog.replaceChildren(h('div', { class: 'stack' },
      h('h2', { class: 'panel-h', id: 'sx-switch-h', text: 'Your businesses' }),
      h('p', { class: 'muted', text: 'Each business has its own website, menu, photos, logo and invoices. Switch between them here.' }),
      list.length ? h('ul', { class: 'sx-biz-list' }, rows) : h('p', { class: 'muted', text: 'No businesses on this browser yet.' }),
      h('button', { type: 'button', class: 'btn', text: '+ Add a business', onclick: addBusiness }),
      h('p', { class: 'muted sx-tip', text: 'Tip: use a new email for each business. With Gmail you can add +name before the @ (like you+cigarshop@gmail.com) and every sign-in code still comes to your one inbox.' }),
      h('form', { method: 'dialog' }, h('button', { class: 'btn btn-secondary', type: 'submit', text: 'Close' }))));
    if (!dialog.open) dialog.showModal();
  }

  // ---------- the Account menu ----------
  let summaryEl = null;
  function paintSummary() {
    const a = active();
    if (!summaryEl) return;
    const x = a && load().find((y) => y.id === a.id);
    summaryEl.textContent = a ? label(x || a) : '';
    summaryEl.hidden = !a;
  }
  function mount() {
    const panel = document.querySelector('.navmenu-right .navmenu-panel');
    if (!panel || panel.querySelector('.sx-switch-btn')) return;
    if (active()) keepActive();
    summaryEl = h('span', { class: 'sx-current', 'aria-live': 'polite' });
    const btn = h('button', { type: 'button', class: 'navmenu-btn sx-switch-btn', text: 'Switch business', onclick: (e) => { e.preventDefault(); const d = panel.closest('details'); if (d) d.open = false; openDialog(); } });
    panel.prepend(summaryEl, btn);
    paintSummary();
    // A tool's Sign out signs this business out for good: take it off the list too.
    const out = document.getElementById('signout');
    if (out) out.addEventListener('click', () => { const a = active(); if (a) store(load().filter((x) => x.id !== a.id)); }, true);
    // Just added a business: once it's signed in (the tool reloads), it joins the list on the next load.
    try { if (sessionStorage.getItem('sogilex:adding') && active()) sessionStorage.removeItem('sogilex:adding'); } catch { /* fine */ }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
  // Signing in happens without a reload in some tools: pick up the new business when the page is shown again.
  window.addEventListener('pageshow', () => { if (active()) { keepActive(); paintSummary(); } });

  window.SogilexSwitcher = { open: openDialog, list: load };
})();
