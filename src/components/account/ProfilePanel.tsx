import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { fetchProfile, signOut, useAccount, type MatchSummary, type Profile } from '../../account/account';
import { replayMatch } from '../../account/replayMatch';
import { useReview } from '../../hooks/useReview';
import { usePreferences } from '../../prefs/preferences';
import { THEMES } from '../../render/theme';
import { formatClock } from '../../types/clock';
import { modInfo } from '../../variants/catalog';
import { GameCanvas } from '../GameCanvas';
import { MoveNav } from '../MoveNav';
import { SignInButton } from './Onboarding';

const REASON: Record<string, string> = {
  checkmate: 'checkmate',
  stalemate: 'stalemate',
  draw: 'draw',
  timeout: 'on time',
  resigned: 'resignation',
};

const RESULT = { win: 'Won', loss: 'Lost', draw: 'Draw' } as const;

function when(ms: number): string {
  const d = Date.now() - ms;
  if (d < 60_000) return 'just now';
  if (d < 3_600_000) return `${Math.floor(d / 60_000)} min ago`;
  if (d < 86_400_000) return `${Math.floor(d / 3_600_000)} h ago`;
  if (d < 7 * 86_400_000) return `${Math.floor(d / 86_400_000)} d ago`;
  return new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

function details(m: MatchSummary): string {
  const tc = m.timeControl ? `${formatClock(m.timeControl.initialMs)} + ${m.timeControl.incrementMs / 1000}s` : 'Untimed';
  const mods = m.mods.map((id) => modInfo(id)?.name ?? id).join(', ');
  const n = Math.ceil(m.plies / 2);
  return [tc, mods || 'Classic', `${n} move${n === 1 ? '' : 's'}`].join(' · ');
}

const NO_HL = { lastMove: null, selected: null, quietTargets: [], captureTargets: [], checkSquare: null, modTargets: [] };

/** Step through the latest match. Only the latest one is kept with its moves. */
function LatestReview({ latest }: { latest: NonNullable<Profile['latest']> }) {
  const prefs = usePreferences();
  const { state, complete } = useMemo(() => replayMatch(latest.ruleset, latest.moves), [latest]);
  const review = useReview(state);
  const boxRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(0);
  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const fit = () => setSize(Math.floor(Math.min(el.clientWidth, 380)));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // Open at the start, so the replay reads forwards.
  const opened = useRef(false);
  useEffect(() => {
    if (!opened.current && review.live > 0) {
      opened.current = true;
      review.go(0);
    }
  }, [review]);

  const san = useMemo(() => state.events.flatMap((e) => (e.type === 'moved' ? [e.san] : [])), [state.events]);
  const i = review.ply - 1;
  const label = i < 0 ? 'Start position' : `${Math.floor(i / 2) + 1}.${i % 2 ? '..' : ''} ${san[i] ?? ''}`;
  const highlights = useMemo(
    () => ({ ...NO_HL, lastMove: review.lastMove ? { from: review.lastMove.from, to: review.lastMove.to } : null }),
    [review.lastMove],
  );

  return (
    <div className="latest-review" ref={boxRef}>
      {size > 0 && (
        <div className="latest-board" style={{ width: size, height: size }}>
          <GameCanvas
            board={review.board}
            size={size}
            highlights={highlights}
            onSquare={() => {}}
            flipped={latest.color === 'black'}
            theme={THEMES[prefs.theme]}
            pieceStyle={prefs.pieceStyle}
          />
        </div>
      )}
      <MoveNav review={review}>
        <span className="move-nav-label">
          {label} · {review.ply}/{review.live}
        </span>
      </MoveNav>
      {!complete && <p className="account-fine">This game used rules this version can't replay in full.</p>}
    </div>
  );
}

function MatchRow({ m, onReview, reviewing }: { m: MatchSummary; onReview?: () => void; reviewing?: boolean }) {
  return (
    <li className={`match-row is-${m.result}${onReview ? ' has-review' : ''}`}>
      <span className="match-result">{RESULT[m.result]}</span>
      <span className="match-main">
        <span className="match-title">
          <span className={`swatch swatch-${m.color}`} aria-label={`played ${m.color}`} /> vs <span data-private>{m.opponent}</span>
          <span className="match-reason"> · {REASON[m.reason] ?? m.reason}</span>
        </span>
        <span className="match-sub">
          {details(m)} · {when(m.endedAtMs)}
        </span>
      </span>
      {onReview && (
        <button type="button" className={`ghost${reviewing ? ' is-on' : ''}`} onClick={onReview} aria-expanded={reviewing}>
          {reviewing ? 'Hide replay' : 'Replay this game'}
        </button>
      )}
    </li>
  );
}

/** The signed-in player's profile: totals, match log, and a replay of the latest game. */
export function ProfilePanel({ onClose }: { onClose: () => void }) {
  const account = useAccount();
  const username = account.status === 'signedIn' ? account.me?.username : null;
  const [profile, setProfile] = useState<Profile | string | null>(null);
  const [reviewing, setReviewing] = useState(false);

  useEffect(() => {
    if (!username) return;
    let live = true;
    void fetchProfile(username).then((p) => live && setProfile(p));
    return () => {
      live = false;
    };
  }, [username]);

  const scrollRef = useRef<HTMLDivElement>(null);
  const p = typeof profile === 'object' ? profile : null;

  return (
    <section className="mod-library profile-panel" aria-label="Profile">
      <header className="lib-head">
        <div>
          <strong data-private>{username ?? 'Profile'}</strong>
          <span>
            {p ? `Joined ${new Date(p.joinedAtMs).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}` : account.status === 'signedIn' ? (account.email ?? '') : 'Playing as a guest'}
          </span>
        </div>
        <button className="ghost" type="button" onClick={onClose}>
          Done
        </button>
      </header>
      <div className="lib-scroll" ref={scrollRef}>
        {account.status === 'guest' && (
          <div className="profile-guest">
            <p>Guest games aren't saved. Sign in to choose a username and keep your record from now on.</p>
            <SignInButton />
          </div>
        )}
        {account.status === 'loading' && <p className="account-fine">Loading…</p>}
        {account.status === 'signedIn' && account.error && <p className="account-error">{account.error}</p>}
        {typeof profile === 'string' && <p className="account-error">{profile}</p>}
        {p && (
          <>
            <div className="profile-stats">
              {(
                [
                  ['Won', p.wins, 'win'],
                  ['Lost', p.losses, 'loss'],
                  ['Drawn', p.draws, 'draw'],
                ] as const
              ).map(([label, n, k]) => (
                <div key={k} className={`stat is-${k}`}>
                  <strong>{n}</strong>
                  <span>{label}</span>
                </div>
              ))}
            </div>
            <h3 className="settings-label">Matches</h3>
            {p.matches.length === 0 ? (
              <p className="account-fine">No games yet. Finished games against anyone, house players included, show up here.</p>
            ) : (
              <ul className="match-log">
                {p.matches.map((m, i) => {
                  const replayable = i === 0 && p.latest?.id === m.id;
                  return (
                    <Fragment key={m.id}>
                      <MatchRow m={m} reviewing={replayable && reviewing} onReview={replayable ? () => setReviewing((r) => !r) : undefined} />
                      {replayable && reviewing && p.latest && (
                        <li>
                          <LatestReview latest={p.latest} />
                        </li>
                      )}
                    </Fragment>
                  );
                })}
              </ul>
            )}
            {p.matches.length > 1 && <p className="account-fine">Only your most recent game can be replayed.</p>}
          </>
        )}
        {account.status === 'signedIn' && (
          <button type="button" className="ghost profile-signout" onClick={() => void signOut().then(onClose)}>
            Sign out
          </button>
        )}
      </div>
    </section>
  );
}

export function ProfileButton({ open, onClick }: { open: boolean; onClick: () => void }) {
  const account = useAccount();
  const signedIn = account.status === 'signedIn';
  return (
    <button
      type="button"
      className={`icon-btn${open ? ' is-on' : ''}${signedIn ? ' is-signed-in' : ''}`}
      aria-label={signedIn ? 'Your profile' : 'Sign in'}
      aria-expanded={open}
      onClick={onClick}
    >
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
        <circle cx="9" cy="6.5" r="3" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <path d="M3.5 15.5c.8-3 3-4.5 5.5-4.5s4.7 1.5 5.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    </button>
  );
}
