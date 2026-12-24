/**
 * The computer opponent for a player's first games: friendly, quick, and a demonstration of the
 * cartridges. It plays on the device (no server), looks two moves ahead (its move, then your
 * best reply), and counts material, a little centre control and development. Then it picks at
 * random among moves that are nearly as good as the best, so it varies and can be beaten.
 *
 * For its first few moves it prefers power-up moves (camel leaps, slips…) whenever one doesn't
 * lose material, so a new player sees what the cartridges do straight away.
 */
import { applyEffects, applyMove, legalMoves, opposite, sideInCheck } from '../engine';
import { modOfMove } from '../engine/rules/charges';
import type { BoardState, Color, GameState, Move, PieceKind } from '../types/game';

const VALUE: Record<string, number> = { pawn: 1, knight: 3, bishop: 3.2, rook: 5, queen: 9, king: 0 };
const value = (kind: PieceKind) => VALUE[kind] ?? 3;
const MATE = 1000;

export interface CpuOptions {
  /** Random source (tests pass a seeded one). */
  random?: () => number;
  /** Prefer power-up moves until the CPU has made this many moves. */
  demoMoves?: number;
  /** Moves scoring within this many pawns of the best are equally likely. */
  slack?: number;
}

/**
 * Board score from `me`'s side: material, plus small positional nudges so the moves look like
 * chess: knights and bishops towards the centre and off the back rank, centre pawns forward,
 * the pawns in front of the king left alone, and the king castled.
 */
export function evaluate(board: BoardState, me: Color): number {
  let score = 0;
  let queens = 0;
  for (const id of board.squares) if (id && board.pieces[id].kind === 'queen') queens++;
  for (let i = 0; i < board.squares.length; i++) {
    const id = board.squares[i];
    if (!id) continue;
    const p = board.pieces[id];
    const file = i % board.width;
    const rank = Math.floor(i / board.width);
    const home = p.color === 'white' ? 0 : board.height - 1;
    const advanced = p.color === 'white' ? rank - 1 : board.height - 2 - rank; // pawn steps taken
    // 3 on the four centre squares, 0 in a corner.
    const centre = 3.5 - (Math.abs(file - 3.5) + Math.abs(rank - 3.5)) / 2;
    let s = value(p.kind);
    switch (p.kind) {
      case 'knight':
      case 'bishop':
        s += centre * 0.1 + (rank !== home ? 0.15 : 0);
        break;
      case 'pawn':
        if (file === 3 || file === 4) s += Math.min(advanced, 2) * 0.12;
        else if (file >= 5 && queens > 0) s -= advanced * 0.06; // keep the king's cover
        else s += advanced * 0.03;
        break;
      case 'king':
        if (queens > 0) s += rank === home && (file === 6 || file === 2) ? 0.4 : rank === home ? 0 : -0.4;
        break;
      case 'rook':
        if (queens > 0 && rank === home && (file === 1 || file === 6)) s -= 0.1; // a rook stuck by its own moves
        break;
    }
    score += p.color === me ? s : -s;
  }
  return score;
}

/** First moves the CPU picks from when it opens as White (from → to). */
const OPENERS = ['e2e4', 'd2d4', 'g1f3', 'c2c4'];
const uci = (m: Move) => `${'abcdefgh'[m.from.file]}${m.from.rank + 1}${'abcdefgh'[m.to.file]}${m.to.rank + 1}`;

/**
 * The opponent's best reply to the position after our move, from our side. Replies are played
 * on the board only (cheap); a reply that gives check is played through the full rules so a
 * mate in one is never missed.
 */
function worstReply(after: GameState, me: Color): number {
  if (after.status === 'checkmate') return after.winner === me ? MATE : -MATE;
  if (after.status === 'stalemate' || after.status === 'draw') return 0;
  const replies = legalMoves(after);
  let worst = Infinity;
  for (const r of replies) {
    const { board } = applyEffects(after.board, r.effects);
    let score = evaluate(board, me);
    const shadow = { ...after, board, turn: opposite(after.turn) };
    if (sideInCheck(shadow)) {
      const full = applyMove(after, r, replies);
      if (full.status === 'checkmate') score = -MATE;
    }
    if (score < worst) worst = score;
  }
  return worst === Infinity ? 0 : worst;
}

/** The CPU's move in `state` (it must be the CPU's turn). Null if it has none. */
export function chooseCpuMove(state: GameState, opts: CpuOptions = {}): Move | null {
  const { random = Math.random, demoMoves = 6, slack = 0.15 } = opts;
  const me = state.turn;
  const moves = legalMoves(state);
  if (!moves.length) return null;
  const movesMade = Math.floor(state.ply / 2);
  const demo = movesMade < demoMoves && state.ply > 0;
  // A natural first move, so the power-ups show up in a game that looks like chess. (Only from
  // the real starting position: a position set up mid-game is played on its merits.)
  if (state.ply === 0 && state.fullmoveNumber === 1 && Object.keys(state.board.pieces).length === 32) {
    const book = moves.filter((m) => OPENERS.includes(uci(m)) && !modOfMove(m));
    if (book.length) return book[Math.floor(random() * book.length)];
  }

  const scored = moves.map((m) => {
    const after = applyMove(state, m, moves);
    let score = worstReply(after, me);
    // Show off a power-up early, as long as it doesn't simply lose material.
    if (demo && modOfMove(m)) score += 0.6;
    // Variety in the opening: no "always the same game".
    if (state.ply < 8) score += random() * 0.1;
    return { m, score };
  });
  const best = Math.max(...scored.map((s) => s.score));
  const good = scored.filter((s) => s.score >= best - slack);
  return good[Math.floor(random() * good.length)].m;
}

/** A natural pause before the CPU moves: quick for obvious moves, a little longer otherwise. */
export function thinkingTime(state: GameState, random: () => number = Math.random): number {
  const opening = state.ply < 2 ? 700 : 900;
  return opening + Math.round(random() * 700);
}
