/** Signals between the parts of a page as it starts up. */

/** Fired on `window` when the board has drawn its first frame (`detail`: the renderer in use). */
export const BOARD_DRAWN_EVENT = 'voltchess:board-drawn';

/**
 * Resolves once the page has finished its own start-up work: when the board has drawn (pages
 * with a board), or when the browser is idle (pages without one), and in any case after
 * `maxWaitMs`. Work that isn't needed to show the page, such as analytics or the offline cache,
 * waits for this so it doesn't compete with it on a slow phone.
 */
export function afterStartup({ board, maxWaitMs }: { board: boolean; maxWaitMs: number }): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      window.removeEventListener(BOARD_DRAWN_EVENT, finish);
      resolve();
    };
    setTimeout(finish, maxWaitMs);
    if (board) window.addEventListener(BOARD_DRAWN_EVENT, finish, { once: true });
    else if ('requestIdleCallback' in window) requestIdleCallback(finish, { timeout: maxWaitMs });
    else setTimeout(finish, 300);
  });
}
