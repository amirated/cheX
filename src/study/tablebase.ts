import { Chess } from 'chess.js';
import type { StudyMove } from './schema';

/**
 * Lichess endgame tablebase client (https://tablebase.lichess.ovh, Syzygy up to 7 pieces).
 * Free, no key, CORS-enabled; please keep requests modest. Results are cached per FEN, and a
 * 429 (rate limited) is retried once after the delay the server asks for.
 */

const ENDPOINT = 'https://tablebase.lichess.ovh/standard';
export const TABLEBASE_MAX_PIECES = 7;

/** From the point of view of the side to move. "cursed"/"blessed": decided by the 50-move rule. */
export type TablebaseCategory =
  | 'win'
  | 'syzygy-win'
  | 'maybe-win'
  | 'cursed-win'
  | 'draw'
  | 'blessed-loss'
  | 'maybe-loss'
  | 'syzygy-loss'
  | 'loss'
  | 'unknown';

export interface TablebaseMove {
  uci: string;
  san: string;
  /** Result for the side to move *after* this move, i.e. the opponent. */
  category: TablebaseCategory;
  /** Distance to zeroing (capture or pawn move), when known. */
  dtz: number | null;
  /** Distance to mate in plies, when known (positions up to 5 pieces, some 6/7). */
  dtm: number | null;
  zeroing: boolean;
  checkmate: boolean;
  stalemate: boolean;
}

export interface TablebaseResult {
  fen: string;
  category: TablebaseCategory;
  dtz: number | null;
  dtm: number | null;
  checkmate: boolean;
  stalemate: boolean;
  insufficientMaterial: boolean;
  /** Legal moves, best first. */
  moves: TablebaseMove[];
}

export function pieceCount(fen: string): number {
  return (fen.split(' ')[0].match(/[a-z]/gi) ?? []).length;
}

/**
 * Moves until mate with perfect play, when known. The root `dtm` is often missing (for example
 * when the FEN carries castling rights), but each move has one: best move + 1 ply.
 */
export function mateIn(r: TablebaseResult): number | null {
  if (r.checkmate || r.stalemate || /draw|cursed|blessed|unknown/.test(r.category)) return null;
  const plies = r.dtm != null ? Math.abs(r.dtm) : r.moves[0]?.dtm != null ? Math.abs(r.moves[0].dtm) + 1 : null;
  return plies == null ? null : Math.ceil(plies / 2);
}

/** Plain-English verdict for the side to move, e.g. "White wins", "Draw". */
export function describeTablebase(r: TablebaseResult): string {
  const side = r.fen.split(' ')[1] === 'w' ? 'White' : 'Black';
  const other = side === 'White' ? 'Black' : 'White';
  if (r.checkmate) return `${other} has checkmated`;
  if (r.stalemate) return 'Stalemate: draw';
  if (r.insufficientMaterial) return 'Draw: not enough material';
  switch (r.category) {
    case 'win':
    case 'syzygy-win':
    case 'maybe-win':
      return `${side} wins with perfect play`;
    case 'loss':
    case 'syzygy-loss':
    case 'maybe-loss':
      return `${other} wins with perfect play`;
    case 'cursed-win':
      return `Draw by the 50-move rule (${side} would otherwise win)`;
    case 'blessed-loss':
      return `Draw by the 50-move rule (${other} would otherwise win)`;
    case 'draw':
      return 'Draw with perfect play';
    default:
      return 'Unknown';
  }
}

const cache = new Map<string, Promise<TablebaseResult | null>>();

/**
 * Probe one position. Returns null for positions with more than 7 pieces (no tablebase),
 * throws on network errors so the caller can say so.
 */
export function probeTablebase(fen: string, signal?: AbortSignal): Promise<TablebaseResult | null> {
  if (pieceCount(fen) > TABLEBASE_MAX_PIECES) return Promise.resolve(null);
  const hit = cache.get(fen);
  if (hit) return hit;
  const p = request(fen, signal).catch((e) => {
    cache.delete(fen); // don't cache failures
    throw e;
  });
  cache.set(fen, p);
  return p;
}

async function request(fen: string, signal?: AbortSignal, retried = false): Promise<TablebaseResult> {
  const res = await fetch(`${ENDPOINT}?fen=${encodeURIComponent(fen)}`, { signal });
  if (res.status === 429 && !retried) {
    const wait = Number(res.headers.get('retry-after') ?? 60);
    await new Promise((r) => setTimeout(r, Math.min(wait, 60) * 1000));
    return request(fen, signal, true);
  }
  if (!res.ok) throw new Error(`Tablebase answered ${res.status}`);
  const j = (await res.json()) as {
    category: TablebaseCategory;
    dtz: number | null;
    dtm: number | null;
    checkmate: boolean;
    stalemate: boolean;
    insufficient_material: boolean;
    moves: Array<TablebaseMove & { [k: string]: unknown }>;
  };
  return {
    fen,
    category: j.category,
    dtz: j.dtz ?? null,
    dtm: j.dtm ?? null,
    checkmate: !!j.checkmate,
    stalemate: !!j.stalemate,
    insufficientMaterial: !!j.insufficient_material,
    moves: (j.moves ?? []).map((m) => ({
      uci: m.uci,
      san: m.san,
      category: m.category,
      dtz: m.dtz ?? null,
      dtm: m.dtm ?? null,
      zeroing: !!m.zeroing,
      checkmate: !!m.checkmate,
      stalemate: !!m.stalemate,
    })),
  };
}

/**
 * The perfect-play continuation from `fen`: repeatedly plays the tablebase's best move.
 * Stops at mate, stalemate, a draw by material, `maxPlies`, or a position it can't probe.
 * Moves come back in the study format (role `tablebase`), numbered from `firstPly`.
 */
export async function tablebaseLine(fen: string, maxPlies = 30, firstPly = 1, signal?: AbortSignal): Promise<StudyMove[]> {
  const chess = new Chess(fen);
  const out: StudyMove[] = [];
  for (let i = 0; i < maxPlies; i++) {
    const r = await probeTablebase(chess.fen(), signal);
    const best = r?.moves[0];
    if (!r || !best || r.checkmate || r.stalemate || r.insufficientMaterial) break;
    const m = chess.move({ from: best.uci.slice(0, 2), to: best.uci.slice(2, 4), promotion: best.uci[4] });
    out.push({ ply: firstPly + i, uci: best.uci, san: m.san, fen: chess.fen(), role: 'tablebase' });
  }
  return out;
}
