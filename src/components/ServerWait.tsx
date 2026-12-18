import { useEffect, useState } from 'react';
import { CHESS_FACTS } from '../content/chessFacts';

/** How long a wait has to last before the card shows (a warm server answers well before this). */
const SHOW_AFTER_MS = 2000;
/** How long each fact stays up. */
const FACT_MS = 7000;

interface Props {
  /** When the wait began (ms since epoch). */
  since: number;
  /** The server has answered: now it's only the opponent we're waiting for. */
  serverAwake: boolean;
  /** Search only: hide the card and keep playing on this device while the search goes on. */
  onPlayHere?: () => void;
}

/**
 * Shown over the board while the game server wakes up (it sleeps when nobody has played for a
 * while, and waking takes up to a minute): says what's going on, and passes the time with a chess
 * fact every few seconds.
 */
export function ServerWait({ since, serverAwake, onPlayHere }: Props) {
  const [now, setNow] = useState(() => Date.now());
  const [first] = useState(() => Math.floor(Math.random() * CHESS_FACTS.length));
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);
  const waited = now - since;
  if (waited < SHOW_AFTER_MS) return null;
  const index = (first + Math.floor((waited - SHOW_AFTER_MS) / FACT_MS)) % CHESS_FACTS.length;
  const seconds = Math.floor(waited / 1000);

  return (
    <div className="server-wait" role="status" aria-live="polite">
      <div className="server-wait-card">
        <div className="server-wait-head">
          <span className="dot dot-wait dot-pulse" aria-hidden />
          <strong>{serverAwake ? 'Looking for an opponent…' : 'Waking up the game server…'}</strong>
          <span className="server-wait-time">{seconds}s</span>
        </div>
        <p className="server-wait-note">
          {serverAwake
            ? 'Usually just a few seconds.'
            : 'It rests when nobody’s playing, and can take up to a minute to start.'}
        </p>
        <figure className="server-wait-fact" key={index}>
          <figcaption>Did you know?</figcaption>
          <blockquote>{CHESS_FACTS[index]}</blockquote>
        </figure>
        {onPlayHere && (
          <button type="button" className="ghost" onClick={onPlayHere}>
            Play on this device while you wait
          </button>
        )}
      </div>
    </div>
  );
}
