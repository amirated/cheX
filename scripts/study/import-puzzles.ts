/**
 * Import a rating-balanced sample of Lichess puzzles (CC0) by theme into
 * public/study-data/middlegames.json and endgames.json.
 *
 * The full database is a multi-GB CSV compressed with zstd. This streams it and stops as soon
 * as every theme has its quota, so it usually reads only the first part of the file.
 *
 *   npm run study:puzzles                                  # stream from database.lichess.org
 *   npm run study:puzzles -- --file lichess_db_puzzle.csv.zst   # or a local .csv / .csv.zst
 *   npm run study:puzzles -- --per-theme 300 --themes middlegame,endgame,rookEndgame,pawnEndgame
 *
 * Needs Node 22.15+ (built-in zstd) or the `zstd` command on PATH.
 */
import { spawn } from 'node:child_process';
import { createReadStream } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { createInterface } from 'node:readline';
import * as zlib from 'node:zlib';
import { DEFAULT_PICK, PuzzlePicker, collection, parsePuzzleCsvLine } from './lib';

const URL = 'https://database.lichess.org/lichess_db_puzzle.csv.zst';

const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};

/** A readable stream of CSV text, decompressing zstd with Node's zlib or the zstd CLI. */
function decompress(input: Readable, zst: boolean): { stream: Readable; stop: () => void } {
  if (!zst) return { stream: input, stop: () => input.destroy() };
  const z = (zlib as unknown as { createZstdDecompress?: () => NodeJS.ReadWriteStream }).createZstdDecompress;
  if (z) {
    const d = z() as unknown as Readable & NodeJS.WritableStream;
    input.pipe(d);
    return { stream: d, stop: () => (input.destroy(), d.destroy()) };
  }
  const child = spawn('zstd', ['-dc'], { stdio: ['pipe', 'pipe', 'inherit'] });
  child.on('error', () => {
    console.error('Need Node 22.15+ or the `zstd` command (brew install zstd / apt install zstd).');
    process.exit(1);
  });
  input.pipe(child.stdin).on('error', () => {});
  return { stream: child.stdout, stop: () => (input.destroy(), child.kill()) };
}

async function open(): Promise<{ input: Readable; zst: boolean; label: string }> {
  const file = arg('file');
  if (file) return { input: createReadStream(file), zst: file.endsWith('.zst'), label: file };
  const res = await fetch(URL);
  if (!res.ok || !res.body) throw new Error(`${URL}: HTTP ${res.status}`);
  return { input: Readable.fromWeb(res.body as import('node:stream/web').ReadableStream), zst: true, label: URL };
}

async function save(picker: PuzzlePicker, label: string) {
  const lines = [...picker.picked.values()].sort((a, b) => (a.rating ?? 0) - (b.rating ?? 0));
  const provenance = `Lichess puzzle database (${label}); ${picker.seen} rows read; per theme ${picker.opt.perTheme}, rating-balanced; popularity ≥ ${picker.opt.minPopularity}, plays ≥ ${picker.opt.minPlays}, rating deviation ≤ ${picker.opt.maxRatingDeviation}; themes ${picker.opt.themes.join(', ')}`;
  await mkdir('public/study-data', { recursive: true });
  for (const [category, file] of [
    ['middlegame', 'public/study-data/middlegames.json'],
    ['endgame', 'public/study-data/endgames.json'],
  ] as const) {
    const chosen = lines.filter((l) => l.category === category);
    await writeFile(file, JSON.stringify(collection(category, chosen, provenance)));
    console.log(`wrote ${file}: ${chosen.length} puzzles`);
  }
  console.log('per theme:', picker.progress(), picker.full() ? '' : '(stopped before every theme was full)');
}

async function main() {
  const picker = new PuzzlePicker({
    ...DEFAULT_PICK,
    themes: arg('themes')?.split(',') ?? DEFAULT_PICK.themes,
    perTheme: Number(arg('per-theme') ?? DEFAULT_PICK.perTheme),
  });
  const { input, zst, label } = await open();
  const { stream, stop } = decompress(input, zst);
  const rl = createInterface({ input: stream, crlfDelay: Infinity });
  console.log(`reading ${label}`);
  // Ctrl+C: stop reading and save what has been picked so far.
  let interrupted = false;
  process.once('SIGINT', () => {
    interrupted = true;
    console.log('\nstopping early, saving what was picked so far…');
    rl.close();
  });
  for await (const line of rl) {
    const p = parsePuzzleCsvLine(line);
    if (p) picker.offer(p);
    if (picker.seen % 100_000 === 0 && picker.seen) {
      console.log(`  ${picker.seen.toLocaleString()} read`, picker.progress());
      const missing = Object.entries(picker.progress()).filter(([, n]) => n === 0).map(([t]) => t);
      if (picker.seen === 1_000_000 && missing.length)
        console.warn(`  no puzzles yet for: ${missing.join(', ')}. Check the spelling against https://lichess.org/training/themes (Ctrl+C saves what's picked so far).`);
    }
    if (picker.full() || interrupted) break;
  }
  rl.close();
  stop();
  await save(picker, label);
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
