/**
 * How sharply the board is drawn: its canvas has (screen pixels × density) pixels per side.
 *
 * Phones report a density of 3, which makes a 390 px board a 1170 px canvas. That's 2.25× the
 * pixels of density 2 for every frame the GPU draws, for a difference few people can see. So the
 * board starts at `START` and moves up to the screen's own density (at most `MAX`) once it has
 * drawn its first frame and the browser is idle, and only on a phone that looks capable.
 */
export const BOARD_DENSITY = {
  /** Density of the first frame: sharp enough on any screen, and quick to start. */
  START: 2,
  /** Highest density ever used. Set it to START to never go higher. */
  MAX: 3,
  /** Only go above START on a device with at least this many CPU cores… */
  MIN_CORES: 4,
  /** …and at least this much memory, in GB (browsers that report it: Chrome, Edge, Android). */
  MIN_MEMORY_GB: 4,
};

/** The screen's density, as the browser reports it. */
export const screenDensity = () => window.devicePixelRatio || 1;

/** The density the board starts at. */
export const startDensity = () => Math.min(screenDensity(), BOARD_DENSITY.START);

/**
 * The density to move up to after the first frame, or null to stay put: the screen is no
 * sharper than the start, data saving is on, or the device is modest.
 */
export function upgradeDensity(): number | null {
  const target = Math.min(screenDensity(), BOARD_DENSITY.MAX);
  if (target <= startDensity()) return null;
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  if (nav.connection?.saveData) return null;
  if ((nav.hardwareConcurrency ?? 0) < BOARD_DENSITY.MIN_CORES) return null;
  if (nav.deviceMemory !== undefined && nav.deviceMemory < BOARD_DENSITY.MIN_MEMORY_GB) return null;
  return target;
}
