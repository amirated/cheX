import { modOfMove } from '../engine/rules/charges';
import type { Color, Move } from '../types/game';

/** Every move up to this number is reported: most new players who leave do so in the opening. */
export const REPORT_EVERY_MOVE_UNTIL = 5;
/** After that, only every fifth move, so a long game adds a handful of events rather than dozens. */
export const THEN_EVERY = 5;

export interface PlayedMove {
  /** Move number as written in chess (1 for each side's first move). */
  move: number;
  color: Color;
  /** The cartridge this move spent a charge of, if any. */
  mod: string | null;
  /** Whether to send `move_made` for it. Cartridge uses are always reported. */
  milestone: boolean;
}

export const isMilestone = (move: number): boolean => move <= REPORT_EVERY_MOVE_UNTIL || move % THEN_EVERY === 0;

/**
 * The moves after `fromPly` that were made on this device. `seat` is the colour this device
 * plays, or null when it plays both (a local game): online, each player's browser reports only
 * its own moves, so nothing is counted twice.
 */
export function movesSince(history: Move[], fromPly: number, seat: Color | null): PlayedMove[] {
  return history.slice(fromPly).flatMap((m, i) => {
    const index = fromPly + i;
    const color: Color = index % 2 === 0 ? 'white' : 'black';
    if (seat && seat !== color) return [];
    const move = Math.floor(index / 2) + 1;
    return [{ move, color, mod: modOfMove(m), milestone: isMilestone(move) }];
  });
}
