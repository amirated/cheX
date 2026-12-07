import { fromFEN, gameReducer, parseSquare } from '../engine';
import type { GameState, PieceKind } from '../types/game';
import type { StudyLine } from './schema';

const PROMO: Record<string, PieceKind> = { q: 'queen', r: 'rook', b: 'bishop', n: 'knight' };

/**
 * Every position of a line, as game states for the board: index 0 is the start, index i the
 * position after move i. Moves are replayed through the game's own reducer from the start
 * FEN, so each piece keeps its identity and the board animates it moving. If a move doesn't
 * replay (it never should), that position falls back to the move's stored FEN.
 */
export function linePositions(line: StudyLine): GameState[] {
  let state = fromFEN(line.startFen);
  const out = [state];
  for (const m of line.moves) {
    const next = gameReducer(state, {
      type: 'move',
      color: state.turn,
      from: parseSquare(m.uci.slice(0, 2)),
      to: parseSquare(m.uci.slice(2, 4)),
      ...(m.uci[4] ? { promotion: PROMO[m.uci[4]] } : {}),
    });
    state = next.ply > state.ply ? next : fromFEN(m.fen);
    out.push(state);
  }
  return out;
}
