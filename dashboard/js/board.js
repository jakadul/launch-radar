// board.js: the main table, sortable by any column; a row opens its detail. A second tab lists the
// protocols that record a token, which the board keeps apart.
(function (root) {
  'use strict';
  const { usd, pct, days, esc, sign } = root.Fmt;
  const COLS = [
    ['rank', '# · range', 'num'], ['name', 'Protocol', ''], ['tvl', 'TVL', 'num'], ['growth', '7d', 'num'], ['days', 'No token for', ''],
    ['odds', 'Token odds', ''], ['launch', 'If it launches', 'num'], ['implied', 'Implied value · P25–P75', ''], ['hour', 'Verdict · net of fees', ''], ['', 'Farm plan · 7 steps, cost and time', ''],
  ];
  const TAG = { watchlist: '<b class="tag wl">Watchlist</b>', 'parent-listed': '<b class="tag pl">Parent listed</b>', early: '' };

  function boardTable(R) {
    const s = R.state, rows = root.RadarFilters.visible(R);
    const max = Math.sqrt(Math.max(...R.rows.map((r) => r.high)));
    const x = (v) => ((100 * Math.sqrt(v)) / max).toFixed(1);
    const head = COLS.map(([k, t, c]) => `<th class="${c} sort ${s.sort === k ? 'on' : ''}" data-sort="${k}">${t}${s.sort === k ? (s.dir > 0 ? ' ▾' : ' ▴') : ''}</th>`).join('');
    const body = rows.map((r) => `
      <tr data-slug="${esc(r.slug)}">
        <td class="num"><b class="rk">${r.rank}</b><div class="sub">${r.rank_best}–${r.rank_worst}</div></td>
        <td><div class="nm">${esc(r.name)}${TAG[r.tier]}</div><div class="sub">${esc(r.category || 'Uncategorised')} · ${esc(r.chains[0] || '')}${r.chains.length > 1 ? ' +' + (r.chains.length - 1) : ''}</div></td>
        <td class="num">${usd(r.tvl_usd)}</td>
        <td class="num ${sign(r.change_7d)}">${pct(r.change_7d)}</td>
        <td><span class="stage st-${r.stage}">${days(r.days)}</span></td>
        <td><div class="odds"><b>${Math.round(r.odds * 100)}%</b><span><i style="width:${(r.odds * 100).toFixed(0)}%"></i></span></div></td>
        <td class="num">${usd(r.launch)}</td>
        <td class="val"><b>${usd(r.implied)}</b> <span class="sub">${usd(r.low)}–${usd(r.high)}</span><div class="band"><span class="rng" style="left:${x(r.low)}%;width:${(x(r.high) - x(r.low)).toFixed(1)}%"></span><span class="dot" style="left:${x(r.implied)}%"></span></div></td>
        <td><b class="vd v-${r.plan.verdict}">${r.plan.verdict}</b> <b class="${sign(r.plan.net)}">${usd(r.plan.net)}</b><div class="sub">${usd(r.plan.drop)} drop · ${usd(r.plan.per_hour)}/h</div></td>
        <td><b>${r.plan.label}</b><div class="sub">${usd(r.plan.deposit)} on ${esc(r.plan.chain)} · ${r.plan.hold_days} d · ${r.plan.hours} h · ${usd(r.plan.fees)} fees</div></td>
      </tr>`).join('');
    document.getElementById('count').innerHTML = `<b>${rows.length}</b> of ${R.rows.length} rows · ${usd(rows.reduce((a, r) => a + r.tvl_usd, 0))} TVL · ${usd(rows.reduce((a, r) => a + r.implied, 0))} implied · click a row for its model and 7-step farm plan`;
    return `<table class="grid"><thead><tr>${head}</tr></thead><tbody>${body || `<tr><td colspan="${COLS.length}">No protocol matches these filters.</td></tr>`}</tbody></table>`;
  }

  function liveTable(R) {
    const priced = R.live.filter((p) => p.mcap_usd > 0).length;
    document.getElementById('count').innerHTML = `<b>${R.live.length}</b> record a token, so the market prices them, not this model; the value fit learns from <b>${R.cal.value.n}</b> of the ${priced} with a cap.`;
    const body = R.live.slice(0, 150).map((p) => `<tr><td><div class="nm">${esc(p.name)} <b class="tag tk">${esc(p.symbol || p.gecko_id || 'token')}</b></div><div class="sub">${esc(p.category || 'Uncategorised')}</div></td>
      <td class="num">${usd(p.tvl_usd)}</td><td class="num">${p.mcap_usd ? usd(p.mcap_usd) : 'no cap'}</td><td class="num">${p.mcap_usd ? (p.mcap_usd / p.tvl_usd).toFixed(3) : '—'}</td><td class="num ${sign(p.change_7d)}">${pct(p.change_7d)}</td></tr>`).join('');
    return `<table class="grid"><thead><tr><th>Protocol · ticker</th><th class="num">TVL</th><th class="num">Market cap</th><th class="num">Cap / TVL</th><th class="num">7d</th></tr></thead><tbody>${body}</tbody></table>`;
  }

  function render(R) {
    const v = R.state.view;
    document.getElementById('table').innerHTML = v === 'live' ? liveTable(R) : boardTable(R);
  }

  function wire(R) {
    document.getElementById('table').addEventListener('click', (e) => {
      const th = e.target.closest('th.sort');
      if (th) return R.set({ sort: th.dataset.sort, dir: R.state.sort === th.dataset.sort ? -R.state.dir : 1 });
      const tr = e.target.closest('tr[data-slug]');
      if (tr) R.set({ open: tr.dataset.slug });
    });
  }

  root.RadarBoard = { render, wire };
})(self);
