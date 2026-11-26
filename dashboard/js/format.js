// format.js: how numbers read on the page. Money is short ($1.17B), percentages carry a sign.
(function (root) {
  'use strict';
  function usd(x) {
    if (x === null || x === undefined) return '—';
    if (x < 0) return '−' + usd(-x);
    const a = Math.abs(x);
    if (a >= 1e9) return '$' + (x / 1e9).toFixed(2) + 'B';
    if (a >= 1e6) return '$' + (x / 1e6).toFixed(1) + 'M';
    if (a >= 1e4) return '$' + (x / 1e3).toFixed(1) + 'K';
    if (a >= 100) return '$' + Math.round(x).toLocaleString('en-US');
    return '$' + x.toFixed(2);
  }
  function pct(x) {
    if (x === null || x === undefined) return '—';
    const v = Math.round(x * 10) / 10;
    return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1) + '%';
  }
  function days(d) {
    if (d === null || d === undefined) return 'not dated';
    if (d < 60) return d + ' d';
    if (d < 730) return Math.round(d / 30.4) + ' mo';
    return (d / 365).toFixed(1) + ' y';
  }
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const sign = (x) => (x === null ? '' : x > 0 ? 'up' : x < 0 ? 'down' : '');
  root.Fmt = { usd, pct, days, esc, sign };
})(self);
