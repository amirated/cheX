import { useEffect, useState, type ReactNode } from 'react';
import type { Color, GameStatus } from '../types/game';

const OVER: ReadonlySet<GameStatus> = new Set(['checkmate', 'stalemate', 'draw', 'timeout', 'resigned']);

const cap = (c: Color) => (c === 'white' ? 'White' : 'Black');

interface Props {
  turn: Color;
  status: GameStatus;
  winner: Color | null;
  moveNumber: number;
  /** Local game: moves have been played, so there is something to reset. */
  canReset: boolean;
  onReset: () => void;
  onResign?: () => void;
  /** Online only: the colour this client plays; null = spectating. undefined = local game. */
  seat?: Color | null;
  /** Local game against the computer: the colour you play (the status line names the CPU). */
  vsCpu?: Color;
  /** Trailing controls (mods, settings, profile, fullscreen). */
  extra?: ReactNode;
}

function headline(over: boolean, turn: Color, winner: Color | null, seat: Color | null | undefined, vsCpu?: Color): string {
  const me = seat ?? vsCpu;
  if (over) {
    if (!winner) return 'Game drawn';
    if (me) return winner === me ? 'You win' : 'You lose';
    return `${cap(winner)} wins`;
  }
  if (vsCpu) return turn === vsCpu ? 'Your move' : 'CPU is thinking…';
  if (seat === undefined) return `${cap(turn)} to move`;
  if (seat === null) return `${cap(turn)} to move · watching`;
  return turn === seat ? 'Your move' : "Opponent's move";
}

/** How the game ended, in words. The loser is the side that isn't the winner. */
function reason(status: GameStatus, winner: Color | null, turn: Color): string {
  const loser = winner ? cap(winner === 'white' ? 'black' : 'white') : null;
  switch (status) {
    case 'checkmate':
      return 'by checkmate';
    case 'resigned':
      return `${loser} resigned`;
    case 'timeout':
      return loser ? `${loser} ran out of time` : `${cap(turn)} ran out of time, no mating material`;
    case 'stalemate':
      return 'by stalemate';
    case 'draw':
      return '50-move rule';
    default:
      return '';
  }
}

/**
 * The header, on every screen and in every state: the VoltChess logo and name (a link to the
 * home page) with the game's status under it, then the one action that fits the moment, then
 * the icon buttons.
 *
 * - Local game: "Reset" once a move has been played (nothing to reset before that).
 * - Online, playing: "Resign" (tap twice to confirm).
 * - Online, game over: "Rematch".
 * - Spectating: no action.
 */
export function Hud({ turn, status, winner, moveNumber, canReset, onReset, onResign, seat, vsCpu, extra }: Props) {
  const over = OVER.has(status);
  const [confirming, setConfirming] = useState(false);

  // A pending "Resign?" confirmation expires on its own, and never survives the game ending.
  useEffect(() => {
    if (!confirming) return;
    const id = window.setTimeout(() => setConfirming(false), 3000);
    return () => window.clearTimeout(id);
  }, [confirming]);
  useEffect(() => setConfirming(false), [over]);

  const local = seat === undefined;
  const canResign = !!seat && !over && !!onResign;
  // The main part (who moves, who won) is never cut; the detail after it gives way first on
  // narrow screens.
  const inCheck = status === 'check' && !over;
  const main = inCheck
    ? (seat ?? vsCpu) === turn
      ? "You're in check"
      : `${turn === 'white' ? 'White' : 'Black'} in check`
    : headline(over, turn, winner, seat, vsCpu);
  const detail = over ? reason(status, winner, turn) : `move ${moveNumber}`;

  return (
    <header className="hud">
      <a className="hud-brand" href="/?about" aria-label="VoltChess home">
        <img src="/icon.svg" alt="" width="30" height="30" />
        <span className="hud-text">
          <strong>VoltChess</strong>
          <span className={`hud-sub${inCheck ? ' is-check' : ''}`} aria-live="polite">
            <span className={`hud-dot hud-dot-${over && winner ? winner : turn}`} aria-hidden />
            <span className="hud-sub-main">{main}</span>
            <span className="hud-sub-text">· {detail}</span>
          </span>
        </span>
      </a>
      <div className="hud-actions">
        {local && canReset && (
          <button className="reset hud-reset" onClick={onReset} type="button" aria-label="Reset board" title="Reset board">
            <svg className="hud-reset-icon" viewBox="0 0 24 24" width="16" height="16" aria-hidden>
              <path d="M4 12a8 8 0 1 0 2.6-5.9M4 4v5h5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className="hud-reset-label">Reset</span>
          </button>
        )}
        {!local && seat !== null && over && (
          <button className="reset" onClick={onReset} type="button">
            Rematch
          </button>
        )}
        {canResign && (
          <button
            className={confirming ? 'reset danger' : 'ghost'}
            type="button"
            onClick={() => {
              if (confirming) {
                setConfirming(false);
                onResign();
              } else setConfirming(true);
            }}
          >
            {confirming ? 'Confirm?' : 'Resign'}
          </button>
        )}
        {extra}
      </div>
    </header>
  );
}
