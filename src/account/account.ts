import { useSyncExternalStore } from 'react';
import { SERVER_URL } from '../net/socketTransport';
import type { Color, GameStatus, Ruleset } from '../types/game';
import type { TimeControl } from '../types/clock';
import type { Auth, User } from 'firebase/auth';
import { AnalyticsEvent, forgetUser, identify, track } from '../analytics';

/**
 * Player account: optional sign-in (Firebase Auth, Google) plus what the game server
 * remembers about the player (cheX-BE `accounts.rs`): a unique username and results.
 *
 * Firebase only proves who the player is. The browser sends the Firebase ID token with
 * `room:join` / `match:find` (as `idToken`) and on account requests (as a Bearer token);
 * the server checks it against Google's public keys.
 *
 * The Firebase SDK is loaded only for players who have signed in (or are signing in),
 * so guests download none of it. Without the VITE_FIREBASE_* settings the game is
 * guest-only and none of the account UI shows.
 */

const env = import.meta.env;
const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  appId: env.VITE_FIREBASE_APP_ID as string | undefined,
};

/** True when this build has Firebase settings, i.e. sign-in can be offered. */
export const signInAvailable = Object.values(firebaseConfig).every((v) => typeof v === 'string' && v.length > 0);

export interface Me {
  uid: string;
  /** null until the player picks one. */
  username: string | null;
  wins: number;
  losses: number;
  draws: number;
}

export type AccountState =
  /** Sign-in isn't configured for this build. */
  | { status: 'off' }
  | { status: 'loading' }
  | { status: 'guest' }
  | { status: 'signedIn'; email: string | null; me: Me | null; error: string | null };

// ───────────────────────────── local flags ─────────────────────────────

const ONBOARDED = 'chex:onboarded';
/** Set while a Firebase session exists, so guests never load the SDK. */
const SIGNED_IN = 'chex:signedIn';
/**
 * The signed-in player's account (id, username, results) as the server last returned it, so the
 * game can show who you are at once on the next load, without waiting for Firebase and the
 * server. Refreshed in the background on every load; cleared on sign-out.
 */
const ME = 'voltchess:me';

const read = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const write = (k: string, v: string | null) => {
  try {
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  } catch {
    /* private mode: the choice just isn't remembered */
  }
};

function cachedMe(): Me | null {
  try {
    const me = JSON.parse(read(ME) ?? 'null') as Me | null;
    return me && typeof me.uid === 'string' && typeof me.username === 'string' ? me : null;
  } catch {
    return null;
  }
}
/** Only an account with a username is remembered: without one the player still has to pick it. */
const rememberMe = (me: Me | null) => write(ME, me?.username ? JSON.stringify(me) : null);

// ───────────────────────────── store ─────────────────────────────

function initialState(): AccountState {
  if (!signInAvailable) return { status: 'off' };
  if (!read(SIGNED_IN)) return { status: 'guest' };
  const me = cachedMe();
  return me ? { status: 'signedIn', email: null, me, error: null } : { status: 'loading' };
}

let state: AccountState = initialState();
let onboarded = !signInAvailable || read(ONBOARDED) !== null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const set = (s: AccountState) => {
  state = s;
  emit();
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export const useAccount = () => useSyncExternalStore(subscribe, () => state);
export const useOnboarded = () => useSyncExternalStore(subscribe, () => onboarded);

export function finishOnboarding(choice: 'guest' | 'signedIn') {
  track(AnalyticsEvent.WelcomeAnswered, { choice });
  write(ONBOARDED, choice);
  onboarded = true;
  emit();
}

// ───────────────────────────── firebase ─────────────────────────────

let authPromise: Promise<Auth> | null = null;
/** Resolves once Firebase has restored (or ruled out) a saved session. */
let ready: Promise<User | null> | null = null;
let current: User | null = null;

function loadAuth(): Promise<Auth> {
  authPromise ??= (async () => {
    const [{ initializeApp }, fa] = await Promise.all([import('firebase/app'), import('firebase/auth')]);
    const auth = fa.getAuth(initializeApp(firebaseConfig));
    ready = new Promise((resolve) => {
      let first = true;
      fa.onAuthStateChanged(auth, (user) => {
        current = user;
        if (first) {
          first = false;
          resolve(user);
        }
        void onUser(user);
      });
    });
    return auth;
  })();
  return authPromise;
}

async function onUser(user: User | null) {
  if (!user) {
    if (state.status === 'signedIn') {
      track(AnalyticsEvent.SignedOut);
      forgetUser();
    }
    write(SIGNED_IN, null);
    rememberMe(null);
    set(signInAvailable ? { status: 'guest' } : { status: 'off' });
    return;
  }
  write(SIGNED_IN, '1');
  // Keep the remembered account if it's this user's (another account on this device starts fresh).
  const known = state.status === 'signedIn' && state.me?.uid === user.uid ? state.me : null;
  identify(user.uid, known?.username ?? null);
  set({ status: 'signedIn', email: user.email, me: known, error: null });
  await refreshMe();
}

/** The ID token to send to the game server, or null for a guest. Never loads Firebase for guests. */
export async function idToken(): Promise<string | null> {
  if (!signInAvailable || !read(SIGNED_IN)) return null;
  await loadAuth();
  const user = await ready;
  try {
    return user ? await user.getIdToken() : null;
  } catch {
    return null; // offline token refresh: play as a guest rather than not at all
  }
}

export async function signInWithGoogle(): Promise<void> {
  const auth = await loadAuth();
  const fa = await import('firebase/auth');
  const provider = new fa.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  track(AnalyticsEvent.SignInStarted);
  try {
    await fa.signInWithPopup(auth, provider);
    track(AnalyticsEvent.SignedIn, { method: 'popup' });
  } catch (e) {
    const code = (e as { code?: string }).code ?? '';
    if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
      track(AnalyticsEvent.SignInRedirected, { code });
      await fa.signInWithRedirect(auth, provider); // page navigates away and comes back signed in
      return;
    }
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      track(AnalyticsEvent.SignInCancelled);
      throw new Error('cancelled');
    }
    track(AnalyticsEvent.SignInFailed, { code });
    throw new Error('Sign-in failed. Please try again.');
  }
}

