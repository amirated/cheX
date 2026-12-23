import { BOARD_DRAWN_EVENT } from '../startup';

/** How long a visible page may go without a board before it counts as failed. */
export const BOARD_TIMEOUT_MS = 8000;

interface Handlers {
  onDrawn: (e: { ms: number; renderer: string; late: boolean }) => void;
  onFailed: (e: { waited_ms: number; error: string | null }) => void;
}

/**
 * Tells whether the board appeared. Calls `onDrawn` when it has, or `onFailed` once if it
 * hasn't in time (a slow board can still draw afterwards: then `onDrawn` has `late: true`).
 * Browsers don't draw hidden tabs, so the wait starts again when the player comes back.
 */
export function watchBoard({ onDrawn, onFailed }: Handlers): () => void {
  const started = performance.now();
  const waited = () => Math.round(performance.now() - started);
  let error: string | null = null;
  let failed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const arm = () => {
    clearTimeout(timer);
    if (failed || document.hidden) return;
    timer = setTimeout(() => {
      failed = true;
      onFailed({ waited_ms: waited(), error });
    }, BOARD_TIMEOUT_MS);
  };
  // The renderer reports a failed start as an unhandled rejection: keep the first one as a clue.
  const onError = (e: PromiseRejectionEvent) => {
    error ??= String((e.reason as Error | undefined)?.message ?? e.reason).slice(0, 200);
  };
  const stop = () => {
    clearTimeout(timer);
    window.removeEventListener(BOARD_DRAWN_EVENT, drawn);
    window.removeEventListener('unhandledrejection', onError);
    document.removeEventListener('visibilitychange', arm);
  };
  const drawn = (e: Event) => {
    stop();
    onDrawn({ ms: waited(), renderer: (e as CustomEvent<string | undefined>).detail ?? 'unknown', late: failed });
  };

  window.addEventListener(BOARD_DRAWN_EVENT, drawn);
  window.addEventListener('unhandledrejection', onError);
  document.addEventListener('visibilitychange', arm);
  arm();
  return stop;
}
