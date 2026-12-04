// Links inside a website preview (Websites and Shop). The preview is an iframe with srcdoc, so a link like
// "#quote" resolves against THIS page's address (build.sogilex.com/#quote) and loaded Build inside the preview.
// Here: same-page links scroll the preview; every other link stays put and shows a short note instead.
// Needs the iframe to be sandbox="allow-same-origin" (never with allow-scripts: the site's own code never runs).
(() => {
  const NOTE = 'In this preview, only links on the same page work. Phone, email and other links work on your published site.';
  function toast(frame) {
    const host = frame.parentElement;
    let t = host.querySelector('.preview-toast');
    if (!t) {
      t = document.createElement('div');
      t.className = 'preview-toast'; t.setAttribute('role', 'status');
      t.style.cssText = 'position:absolute;left:50%;bottom:16px;transform:translateX(-50%);max-width:min(92%,460px);z-index:5;'
        + 'padding:10px 16px;border-radius:12px;background:rgba(20,12,28,.94);color:#fff;font:14px/1.4 system-ui,sans-serif;'
        + 'box-shadow:0 6px 24px rgba(0,0,0,.35);text-align:center;pointer-events:none;transition:opacity .2s';
      if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
      host.append(t);
    }
    t.textContent = NOTE; t.style.opacity = '1';
    clearTimeout(t._h); t._h = setTimeout(() => { t.style.opacity = '0'; }, 3200);
  }
  function scrollTo(doc, id) {
    const win = doc.defaultView;
    if (!id) { win.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    let target = doc.getElementById(id);
    if (!target) { try { target = doc.querySelector(`a[name="${CSS.escape(id)}"]`); } catch { /* bad name */ } }
    if (!target) return;
    // Leave room for the site's own sticky or fixed header.
    const bar = [...doc.querySelectorAll('header, nav, body > div')].find((el) => /sticky|fixed/.test(win.getComputedStyle(el).position));
    const y = target.getBoundingClientRect().top + win.scrollY - (bar ? bar.offsetHeight : 0) - 8;
    win.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
  }
  // skip(): true while another mode (Adjust photos, Edit words) handles clicks itself.
  window.SogilexPreviewLinks = (frame, skip) => {
    frame.addEventListener('load', () => {
      let doc;
      try { doc = frame.contentDocument; } catch { return; }
      if (!doc) return;
      doc.addEventListener('click', (e) => {
        if (skip && skip()) return;
        const a = e.target.closest && e.target.closest('a[href]');
        if (!a) return;
        e.preventDefault();
        const href = a.getAttribute('href').trim();
        if (href.startsWith('#')) {
          let id = href.slice(1);
          try { id = decodeURIComponent(id); } catch { /* keep as is */ }
          scrollTo(doc, id);
        } else toast(frame);
      });
      doc.addEventListener('submit', (e) => { if (!(skip && skip())) { e.preventDefault(); toast(frame); } });
    });
  };
})();
