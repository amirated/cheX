import { Chess } from 'chess.js';
import {
  STANDARD_START_FEN,
  STUDY_SCHEMA_VERSION,
  type MoveRole,
  type StudyCategory,
  type StudyCollection,
  type StudyLine,
  type StudyMove,
} from '../../src/study/schema';

/** Pure conversion helpers shared by the importers (and unit-tested in tests/study.test.ts). */

export function slug(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/** Play SAN moves from a FEN; returns null if any move is illegal. */
export function playSan(startFen: string, sans: string[], role: MoveRole): StudyMove[] | null {
  const chess = new Chess(startFen);
  const out: StudyMove[] = [];
  for (const san of sans) {
    let m;
    try {
      m = chess.move(san);
    } catch {
      return null;
    }
    out.push({ ply: out.length + 1, uci: m.from + m.to + (m.promotion ?? ''), san: m.san, fen: chess.fen(), role });
  }
  return out;
}

/** Play UCI moves from a FEN; `roleOf(i)` labels each move. Returns null if any move is illegal. */
export function playUci(startFen: string, ucis: string[], roleOf: (i: number) => MoveRole): StudyMove[] | null {
  const chess = new Chess(startFen);
  const out: StudyMove[] = [];
  for (const [i, uci] of ucis.entries()) {
    let m;
    try {
      m = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    } catch {
      return null;
    }
    out.push({ ply: i + 1, uci: m.from + m.to + (m.promotion ?? ''), san: m.san, fen: chess.fen(), role: roleOf(i) });
  }
  return out;
}

// ───────────────────────────── openings ─────────────────────────────

/** "1. e4 c5 2. Nf3" → ["e4", "c5", "Nf3"] */
export function pgnToSans(pgn: string): string[] {
  return pgn
    .replace(/\{[^}]*\}/g, ' ')
    .split(/\s+/)
    .filter((t) => t && !/^\d+\.+$/.test(t) && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(t))
    .map((t) => t.replace(/^\d+\.+/, ''));
}

/**
 * Parse one lichess-org/chess-openings TSV file (columns: eco, name, pgn).
 * `seen` keeps ids unique across files.
 */
export function parseOpeningsTsv(tsv: string, file: string, seen = new Set<string>()): { lines: StudyLine[]; skipped: string[] } {
  const rows = tsv.split(/\r?\n/).filter(Boolean);
  const header = rows.shift()?.split('\t') ?? [];
  const col = (n: string) => header.indexOf(n);
  const [ie, in_, ip] = [col('eco'), col('name'), col('pgn')];
  if (ie < 0 || in_ < 0 || ip < 0) throw new Error(`${file}: expected columns eco, name, pgn; got ${header.join(', ')}`);

  const lines: StudyLine[] = [];
  const skipped: string[] = [];
  for (const row of rows) {
    const cells = row.split('\t');
    const [eco, name, pgn] = [cells[ie], cells[in_], cells[ip]];
    const moves = playSan(STANDARD_START_FEN, pgnToSans(pgn), 'theory');
    if (!eco || !name || !moves?.length) {
      skipped.push(row);
      continue;
    }
    const [family, ...rest] = name.split(':');
    let id = `opening:${eco}:${slug(name)}`;
    for (let n = 2; seen.has(id); n++) id = `opening:${eco}:${slug(name)}-${n}`;
    seen.add(id);
    lines.push({
      id,
      category: 'opening',
      name,
      family: family.trim(),
      ...(rest.length ? { variation: rest.join(':').trim() } : {}),
      eco,
      themes: [],
      startFen: STANDARD_START_FEN,
      // Show it from the side whose opening it is: defences and countergambits are Black's.
      orientation: /defen[cs]e|countergambit/i.test(family) ? 'black' : 'white',
      moves,
      source: {
        id: 'lichess-openings',
        ref: `${eco} ${name}`,
        url: `https://github.com/lichess-org/chess-openings/blob/master/${file}`,
        license: 'CC0-1.0',
      },
    });
  }
  return { lines, skipped };
}

// ───────────────────────────── puzzles ─────────────────────────────

export const PUZZLE_COLUMNS = ['PuzzleId', 'FEN', 'Moves', 'Rating', 'RatingDeviation', 'Popularity', 'NbPlays', 'Themes', 'GameUrl', 'OpeningTags'];

export interface PuzzleRow {
  id: string;
  fen: string;
  moves: string[];
  rating: number;
  ratingDeviation: number;
  popularity: number;
  plays: number;
  themes: string[];
  gameUrl: string;
}

/** One CSV line of lichess_db_puzzle.csv (no field contains a comma). */
export function parsePuzzleCsvLine(line: string): PuzzleRow | null {
  const c = line.split(',');
  if (c.length < 9 || c[0] === 'PuzzleId') return null;
  return {
    id: c[0],
    fen: c[1],
    moves: c[2].split(' ').filter(Boolean),
    rating: Number(c[3]),
    ratingDeviation: Number(c[4]),
    popularity: Number(c[5]),
    plays: Number(c[6]),
    themes: c[7].split(' ').filter(Boolean),
    gameUrl: c[8],
  };
}

