// The board: the shared model's ranking turned into board.json rows, and the gate's rules checked
// before anything is written.
import { createRequire } from 'node:module';
import type { Snapshot } from './snapshot.ts';

const require = createRequire(import.meta.url);
// The page runs these same two files, so the board and the dashboard cannot disagree.
const RadarModel = require('../dashboard/core/model.js');
const RadarFarm = require('../dashboard/core/farm.js');

export interface BoardRow {
  rank: number;
  rank_range: [number, number];
  slug: string;
  name: string;
  implied_value_usd: number;
  implied_p25_usd: number;
  implied_p75_usd: number;
  launch_value_usd: number;
  token_odds: number;
  tier: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  days_tracked_no_token: number | null;
  stage: string;
  farm: { verdict: string; chain: string; deposit_usd: number; hold_days: number; fees_usd: number; hours: number; drop_usd: number; net_usd: number; net_per_hour_usd: number; breakeven_deposit_usd: number | null };
  farm_steps: string[];
}

export function buildBoard(snapshot: Snapshot) {
  const { calibration: cal, rows } = RadarModel.rank(snapshot);
  const board: BoardRow[] = rows.map((r: any) => {
    const p = RadarFarm.plan(r);
    return {
      rank: r.rank,
      rank_range: [r.rank_best, r.rank_worst],
      slug: r.slug,
      name: r.name,
      implied_value_usd: r.implied,
      implied_p25_usd: r.low,
      implied_p75_usd: r.high,
      launch_value_usd: r.launch,
      token_odds: r.odds,
      tier: r.tier,
      category: r.category,
      chains: r.chains,
      tvl_usd: r.tvl_usd,
      change_7d: r.change_7d,
      days_tracked_no_token: r.days,
      stage: r.stage,
      farm: { verdict: p.verdict, chain: p.chain, deposit_usd: p.deposit, hold_days: p.hold_days, fees_usd: p.fees, hours: p.hours, drop_usd: p.drop, net_usd: p.net, net_per_hour_usd: p.per_hour, breakeven_deposit_usd: p.breakeven },
      farm_steps: p.steps.map(RadarFarm.stepText),
    };
  });
  // The fitted models' figures, without the predictor functions and the scatter the page draws.
  const calibration = {
    value: { coef: cal.value.coef, se: cal.value.se, kept: cal.value.kept, ladder: cal.value.ladder, n: cal.value.n, range: cal.value.range, honesty: cal.value.honesty },
    odds: { coef: cal.odds.coef, kept: cal.odds.kept, ladder: cal.odds.ladder, n: cal.odds.n, base: cal.odds.base, bands: cal.odds.bands, walk_forward_cut: cal.odds.cut },
  };
  return { board, calibration, model: RadarModel.MODEL };
}

/** The first reason the gate would refuse this board, or null. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  if (board.length < 100 || board.length > 4000) return `${board.length} rows, the gate takes 100 to 4000`;
  const known = new Set(snapshot.protocols.map((p) => p.slug));
  const seen = new Set<string>();
  for (const [i, r] of board.entries()) {
    if (!known.has(r.slug) || seen.has(r.slug)) return `row ${i + 1}: slug ${r.slug} is unknown or repeated`;
    seen.add(r.slug);
    if (r.rank !== i + 1) return `row ${i + 1} carries rank ${r.rank}`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd < 1 || r.implied_value_usd > 1e14) return `${r.slug}: implied value ${r.implied_value_usd}`;
    if (i > 0 && r.implied_value_usd > board[i - 1]!.implied_value_usd) return `${r.slug} outranks the row above it`;
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `${r.slug}: ${r.farm_steps.length} farm steps`;
    for (const s of r.farm_steps) if (s.trim().length < 20 || s.trim().length > 600) return `${r.slug}: a farm step of ${s.trim().length} characters`;
  }
  const missing = snapshot.watchlist.filter((s) => !seen.has(s));
  if (missing.length > 0) return `watchlist slugs missing: ${missing.join(', ')}`;
  if (board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) return 'every row has the same implied value';
  return null;
}
