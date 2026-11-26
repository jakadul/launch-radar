// model.js: the value model, run by main.ts (board.json) and re-fitted by the page. It names no protocol.
//   launch value = ridge fit of ln(mcap) over the snapshot's priced tokens (size curve + kept terms)
//   token odds   = logistic fit of P(token) over every protocol on days tracked, 7-day growth and TVL
//   implied      = launch value × token odds; range = held-out P25–P75 of the value fit's miss
// A term stays only when it lowers the miss on both blind tests: leave-one-out and walk-forward (fit on
// protocols DefiLlama listed earlier, score the later ones). termLadder() runs both.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RadarModel = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const MODEL = {
    version: 'record-fit-3',
    ridge: { category: 16, slope: 0.5 }, // pseudo-observations pulling offsets and slopes to 0
    growth_clip: 50, // 7-day change in per cent, held to ±50 before it enters a fit
    folds: 10,
    walk_split: 0.6, // walk-forward: the earliest-listed 60% fit, the latest 40% are scored
    boot: 200,
    value_terms: ['size', 'category', 'growth', 'age', 'chains'],
    odds_terms: ['age', 'growth', 'size', 'chains'],
    farmer_share: 0.05, // stated assumption: the share of supply a launch gives to its farmers
  };

  // Products of a token that already trades: they record no token because their parent's token trades.
  const DERIVED_CATEGORIES = ['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX'];
  const EXCHANGE_PREFIX = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;
  const VERSION_MARK = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
  const WRAP_WORD = /\b(wrapped|staked|staking)\b/i;

  const catOf = (p) => p.category || 'Uncategorised';

  /** 'live' when a token is recorded, 'derived' for a wrapped/staked/bridged/exchange product, else 'pre'. */
  function tokenStatus(p) {
    if (p.gecko_id !== null || p.symbol !== null || p.mcap_usd !== null) return 'live';
    if (DERIVED_CATEGORIES.includes(p.category)) return 'derived';
    if (EXCHANGE_PREFIX.test(p.name) || VERSION_MARK.test(p.name) || WRAP_WORD.test(p.name)) return 'derived';
    return 'pre';
  }

  // arithmetic
  const round = (x, d) => Math.round(x * 10 ** d) / 10 ** d;
  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
  const sigmoid = (z) => 1 / (1 + Math.exp(-z));
  const dot = (x, b) => x.reduce((s, v, j) => s + v * b[j], 0);
  const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  function quantile(xs, q) {
    const s = xs.slice().sort((a, b) => a - b);
    const at = (s.length - 1) * q, lo = Math.floor(at);
    return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (at - lo);
  }
  /** A seeded generator, so the bootstrap gives the same figures on every run. */
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** Solve A x = b by Gaussian elimination with partial pivoting. */
  function solve(A, b) {
    const n = b.length, M = A.map((row, i) => row.concat([b[i]]));
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      [M[c], M[p]] = [M[p], M[c]];
      for (let r = c + 1; r < n; r++) {
        const f = M[r][c] / M[c][c];
        if (f !== 0) for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
      }
    }
    const x = new Array(n).fill(0);
    for (let r = n - 1; r >= 0; r--) {
      let s = M[r][n];
      for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k];
      x[r] = s / M[r][r];
    }
    return x;
  }

  /** Weighted ridge least squares: minimise Σ w(y − Xβ)² + Σ λ_j β_j². */
  function ridge(X, y, lambda, w) {
    const k = lambda.length, A = Array.from({ length: k }, () => new Array(k).fill(0)), b = new Array(k).fill(0);
    for (let i = 0; i < X.length; i++) {
      const x = X[i], wi = w ? w[i] : 1;
      for (let j = 0; j < k; j++) {
        if (x[j] === 0) continue;
        b[j] += wi * x[j] * y[i];
        for (let l = 0; l < k; l++) A[j][l] += wi * x[j] * x[l];
      }
    }
    for (let j = 0; j < k; j++) A[j][j] += lambda[j] + 1e-9;
    return solve(A, b);
  }

  // the record as numbers

  /** Whole days from listed_at to as_of, or null. */
  function daysTracked(asOf, listedAt) {
    if (!listedAt) return null;
    const d = (Date.parse(asOf + 'T00:00:00Z') - Date.parse(listedAt + 'T00:00:00Z')) / 86400000;
    return Number.isFinite(d) ? Math.max(0, Math.floor(d)) : null;
  }

  /** Where a protocol sits in its run with no token: a label of the record, never a forecast. */
  function runStage(days) {
    if (days === null) return 'Unknown';
    return days < 180 ? 'Early' : days < 540 ? 'Building' : 'Overdue';
  }

  /** The numeric inputs every fit reads, centred so a ridge penalty pulls toward "a typical protocol". */
  function features(p, ctx) {
    const days = daysTracked(ctx.asOf, p.listed_at);
    return {
      size: Math.log(p.tvl_usd) - 18,
      growth: clamp(p.change_7d || 0, -ctx.m.growth_clip, ctx.m.growth_clip) / 100,
      age: Math.log(1 + (days === null ? ctx.medianDays : days)) - 6,
      chains: Math.log(Math.max(1, p.chains.length)),
      category: catOf(p),
    };
  }

  /** A design for a list of terms: numeric terms are one column each, category one per level. */
  function design(train, terms, ctx, ridgeOn) {
    const levels = {};
    if (terms.includes('category')) levels.category = [...new Set(train.map(catOf))].sort();
    const cols = ['1'], lambda = [0];
    for (const t of terms) {
      if (levels[t]) levels[t].forEach((v) => { cols.push(t + ':' + v); lambda.push(ctx.m.ridge[t]); });
      else { cols.push(t); lambda.push(ridgeOn ? ctx.m.ridge.slope : 0); }
    }
    const row = (p) => {
      const f = features(p, ctx), x = [1];
      for (const t of terms) {
        if (levels[t]) levels[t].forEach((v) => x.push(f[t] === v ? 1 : 0));
        else x.push(f[t]);
      }
      return x;
    };
    return { cols, lambda, row };
  }

  // launch value

  /** Fit ln(mcap) on priced tokens; with no size term the TVL slope is held at 1 (a flat multiple). */
  function fitValue(train, terms, ctx) {
    const d = design(train, terms, ctx, false);
    const off = (p) => (terms.includes('size') ? 0 : Math.log(p.tvl_usd));
    const beta = ridge(train.map(d.row), train.map((p) => Math.log(p.mcap_usd) - off(p)), d.lambda);
    return { beta, cols: d.cols, predict: (p) => dot(d.row(p), beta) + off(p) };
  }

  /** Signed held-out misses ln(predicted / actual): leave-one-out over all, and walk-forward. */
  function valueMisses(priced, terms, ctx) {
    const loo = priced.map((p, i) => fitValue(priced.filter((_, j) => j !== i), terms, ctx).predict(p) - Math.log(p.mcap_usd));
    const { train, test } = walkSplit(priced, ctx);
    const fit = fitValue(train, terms, ctx);
    const wf = test.map((p) => fit.predict(p) - Math.log(p.mcap_usd));
    return { loo, wf };
  }

  /** Undated and earliest-listed protocols fit; the latest-listed are held out. */
  function walkSplit(list, ctx) {
    const dated = list.filter((p) => p.listed_at).sort((a, b) => (a.listed_at < b.listed_at ? -1 : a.listed_at > b.listed_at ? 1 : a.slug < b.slug ? -1 : 1));
    const cut = Math.floor(dated.length * ctx.m.walk_split);
    return { train: list.filter((p) => !p.listed_at).concat(dated.slice(0, cut)), test: dated.slice(cut), cutDate: dated[cut].listed_at };
  }

  const typical = (miss) => Math.exp(quantile(miss.map(Math.abs), 0.5)); // the median miss as a multiple

  // token odds

  /** Logistic ridge by Newton steps (IRLS); deterministic. */
  function fitOdds(train, terms, ctx) {
    const d = design(train, terms, ctx, true);
    const X = train.map(d.row), t = train.map((p) => (tokenStatus(p) === 'live' ? 1 : 0));
    let beta = new Array(d.cols.length).fill(0);
    for (let it = 0; it < 20; it++) {
      const eta = X.map((x) => dot(x, beta)), mu = eta.map(sigmoid);
      const w = mu.map((u) => Math.max(u * (1 - u), 1e-6));
      beta = ridge(X, eta.map((e, i) => e + (t[i] - mu[i]) / w[i]), d.lambda, w);
    }
    return { beta, cols: d.cols, predict: (p) => sigmoid(dot(d.row(p), beta)) };
  }

  const brier = (list, prob) => mean(list.map((p) => (prob(p) - (tokenStatus(p) === 'live' ? 1 : 0)) ** 2));

  /** Held-out Brier scores: ten folds (by position in slug order) and walk-forward. */
  function oddsScores(cases, terms, ctx) {
    let sq = 0;
    for (let f = 0; f < ctx.m.folds; f++) {
      const fit = fitOdds(cases.filter((_, i) => i % ctx.m.folds !== f), terms, ctx);
      cases.forEach((p, i) => { if (i % ctx.m.folds === f) sq += (fit.predict(p) - (tokenStatus(p) === 'live' ? 1 : 0)) ** 2; });
    }
    const { train, test } = walkSplit(cases, ctx);
    return { fold: sq / cases.length, wf: brier(test, fitOdds(train, terms, ctx).predict) };
  }

  // the ladders: a term is kept when both blind tests improve

  function termLadder(kind, list, ctx) {
    const score = kind === 'value' ? (terms) => { const m = valueMisses(list, terms, ctx); return { a: typical(m.loo), b: typical(m.wf), m }; }
      : (terms) => { const s = oddsScores(list, terms, ctx); return { a: s.fold, b: s.wf }; };
    let kept = [], best = score(kept);
    const steps = [{ term: kind === 'value' ? 'flat median multiple' : 'base rate of peers', a: best.a, b: best.b, kept: true, base: true }];
    for (const t of ctx.m[kind + '_terms']) {
      const s = score(kept.concat([t]));
      const ok = s.a < best.a && s.b < best.b;
      steps.push({ term: t, a: s.a, b: s.b, kept: ok });
      if (ok) (kept = kept.concat([t])), (best = s);
    }
    return { kept, steps, best };
  }

  /** Bootstrap: refit on resampled tokens; the spread of each numeric coefficient is its s.e. */
  function bootstrap(priced, terms, ctx) {
    const r = rng(20261114), draws = {};
    const numeric = terms.filter((t) => t !== 'category');
    for (let b = 0; b < ctx.m.boot; b++) {
      const sample = priced.map(() => priced[Math.floor(r() * priced.length)]);
      const fit = fitValue(sample, terms, ctx);
      numeric.forEach((t) => (draws[t] = draws[t] || []).push(fit.beta[fit.cols.indexOf(t)]));
    }
    const out = {};
    numeric.forEach((t) => { const m = mean(draws[t]); out[t] = round(Math.sqrt(mean(draws[t].map((v) => (v - m) ** 2))), 3); });
    return out;
  }

  /**
   * Fit both models on the snapshot and test every term held out. Returns the predictors and every
   * figure the page prints about them.
   */
  function calibrate(snapshot, model) {
    const m = model || MODEL;
    const asOf = snapshot.as_of;
    const dated = snapshot.protocols.map((p) => daysTracked(asOf, p.listed_at)).filter((d) => d !== null);
    const ctx = { m, asOf, medianDays: quantile(dated, 0.5) };
    const priced = snapshot.protocols.filter((p) => p.mcap_usd > 0 && p.tvl_usd > 0 && tokenStatus(p) === 'live' && !DERIVED_CATEGORIES.includes(p.category));
    const cases = snapshot.protocols.filter((p) => tokenStatus(p) !== 'derived');

    const vl = termLadder('value', priced, ctx);
    const value = fitValue(priced, vl.kept, ctx);
    const miss = vl.best.m;
    // The range: held-out quantiles of the signed miss, so a P25–P75 range should hold half the tokens.
    const q = (p) => quantile(miss.loo, p);
    const range = { p25: -q(0.75), p75: -q(0.25), p10: -q(0.9), p90: -q(0.1) };
    const inside = (xs, lo, hi) => round(xs.filter((e) => -e >= lo && -e <= hi).length / xs.length, 3);
    const honesty = {
      within3: [inside(miss.loo, -Math.log(3), Math.log(3)), inside(miss.wf, -Math.log(3), Math.log(3))],
      p25_75: [inside(miss.loo, range.p25, range.p75), inside(miss.wf, range.p25, range.p75)],
      p10_90: [inside(miss.loo, range.p10, range.p90), inside(miss.wf, range.p10, range.p90)],
    };

    const ol = termLadder('odds', cases, ctx);
    const odds = fitOdds(cases, ol.kept, ctx);
    const live = cases.filter((p) => tokenStatus(p) === 'live').length;
    const bands = [[0, 180], [180, 365], [365, 730], [730, 1095], [1095, 99999]].map(([lo, hi]) => {
      const inBand = cases.filter((p) => { const d = daysTracked(asOf, p.listed_at); return d !== null && d >= lo && d < hi; });
      return { lo, hi, n: inBand.length, share: round(inBand.filter((p) => tokenStatus(p) === 'live').length / inBand.length, 3) };
    });

    const peers = {};
    priced.forEach((p) => (peers[catOf(p)] = peers[catOf(p)] || []).push({ name: p.name, ratio: round(p.mcap_usd / p.tvl_usd, 3) }));
    Object.values(peers).forEach((l) => l.sort((a, b) => b.ratio - a.ratio).splice(4));
    const coef = (fit) => Object.fromEntries(fit.cols.map((c, i) => [c, round(fit.beta[i], 3)]));
    const r3 = (s) => s.map((x) => Object.assign({}, x, { a: round(x.a, 3), b: round(x.b, 3) }));

    return {
      ctx,
      value: { predict: value.predict, coef: coef(value), se: bootstrap(priced, vl.kept, ctx), kept: vl.kept, ladder: r3(vl.steps), n: priced.length, range, honesty, scatter: priced.map((p) => [round(Math.log10(p.tvl_usd), 3), round(Math.log10(p.mcap_usd), 3)]) },
      odds: { predict: odds.predict, coef: coef(odds), kept: ol.kept, ladder: r3(ol.steps), n: cases.length, live, base: round(live / cases.length, 3), bands, cut: walkSplit(cases, ctx).cutDate },
      peers,
    };
  }

  /** One protocol's implied value and every figure behind it. */
  function score(p, cal) {
    const days = daysTracked(cal.ctx.asOf, p.listed_at);
    const lnLaunch = cal.value.predict(p);
    const odds = cal.odds.predict(p);
    const implied = Math.max(1, Math.round(Math.exp(lnLaunch) * odds));
    return {
      launch: Math.round(Math.exp(lnLaunch)), odds: round(odds, 4), multiple: round(Math.exp(lnLaunch) / p.tvl_usd, 4),
      days, stage: runStage(days), implied,
      low: Math.max(1, Math.round(implied * Math.exp(cal.value.range.p25))), high: Math.max(implied, Math.round(implied * Math.exp(cal.value.range.p75))),
    };
  }

  /** The ranked board: every pre-token protocol and every watchlist slug, strongest first, ranks 1..n. */
  function rank(snapshot, model) {
    const m = model || MODEL;
    const cal = calibrate(snapshot, m);
    const watch = new Set(snapshot.watchlist);
    const rows = snapshot.protocols
      .filter((p) => watch.has(p.slug) || tokenStatus(p) === 'pre')
      .map((p) => {
        // Above the floor, pre-token and still off the watchlist: DefiLlama lists a parent protocol for it.
        const tier = watch.has(p.slug) ? 'watchlist' : p.tvl_usd >= snapshot.floor_usd ? 'parent-listed' : 'early';
        return Object.assign({ slug: p.slug, name: p.name, category: p.category, chains: p.chains, tvl_usd: p.tvl_usd, change_7d: p.change_7d, listed_at: p.listed_at, tier }, score(p, cal));
      })
      .sort((a, b) => b.implied - a.implied || (a.slug < b.slug ? -1 : 1));
    // Rank range: where the row would sit if its value were at the ends of its P25–P75 range.
    const vals = rows.map((r) => r.implied);
    rows.forEach((r, i) => {
      r.rank = i + 1;
      r.rank_best = 1 + vals.filter((v, j) => j !== i && v > r.high).length;
      r.rank_worst = 1 + vals.filter((v, j) => j !== i && v > r.low).length;
    });
    return { calibration: cal, rows };
  }

  return { MODEL, DERIVED_CATEGORIES, tokenStatus, calibrate, score, rank, daysTracked, runStage };
});
