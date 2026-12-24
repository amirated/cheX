import { useEffect, useMemo, useRef, useState } from 'react';
import { BoardFx } from './components/BoardFx';
import { BAY_DEPTH, ModBay } from './components/mods/ModBay';
import { ModLibrary, ModsButton } from './components/mods/ModLibrary';
import { createGameState, isGameOver, standardBoard } from './engine';
import { haptic } from './feedback/haptics';
import { playSound } from './feedback/sound';
import { modInfo, modsOf, rulesetFor } from './variants/catalog';
import { getLoadout, setLoadout, useLoadout } from './variants/loadout';
import { GameCanvas } from './components/GameCanvas';
import { GameOverOverlay } from './components/GameOverOverlay';
import { useGameFeedback } from './feedback/useGameFeedback';
import { Hud } from './components/Hud';
import { MatchActions, matchDetail, OnlineBar } from './components/OnlineBar';
import { PlayerBar } from './components/PlayerBar';
import { SettingsButton, SettingsPanel } from './components/SettingsPanel';
import { usePreferences } from './prefs/preferences';
import { THEMES } from './render/theme';
import { useBoardSize } from './hooks/useBoardSize';
import { useLayoutMode } from './hooks/useLayoutMode';
import { FullscreenButton } from './components/FullscreenButton';
import { useChessGame } from './hooks/useChessGame';
import { useClock } from './hooks/useClock';
import { findMatch, type MatchSearch } from './net/matchmaking';
import { createOnlineRoom, isMatched, SERVER_URL, SocketTransport } from './net/socketTransport';
import { LocalTransport, type GameTransport } from './net/transport';
import type { TimeControl } from './types/clock';
import type { Color } from './types/game';
import type { PipInfo } from './components/PieceView';
import { ModStatusLine } from './components/mods/ModStatusLine';
import { pieceModStatus } from './engine/rules/modifiers';
import { levelOf, modOfMove } from './engine/rules/charges';
import { playerLevel } from './variants/progression';
import { useReview } from './hooks/useReview';
import { AutoHeight } from './components/AutoHeight';
import { MoveNav } from './components/MoveNav';
import { CapturedTray } from './components/CapturedTray';
import { materialOf } from './engine/replay';
import { signInAvailable, useAccount, useOnboarded } from './account/account';
import { Onboarding } from './components/account/Onboarding';
import { ServerWait } from './components/ServerWait';
import { CoachFeed, coachLesson, COACH_PLIES, type CoachMessage } from './components/CpuCoach';
import { chooseCpuMove, thinkingTime } from './cpu/opponent';
import { CPU_COLOR, PLAYER_COLOR, setLocalOpponent, useLocalOpponent, type LocalOpponent } from './cpu/mode';
import { BOARD_DRAWN_EVENT } from './startup';
import { AnalyticsEvent, setContext, track, type GameKind, type GameResult, type Panel } from './analytics';
import { watchBoard } from './analytics/board';
import { movesSince } from './analytics/moves';
import { UsernamePicker } from './components/account/UsernamePicker';
import { HintLine, StarterHint } from './components/mods/StarterHint';
import { hintDone, rememberHint, rememberOffer, secondModFor, STARTER_MOD } from './variants/starter';
import { ProfileButton, ProfilePanel } from './components/account/ProfilePanel';

/** `?room=CODE` → online game against the Rust server; otherwise local pass-and-play.
 *  Created once at module scope so React StrictMode's double-mount can't open two sockets. */
function createTransport(): GameTransport {
  const room = new URLSearchParams(location.search).get('room');
  // A local game starts with whatever cartridges are in this device's mod bay.
  return room
    ? new SocketTransport(SERVER_URL, room.toUpperCase())
    : new LocalTransport(createGameState(standardBoard(), rulesetFor(getLoadout(), playerLevel)));
}
const transport = createTransport();
/** This page is an online room (fixed for the page's life: joining a room reloads it). */
const ONLINE = transport.getMeta().mode === 'online';

/** Remembered once the first game against the computer has been coached. */
const COACH_KEY = 'voltchess:cpuCoach';
const coachDone = () => {
  try {
    return localStorage.getItem(COACH_KEY) !== null;
  } catch {
    return true;
  }
};

/**
 * `?quick=180000+2000&mods=knightCamel` (or `?quick=none`) starts a quick-match search on
 * load ("New opponent"), with the same mods as the game just played.
 */
function quickParam(): TimeControl | null | undefined {
  const params = new URLSearchParams(location.search);
  const q = params.get('quick');
  if (q === null) return undefined;
  const mods = params.get('mods');
  if (mods !== null) setLoadout(mods.split(/[ +,]/).filter((id) => modInfo(id)));
  const [initial, inc] = q.split(' ').join('+').split('+').map(Number);
  return Number.isFinite(initial) && initial > 0 ? { initialMs: initial, incrementMs: Number.isFinite(inc) ? inc : 0 } : null;
}
const initialQuick = quickParam();
if (initialQuick !== undefined) history.replaceState(null, '', location.pathname);
let quickStarted = false;

