// cover.js: the blind-test results as headline figures, a ledger putting every snapshot protocol in
// one group, and the checks this page runs against board.json.
(function (root) {
  'use strict';
  const { usd, esc } = root.Fmt;
  const x = (v) => '×' + v.toFixed(2);

  /** Every protocol in one group: ranked (three tiers), a recorded token (three kinds), or set aside. */
  function ledger(R) {
    const M = root.RadarModel;
    const groups = [
      ['Ranked · watchlist', 'g-wl', (p, r) => r && r.tier === 'watchlist'],
      ['Ranked · parent-listed', 'g-pl', (p, r) => r && r.tier === 'parent-listed'],
      ['Ranked · below the floor', 'g-early', (p, r) => r && r.tier === 'early'],
      ['Token · priced, in the fit', 'g-fit', (p) => R.status.get(p.slug) === 'live' && p.mcap_usd > 0 && !M.DERIVED_CATEGORIES.includes(p.category)],
      ['Token · priced, wrapped/bridge', 'g-tk2', (p) => R.status.get(p.slug) === 'live' && p.mcap_usd > 0],
      ['Token · recorded, no cap', 'g-tk3', (p) => R.status.get(p.slug) === 'live'],
      ['Set aside · CEX', 'g-cex', (p) => p.category === 'CEX'],
      ['Set aside · bridge or staking', 'g-der', (p) => M.DERIVED_CATEGORIES.includes(p.category)],
      ['Set aside · wrapped / versioned name', 'g-name', () => true],
    ];
    const counts = groups.map(() => 0);
    R.protocols.forEach((p) => {
      const r = R.bySlug.get(p.slug);
      counts[groups.findIndex(([, , test]) => test(p, r))]++;
    });
    return groups.map(([label, cls], i) => ({ label, cls, n: counts[i] }));
  }

  function render(R) {
    const v = R.cal.value, o = R.cal.odds;
    const flat = v.ladder[0], best = v.ladder.filter((s) => s.kept).pop();
    const ob = o.ladder[0], obest = o.ladder.filter((s) => s.kept).pop();
    const farm = R.rows.filter((r) => r.plan.verdict === 'FARM').length;
    const tiles = [
      ['Held-out miss of the value fit', `${x(best.a)} · ${x(best.b)}`, `leave-one-out · walk-forward; a flat multiple misses ${x(flat.a)} · ${x(flat.b)}`],
      ['Is the printed range honest?', `${Math.round(v.honesty.p25_75[0] * 100)}% · ${Math.round(v.honesty.p25_75[1] * 100)}%`, `of held-out caps inside P25–P75 (stated 50%); P10–P90 ${Math.round(v.honesty.p10_90[0] * 100)}% · ${Math.round(v.honesty.p10_90[1] * 100)}% (80%)`],
      ['Token odds, Brier score', `${obest.a.toFixed(3)}`, `vs ${ob.a.toFixed(3)} for the base rate (ten-fold); walk-forward ${obest.b.toFixed(3)} vs ${ob.b.toFixed(3)}`],
      ['Terms that survived both tests', `${v.kept.length} of ${v.ladder.length - 1} · ${o.kept.length} of ${o.ladder.length - 1}`, `value: ${v.kept.join(', ')} · odds: ${o.kept.join(', ')}`],
      ['Worth farming at these settings', `${farm} of ${R.rows.length}`, `net of fees ≥ $10 an hour on ${usd(Number(R.state.deposit))}`],
      ['Watchlist ranked', `${R.rows.filter((r) => r.tier === 'watchlist').length} / ${R.meta.watchlist.length}`, `plus ${R.rows.length - R.meta.watchlist.length} pre-token protocols off the list`],
    ];
    document.getElementById('kpis').innerHTML = tiles.map(([k, val, s]) => `<div class="kpi"><div class="k">${k}</div><div class="v">${val}</div><div class="s">${s}</div></div>`).join('');

    const groups = ledger(R);
    const total = groups.reduce((a, g) => a + g.n, 0);
    const rankedOk = R.rows.every((r) => R.board[r.slug] && R.board[r.slug][0] === r.rank && R.board[r.slug][1] === r.implied);
    const boardN = Object.keys(R.board).length;
    const sumPage = R.rows.reduce((a, r) => a + r.implied, 0);
    const sumBoard = Object.values(R.board).reduce((a, b) => a + b[1], 0);
    const monotone = R.rows.every((r, i) => i === 0 || r.implied <= R.rows[i - 1].implied);
    const stepsOk = R.rows.every((r) => r.plan.steps.length === 7 && r.plan.steps.every((s) => s.cost && s.time));
    const checks = [
      [rankedOk && boardN === R.rows.length, `this table = board.json: ${R.rows.length} of ${boardN} rows re-fitted here`],
      [monotone, `ranks 1–${R.rows.length} in order, value never rises`],
      [sumPage === sumBoard, `totals equal: ${usd(sumPage)} implied`],
      [R.meta.watchlist.every((s) => R.bySlug.has(s)), `watchlist ${R.meta.watchlist.length} of ${R.meta.watchlist.length} ranked`],
      [total === R.protocols.length, `ledger ${total} of ${R.protocols.length} protocols`],
      [stepsOk, `${R.rows.length} plans × 7 steps, each costed and timed`],
    ];
    document.getElementById('ledger').innerHTML = `
      <div class="lh"><b>Protocol accounting</b><span>all ${R.protocols.length} snapshot protocols, each in exactly one group: ${R.rows.length} ranked as pre-token, ${R.live.length} already record a token, ${R.derived.length} set aside by the house's own rules</span></div>
      <div class="lbar">${groups.map((g) => `<span class="${g.cls}" style="flex:${g.n}" title="${esc(g.label)}"></span>`).join('')}</div>
      <div class="lkeys">${groups.map((g) => `<span><i class="${g.cls}"></i>${esc(g.label)} <b>${g.n}</b></span>`).join('')}</div>
      <div class="checks">${checks.map(([ok, t]) => `<span class="${ok ? 'ok' : 'bad'}">${ok ? '✓' : '✗'} ${t}</span>`).join('')}</div>`;
    document.getElementById('snap').innerHTML = `DefiLlama snapshot <b>${esc(R.meta.as_of)}</b> · ${R.protocols.length} protocols ≥ $5M TVL · model <b>${esc(root.RadarModel.MODEL.version)}</b>, re-fitted in this browser, no network`;
  }

  root.RadarCover = { render };
})(self);
