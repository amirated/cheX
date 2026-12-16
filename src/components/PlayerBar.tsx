import type { ReactNode } from 'react';
import { formatClock, thresholds, type TimeControl } from '../types/clock';
import type { Color } from '../types/game';

interface Props {
  color: Color;
  /** "You", "Opponent", or the colour name for spectators. */
  name: string;
  /** null = seat empty / unknown; undefined = don't show presence. */
  connected?: boolean | null;
  /** It's this side's turn (highlighted even in untimed games). */
  toMove: boolean;
  clock: { remainingMs: number; running: boolean; flagged: boolean; timeControl: TimeControl } | null;
  /** Second line: the match (quick match / room, time control) and connection news. */
  detail?: string;
  /** Buttons for the match itself (Invite, Leave, New opponent); shown on the opponent's bar. */
  actions?: ReactNode;
}

/**
 * One player's identity and clock, shown above (opponent) or below (you) the board. Online,
 * the opponent's bar also carries the match details and its buttons, so a game needs only
 * two rows above the board: the header and this bar.
 */
export function PlayerBar({ color, name, connected, toMove, clock, detail, actions }: Props) {
  let level = '';
  if (clock) {
    const { lowMs, criticalMs } = thresholds(clock.timeControl);
    if (clock.flagged) level = 'flagged';
    else if (clock.remainingMs <= criticalMs) level = 'critical';
    else if (clock.remainingMs <= lowMs) level = 'low';
  }
  const active = clock ? clock.running : toMove;

  return (
    <div className={`player-bar${active ? ' is-active' : ''}`} data-color={color}>
      <span className={`swatch swatch-${color}`} aria-hidden />
      <span className="player-id">
        <span className="player-name" data-private>
          {name}
          {connected === false && <span className="player-status"> · offline</span>}
        </span>
        {detail && <span className="player-detail">{detail}</span>}
      </span>
      {actions}
      {clock && (
        <span
          className={`clock${clock.running ? ' clock-running' : ''}${level ? ` clock-${level}` : ''}`}
          role="timer"
          aria-label={`${name} clock`}
        >
          {clock.flagged ? 'Time out' : formatClock(clock.remainingMs)}
        </span>
      )}
    </div>
  );
}
