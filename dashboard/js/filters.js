// filters.js: tabs, switches, menus and farm settings, and visible(): state in, rows on screen out.
(function (root) {
  'use strict';
  const { esc } = root.Fmt;
  const STAGES = ['Early', 'Building', 'Overdue', 'Unknown'];
  const TIERS = [['watchlist', 'Watchlist'], ['parent-listed', 'Parent-listed'], ['early', 'Below $50M']];
  const VERDICTS = ['FARM', 'MARGINAL', 'SKIP'];
  const SORTERS = {
    rank: (r) => r.rank, name: (r) => r.name.toLowerCase(), tvl: (r) => -r.tvl_usd, growth: (r) => -(r.change_7d ?? -1e9),
    days: (r) => -(r.days ?? -1), odds: (r) => -r.odds, launch: (r) => -r.launch, implied: (r) => -r.implied, net: (r) => -r.plan.net, hour: (r) => -r.plan.per_hour,
  };

  /** The board rows the current state lets through, in its sort order. */
  function visible(R) {
    const s = R.state, q = s.q.trim().toLowerCase();
    const rows = R.rows.filter((r) =>
      (!q || (r.name + ' ' + (r.category || '') + ' ' + r.chains.join(' ')).toLowerCase().includes(q)) &&
      (!s.cat || r.category === s.cat) && (!s.chain || r.chains.includes(s.chain)) &&
      (!s.stage || r.stage === s.stage) && (!s.tier || r.tier === s.tier) && (!s.verdict || r.plan.verdict === s.verdict));
    const key = SORTERS[s.sort] || SORTERS.rank;
    return rows.sort((a, b) => {
      const x = key(a), y = key(b);
      return (x < y ? -1 : x > y ? 1 : a.rank - b.rank) * s.dir;
    });
  }

  function counted(values) {
    const m = new Map();
    values.forEach((v) => m.set(v, (m.get(v) || 0) + 1));
    return [...m.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  }

  function wire(R) {
    const opt = (list, all) => `<option value="">${all}</option>` + list.map(([c, n]) => `<option value="${esc(c)}">${esc(c)} (${n})</option>`).join('');
    document.getElementById('f-cat').innerHTML = opt(counted(R.rows.map((r) => r.category || 'Uncategorised')), 'All categories');
    document.getElementById('f-chain').innerHTML = opt(counted(R.rows.flatMap((r) => r.chains)).slice(0, 40), 'All chains');
    const on = (id, ev, k) => document.getElementById(id).addEventListener(ev, (e) => R.set({ [k]: e.target.value }));
    on('f-q', 'input', 'q'); on('f-cat', 'change', 'cat'); on('f-chain', 'change', 'chain'); on('f-dep', 'change', 'deposit'); on('f-share', 'change', 'share');
    document.getElementById('controls').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-k]');
      if (b) R.set({ [b.dataset.k]: R.state[b.dataset.k] === b.dataset.v && b.dataset.k !== 'view' ? '' : b.dataset.v, open: '' });
    });
    document.getElementById('f-reset').addEventListener('click', () => R.set({ q: '', cat: '', chain: '', stage: '', tier: '', verdict: '' }));
  }

  function render(R) {
    const s = R.state;
    const n = (f) => R.rows.filter(f).length;
    const btn = (k, v, label, count, cls) => `<button data-k="${k}" data-v="${v}" class="${cls || ''} ${s[k] === v ? 'on' : ''}">${label}${count === undefined ? '' : ` <i>${count}</i>`}</button>`;
    document.getElementById('tabs').innerHTML =
      btn('view', 'board', 'Pre-token board', R.rows.length) + btn('view', 'live', 'Token trades', R.live.length);
    document.getElementById('seg').innerHTML =
      btn('verdict', '', 'All', R.rows.length) + VERDICTS.map((v) => btn('verdict', v, v[0] + v.slice(1).toLowerCase(), n((r) => r.plan.verdict === v), 'v-' + v)).join('') + '<span class="sep"></span>' +
      btn('tier', '', 'All tiers') + TIERS.map(([v, t]) => btn('tier', v, t, n((r) => r.tier === v))).join('') + '<span class="sep"></span>' +
      STAGES.map((v) => btn('stage', v, v, n((r) => r.stage === v), 'st st-' + v)).join('');
    for (const [id, k] of [['f-q', 'q'], ['f-cat', 'cat'], ['f-chain', 'chain'], ['f-dep', 'deposit'], ['f-share', 'share']]) document.getElementById(id).value = s[k];
    document.getElementById('controls').classList.toggle('off', s.view !== 'board');
    document.getElementById('f-reset').hidden = !['q', 'cat', 'chain', 'stage', 'tier', 'verdict'].some((k) => s[k]);
  }

  root.RadarFilters = { wire, render, visible };
})(self);
