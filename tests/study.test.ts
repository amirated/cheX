import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PICK,
  PuzzlePicker,
  parseOpeningsTsv,
  parsePuzzleCsvLine,
  pgnToSans,
  puzzleCategory,
  puzzleToLine,
  themeLabel,
} from '../scripts/study/lib';
import { STANDARD_START_FEN } from '../src/study/schema';

describe('study importers: openings', () => {
  const tsv = [
    'eco\tname\tpgn',
    'B20\tSicilian Defense\t1. e4 c5',
    'C20\tKing\'s Pawn Game\t1. e4 e5',
    'C20\tKing\'s Pawn Game\t1. e4 e5',
    'A00\tBroken\t1. e4 e4',
  ].join('\n');

  it('turns PGN text into SAN tokens', () => {
    expect(pgnToSans('1. e4 c5 2. Nf3 d6 3... Nc6')).toEqual(['e4', 'c5', 'Nf3', 'd6', 'Nc6']);
  });

  it('normalises rows into study lines with UCI, SAN and a FEN per move', () => {
    const { lines, skipped } = parseOpeningsTsv(tsv, 'b.tsv');
    expect(skipped).toHaveLength(1); // the illegal line
    const sic = lines[0];
    expect(sic).toMatchObject({
      id: 'opening:B20:sicilian-defense',
      category: 'opening',
      family: 'Sicilian Defense',
      eco: 'B20',
      startFen: STANDARD_START_FEN,
      orientation: 'black',
    });
    expect(sic.moves.map((m) => [m.ply, m.uci, m.san, m.role])).toEqual([
      [1, 'e2e4', 'e4', 'theory'],
      [2, 'c7c5', 'c5', 'theory'],
    ]);
    expect(sic.moves[1].fen).toBe('rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2');
  });

  it('keeps ids unique when two rows share a name', () => {
    const { lines } = parseOpeningsTsv(tsv, 'c.tsv');
    expect(lines.map((l) => l.id)).toEqual(['opening:B20:sicilian-defense', "opening:C20:king-s-pawn-game", "opening:C20:king-s-pawn-game-2"]);
    expect(lines[1].orientation).toBe('white');
  });
});

describe('study importers: puzzles', () => {
  // Back-rank mate: Black's setup move c7c6, then Ra8#.
  const row = '00test,6k1/2p2ppp/8/8/8/8/5PPP/R5K1 b - - 0 1,c7c6 a1a8,1210,75,95,4210,backRankMate endgame mate mateIn1 oneMove,https://lichess.org/abc#41,';

  it('parses the CSV and labels setup and solution moves', () => {
    const p = parsePuzzleCsvLine(row)!;
    expect(p).toMatchObject({ id: '00test', rating: 1210, popularity: 95, plays: 4210 });
    const line = puzzleToLine(p, DEFAULT_PICK.themes)!;
    expect(line).toMatchObject({ id: 'puzzle:00test', category: 'endgame', name: 'Endgame', orientation: 'white', rating: 1210 });
    expect(line.moves.map((m) => [m.uci, m.san, m.role])).toEqual([
      ['c7c6', 'c6', 'setup'],
      ['a1a8', 'Ra8#', 'solution'],
    ]);
  });

  it('sorts puzzles into middlegame and endgame by theme', () => {
    expect(puzzleCategory(['rookEndgame', 'short'])).toBe('endgame');
    expect(puzzleCategory(['middlegame', 'fork'])).toBe('middlegame');
    expect(puzzleCategory(['fianchetto'])).toBe('middlegame');
    expect(themeLabel('rookEndgame')).toBe('Rook endgame');
    expect(themeLabel('discoveredAttack')).toBe('Discovered attack');
  });

  it('keeps a rating-balanced quota per theme and skips weak puzzles', () => {
    const picker = new PuzzlePicker({ ...DEFAULT_PICK, themes: ['endgame'], perTheme: 2, bands: [0, 1500, 9999] });
    const p = parsePuzzleCsvLine(row)!;
    expect(picker.offer({ ...p, popularity: 10 })).toBe(false); // unpopular
    expect(picker.offer(p)).toBe(true);
    expect(picker.offer({ ...p, id: 'x2' })).toBe(false); // low band already full (1 per band)
    expect(picker.full()).toBe(false);
    expect(picker.offer({ ...p, id: 'x3', rating: 1900 })).toBe(true);
    expect(picker.full()).toBe(true);
    expect(picker.offer({ ...p, id: 'x4', moves: ['c7c6', 'a1a7'] })).toBe(false);
  });
});