export async function signOut(): Promise<void> {
  const auth = await loadAuth();
  const fa = await import('firebase/auth');
  await fa.signOut(auth);
}

// Restore a saved session on load (only for players who signed in before). With a remembered
// account the game is already usable; this confirms the session in the background.
if (signInAvailable && read(SIGNED_IN)) void loadAuth();

// ───────────────────────────── game server API ─────────────────────────────

type ApiFail = { ok: false; code?: string; error?: string };

async function api<T>(path: string, init: RequestInit = {}, auth = false): Promise<T | ApiFail> {
  const headers: Record<string, string> = { ...(init.body ? { 'Content-Type': 'application/json' } : {}) };
  if (auth) {
    const token = current ? await current.getIdToken() : null;
    if (!token) return { ok: false, code: 'auth', error: 'Not signed in' };
    headers.Authorization = `Bearer ${token}`;
  }
  let res: Response;
  try {
    res = await fetch(`${SERVER_URL}${path}`, { ...init, headers });
  } catch {
    // Offline, server asleep, or the browser blocked the request (CORS): the console says which.
    return { ok: false, code: 'network', error: `Can't reach the game server` };
  }
  try {
    return (await res.json()) as T | ApiFail;
  } catch {
    // Not one of the server's JSON answers, e.g. an older server without the account routes.
    const error =
      res.status === 404
        ? 'The game server has no account support yet (404). Is the latest server deployed?'
        : `The game server answered ${res.status} ${res.statusText}`.trim();
    return { ok: false, code: `http_${res.status}`, error };
  }
}

export async function refreshMe(): Promise<void> {
  const res = await api<Me & { ok: true }>('/api/me', {}, true);
  if (state.status !== 'signedIn') return;
  if (res.ok) {
    const { uid, username, wins, losses, draws } = res;
    const me = { uid, username, wins, losses, draws };
    rememberMe(me);
    set({ ...state, me, error: null });
    if (username) identify(uid, username);
  } else {
    // A remembered account stays in place (offline, server waking up): only the error is noted.
    track(AnalyticsEvent.AccountLoadFailed, { code: res.code });
    set({ ...state, error: res.code === 'auth_disabled' ? 'Sign-in is not enabled on the game server yet' : (res.error ?? 'Could not load your account') });
  }
}

export const USERNAME_RE = /^[A-Za-z0-9_]{3,16}$/;

export async function checkUsername(name: string): Promise<{ available: boolean; error?: string }> {
  const res = await api<{ ok: true; available: boolean; error?: string }>(`/api/usernames/${encodeURIComponent(name)}`);
  return res.ok ? { available: res.available, error: res.error } : { available: false, error: res.error };
}

export async function claimUsername(name: string): Promise<string | null> {
  const res = await api<Me & { ok: true }>('/api/me/username', { method: 'POST', body: JSON.stringify({ username: name }) }, true);
  if (!res.ok) {
    track(AnalyticsEvent.UsernameRejected, { code: res.code });
    return res.error ?? 'Could not save that username';
  }
  track(AnalyticsEvent.UsernameClaimed);
  identify(res.uid, res.username);
  if (state.status === 'signedIn') {
    const { uid, username, wins, losses, draws } = res;
    const me = { uid, username, wins, losses, draws };
    rememberMe(me);
    set({ ...state, me });
  }
  return null;
}

// ───────────────────────────── profiles ─────────────────────────────

export interface CompactMove {
  from: { file: number; rank: number };
  to: { file: number; rank: number };
  promotion?: string;
}

export interface MatchSummary {
  id: string;
  endedAtMs: number;
  color: Color;
  opponent: string;
  result: 'win' | 'loss' | 'draw';
  reason: GameStatus;
  mods: string[];
  timeControl: TimeControl | null;
  plies: number;
}

export interface Profile {
  username: string;
  joinedAtMs: number;
  wins: number;
  losses: number;
  draws: number;
  matches: MatchSummary[];
  /** The most recent match, replayable move by move. */
  latest: (MatchSummary & { white: string; black: string; ruleset: Ruleset; moves: CompactMove[] }) | null;
}

export async function fetchProfile(username: string): Promise<Profile | string> {
  const res = await api<Profile & { ok: true }>(`/api/profile/${encodeURIComponent(username)}`);
  return res.ok ? res : (res.error ?? 'Could not load the profile');
}
