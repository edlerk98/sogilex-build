// Payment link helpers (044), shared by Build (the website's Pay button) and Invoices (the "Pay online" section).
// Sogilex takes no payments: this only tidies the owner's own payment page address and, for apps whose links can
// carry an amount (Venmo, PayPal.me, Cash App), adds the invoice's amount to the link.
(function () {
  const APPS = [
    [/(^|\.)venmo\.com$/, 'Venmo'], [/(^|\.)(buy|checkout|donate)\.stripe\.com$/, 'Stripe'], [/(^|\.)stripe\.com$/, 'Stripe'],
    [/(^|\.)(square\.link|squareup\.com|square\.site)$/, 'Square'], [/(^|\.)(paypal\.me|paypal\.com)$/, 'PayPal'], [/(^|\.)cash\.app$/, 'Cash App'],
    [/(^|\.)(connect\.intuit\.com|quickbooks\.intuit\.com)$/, 'QuickBooks'], [/(^|\.)waveapps\.com$/, 'Wave'], [/(^|\.)honeybook\.com$/, 'HoneyBook'],
    [/(^|\.)dubsado\.com$/, 'Dubsado'], [/(^|\.)shootproof\.com$/, 'ShootProof'], [/(^|\.)pixieset\.com$/, 'Pixieset'],
  ];
  const USER = /^[A-Za-z0-9_-]{1,40}$/;
  const NOT_VENMO_USER = /^(u|code|account|about|legal|signup|login|business|pay|paymentlinks|resources|docs|support)$/i;

  // What people paste: adds https:// if missing, turns http:// into https://, and "$name" into a Cash App link.
  // Returns '' for empty, null if it isn't a web page address.
  function clean(v) {
    let t = (v || '').trim(); if (!t) return '';
    if (/^\$[A-Za-z][A-Za-z0-9_-]{0,19}$/.test(t)) return 'https://cash.app/' + t;
    if (/^@/.test(t)) return null; // a username alone: which app is it? Ask for the link.
    if (!/^[a-z][a-z0-9+.-]*:/i.test(t)) t = 'https://' + t;
    t = t.replace(/^http:\/\//i, 'https://');
    try {
      const u = new URL(t);
      if (u.protocol !== 'https:' || !/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,63}$/i.test(u.hostname) || u.username || u.password || u.href.length > 500) return null;
      return u.href;
    } catch { return null; }
  }
  const host = (url) => { try { return new URL(url).hostname.toLowerCase(); } catch { return ''; } };
  function app(url) { const h = host(url); const m = APPS.find(([re]) => re.test(h)); return m ? m[1] : null; }
  // Short form for printing: "venmo.com/u/Mom-Photo".
  function shown(url) {
    try { const u = new URL(url); const s = (u.hostname.replace(/^www\./, '') + u.pathname.replace(/\/$/, '') + u.search); return s.length > 60 ? s.slice(0, 57) + '…' : s; }
    catch { return url; }
  }
  // The link for one invoice. cents: amount due; ref: e.g. "INV-0012" (or ''). prefilled tells whether the amount is in it.
  function forAmount(url, cents, ref) {
    const base = clean(url);
    if (!base || !(cents > 0)) return { url: base || '', prefilled: false };
    const amt = (cents / 100).toFixed(2).replace(/\.00$/, '');
    const u = new URL(base); const h = u.hostname.toLowerCase(); const parts = u.pathname.split('/').filter(Boolean);
    if (/(^|\.)venmo\.com$/.test(h)) {
      // venmo.com/<user>, venmo.com/u/<user>, account.venmo.com/u/<user>  ->  venmo.com/<user>?txn=pay&amount=..&note=..
      const user = parts[0] && parts[0].toLowerCase() === 'u' ? parts[1] : parts.length === 1 ? parts[0] : null;
      if (user && USER.test(user) && !NOT_VENMO_USER.test(user)) {
        const q = new URLSearchParams({ txn: 'pay', amount: (cents / 100).toFixed(2) });
        if (ref) q.set('note', `Invoice ${ref}`);
        return { url: `https://venmo.com/${user}?${q}`, prefilled: true };
      }
    } else if (h === 'paypal.me' || h === 'www.paypal.me' || ((h === 'paypal.com' || h === 'www.paypal.com') && parts[0] && parts[0].toLowerCase() === 'paypalme')) {
      const name = h.endsWith('paypal.me') ? parts[0] : parts[1];
      if (name && USER.test(name)) return { url: `https://paypal.me/${name}/${amt}`, prefilled: true };
    } else if (h === 'cash.app') {
      const tag = parts[0];
      if (tag && /^\$[A-Za-z][A-Za-z0-9_-]{0,19}$/.test(tag)) return { url: `https://cash.app/${tag}/${amt}`, prefilled: true };
    }
    return { url: base, prefilled: false };
  }
  window.SogilexPay = { clean, app, shown, forAmount };
})();
