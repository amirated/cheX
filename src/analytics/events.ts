/**
 * Every analytics event the app sends, and the properties each one carries.
 *
 * To add an event: add it to `AnalyticsEvent`, then give it an entry in `EventProps`
 * (`NoProps` if it carries none). `track()` won't compile for an event that's missing from
 * `EventProps`, or for properties that don't match its entry.
 *
 * The string values are what PostHog shows and what funnels and insights are built on, so
 * don't rename them: a renamed event starts a new series and the old history stays behind.
 */
import type { Color } from '../types/game';

export enum AnalyticsEvent {
  // Landing page and entry
  LandingViewed = 'landing_viewed',
  PlayClicked = 'play_clicked',
  AppOpened = 'app_opened',

  // Whether the game's board appeared (see `board.ts`)
  BoardDrawn = 'board_drawn',
  BoardFailed = 'board_failed',

  // First-visit welcome dialog
  WelcomeShown = 'welcome_shown',
  WelcomeAnswered = 'welcome_answered',

  // First-game hint on the board (replaced the tour_* events in December 2026)
  HintShown = 'hint_shown',
  HintFinished = 'hint_finished',

  // "Add a second cartridge" on the result card
  CartridgeOfferShown = 'cartridge_offer_shown',
  CartridgeOfferAnswered = 'cartridge_offer_answered',

  // Cartridges and panels
  CartridgePlugged = 'cartridge_plugged',
  CartridgeEjected = 'cartridge_ejected',
  PanelOpened = 'panel_opened',
  OpponentChanged = 'opponent_changed',
  CpuCoachFinished = 'cpu_coach_finished',

  // Games
  RoomEntered = 'room_entered',
  GameStarted = 'game_started',
  MoveMade = 'move_made',
  CartridgeUsed = 'cartridge_used',
  GameFinished = 'game_finished',
  GameAbandoned = 'game_abandoned',
  BoardReset = 'board_reset',
  RematchClicked = 'rematch_clicked',
  Resigned = 'resigned',

  // Online matchmaking and rooms
  QuickMatchStarted = 'quick_match_started',
  QuickMatchFound = 'quick_match_found',
  QuickMatchCancelled = 'quick_match_cancelled',
  QuickMatchFailed = 'quick_match_failed',
  FriendRoomCreated = 'friend_room_created',
  FriendRoomFailed = 'friend_room_failed',

  // Accounts
  SignInStarted = 'sign_in_started',
  SignedIn = 'signed_in',
  SignInRedirected = 'sign_in_redirected',
  SignInCancelled = 'sign_in_cancelled',
  SignInFailed = 'sign_in_failed',
  SignedOut = 'signed_out',
  AccountLoadFailed = 'account_load_failed',
  UsernameClaimed = 'username_claimed',
  UsernameRejected = 'username_rejected',

  // Study and content pages
  StudyCategoryViewed = 'study_category_viewed',
  StudyLineOpened = 'study_line_opened',
  ContentLinkClicked = 'content_link_clicked',
}

/** Which page of the site is sending (registered once, sent with every event). */
export type AppPage = 'game' | 'study' | 'content';
export type Device = 'phone' | 'tablet' | 'desktop';
/** Which landing-page button: the top bar, the hero, or the one at the bottom. */
export type PlayCta = 'nav' | 'hero' | 'bottom' | 'unknown';
export type AppEntry = 'landing' | 'returning' | 'room_link' | 'quick_match_link';
export type GameKind = 'local' | 'cpu' | 'quick_match' | 'friend_room' | 'spectating';
export type Panel = 'library' | 'settings' | 'profile';
/** The signed-in player's result; null for local games and spectators. */
export type GameResult = 'win' | 'loss' | 'draw' | null;

type NoProps = Record<never, never>;

/** Time control as "minutes+increment", e.g. "5+3", or "none" for an untimed game. */
type TimeControlLabel = string;

interface CartridgeProps {
  mod: string;
  piece: string | undefined;
  /** 'offer': the second cartridge offered after a game. */
  source: 'player' | 'offer';
  /** The full set plugged in after this change. */
  cartridges: string[];
}

export interface EventProps {
  [AnalyticsEvent.LandingViewed]: { revisit: boolean };
  [AnalyticsEvent.PlayClicked]: { cta: PlayCta };
  [AnalyticsEvent.AppOpened]: { entry: AppEntry };

  /** `late`: it drew after `board_failed` had already been sent. */
  [AnalyticsEvent.BoardDrawn]: { ms: number; renderer: string; late: boolean };
  [AnalyticsEvent.BoardFailed]: { waited_ms: number; error: string | null };