const ENDGAME_THEME = /^(endgame|[a-z]+Endgame)$/;

export function puzzleCategory(themes: string[]): StudyCategory {
  return themes.some((t) => ENDGAME_THEME.test(t)) ? 'endgame' : 'middlegame';
}

const THEME_LABEL: Record<string, string> = {
  middlegame: 'Middlegame',
  endgame: 'Endgame',
  rookEndgame: 'Rook endgame',
  pawnEndgame: 'Pawn endgame',
  queenEndgame: 'Queen endgame',
  bishopEndgame: 'Bishop endgame',
  knightEndgame: 'Knight endgame',
  queenRookEndgame: 'Queen and rook endgame',
  fianchetto: 'Fianchetto',
};

/** "rookEndgame" → "Rook endgame" (falls back to splitting camelCase). */
export function themeLabel(theme: string): string {
  return THEME_LABEL[theme] ?? theme.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()).replace(/ (\w)/g, (_, c: string) => ' ' + c.toLowerCase());
}

/**
 * A puzzle's FEN is the position *before* the opponent's move; Moves[0] is that move
 * (the setup), then the solution alternates with the opponent's replies.
 */
export function puzzleToLine(p: PuzzleRow, wanted: string[]): StudyLine | null {
  const moves = playUci(p.fen, p.moves, (i) => (i === 0 ? 'setup' : i % 2 === 1 ? 'solution' : 'reply'));
  if (!moves || moves.length < 2) return null;
  const mover: 'white' | 'black' = p.fen.split(' ')[1] === 'w' ? 'black' : 'white'; // solver = side to move after the setup
  const primary = wanted.find((t) => p.themes.includes(t) && t !== 'middlegame' && t !== 'endgame') ?? wanted.find((t) => p.themes.includes(t)) ?? p.themes[0];
  return {
    id: `puzzle:${p.id}`,
    category: puzzleCategory(p.themes),
    name: themeLabel(primary),
    themes: p.themes,
    rating: p.rating,
    startFen: p.fen,
    orientation: mover,
    moves,
    source: { id: 'lichess-puzzles', ref: p.id, url: `https://lichess.org/training/${p.id}`, license: 'CC0-1.0' },
  };
}

export interface PickOptions {
  themes: string[];
  perTheme: number;
  minPopularity: number;
  minPlays: number;
  maxRatingDeviation: number;
  /** Rating band edges; each band gets an equal share of a theme's quota. */
  bands: number[];
}

export const DEFAULT_PICK: PickOptions = {
  // Lichess puzzle themes (https://lichess.org/training/themes). There is no fianchetto
  // theme: fianchetto lines are in the openings ("… Fianchetto Variation").
  themes: ['middlegame', 'endgame', 'rookEndgame', 'pawnEndgame'],
  perTheme: 300,
  minPopularity: 80,
  minPlays: 300,
  maxRatingDeviation: 90,
  bands: [0, 1000, 1400, 1800, 2200, 9999],
};

/**
 * Keeps a rating-balanced sample per theme while the CSV streams past, so the import can
 * stop as soon as every theme is full instead of reading the whole multi-GB file.
 */
export class PuzzlePicker {
  private counts = new Map<string, number[]>();
  readonly picked = new Map<string, StudyLine>();
  seen = 0;
  constructor(readonly opt: PickOptions = DEFAULT_PICK) {
    for (const t of opt.themes) this.counts.set(t, Array(opt.bands.length - 1).fill(0));
  }

  private band(rating: number): number {
    const b = this.opt.bands.findIndex((edge, i) => rating >= edge && rating < this.opt.bands[i + 1]);
    return b < 0 ? this.opt.bands.length - 2 : b;
  }

  private quota(): number {
    return Math.ceil(this.opt.perTheme / (this.opt.bands.length - 1));
  }

  offer(p: PuzzleRow): boolean {
    this.seen++;
    const o = this.opt;
    if (p.popularity < o.minPopularity || p.plays < o.minPlays || p.ratingDeviation > o.maxRatingDeviation) return false;
    const b = this.band(p.rating);
    const open = o.themes.filter((t) => p.themes.includes(t) && (this.counts.get(t)?.[b] ?? Infinity) < this.quota());
    if (!open.length || this.picked.has(`puzzle:${p.id}`)) return false;
    const line = puzzleToLine(p, o.themes);
    if (!line) return false;
    this.picked.set(line.id, line);
    for (const t of open) this.counts.get(t)![b]++;
    return true;
  }

  full(): boolean {
    return [...this.counts.values()].every((bands) => bands.every((n) => n >= this.quota()));
  }

  progress(): Record<string, number> {
    return Object.fromEntries([...this.counts].map(([t, bands]) => [t, bands.reduce((a, b) => a + b, 0)]));
  }
}

export function collection(category: StudyCategory, lines: StudyLine[], provenance: string): StudyCollection {
  return { version: STUDY_SCHEMA_VERSION, category, generatedAt: new Date().toISOString(), provenance, count: lines.length, lines };
}
