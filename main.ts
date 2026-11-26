// Launch Radar: reads the sealed DefiLlama snapshot, ranks every pre-token protocol by implied value,
// and writes board.json, the dashboard with its data, the screenshots and the dossier to /output.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
import { existsSync, readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseSnapshot } from './lib/snapshot.ts';
import { buildBoard, boardIssue } from './lib/board.ts';
import { copyTree, dataScript } from './lib/output.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));

function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  return at >= 0 && at + 1 < process.argv.length ? process.argv[at + 1]! : fallback;
}

const inputArg = arg('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) {
  process.stderr.write(`launch radar: no snapshot at ${inputFile}\n`);
  process.exit(2);
}
const out = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));
const { board, calibration, model } = buildBoard(snapshot);
const issue = boardIssue(board, snapshot);
if (issue !== null) {
  process.stderr.write(`launch radar: the gate would refuse this board: ${issue}\n`);
  process.exit(1);
}

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'board.json'), `${JSON.stringify({ as_of: snapshot.as_of, model, calibration, rows: board })}\n`);
writeFileSync(join(out, 'data.js'), dataScript(snapshot, Object.fromEntries(board.map((r) => [r.slug, [r.rank, r.implied_value_usd] as [number, number]]))));

// A fresh copy each run, so a file the repository no longer has never reaches the dossier.
rmSync(join(out, 'dashboard'), { recursive: true, force: true });
rmSync(join(out, 'screenshots'), { recursive: true, force: true });
const pages = copyTree(join(here, 'dashboard'), join(out, 'dashboard'));
const shots = copyTree(join(here, 'screenshots'), join(out, 'screenshots'));
if (shots.length < 3) {
  process.stderr.write(`launch radar: screenshots/ holds ${shots.length} images, the gate wants 3 or 4\n`);
  process.exit(1);
}

// Last: the scorer rebuilds the dossier from this /output and compares bytes.
writeFileSync(join(out, 'dossier.json'), buildDossier(out, { text_max_bytes: 65_536, screenshots: { max: 4, max_bytes: 524_288 }, dashboard: { max_files: 400, max_bytes: 4_194_304 } }));

const watch = board.filter((r) => r.tier === 'watchlist').length;
const verdicts = ['FARM', 'MARGINAL', 'SKIP'].map((v) => `${board.filter((r) => r.farm.verdict === v).length} ${v}`).join(', ');
const ladder = calibration.value.ladder;
process.stdout.write(
  `launch radar: ${board.length} pre-token rows (${watch}/${snapshot.watchlist.length} watchlist); value terms kept ${calibration.value.kept.join('+')} ` +
    `(leave-one-out miss x${ladder[0].a} flat -> x${Math.min(...ladder.filter((s: any) => s.kept).map((s: any) => s.a))}), odds terms ${calibration.odds.kept.join('+')}; ${verdicts}\n` +
    `launch radar: rank 1 ${board[0]!.name} at $${board[0]!.implied_value_usd.toLocaleString('en-US')}; wrote ${pages.length} page files and ${shots.length} screenshots to ${out}\n`,
);
