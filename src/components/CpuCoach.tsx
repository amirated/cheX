import { useMemo } from 'react';
import { isGameOver, legalMoves } from '../engine';
import { modOfMove } from '../engine/rules/charges';
import { CPU_COLOR, PLAYER_COLOR } from '../cpu/mode';
import type { GameState, Move } from '../types/game';
import { modInfo } from '../variants/catalog';
import { StarterHint } from './mods/StarterHint';

/** The coach stops after this many plies: by then the player has seen what it shows. */
export const COACH_PLIES = 20;

interface Props {
  state: GameState;
  flipped: boolean;
  /** A piece is selected (the board shows its own move markers). */
  selecting: boolean;
  onClose: () => void;
}

/** Who played history[i]: White moves first, so even plies are White's. */
const byWhite = (i: number) => i % 2 === 0;

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/**
 * The first game against the computer, explained as it happens, one line at a time over the
 * board: who the opponent is, what the CPU's power-up moves were, that each piece gets its
 * power-up once per game (the diamond on it goes hollow), and an invitation to try one. Taps
 * go through to the board; nothing waits on the coach.
 */
export function CpuCoach({ state, flipped, selecting, onClose }: Props) {
  const lesson = useMemo(() => {
    if (isGameOver(state) || state.ply > COACH_PLIES) return null;
    const history = state.history;
    const cpuMods = history.filter((m, i) => byWhite(i) === (CPU_COLOR === 'white') && modOfMove(m));
    const myMods = history.filter((m, i) => byWhite(i) === (PLAYER_COLOR === 'white') && modOfMove(m));
    const last: Move | undefined = history.at(-1);
    const lastMod = last ? modOfMove(last) : null;
    const myTurn = state.turn === PLAYER_COLOR;
    // My own power-up moves available right now, preferring the cartridge the CPU just showed.
    const mine = myTurn ? legalMoves(state).filter((m) => modOfMove(m)) : [];
    const offerMod = mine.some((m) => modOfMove(m) === lastMod) ? lastMod : mine.length ? modOfMove(mine[0]) : null;
    const canTry = myMods.length === 0 && !!offerMod;
    const piece = (id: string | null) => (id ? (modInfo(id)?.piece ?? 'piece') : 'piece');

    if (state.ply === 0) {
      return {
        text: (
          <>
            <strong>You’re Black, playing the computer (CPU).</strong> It plays White and moves first.
          </>
        ),
      };
    }
    if (!myTurn && lastMod && myMods.length === 1) {
      return {
        text: (
          <>
            <strong>Power-up used!</strong> The diamond on that {piece(lastMod)} is hollow now: each piece gets its power-up
            once per game.
          </>
        ),
      };
    }
    if (myTurn && lastMod && cpuMods.length <= 2) {
      const info = modInfo(lastMod);
      const name = info ? lower(info.ability) : 'power-up move';
      const text =
        cpuMods.length === 1 ? (
          <>
            <strong>That was a {name}</strong>, a power-up move a normal {piece(lastMod)} can’t make. It’s single-use: the
            CPU’s {piece(lastMod)} has spent it (its diamond went hollow).
            {canTry && <> Your {piece(offerMod)}s have one each: tap a glowing one.</>}
          </>
        ) : (
          <>
            <strong>Another {name}.</strong> That {piece(lastMod)}’s power-up is spent too.
            {canTry && <> Yours are still ready: tap a glowing {piece(offerMod)}.</>}
          </>
        );
      return { text, modId: canTry ? offerMod : null };
    }
    if (myTurn && state.ply === 1) {
      return {
        text: (
          <>
            <strong>Your move.</strong> Tap one of your pieces to see where it can go.
          </>
        ),
      };
    }
    if (myTurn && canTry && cpuMods.length > 0) {
      return {
        text: (
          <>
            <strong>Your {piece(offerMod)}s have the same power-up,</strong> once each. Tap a glowing {piece(offerMod)} to try it.
          </>
        ),
        modId: offerMod,
      };
    }
    return null;
  }, [state]);

  if (!lesson) return null;
  return (
    <StarterHint
      state={state}
      flipped={flipped}
      selecting={selecting}
      onClose={onClose}
      modId={lesson.modId ?? undefined}
      textOnly={!lesson.modId}
      message={lesson.text}
    />
  );
}
