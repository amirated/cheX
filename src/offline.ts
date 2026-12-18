/**
 * Registers the offline cache (/sw.js, built from build/sw-template.js) once the page has
 * started, so it never competes with the first load. Production builds on a real host only:
 * in development a cache would serve stale code.
 */
import { afterStartup } from './startup';

export function registerOfflineCache({ board }: { board: boolean }): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) && !import.meta.env.VITE_SW_ON_LOCALHOST) return;
  void afterStartup({ board, maxWaitMs: 5000 }).then(() =>
    navigator.serviceWorker.register('/sw.js').catch(() => {
      /* private mode or blocked: the site works the same without it */
    }),
  );
}
