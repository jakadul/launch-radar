// evidence.js: the out-of-sample evidence beside the board: each model's term ladder as the blind
// tests scored it, the fitted curve drawn over the priced tokens, and whether the printed ranges hold.
(function (root) {
  'use strict';
  const { esc } = root.Fmt;
  const LABEL = {
    size: '+ size curve, ln TVL', category: '+ category offset · ridge 16',
    growth: '+ 7-day TVL growth', age: '+ days tracked, ln', chains: '+ chain count, ln',
  };

  function ladder(steps, fmt, heads) {
    const rows = steps.map((s) => `<tr class="${s.base ? 'base' : s.kept ? 'kept' : 'drop'}"><td>${esc(s.base ? s.term : LABEL[s.term])}</td><td class="num">${fmt(s.a)}</td><td class="num">${fmt(s.b)}</td>
      <td>${s.base ? 'baseline' : s.kept ? '<b>kept</b>' : 'tested, not kept'}</td></tr>`).join('');
    return `<table class="lad"><thead><tr><th>Term, added in order</th><th class="num">${heads[0]}</th><th class="num">${heads[1]}</th><th></th></tr></thead><tbody>${rows}</tbody></table>`;
  }

  /** log10 TVL against log10 market cap for the priced tokens, the fitted size curve, and the board. */
  function scatter(R) {
    const v = R.cal.value, W = 300, H = 190, P = 26;
    const X0 = 6.6, X1 = 10.2, Y0 = 5.6, Y1 = 10.6;
    const sx = (t) => P + ((t - X0) / (X1 - X0)) * (W - P - 6), sy = (m) => H - P + 4 - ((m - Y0) / (Y1 - Y0)) * (H - P - 6);
    const line = (t) => (v.coef['1'] + v.coef.size * (t * Math.LN10 - 18)) / Math.LN10;
    const dots = v.scatter.map(([t, m]) => `<circle cx="${sx(t).toFixed(1)}" cy="${sy(m).toFixed(1)}" r="2.6" class="sd"/>`).join('');
    const board = R.rows.map((r) => `<circle cx="${sx(Math.log10(r.tvl_usd)).toFixed(1)}" cy="${sy(Math.log10(r.launch)).toFixed(1)}" r="2" class="sb"/>`).join('');
    const ticks = [7, 8, 9, 10].map((t) => `<text x="${sx(t)}" y="${H - 8}" class="ax">$${['10M', '100M', '1B', '10B'][t - 7]}</text>`).join('') +
      [6, 8, 10].map((m) => `<text x="2" y="${sy(m) + 4}" class="ax">${['1M', '100M', '10B'][(m - 6) / 2]}</text>`).join('');
    return `<svg viewBox="0 0 ${W} ${H}" class="sc"><line x1="${sx(X0)}" y1="${sy(X0)}" x2="${sx(X1)}" y2="${sy(X1)}" class="eq1"/>${dots}${board}
      <line x1="${sx(X0)}" y1="${sy(line(X0))}" x2="${sx(X1)}" y2="${sy(line(X1))}" class="fit"/>${ticks}</svg>`;
  }

  function render(R) {
    const v = R.cal.value, o = R.cal.odds;
    const pc = (a) => Math.round(a * 100) + '%';
    const odds = o.ladder.map((s) => Object.assign({}, s));
    const el = document.getElementById('evidence');
    el.innerHTML = `
      <div class="lh"><b>Out-of-sample evidence</b><span>a term is kept only if it lowers the held-out miss on both tests: leave-one-out, and walk-forward (protocols DefiLlama listed before ${esc(o.cut)} fit, the later ones are scored)</span></div>
      <div class="ecols">
        <section><h4>Value if a token launches · typical miss, ${v.n} priced tokens</h4>${ladder(v.ladder, (a) => '×' + a.toFixed(2), ['Leave-one-out', 'Walk-forward'])}</section>
        <section><h4>Token odds · Brier score, ${o.n} peers (${o.live} record a token)</h4>${ladder(odds, (a) => a.toFixed(3), ['Ten-fold', 'Walk-forward'])}
          <p class="fine">Fitted logit: ${['age', 'growth', 'size'].filter((t) => o.coef[t] !== undefined).map((t) => `${t} ${o.coef[t] > 0 ? '+' : '−'}${Math.abs(o.coef[t]).toFixed(2)}`).join(' · ')}. Token share by days tracked: ${o.bands.map((b) => `${b.hi > 9999 ? '3y+' : b.lo + '–' + b.hi + 'd'} ${pc(b.share)}`).join(' · ')}.</p></section>
        <section><h4>Cap on TVL: ${v.n} priced tokens (blue), the board's launch values (amber), the fitted curve</h4>${scatter(R)}
          <table class="lad hon"><thead><tr><th>Share of real caps</th><th class="num">Left out</th><th class="num">Walk-fwd</th></tr></thead><tbody>
          <tr><td>within ×3 of the fit</td><td class="num">${pc(v.honesty.within3[0])}</td><td class="num">${pc(v.honesty.within3[1])}</td></tr>
          <tr><td>inside P25–P75, stated 50%</td><td class="num">${pc(v.honesty.p25_75[0])}</td><td class="num">${pc(v.honesty.p25_75[1])}</td></tr>
          <tr><td>inside P10–P90, stated 80%</td><td class="num">${pc(v.honesty.p10_90[0])}</td><td class="num">${pc(v.honesty.p10_90[1])}</td></tr></tbody></table>
          <p class="fine">Size slope ${v.coef.size.toFixed(3)} ± ${v.se.size.toFixed(3)} (200 bootstrap refits): a protocol with 10× the TVL is worth ${Math.pow(10, v.coef.size).toFixed(1)}× as much, so its multiple falls.</p></section>
      </div>
      <p class="formula"><b>implied value</b> = launch value (ln cap = ${v.coef['1'].toFixed(2)} + ${v.coef.size.toFixed(3)}·(ln TVL − 18) + category offset) × token odds (logistic on days tracked, 7-day growth, TVL). Every coefficient is fitted on this snapshot; no protocol is named in the code.</p>`;
  }

  root.RadarEvidence = { render };
})(self);
