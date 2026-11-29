import { useLayoutEffect, useState, type RefObject } from 'react';

/** Portrait screens up to this wide (phones) always get a full-width board; the page scrolls if needed. */
export const FILL_WIDTH_MAX = 600;

interface Refs {
  /** The box the board column sits in (flex-sized by the layout). */
  stage: RefObject<HTMLElement | null>;
  /** The board column: bars, trays, mod bay, board, move nav. */
  column: RefObject<HTMLElement | null>;
  /** The board's own square frame. */
  frame: RefObject<HTMLElement | null>;
}

/**
 * Board size in whole pixels (a multiple of 8, so every tile is a whole pixel).
 *
 * Everything that shares the column with the board (player bars, captured-piece trays,
 * the mod bay, the move nav) is measured, not estimated: column size minus board size.
 * Those parts have fixed heights (portrait) / widths (landscape), so the measurement
 * doesn't depend on the board size and settles in one pass. `fallback` is only used
 * for the very first render, before the column exists.
 *
 * - Landscape: as tall as the stage, as wide as what's left beside the bay and trays.
 * - Portrait on a phone (stage ≤ FILL_WIDTH_MAX wide): the full width. `fill` is true and
 *   the layout lets the page scroll when panels above (time-control picker…) need room.
 * - Wider portrait (tablets, narrow desktop windows): the largest square that fits.
 */
export function useBoardSize(
  refs: Refs,
  landscape: boolean,
  fallback: { x: number; y: number },
  layoutKey = '',
): { size: number; fill: boolean } {
  const [out, setOut] = useState({ size: 0, fill: false });
  const { x: fx, y: fy } = fallback;
  useLayoutEffect(() => {
    const stage = refs.stage.current;
    if (!stage) return;
    const measure = () => {
      const col = refs.column.current;
      const frame = refs.frame.current;
      const chromeX = col && frame ? col.offsetWidth - frame.offsetWidth : fx;
      const chromeY = col && frame ? col.offsetHeight - frame.offsetHeight : fy;
      const w = stage.clientWidth - (landscape ? chromeX : 0);
      const fill = !landscape && stage.clientWidth <= FILL_WIDTH_MAX;
      const s = fill ? w : Math.min(w, stage.clientHeight - (landscape ? 0 : chromeY));
      const size = Math.max(8, Math.floor(s / 8) * 8);
      setOut((o) => (o.size === size && o.fill === fill ? o : { size, fill }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(stage);
    // The column appears after the first size is known, and its parts can change height
    // (a bar appears when a room fills, the bay locks…): watch it too.
    const watchColumn = () => refs.column.current && ro.observe(refs.column.current);
    watchColumn();
    const mo = new MutationObserver(watchColumn);
    mo.observe(stage, { childList: true });
    return () => {
      ro.disconnect();
      mo.disconnect();
    };
  }, [refs.stage, refs.column, refs.frame, landscape, fx, fy, layoutKey]);
  return out;
}
