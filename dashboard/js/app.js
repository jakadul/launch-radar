// app.js: boot. Re-fits the model on the snapshot's own protocols in this browser, checks every value
// against board.json, keeps the page state in the URL hash (a view can be linked) and redraws on change.
(function () {
  'use strict';
  const D = self.RADAR_DATA;
  const M = self.RadarModel;
  const protocols = D.protocols.map((row) => Object.fromEntries(D.fields.map((f, i) => [f, row[i]])));
  const snapshot = Object.assign({}, D.meta, { protocols });
  const ranked = M.rank(snapshot);
  const status = new Map(protocols.map((p) => [p.slug, M.tokenStatus(p)]));

  const Radar = {
    meta: D.meta,
    protocols,
    status,
    rows: ranked.rows,
    cal: ranked.calibration,
    bySlug: new Map(ranked.rows.map((r) => [r.slug, r])),
    live: protocols.filter((p) => status.get(p.slug) === 'live').sort((a, b) => (b.mcap_usd || 0) - (a.mcap_usd || 0) || b.tvl_usd - a.tvl_usd),
    derived: protocols.filter((p) => status.get(p.slug) === 'derived' && !D.meta.watchlist.includes(p.slug)).sort((a, b) => b.tvl_usd - a.tvl_usd),
    board: D.board,
    state: { view: 'board', verdict: '', q: '', cat: '', chain: '', stage: '', tier: '', sort: 'rank', dir: 1, open: '', deposit: '10000', share: '0.05' },
  };
  self.Radar = Radar;

  /** Farm plans depend on the deposit and farmers' share the reader picks; values never do. */
  function replan() {
    const opts = { deposit: Number(Radar.state.deposit), farmer_share: Number(Radar.state.share) };
    Radar.rows.forEach((r) => (r.plan = self.RadarFarm.plan(r, opts)));
  }

  const DEFAULTS = Object.assign({}, Radar.state);
  function readHash() {
    const h = new URLSearchParams(location.hash.slice(1));
    for (const k of Object.keys(DEFAULTS)) Radar.state[k] = h.has(k) ? (k === 'dir' ? Number(h.get(k)) || 1 : h.get(k)) : DEFAULTS[k];
  }
  function writeHash() {
    const h = new URLSearchParams();
    for (const k of Object.keys(DEFAULTS)) if (String(Radar.state[k]) !== String(DEFAULTS[k])) h.set(k, Radar.state[k]);
    history.replaceState(null, '', '#' + h.toString());
  }

  Radar.set = function (patch) {
    Object.assign(Radar.state, patch);
    writeHash();
    Radar.render();
  };

  Radar.render = function () {
    replan();
    self.RadarCover.render(Radar);
    self.RadarEvidence.render(Radar);
    self.RadarFilters.render(Radar);
    self.RadarBoard.render(Radar);
    self.RadarDetail.render(Radar);
  };

  readHash();
  self.RadarFilters.wire(Radar);
  self.RadarBoard.wire(Radar);
  self.RadarDetail.wire(Radar);
  addEventListener('hashchange', () => {
    readHash();
    Radar.render();
  });
  Radar.render();
})();
