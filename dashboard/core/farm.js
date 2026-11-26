// farm.js: a costed farm plan per protocol from its record and implied value; main.ts and the page share it.
//
//   deposit   = $10,000 by default (the page can change it), on the cheapest chain of the protocol's top three
//   your cut  = deposit × hold days ÷ (TVL × days counted + deposit × hold days)   (pro rata dollar-days)
//   drop      = implied value × farmers' share × your cut
//   net       = drop − gas and bridge fees;  verdict FARM at ≥ $10 an hour of work, MARGINAL above $0, else SKIP
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RadarFarm = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Typical cost of one transaction, in dollars; a chain not listed is costed as a cheap L2.
  const GAS = { Ethereum: 4, Bitcoin: 2.5, Tron: 1.5, Binance: 0.15, Avalanche: 0.1, Solana: 0.01, Sui: 0.01, Algorand: 0.01, Stellar: 0.01, Ripple: 0.01 };
  const L2_GAS = 0.05;
  const BRIDGE_FEE = 1.5;
  const HOLD_DAYS = { Early: 120, Building: 90, Overdue: 60, Unknown: 90 };
  const RULES = { deposit: 10000, counted_max_days: 365, farm_per_hour: 10 };
  const gasOf = (chain) => (chain in GAS ? GAS[chain] : L2_GAS);

  /** The cheapest chain among the protocol's first three, so the plan spends the least on gas. */
  function farmChain(p) {
    const top = p.chains.slice(0, 3);
    if (top.length === 0) return { chain: 'its main chain', gas: L2_GAS };
    const chain = top.reduce((best, c) => (gasOf(c) < gasOf(best) ? c : best), top[0]);
    return { chain, gas: gasOf(chain) };
  }

  /** The category's main move and its follow-up, each with its own time. */
  function playbook(cat, name, usd, chain) {
    const c = (cat || '').toLowerCase();
    if (/curator|allocator/.test(c)) return [ 'Vault deposit',
      [`Deposit ${usd} of USDC into ${name}'s largest stablecoin vault on ${chain}; pick the deepest vault, not the top APY.`, '20 min'],
      [`Move a fifth of it into a second ${name} vault (ETH, or another chain) so the wallet shows breadth.`, '15 min']];
    if (/lend|credit/.test(c)) return [ 'Supply + borrow',
      [`Supply ${usd} of USDC to ${name} on ${chain} as collateral.`, '15 min'],
      [`Borrow 30% of it in another stablecoin and keep the health factor above 2; borrowers often earn more points.`, '10 min']];
    if (/dex/.test(c)) return [ 'LP + weekly swaps',
      [`Add ${usd} of liquidity to ${name}'s deepest native/USDC or ETH/USDC pool on ${chain}, in a wide range.`, '20 min'],
      [`Make two or three $50–$100 swaps a week through ${name}`, '10 min a week']];
    if (/basis|yield|stablecoin|cedefi|wrapper|dual-token|farm|index|liquidity/.test(c)) return [ 'Mint yield token',
      [`Mint or deposit ${usd} into ${name}'s yield-bearing token on ${chain} from USDC and keep the receipt token.`, '15 min'],
      [`If ${name}'s token is taken as collateral on a lending market, post half of it there; points often count twice.`, '15 min']];
    if (/rwa/.test(c)) return [ 'KYC + subscribe',
      [`Pass ${name}'s onboarding (KYC, usually), then subscribe ${usd} to its main tokenised product on ${chain}.`, '1–3 days KYC, 20 min'],
      [`Keep the tokens in your own wallet, not the issuer's custody.`, '5 min']];
    if (/deriv|perp|option/.test(c)) return [ 'Margin + hedged volume',
      [`Deposit ${usd} of USDC as margin on ${name} on ${chain}.`, '10 min'],
      [`Trade about 5× the margin a week in hedged pairs (long and short), at about 0.05% in fees.`, '15 min a week']];
    if (/prediction/.test(c)) return [ 'Market positions',
      [`Fund ${name} with ${usd} of USDC on ${chain}.`, '10 min'],
      [`Hold 4–6 positions on the most liquid markets with limit orders that add liquidity.`, '20 min a week']];
    if (/cdp/.test(c)) return [ 'Mint stablecoin',
      [`Deposit ${usd} of collateral into ${name} on ${chain} and mint its stablecoin at no more than 40% of the collateral's value.`, '20 min'],
      [`Put the minted stablecoin into ${name}'s own savings or stability pool, if it has one.`, '10 min']];
    if (/insurance/.test(c)) return [ 'Underwrite cover',
      [`Deposit ${usd} into ${name}'s underwriting or cover pool on ${chain}; read the claim terms first.`, '20 min'],
      [`Buy one small cover policy as well.`, '10 min']];
    if (/stak|chain|payment|restak|btc|bitcoin/.test(c)) return [ 'Stake or delegate',
      [`Stake or delegate ${usd} of the native asset through ${name} on ${chain}, or open a channel on a payment network.`, '20 min'],
      [`Use the network for one real transfer or payment each week`, '5 min a week']];
    return [ 'Deposit + 2nd feature',
      [`Deposit ${usd} of USDC into ${name}'s main product on ${chain} and keep the position open.`, '15 min'],
      [`Use a second feature of ${name} (a swap, a vote or a referral).`, '10 min']];
  }

  const money = (x) => (x < 0 ? '−' : '') + '$' + (Math.abs(x) >= 100 ? Math.round(Math.abs(x)).toLocaleString('en-US') : Math.abs(x).toFixed(2));
  const big = (x) => (x >= 1e9 ? '$' + (x / 1e9).toFixed(2) + 'B' : x >= 1e6 ? '$' + (x / 1e6).toFixed(1) + 'M' : '$' + Math.round(x / 1e3) + 'K');

  /**
   * The plan for one scored row (snapshot fields plus model.score's implied, low, high, stage, days).
   * `opts` lets the page change the farmers' share and the deposit; board.json uses the defaults.
   */
  function plan(row, opts) {
    const o = Object.assign({ farmer_share: 0.05, deposit: null }, opts || {});
    const { chain, gas } = farmChain(row);
    const dep = o.deposit || RULES.deposit;
    const hold = HOLD_DAYS[row.stage] || 90;
    const weeks = Math.ceil(hold / 7);
    const counted = row.tvl_usd * (Math.min(row.days === null ? RULES.counted_max_days : row.days, RULES.counted_max_days) + hold);
    const cut = (dep * hold) / (counted + dep * hold);
    const drop = row.implied * o.farmer_share * cut;
    const bridge = chain === 'Ethereum' ? 0 : BRIDGE_FEE;
    const txs = 1 + 2 + 2 + weeks + 2 + 1;
    const fees = bridge + gas * txs;
    const minutes = 15 + 20 + 15 + 10 * weeks + 10 + 15;
    const hours = minutes / 60;
    const net = drop - fees;
    const perHour = net / hours;
    const verdict = net <= 0 ? 'SKIP' : perHour >= RULES.farm_per_hour ? 'FARM' : 'MARGINAL';
    // The deposit at which the expected drop pays the fees, on the same hold.
    const pool = row.implied * o.farmer_share;
    const breakeven = pool > fees ? (fees * counted) / ((pool - fees) * hold) : null;
    const [label, main, follow] = playbook(row.category, row.name, money(dep), chain);
    const steps = [
      { when: 'Day 0', text: `Fund a fresh wallet used only for farming and move ${money(dep)} of USDC to ${chain}.`, cost: `${money(bridge + gas)} bridge fee and gas`, time: '15 min' },
      { when: 'Day 0', text: main[0], cost: `${money(dep)} deposit, ${money(gas * 2)} gas`, time: main[1] },
      { when: 'Day 1', text: follow[0], cost: `${money(gas * 2)} gas`, time: follow[1] },
      { when: `Weekly ×${weeks}`, text: `Touch the position once a week (top up, claim, rebalance) and log ${row.name}'s TVL against today's ${big(row.tvl_usd)}.`, cost: `${money(gas * weeks)} gas in all`, time: `10 min a week` },
      { when: 'Any day', text: `Exit if ${row.name}'s TVL falls below ${big(row.tvl_usd * 0.7)} (30% under today) or withdrawals pause: no points program is worth the principal.`, cost: `${money(gas * 2)} gas`, time: '10 min' },
      { when: `Day ${hold}`, text: `Withdraw or roll. Expected drop ${money(drop)}: ${(o.farmer_share * 100).toFixed(0)}% of a ${big(row.implied)} implied value, times your ${(cut * 100).toPrecision(2)}% of counted dollar-days; net of fees ${money(net)}, ${verdict}.`, cost: `${money(fees)} fees in all; ${breakeven === null ? 'no deposit breaks even' : 'break-even deposit ' + money(breakeven)}`, time: `${hold} days held, ${hours.toFixed(1)} h of work` },
      { when: 'After launch', text: `If a token launches, claim only from the link on ${row.name}'s own site. Sell half at once if it trades above the range top of ${big(row.high)}; hold if it trades under ${big(row.low)}.`, cost: `${money(gas)} gas to claim; never pay a claimer`, time: '15 min' },
    ];
    return { chain, deposit: dep, hold_days: hold, fees: Math.round(fees * 100) / 100, hours: Math.round(hours * 10) / 10, drop: Math.round(drop * 100) / 100, net: Math.round(net * 100) / 100, per_hour: Math.round(perHour * 100) / 100, verdict, label, breakeven: breakeven === null ? null : Math.round(breakeven), cut, steps };
  }

  /** A step as one board.json string, inside the gate's 20 to 600 characters. */
  function stepText(s) {
    const t = `${s.when}: ${s.text} Cost: ${s.cost}. Time: ${s.time}.`;
    return t.length > 600 ? t.slice(0, 597) + '...' : t;
  }

  return { plan, stepText, farmChain, GAS, RULES, HOLD_DAYS };
});
