import { useSyncExternalStore } from 'react';
import type { Color } from '../types/game';

/**
 * Who you play in a game on this device: the computer, or a second person passing the device.
 *
 * Every visit starts against the computer, new and returning players alike, so the board always
 * opens with a game under way. The switch beside Quick match picks two players on this device;
 * that choice lasts for the visit only, and the next visit starts against the computer again.
 */
export type LocalOpponent = 'cpu' | 'human';

/** The colours in a game against the computer: it opens as White, so the game starts at once. */
export const CPU_COLOR: Color = 'white';
export const PLAYER_COLOR: Color = 'black';

const listeners = new Set<() => void>();
let current: LocalOpponent = 'cpu';

export const getLocalOpponent = (): LocalOpponent => current;

export function setLocalOpponent(next: LocalOpponent) {
  current = next;
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function useLocalOpponent(): LocalOpponent {
  return useSyncExternalStore(subscribe, () => current);
}
