import { createGameState, gameReducer, standardBoard } from '../engine';
import type { Color, GameState, MoveAction, Ruleset } from '../types/game';
import type { CompactMove } from './account';

/**
 * Rebuild a finished game from its starting rules and moves, through the same reducer
 * that played it. Returns the final state, whose history drives the move-by-move review.
 * Stops early (and says so) if a move doesn't apply, rather than showing a wrong position.
 */
export function replayMatch(ruleset: Ruleset, moves: CompactMove[]): { state: GameState; complete: boolean } {
  let state = createGameState(standardBoard(), ruleset);
  for (const m of moves) {
    const color: Color = state.turn;
    const action: MoveAction = { type: 'move', from: m.from, to: m.to, color, ...(m.promotion ? { promotion: m.promotion } : {}) };
    const next = gameReducer(state, action);
    if (next.ply === state.ply) return { state, complete: false };
    state = next;
  }
  return { state, complete: true };
}
