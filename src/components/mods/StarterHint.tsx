import { useMemo, type CSSProperties, type ReactNode } from 'react';
import { legalMoves } from '../../engine';
import { modOfMove } from '../../engine/rules/charges';
import type { Coord, GameState } from '../../types/game';
import { modInfo } from '../../variants/catalog';
import { STARTER_MOD } from '../../variants/starter';

interface Props {
  state: GameState;
  flipped: boolean;
  /** A piece is selected: the board shows its own move markers, so the preview steps aside. */
  selecting: boolean;
  /** The cartridge whose moves to show (default: the starter). */
  modId?: string;
}

/**
 * The power-up moves drawn on the board: the pieces that have them pulse and their leaps are
 * traced. Taps go straight through to the board. The words go in a HintLine beside the board,
 * never over it, so nothing on the board is hidden.
 */
export function StarterHint({ state, flipped, selecting, modId = STARTER_MOD }: Props) {
  const { width, height } = state.board;
  const leaps = useMemo(() => legalMoves(state).filter((m) => modOfMove(m) === modId), [state, modId]);
  const knights = useMemo(() => [...new Map(leaps.map((m) => [m.pieceId, m.from])).values()], [leaps]);
  const color = modInfo(modId)?.shell;
  // Centre of a square, in squares from the top left of the board as shown.
  const at = (c: Coord) => ({
    x: (flipped ? width - 1 - c.file : c.file) + 0.5,
    y: (flipped ? c.rank : height - 1 - c.rank) + 0.5,
  });
  if (!leaps.length || selecting) return null;

  return (
    <div className="starter-hint" style={{ '--shell': color } as CSSProperties}>
      <svg viewBox={`0 0 ${width} ${height}`} aria-hidden>
        {leaps.map((m) => {
          const [a, b] = [at(m.from), at(m.to)];
          return (
            <g key={`${m.pieceId}-${m.to.file}-${m.to.rank}`}>
              <line className="starter-path" x1={a.x} y1={a.y + (b.y - a.y) * 0.2} x2={b.x} y2={b.y - (b.y - a.y) * 0.1} pathLength={1} />
              <path className="starter-target" d={`M${b.x} ${b.y - 0.2}l.2 .2l-.2 .2l-.2 -.2z`} />
            </g>
          );
        })}
        {knights.map((k) => (
          <rect key={k.file} className="starter-ring" x={at(k).x - 0.46} y={at(k).y - 0.46} width={0.92} height={0.92} rx={0.08} />
        ))}
      </svg>
    </div>
  );
}

/** A hint's words, in a strip beside the board (above it on a phone, in the side panel on a wide screen). */
export function HintLine({ children, onClose, modId = STARTER_MOD }: { children: ReactNode; onClose: () => void; modId?: string }) {
  return (
    <div className="hint-line" role="status" style={{ '--shell': modInfo(modId)?.shell } as CSSProperties}>
      <span>{children}</span>
      <button type="button" aria-label="Close hint" title="Close hint" onClick={onClose}>
        ×
      </button>
    </div>
  );
}
