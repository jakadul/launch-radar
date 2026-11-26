// detail.js: one protocol in a drawer: its value built step by step, its priced peers, what would move
// it, and the costed 7-step farm plan.
(function (root) {
  'use strict';
  const { usd, pct, days, esc, sign } = root.Fmt;

  function build(R, r) {
    const v = R.cal.value;
    const off = v.coef['category:' + (r.category || 'Uncategorised')];
    const steps = [
      ['TVL on the snapshot', usd(r.tvl_usd), `${r.chains.length} chain${r.chains.length === 1 ? '' : 's'}, 7d ${pct(r.change_7d)}`],
      ['Launch value on the size curve', usd(r.launch), `cap/TVL ×${r.multiple.toFixed(3)}; ${off === undefined ? 'no priced peer in its category' : `category offset ${off >= 0 ? '+' : '−'}${Math.abs(off).toFixed(2)} in ln`}`],
      ['× token odds', Math.round(r.odds * 100) + '%', `peers tracked ${days(r.days)} with its growth and size: ${r.stage.toLowerCase()} in its run`],
    ];
    return `<div class="wf">${steps.map(([k, val, s]) => `<div class="wr"><span>${k}</span><b>${val}</b><em>${s}</em></div>`).join('')}
      <div class="wr tot"><span>= implied value, rank ${r.rank}</span><b>${usd(r.implied)}</b><em>P25–P75 ${usd(r.low)} – ${usd(r.high)} · rank ${r.rank_best}–${r.rank_worst} across that range</em></div></div>`;
  }

  function peers(R, r) {
    const list = R.cal.peers[r.category || 'Uncategorised'];
    if (!list) return `<p class="fine">No priced token shares its category; the size curve alone sets the launch value.</p>`;
    return `<p class="fine">Priced peers in ${esc(r.category)} (cap / TVL):</p><div class="peers">${list.map((p) => `<span>${esc(p.name)} <b>×${p.ratio.toFixed(3)}</b></span>`).join('')}</div>`;
  }

  /** The same model re-run on a changed record: what would move this protocol's value. */
  function sensitivity(R, r) {
    const base = { slug: r.slug, name: r.name, category: r.category, chains: r.chains, tvl_usd: r.tvl_usd, change_7d: r.change_7d, listed_at: r.listed_at };
    const back = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') - n * 86400000).toISOString().slice(0, 10);
    const cases = [
      ['TVL doubles', { tvl_usd: r.tvl_usd * 2 }],
      ['7-day growth +10 points', { change_7d: (r.change_7d || 0) + 10 }],
      ['A year more with no token', { listed_at: back(r.listed_at || back(R.meta.as_of, R.cal.ctx.medianDays), 365) }],
    ];
    const rows = cases.map(([k, patch]) => {
      const val = root.RadarModel.score(Object.assign({}, base, patch), R.cal).implied;
      const d = (100 * (val - r.implied)) / r.implied;
      return `<tr><td>${k}</td><td class="num">${usd(val)}</td><td class="num ${sign(d)}">${pct(d)}</td></tr>`;
    }).join('');
    return `<h3>What would move it</h3><table class="lad"><tbody>${rows}</tbody></table>`;
  }

  function plan(r) {
    const p = r.plan;
    const rows = p.steps.map((s) => `<tr><td class="when">${esc(s.when)}</td><td>${esc(s.text)}</td><td class="cost">${esc(s.cost)}</td><td class="time">${esc(s.time)}</td></tr>`).join('');
    return `<div class="ptot"><div><b>${usd(p.deposit)}</b><span>deposit on ${esc(p.chain)}</span></div><div><b>${usd(p.fees)}</b><span>gas and fees</span></div>
      <div><b>${p.hours} h</b><span>work, ${p.hold_days} d held</span></div><div><b>${usd(p.drop)}</b><span>expected drop</span></div>
      <div class="v-${p.verdict}"><b>${p.verdict} ${usd(p.net)}</b><span>${usd(p.per_hour)} an hour</span></div></div>
      <table class="plan-t"><thead><tr><th>When</th><th>Step</th><th>Cost</th><th>Time</th></tr></thead><tbody>${rows}</tbody></table>
      <p class="fine">Break-even deposit: ${p.breakeven === null ? 'none: fees outweigh the farmers’ pool' : usd(p.breakeven)} on the same hold. The drop assumes farmers get ${(Number(root.Radar.state.share) * 100).toFixed(0)}% of the implied value, shared by dollar-days.</p>`;
  }

  function render(R) {
    const el = document.getElementById('detail');
    const r = R.state.open && R.bySlug.get(R.state.open);
    document.body.classList.toggle('drawer-open', !!r);
    if (!r) return void (el.hidden = true);
    el.hidden = false;
    const tier = { watchlist: 'On the house watchlist', 'parent-listed': 'Above $50M · DefiLlama lists a parent', early: 'Below the $50M floor · early radar' }[r.tier];
    el.innerHTML = `
      <header><div><div class="fine">Rank ${r.rank} of ${R.rows.length} · ${tier} · listed ${esc(r.listed_at || 'undated')}</div><h2>${esc(r.name)}</h2>
        <div class="fine">${esc(r.category || 'Uncategorised')} · ${esc(r.chains.join(', '))}</div></div><button id="close" aria-label="Close">✕</button></header>
      <div class="dk">
        <div><span>Implied value</span><b class="acc">${usd(r.implied)}</b></div><div><span>If it launches</span><b>${usd(r.launch)}</b></div>
        <div><span>Token odds</span><b>${Math.round(r.odds * 100)}%</b></div><div><span>TVL</span><b>${usd(r.tvl_usd)}</b></div>
        <div><span>7d</span><b class="${sign(r.change_7d)}">${pct(r.change_7d)}</b></div><div><span>No token for</span><b>${days(r.days)}</b></div>
      </div>
      <div class="cols"><section><h3>From the record to the value</h3>${build(R, r)}${peers(R, r)}${sensitivity(R, r)}</section>
      <section><h3>Farm plan · 7 steps, each costed and timed</h3>${plan(r)}</section></div>
      <p class="fine">What a token would be worth if ${esc(r.name)}'s record stayed as it is, weighed by how often peers with this record carry one: the model's claim, not a forecast of a launch.</p>`;
  }

  function wire(R) {
    document.getElementById('detail').addEventListener('click', (e) => e.target.closest('#close') && R.set({ open: '' }));
    document.getElementById('scrim').addEventListener('click', () => R.set({ open: '' }));
    addEventListener('keydown', (e) => e.key === 'Escape' && R.state.open && R.set({ open: '' }));
  }

  root.RadarDetail = { render, wire };
})(self);
