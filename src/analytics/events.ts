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

export enum AnalyticsEvent {
  // Landing page and entry
  LandingViewed = 'landing_viewed',
  PlayClicked = 'play_clicked',
  AppOpened = 'app_opened',

  // First-visit welcome dialog
  WelcomeShown = 'welcome_shown',
  WelcomeAnswered = 'welcome_answered',

  // Cartridge tour
  TourStepViewed = 'tour_step_viewed',
  TourCompleted = 'tour_completed',
  TourSkipped = 'tour_skipped',

  // Cartridges and panels
  CartridgePlugged = 'cartridge_plugged',
  CartridgeEjected = 'cartridge_ejected',
  PanelOpened = 'panel_opened',

  // Games
  RoomEntered = 'room_entered',
  GameStarted = 'game_started',
  GameFinished = 'game_finished',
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
export type GameKind = 'local' | 'quick_match' | 'friend_room' | 'spectating';
export type Panel = 'library' | 'settings' | 'profile';
/** The signed-in player's result; null for local games and spectators. */
export type GameResult = 'win' | 'loss' | 'draw' | null;

type NoProps = Record<never, never>;

/** Time control as "minutes+increment", e.g. "5+3", or "none" for an untimed game. */
type TimeControlLabel = string;

interface CartridgeProps {
  mod: string;
  piece: string | undefined;
  during_tour: boolean;
  /** The full set plugged in after this change. */
  cartridges: string[];
}

export interface EventProps {
  [AnalyticsEvent.LandingViewed]: { revisit: boolean };
  [AnalyticsEvent.PlayClicked]: { cta: PlayCta };
  [AnalyticsEvent.AppOpened]: { entry: AppEntry };

  [AnalyticsEvent.WelcomeShown]: NoProps;
  [AnalyticsEvent.WelcomeAnswered]: { choice: 'guest' | 'signedIn' };

  [AnalyticsEvent.TourStepViewed]: { step: number; of: number };
  [AnalyticsEvent.TourCompleted]: NoProps;
  [AnalyticsEvent.TourSkipped]: { at_step: number };

  [AnalyticsEvent.CartridgePlugged]: CartridgeProps;
  [AnalyticsEvent.CartridgeEjected]: CartridgeProps;
  [AnalyticsEvent.PanelOpened]: { panel: Panel };

  [AnalyticsEvent.RoomEntered]: { kind: GameKind; cartridges: string };
  [AnalyticsEvent.GameStarted]: { kind: GameKind; cartridges: string };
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