const NO_PIPS: Record<string, PipInfo> = {};
/** When this page started loading (a room's wait for the server counts from here). */
const PAGE_START = Math.round(performance.timeOrigin);

/** "5+3", or "none" for an untimed game (for analytics). */
const tcLabel = (tc: TimeControl | null) => (tc ? `${Math.round(tc.initialMs / 60000)}+${Math.round(tc.incrementMs / 1000)}` : 'none');

/** Gap between the mod bay and the board (keep in sync with .board-column in index.css). */
const BAY_GAP = 0;
/** Height of a player bar plus its gap, when bars sit above/below the board in portrait. */
const PLAYER_BAR_PX = 46;
/** Portrait: room kept under the board for the mod status line and the move log + arrows. */
const PORTRAIT_LOG_PX = 72;
/** Captured-piece trays: a row above and below the board (portrait), a column beside it (landscape). */
const TRAY_ROW_PX = 30;
const TRAY_COL_PX = 40;
const TRAY_ICON = { portrait: 26, landscape: 32 } as const;

export default function App() {
  // On this device: the computer (as White) or a second player. Online games are never against it.
  const localOpponent = useLocalOpponent();
  const cpu = !ONLINE && localOpponent === 'cpu';
  const { state, meta, myTurn, highlights, onSquare, reset, resign, sanLog } = useChessGame(transport, {
    onlyColor: cpu ? PLAYER_COLOR : null,
  });
  const clock = useClock(transport);
  const fx = useGameFeedback(state, meta, clock);
  const [profileOpen, setProfileOpen] = useState(false);
  const review = useReview(state, { keys: !profileOpen });
  const account = useAccount();
  const onboarded = useOnboarded();
  const [dismissed, setDismissed] = useState<number | null>(null);
  const frameRef = useRef<HTMLDivElement>(null);

  // Checkmate lands with a jolt (Web Animations, so the canvas isn't remounted).
  useEffect(() => {
    if (!fx.shake || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const k = [0, -9, 8, -6, 5, -3, 2, 0].map((x, i) => ({ transform: `translate(${x}px, ${i % 2 ? 2 : -2}px)` }));
    frameRef.current?.animate(k, { duration: 520, easing: 'ease-out', delay: 180 });
  }, [fx.shake]);
  const prefs = usePreferences();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  // First game: point out the starter cartridge's move on the board (after any sign-in steps).
  const [hintOn, setHintOn] = useState(() => !hintDone());
  const loadout = useLoadout();
  const [freshMod, setFreshMod] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [searching, setSearching] = useState<{ since: number; timeControl: TimeControl | null } | null>(null);
  /** The search's server connection is up (the server is awake). */
  const [searchConnected, setSearchConnected] = useState(false);
  /** The player chose to keep playing on this device while the search goes on. */
  const [waitHidden, setWaitHidden] = useState(false);
  const search = useRef<MatchSearch | null>(null);
  /** The page is about to reload into an online room (tells analytics why a local game ended). */
  const joiningMatch = useRef(false);

  const online = meta.mode === 'online';
  const layout = useLayoutMode();
  const landscape = layout === 'landscape';
  const stageRef = useRef<HTMLDivElement>(null);
  const columnRef = useRef<HTMLDivElement>(null);
  // As big as the screen allows: full width in portrait, full height in landscape. The
  // mod bay sits on the board's top edge (portrait) or left edge (landscape). The parts
  // around the board are measured; these estimates only size the very first frame.
  const { size, fill } = useBoardSize(
    { stage: stageRef, column: columnRef, frame: frameRef },
    landscape,
    {
      x: BAY_DEPTH + BAY_GAP + TRAY_COL_PX,
      y: BAY_DEPTH + BAY_GAP + PORTRAIT_LOG_PX + TRAY_ROW_PX * 2 + (online ? PLAYER_BAR_PX * 2 : cpu ? PLAYER_BAR_PX : 0),
    },
    layout,
  );

  // Mods of the game on screen (an online room's are fixed when the room is made).
  const activeMods = modsOf(state.ruleset);
  // Charges left on every enhanced piece (chips on the piece) — generic for any piece mod.
  const pips = useMemo(() => {
    const out: Record<string, PipInfo> = {};
    if (!state.ruleset.modifiers.length) return out;
    for (const piece of Object.values(state.board.pieces)) {
      const st = pieceModStatus(state, piece)[0];
      const info = st && modInfo(st.modId);
      if (st && info) out[piece.id] = { color: parseInt(info.shell.slice(1), 16), level: st.level, charges: st.charges, cooling: st.cooling };
    }
    return out;
  }, [state]);

  /** Plug a cartridge in or eject it. Locally that restarts the game with the new rules. */
  const toggleMod = (id: string, source: 'player' | 'offer' = 'player') => {
    const plugging = !loadout.includes(id);
    // A piece has one slot: plugging a mod in replaces whatever that slot held.
    const piece = modInfo(id)?.piece;
    const next = plugging ? [...loadout.filter((m) => modInfo(m)?.piece !== piece), id] : loadout.filter((m) => m !== id);
    if (!online) {
      const midGame = state.ply > 0 && !['checkmate', 'stalemate', 'draw', 'timeout', 'resigned'].includes(state.status);
      if (midGame && !window.confirm('Changing mods starts a new game. Continue?')) return;
      transport.send({ type: 'reset', ruleset: rulesetFor(next, playerLevel) });
    }
    track(plugging ? AnalyticsEvent.CartridgePlugged : AnalyticsEvent.CartridgeEjected, { mod: id, piece, source, cartridges: next });
    setLoadout(next);
    setFreshMod(plugging ? id : null);
    playSound(plugging ? 'plug' : 'eject');
    haptic(plugging ? 'plug' : 'eject');
  };

  const quickMatch = (tc: TimeControl | null) => {
    if (meta.mode === 'online') {
      // From a finished matched game: go back to the lobby and search again.
      const mods = activeMods.length ? `&mods=${activeMods.join('+')}` : '';
      location.search = `?quick=${tc ? `${tc.initialMs}+${tc.incrementMs}` : 'none'}${mods}`;
      return;
    }
    search.current?.cancel();
    setCreateError(null);
    const since = Date.now();
    setSearching({ since, timeControl: tc });
    setSearchConnected(false);
    setWaitHidden(false);
    track(AnalyticsEvent.QuickMatchStarted, { time_control: tcLabel(tc), cartridges: getLoadout() });
    search.current = findMatch(SERVER_URL, tc, getLoadout(), {
      onFound: (m) => {
        track(AnalyticsEvent.QuickMatchFound, { waited_s: Math.round((Date.now() - since) / 1000), time_control: tcLabel(tc) });
        joiningMatch.current = true;
        location.search = `?room=${m.roomId}`; // token is already saved; the room page claims the seat
      },
      onError: (message) => {
        track(AnalyticsEvent.QuickMatchFailed, { error: message });
        setCreateError(message);
      },
      onConnected: () => setSearchConnected(true),
    });
  };

  const cancelSearch = () => {
    if (searching) track(AnalyticsEvent.QuickMatchCancelled, { waited_s: Math.round((Date.now() - searching.since) / 1000) });
    search.current?.cancel();
    search.current = null;
    setSearching(null);
    setCreateError(null);
  };

  // "New opponent" lands here with ?quick=…: start searching right away (once per page load).
  useEffect(() => {
    if (initialQuick !== undefined && !quickStarted && meta.mode === 'local') {
      quickStarted = true;
      quickMatch(initialQuick);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const playOnline = async (tc: TimeControl | null) => {
    setCreating(true);
    setCreateError(null);
    try {
      const id = await createOnlineRoom(tc, getLoadout());
      track(AnalyticsEvent.FriendRoomCreated, { time_control: tcLabel(tc), cartridges: getLoadout() });
      joiningMatch.current = true;
      location.search = `?room=${id}`; // reload into the room
    } catch {
      track(AnalyticsEvent.FriendRoomFailed);
      setCreateError(`Can't reach the game server at ${SERVER_URL}`);
      setCreating(false);
    }
  };

  // ◆ marks a move that used a mod charge.
  const plySan = useMemo(
    () => sanLog.map((san, i) => `${san}${state.history[i]?.flags.some((f) => f.startsWith('mod:')) ? '◆' : ''}`),
    [sanLog, state.history],
  );
  // Pair plies into "1. e4 e5" (portrait shows the most recent few).
  const moves = useMemo(() => {
    const rows: string[] = [];
    for (let i = 0; i < plySan.length; i += 2) rows.push(`${i / 2 + 1}. ${plySan[i]}${plySan[i + 1] ? ' ' + plySan[i + 1] : ''}`);
    return rows;
  }, [plySan]);
  // Keep the newest move in view when the full log scrolls (landscape); while reviewing, the viewed one.
  const logRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = logRef.current;
    if (!el) return;
    const current = el.querySelector<HTMLElement>('.ply.is-current');
    if (review.reviewing && current) current.scrollIntoView({ block: 'nearest' });
    else el.scrollTo({ top: el.scrollHeight });
  }, [moves.length, review.ply, review.reviewing]);

  // Static highlights for a reviewed position: just the move that led to it.
  const reviewHighlights = useMemo(
    () => ({
      lastMove: review.lastMove ? { from: review.lastMove.from, to: review.lastMove.to } : null,
      selected: null,
      quietTargets: [],
      captureTargets: [],
      checkSquare: null,
      modTargets: [],
    }),
    [review.lastMove],
  );

  // You at the bottom (Black against the computer); spectators see White at the bottom.
  const bottom: Color = meta.seat ?? (cpu ? PLAYER_COLOR : 'white');
  const flipped = bottom === 'black';
  const top: Color = bottom === 'white' ? 'black' : 'white';
  const over = ['checkmate', 'stalemate', 'draw', 'timeout', 'resigned'].includes(state.status);
  const matched = isMatched(meta.roomId);
  const showOver = fx.over && fx.over.seq !== dismissed ? fx.over : null;
  const canRematch = !online || !!meta.seat;

  // ── Analytics: the steps of a game. A game counts as started on its first move, and as
  // finished only if this page saw it in progress (opening a finished room doesn't count).
  const gameMods = activeMods.join('+') || 'none';
  const gameKind: GameKind = !online ? (cpu ? 'cpu' : 'local') : !meta.seat ? 'spectating' : matched ? 'quick_match' : 'friend_room';
  const watched = useRef<{ started: number; firstPly: number; lastMove: number; abandoned?: boolean } | null>(null);
  useEffect(() => {
    setContext({ layout, signed_in: account.status === 'signedIn' });
  }, [layout, account.status]);
  // Did the board actually appear? (Recordings alone can't be trusted to show it.)
  useEffect(
    () =>
      watchBoard({
        onDrawn: (e) => track(AnalyticsEvent.BoardDrawn, e),
        onFailed: (e) => track(AnalyticsEvent.BoardFailed, e),
      }),
    [],
  );
  // Once per room, after the seat has settled (joining reports spectator first, then the seat).
  const enteredRoom = useRef<string | null>(null);
  useEffect(() => {
    if (!online || !meta.roomId || enteredRoom.current === meta.roomId) return;
    const t = setTimeout(() => {
      enteredRoom.current = meta.roomId ?? null;
      track(AnalyticsEvent.RoomEntered, { kind: gameKind, cartridges: gameMods });
    }, 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online, meta.seat, meta.roomId]);
  useEffect(() => {
    if (state.ply === 0) watched.current = null;
    if (!over && state.ply > 0 && !watched.current) {
      watched.current = { started: Date.now(), firstPly: state.ply, lastMove: Date.now() };
      if (state.ply === 1) track(AnalyticsEvent.GameStarted, { kind: gameKind, cartridges: gameMods });
    }
    if (watched.current) watched.current.lastMove = Date.now();
    if (over && watched.current) {
      const result: GameResult = !online || !meta.seat ? null : state.winner == null ? 'draw' : state.winner === meta.seat ? 'win' : 'loss';
      track(AnalyticsEvent.GameFinished, {
        kind: gameKind,
        ending: state.status,
        winner: state.winner ?? 'none',
        result,
        moves: Math.ceil(state.ply / 2),
        minutes: Math.round((Date.now() - watched.current.started) / 6000) / 10,
        cartridges: gameMods,
      });
      watched.current = null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.ply, over]);
  // Moves and cartridge uses made on this device. Moves already on the board when this page
  // joined are skipped; online, the seat arrives together with the room's real position.
  const reportedPly = useRef<number | null>(null);
  useEffect(() => {
    if (online && !meta.seat) return;
    const from = reportedPly.current;
    reportedPly.current = state.ply;
    if (from === null) return;
    // (A lower ply is a new game, or a move the server refused: `slice` finds nothing new.)
    for (const m of movesSince(state.history, from, meta.seat)) {
      if (m.milestone) track(AnalyticsEvent.MoveMade, { kind: gameKind, move: m.move, color: m.color, cartridges: gameMods });
      if (m.mod) track(AnalyticsEvent.CartridgeUsed, { kind: gameKind, move: m.move, color: m.color, mod: m.mod, piece: modInfo(m.mod)?.piece });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.ply, online, meta.seat]);
  // Leaving mid-game, once per game. The handler reads the latest game through a ref.
  const onLeave = useRef(() => {});
  useEffect(() => {
    onLeave.current = () => {
      const w = watched.current;
      if (!w || w.abandoned || over || gameKind === 'spectating') return;
      w.abandoned = true;
      const now = Date.now();
      track(
        AnalyticsEvent.GameAbandoned,
        {
          kind: gameKind,
          reason: joiningMatch.current ? 'joined_match' : 'left_page',
          moves: Math.ceil(state.ply / 2),
          minutes: Math.round((now - w.started) / 6000) / 10,
          idle_s: Math.round((now - w.lastMove) / 1000),
          cartridges: gameMods,
        },
        { leaving: true },
      );
    };
  });
  useEffect(() => {
    const leave = () => onLeave.current();
    window.addEventListener('pagehide', leave);
    return () => window.removeEventListener('pagehide', leave);
  }, []);
  // First-game hint: up until the player's first move, or until they close it.
  const hintVisible =
    hintOn &&
    !cpu &&
    activeMods.includes(STARTER_MOD) &&
    myTurn &&
    !over &&
    state.ply <= 1 &&
    !searching &&
    !review.reviewing &&
    onboarded &&
    account.status !== 'loading' &&
    !(account.status === 'signedIn' && account.me?.username == null);
  const hintShownAt = useRef<number | null>(null);
  const endHint = (how: 'moved' | 'closed') => {
    const last = state.history.at(-1);
    track(AnalyticsEvent.HintFinished, { how, used_cartridge: how === 'moved' && !!last && modOfMove(last) === STARTER_MOD });
    setHintOn(false);
    rememberHint();
    setLoadout(getLoadout()); // the starter was only a default until now: keep it for next time
  };
  useEffect(() => {
    if (!hintVisible || hintShownAt.current !== null) return;
    hintShownAt.current = state.ply;
    track(AnalyticsEvent.HintShown, { kind: gameKind });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hintVisible]);
  useEffect(() => {
    if (hintOn && hintShownAt.current !== null && state.ply > hintShownAt.current) endHint('moved');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.ply]);

  // After a finished local game: offer a second cartridge, once. (Not online, where a different
  // set of cartridges would make the next opponent harder to find.)
  const [offerDone, setOfferDone] = useState(false);
  const offer = !online && fx.over?.live && !offerDone ? secondModFor(loadout) : null;
  const offerVisible = !!offer && !!showOver && !review.reviewing;
  const offerTracked = useRef(false);
  useEffect(() => {
    if (!offerVisible || !offer || offerTracked.current) return;
    offerTracked.current = true;
    track(AnalyticsEvent.CartridgeOfferShown, { mod: offer });
  }, [offerVisible, offer]);
  const answerOffer = (accepted: boolean) => {
    if (!offer) return;
    track(AnalyticsEvent.CartridgeOfferAnswered, { mod: offer, accepted });
    rememberOffer();
    setOfferDone(true);
    if (accepted) toggleMod(offer, 'offer'); // plugs it in and starts a new game
  };

  const resetGame = () => {
    if (over) track(AnalyticsEvent.RematchClicked, { kind: gameKind });
    else track(AnalyticsEvent.BoardReset, { moves: Math.ceil(state.ply / 2), kind: gameKind });
    reset();
  };
  const resignGame = () => {
    track(AnalyticsEvent.Resigned, { kind: gameKind, moves: Math.ceil(state.ply / 2) });
    if (cpu) transport.send({ type: 'resign', color: PLAYER_COLOR });
    else resign();
  };
  // ── The computer opponent ──
  // It waits until the board is drawn and any sign-in steps are done, then plays White's moves
  // after a short pause, so a new player's first game starts with a move instead of a silence.
  const [boardDrawn, setBoardDrawn] = useState(false);
  useEffect(() => {
    const done = () => setBoardDrawn(true);
    window.addEventListener(BOARD_DRAWN_EVENT, done, { once: true });
    const fallback = window.setTimeout(done, 3000);
    return () => {
      window.removeEventListener(BOARD_DRAWN_EVENT, done);
      window.clearTimeout(fallback);
    };
  }, []);
  const playerReady = onboarded && account.status !== 'loading' && !(account.status === 'signedIn' && account.me?.username == null);
  const cpuToMove = cpu && boardDrawn && playerReady && !searching && !over && state.turn === CPU_COLOR;
  useEffect(() => {
    if (!cpuToMove) return;
    const t = window.setTimeout(() => {
      const now = transport.getState();
      if (now.turn !== CPU_COLOR || isGameOver(now)) return;
      const m = chooseCpuMove(now);
      if (m) transport.send({ type: 'move', from: m.from, to: m.to, promotion: m.promotion ?? undefined });
    }, thinkingTime(state));
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cpuToMove, state]);

  // The coach of the first game against the computer: until the game ends, it's closed, or 20 plies.
  const [coachOn, setCoachOn] = useState(() => !coachDone());
  const endCoach = (how: 'closed' | 'game_over' | 'done' | 'switched') => {
    if (!coachOn) return;
    setCoachOn(false);
    try {
      localStorage.setItem(COACH_KEY, 'done');
    } catch {
      /* session only */
    }
    const triedPowerUp = state.history.some((m, i) => i % 2 === 1 && modOfMove(m) !== null);
    track(AnalyticsEvent.CpuCoachFinished, { how, moves: Math.ceil(state.ply / 2), tried_power_up: triedPowerUp });
    rememberHint();
    setLoadout(getLoadout()); // the starter cartridge was only a default until now: keep it
  };
  useEffect(() => {
    if (!cpu || !coachOn) return;
    if (over && state.ply > 0) endCoach('game_over');
    else if (state.ply > COACH_PLIES) endCoach('done');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cpu, over, state.ply]);
  const coachVisible = cpu && coachOn && playerReady && !searching && !review.reviewing && !showOver;
  const lesson = useMemo(() => (coachVisible ? coachLesson(state) : null), [coachVisible, state]);
  // The coach's chat: each lesson once, in the order it came up; a new game starts it afresh.
  const [coachChat, setCoachChat] = useState<CoachMessage[]>([]);
  useEffect(() => {
    if (!lesson) return;
    setCoachChat((chat) => {
      const kept = state.ply === 0 ? [] : chat;
      if (kept.some((m) => m.id === lesson.id)) return kept;
      return [...kept, { id: lesson.id, text: lesson.text, move: Math.ceil(state.ply / 2) }];
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lesson]);
  const showChat = coachVisible && coachChat.length > 0;
  const selecting = !!highlights.selected;
  // The hint's words, in a strip beside the board (never over it). While the coach is on, the
  // strip keeps its place between lessons, so the board doesn't change size under the player.
  const hintLine = showChat ? (
    <CoachFeed messages={coachChat} onClose={() => endCoach('closed')} />
  ) : hintVisible ? (
    <HintLine onClose={() => endHint('closed')}>
      <strong>Your knights can leap further, once each.</strong>{' '}
      {selecting ? 'Diamonds mark the new moves.' : 'Tap a glowing knight to try it.'}
    </HintLine>
  ) : null;
  const hintSlot = showChat || hintVisible;

  /** Switch between the computer and two players on this device (starts a new game if one is under way). */
  const switchOpponent = (next: LocalOpponent) => {
    const midGame = state.ply > 0 && !over;
    if (midGame && !window.confirm('Switching starts a new game. Continue?')) return;
    track(AnalyticsEvent.OpponentChanged, { to: next, mid_game: midGame });
    if (next === 'human') endCoach('switched');
    setLocalOpponent(next);
    transport.send({ type: 'reset', ruleset: rulesetFor(loadout, playerLevel) });
  };

  const openPanel = (panel: Panel, opening: boolean) => opening && track(AnalyticsEvent.PanelOpened, { panel });
  const frameClass = [
    'board-frame',
    online && meta.seat && myTurn && !over ? 'is-your-turn' : '',
    state.status === 'check' && !review.reviewing ? 'is-check' : '',
    state.status === 'checkmate' && !review.reviewing ? 'is-mate' : '',
    review.reviewing ? 'is-reviewing' : '',
  ].filter(Boolean).join(' ');

  // Against the computer: its bar above the board says plainly who the opponent is.
  const cpuBar = (
    <PlayerBar
      color={CPU_COLOR}
      name="Computer (CPU)"
      detail={over ? 'Good game!' : state.turn === CPU_COLOR ? 'Thinking…' : 'Plays White · beginner level'}
      toMove={!over && state.turn === CPU_COLOR}
      clock={null}
    />
  );
  const bar = (color: Color) => {
    const seat = meta.presence?.[color];
    // Seat names come from the server ("Guest" for guests); older servers send none.
    const name = meta.seat && color === meta.seat ? 'You' : (seat?.name ?? (meta.seat ? 'Opponent' : color === 'white' ? 'White' : 'Black'));
    // The bar at the top (the opponent's, or Black's for spectators) also carries the match.
    const isTop = color === top;
    return (
      <PlayerBar
        color={color}
        name={!seat?.taken && meta.seat && color !== meta.seat ? 'Waiting for opponent' : name}
        connected={color === meta.seat ? undefined : !seat?.taken ? null : seat.connected}
        detail={isTop ? matchDetail(meta, matched, meta.presence ? (clock?.timeControl ?? null) : undefined) : undefined}
        actions={
          isTop ? (
            <MatchActions
              meta={meta}
              matched={matched}
              over={over}
              opponentJoined={!!meta.presence?.[top]?.taken}
              onNewOpponent={() => quickMatch(clock?.timeControl ?? null)}
            />
          ) : undefined
        }
        toMove={!over && state.turn === color}
        clock={
          clock
            ? {
                remainingMs: clock[color],
                running: clock.running === color,
                flagged: clock.flagged === color,
                timeControl: clock.timeControl,
              }
            : null
        }
      />
    );
  };

  const hud = (
    <Hud
      turn={state.turn}
      status={state.status}
      winner={state.winner}
      moveNumber={state.fullmoveNumber}
      canReset={state.ply > 0}
      onReset={resetGame}
      onResign={resignGame}
      seat={online ? meta.seat : undefined}
      vsCpu={cpu ? PLAYER_COLOR : undefined}
      extra={
        <>
          <ModsButton
            open={libraryOpen}
            count={activeMods.length}
            onClick={() => {
              openPanel('library', !libraryOpen);
              setLibraryOpen((o) => !o);
              setSettingsOpen(false);
              setProfileOpen(false);
            }}
          />
          <SettingsButton
            open={settingsOpen}
            onClick={() => {
              openPanel('settings', !settingsOpen);
              setSettingsOpen((o) => !o);
              setLibraryOpen(false);
              setProfileOpen(false);
            }}
          />
          {signInAvailable && (
            <ProfileButton
              open={profileOpen}
              onClick={() => {
                openPanel('profile', !profileOpen);
                setProfileOpen((o) => !o);
                setLibraryOpen(false);
                setSettingsOpen(false);
              }}
            />
          )}
          <FullscreenButton />
        </>
      }
    />
  );

  const bay = (
    <ModBay
      mods={online ? activeMods : loadout}
      editable={!online}
      fresh={freshMod}
      vertical={landscape}
      length={size}
      levels={
        online
          ? Object.fromEntries(state.ruleset.modifiers.map((m) => [m.id, levelOf(m)]))
          : Object.fromEntries(loadout.map((id) => [id, playerLevel(id)]))
      }
      onOpenLibrary={() => {
        openPanel('library', !libraryOpen);
        setLibraryOpen(true);
        setSettingsOpen(false);
        setProfileOpen(false);
      }}
      onEject={(id) => toggleMod(id)}
    />
  );

  // One DOM order for both layouts; CSS grid areas place the pieces (see .app in index.css),
  // so switching orientation never remounts the board canvas.
  // Move log + mod status: the side column in landscape, right under the board in portrait.
  const moveText = (() => {
    if (moves.length === 0) return <span className="movelog-empty">Tap a piece to begin</span>;
    if (landscape) {
      return moves.map((_, r) => (
        <span key={r} className="move-row">
          <span className="move-no">{r + 1}.</span>
          {[2 * r, 2 * r + 1].map((i) =>
            i < plySan.length ? (
              <button
                key={i}
                type="button"
                className={`ply${review.ply === i + 1 ? ' is-current' : ''}`}
                onClick={() => review.go(i + 1)}
              >
                {plySan[i]}
              </button>
            ) : null,
          )}
        </span>
      ));
    }
    if (review.reviewing) {
      const i = review.ply - 1;
      return i < 0 ? 'Start position' : `${Math.floor(i / 2) + 1}.${i % 2 ? '..' : ''} ${plySan[i]}   · ${review.ply}/${review.live}`;
    }
    return moves.slice(-3).join('   ');
  })();

  // Move log + mod status: the side column in landscape, right under the board in portrait.
  const log = (
    <>
      {!review.reviewing && <ModStatusLine state={state} selected={highlights.selected} />}
      {landscape ? (
        <>
          <MoveNav review={review}>
            <span className="move-nav-label">{review.reviewing ? `Move ${review.ply} of ${review.live}` : 'Live'}</span>
          </MoveNav>
          <footer className="movelog" ref={logRef}>
            {moveText}
          </footer>
        </>
      ) : (
        <MoveNav review={review}>
          <footer className="movelog" ref={logRef}>
            {moveText}
          </footer>
        </MoveNav>
      )}
    </>
  );

  // Captured pieces: each side's haul sits next to that side (top player's above/right-top).
  const tray = (color: Color, align: 'start' | 'end') => {
    const other: Color = color === 'white' ? 'black' : 'white';
    const mat = (c: Color) => materialOf(Object.values(review.board.pieces).filter((p) => p.color === c));
    return (
      <CapturedTray
        pieces={review.captures[color]}
        look={THEMES[prefs.theme].pieces[prefs.pieceStyle][other]}
        lead={mat(color) - mat(other)}
        direction={landscape ? 'column' : 'row'}
        align={align}
        label={`Taken by ${color === meta.seat ? 'you' : meta.seat ? 'opponent' : color}`}
        iconSize={TRAY_ICON[layout]}
      />
    );
  };

  return (
    <main className={`app is-${layout}${online ? ' is-online' : ''}${cpu || hintSlot ? ' has-bars' : ''}${fill ? ' is-fill' : ''}`} style={{ ['--board' as string]: `${size}px` }}>
      <div className="area-top">
        {hud}
        {settingsOpen && <SettingsPanel onClose={() => setSettingsOpen(false)} />}
      </div>
      <AutoHeight className="area-online">
        <OnlineBar
          meta={meta}
          onPlayFriend={playOnline}
          onQuickMatch={quickMatch}
          onCancelSearch={cancelSearch}
          creating={creating}
          createError={createError}
          searching={searching}
          mods={online ? activeMods : loadout}
          opponent={online ? undefined : localOpponent}
          onOpponent={switchOpponent}
          timeControl={meta.presence ? (clock?.timeControl ?? null) : undefined}
          matched={matched}
          over={over}
        />
      </AutoHeight>
      {online && landscape && <div className="area-bar-top">{bar(top)}</div>}
      {(cpu || hintSlot) && landscape && (
        <div className="area-bar-top">
          {cpu && cpuBar}
          {hintSlot && <div className="hint-slot">{hintLine}</div>}
        </div>
      )}
      <div className="stage" ref={stageRef}>
        {size > 0 && (
          <div className="board-column" ref={columnRef}>
            {online && !landscape && <div className="board-bar">{bar(top)}</div>}
            {(cpu || hintSlot) && !landscape && (
              <div className="board-bar">
                {cpu && cpuBar}
                {hintSlot && <div className="hint-slot">{hintLine}</div>}
              </div>
            )}
            {!landscape && tray(top, 'start')}
            {bay}
            <div ref={frameRef} className={frameClass} style={{ width: size, height: size }}>
              <GameCanvas
                board={review.board}
                size={size}
                highlights={review.reviewing ? reviewHighlights : highlights}
                onSquare={review.reviewing ? review.toLive : onSquare}
                flipped={flipped}
                theme={THEMES[prefs.theme]}
                pieceStyle={prefs.pieceStyle}
                pips={review.reviewing ? NO_PIPS : pips}
              />
              {searching && !waitHidden && !createError && (
                <ServerWait since={searching.since} serverAwake={searchConnected} onPlayHere={() => setWaitHidden(true)} />
              )}
              {online && !meta.presence && !meta.error && <ServerWait since={PAGE_START} serverAwake={false} />}
              <BoardFx
                size={size}
                files={state.board.width}
                ranks={state.board.height}
                flipped={flipped}
                bursts={fx.bursts}
                checkSquare={review.reviewing ? null : highlights.checkSquare}
                mate={state.status === 'checkmate' && !review.reviewing}
              />
              {lesson?.modId && <StarterHint state={state} flipped={flipped} selecting={selecting} modId={lesson.modId} />}
              {hintVisible && <StarterHint state={state} flipped={flipped} selecting={selecting} />}
              {review.reviewing && (
                <button type="button" className="review-chip" onClick={review.toLive}>
                  <span>
                    {review.ply === 0 ? 'Start position' : `Move ${Math.ceil(review.ply / 2)}${review.ply % 2 ? '' : '…'} ${sanLog[review.ply - 1] ?? ''}`}
                  </span>
                  <strong>Back to live</strong>
                </button>
              )}
              {showOver && !review.reviewing && (
                <GameOverOverlay
                  key={showOver.seq}
                  info={showOver}
                  seat={online ? meta.seat : cpu ? PLAYER_COLOR : undefined}
                  playAgain={!online}
                  offer={offer ? modInfo(offer) : undefined}
                  onAcceptOffer={() => answerOffer(true)}
                  onRematch={
                    canRematch
                      ? () => {
                          answerOffer(false);
                          resetGame();
                        }
                      : undefined
                  }
                  onNewOpponent={matched ? () => quickMatch(clock?.timeControl ?? null) : undefined}
                  onDismiss={() => {
                    answerOffer(false);
                    setDismissed(showOver.seq);
                  }}
                />
              )}
            </div>
            {landscape ? (
              <div className="captured-col">
                {tray(top, 'start')}
                {tray(bottom, 'end')}
              </div>
            ) : (
              tray(bottom, 'start')
            )}
            {online && !landscape && <div className="board-bar">{bar(bottom)}</div>}
            {!landscape && <div className="area-log">{log}</div>}
          </div>
        )}
      </div>
      {online && landscape && <div className="area-bar-bottom">{bar(bottom)}</div>}
      {landscape && <div className="area-log">{log}</div>}
      {libraryOpen && (
        <ModLibrary
          loadout={loadout}
          active={activeMods}
          editable={!online}
          onToggle={(id) => toggleMod(id)}
          onClose={() => setLibraryOpen(false)}
        />
      )}
      {profileOpen && <ProfilePanel onClose={() => setProfileOpen(false)} />}
      {!onboarded && account.status === 'guest' && <Onboarding />}
      {/* Signed in = must have a username: nothing else is usable until the account loads and has one.
          Never over a live online game, though: it waits until the game is over. */}
      {account.status === 'signedIn' && account.me?.username == null && !(online && meta.seat && !over) && (
        <UsernamePicker email={account.email} loaded={!!account.me} error={account.error} />
      )}
    </main>
  );
}
