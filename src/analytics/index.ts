/**
 * Product analytics (PostHog): which steps visitors take, where they stop, and recordings of
 * real visits.
 *
 * - Off unless VITE_POSTHOG_KEY is set, and off on localhost, so development never sends data.
 * - No cookies: PostHog keeps its anonymous visitor id in localStorage.
 * - Session recordings mask every text field; nothing typed is recorded.
 * - Browsers that send Do Not Track are not tracked.
 * - Open any page with ?notrack=1 to stop tracking that browser (use it on your own devices so
 *   your test games don't count); ?notrack=0 turns it back on.
 *
 * Every call here is safe to make when analytics is off: it simply does nothing. The events
 * themselves, and the properties each carries, are listed in `events.ts`.
 */
import type { AppPage, ContextProps, Device, EventProps } from './events';
import { AnalyticsEvent } from './events';

export { AnalyticsEvent } from './events';
export type { AppEntry, GameKind, GameResult, Panel, PlayCta } from './events';

type PostHog = (typeof import('posthog-js'))['default'];

const KEY = import.meta.env.VITE_POSTHOG_KEY as string | undefined;
const HOST = (import.meta.env.VITE_POSTHOG_HOST as string | undefined) || 'https://us.i.posthog.com';
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\]|.*\.local)$/.test(location.hostname);
const OPT_OUT = 'voltchess:notrack';

let ph: PostHog | null = null;
/** Events fired before PostHog has loaded; sent once it has. */
let queue: Array<(p: PostHog) => void> = [];

function optedOut(): boolean {
  try {
    const q = new URLSearchParams(location.search).get('notrack');
    if (q === '1') localStorage.setItem(OPT_OUT, '1');
    if (q === '0') localStorage.removeItem(OPT_OUT);
    return localStorage.getItem(OPT_OUT) === '1';
  } catch {
    return false;
  }
}

/** Phone, tablet or desktop, from the screen rather than the browser name. */
export function deviceKind(): Device {
  const touch = matchMedia('(pointer: coarse)').matches;
  const short = Math.min(screen.width, screen.height);
  if (touch && short < 600) return 'phone';
  if (touch) return 'tablet';
  return 'desktop';
}

/** Start analytics once per page. `page` names the app: 'game', 'study' or 'content' (Rules, Chess variants). */
export function initAnalytics(page: AppPage): void {
  if (!KEY || LOCAL || optedOut() || ph) return;
  void import('posthog-js').then(({ default: posthog }) => {
    posthog.init(KEY, {
      api_host: HOST,
      defaults: '2026-08-30',
      persistence: 'localStorage',
      person_profiles: 'identified_only',
      respect_dnt: true,
      capture_pageview: 'history_change',
      capture_pageleave: true,
      autocapture: true,
      session_recording: { maskAllInputs: true },
      loaded: () => {
        const p = posthog;
        p.register({ app_page: page, device: deviceKind() } satisfies Partial<ContextProps>);
        ph = p;
        const pending = queue;
        queue = [];
        for (const fn of pending) fn(p);
      },
    });
  });
}

function run(fn: (p: PostHog) => void): void {
  if (ph) fn(ph);
  else if (KEY && !LOCAL) queue.push(fn);
}

/** An event's arguments: the properties can be left out only for events that carry none. */
type TrackArgs<E extends AnalyticsEvent> =
  Record<never, never> extends EventProps[E] ? [props?: EventProps[E], options?: TrackOptions] : [props: EventProps[E], options?: TrackOptions];

interface TrackOptions {
  /**
   * The page is about to navigate away: send the event with the browser's beacon so it isn't
   * lost with the page.
   */
  leaving?: boolean;
}

/** Record one step of the journey. The event and its properties are listed in `events.ts`. */
export function track<E extends AnalyticsEvent>(event: E, ...[props, options]: TrackArgs<E>): void {
  run((p) => p.capture(event, { ...props }, options?.leaving ? { transport: 'sendBeacon' } : undefined));
}

/** Properties sent with every later event (for example the layout the game is shown in). */
export function setContext(props: Partial<ContextProps>): void {
  run((p) => p.register(props));
}

/** Link this browser's visits to a signed-in account, so its history shows on one person. */
export function identify(uid: string, username: string | null): void {
  run((p) => p.identify(uid, username ? { username } : {}));
}

/** Signed out: start a fresh anonymous visitor so the next person on this device is separate. */
export function forgetUser(): void {
  run((p) => p.reset());
}
