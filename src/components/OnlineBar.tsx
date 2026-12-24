import { useEffect, useState } from 'react';
import type { LocalOpponent } from '../cpu/mode';
import type { TransportMeta } from '../net/transport';
import { formatTimeControl, type TimeControl } from '../types/clock';
import { modInfo } from '../variants/catalog';
import { TimeControlPicker } from './TimeControlPicker';

interface Props {
  meta: TransportMeta;
  /** Create a private room to share with a friend. */
  onPlayFriend: (tc: TimeControl | null) => void;
  /** Find an opponent through quick match. */
  onQuickMatch: (tc: TimeControl | null) => void;
  onCancelSearch: () => void;
  creating: boolean;
  createError: string | null;
  /** Quick match in progress: when it started (ms since epoch) and for which time control. */
  searching: { since: number; timeControl: TimeControl | null } | null;
  /** Online only: the room's time control (null = untimed). */
  timeControl?: TimeControl | null;
  /** Online only: this room came from quick match. */
  matched?: boolean;
  /** Online only: the game has ended. */
  over?: boolean;
  /** Mods for the next game (local) or of this room (online). */
  mods: string[];
  /** Local only: who you play on this device, and how to change it. */
  opponent?: LocalOpponent;
  onOpponent?: (next: LocalOpponent) => void;
}

function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);
  const s = Math.max(0, Math.floor((now - since) / 1000));
  return <>{`${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`}</>;
}

/** Local mode: quick match / play a friend. Online mode: room, seat, opponent presence, invite. */
export function OnlineBar(props: Props) {
  const { meta, creating, createError, searching, mods } = props;
  const modLabel = mods.length ? mods.map((id) => modInfo(id)?.code ?? id).join(' + ') : 'Classic';
  const [picking, setPicking] = useState<'match' | 'friend' | null>(null);

  if (meta.mode === 'local') {
    if (searching) {
      return (
        <div key="searching" className="online-bar is-swap">
          <span className="dot dot-wait dot-pulse" />
          <div className="online-text">
            <strong>
              Finding an opponent
              {searching.timeControl ? ` · ${formatTimeControl(searching.timeControl)}` : ' · No clock'}
              {` · ${modLabel}`}
            </strong>
            <span className={createError ? 'online-error' : 'online-hint'}>
              {createError ?? <Elapsed since={searching.since} />}
            </span>
          </div>
          <button className="ghost" type="button" onClick={props.onCancelSearch}>
            Cancel
          </button>
        </div>
      );
    }
    if (picking) {
      const pick = (tc: TimeControl | null) => {
        if (picking === 'match') {
          setPicking(null);
          props.onQuickMatch(tc);
        } else {
          props.onPlayFriend(tc);
        }
      };
      return (
        <div key="picking" className="online-bar online-bar-picker is-swap">
          <span className={createError ? 'online-error' : 'online-hint'}>
            {createError ??
              (creating
                ? 'Creating game…'
                : `${picking === 'match' ? 'Quick match' : 'Play a friend'} · ${modLabel}: choose a time control`)}
          </span>
          <TimeControlPicker busy={creating} onPick={pick} onCancel={() => setPicking(null)} />
        </div>
      );
    }
    return (
      <div key="idle" className="online-bar is-swap">
        {createError ? (
          <span className="online-error">{createError}</span>
        ) : props.opponent && props.onOpponent ? (
          <span className="opponent-switch" role="group" aria-label="Opponent on this device">
            {(['cpu', 'human'] as const).map((o) => (
              <button
                key={o}
                type="button"
                aria-pressed={props.opponent === o}
                aria-label={o === 'cpu' ? 'vs CPU' : '2 players'}
                title={o === 'cpu' ? 'Play the computer' : 'Two players take turns on this device'}
                onClick={() => props.opponent !== o && props.onOpponent!(o)}
              >
                <span className="long">{o === 'cpu' ? 'vs CPU' : '2 players'}</span>
                <span className="short">{o === 'cpu' ? 'CPU' : '2P'}</span>
              </button>
            ))}
          </span>
        ) : (
          <span className="online-hint">2 players on this device</span>
        )}
        <button className="reset" type="button" onClick={() => setPicking('match')}>
          Quick match
        </button>
        <button className="ghost" type="button" onClick={() => setPicking('friend')}>
          Play a friend
        </button>
      </div>
    );
  }

  // Online, the match details and buttons live on the opponent's bar (see matchDetail and
  // MatchActions below), so this row disappears and the game has two rows above the board.
  return null;
}

/** Second line of the opponent's bar: which match this is, and any connection news. */
export function matchDetail(meta: TransportMeta, matched: boolean, timeControl: TimeControl | null | undefined): string {
  const tc = timeControl ? formatTimeControl(timeControl) : timeControl === null ? 'No clock' : '';
  const what = [matched ? 'Quick match' : `Room ${meta.roomId}`, tc].filter(Boolean).join(' · ');
  const news =
    meta.error ??
    (meta.connection === 'connecting'
      ? 'Connecting…'
      : meta.connection === 'disconnected'
        ? 'Reconnecting…'
        : !meta.seat
          ? `Spectating · ${meta.presence?.spectators ?? 0} watching`
          : '');
  return news ? `${what} · ${news}` : what;
}

/**
 * The match's buttons. While you're playing a live game there are none: Resign (in the header)
 * is the way out, so leaving can't abandon a game half-played. Otherwise:
 * - waiting for a friend to join: Invite and Leave
 * - game over: New opponent (quick match) and Leave
 * - spectating: Leave
 */
export function MatchActions({
  meta,
  matched,
  over,
  opponentJoined,
  onNewOpponent,
}: {
  meta: TransportMeta;
  matched: boolean;
  over: boolean;
  opponentJoined: boolean;
  onNewOpponent: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const playing = !!meta.seat && opponentJoined && !over;
  if (playing) return null;

  const share = async () => {
    const link = `${location.origin}${location.pathname}?room=${meta.roomId}`;
    try {
      if (navigator.share) await navigator.share({ title: 'VoltChess', text: 'Play VoltChess with me', url: link });
      else {
        await navigator.clipboard.writeText(link);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }
    } catch {
      /* user cancelled share sheet */
    }
  };

  return (
    <span className="match-actions">
      {!matched && meta.seat && !opponentJoined && (
        <button className="reset" type="button" onClick={share}>
          {copied ? 'Copied!' : 'Invite'}
        </button>
      )}
      {matched && over && meta.seat && (
        <button className="reset" type="button" onClick={onNewOpponent}>
          New opponent
        </button>
      )}
      <a className="ghost" href={location.pathname}>
        Leave
      </a>
    </span>
  );
}