  [AnalyticsEvent.WelcomeShown]: NoProps;
  [AnalyticsEvent.WelcomeAnswered]: { choice: 'guest' | 'signedIn' };

  [AnalyticsEvent.HintShown]: { kind: GameKind };
  /** `used_cartridge`: the first move was the leap the hint pointed at. */
  [AnalyticsEvent.HintFinished]: { how: 'moved' | 'closed'; used_cartridge: boolean };

  [AnalyticsEvent.CartridgeOfferShown]: { mod: string };
  [AnalyticsEvent.CartridgeOfferAnswered]: { mod: string; accepted: boolean };

  [AnalyticsEvent.CartridgePlugged]: CartridgeProps;
  [AnalyticsEvent.CartridgeEjected]: CartridgeProps;
  [AnalyticsEvent.PanelOpened]: { panel: Panel };
  /** The local opponent switch: the computer or two players on one device. */
  [AnalyticsEvent.OpponentChanged]: { to: 'cpu' | 'human'; mid_game: boolean };
  /** The coach of the first game against the computer ended: how, and whether the player tried a power-up. */
  [AnalyticsEvent.CpuCoachFinished]: { how: 'closed' | 'game_over' | 'done' | 'switched'; moves: number; tried_power_up: boolean };

  [AnalyticsEvent.RoomEntered]: { kind: GameKind; cartridges: string };
  [AnalyticsEvent.GameStarted]: { kind: GameKind; cartridges: string };
  /** Moves 1–5, then every fifth (see `moves.ts`). Online, each player reports only their own. */
  [AnalyticsEvent.MoveMade]: { kind: GameKind; move: number; color: Color; cartridges: string };
  /** Every use, whichever move it falls on. */
  [AnalyticsEvent.CartridgeUsed]: { kind: GameKind; move: number; color: Color; mod: string; piece: string | undefined };
  [AnalyticsEvent.GameFinished]: {
    kind: GameKind;
    /** The game's final status: checkmate, stalemate, draw, timeout, resigned… */
    ending: string;
    winner: string;
    result: GameResult;
    moves: number;
    minutes: number;
    cartridges: string;
  };
  /**
   * The page was closed, reloaded or left with a game in progress. An online game can still be
   * resumed afterwards, so a `game_finished` may follow.
   */
  [AnalyticsEvent.GameAbandoned]: {
    kind: GameKind;
    /** 'joined_match': left a local game because an online one was ready. */
    reason: 'left_page' | 'joined_match';
    moves: number;
    minutes: number;
    /** Seconds since the last move by either side. */
    idle_s: number;
    cartridges: string;
  };
  [AnalyticsEvent.BoardReset]: { kind: GameKind; moves: number };
  [AnalyticsEvent.RematchClicked]: { kind: GameKind };
  [AnalyticsEvent.Resigned]: { kind: GameKind; moves: number };

  [AnalyticsEvent.QuickMatchStarted]: { time_control: TimeControlLabel; cartridges: string[] };
  [AnalyticsEvent.QuickMatchFound]: { time_control: TimeControlLabel; waited_s: number };
  [AnalyticsEvent.QuickMatchCancelled]: { waited_s: number };
  [AnalyticsEvent.QuickMatchFailed]: { error: string };
  [AnalyticsEvent.FriendRoomCreated]: { time_control: TimeControlLabel; cartridges: string[] };
  [AnalyticsEvent.FriendRoomFailed]: NoProps;

  [AnalyticsEvent.SignInStarted]: NoProps;
  [AnalyticsEvent.SignedIn]: { method: 'popup' };
  [AnalyticsEvent.SignInRedirected]: { code: string };
  [AnalyticsEvent.SignInCancelled]: NoProps;
  [AnalyticsEvent.SignInFailed]: { code: string };
  [AnalyticsEvent.SignedOut]: NoProps;
  [AnalyticsEvent.AccountLoadFailed]: { code: string | undefined };
  [AnalyticsEvent.UsernameClaimed]: NoProps;
  [AnalyticsEvent.UsernameRejected]: { code: string | undefined };

  [AnalyticsEvent.StudyCategoryViewed]: { category: string };
  [AnalyticsEvent.StudyLineOpened]: { category: string; line: string };
  [AnalyticsEvent.ContentLinkClicked]: { to: string; text: string };
}

/** Properties registered once and sent with every later event. */
export interface ContextProps {
  app_page: AppPage;
  /** 'strict' for GDPR regions and unknown countries (cookieless, no recording). */
  privacy_region: 'strict' | 'standard';
  device: Device;
  layout: string;
  signed_in: boolean;
}
