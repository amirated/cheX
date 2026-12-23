import { describe, expect, it } from 'vitest';
import { movesSince } from '../src/analytics/moves';
import type { Move } from '../src/types/game';

const at = { file: 0, rank: 0 };
const move = (...flags: string[]): Move => ({ pieceId: 'p', from: at, to: at, flags, promotion: null, enPassantTarget: null, effects: [] });
const game = (plies: number) => Array.from({ length: plies }, () => move());

describe('moves reported to analytics', () => {
  it('reports both sides of a local game, and only what is new', () => {
    expect(movesSince(game(3), 0, null).map((m) => [m.move, m.color])).toEqual([[1, 'white'], [1, 'black'], [2, 'white']]);
    expect(movesSince(game(3), 2, null).map((m) => [m.move, m.color])).toEqual([[2, 'white']]);
    expect(movesSince(game(3), 3, null)).toEqual([]);
  });

  it('reports only this player’s moves online', () => {
    expect(movesSince(game(4), 0, 'black').map((m) => [m.move, m.color])).toEqual([[1, 'black'], [2, 'black']]);
  });

  it('sends moves 1–5, then every fifth', () => {
    const sent = movesSince(game(80), 0, 'white').filter((m) => m.milestone).map((m) => m.move);
    expect(sent).toEqual([1, 2, 3, 4, 5, 10, 15, 20, 25, 30, 35, 40]);
  });

  it('names the cartridge a move used, milestone or not', () => {
    const history = [...game(14), move('capture', 'mod:knightCamel')];
    expect(movesSince(history, 14, null)).toEqual([{ move: 8, color: 'white', mod: 'knightCamel', milestone: false }]);
  });
});
