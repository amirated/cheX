/**
 * Import named opening lines from lichess-org/chess-openings (CC0) into
 * public/study-data/openings.json.
 *
 *   npm run study:openings                 # downloads a.tsv … e.tsv from GitHub
 *   npm run study:openings -- --dir ./tsv  # or reads local copies
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { collection, parseOpeningsTsv } from './lib';
import type { StudyLine } from '../../src/study/schema';

const RAW = 'https://raw.githubusercontent.com/lichess-org/chess-openings/master';
const FILES = ['a.tsv', 'b.tsv', 'c.tsv', 'd.tsv', 'e.tsv'];
const OUT = 'public/study-data/openings.json';

const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};

async function main() {
  const dir = arg('dir');
  const seen = new Set<string>();
  const lines: StudyLine[] = [];
  for (const file of FILES) {
    const text = dir
      ? await readFile(join(dir, file), 'utf8')
      : await fetch(`${RAW}/${file}`).then((r) => {
          if (!r.ok) throw new Error(`${file}: HTTP ${r.status}`);
          return r.text();
        });
    const { lines: got, skipped } = parseOpeningsTsv(text, file, seen);
    lines.push(...got);
    console.log(`${file}: ${got.length} lines${skipped.length ? `, ${skipped.length} skipped` : ''}`);
    for (const s of skipped.slice(0, 3)) console.warn(`  skipped: ${s}`);
  }
  await mkdir('public/study-data', { recursive: true });
  const out = collection('opening', lines, `lichess-org/chess-openings ${FILES.join(' ')} (${dir ? 'local' : RAW})`);
  await writeFile(OUT, JSON.stringify(out));
  console.log(`wrote ${OUT}: ${lines.length} openings`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
