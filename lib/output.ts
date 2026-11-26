// Writing /output: the page's data script, and copies of dashboard/ and screenshots/.
import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { Snapshot } from './snapshot.ts';

/** Copy a tree of regular files, skipping dot-names; returns the relative paths copied. */
export function copyTree(from: string, to: string, prefix = ''): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const copied: string[] = [];
  for (const name of readdirSync(from).sort()) {
    if (name.startsWith('.')) continue;
    const src = join(from, name);
    const st = statSync(src);
    if (st.isDirectory()) copied.push(...copyTree(src, join(to, name), `${prefix}${name}/`));
    else if (st.isFile()) {
      copyFileSync(src, join(to, name));
      copied.push(prefix + name);
    }
  }
  return copied;
}

/**
 * data.js, written beside dashboard/: the snapshot's own protocols (the page re-fits the model on them)
 * and board.json's rank and implied value per slug, so the page can prove its numbers are the board's.
 */
export function dataScript(snapshot: Snapshot, board: Record<string, [number, number]>): string {
  const protocols = snapshot.protocols.map((p) => [p.slug, p.name, p.category, p.chains, p.tvl_usd, p.change_7d, p.mcap_usd, p.listed_at, p.gecko_id, p.symbol]);
  const meta = { as_of: snapshot.as_of, source: snapshot.source, floor_usd: snapshot.floor_usd, watchlist: snapshot.watchlist };
  return `window.RADAR_DATA=${JSON.stringify({ meta, fields: ['slug', 'name', 'category', 'chains', 'tvl_usd', 'change_7d', 'mcap_usd', 'listed_at', 'gecko_id', 'symbol'], protocols, board })};\n`;
}
