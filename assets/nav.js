// The menu bar's drop-downs (Tools, Account): only one open at a time; they close on a click elsewhere, on Escape,
// and after choosing something. Plain <details>, so they still open and close without this file.
(() => {
  const menus = [...document.querySelectorAll('details.navmenu')];
  // Wide screens: the Tools list sits right in the menu bar (owner couldn't find Products inside the drop-down).
  // The <details> is kept open and styled as a row (build.css, .navmenu-inline); narrower screens keep the drop-down.
  const tools = menus.find((d) => !d.classList.contains('navmenu-right'));
  const wide = window.matchMedia('(min-width: 1280px)');
  const inline = (d) => d === tools && d.classList.contains('navmenu-inline');
  const fit = () => { if (!tools) return; tools.classList.toggle('navmenu-inline', wide.matches); tools.open = wide.matches; };
  fit();
  if (wide.addEventListener) wide.addEventListener('change', fit);
  const closeAll = (except) => menus.forEach((d) => { if (d !== except && !inline(d)) d.open = false; });
  menus.forEach((d) => {
    d.addEventListener('toggle', () => { if (inline(d)) { d.open = true; return; } if (d.open) closeAll(d); });
    d.querySelector('.navmenu-panel').addEventListener('click', (e) => { if (e.target.closest('a, button') && !inline(d)) d.open = false; });
  });
  document.addEventListener('click', (e) => { if (!e.target.closest('details.navmenu')) closeAll(); });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const open = menus.find((d) => d.open && !inline(d));
    if (open) { open.open = false; open.querySelector('summary').focus(); }
  });
})();
