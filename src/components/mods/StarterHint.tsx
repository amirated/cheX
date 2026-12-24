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
  onClose: () => void;
  /** The cartridge whose moves to show (default: the starter). */
  modId?: string;
  /** Replaces the default line of text. */
  message?: ReactNode;
  /** Draw only the text line, without the glowing pieces and paths. */
  textOnly?: boolean;
}

/**
 * First game only: the knights pulse and the new leap is drawn on the board, with one line of
 * text. Nothing is blocked; it goes away with the player's first move. Everything but the
 * close button lets taps through to the board.
 */
export function StarterHint({ state, flipped, selecting, onClose, modId = STARTER_MOD, message, textOnly = false }: Props) {
  const { width, height } = state.board;
  const leaps = useMemo(() => (textOnly ? [] : legalMoves(state).filter((m) => modOfMove(m) === modId)), [state, modId, textOnly]);
  const knights = useMemo(() => [...new Map(leaps.map((m) => [m.pieceId, m.from])).values()], [leaps]);
  const color = modInfo(modId)?.shell;
  // Centre of a square, in squares from the top left of the board as shown.
  const at = (c: Coord) => ({
    x: (flipped ? width - 1 - c.file : c.file) + 0.5,
    y: (flipped ? c.rank : height - 1 - c.rank) + 0.5,
  });
  if (!leaps.length && !textOnly) return null;

  return (
    <div className="starter-hint" style={{ '--shell': color } as CSSProperties}>
      {!selecting && !textOnly && (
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
      )}
      <div className="starter-line" role="status">
        <span>
          {message ?? (
            <>
              <strong>Your knights can leap further, once each.</strong>{' '}
              {selecting ? 'Diamonds mark the new moves.' : 'Tap a glowing knight to try it.'}
            </>
          )}
        </span>
        <button type="button" aria-label="Close hint" onClick={onClose}>
          ×
        </button>
      </div>
    </div>
  );
}
