/**
 * Product analytics (PostHog): which steps visitors take, where they stop, and recordings of
 * real visits.
 *
 * - Off unless VITE_POSTHOG_KEY is set, and off on localhost, so development never sends data.
 * - GDPR regions (EU/EEA, UK, Switzerland; see region.ts) and unknown countries: cookieless,
 *   nothing stored in the browser, no session recording, no account linking.
 * - Everywhere else: no cookies; PostHog keeps an anonymous id in localStorage and records
 *   sessions, with every text field and anything marked `data-private` masked.
 * - IP addresses: discarded by the "Discard client IP data" setting in the PostHog project.
 * - Browsers that send Do Not Track are not tracked.
 * - The privacy page's button, or ?notrack=1 on any page, switches analytics off for that
 *   browser and deletes PostHog's data from it; ?notrack=0 turns it back on.
 * - ?privacy_region=eu (or other, or off) forces a region for testing.
 *
 * Every call here is safe to make when analytics is off: it simply does nothing. The events
 * themselves, and the properties each carries, are listed in `events.ts`.
 */
import type { AppPage, ContextProps, Device, EventProps } from './events';
import { AnalyticsEvent } from './events';
import { detectRegion, type PrivacyRegion } from './region';

export { AnalyticsEvent } from './events';
export type { AppEntry, GameKind, GameResult, Panel, PlayCta } from './events';

type PostHog = (typeof import('posthog-js'))['default'];

const KEY = import.meta.env.VITE_POSTHOG_KEY as string | undefined;
const HOST = (import.meta.env.VITE_POSTHOG_HOST as string | undefined) || 'https://us.i.posthog.com';
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\]|.*\.local)$/.test(location.hostname);
const OPT_OUT = 'voltchess:notrack';

let ph: PostHog | null = null;
let region: PrivacyRegion | null = null;
let started = false;
/** Events fired before PostHog has loaded; sent once it has. */
let queue: Array<(p: PostHog) => void> = [];

/** True when this browser has switched analytics off (privacy page button, or ?notrack=1). */
export function analyticsOff(): boolean {
  try {
    const q = new URLSearchParams(location.search).get('notrack');
    if (q === '1') localStorage.setItem(OPT_OUT, '1');
    if (q === '0') localStorage.removeItem(OPT_OUT);
    return localStorage.getItem(OPT_OUT) === '1';
  } catch {
    return false;
  }
}

/**
 * Switch analytics off (or back on) for this browser. Turning it off also deletes everything
 * PostHog kept in the browser; the page should reload afterwards so nothing keeps running.
 * The flag itself is a single first-party localStorage entry.
 */
export function setAnalyticsOff(off: boolean): void {
  try {
    if (off) {
      localStorage.setItem(OPT_OUT, '1');
      // Stop the copy running on this page first, or it writes its id back as the page unloads.
      if (ph) {
        ph.stopSessionRecording();
        ph.set_config({ disable_persistence: true, persistence: 'memory' });
        ph = null;
        started = false;
        queue = [];
      }
      clearPostHogStorage();
    } else {
      localStorage.removeItem(OPT_OUT);
    }
  } catch {
    // Storage blocked: nothing was stored either.
  }
}

/** Whether analytics can run on this site at all (a key is configured and this isn't localhost). */
export const analyticsAvailable = !!KEY && !LOCAL;

const POSTHOG_KEY = /^(ph_|__ph|posthog)/;

/** Delete PostHog's cookies and its localStorage / sessionStorage entries. */
export function clearPostHogStorage(): void {
  for (const store of [localStorage, sessionStorage]) {
    for (const k of Object.keys(store)) if (POSTHOG_KEY.test(k)) store.removeItem(k);
  }
  for (const c of document.cookie.split(';')) {
    const name = c.split('=')[0].trim();
    if (!POSTHOG_KEY.test(name)) continue;
    const parts = location.hostname.split('.');
    for (let i = 0; i < parts.length - 1; i++) {
      const domain = parts.slice(i).join('.');
      document.cookie = `${name}=; Max-Age=0; path=/; domain=.${domain}`;
    }
    document.cookie = `${name}=; Max-Age=0; path=/`;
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

/**
 * Start analytics once per page. `page` names the app: 'game', 'study' or 'content' (Rules,
 * Chess variants, Privacy).
 *
 * In GDPR regions (and wherever the country is unknown) PostHog runs cookieless: nothing is
 * stored in the browser, visitors are counted with a daily-changing hash on PostHog's servers,
 * accounts are never linked, and sessions are not recorded. Elsewhere it keeps an anonymous id
 * in localStorage and records sessions. Recordings mask every text field and anything marked
 * `data-private` (usernames, emails).
 */
export function initAnalytics(page: AppPage): void {
  if (!analyticsAvailable || analyticsOff() || started) return;
  started = true;
  // Loaded straight away (not after the board), so visitors who leave within seconds still count.
  void Promise.all([detectRegion(), import('posthog-js')]).then(([where, { default: posthog }]) => {
    region = where;
    const strict = where === 'strict';
    posthog.init(KEY!, {
      api_host: HOST,
      defaults: '2026-08-30',
      ...(strict
        ? { cookieless_mode: 'always' as const, persistence: 'memory' as const, disable_session_recording: true }
        : { persistence: 'localStorage' as const }),
      person_profiles: 'identified_only',
      respect_dnt: true,
      capture_pageview: 'history_change',
      capture_pageleave: true,
      autocapture: true,
      session_recording: {
        maskAllInputs: true,
        maskTextSelector: PRIVATE_SELECTOR,
        // The board is a canvas. Capturing it is switched on in the PostHog project settings;
        // two frames a second also catch a piece being picked up before it moves (the two taps are
        // often about half a second apart). Unchanged frames aren't sent.
        captureCanvas: { canvasFps: 2 },
      },
      loaded: () => {
        const p = posthog;
        p.register({ app_page: page, device: deviceKind(), privacy_region: where } satisfies Partial<ContextProps>);
        ph = p;
        const pending = queue;
        queue = [];
        for (const fn of pending) fn(p);
      },
    });
  });
}

/** Marks text that names a person (usernames, emails): masked in recordings. */
export const PRIVATE_SELECTOR = '[data-private]';

function run(fn: (p: PostHog) => void): void {
  if (ph) fn(ph);
  else if (started) queue.push(fn);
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

/**
 * Link this browser's visits to a signed-in account, so its history shows on one person.
 * Never in GDPR regions, where visitors stay anonymous.
 */
export function identify(uid: string, username: string | null): void {
  run((p) => {
    if (region === 'standard') p.identify(uid, username ? { username } : {});
  });
}

/** Signed out: start a fresh anonymous visitor so the next person on this device is separate. */
export function forgetUser(): void {
  run((p) => {
    if (region === 'standard') p.reset();
  });
}
